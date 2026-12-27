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
  "src/marks.client.ts": `export default (root: HTMLElement) => {
  root.dataset.marked = String(Number(root.dataset.marked ?? 0) + 1);
};
`,
  "src/components/card.tsx": `import { cart, Tone } from "../shared.ts";
export function Counter({ step }: { step: number }) {
  let n = $state(0);
  return <button type="button" class="counter" onClick={() => (n += step)}>{n}</button>;
}
export function Card({ name, visits }: { name: string; visits: number }) {
  let open = $state(false);
  const label = $derived(name.toUpperCase());
  return <article>
    <h2 title={name.trim()}>{label}</h2>
    <button type="button" class="more" onClick={() => (open = !open)}>{open ? "Less" : "More"}</button>
    {open && <p>{visits.toFixed(0)} visits <Counter step={2} /></p>}
    {name.length > 3 ? <u>long</u> : <s>short</s>}
  </article>;
}
export function Toned() {
  const tone = $use(Tone);
  return <i class="toned">{tone.name} {cart.size}</i>;
}
export function Panel({ children }: { children: import("statosphere").Children }) {
  let hits = $state(0);
  return <div class="panel"><button type="button" onClick={() => (hits += 1)}>{hits}</button>{children}</div>;
}
export function Tree({ depth }: { depth: number }) {
  let open = $state(false);
  let n = $state(0);
  return <section class="tree">
    <button type="button" class="open" onClick={() => (open = !open)}>{open ? "close" : "open"}</button>
    {open && <div>{depth > 0 ? <Tree depth={depth - 1} /> : null}<button type="button" class="add" onClick={() => (n += 1)}>{n}</button></div>}
  </section>;
}
`,
  "src/components/account.tsx": `import { cart, Tone } from "../shared.ts";
import marks from "../marks.client.ts";
import { Card, Counter, Panel, Toned } from "./card.tsx";
export function Account() {
  let user = $state<{ name: string } | null>(null);
  let visits = $state(1);
  let tone = $state("red");
  return <section id="account"><Tone.Provider value={{ name: tone }}>
    <button type="button" class="in" onClick={() => (user = { name: "Ada " })}>in</button>
    <button type="button" class="out" onClick={() => (user = null)}>out</button>
    <button type="button" class="visit" onClick={() => { visits += 1; tone = "blue"; cart.size += 1; }}>visit</button>
    {user ? <Card name={user.name} visits={visits} /> : <em>Nobody</em>}
    {visits > 1 && <div class="extra"><Panel><b>{visits}</b></Panel><Toned /><span class="mark" use={marks} /></div>}
    {user !== null && <aside><Counter step={5} load="visible" /></aside>}
  </Tone.Provider></section>;
}
`,
  "src/pages/index.tsx": page('import { Account } from "../components/account.tsx";\nimport { Tree } from "../components/card.tsx";', '<Account /><Tree depth={1} />'),
  "src/pages/plain.tsx": page('import { Counter } from "../components/card.tsx";', "<Counter step={1} />"),
};

const site = `branch-roots-${process.pid}`;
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
  const account = on.locator("#account");
  const press = (name: string) => account.locator(`button.${name}`).click();
  await expect(account).toHaveAttribute("data-enhanced", "");
  await press("in");
  const card = account.locator("article");
  await expect(card.locator("h2")).toHaveText("ADA");
  await expect(card.locator("h2")).toHaveAttribute("title", "Ada");
  await expect(card.locator("u")).toHaveText("long");
  await expect(card).toHaveAttribute("data-enhanced", "");
  await card.locator(".more").click();
  await expect(card.locator("p")).toContainText("1 visits");
  const inner = card.locator(".counter");
  await inner.click();
  await expect(inner).toHaveText("2");
  await press("visit");
  await expect(card.locator("p")).toContainText("2 visits");
  await expect(account.locator(".extra b")).toHaveText("2");
  await expect(account.locator(".toned")).toHaveText("blue 2");
  await expect(account.locator(".mark")).toHaveAttribute("data-marked", "1");
  await account.locator(".panel button").click();
  await expect(account.locator(".panel button")).toHaveText("1");
  const lazy = account.locator("aside .counter");
  await expect(lazy).toHaveAttribute("data-enhanced", "");
  await lazy.click();
  await expect(lazy).toHaveText("5");
  await press("out");
  await expect(card).toHaveCount(0);
  await press("visit");
  await press("in");
  await expect(card.locator("p")).toContainText("3 visits");
  await expect(inner).toHaveText("2");
  await inner.click();
  await expect(inner).toHaveText("4");
  await expect(lazy).toHaveText("5");
  await expect(account.locator(".mark")).toHaveAttribute("data-marked", "1");
  const trees = on.locator(".tree");
  await trees.first().locator(".open").first().click();
  await expect(trees).toHaveCount(2);
  await trees.nth(1).locator(".open").click();
  await trees.nth(1).locator(".add").click();
  await expect(trees.nth(1).locator(".add")).toHaveText("1");
  await expect(trees.first().locator("> div > .add")).toHaveText("0");
  await trees.first().locator("> div > .add").click();
  await trees.first().locator("> div > .add").click();
  await expect(trees.first().locator("> div > .add")).toHaveText("2");
  await expect(trees.nth(1).locator(".add")).toHaveText("1");
  expect(problems).toEqual([]);
}

test("a live component in a branch starts when it is first shown, and keeps its state while it is hidden", async ({ page: on }) => {
  await on.goto(server.url);
  await drive(on);
});

test("only a page that needs it looks again for roots", () => {
  expect(readFileSync(`${root}/dist/index.html`, "utf8")).toContain("MutationObserver");
  expect(readFileSync(`${root}/dist/plain/index.html`, "utf8")).not.toContain("MutationObserver");
});

test("the dev server does the same, and an edit restarts a component that a branch has shown", async ({ page: on }, info) => {
  test.setTimeout(30_000);
  const name = `branch-roots-dev-${info.project.name}-${info.workerIndex}`;
  const project: DevProject = await openDev(writeSite(name, files));
  try {
    await on.goto(project.url);
    await drive(on);
    await on.evaluate("globalThis.kept = true");
    project.edit("src/components/card.tsx", 'open ? "Less" : "More"', 'open ? "Fewer" : "Others"');
    const account = on.locator("#account");
    await expect(async () => {
      if ((await account.locator("article").count()) === 0) await account.locator("button.in").click();
      await expect(account.locator(".more")).toHaveText(/Fewer|Others/, { timeout: 200 });
    }).toPass();
    expect(await on.evaluate("globalThis.kept === true")).toBe(true);
    await account.locator(".more").click();
    expect(problems).toEqual([]);
  } finally {
    await project.close();
    removeSite(name);
  }
});
