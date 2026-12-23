import { join } from "node:path";
import { expect, type Page, type Route, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const page = (name: string, props = ""): string =>
  `import { ${name} } from "../components/all.tsx";\nexport default function Page() {\n  return <main><${name}${props} /></main>;\n}\n`;

const files: Readonly<Record<string, string>> = {
  ...devFiles,
  "src/components/all.tsx": `const read = (response: Response): Promise<string[]> => {
  if (!response.ok) throw new Error("Status " + response.status);
  return response.json() as Promise<string[]>;
};

export function Names({ initial }: { initial: string[] }) {
  const names = $resource(({ signal }) => {
    signal.addEventListener("abort", () => {
      document.body.dataset.ended = (document.body.dataset.ended ?? "") + String(signal.aborted) + " ";
    });
    return fetch("/api/names", { signal }).then(read);
  }, { initial });
  return (
    <section aria-busy={names.loading}>
      <button onClick={names.refresh}>Refresh</button>
      <button onClick={() => { names.refresh(); names.refresh(); }}>Twice</button>
      <ul>{names.value.map((name) => <li key={name}>{name}</li>)}</ul>
      {names.error ? <p role="alert">{String(names.error)}</p> : null}
    </section>
  );
}

export function Later() {
  const names = $resource(({ signal }) => fetch("/api/names", { signal }).then(read), { when: "manual" });
  return (
    <section aria-busy={names.loading}>
      <button onClick={names.refresh}>Refresh</button>
      {names.value && <ul>{names.value.map((name) => <li key={name}>{name}</li>)}</ul>}
    </section>
  );
}

export function Search() {
  let query = $state("a");
  let other = $state(0);
  const found = $resource(({ signal }) => fetch("/api/search?q=" + query, { signal }).then(read), { initial: [] });
  return (
    <section aria-busy={found.loading}>
      <input value={query} onInput={(e) => (query = e.currentTarget.value)} />
      <button onClick={() => (other += 1)}>Other {other}</button>
      <ul>{found.value.map((name) => <li key={name}>{name}</li>)}</ul>
    </section>
  );
}

export function Steps() {
  let done = $state("");
  const names = $resource(({ signal }) => fetch("/api/names", { signal }).then(read), { when: "manual" });
  return (
    <section aria-busy={names.loading}>
      <button onClick={async () => { await names.refresh(); done += "a"; }}>Await</button>
      <button onClick={() => { Promise.resolve().then(() => names.refresh()).then(() => (done += "b")); }}>Then</button>
      <output>{done}</output>
    </section>
  );
}

export function Broken() {
  let after = $state("");
  const broken = $resource((): Promise<string> => { throw new Error("At once"); }, { initial: "kept" });
  return (
    <section aria-busy={broken.loading}>
      <button onClick={() => { broken.refresh(); after = String(broken.loading); }}>Refresh</button>
      <p>{broken.value} {String(broken.error)}</p>
      <output>{after}</output>
    </section>
  );
}
`,
  "src/pages/index.tsx": page("Names", ' initial={["Built"]}'),
  "src/pages/later.tsx": page("Later"),
  "src/pages/search.tsx": page("Search"),
  "src/pages/steps.tsx": page("Steps"),
  "src/pages/broken.tsx": page("Broken"),
};

let server: StaticServer;
let site: string;

test.beforeAll(async ({ browserName: _ }, info) => {
  site = `resource-${info.project.name}-${info.workerIndex}`;
  const root = writeSite(site, files);
  const { diagnostics } = await build({ root });
  expect(diagnostics).toEqual([]);
  server = await startStaticServer({ root: join(root, "dist"), port: 0, level: 1 });
});

test.afterAll(async () => {
  await server?.close();
  removeSite(site);
});

// Each request waits in the list until the test answers it.
async function hold(on: Page): Promise<Route[]> {
  const held: Route[] = [];
  await on.route("**/api/**", (route) => {
    held.push(route);
  });
  return held;
}

const open = (on: Page, path: string): Promise<unknown> => on.goto(new URL(path, server.url).href);
const answer = (route: Route | undefined, names: readonly string[]): Promise<void> | undefined => route?.fulfill({ json: names });
const count = (held: readonly Route[], expected: number): Promise<void> => expect.poll(() => held.length).toBe(expected);

test("the first request starts at attach and its answer replaces the rows", async ({ page }) => {
  const held = await hold(page);
  await open(page, "/");
  await count(held, 1);
  await expect(page.locator("section")).toHaveAttribute("aria-busy", "true");
  await expect(page.locator("li")).toHaveText(["Built"]);
  await answer(held[0], ["Ada", "Grace"]);
  await expect(page.locator("li")).toHaveText(["Ada", "Grace"]);
  await expect(page.locator("section")).toHaveAttribute("aria-busy", "false");
});

test("an error keeps the value it had, and a later success clears it", async ({ page }) => {
  const held = await hold(page);
  await open(page, "/");
  await count(held, 1);
  await held[0]?.fulfill({ status: 500, body: "" });
  await expect(page.getByRole("alert")).toHaveText("Error: Status 500");
  await expect(page.locator("li")).toHaveText(["Built"]);
  await expect(page.locator("section")).toHaveAttribute("aria-busy", "false");
  await page.getByRole("button", { name: "Refresh" }).click();
  await count(held, 2);
  await expect(page.getByRole("alert")).toHaveCount(1);
  await answer(held[1], ["Ada"]);
  await expect(page.locator("li")).toHaveText(["Ada"]);
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("a refresh aborts the request before it, and only the last one lands", async ({ page }) => {
  const held = await hold(page);
  await open(page, "/");
  await count(held, 1);
  await answer(held[0], ["First"]);
  await expect(page.locator("li")).toHaveText(["First"]);
  await page.getByRole("button", { name: "Refresh" }).click();
  await count(held, 2);
  await page.getByRole("button", { name: "Refresh" }).click();
  await count(held, 3);
  await answer(held[2], ["Third"]);
  await expect(page.locator("li")).toHaveText(["Third"]);
  await answer(held[1], ["Second"])?.catch(() => undefined);
  await page.waitForTimeout(100);
  await expect(page.locator("li")).toHaveText(["Third"]);
  await expect(page.locator("body")).toHaveAttribute("data-ended", "true ");
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.locator("section")).toHaveAttribute("aria-busy", "false");
});

test("two refreshes in one handler leave one request to wait for", async ({ page }) => {
  await page.route("**/api/**", (route) => route.fulfill({ json: ["Ada"] }));
  await open(page, "/");
  await expect(page.locator("li")).toHaveText(["Ada"]);
  await page.getByRole("button", { name: "Twice" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-ended", "true ");
  await expect(page.locator("section")).toHaveAttribute("aria-busy", "false");
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("`refresh()` has no value, so nothing waits for the response", async ({ page }) => {
  const held = await hold(page);
  await open(page, "/steps/");
  await page.getByRole("button", { name: "Await" }).click();
  await count(held, 1);
  await expect(page.locator("output")).toHaveText("a");
  await page.getByRole("button", { name: "Then" }).click();
  await count(held, 2);
  await expect(page.locator("output")).toHaveText("ab");
  await expect(page.locator("section")).toHaveAttribute("aria-busy", "true");
});

test("`manual` asks for nothing until `refresh()`, and the list appears with the first answer", async ({ page }) => {
  const held = await hold(page);
  await open(page, "/later/");
  await page.waitForTimeout(200);
  expect(held).toHaveLength(0);
  await expect(page.locator("ul")).toHaveCount(0);
  await page.getByRole("button").click();
  await count(held, 1);
  await answer(held[0], ["Ada"]);
  await expect(page.locator("li")).toHaveText(["Ada"]);
});

test("a fetcher runs again when the state it reads changes, and not when other state does", async ({ page }) => {
  const held = await hold(page);
  await open(page, "/search/");
  await count(held, 1);
  await answer(held[0], ["one"]);
  await expect(page.locator("li")).toHaveText(["one"]);
  await page.getByRole("button").click();
  await expect(page.getByRole("button")).toHaveText("Other 1");
  await page.waitForTimeout(100);
  expect(held).toHaveLength(1);
  await page.locator("input").fill("b");
  await count(held, 2);
  expect(held.map((route) => new URL(route.request().url()).search)).toEqual(["?q=a", "?q=b"]);
  await answer(held[1], ["two"]);
  await expect(page.locator("li")).toHaveText(["two"]);
});

test("a fetcher that throws at once is a request that failed, and it fails after the handler", async ({ page }) => {
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));
  await open(page, "/broken/");
  await expect(page.locator("p")).toHaveText("kept Error: At once");
  await expect(page.locator("section")).toHaveAttribute("aria-busy", "false");
  await page.getByRole("button").click();
  await expect(page.locator("output")).toHaveText("true");
  await expect(page.locator("section")).toHaveAttribute("aria-busy", "false");
  expect(errors).toEqual([]);
});

test("without script the page shows `initial`", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const plain = await context.newPage();
  await open(plain, "/");
  await expect(plain.locator("li")).toHaveText(["Built"]);
  await expect(plain.locator("section")).toHaveAttribute("aria-busy", "false");
  await expect(plain.getByRole("alert")).toHaveCount(0);
  await context.close();
});
