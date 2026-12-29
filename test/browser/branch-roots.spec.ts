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
  "src/components/held.tsx": `import type { Children } from "statosphere";
import { Counter } from "./card.tsx";
export function Fold({ name, start, children }: { name: string; start: boolean; children: Children }) {
  let open = $state(start);
  return <section class={name}><button type="button" class={"flip-" + name} onClick={() => (open = !open)}>flip</button>{open ? <div class="in">{children}</div> : <i>shut</i>}</section>;
}
function Frame({ children }: { children: Children }) {
  return <div class="frame"><Fold name="inner" start={false}>{children}</Fold></div>;
}
function Sum({ n }: { n: number }) {
  return <b class="sum">{n * 2}</b>;
}
export function Owner({ start }: { start: number }) {
  let n = $state(start);
  const field = $ref<HTMLInputElement>();
  return <div class="owner">
    <button type="button" class="add" onClick={() => (n += 1)}>{n}</button>
    <button type="button" class="read" onClick={() => (n = Number(field.value))}>read</button>
    <Fold name="shut" start={false}><em>{n}</em><Sum n={n} />{n % 2 === 0 ? <u>even</u> : <s>odd</s>}<input ref={field} value="40" /><button type="button" class="deep" onClick={() => (n += 10)}>ten</button></Fold>
    <Frame>{[1, 2].map((by) => <q>{n * by}</q>)}<Counter step={3} /></Frame>
  </div>;
}
export function Late() {
  let n = $state(1);
  return <div class="late"><Fold name="lazy" start><em>{n}</em></Fold><button type="button" class="more" onClick={() => (n += 1)}>{n}</button></div>;
}
const worst = (names: string[]) => names.at(-1) ?? "";
function Results({ names, from }: { names: string[]; from: number }) {
  let picked = $state(names[0]);
  let shown = $state(true);
  let last = $state(worst(names));
  let text = $state(names.join("+") + from);
  const found = $resource(async () => "fetched", { initial: names[0], when: "manual" });
  return <div class="results">
    <button type="button" class="pick" onClick={() => (picked = "nobody")}>{picked}</button>
    <output>{last}</output><input value={text} onInput={(e) => (text = e.currentTarget.value)} /><kbd>{text}</kbd><var>{found.value}</var>
    {(shown || names.length > 5) && <strong onClick={() => (shown = false)}>on</strong>}
    {picked === "Ada" && <small>{picked.length}</small>}
  </div>;
}
function Share({ whole }: { whole: { half: number } }) {
  let part = $state(whole.half + 1);
  return <samp onClick={() => (part += 1)}>{part}</samp>;
}

function Half({ names }: { names: string[] }) {
  let whole = $state({ half: names.length / 2 });
  return <p><Share whole={whole} /></p>;
}

export function Search() {
  let names = $state<string[] | null>(null);
  return <div class="search"><button type="button" class="find" onClick={() => (names = [...(names ?? ["Ada"]), "Alan"])}>find</button>{names && <Results names={names} from={7} />}{names && <Half names={names} />}</div>;
}
`,
  "src/pages/held.tsx": page('import { Late, Owner, Search } from "../components/held.tsx";', '<Owner start={1} /><Owner start={2} /><Search /><Late load={{ media: "(min-width: 2000px)" }} />'),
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

async function driveHeld(on: Page): Promise<void> {
  const owner = on.locator(".owner").first();
  const other = on.locator(".owner").nth(1);
  await expect(owner).toHaveAttribute("data-enhanced", "");
  await owner.locator(".add").click();
  await owner.locator(".flip-shut").click();
  await expect(owner.locator("em")).toHaveText("2");
  await expect(owner.locator(".sum")).toHaveText("4");
  await expect(owner.locator("u")).toHaveText("even");
  await owner.locator(".deep").click();
  await expect(owner.locator("em")).toHaveText("12");
  await owner.locator(".flip-shut").click();
  await expect(owner.locator("em")).toHaveCount(0);
  await owner.locator(".add").click();
  await owner.locator(".flip-shut").click();
  await expect(owner.locator("em")).toHaveText("13");
  await expect(owner.locator("s")).toHaveText("odd");
  await owner.locator(".read").click();
  await expect(owner.locator(".sum")).toHaveText("80");
  await owner.locator(".flip-inner").click();
  await expect(owner.locator("q")).toHaveText(["40", "80"]);
  await owner.locator(".counter").click();
  await expect(owner.locator(".counter")).toHaveText("3");
  await other.locator(".flip-shut").click();
  await expect(other.locator("em")).toHaveText("2");

  const search = on.locator(".search");
  await search.locator(".find").click();
  const results = search.locator(".results");
  await expect(results.locator(".pick")).toHaveText("Ada");
  await expect(results.locator("output")).toHaveText("Alan");
  await expect(results.locator("input")).toHaveValue("Ada+Alan7");
  await expect(results.locator("kbd")).toHaveText("Ada+Alan7");
  await expect(results.locator("var")).toHaveText("Ada");
  await expect(results.locator("small")).toHaveText("3");
  await expect(search.locator("samp")).toHaveText("2");
  await search.locator("samp").click();
  await results.locator("strong").click();
  await expect(results.locator("strong")).toHaveCount(0);
  await results.locator(".pick").click();
  await expect(results.locator("small")).toHaveCount(0);
  await search.locator(".find").click();
  await expect(results.locator(".pick")).toHaveText("nobody");
  await expect(search.locator("samp")).toHaveText("3");
  await expect(results.locator("kbd")).toHaveText("Ada+Alan7");

  const late = on.locator(".late");
  await expect(late.locator("em")).toHaveCount(1);
  await on.setViewportSize({ width: 2100, height: 900 });
  await expect(late).toHaveAttribute("data-enhanced", "");
  await late.locator(".flip-lazy").click();
  await expect(late.locator("em")).toHaveCount(0);
  await late.locator(".more").click();
  await late.locator(".flip-lazy").click();
  await expect(late.locator("em")).toHaveText("2");
  expect(problems).toEqual([]);
}

test("an element or a first value that a hidden side keeps waiting is there once the side is shown", async ({ page: on }) => {
  await on.goto(`${server.url.replace(/\/$/, "")}/held/`);
  await driveHeld(on);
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
    await on.goto(`${project.url.replace(/\/$/, "")}/held/`);
    await driveHeld(on);
    await on.goto(project.url);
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
