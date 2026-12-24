import { join } from "node:path";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { copySite, removeSite, repoRoot } from "../helpers/site.ts";

let site = "";
let server: StaticServer;
let problems: string[] = [];

test.beforeAll(async ({ browserName }, info) => {
  site = `js-framework-benchmark-${browserName}-${info.workerIndex}`;
  const root = copySite(site, join(repoRoot, "examples", "js-framework-benchmark"), ["dist", "node_modules"]);
  const { diagnostics, ok } = await build({ root });
  expect(diagnostics).toEqual([]);
  expect(ok).toBe(true);
  server = await startStaticServer({ root: join(root, "dist"), port: 0, level: 1 });
});

test.afterAll(async () => {
  await server.close();
  removeSite(site);
});

test.beforeEach(async ({ page }) => {
  problems = [];
  page.on("pageerror", (error) => problems.push(error.message));
  await page.goto(server.url);
  await page.evaluate(`(() => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(".glyphicon { display: inline-block; width: 1em; height: 1em; }");
    document.adoptedStyleSheets.push(sheet);
  })()`);
  await expect(page.locator("[data-c]:not([data-enhanced])")).toHaveCount(0);
});

test.afterEach(() => expect(problems).toEqual([]));

const row = (page: Page, at: number): Locator => page.locator(`tbody>tr:nth-of-type(${at})`);
const id = (page: Page, at: number): Locator => row(page, at).locator("td:nth-of-type(1)");
const label = (page: Page, at: number): Locator => row(page, at).locator("td:nth-of-type(2)>a");
const removal = (page: Page, at: number): Locator => row(page, at).locator("td:nth-of-type(3)>a>span:nth-of-type(1)");
const count = (page: Page): Promise<number> => page.locator("tbody>tr").count();
const press = (page: Page, name: string): Promise<void> => page.locator(`#${name}`).click();

interface Counts {
  added: number;
  removed: number;
  texts: number;
  attributes: number;
}

const counted = (page: Page, act: string): Promise<Counts> =>
  page.evaluate<Counts>(`(async () => {
    const body = document.querySelector("tbody");
    const records = [];
    const observer = new MutationObserver((some) => records.push(...some));
    observer.observe(body, { childList: true, subtree: true, characterData: true, attributes: true });
    ${act};
    await new Promise((done) => setTimeout(done));
    const rows = (nodes) => [...nodes].filter((node) => node.localName === "tr").length;
    const lists = records.filter(({ type, target }) => type === "childList" && target === body);
    return {
      added: lists.reduce((all, { addedNodes }) => all + rows(addedNodes), 0),
      removed: lists.reduce((all, { removedNodes }) => all + rows(removedNodes), 0),
      texts: records.filter(({ type, target }) => type !== "attributes" && target !== body).length,
      attributes: records.filter(({ type }) => type === "attributes").length,
    };
  })()`);

const click = (selector: string): string => `document.querySelector(${JSON.stringify(selector)}).click()`;

const operations: readonly (readonly [name: string, before: readonly string[], act: string, expected: Partial<Counts>])[] = [
  ["the first rows are only added", [], "#run", { added: 1000 }],
  ["ten thousand first rows are only added", [], "#runlots", { added: 10_000 }],
  ["rows with new keys replace the others", ["#run"], "#run", { added: 1000, removed: 1000 }],
  ["every tenth label is written once", ["#run"], "#update", { texts: 100 }],
  ["a first selection writes one class", ["#run"], "tr:nth-of-type(5) td:nth-of-type(2) a", { attributes: 1 }],
  ["another selection writes two", ["#run", "tr:nth-of-type(5) td:nth-of-type(2) a"], "tr:nth-of-type(2) td:nth-of-type(2) a", { attributes: 2 }],
  ["the same selection again writes nothing", ["#run", "tr:nth-of-type(5) td:nth-of-type(2) a"], "tr:nth-of-type(5) td:nth-of-type(2) a", {}],
  ["a swap moves two rows", ["#run"], "#swaprows", { added: 2, removed: 2 }],
  ["one row is removed", ["#run"], "tr:nth-of-type(4) td:nth-of-type(3) a", { removed: 1 }],
  ["a thousand rows are added after the ones there are", ["#run"], "#add", { added: 1000 }],
  ["every row is removed", ["#run"], "#clear", { removed: 1000 }],
];
for (const [name, before, act, expected] of operations) {
  test(`what an operation writes: ${name}`, async ({ page }) => {
    for (const selector of before) await page.evaluate(click(selector));
    expect(await counted(page, click(act))).toEqual({ added: 0, removed: 0, texts: 0, attributes: 0, ...expected });
  });
}

