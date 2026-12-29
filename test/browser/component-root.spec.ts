import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const page = (imports: string, body: string): string => `${imports}\nexport default function Page() {\n  return <main>${body}</main>;\n}\n`;

const files: Readonly<Record<string, string>> = {
  ...devFiles,
  "src/shared.ts": 'export const cart = $store({ size: 1 });\nexport const Tone = $context.live<{ name: string }>();\n',
  "src/components/panel.tsx": `import type { Children } from "statosphere";
export function Panel({ open, label, onToggle, children }: { open: boolean; label: string; onToggle: () => void; children: Children }) {
  let hits = $state(0);
  return <section class="panel" aria-expanded={open}>
    <button type="button" onClick={() => { hits += 1; onToggle(); }}>{label}</button>
    <output>{hits}</output>
    {children}
  </section>;
}
`,
  "src/components/drawer.tsx": `import { Panel } from "./panel.tsx";
export function Drawer({ start, label }: { start: boolean; label: string }) {
  let open = $state(start);
  return <Panel open={open} label={label} onToggle={() => (open = !open)}><em>{open ? "in" : "out"}</em></Panel>;
}
`,
  "src/components/deep.tsx": `import { cart, Tone } from "../shared.ts";
import { Drawer } from "./drawer.tsx";
export function Middle({ label }: { label: string }) {
  return <Drawer start label={label} />;
}
export function Outer({ label }: { label: string }) {
  $client(() => { document.title = label; });
  return <Middle label={label} />;
}
export function Size({ n }: { n: number }) {
  return <b class="size" title={String(cart.size)}>{n}</b>;
}
export function Twice({ start }: { start: number }) {
  let n = $state(start);
  $client(() => { addEventListener("bump", () => { n += 1; cart.size += 1; }); });
  return <Size n={n * 2} />;
}
export function Toned() {
  const tone = $use(Tone);
  return <i class="toned">{tone.name}</i>;
}
export function Shell({ children }: { children: import("statosphere").Children }) {
  let count = $state(0);
  return <div class="shell"><button type="button" onClick={() => (count += 1)}>{count}</button>{children}</div>;
}
export function Theme() {
  let name = $state("red");
  $client(() => { addEventListener("bump", () => { name = "blue"; }); });
  return <Shell><Tone.Provider value={{ name }}><Toned /></Tone.Provider></Shell>;
}
`,
  "src/components/press.tsx": `export function Press({ onClick, label }: { onClick: () => void; label: string }) {
  let own = $state(0);
  return <button type="button" class="press" title={String(own)} onClick={() => { own += 1; onClick(); }}>{label}</button>;
}
`,
  "src/components/pressed.tsx": `import { Press } from "./press.tsx";
function Box({ size }: { size: number }) {
  let n = $state(0);
  return <div class="box" title={String(size)}><Press label={"n" + n} onClick={() => (n += 1)} /></div>;
}
export function Boxed() {
  let size = $state(1);
  $client(() => { addEventListener("bump", () => { size += 1; }); });
  return <Box size={size} />;
}
`,
  "src/components/watched.tsx": `import type { Children } from "statosphere";
function Watch({ children, name }: { children: Children; name: string }) {
  return <form onChange={() => { document.title = name; }}>{children}<hr /></form>;
}
function Chip({ onPress }: { onPress?: () => void }) {
  return <button type="button" onClick={onPress}>x</button>;
}
export function Watched() {
  return <Watch name="changed"><input /><Chip onPress={() => { document.title = "pressed"; }} /></Watch>;
}
`,
  "src/pages/watched.tsx": page('import { Watched } from "../components/watched.tsx";', "<Watched />"),
  "src/pages/bare.tsx": 'import { Panel } from "../components/panel.tsx";\nexport default function () {\n  let open = $state(false);\n  return <Panel open={open} label="Bare" onToggle={() => (open = !open)}><em>{open ? "in" : "out"}</em></Panel>;\n}\n',
  "src/pages/index.tsx": page('import { Drawer } from "../components/drawer.tsx";\nimport { Outer, Theme, Twice } from "../components/deep.tsx";\nimport { Boxed } from "../components/pressed.tsx";', '<div id="one"><Drawer start={false} label="More" /></div><div id="two"><Outer label="Deep" /></div><Twice start={2} /><Theme /><Boxed />'),
};

