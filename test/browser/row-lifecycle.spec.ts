import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const files: Readonly<Record<string, string>> = {
  ...devFiles,
  "src/shop.ts": `export const cart = $store({ lines: [{ id: "a", name: "ada" }, { id: "b", name: "bob" }], done: "" });
export const Size = $context.live<{ size: string }>();
export const drop = (id: string): void => {
  cart.lines = cart.lines.filter((line) => line.id !== id);
};
export const log: string[] = [];
export const say = (text: string): void => {
  log.push(text);
  (globalThis as { log?: string[] }).log = log;
};
`,
  "src/components/parts.tsx": `import { cart, drop, say, Size } from "../shop.ts";

export function Timer({ id, every }: { id: string; every: number }) {
  let ticks = $state(0);
  $effect(() => {
    say(\`start \${id} \${every} \${document.querySelectorAll(".timer").length}\`);
    const timer = setInterval(() => (ticks = performance.now()), 5);
    return () => {
      clearInterval(timer);
      say(\`stop \${id} \${every}\`);
    };
  });
  return <b class="timer" title={String(every)} hidden={ticks < 0}>{ticks > 0 ? "runs" : "waits"}</b>;
}

export function Once({ id }: { id: string }) {
  $effect(() => {
    say("once");
    return () => say("gone");
  });
  return <i title={id}>once</i>;
}

export function Stock({ id }: { id: string }) {
  const stock = $resource(({ signal }) => {
    signal.addEventListener("abort", () => say("abort"));
    return fetch(\`/stock/\${id}\`, { signal }).then((r) => r.text());
  }, { initial: "none" });
  return <button type="button" class="stock" aria-busy={stock.loading} onClick={stock.refresh}>{stock.value}</button>;
}

export function Line({ id }: { id: string }) {
  const line = $derived(cart.lines.find((entry) => entry.id === id)!);
  let wait = $state(false);
  const later = async () => {
    wait = true;
    await new Promise((done) => setTimeout(done, 50));
    cart.done = id;
  };
  return (
    <p class="line">
      <span>{line.name.toUpperCase()}</span>
      <button type="button" class="remove" onClick={() => (cart.lines = cart.lines.filter((entry) => entry.id !== id))}>Remove</button>
      <button type="button" class="later" disabled={wait} onClick={later}>Later</button>
      <button type="button" class="rename" onClick={() => (cart.lines = cart.lines.map((entry) => (entry.id === id ? { ...entry, name: entry.name + "!" } : entry)))}>Rename</button>
    </p>
  );
}

export function Sized({ name }: { name: string }) {
  const config = $use(Size);
  return <button type="button" class="sized" aria-pressed={config.size === name} onClick={() => (config.size = name)}>{name}</button>;
}

export function Field({ id }: { id: string }) {
  const line = $derived(cart.lines.find((entry) => entry.id === id)!);
  let edits = $state(0);
  return <input class="field" title={\`\${line.name} \${edits}\`} onBlur={() => (edits += 1)} onKeydown={(e) => { if (e.key === "Enter") drop(id); }} />;
}

export function Leaves({ id }: { id: string }) {
  const name = $derived(cart.lines.find((entry) => entry.id === id)!.name);
  $effect(() => {
    if (name.endsWith("!!")) drop(id);
    say(\`on \${id}\`);
    return () => say(\`off \${id}\`);
  });
  return <u>{name}</u>;
}
`,
  "src/components/lists.tsx": `import type { Children } from "statosphere";
import { cart, Size } from "../shop.ts";
import { Field, Leaves, Line, Once, Sized, Stock, Timer } from "./parts.tsx";

export function Timers() {
  let rows = $state([{ id: "a", every: 1 }, { id: "b", every: 1 }]);
  let open = $state(true);
  return (
    <div class="timers">
      <button type="button" class="new" onClick={() => (rows = [...rows, { id: "c", every: 1 }])}>New</button>
      <button type="button" class="drop" onClick={() => (rows = rows.slice(1))}>Drop</button>
      <button type="button" class="turn" onClick={() => (rows = rows.toReversed())}>Turn</button>
      <button type="button" class="slow" onClick={() => (rows = rows.map((row) => (row.id === "a" ? { ...row, every: 2 } : row)))}>Slow</button>
      <button type="button" class="fold" onClick={() => (open = !open)}>Fold</button>
      {open && <ul>{rows.map((row) => <li key={row.id}><Timer id={row.id} every={row.every} /></li>)}</ul>}
      <ol>{rows.map((row) => <li key={row.id}><Once id={row.id} /></li>)}</ol>
    </div>
  );
}

export function Stocks() {
  let ids = $state(["a"]);
  return (
    <div class="stocks">
      <button type="button" class="other" onClick={() => (ids = ids.map((id) => id + "x"))}>Other</button>
      <button type="button" class="none" onClick={() => (ids = [])}>None</button>
      <ul>{ids.map((id) => <li key={id.length > 0 ? "one" : id}><Stock id={id} /></li>)}</ul>
    </div>
  );
}

export function Cart() {
  let open = $state(true);
  return (
    <div class="cart">
      <button type="button" class="fold" onClick={() => (open = !open)}>Fold</button>
      {open && <ul>{cart.lines.map((line) => <li key={line.id}><Line id={line.id} /></li>)}</ul>}
      <output>{cart.done}</output>
    </div>
  );
}

export function Empty() {
  return <button type="button" class="empty" onClick={() => (cart.lines = [])}>{cart.lines.length}</button>;
}

export function Leaving() {
  return <ul class="leaving">{cart.lines.map((line) => <li key={line.id}><Leaves id={line.id} /></li>)}</ul>;
}

export function Fields() {
  return <ul class="fields">{cart.lines.map((line) => <li key={line.id}><Field id={line.id} /></li>)}</ul>;
}

export function Provider({ children }: { children: Children }) {
  let size = $state("m");
  return <section data-size={size}><Size.Provider value={{ size }}>{children}</Size.Provider></section>;
}

export function Sizes() {
  let names = $state(["s", "m"]);
  return (
    <div class="sizes">
      <button type="button" class="new" onClick={() => (names = [...names, "l"])}>New</button>
      <ul>{names.map((name) => <li key={name}><Sized name={name} /></li>)}</ul>
    </div>
  );
}
`,
  ...Object.fromEntries(
    Object.entries({ timers: "<Timers />", stocks: "<Stocks />", cart: "<><Cart /><Empty /></>", fields: "<Fields />", leaving: "<><Leaving /><Cart /></>", sizes: "<Provider><Sizes /></Provider>" }).map(([name, jsx]) => [
      `src/pages/${name}.tsx`,
      `import { Cart, Empty, Fields, Leaving, Provider, Sizes, Stocks, Timers } from "../components/lists.tsx";\nexport default function Page() {\n  return <main>${jsx}</main>;\n}\n`,
    ]),
  ),
};