test("a row has the markup and the classes the benchmark asks for", async ({ page }) => {
  await press(page, "add");
  await expect(id(page, 1000)).toHaveText("1000");
  const last = row(page, 1000);
  expect(await last.evaluate((tr) => [...tr.querySelectorAll("*")].map((element) => element.localName))).toEqual(["td", "td", "a", "td", "a", "span", "td"]);
  expect(await last.evaluate((tr) => [...tr.children].map((cell) => cell.className))).toEqual(["col-md-1", "col-md-4", "col-md-1", "col-md-6"]);
  await expect(removal(page, 1000)).toHaveClass("glyphicon glyphicon-remove");
  await expect(removal(page, 1000)).toHaveAttribute("aria-hidden", "true");
});

test("run replaces every row, and swap and remove keep the rows they do not name", async ({ page }) => {
  await press(page, "run");
  await expect(id(page, 1000)).toHaveText("1000");
  const [second, fifth] = [await row(page, 2).elementHandle(), await row(page, 5).elementHandle()];

  await press(page, "swaprows");
  await expect(id(page, 2)).toHaveText("999");
  await expect(id(page, 999)).toHaveText("2");
  expect(await row(page, 999).evaluate((tr, before) => tr === before, second)).toBe(true);
  expect(await row(page, 5).evaluate((tr, before) => tr === before, fifth)).toBe(true);

  await press(page, "run");
  await expect(id(page, 1000)).toHaveText("2000");
  expect(await second?.evaluate((tr) => tr.isConnected)).toBe(false);

  const doomed = await row(page, 2).elementHandle();
  await removal(page, 2).click();
  await expect(id(page, 2)).toHaveText("1003");
  expect(await doomed?.evaluate((tr) => tr.isConnected)).toBe(false);
});

test("update changes every tenth label and no element", async ({ page }) => {
  await press(page, "run");
  const first = await row(page, 1).elementHandle();
  for (const times of [1, 2, 3, 4]) {
    await press(page, "update");
    await expect(label(page, 991)).toHaveText(new RegExp(`[a-z]${" !!!".repeat(times)}$`));
  }
  await expect(label(page, 992)).not.toHaveText(/!/);
  expect(await row(page, 1).evaluate((tr, before) => tr === before, first)).toBe(true);
});

test("select marks one row at a time, and the mark stays with its row", async ({ page }) => {
  await press(page, "run");
  await label(page, 5).click();
  await expect(row(page, 5)).toHaveClass("danger");
  await label(page, 2).click();
  await expect(row(page, 2)).toHaveClass("danger");
  await expect(page.locator("tbody>tr.danger")).toHaveCount(1);
  await press(page, "swaprows");
  await expect(row(page, 999)).toHaveClass("danger");
  await expect(page.locator("tbody>tr.danger")).toHaveCount(1);
});

test("rows are removed one after another", async ({ page }) => {
  await press(page, "run");
  for (const at of [9, 8, 7, 6, 5]) {
    await removal(page, at).click();
    await expect(id(page, at)).toHaveText("10");
  }
  await removal(page, 4).click();
  await expect(id(page, 4)).toHaveText("10");
  expect(await count(page)).toBe(994);
});

test("ten thousand rows are made, a thousand more are appended, and clear removes them all", async ({ page }) => {
  await press(page, "runlots");
  await expect(id(page, 10_000)).toHaveText("10000");
  await press(page, "add");
  await expect(id(page, 11_000)).toHaveText("11000");
  await press(page, "clear");
  expect(await count(page)).toBe(0);
  await press(page, "swaprows");
  expect(await count(page)).toBe(0);
  await press(page, "run");
  await expect(id(page, 1)).toHaveText("11001");
});
