import { join } from "node:path";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { copySite, removeSite, repoRoot } from "../helpers/site.ts";

const [one, two, three] = ["buy some cheese", "feed the cat", "book a doctors appointment"] as const;
const storageKey = "todos-stato";

let site = "";
let server: StaticServer;
let problems: string[] = [];

test.beforeAll(async ({ browserName }, info) => {
  site = `todomvc-${browserName}-${info.workerIndex}`;
  const root = copySite(site, join(repoRoot, "examples", "todomvc"), ["dist", "node_modules"]);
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
  await expect(page.locator("[data-c]:not([data-enhanced])")).toHaveCount(0);
  await expect(items(page)).toHaveCount(0);
});

test.afterEach(() => expect(problems).toEqual([]));

const items = (page: Page): Locator => page.locator(".todo-list li");
const visible = (page: Page): Locator => page.locator(".todo-list li:visible");
const labels = (page: Page): Locator => page.locator(".todo-list li:visible label");
const field = (page: Page): Locator => page.locator(".new-todo");
const toggle = (page: Page, at: number): Locator => items(page).nth(at).locator(".toggle");
const editor = (page: Page, at: number): Locator => items(page).nth(at).locator(".edit");
const filter = (page: Page, name: string): Locator => page.locator(".filters li a", { hasText: name });
const classes = (page: Page): Promise<string[]> => items(page).evaluateAll((all) => all.map((item) => item.className));

async function add(page: Page, ...titles: readonly string[]): Promise<void> {
  for (const title of titles) {
    await field(page).fill(title);
    await field(page).press("Enter");
  }
}

const edit = (page: Page, at: number): Promise<void> => items(page).nth(at).locator("label").dblclick();

const stored = (page: Page): Promise<{ title: string; completed: boolean }[]> =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "null"), storageKey);

test("the new todo field has the focus when the page opens", async ({ page }) => {
  await expect(field(page)).toBeFocused();
});

test("the main section and the footer are hidden while there is no todo", async ({ page }) => {
  await expect(page.locator(".main")).toBeHidden();
  await expect(page.locator(".footer")).toBeHidden();
  await add(page, one);
  await expect(page.locator(".main")).toBeVisible();
  await expect(page.locator(".footer")).toBeVisible();
});

test.describe("new todo", () => {
  test("todos are appended in order, the field is cleared and the count follows", async ({ page }) => {
    await add(page, one);
    await expect(field(page)).toHaveValue("");
    await expect(page.locator(".todo-count")).toHaveText("1 item left");
    await add(page, two, three);
    await expect(labels(page)).toHaveText([one, two, three]);
    await expect(page.locator(".todo-count")).toHaveText("3 items left");
    expect((await stored(page)).map(({ title }) => title)).toEqual([one, two, three]);
  });

  test("the text is trimmed, and an empty one adds nothing", async ({ page }) => {
    await add(page, `    ${one}    `, "   ");
    await expect(items(page)).toHaveCount(1);
    expect(await labels(page).first().evaluate((label) => label.textContent)).toBe(one);
  });

  test("markup in a title is text", async ({ page }) => {
    await add(page, "<img src=x onerror=alert(1)>");
    await expect(labels(page)).toHaveText(["<img src=x onerror=alert(1)>"]);
    await expect(items(page).locator("img")).toHaveCount(0);
  });
});

test.describe("mark all as completed", () => {
  test.beforeEach(({ page }) => add(page, one, two, three));

  test("completes every todo and clears them again", async ({ page }) => {
    const all = page.locator(".toggle-all");
    await all.check();
    expect(await classes(page)).toEqual(["completed", "completed", "completed"]);
    expect((await stored(page)).every(({ completed }) => completed)).toBe(true);
    await all.uncheck();
    expect(await classes(page)).toEqual(["", "", ""]);
  });

  test("follows the todos as they are completed and cleared", async ({ page }) => {
    const all = page.locator(".toggle-all");
    await all.check();
    await toggle(page, 0).uncheck();
    await expect(all).not.toBeChecked();
    await toggle(page, 0).check();
    await expect(all).toBeChecked();
  });
});

test("a todo is completed and cleared on its own", async ({ page }) => {
  await add(page, one, two);
  await toggle(page, 0).check();
  expect(await classes(page)).toEqual(["completed", ""]);
  await toggle(page, 1).check();
  expect(await classes(page)).toEqual(["completed", "completed"]);
  await toggle(page, 0).uncheck();
  expect(await classes(page)).toEqual(["", "completed"]);
});