const site = `row-lifecycle-${process.pid}`;
let server: StaticServer;
const errors: string[] = [];

test.beforeAll(async () => {
  const root = writeSite(site, files);
  const result = await build({ root });
  if (!result.ok) throw new Error(result.diagnostics.map(({ file, start, message }) => `${file}:${start} ${message}`).join("\n"));
  server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
});
test.afterAll(async () => {
  await server?.close();
  removeSite(site);
});
test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on("pageerror", ({ message }) => errors.push(message));
});
test.afterEach(() => expect(errors).toEqual([]));

const open = (page: Page, path: string): Promise<unknown> => page.goto(new URL(`/${path}/`, server.url).href);
const log = (page: Page): Promise<string[]> => page.evaluate(() => (globalThis as { log?: string[] }).log?.splice(0) ?? []);
const timed = (lines: string[]): string[] => lines.filter((line) => /^(start|stop)/.test(line));

test("an effect starts when its row is in the page, follows a prop, and stops with its row", async ({ page }) => {
  await open(page, "timers");
  await expect(page.locator(".timer")).toHaveText(["runs", "runs"]);
  expect(timed(await log(page))).toEqual(["start a 1 2", "start b 1 2"]);
  await page.locator(".timers .new").click();
  await expect(page.locator(".timer")).toHaveText(["runs", "runs", "runs"]);
  expect(await log(page)).toEqual(["start c 1 3", "once"]);
  await page.locator(".slow").click();
  expect(await log(page)).toEqual(["stop a 2", "start a 2 3"]);
  await page.locator(".turn").click();
  expect(await log(page)).toEqual([]);
  await page.locator(".turn").click();
  await page.locator(".drop").click();
  expect(await log(page)).toEqual(["stop a 2", "gone"]);
});

