import { readFileSync } from "node:fs";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

test.describe.configure({ timeout: 120_000 });

const files: Readonly<Record<string, string>> = {
  ...devFiles,
  "src/values.tsx": `export function Day() {
  let on = $state(false);
  const css = $derived(on ? "color: red" : undefined);
  return <button id="day" type="button" class={on ? "on" : undefined} style={css} onClick={() => (on = !on)}>1</button>;
}
export function Days() {
  let on = $state(1);
  let rows = $state([1, 2]);
  return <div id="days"><button type="button" onClick={() => { on = 3 - on; rows = [...rows]; }}>x</button>{rows.map((row) => <b key={row} class={row === on && "on"} style={row === on ? "color: red" : undefined}>{row}</b>)}</div>;
}
export function Found() {
  let open = $state(false);
  return <div id="found"><button type="button" onClick={() => (open = !open)}>x</button><p hidden={open ? false : "until-found"}>Text</p><i hidden={open} /></div>;
}
export function Fixed({ word, ...rest }: { word: string; hidden?: string }) {
  return <div id="fixed"><p hidden="until-found">a</p><p hidden={word}>b</p><p {...rest}>c</p><p hidden>d</p></div>;
}
`,
  "src/given.tsx": `function Row({ live, texts }: { live: boolean; texts: string[] }) {
  return <ul>{[0, 1].map((at) => <li>{live ? <button type="button">{texts[at]!}</button> : <span>{texts[at]!}</span>}</li>)}</ul>;
}
export function List({ onPick, id }: { onPick?: () => void; id: string }) {
  let n = $state(0);
  const live = onPick !== undefined;
  const texts = $derived([\`\${n}\`, \`\${n + 1}\`]);
  return <div id={id}><button type="button" onClick={() => { n += 1; onPick?.(); }}>{n}</button><Row live={live} texts={texts} />{onPick !== undefined ? <em>{n}</em> : <i>{n}</i>}</div>;
}
function Shown({ day }: { day: number }) {
  return <output>{day}</output>;
}
export function Calendar({ selected = 0, onSelect, id }: { selected?: number; onSelect?: (day: number) => void; id: string }) {
  let own = $state(1);
  const chosen = $derived(onSelect !== undefined ? selected : own);
  const next = $derived(chosen + 1);
  return <p id={id}><button type="button" onClick={() => { own += 1; onSelect?.(next + 10); }}>x</button><Shown day={next} /></p>;
}
export function User() {
  let day = $state(5);
  return <div><List id="given" onPick={() => (day += 100)} /><List id="alone" /><Calendar id="held" selected={day} onSelect={(next) => (day = next)} /><Calendar id="own" /><b id="chosen">{day}</b></div>;
}
export function Item({ onOpenChange, id }: { id: string; onOpenChange?: (open: boolean, id: string, event: Event) => void }) {
  return <details id={id} onClick={(event) => onOpenChange?.(!event.currentTarget.open, id, event)}><summary>Title</summary>Text</details>;
}
export function Watched() {
  let said = $state("");
  return <div><Item id="one" onOpenChange={(open, id) => (said = \`\${id} \${open}\`)} /><b id="said">{said}</b></div>;
}
`,
  "src/places.tsx": `function Icon() {
  return <svg aria-hidden="true" />;
}
export function Places({ id, noted = false }: { id: string; noted?: boolean }) {
  let n = $state(1);
  let text = $state("");
  let open = $state(false);
  return (
    <div id={id}>
      <button type="button" onClick={() => { n += 1; text = text === "" ? "x" : ""; open = !open; }}>Next</button>
      <em>{n}<small>a</small></em>
      <i>{n}{noted && <small>note</small>}</i>
      <b>{noted ? <small>note</small> : null}{text}</b>
      <u><small>a</small>{text}<small>b</small>{n}</u>
      <p><Icon />{text}<small>a</small></p>
      <s>{open && <small>open</small>}{text}</s>
      <s>{text}<small>a</small>{open ? <small>yes</small> : <small>no</small>}{n}</s>
      <svg><text>{n}<tspan>a</tspan></text></svg>
    </div>
  );
}
export function Lines() {
  let rows = $state([{ id: 1, name: "" }, { id: 2, name: "b" }]);
  let title = $state("");
  return (
    <div id="lines">
      <button type="button" onClick={() => { rows = [{ id: 3, name: "" }, ...rows].map((row) => ({ ...row, name: row.name + "c" })); title += "t"; }}>Add</button>
      <button type="button" onClick={() => { rows = []; title = ""; }}>Clear</button>
      <ul>{title}<li>first</li>{rows.map((row) => <li key={row.id}>{row.name}<small>of</small>{row.id}</li>)}</ul>
    </div>
  );
}
export function Root() {
  let text = $state("");
  return <button id="root" type="button" onClick={() => (text += "x")}>{text}<small>a</small></button>;
}
export function Turns({ names }: { names: string[] }) {
  let at = $state(0);
  return <ol id="turns">{names.map((name, i) => <li><button type="button" onClick={() => (at = i)}>pick</button>{at === i ? name : ""}</li>)}</ol>;
}
`,
  "src/pages/index.tsx": `import { Places, Lines, Root, Turns } from "../places.tsx";
import { Day, Days, Found, Fixed } from "../values.tsx";
import { Item, User, Watched } from "../given.tsx";
export default function Page() {
  return <main><Day /><Days /><Found /><Fixed word={"until-" + "found"} hidden="until-found" /><User /><Watched /><Item id="two" /><Places id="bare" /><Places id="noted" noted /><Lines /><Root /><Turns names={["a", "b"]} /></main>;
}
`,
  "src/pages/plain.tsx": 'import { Item } from "../given.tsx";\nexport default function Page() {\n  return <main><Item id="two" /></main>;\n}\n',
};