test("the destroy button removes its todo", async ({ page }) => {
  await add(page, one, two, three);
  await items(page).nth(1).hover();
  await items(page).nth(1).locator(".destroy").click();
  await expect(labels(page)).toHaveText([one, three]);
});

test.describe("editing", () => {
  test.beforeEach(async ({ page }) => {
    await add(page, one, two, three);
    await edit(page, 1);
    await expect(editor(page, 1)).toBeFocused();
  });

  test("hides the other controls and starts from the title", async ({ page }) => {
    await expect(toggle(page, 1)).toBeHidden();
    await expect(items(page).nth(1).locator("label")).toBeHidden();
    await expect(editor(page, 1)).toHaveValue(two);
    await expect(editor(page, 0)).toBeHidden();
  });

  test("Enter saves the trimmed text", async ({ page }) => {
    await editor(page, 1).fill("    buy some sausages    ");
    await editor(page, 1).press("Enter");
    await expect(labels(page)).toHaveText([one, "buy some sausages", three]);
    expect((await stored(page))[1]?.title).toBe("buy some sausages");
  });

  test("leaving the field saves", async ({ page }) => {
    await editor(page, 1).fill("buy some sausages");
    await editor(page, 1).blur();
    await expect(labels(page)).toHaveText([one, "buy some sausages", three]);
  });

  test("an empty text removes the todo", async ({ page }) => {
    await editor(page, 1).fill("");
    await editor(page, 1).press("Enter");
    await expect(labels(page)).toHaveText([one, three]);
  });

  test("Escape gives the title back, and the next edit starts from it", async ({ page }) => {
    await editor(page, 1).fill("foo");
    await editor(page, 1).press("Escape");
    await expect(labels(page)).toHaveText([one, two, three]);
    await edit(page, 1);
    await expect(editor(page, 1)).toHaveValue(two);
  });
});

test("clear completed removes the completed todos and hides itself", async ({ page }) => {
  await add(page, one, two, three);
  const clear = page.locator(".clear-completed");
  await expect(clear).toBeHidden();
  await toggle(page, 1).check();
  await expect(clear).toHaveText("Clear completed");
  await clear.click();
  await expect(labels(page)).toHaveText([one, three]);
  await expect(clear).toBeHidden();
});

test("the todos survive a reload", async ({ page }) => {
  await add(page, one, two);
  await toggle(page, 0).check();
  await page.reload();
  await expect(labels(page)).toHaveText([one, two]);
  expect(await classes(page)).toEqual(["completed", ""]);
  await expect(toggle(page, 0)).toBeChecked();
  await expect(toggle(page, 1)).not.toBeChecked();
  await add(page, three);
  await toggle(page, 2).check();
  expect(await classes(page)).toEqual(["completed", "", "completed"]);
});

test("stored text that is no list of todos leaves the list empty", async ({ page }) => {
  for (const text of ["{", "null", "{}", '[1, null, { "title": 3 }]']) {
    await page.evaluate(([key, value]) => localStorage.setItem(key, value), [storageKey, text] as const);
    await page.reload();
    await expect(page.locator("[data-c]:not([data-enhanced])")).toHaveCount(0);
    await expect(items(page)).toHaveCount(0);
  }
});

test.describe("routing", () => {
  test.beforeEach(async ({ page }) => {
    await add(page, one, two, three);
    await toggle(page, 1).check();
  });

  test("each filter shows its todos and is the one highlighted", async ({ page }) => {
    const views = { Active: [one, three], Completed: [two], All: [one, two, three] };
    await expect(page.locator(".filters .selected")).toHaveText("All");
    for (const [name, titles] of Object.entries(views)) {
      await filter(page, name).click();
      await expect(labels(page)).toHaveText(titles);
      await expect(page.locator(".filters .selected")).toHaveText(name);
    }
  });

  test("the back button goes through the filters", async ({ page }) => {
    for (const name of ["All", "Active", "Completed"]) await filter(page, name).click();
    await expect(visible(page)).toHaveCount(1);
    await page.goBack();
    await expect(visible(page)).toHaveCount(2);
    await page.goBack();
    await expect(visible(page)).toHaveCount(3);
  });

  test("a todo leaves the view when it no longer matches, and the filter survives a reload", async ({ page }) => {
    await filter(page, "Active").click();
    await toggle(page, 0).click();
    await expect(labels(page)).toHaveText([three]);
    await expect(toggle(page, 0)).not.toBeChecked();
    await page.reload();
    await expect(labels(page)).toHaveText([three]);
  });
});
