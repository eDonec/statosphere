import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const files: Readonly<Record<string, string>> = {
  ...devFiles,
  "public/bad.png": "not an image",
  "src/shop.ts": `export const cart = $store({ lines: [{ id: "a", name: "ada" }, { id: "b", name: "bob" }], done: "", last: "", broken: [] as string[] });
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

export function Leaver({ id }: { id: string }) {
  const line = $derived(cart.lines.find((entry) => entry.id === id)!);
  $effect(() => {
    say(\`on \${id}\`);
    return () => {
      say(\`off \${id}\`);
      cart.last = id;
    };
  });
  return <u class="leaver">{line.name}</u>;
}

export function Killer({ id }: { id: string }) {
  const name = $derived(cart.lines.find((entry) => entry.id === id)!.name);
  $effect(() => {
    if (id === "a" && name.endsWith("!") && cart.lines.length > 1) drop("b");
    say(\`on \${id}\`);
    return () => say(\`off \${id}\`);
  });
  return <u class="killer">{name}</u>;
}

export function Thrower({ id }: { id: string }) {
  let n = $state(0);
  $effect(() => {
    say(\`on \${id}\`);
    if (id === "b") throw new Error("start b");
    return () => {
      say(\`off \${id}\`);
      if (id === "a") throw new Error("stop a");
    };
  });
  $effect(() => () => say(\`second \${id}\`));
  return <button type="button" class="thrower" onClick={() => (n += 1)}>{\`\${id} \${n}\`}</button>;
}

export function Photo({ id }: { id: string }) {
  return <p class="photo"><img alt="" src={"/bad.png?" + id} onError={() => (cart.broken = [...cart.broken, id])} /><b>{cart.broken.length}</b></p>;
}

export function Hit({ id }: { id: string }) {
  const hit = $resource(({ signal }) => {
    say(\`fetch \${id}\`);
    signal.addEventListener("abort", () => say(\`abort \${id}\`));
    return fetch(\`/stock/\${id}\`, { signal }).then((r) => r.text());
  }, { initial: "none" });
  const later = () => {
    addEventListener("late", () => {
      hit.refresh();
      say("asked");
    });
  };
  return <button type="button" class="hit" onClick={later}>{hit.value}</button>;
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
import { Field, Hit, Killer, Leaver, Leaves, Line, Once, Photo, Sized, Stock, Thrower, Timer } from "./parts.tsx";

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

export function Leavers() {
  return <div><output class="last">{cart.last}</output><ul>{cart.lines.map((line) => <li key={line.id}><Leaver id={line.id} /></li>)}</ul></div>;
}

export function Killers() {
  return <ul>{cart.lines.map((line) => <li key={line.id}><Killer id={line.id} /></li>)}</ul>;
}

export function Throwers() {
  let ids = $state(["a", "b", "c"]);
  let clicks = $state(0);
  return (
    <div>
      <button type="button" class="click" onClick={() => (clicks += 1)}>{clicks}</button>
      <button type="button" class="none" onClick={() => (ids = [])}>None</button>
      <ul>{ids.map((id) => <li key={id}><Thrower id={id} /></li>)}</ul>
    </div>
  );
}

export function Photos() {
  return <ul>{cart.lines.map((line) => <li key={line.id}><Photo id={line.id} /></li>)}</ul>;
}

export function Twins() {
  let rows = $state([{ id: "a" }]);
  return (
    <div>
      <button type="button" class="dup" onClick={() => (rows = [{ id: "a" }, { id: "a" }])}>Dup</button>
      <button type="button" class="one" onClick={() => (rows = [{ id: "a" }])}>One</button>
      <ul>{rows.map((row) => <li key={row.id}><Once id={row.id} /></li>)}</ul>
    </div>
  );
}

export function Search() {
  let q = $state("");
  return (
    <div>
      <input class="q" value={q} onInput={(e) => (q = e.currentTarget.value)} />
      <ul>{cart.lines.filter((line) => line.name.includes(q)).map((line) => <li key={line.id}><Hit id={line.id} /></li>)}</ul>
    </div>
  );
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
    Object.entries({ timers: "<Timers />", stocks: "<Stocks />", cart: "<><Cart /><Empty /></>", fields: "<Fields />", leavers: "<><Leavers /><Empty /></>", killers: "<><Killers /><Cart /></>", throwers: "<Throwers />", photos: "<><Photos /><Empty /></>", twins: "<Twins />", search: "<><Search /><Empty /></>", leaving: "<><Leaving /><Cart /></>", sizes: "<Provider><Sizes /></Provider>" }).map(([name, jsx]) => [
      `src/pages/${name}.tsx`,
      `import { Cart, Empty, Fields, Killers, Leavers, Leaving, Photos, Provider, Search, Sizes, Stocks, Throwers, Timers, Twins } from "../components/lists.tsx";\nexport default function Page() {\n  return <main>${jsx}</main>;\n}\n`,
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

test("the rows of a list in a closed branch pause, and those still there start again when it opens", async ({ page }) => {
  await open(page, "timers");
  await expect(page.locator(".timer")).toHaveText(["runs", "runs"]);
  await log(page);
  await page.locator(".timers .fold").click();
  expect((await log(page)).sort()).toEqual(["stop a 1", "stop b 1"]);
  await page.locator(".drop").click();
  expect(await log(page)).toEqual(["gone"]);
  await page.locator(".timers .fold").click();
  expect(timed(await log(page))).toEqual(["start b 1 1"]);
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

test("rows that leave together stop before one of their cleanups changes what they read", async ({ page }) => {
  await open(page, "leavers");
  await log(page);
  await page.locator(".empty").click();
  await expect(page.locator(".leaver")).toHaveCount(0);
  await expect(page.locator(".last")).toHaveText("b");
  expect(await log(page)).toEqual(["off a", "off b"]);
});

test("an effect of a row may remove another row", async ({ page }) => {
  await open(page, "killers");
  await log(page);
  await page.locator(".rename").first().click();
  await expect(page.locator(".killer")).toHaveText(["ada!"]);
  await expect(page.locator(".line span")).toHaveText(["ADA!"]);
  expect((await log(page)).filter((line) => line.endsWith("b"))).toEqual(["off b"]);
});

test("an effect or a cleanup that throws is reported, and stops neither the other rows nor the list", async ({ page }) => {
  await open(page, "throwers");
  expect(await log(page)).toEqual(["on a", "on b", "on c"]);
  await page.locator(".click").click();
  await expect(page.locator(".click")).toHaveText("1");
  await page.locator(".thrower").nth(2).click();
  await expect(page.locator(".thrower")).toHaveText(["a 0", "b 0", "c 1"]);
  await page.locator(".none").click();
  await expect(page.locator(".thrower")).toHaveCount(0);
  expect(await log(page)).toEqual(["off a", "second a", "off c", "second c"]);
  expect(errors.splice(0)).toEqual(["start b", "stop a"]);
});

test("an image that failed before the script came may tell a store its row reads", async ({ page }) => {
  let release = (): void => undefined;
  const held = new Promise<void>((done) => (release = done));
  await page.route("**/*.js", async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(new URL("/photos/", server.url).href, { waitUntil: "commit" });
  await expect.poll(() => page.evaluate("document.images.length === 2 && [...document.images].every((image) => image.complete)")).toBe(true);
  release();
  await expect(page.locator(".photo b")).toHaveText(["2", "2"]);
  await page.locator(".empty").click();
  await expect(page.locator(".photo")).toHaveCount(0);
});

test("a row with the key of another is stopped when it is replaced", async ({ page }) => {
  await open(page, "twins");
  for (const name of [".dup", ".dup", ".one", ".one"]) await page.locator(name).click();
  const lines = await log(page);
  expect(lines.filter((line) => line === "once").length - lines.filter((line) => line === "gone").length).toBe(1);
});

test("a list from a store starts only the rows that what the visitor typed leaves, and a stopped row asks no more", async ({ page }) => {
  let release = (): void => undefined;
  const held = new Promise<void>((done) => (release = done));
  await page.route("**/*.js", async (route) => {
    await held;
    await route.continue();
  });
  await page.route("**/stock/*", (route) => route.fulfill({ body: "ok" }));
  await page.goto(new URL("/search/", server.url).href, { waitUntil: "commit" });
  await page.locator(".q").fill("bo");
  release();
  await expect(page.locator(".hit")).toHaveText(["ok"]);
  expect(await log(page)).toEqual(["fetch b"]);
  await page.locator(".hit").click();
  await page.locator(".empty").click();
  await expect(page.locator(".hit")).toHaveCount(0);
  await page.evaluate('void dispatchEvent(new Event("late"))');
  expect(await log(page)).toEqual(["asked"]);
});
