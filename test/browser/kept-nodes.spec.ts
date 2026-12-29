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
    pressed("Beside", "let down = $state(false);", "down = !down;", 'Now {down ? "down" : "up"} here'),
    pressed("Side", 'let on = $state(true);\n  let text = $state("a");', 'text += "b"; on = true;', "{on && <b>{text}</b>}"),
    pressed("Rows", 'let rows = $state([{ id: 1, text: "a" }]);', 'rows = rows.map((row) => ({ ...row, text: row.text + "b" }));', "{rows.map((row) => <b key={row.id}>{row.text}</b>)}"),
    `export function Edited() {
  let text = $state("first");
  let n = $state(1);
  return <div id="edited"><p contenteditable>{text}</p><div contenteditable><b>{n}</b></div><button type="button" onClick={() => { text = "next"; n += 1; }}>Set</button></div>;
}
`,
  ].join(""),
  "src/pages/index.tsx": `import { Same, Other, Count, Empty, Beside, Side, Rows, Edited } from "../press.tsx";
export default function Page() {
  return <main><Same /><Other /><Count /><Empty /><Beside /><Side /><Rows /><Edited /></main>;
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

const parts = [
  ["a press keeps its click while a text under it is written", press],
  ["a text the visitor edited gives way to the state", edit],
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