const site = `built-values-${process.pid}`;
let server: StaticServer;
let root = "";
let problems: string[] = [];

test.beforeAll(async () => {
  root = writeSite(site, files);
  const result = await build({ root });
  expect(result.diagnostics).toEqual([]);
  server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
});
test.afterAll(async () => {
  await server?.close();
  removeSite(site);
});
test.beforeEach(({ page: on }) => {
  problems = [];
  on.on("pageerror", ({ message }) => problems.push(message));
});

async function values(on: Page): Promise<void> {
  const day = on.locator("#day");
  const isBare = async (element: Locator): Promise<void> => {
    await expect(element).not.toHaveAttribute("style");
    await expect(element).not.toHaveAttribute("class");
  };
  const isSet = async (element: Locator): Promise<void> => {
    await expect(element).toHaveAttribute("style", /color: red/);
    await expect(element).toHaveAttribute("class", "on");
  };
  await isBare(day);
  await day.click();
  await isSet(day);
  await day.click();
  await isBare(day);
  const [one, two] = [on.locator("#days b").first(), on.locator("#days b").last()];
  await isSet(one);
  await isBare(two);
  await on.locator("#days button").click();
  await isBare(one);
  await isSet(two);
  const text = on.locator("#found p");
  await expect(text).toHaveAttribute("hidden", "until-found");
  await on.locator("#found button").click();
  await expect(text).not.toHaveAttribute("hidden");
  await expect(on.locator("#found i")).toHaveAttribute("hidden", "");
  await on.locator("#found button").click();
  await expect(text).toHaveAttribute("hidden", "until-found");
  for (const [index, word] of ["until-found", "until-found", "until-found", ""].entries()) await expect(on.locator("#fixed p").nth(index)).toHaveAttribute("hidden", word);
}

async function given(on: Page): Promise<void> {
  await expect(on.locator("#given li button")).toHaveText(["0", "1"]);
  await expect(on.locator("#alone li span")).toHaveText(["0", "1"]);
  await on.locator("#given > button").click();
  await on.locator("#alone > button").click();
  await expect(on.locator("#given li button")).toHaveText(["1", "2"]);
  await expect(on.locator("#alone li span")).toHaveText(["1", "2"]);
  await expect(on.locator("#given em")).toHaveText("1");
  await expect(on.locator("#alone i")).toHaveText("1");
  await expect(on.locator("#chosen")).toHaveText("105");
  await expect(on.locator("#held output")).toHaveText("106");
  await on.locator("#held button").click();
  await expect(on.locator("#held output")).toHaveText("117");
  await on.locator("#own button").click();
  await expect(on.locator("#own output")).toHaveText("3");
  await on.locator("#one summary").click();
  await expect(on.locator("#said")).toHaveText("one true");
  await on.locator("#two summary").click();
  await expect(on.locator("#two")).toHaveAttribute("open", "");
  await expect(on.locator("#said")).toHaveText("one true");
  await expect(on.locator("#two")).not.toHaveAttribute("data-c");
}

