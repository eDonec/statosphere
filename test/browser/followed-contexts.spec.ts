import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const files: Readonly<Record<string, string>> = {
  ...devFiles,
  "src/components/menu.tsx": `import type { Children } from "statosphere";
export const Menu = $context.live<{ open: boolean; label: string; onOpenChange?: (open: boolean) => void; close: () => void }>();
export function Root({ open, onOpenChange, children }: { open: boolean; onOpenChange?: (open: boolean) => void; children: Children }) {
  const label = $derived(open ? "Close" : "Open");
  return <Menu.Provider value={{ open, label, onOpenChange, close: () => onOpenChange?.(false) }}>{children}</Menu.Provider>;
}
export function Trigger({ name }: { name: string }) {
  const menu = $use(Menu);
  return <button type="button" aria-expanded={menu.open} onClick={() => menu.onOpenChange?.(!menu.open)}>{menu.label} {name}</button>;
}
export function Shut({ name }: { name: string }) {
  const menu = $use(Menu);
  return <button type="button" onClick={() => menu.close()}>Shut {name}</button>;
}
`,
  "src/components/progress.tsx": `import type { Children } from "statosphere";
export const Bar = $context<{ value: number; max: number }>({ value: 0, max: 100 });
export const Share = $context<{ percent: number }>({ percent: 0 });
export function Progress({ value, max = 200, children }: { value: number; max?: number; children: Children }) {
  return <div role="progressbar" aria-valuenow={value}><Bar.Provider value={{ value, max }}>{children}</Bar.Provider></div>;
}
export function Percent({ children }: { children: Children }) {
  const bar = $use(Bar);
  return <p><Share.Provider value={{ percent: (bar.value / bar.max) * 100 }}>{children}</Share.Provider></p>;
}
export function Value() {
  const bar = $use(Bar);
  return <span class="value">{bar.value}</span>;
}
export function PercentValue() {
  const share = $use(Share);
  return <span class="percent">{share.percent}</span>;
}
export function Log() {
  const bar = $use(Bar);
  let seen = $state("");
  $effect(() => { document.documentElement.dataset.bar = String(bar.value); });
  return <button type="button" class="log" onClick={() => (seen += bar.value + ";")}>log {seen}</button>;
}
`,
  "src/components/demo.tsx": `import { Root, Shut, Trigger } from "./menu.tsx";
import { Log, Percent, PercentValue, Progress, Value } from "./progress.tsx";
export function Held({ name }: { name: string }) {
  let open = $state(false);
  return <section><Root open={open} onOpenChange={(next) => (open = next)}><Trigger name={name} /><Shut name={name} /></Root><output class={name}>{String(open)}</output></section>;
}
export function Demo() {
  let value = $state(10);
  let shown = $state(false);
  return (
    <section id="demo">
      <Progress value={value}><Value /><Percent><PercentValue /></Percent><Log /><Progress value={4}><Value /><Log /></Progress></Progress>
      {shown && <div class="side"><Progress value={value * 2}><Value /></Progress></div>}
      <button type="button" onClick={() => (value = 66)}>Set</button>
      <button type="button" onClick={() => (shown = true)}>Show</button>
    </section>
  );
}
`,
  "src/pages/index.tsx": `import { Demo, Held } from "../components/demo.tsx";
export default () => <main><Held name="a" /><Held name="b" /><Demo /></main>;
`,
  "src/pages/still.tsx": `import { Percent, PercentValue, Progress, Value } from "../components/progress.tsx";
export default () => <main><Progress value={50}><Value /><Percent><PercentValue /></Percent></Progress><Value /></main>;
`,
};

const site = `followed-contexts-${process.pid}`;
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

const button = (on: Page, name: string) => on.getByRole("button", { name, exact: true });
const values = (on: Page, kind: "value" | "percent", expected: string[]) => expect(on.locator(`#demo > [role=progressbar] .${kind}`)).toHaveText(expected);

async function drive(on: Page): Promise<void> {
  await button(on, "Open a").click();
  await expect(button(on, "Close a")).toHaveAttribute("aria-expanded", "true");
  await expect(button(on, "Open b")).toHaveAttribute("aria-expanded", "false");
  await expect(on.locator("output.a")).toHaveText("true");
  await button(on, "Shut a").click();
  await expect(button(on, "Open a")).toBeVisible();
  await expect(on.locator("output.a")).toHaveText("false");

  await values(on, "value", ["10", "4"]);
  await button(on, "Set").click();
  await values(on, "value", ["66", "4"]);
  await values(on, "percent", ["33"]);
  await expect(on.locator("[role=progressbar]").first()).toHaveAttribute("aria-valuenow", "66");
  await expect(on.locator("html")).toHaveAttribute("data-bar", "66");
  await on.locator(".log").first().click();
  await on.locator(".log").last().click();
  await expect(on.locator(".log")).toHaveText(["log 66;", "log 4;"]);
  await button(on, "Show").click();
  await expect(on.locator(".side .value")).toHaveText("132");
  expect(problems).toEqual([]);
}

test("what a parent holds reaches the readers of a provider, and they call its handlers", async ({ page: on }) => {
  await on.goto(server.url);
  await drive(on);
});

test("a text of a field keeps its node, so a press that changes it keeps its click", async ({ page: on }) => {
  await on.goto(server.url);
  await expect(on.locator("section[data-enhanced] [data-enhanced] .value").first()).toBeAttached();
  await on.evaluate('window.kept = [...document.querySelectorAll("#demo .value, #demo .percent")].map((node) => node.lastChild)');
  await on.getByRole("button", { name: "Set" }).click();
  await expect(on.locator("#demo .value").first()).toHaveText("66");
  expect(await on.evaluate("window.kept.map((node) => [node.isConnected, node.textContent])")).toEqual([[true, "66"], [true, "33"], [true, "4"]]);
});

test("a page whose providers follow nothing has no script", () => {
  const html = readFileSync(`${root}/dist/still/index.html`, "utf8");
  expect(html).toMatch(/<main><div role="progressbar" aria-valuenow="50"><span class="value">50<\/span><p><span class="percent">25<\/span><\/p><\/div><span class="value">0<\/span><\/main>/);
  expect(html).not.toContain("<script");
});

test("the dev server runs them, and an edit that makes a context follow reaches its readers", async ({ page: on }, info) => {
  test.setTimeout(30_000);
  const name = `followed-contexts-dev-${info.project.name}-${info.workerIndex}`;
  const project: DevProject = await openDev(writeSite(name, files));
  try {
    await on.goto(project.url);
    await drive(on);
    project.edit("src/components/progress.tsx", '"value">{bar.value}<', '"value">={bar.value}<');
    await values(on, "value", ["=66", "=4"]);
    project.edit("src/components/demo.tsx", "<Progress value={4}>", "<Progress value={value + 1}>");
    await values(on, "value", ["=66", "=67"]);
    await on.reload();
    await button(on, "Set").click();
    await values(on, "value", ["=66", "=67"]);
    project.edit("src/components/demo.tsx", "<Progress value={value}><Value />", "<Progress value={5}><Value />");
    await values(on, "value", ["=5", "=67"]);
    expect(problems).toEqual([]);
  } finally {
    await project.close();
    removeSite(name);
  }
});
