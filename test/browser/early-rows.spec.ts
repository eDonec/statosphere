import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { page as index, rows, saved, stored } from "../helpers/early-rows.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const site = `early-rows-${process.pid}`;
let server: StaticServer;

test.beforeAll(async () => {
  const root = writeSite(site, {
    ...devFiles,
    "public/late.svg": '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1" />',
    "src/components/rows.tsx": rows,
    "src/components/stored.tsx": stored,
    "src/components/saved.ts": saved,
    "src/pages/index.tsx": index,
    "src/pages/other.tsx": "export default () => <p>Other</p>;\n",
  });
  const result = await build({ root });
  if (!result.ok) throw new Error(result.diagnostics.map(({ message }) => message).join("\n"));
  server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
});
test.afterAll(async () => {
  await server.close();
  removeSite(site);
});

const field = (page: Page, label: string) => page.getByLabel(label, { exact: true });

async function gate(page: Page, pattern: RegExp): Promise<() => void> {
  let release = (): void => {};
  const held = new Promise<void>((done) => {
    release = done;
  });
  await page.route(pattern, async (route) => {
    await held;
    await route.continue();
  });
  return () => release();
}

const settled = (page: Page): Promise<unknown> => page.evaluate("new Promise((done) => setTimeout(done, 50))");

async function beforeScript(page: Page, act: () => Promise<void>): Promise<void> {
  const release = await gate(page, /\.js$/);
  await page.goto(server.url, { waitUntil: "commit" });
  await expect(page.locator("a")).toBeVisible();
  await act();
  release();
  await expect(page.locator("[data-c]:not([data-enhanced])")).toHaveCount(0);
}

async function beforeLoad(page: Page, act: () => Promise<void>): Promise<void> {
  const release = await gate(page, /late\.svg$/);
  await page.goto(server.url, { waitUntil: "commit" });
  await expect(page.locator("a")).toBeVisible();
  await expect(page.locator("[data-c]:not([data-enhanced])")).toHaveCount(0);
  await act();
  release();
  await page.waitForLoadState("load");
  await settled(page);
}

const store = (page: Page, part: object): Promise<unknown> =>
  page.addInitScript((text) => {
    if (localStorage.getItem("saved") === null) localStorage.setItem("saved", text);
  }, JSON.stringify([1, { plan: "free", size: "s", sizes: ["s", "m", "l"], notes: [{ id: 1, text: "a" }, { id: 2, text: "b" }, { id: 3, text: "c" }], ...part }]));

test("a tick whose row left the page before `load` stays", async ({ page }) => {
  await beforeLoad(page, async () => {
    await field(page, "Active one").click();
    await expect(page.locator(".active")).toHaveText("true|true|false");
    await page.getByText("Every one").click();
  });
  await expect(page.locator(".active")).toHaveText("true|true|false");
  await expect(field(page, "Active one")).toBeChecked();
});

test("a control in a condition that left the page before `load` calls its handler once", async ({ page }) => {
  await beforeLoad(page, () => field(page, "Closes").click());
  await expect(page.locator(".gate")).toHaveText("1");
});

test("a number typed in a row while the page loads keeps its point", async ({ page }) => {
  await beforeLoad(page, async () => {
    await field(page, "Amount 1").click();
    await page.keyboard.press("End");
    await page.keyboard.type(".");
  });
  await page.keyboard.type("5");
  await expect(page.locator(".amounts")).toHaveText("1.5 hello|2 there");
  await expect(field(page, "Amount 1")).toHaveValue("1.5");
});

test("a number typed in a row before the script keeps its point", async ({ page }) => {
  await beforeScript(page, async () => {
    await field(page, "Amount 1").click();
    await page.keyboard.press("End");
    await page.keyboard.type("2.");
  });
  await page.keyboard.type("5");
  await expect(page.locator(".amounts")).toHaveText("12.5 hello|2 there");
});