const plain = (on: Page, css: string): Promise<string[]> =>
  on.locator(css).evaluateAll((found) => found.map((element) => (element as unknown as { innerHTML: string }).innerHTML.replace(/ (data-|aria-|type)[a-z]*="[^"]*"/g, "").replace(/<template>.*?<\/template>/g, "")));

async function places(on: Page): Promise<void> {
  const shown = (n: number, text: string, open: boolean, note: string): string[] => [
    `${n}<small>a</small>`,
    `${n}${note}`,
    `${note}${text}`,
    `<small>a</small>${text}<small>b</small>${n}`,
    `<svg></svg>${text}<small>a</small>`,
    `${open ? "<small>open</small>" : ""}${text}`,
    `${text}<small>a</small><small>${open ? "yes" : "no"}</small>${n}`,
  ];
  for (const [id, note] of [["bare", ""], ["noted", "<small>note</small>"]] as const) {
    const css = `#${id} > :not(button, svg)`;
    expect(await plain(on, css)).toEqual(shown(1, "", false, note));
    for (const [n, text] of [[2, "x"], [3, ""], [4, "x"]] as const) {
      await on.locator(`#${id} button`).click();
      expect(await plain(on, css)).toEqual(shown(n, text, text !== "", note));
      await expect(on.locator(`#${id} text`)).toHaveText(`${n}a`);
    }
  }
  const lines = on.locator("#lines button");
  const rows = "#lines li:not(:first-child)";
  expect(await plain(on, rows)).toEqual(["<small>of</small>1", "b<small>of</small>2"]);
  await lines.first().click();
  expect(await plain(on, rows)).toEqual(["c<small>of</small>3", "c<small>of</small>1", "bc<small>of</small>2"]);
  expect((await plain(on, "#lines ul"))[0]).toMatch(/^t<li>first/);
  await lines.last().click();
  expect(await plain(on, "#lines ul")).toEqual(["<li>first</li>"]);
  await lines.first().click();
  expect(await plain(on, "#lines ul")).toEqual(["t<li>first</li><li>c<small>of</small>3</li>"]);
  const own = on.locator("#root");
  await own.click();
  await own.click();
  expect(await plain(on, "#root")).toEqual(["xx<small>a</small>"]);
  const turn = on.locator("#turns button");
  await turn.last().click();
  expect(await plain(on, "#turns li")).toEqual(["<button>pick</button>", "<button>pick</button>b"]);
  await turn.first().click();
  expect(await plain(on, "#turns li")).toEqual(["<button>pick</button>a", "<button>pick</button>"]);
  await own.evaluate((element) => {
    const { firstChild: text, ownerDocument: page } = element as unknown as { firstChild: { replaceWith(node: unknown): void }; ownerDocument: { createElement(name: string): { textContent: string } } };
    text.replaceWith(Object.assign(page.createElement("font"), { textContent: "translated" }));
  });
  await own.click();
  await expect(own).toHaveText("xxxa");
}

const parts = [
  ["a text that touches elements alone stands with no element around it", places],
  ["a style and a class without a value are no attributes, and `hidden` keeps its word", values],
  ["whether a handler is given is known in the build", given],
] as const;

for (const [name, drive] of parts) {
  test(name, async ({ page: on }) => {
    await on.goto(server.url);
    await expect(on.locator("#day")).toHaveAttribute("data-enhanced", "");
    await drive(on);
    expect(problems).toEqual([]);
  });
}

test("a page where no use gives the handler has no script", () => {
  expect(readFileSync(`${root}/dist/plain/index.html`, "utf8")).not.toContain("<script");
});

test("the dev server does the same", async ({ page: on }, info) => {
  const name = `built-values-dev-${info.project.name}-${info.workerIndex}`;
  const project: DevProject = await openDev(writeSite(name, files));
  try {
    for (const [, drive] of parts) {
      await on.goto(project.url);
      await expect(on.locator("#day"), project.log.join("\n")).toHaveAttribute("data-enhanced", "");
      await drive(on);
    }
    expect(problems).toEqual([]);
    await expect(on.locator("stato-overlay")).toHaveCount(0);
  } finally {
    await project.close();
    removeSite(name);
  }
});
