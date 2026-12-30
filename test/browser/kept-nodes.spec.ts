import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

test.describe.configure({ timeout: 120_000 });

const pressed = (name: string, state: string, change: string, text: string, tag = "span"): string => `export function ${name}() {
  ${state}
  let clicks = $state(0);
  return <div id="${name.toLowerCase()}"><button type="button" onMouseDown={() => { ${change} }} onClick={() => (clicks += 1)}>${text}</button><${tag}>{clicks}</${tag}></div>;
}
`;

const files: Readonly<Record<string, string>> = {
  ...devFiles,
  "src/press.tsx": [
    pressed("Same", 'let down = $state(false);\n  const label = $derived({ text: down ? "Pick" : "Pick" });', "down = !down;", "{label.text}"),
    pressed("Other", "let down = $state(false);", "down = !down;", '{down ? "Pressed" : "Pick"}'),
    pressed("Count", "let n = $state(0);", "n += 1;", "{n}"),
    pressed("Empty", 'let text = $state("");', 'text += "x";', "{text}"),
    pressed("Refilled", 'let text = $state("ab");', 'text = ""; setTimeout(() => (text = "abb"), 60);', "{text}"),
    pressed("Beside", "let down = $state(false);", "down = !down;", 'Now {down ? "down" : "up"} here'),
    pressed("Side", 'let on = $state(true);\n  let text = $state("a");', 'text += "b"; on = true;', "{on && <b>{text}</b>}"),
    pressed("Rows", 'let rows = $state([{ id: 1, text: "a" }]);', 'rows = rows.map((row) => ({ ...row, text: row.text + "b" }));', "{rows.map((row) => <b key={row.id}>{row.text}</b>)}"),
    `export function Edited() {
  let text = $state("first");
  let n = $state(1);
  return <div id="edited"><p contenteditable>{text}</p><div contenteditable><b>{n}</b></div><button type="button" onClick={() => { text = "next"; n += 1; }}>Set</button></div>;
}
`,
    `const items = [5, 7];
export function Shapes() {
  let n = $state(0);
  let at = $state(0);
  const sale = $derived(n > 9);
  return <div id="shapes"><button type="button" onClick={() => { n += 1; at = at === 0 ? 9 : 1; }}>Set</button><div>{n > 0 && <span class="badge">{n}<small>new</small></span>}</div><p>{n}{sale && <b>!</b>} items</p><i>{items[at] as number}</i><p>{n}<font-icon>x</font-icon></p><em>{n}</em></div>;
}
`,
    `export function Number() {
  let n = $state(12);
  return <button type="button" class="foreign" onClick={() => (n += 1)}>{n}</button>;
}
export function Word() {
  let n = $state(12);
  return <button type="button" class="foreign" onClick={() => (n += 1)}>{\`w\${n}\`}</button>;
}
export function Both() {
  let n = $state(12);
  return <div><button type="button" onClick={() => (n += 1)}><b class="foreign">{n}</b></button><b class="foreign">{\`w\${n}\`}</b></div>;
}
`,
  ].join(""),
  "src/pages/index.tsx": `import { Same, Other, Count, Empty, Refilled, Beside, Side, Rows, Edited, Shapes, Number, Word, Both } from "../press.tsx";
export default function Page() {
  return <main><Same /><Other /><Count /><Empty /><Refilled /><Beside /><Side /><Rows /><Edited /><Shapes />{[0, 1, 2, 3].map(() => <div><Number /><Word /><Both /></div>)}</main>;
}
`,
};

const site = `kept-nodes-${process.pid}`;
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

async function press(on: Page): Promise<void> {
  for (const [id, first, second] of [
    ["same", "Pick", "Pick"],
    ["other", "Pressed", "Pick"],
    ["count", "1", "2"],
    ["empty", "x", "xx"],
    ["beside", "Now down here", "Now up here"],
    ["side", "ab", "abb"],
    ["rows", "ab", "abb"],
  ] as const) {
    const button = on.locator(`#${id} button`);
    await button.scrollIntoViewIfNeeded();
    for (const [index, text] of [first, second].entries()) {
      const inner = button.locator("b, span");
      const box = await ((await inner.count()) > 0 ? inner.first() : button).boundingBox();
      expect(box).not.toBeNull();
      const { x, y, width, height } = box as { x: number; y: number; width: number; height: number };
      await on.mouse.move(x + width / 2, y + height / 2);
      await on.mouse.down();
      await expect(button, id).toHaveText(text);
      await on.mouse.up();
      await expect(on.locator(`#${id} > span`), id).toHaveText(String(index + 1));
    }
  }
}