test("a list in a closed branch keeps its rows running, and catches up when it opens", async ({ page }) => {
  await open(page, "timers");
  await expect(page.locator(".timer")).toHaveText(["runs", "runs"]);
  await log(page);
  await page.locator(".timers .fold").click();
  await page.locator(".drop").click();
  expect(await log(page)).toEqual(["gone"]);
  await page.locator(".timers .fold").click();
  expect(await log(page)).toEqual(["stop a 1"]);
  await expect(page.locator(".timer")).toHaveText(["runs"]);
});

test("a resource loads for its row, again for another prop, and is aborted with its row", async ({ page }) => {
  let hold = false;
  await page.route("**/stock/*", async (route) => {
    if (!hold) await route.fulfill({ body: `of ${route.request().url().split("/").at(-1)}` });
  });
  await open(page, "stocks");
  await expect(page.locator(".stock")).toHaveText("of a");
  await page.locator(".other").click();
  await expect(page.locator(".stock")).toHaveText("of ax");
  hold = true;
  await page.locator(".stock").click();
  await expect(page.locator(".stock")).toHaveAttribute("aria-busy", "true");
  await page.locator(".none").click();
  await expect(page.locator(".stock")).toHaveCount(0);
  expect(await log(page)).toEqual(["abort"]);
});

test("a row follows a store, may remove itself through it, and is not asked again once it is gone", async ({ page }) => {
  await open(page, "cart");
  await page.locator(".rename").nth(1).click();
  await expect(page.locator(".line span")).toHaveText(["ADA", "BOB!"]);
  await page.locator(".remove").first().click();
  await expect(page.locator(".line span")).toHaveText(["BOB!"]);
  await page.locator(".empty").click();
  await expect(page.locator(".line")).toHaveCount(0);
});

test("a handler that ends after its row is gone still reaches the store", async ({ page }) => {
  await open(page, "cart");
  await page.locator(".later").first().click();
  await page.locator(".remove").first().click();
  await expect(page.locator(".line")).toHaveCount(1);
  await expect(page.locator(".cart output")).toHaveText("a");
});

test("a store that changes while the list is hidden does not ask its hidden rows", async ({ page }) => {
  await open(page, "cart");
  await page.locator(".cart .fold").click();
  await page.locator(".empty").click();
  await expect(page.locator(".empty")).toHaveText("0");
  await page.locator(".cart .fold").click();
  await expect(page.locator(".line")).toHaveCount(0);
});

test("an effect that removes its own row is cleaned up once", async ({ page }) => {
  await open(page, "leaving");
  expect(await log(page)).toEqual(["on a", "on b"]);
  await page.locator(".rename").first().click();
  await log(page);
  await page.locator(".rename").first().click();
  await expect(page.locator(".leaving u")).toHaveText(["bob"]);
  await expect(page.locator(".line span")).toHaveText(["BOB"]);
  const lines = await log(page);
  expect(lines.filter((line) => line === "on a")).toHaveLength(1);
  expect(lines.filter((line) => line === "off a")).toHaveLength(2);
});

test("a row that loses the focus as it is removed is already stopped", async ({ page }) => {
  await open(page, "fields");
  await page.locator(".field").first().focus();
  await page.locator(".field").first().press("Enter");
  await expect(page.locator(".field")).toHaveAttribute("title", "bob 0");
});

test("a row reads and writes a live context, a new row too", async ({ page }) => {
  await open(page, "sizes");
  await expect(page.locator(".sized[aria-pressed=true]")).toHaveText(["m"]);
  await page.locator(".sizes .new").click();
  await page.locator(".sized").nth(2).click();
  await expect(page.locator(".sized[aria-pressed=true]")).toHaveText(["l"]);
  await expect(page.locator("section")).toHaveAttribute("data-size", "l");
  await page.locator(".sized").first().click();
  await expect(page.locator(".sized[aria-pressed=true]")).toHaveText(["s"]);
});