const site = `component-root-${process.pid}`;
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

async function drive(on: Page): Promise<void> {
  const one = on.locator("#one section");
  await expect(one).toHaveAttribute("data-enhanced", "");
  await expect(one).toHaveAttribute("aria-expanded", "false");
  await one.getByRole("button").click();
  await expect(one).toHaveAttribute("aria-expanded", "true");
  await expect(one.locator("output")).toHaveText("1");
  await expect(one.locator("em")).toHaveText("in");
  await one.getByRole("button").click();
  await expect(one).toHaveAttribute("aria-expanded", "false");
  await expect(one.locator("output")).toHaveText("2");
  const two = on.locator("#two section");
  await expect(on).toHaveTitle("Deep");
  await two.getByRole("button").click();
  await expect(two).toHaveAttribute("aria-expanded", "false");
  await expect(two.locator("em")).toHaveText("out");
  await expect(two.locator("output")).toHaveText("1");
  await expect(on.locator(".size")).toHaveText("4");
  await expect(on.locator(".toned")).toHaveText("red");
  await on.evaluate('dispatchEvent(new Event("bump"))');
  await expect(on.locator(".size")).toHaveText("6");
  await expect(on.locator(".size")).toHaveAttribute("title", "2");
  await expect(on.locator(".toned")).toHaveText("blue");
  await on.locator(".shell > button").click();
  await expect(on.locator(".shell > button")).toHaveText("1");
  expect(problems).toEqual([]);
}

test("a live component whose root is another one shares its element, and both work", async ({ page: on }) => {
  await on.goto(server.url);
  await drive(on);
});

test("a page with no name may return a live component too", async ({ page: on }) => {
  await on.goto(`${server.url.replace(/\/$/, "")}/bare/`);
  const panel = on.locator("section.panel");
  await panel.getByRole("button").click();
  await expect(panel).toHaveAttribute("aria-expanded", "true");
  await expect(panel.locator("em")).toHaveText("in");
  expect(problems).toEqual([]);
});

test("a component that returns one with a captured value and elements after its children", async ({ page: on }) => {
  await on.goto(`${server.url.replace(/\/$/, "")}/watched/`);
  await on.getByRole("button").click();
  await expect(on).toHaveTitle("pressed");
  await on.locator("input").fill("a");
  await on.locator("input").blur();
  await expect(on).toHaveTitle("changed");
  expect(problems).toEqual([]);
});

test("the page has one root for each such pair, and no added element", () => {
  const html = readFileSync(`${root}/dist/index.html`, "utf8");
  expect(html.match(/ data-b="/g)?.length).toBe(5);
  expect(html).toMatch(/<div id="one"><section class="panel" aria-expanded="false" data-c="[a-z]+" data-p="\[false\]" data-b="[a-z]+">/);
});

test("the dev server runs the same pair, and an edit of the inner one restarts both", async ({ page: on }, info) => {
  test.setTimeout(30_000);
  const name = `component-root-dev-${info.project.name}-${info.workerIndex}`;
  const project: DevProject = await openDev(writeSite(name, files));
  try {
    await on.goto(project.url);
    await drive(on);
    project.edit("src/components/panel.tsx", "hits += 1", "hits += 10");
    const one = on.locator("#one section");
    await expect(async () => {
      const before = Number(await one.locator("output").textContent());
      await one.getByRole("button").click();
      expect(Number(await one.locator("output").textContent()) - before).toBe(10);
    }).toPass();
    await expect(one.locator("em")).toHaveText((await one.getAttribute("aria-expanded")) === "true" ? "in" : "out");
    project.edit("src/components/press.tsx", "{label}", "{label}!");
    const press = on.locator(".press");
    await expect(press).toHaveText(/!$/);
    const shown = Number((await press.textContent())?.slice(1, -1));
    await press.click();
    await expect(press).toHaveText(`n${shown + 1}!`);
    expect(problems).toEqual([]);
    await on.goto(`${project.url}?explain`);
    const label = on.locator("stato-overlay .label").filter({ hasText: "Drawer" }).first();
    await expect(label).toContainText(/Drawer {2}\d+ bytes, load eager, 7 captured\n {2}start: false\nPanel {2}\d+ bytes, load eager, /);
  } finally {
    await project.close();
    removeSite(name);
  }
});
