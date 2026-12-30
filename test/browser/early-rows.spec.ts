import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { held, page as index, parts, rows, saved, stored } from "../helpers/early-rows.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const cells = `function Cell({ label, text, onText }: { label: string; text: string; onText?: (text: string) => void }) {
  let heard = $state("");
  let times = $state(0);
  const id = $id();
  return <p data-times={times}><input id={id} aria-label={label} value={text} onInput={(event) => { times += 1; heard = event.currentTarget.value; onText?.(event.currentTarget.value); }} /><i>{heard}</i></p>;
}
export function Own() {
  let rows = $state([{ id: 1, text: "a" }, { id: 2, text: "b" }]);
  return <div class="own"><button type="button" onClick={() => (rows = [...rows, { id: 3, text: "c" }])}>Add</button><ul>{rows.map((row) => <li key={row.id}><Cell label={\`Own \${row.id}\`} text={row.text} /></li>)}</ul></div>;
}
export function Told() {
  let rows = $state([{ id: 1, text: "a" }, { id: 2, text: "b" }]);
  const change = (id: number, text: string) => (rows = rows.map((row) => (row.id === id ? { ...row, text } : row)));
  return <div class="told"><ul>{rows.map((row) => <li key={row.id}><Cell label={\`Told \${row.id}\`} text={row.text} onText={(text) => change(row.id, text)} /></li>)}</ul><b>{rows.map(({ text }) => text).join()}</b></div>;
}
export function Kinds() {
  let rows = $state([{ id: 1, wide: true, parts: [{ id: 2 }] }, { id: 2, wide: false, parts: [] }]);
  let said = $state<string[]>([]);
  let boxes = $state("");
  const say = (label: string, text: string) => (said = [...said, label + ":" + text].sort());
  return <div class="kinds"><ul>{rows.map((row) => row.wide ? <li key={row.id}><Cell label={\`Wide \${row.id}\`} text="w" onText={(text) => say("Wide " + row.id, text)} /></li> : <li key={row.id}>narrow</li>)}</ul><ul>{rows.map((row) => <li key={row.id}><ol>{row.parts.map((part) => <li key={part.id}><Cell label={\`Deep \${part.id}\`} text="d" onText={(text) => say("Deep " + part.id, text)} /></li>)}</ol></li>)}</ul><ul>{rows.map((row) => <li key={row.id}><input aria-label={\`Own box \${row.id}\`} value={row.wide ? "y" : "n"} onInput={(event) => (boxes += "Own box " + row.id + ":" + event.currentTarget.value + ",")} /><Cell label={\`Box \${row.id}\`} text="c" onText={(text) => say("Box " + row.id, text)} /></li>)}</ul><b>{said.join()}</b><b>{boxes}</b></div>;
}
`;

const picks = `export function Picks({ name, multiple = false }: { name: string; multiple?: boolean }) {
  let rows = $state([{ id: 1, pick: "b" }, { id: 2, pick: "a" }]);
  let calls = $state(0);
  const change = (id: number, pick: string) => { calls += 1; rows = rows.map((row) => (row.id === id ? { ...row, pick } : row)); };
  return <div class={name}><ul>{rows.map((row) => <li key={row.id}><select multiple={multiple} aria-label={\`\${name} \${row.id}\`} value={row.pick} onChange={(event) => change(row.id, event.currentTarget.value)}><option value="a" selected={!multiple}>A</option><option value="b">B</option><option value="c" selected={multiple}>C</option></select></li>)}</ul><b>{rows.map((row) => row.pick).join()} {calls}</b></div>;
}
export default () => <main><Picks name="one" /><Picks name="idle" /><Picks name="many" multiple /><a href="/other/">Other</a></main>;
`;

const site = `early-rows-${process.pid}`;
let server: StaticServer;

test.beforeAll(async () => {
  const root = writeSite(site, {
    ...devFiles,
    "public/late.svg": '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1" />',
    "src/components/rows.tsx": rows,
    "src/components/stored.tsx": stored,
    "src/components/parts.tsx": parts,
    "src/components/saved.ts": saved,
    "src/pages/index.tsx": index,
    "src/components/cells.tsx": cells,
    "src/pages/cells.tsx": 'import { Kinds, Own, Told } from "../components/cells.tsx";\nexport default () => <main><Own /><Told /><Kinds /><a href="/other/">Other</a></main>;\n',
    "src/pages/held.tsx": held,
    "src/pages/picks.tsx": picks,
    "src/pages/other.tsx": "export default () => <p>Other</p>;\n",
  });
  const result = await build({ root });
  if (!result.ok) throw new Error(result.diagnostics.map(({ message }) => message).join("\n"));
  server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
});
test.afterAll(async () => {
  await server.close();
  removeSite(site);
});

const field = (page: Page, label: string) => page.getByLabel(label, { exact: true });

async function gate(page: Page, pattern: RegExp): Promise<() => void> {
  let release = (): void => {};
  const held = new Promise<void>((done) => {
    release = done;
  });
  await page.route(pattern, async (route) => {
    await held;
    await route.continue();
  });
  return () => release();
}

const settled = (page: Page): Promise<unknown> => page.evaluate("new Promise((done) => setTimeout(done, 50))");

async function beforeScript(page: Page, act: () => Promise<void>, path = "/"): Promise<void> {
  const release = await gate(page, /\.js$/);
  await page.goto(new URL(path, server.url).href, { waitUntil: "commit" });
  await expect(page.locator("a")).toBeVisible();
  await act();
  release();
  await expect(page.locator("[data-c]:not([data-enhanced])")).toHaveCount(0);
}

async function beforeLoad(page: Page, act: () => Promise<void>): Promise<void> {
  const release = await gate(page, /late\.svg$/);
  await page.goto(server.url, { waitUntil: "commit" });
  await expect(page.locator("a")).toBeVisible();
  await expect(page.locator("[data-c]:not([data-enhanced])")).toHaveCount(0);
  await act();
  release();
  await page.waitForLoadState("load");
  await settled(page);
}

const store = (page: Page, part: object): Promise<unknown> =>
  page.addInitScript((text) => {
    if (localStorage.getItem("saved") === null) localStorage.setItem("saved", text);
  }, JSON.stringify([1, { text: "", plan: "free", size: "s", sizes: ["s", "m", "l"], notes: [{ id: 1, text: "a" }, { id: 2, text: "b" }, { id: 3, text: "c" }], ...part }]));

test("a tick whose row left the page before `load` stays", async ({ page }) => {
  await beforeLoad(page, async () => {
    await field(page, "Active one").click();
    await expect(page.locator(".active")).toHaveText("true|true|false");
    await page.getByText("Every one").click();
  });
  await expect(page.locator(".active")).toHaveText("true|true|false");
  await expect(field(page, "Active one")).toBeChecked();
});

test("a control in a condition that left the page before `load` calls its handler once", async ({ page }) => {
  await beforeLoad(page, () => field(page, "Closes").click());
  await expect(page.locator(".gate")).toHaveText("1");
});

test("a number typed in a row while the page loads keeps its point", async ({ page }) => {
  await beforeLoad(page, async () => {
    await field(page, "Amount 1").click();
    await page.keyboard.press("End");
    await page.keyboard.type(".");
  });
  await page.keyboard.type("5");
  await expect(page.locator(".amounts")).toHaveText("1.5 hello|2 there");
  await expect(field(page, "Amount 1")).toHaveValue("1.5");
});

test("a number typed in a row before the script keeps its point", async ({ page }) => {
  await beforeScript(page, async () => {
    await field(page, "Amount 1").click();
    await page.keyboard.press("End");
    await page.keyboard.type("2.");
  });
  await page.keyboard.type("5");
  await expect(page.locator(".amounts")).toHaveText("12.5 hello|2 there");
});

test("the caret stays where the visitor types in a row", async ({ page }) => {
  await beforeScript(page, async () => {
    await field(page, "Text 1").click();
    await page.keyboard.press("Home");
    await page.keyboard.type("ab");
  });
  await settled(page);
  await page.keyboard.type("c");
  await expect(field(page, "Text 1")).toHaveValue("abchello");
  await expect(page.locator(".amounts")).toHaveText("1 abchello|2 there");
});

test("a text field with only `change` that still has the focus calls it once, when the browser does", async ({ page }) => {
  await beforeScript(page, async () => {
    await field(page, "Commit").click();
    await page.keyboard.type("ab");
  });
  await expect(page.locator(".commits")).toHaveText("|row|0");
  await expect(field(page, "Commit")).toHaveValue("ab");
  await page.keyboard.type("c");
  await page.getByText("Drop the first").focus();
  await expect(page.locator(".commits")).toHaveText("abc|row|1");
  await expect(field(page, "Commit")).toHaveValue("abc");
});

test("so does one in a row", async ({ page }) => {
  await beforeScript(page, async () => {
    await field(page, "Commit in a row").click();
    await page.keyboard.press("End");
    await page.keyboard.type("ab");
  });
  await settled(page);
  await expect(page.locator(".commits")).toHaveText("|row|0");
  await page.keyboard.type("c");
  await page.getByText("Drop the first").focus();
  await expect(page.locator(".commits")).toHaveText("|rowabc|1");
  await expect(field(page, "Commit in a row")).toHaveValue("rowabc");
});

test("text that is not committed yet stays in a row while the page finishes loading", async ({ page }) => {
  await beforeLoad(page, async () => {
    await field(page, "Commit in a row").click();
    await page.keyboard.press("End");
    await page.keyboard.type("ab");
  });
  await expect(field(page, "Commit in a row")).toHaveValue("rowab");
  await page.getByText("Drop the first").focus();
  await expect(page.locator(".commits")).toHaveText("|rowab|1");
});

test("a text field with only `change` that lost the focus before the script calls it at the start", async ({ page }) => {
  await beforeScript(page, async () => {
    await field(page, "Commit").click();
    await page.keyboard.type("ab");
    await field(page, "Text 1").click();
  });
  await expect(page.locator(".commits")).toHaveText("ab|row|1");
});

for (const [label, line, choice] of [["team", ".plan", "team"], ["l", ".size", "l"]] as const) {
  test(`a radio button chosen early wins over the one the store holds: ${label}`, async ({ page }) => {
    await store(page, { plan: "pro", size: "m" });
    await beforeScript(page, () => field(page, label).click());
    await expect(page.locator(line)).toHaveText(choice);
    await expect(field(page, label)).toBeChecked();
  });
}

test("a group nobody touched shows what the store holds", async ({ page }) => {
  await store(page, { plan: "pro", size: "m" });
  await beforeScript(page, async () => {});
  await expect(field(page, "pro")).toBeChecked();
  await expect(field(page, "m")).toBeChecked();
  await page.evaluate("void dispatchEvent(new Event('pageshow'))");
  await settled(page);
  await expect(page.locator(".plan")).toHaveText("pro");
  await expect(page.locator(".size")).toHaveText("m");
  await expect(field(page, "m")).toBeChecked();
});

test("what the browser puts back reaches the row it was typed in, though the list had other rows when the visitor left", async ({ page }) => {
  await page.goto(server.url);
  await expect(page.locator("[data-c]:not([data-enhanced])")).toHaveCount(0);
  await field(page, "Named 3").fill("C");
  await page.getByText("Drop a text").click();
  await expect(page.locator(".texts")).toHaveText("2b|3C");
  await page.locator("a").click();
  await expect(page.locator("p")).toHaveText("Other");
  await page.goBack();
  await expect(page.locator("[data-c]:not([data-enhanced])")).toHaveCount(0);
  await page.waitForLoadState("load");
  await settled(page);
  await expect(page.locator(".texts")).toHaveText("1a|2b|3C");
  for (const [id, text] of [[1, "a"], [2, "b"], [3, "C"]] as const) {
    await expect(field(page, `Plain ${id}`)).toHaveValue(text);
    await expect(field(page, `Named ${id}`)).toHaveValue(text);
  }
});

test("a row of components without a `name` takes nothing that the browser puts back", async ({ page }) => {
  await page.goto(server.url);
  await expect(page.locator("[data-c]:not([data-enhanced])")).toHaveCount(0);
  await field(page, "Task 3").fill("C");
  await field(page, "Done 3").check();
  await page.getByText("Drop a task").click();
  await expect(page.locator(".tasks")).toHaveText("2b|3C+ 2");
  await page.locator("a").click();
  await expect(page.locator("p")).toHaveText("Other");
  await page.goBack();
  await expect(page.locator("[data-c]:not([data-enhanced])")).toHaveCount(0);
  await page.waitForLoadState("load");
  await settled(page);
  await expect(page.locator(".tasks")).toHaveText("1a|2b|3c 0");
  for (const [id, text] of [[1, "a"], [2, "b"], [3, "c"]] as const) {
    await expect(field(page, `Task ${id}`)).toHaveValue(text);
    await expect(field(page, `Done ${id}`)).not.toBeChecked();
  }
});

test("a row of components tells the list what came before the script", async ({ page }) => {
  await beforeScript(page, async () => {
    await field(page, "Task 3").fill("C");
    await field(page, "Done 2").check();
  });
  await expect(page.locator(".tasks")).toHaveText("1a|2b+|3C 2");
});

test("a control in a row may share its name with an element that is no control", async ({ page }) => {
  await page.goto(server.url);
  await expect(page.locator("[data-c]:not([data-enhanced])")).toHaveCount(0);
  await field(page, "Own 1").fill("A");
  await page.locator("a").click();
  await expect(page.locator("p")).toHaveText("Other");
  await page.goBack();
  await expect(page.locator("[data-c]:not([data-enhanced])")).toHaveCount(0);
  await page.waitForLoadState("load");
  await settled(page);
  await expect(page.locator(".named")).toHaveText("A,b");
});

test("text typed in a component wins over what its parent, which starts later, has stored", async ({ page }) => {
  await store(page, { text: "old" });
  await page.goto(new URL("/held/", server.url).href);
  await expect(page.locator("[data-enhanced]").first()).toBeAttached();
  await field(page, "Held").fill("new");
  await page.setViewportSize({ width: 1600, height: 800 });
  await expect(page.locator(".held")).toHaveText("new 1");
  await expect(field(page, "Held")).toHaveValue("new");
});

test("what a later parent has stored is written where nobody typed", async ({ page }) => {
  await store(page, { text: "old" });
  await page.goto(new URL("/held/", server.url).href);
  await page.setViewportSize({ width: 1600, height: 800 });
  await expect(page.locator(".held")).toHaveText("old 0");
  await expect(field(page, "Held")).toHaveValue("old");
});

test("text that is no number stays in its field", async ({ page }) => {
  await beforeScript(page, () => field(page, "Again").fill("abc"));
  await expect(field(page, "Again")).toHaveValue("abc");
  await expect(page.locator(".count")).toHaveText("NaN");
});

test("a choice made early in a row reaches the list where the author marks an option too", async ({ page }) => {
  await beforeScript(page, async () => {
    await field(page, "one 1").selectOption("a");
    await field(page, "many 1").selectOption("c");
  }, "/picks/");
  await expect(page.locator("b")).toHaveText(["a,a 1", "b,a 0", "c,a 1"]);
  await expect(field(page, "one 1")).toHaveValue("a");
  await field(page, "one 2").selectOption("c");
  await expect(page.locator(".one b")).toHaveText("a,c 2");
});

test("a component with a script of its own in a row of the build hears what was typed before, once", async ({ page }) => {
  await beforeScript(page, async () => {
    await field(page, "Own 2").fill("early");
    await field(page, "Told 1").fill("first");
    await field(page, "Deep 2").fill("under");
    await field(page, "Wide 1").fill("broad");
    await field(page, "Own box 2").fill("box");
  }, "/cells/");
  await expect(page.locator(".own i")).toHaveText(["", "early"]);
  await expect(page.locator(".told i")).toHaveText(["first", ""]);
  await page.getByRole("button", { name: "Add" }).click();
  await expect(page.locator(".own i")).toHaveText(["", "early", ""]);
  expect(await page.locator("p").evaluateAll((cells) => cells.map((cell) => cell.getAttribute("data-times")))).toEqual(["0", "1", "0", "1", "0", "1", "1", "0", "0"]);
  await expect(page.locator(".told b")).toHaveText("first,b");
  await expect(page.locator(".kinds b")).toHaveText(["Deep 2:under,Wide 1:broad", "Own box 2:box,"]);
  await expect(field(page, "Told 1")).toHaveValue("first");
  await field(page, "Own 1").fill("later");
  await expect(page.locator(".own i")).toHaveText(["later", "early", ""]);
});