async function refill(on: Page): Promise<void> {
  const button = on.locator("#refilled button");
  await button.scrollIntoViewIfNeeded();
  await button.evaluate((element) => ((globalThis as unknown as { held: unknown }).held = (element as unknown as { firstChild: unknown }).firstChild));
  const box = await button.boundingBox();
  await on.mouse.move((box?.x ?? 0) + (box?.width ?? 0) / 2, (box?.y ?? 0) + (box?.height ?? 0) / 2);
  await on.mouse.down();
  await expect(button).toHaveText("");
  await expect(button).toHaveText("abb");
  await on.mouse.up();
  await expect(on.locator("#refilled > span")).toHaveText("1");
  expect(await button.evaluate((element) => (element as unknown as { firstChild: unknown }).firstChild === (globalThis as unknown as { held: unknown }).held)).toBe(true);
}

async function edit(on: Page): Promise<void> {
  const text = on.locator("#edited p");
  const number = on.locator("#edited b");
  const set = on.locator("#edited button");
  await text.evaluate((element) => ((element as unknown as { innerHTML: string }).innerHTML = "one<div>two</div>"));
  await number.evaluate((element) => ((element as unknown as { innerHTML: string }).innerHTML = "<br>"));
  await set.click();
  expect(await text.innerHTML()).toBe("next");
  expect(await number.innerHTML()).toBe("2");
  await text.evaluate((element) => ((element as unknown as { innerHTML: string }).innerHTML = "<br>"));
  await number.evaluate((element) => ((element as unknown as { innerHTML: string }).innerHTML = "7<i>8</i>"));
  await set.click();
  expect(await text.innerHTML()).toBe("next");
  expect(await number.innerHTML()).toBe("3");
}

async function shapes(on: Page): Promise<void> {
  const read = () => on.locator("#shapes").evaluate((element) => [...element.children].slice(1).map(({ textContent }) => textContent));
  expect(await read()).toEqual(["", "0 items", "5", "0x", "0"]);
  await on.locator("#shapes em").evaluate((element) => ((element as unknown as { innerHTML: string }).innerHTML = "<font>0</font>"));
  await on.locator("#shapes button").click();
  expect(await read()).toEqual(["1new", "1 items", "", "1x", "1"]);
  await on.locator("#shapes button").click();
  expect(await read()).toEqual(["2new", "2 items", "7", "2x", "2"]);
  expect(await on.locator("#shapes .badge").innerHTML()).toMatch(/^<span[^>]*>2<\/span><small>new<\/small>$/);
}

async function foreign(on: Page): Promise<void> {
  const texts = on.locator(".foreign");
  await on.evaluate(`document.querySelectorAll(".foreign").forEach((element, at) => {
    const text = element.firstChild;
    const change = Math.floor(at / 4);
    if (change === 0) text.splitText(1);
    if (change === 1) element.append(document.createComment("x"));
    if (change === 2) element.append(Object.assign(document.createElement("mark"), { textContent: "x" }));
    if (change === 3) element.insertBefore(document.createElement("font"), text).append(text);
  })`);
  expect(await on.evaluate(`[...document.querySelectorAll(".foreign")].map(({ childNodes }) => childNodes.length).join("")`)).toBe("2222222222221111");
  for (const n of ["13", "14"]) {
    for (const button of await on.locator("button.foreign, button:has(.foreign)").all()) await button.click();
    await expect(texts).toHaveText([0, 1, 2, 3].flatMap(() => [n, `w${n}`, n, `w${n}`]));
  }
}

const parts = [
  ["a press keeps its click while a text under it is written", press],
  ["a press keeps its click while a text under it is emptied and filled again", refill],
  ["a text the visitor edited gives way to the state", edit],
  ["a text of each shape is written where it stands", shapes],
  ["a text that an extension has split, marked or wrapped, or put a comment beside, shows the value", foreign],
] as const;

for (const [name, drive] of parts) {
  test(name, async ({ page: on }) => {
    await on.goto(server.url);
    await expect(on.locator("#same")).toHaveAttribute("data-enhanced", "");
    await drive(on);
    expect(problems).toEqual([]);
  });
}

test("the dev server does the same", async ({ page: on }, info) => {
  const name = `kept-nodes-dev-${info.project.name}-${info.workerIndex}`;
  const project: DevProject = await openDev(writeSite(name, files));
  try {
    for (const [, drive] of parts) {
      await on.goto(project.url);
      await expect(on.locator("#same"), project.log.join("\n")).toHaveAttribute("data-enhanced", "");
      await drive(on);
    }
    expect(problems).toEqual([]);
    await expect(on.locator("stato-overlay")).toHaveCount(0);
  } finally {
    await project.close();
    removeSite(name);
  }
});
