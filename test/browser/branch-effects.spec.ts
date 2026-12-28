import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const parts = `import type { Children } from "statosphere";
declare global { var log: string[]; }
export const store = $store({ shared: 0 });
const note = (text: string) => (globalThis.log ??= []).push(text);
function Lock({ name }: { name: string }) {
  $effect(() => { note("in " + name); return () => note("out " + name); });
  return <i>{name}</i>;
}
function Count({ by }: { by: number }) {
  let n = $state(0);
  let closed = $state("never");
  const got = $resource(async () => { note("fetch"); return by; });
  $effect(() => { note("n " + n * by); });
  $effect(() => { note("shared " + store.shared); return () => { closed = "once"; }; });
  return <p><button type="button" class="count" onClick={() => (n += 1)}>{n}</button><output>{closed}</output><s>{got.value ?? 0}</s></p>;
}
function Row({ name }: { name: string }) {
  let on = $state(false);
  $effect(() => { note("row " + name); return () => note("gone " + name); });
  return <li class={on ? "on" : "off"} onClick={() => (on = !on)}>{name}</li>;
}
function Still({ name }: { name: string }) {
  let on = $state(false);
  $effect(() => { note("still"); return () => note("moved"); });
  return <li class={on ? "on" : "off"} onClick={() => (on = !on)}>{name}</li>;
}
export const items = $store({ list: ["a"] });
function Rows() {
  return <ul>{items.list.map((x) => <Row key={x} name={x} />)}</ul>;
}
function Stills() {
  return <ol>{items.list.map((x) => <Still key={x} name={x} />)}</ol>;
}
function Fold({ children }: { children: Children }) {
  let open = $state(false);
  return <section><button type="button" class="fold" onClick={() => (open = !open)}>fold</button>{open && <div>{children}</div>}</section>;
}
function Outer() {
  let n = $state(0);
  $effect(() => { note("outer " + n); return () => note("outer out"); });
  return <Lock name={"root"} />;
}
export function App() {
  let open = $state(false);
  let by = $state(1);
  const kept = <Lock name="kept" />;
  return <main>
    <button type="button" class="open" onClick={() => (open = !open)}>open</button>
    <button type="button" class="by" onClick={() => (by += 1)}>{by}</button>
    <button type="button" class="share" onClick={() => (store.shared += 1)}>share</button>
    <button type="button" class="item" onClick={() => (items.list = [...items.list, "b"])}>item</button>
    <Lock name="always" />
    {open && <div class="side"><Lock name="modal" /><Count by={by} /><Rows /><Stills /><Outer />{kept}</div>}
    <Fold><Lock name="child" /></Fold>
  </main>;
}
`;

const files = {
  ...devFiles,
  "src/parts.tsx": parts,
  "src/pages/index.tsx": 'import { App } from "../parts.tsx";\nexport default function Page() { return <App />; }',
};

async function logged(on: Page): Promise<string[]> {
  return on.evaluate(async () => {
    await new Promise((done) => setTimeout(done, 60));
    return (globalThis as unknown as { log: string[] }).log.splice(0).sort();
  });
}

async function drive(on: Page): Promise<void> {
  await expect(on.locator("main")).toHaveAttribute("data-enhanced", "");
  expect(await logged(on)).toEqual(["in always"]);
  await on.locator(".open").click();
  expect(await logged(on)).toEqual(["fetch", "in kept", "in modal", "in root", "n 0", "outer 0", "row a", "shared 0", "still"]);
  await on.locator(".count").click();
  await on.locator("ul li").click();
  expect(await logged(on)).toEqual(["n 1"]);
  await expect(on.locator("output")).toHaveText("never");

  await on.locator(".open").click();
  expect(await logged(on)).toEqual(["gone a", "moved", "out kept", "out modal", "out root", "outer out"]);
  await on.locator(".share").click();
  await on.locator(".item").click();
  expect(await logged(on)).toEqual([]);

  await on.locator(".open").click();
  expect(await logged(on)).toEqual(["in kept", "in modal", "in root", "n 1", "outer 0", "row a", "row b", "shared 1", "still", "still"]);
  await expect(on.locator(".count")).toHaveText("1");
  await expect(on.locator("output")).toHaveText("once");
  await expect(on.locator("ul li")).toHaveClass(["on", "off"]);

  await on.locator(".by").click();
  expect(await logged(on)).toEqual(["fetch", "n 2"]);

  await on.locator(".open").evaluate((button: { click(): void }) => {
    button.click();
    button.click();
  });
  expect(await logged(on)).toEqual([]);

  await on.locator(".fold").click();
  expect(await logged(on)).toEqual(["in child"]);
  await on.locator(".fold").click();
  expect(await logged(on)).toEqual(["out child"]);
}

let problems: string[] = [];
test.beforeEach(({ page: on }) => {
  problems = [];
  on.on("pageerror", (error) => problems.push(error.message));
});

test("effects stop while the branch around them is hidden, and run again when it is shown", async ({ page: on }, info) => {
  const name = `branch-effects-${info.project.name}-${info.workerIndex}`;
  const root = writeSite(name, files);
  const result = await build({ root });
  expect(result.ok).toBe(true);
  const server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
  try {
    await on.goto(server.url);
    await drive(on);
    expect(problems).toEqual([]);
  } finally {
    await server.close();
    removeSite(name);
  }
});

test("the dev server does the same, and a replaced instance stops watching", async ({ page: on }, info) => {
  test.setTimeout(30_000);
  const name = `branch-effects-dev-${info.project.name}-${info.workerIndex}`;
  const project: DevProject = await openDev(writeSite(name, files));
  try {
    await on.goto(project.url);
    await drive(on);
    project.edit("src/parts.tsx", "<i>{name}</i>", "<b>{name}</b>");
    await expect(on.locator("main > b")).toHaveText("always");
    await logged(on);
    await on.locator(".fold").click();
    expect(await logged(on)).toEqual(["in child"]);
    await on.locator(".fold").click();
    expect(await logged(on)).toEqual(["out child"]);
    expect(problems).toEqual([]);
  } finally {
    await project.close();
    removeSite(name);
  }
});