test("the caret stays where the visitor types in a row", async ({ page }) => {
  await beforeScript(page, async () => {
    await field(page, "Text 1").click();
    await page.keyboard.press("Home");
    await page.keyboard.type("ab");
  });
  await settled(page);
  await page.keyboard.type("c");
  await expect(field(page, "Text 1")).toHaveValue("abchello");
  await expect(page.locator(".amounts")).toHaveText("1 abchello|2 there");
});

test("a text field with only `change` that still has the focus calls it once, when the browser does", async ({ page }) => {
  await beforeScript(page, async () => {
    await field(page, "Commit").click();
    await page.keyboard.type("ab");
  });
  await expect(page.locator(".commits")).toHaveText("|row|0");
  await expect(field(page, "Commit")).toHaveValue("ab");
  await page.keyboard.type("c");
  await page.getByText("Drop the first").focus();
  await expect(page.locator(".commits")).toHaveText("abc|row|1");
  await expect(field(page, "Commit")).toHaveValue("abc");
});

test("so does one in a row", async ({ page }) => {
  await beforeScript(page, async () => {
    await field(page, "Commit in a row").click();
    await page.keyboard.press("End");
    await page.keyboard.type("ab");
  });
  await settled(page);
  await expect(page.locator(".commits")).toHaveText("|row|0");
  await page.keyboard.type("c");
  await page.getByText("Drop the first").focus();
  await expect(page.locator(".commits")).toHaveText("|rowabc|1");
  await expect(field(page, "Commit in a row")).toHaveValue("rowabc");
});

test("text that is not committed yet stays in a row while the page finishes loading", async ({ page }) => {
  await beforeLoad(page, async () => {
    await field(page, "Commit in a row").click();
    await page.keyboard.press("End");
    await page.keyboard.type("ab");
  });
  await expect(field(page, "Commit in a row")).toHaveValue("rowab");
  await page.getByText("Drop the first").focus();
  await expect(page.locator(".commits")).toHaveText("|rowab|1");
});

test("a text field with only `change` that lost the focus before the script calls it at the start", async ({ page }) => {
  await beforeScript(page, async () => {
    await field(page, "Commit").click();
    await page.keyboard.type("ab");
    await field(page, "Text 1").click();
  });
  await expect(page.locator(".commits")).toHaveText("ab|row|1");
});

for (const [label, line, choice] of [["team", ".plan", "team"], ["l", ".size", "l"]] as const) {
  test(`a radio button chosen early wins over the one the store holds: ${label}`, async ({ page }) => {
    await store(page, { plan: "pro", size: "m" });
    await beforeScript(page, () => field(page, label).click());
    await expect(page.locator(line)).toHaveText(choice);
    await expect(field(page, label)).toBeChecked();
  });
}

test("a group nobody touched shows what the store holds", async ({ page }) => {
  await store(page, { plan: "pro", size: "m" });
  await beforeScript(page, async () => {});
  await expect(field(page, "pro")).toBeChecked();
  await expect(field(page, "m")).toBeChecked();
  await page.evaluate("void dispatchEvent(new Event('pageshow'))");
  await settled(page);
  await expect(page.locator(".plan")).toHaveText("pro");
  await expect(page.locator(".size")).toHaveText("m");
  await expect(field(page, "m")).toBeChecked();
});

test("what the browser puts back reaches the row it was typed in, though the list had other rows when the visitor left", async ({ page }) => {
  await page.goto(server.url);
  await expect(page.locator("[data-c]:not([data-enhanced])")).toHaveCount(0);
  await field(page, "Named 3").fill("C");
  await page.getByText("Drop a text").click();
  await expect(page.locator(".texts")).toHaveText("2b|3C");
  await page.locator("a").click();
  await expect(page.locator("p")).toHaveText("Other");
  await page.goBack();
  await expect(page.locator("[data-c]:not([data-enhanced])")).toHaveCount(0);
  await page.waitForLoadState("load");
  await settled(page);
  await expect(page.locator(".texts")).toHaveText("1a|2b|3C");
  for (const [id, text] of [[1, "a"], [2, "b"], [3, "C"]] as const) {
    await expect(field(page, `Plain ${id}`)).toHaveValue(text);
    await expect(field(page, `Named ${id}`)).toHaveValue(text);
  }
});
