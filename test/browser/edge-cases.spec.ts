import { join } from "node:path";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { hostile } from "../../examples/edge-cases/src/lib/hostile.ts";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { copySite, removeSite, repoRoot } from "../helpers/site.ts";

let site = "";
let server: StaticServer;
let problems: string[] = [];

test.beforeAll(async ({ browserName }, info) => {
  site = `edge-cases-${browserName}-${info.workerIndex}`;
  const root = copySite(site, join(repoRoot, "examples", "edge-cases"), ["dist", "node_modules"]);
  const { diagnostics, ok } = await build({ root });
  expect(diagnostics).toEqual([]);
  expect(ok).toBe(true);
  server = await startStaticServer({ root: join(root, "dist"), port: 0, level: 1 });
});

test.afterAll(async () => {
  await server.close();
  removeSite(site);
});

test.beforeEach(({ page }) => {
  problems = [];
  page.on("pageerror", (error) => problems.push(error.message));
});

test.afterEach(() => expect(problems).toEqual([]));

async function open(page: Page, path: string): Promise<void> {
  await page.goto(new URL(path, server.url).href);
  await expect(page.locator("[data-c]:not([data-enhanced])")).toHaveCount(0);
}

const press = (from: Locator, name: string): Promise<void> => from.getByRole("button", { name, exact: true }).click();
const parsed = (text: string): string => text.replace(/\r\n?/g, "\n");

test.describe("text the build writes comes back from the parser", () => {
  test.beforeEach(({ page }) => open(page, "/"));

  for (const { name, text } of hostile) {
    test(name, async ({ page }) => {
      const read = await page.locator(`#${name}`).evaluate((article) => {
        const one = (selector: string) => article.querySelector(selector);
        return {
          elements: article.querySelectorAll("*").length,
          text: one(".text").textContent,
          attribute: one(".attribute").getAttribute("title"),
          pre: one("pre").textContent,
          value: one(".value").value,
          children: one(".children").value,
          input: one("input").getAttribute("value"),
          chosen: one("select").selectedOptions[0]?.textContent,
        };
      });
      expect(read).toEqual({
        elements: 9,
        text: parsed(text),
        attribute: parsed(text),
        pre: parsed(text),
        value: parsed(text),
        children: parsed(text),
        input: parsed(text),
        chosen: "Same",
      });
    });
  }

  test("a captured value reaches the browser as it was written", async ({ page }) => {
    const echo = page.locator(".echo");
    const shown = (): Promise<(string | null)[]> => echo.evaluate((root) => [root.querySelector("output")?.textContent ?? null, root.querySelector("p")?.getAttribute("title") ?? null]);
    for (const { name, text } of hostile) {
      await press(echo, name);
      expect(await shown(), name).toEqual([text, text]);
    }
    await press(echo, "note");
    const all = hostile.map(({ text }) => text).join("|");
    expect(await shown()).toEqual([all, all]);
  });
});

test.describe("controls", () => {
  test.beforeEach(({ page }) => open(page, "/controls/"));

  test("a field shows what its state kept of the text, not what was typed", async ({ page }) => {
    const field = page.locator(".digits input");
    await field.press("End");
    await field.pressSequentially("a3b");
    await expect(field).toHaveValue("123");
    await expect(page.locator(".digits output")).toHaveText("123");
    await field.press("x");
    await expect(field).toHaveValue("123");
  });

  test("typing in the middle of a field keeps the caret there", async ({ page }) => {
    const field = page.locator(".echo-field input");
    await field.evaluate((input) => {
      input.focus();
      input.setSelectionRange(5, 5);
    });
    await page.keyboard.type(", big");
    await expect(field).toHaveValue("hello, big world");
    expect(await field.evaluate((input) => [input.selectionStart, input.selectionEnd])).toEqual([10, 10]);
  });

  test("text being composed is not disturbed", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "Only Chromium lets a test compose text.");
    const field = page.locator(".echo-field input");
    await field.fill("");
    const session = await page.context().newCDPSession(page);
    for (const text of ["n", "ni", "に"]) await session.send("Input.imeSetComposition", { text, selectionStart: text.length, selectionEnd: text.length });
    await expect(page.locator(".echo-field output")).toHaveText("に");
    await session.send("Input.insertText", { text: "に" });
    await expect(field).toHaveValue("に");
  });

  for (const label of ["Number", "Plain"]) {
    test(`${label.toLowerCase()} field: zero is a value, and a number is not rewritten while it is typed`, async ({ page }) => {
      const group = page.locator(".amount", { hasText: label });
      const [field, output] = [group.locator("input"), group.locator("output")];
      await expect(field).toHaveValue("0");
      await field.fill("");
      await expect(output).toHaveText("0");
      await press(group, "Two");
      await expect(field).toHaveValue("2");
      await press(group, "Zero");
      await expect(field).toHaveValue("0");
      await field.fill("");
      await field.pressSequentially("0.050");
      await expect(field).toHaveValue("0.050");
      await expect(output).toHaveText("0.05");
      await press(group, "Two");
      await expect(field).toHaveValue("2");
    });
  }

  for (const name of ["value-first", "value-last"]) {
    test(`a range whose limit and value change together is not cut to the old limit: ${name}`, async ({ page }) => {
      const group = page.locator(`.${name}`);
      await press(group, "Grow");
      await expect(group.locator("input")).toHaveValue("80");
      await expect(group.locator("output")).toHaveText("80");
    });
  }

  test("two radio groups are independent, and a value outside a group clears it", async ({ page }) => {
    const [first, second] = [page.locator(".plans").nth(0), page.locator(".plans").nth(1)];
    const checked = (group: Locator): Promise<string[]> => group.locator("input:checked").evaluateAll((all) => all.map((radio) => radio.value));
    await first.getByLabel("pro").check();
    expect([await checked(first), await checked(second)]).toEqual([["pro"], ["free"]]);
    await press(second, "Team");
    expect([await checked(first), await checked(second)]).toEqual([["pro"], ["team"]]);
    await first.getByLabel("pro").press("ArrowDown");
    await expect(first.locator("output")).toHaveText("team");
    await press(first, "None");
    expect([await checked(first), await checked(second)]).toEqual([[], ["team"]]);
  });

  test("a select keeps showing its state when its options arrive, move, go and come back", async ({ page }) => {
    const group = page.locator(".late-options");
    const [select, output] = [group.locator("select"), group.locator("output")];
    await expect(select).toHaveValue("Paris");
    await press(group, "Load");
    await expect(select).toHaveValue("Nice");
    await press(group, "Reorder");
    await expect(select).toHaveValue("Nice");
    await press(group, "Drop");
    await expect(output).toHaveText("Nice");
    await press(group, "Restore");
    await expect(select).toHaveValue("Nice");
    await expect(output).toHaveText("Nice");
  });

  test("a select chooses inside groups, by implicit value, and falls to nothing for a value it lacks", async ({ page }) => {
    const [odd, small] = [page.locator(".grouped").nth(0), page.locator(".grouped").nth(1)];
    await expect(odd.locator("select")).toHaveValue('"q" & <x>');
    await expect(small.locator("select")).toHaveValue("Extra small");
    await press(odd, "Zero");
    await expect(odd.locator("select")).toHaveValue("0");
    await press(odd, "Clear");
    expect(await odd.locator("select").evaluate((select) => select.selectedIndex)).toBe(0);
    await press(odd, "Missing");
    expect(await odd.locator("select").evaluate((select) => select.selectedIndex)).toBe(-1);
    await odd.locator("select").selectOption("0");
    await expect(odd.locator("output")).toHaveText("0");
  });

  test("controls the browser restored after a visit elsewhere agree with their state", async ({ page }) => {
    await page.locator(".echo-field input").fill("kept");
    await page.locator(".grouped select").first().selectOption("0");
    await page.goto(new URL("/lists/", server.url).href);
    await page.goBack();
    await expect(page.locator("[data-c]:not([data-enhanced])")).toHaveCount(0);
    for (const group of [page.locator(".echo-field"), page.locator(".grouped").first()]) {
      await expect.poll(() => group.evaluate((root) => root.querySelector("output")?.textContent === root.querySelector("input, select")?.value)).toBe(true);
    }
  });
});

test.describe("events", () => {
  test.beforeEach(({ page }) => open(page, "/events/"));

  test("nested handlers run from the inside out, each with its own element", async ({ page }) => {
    await page.locator(".nested .plain b").click();
    await expect(page.locator(".nested output")).toHaveText("root capture, inner button, middle div, root");
  });

  test("a handler that stops the event stops it for the ones around it", async ({ page }) => {
    await page.locator(".nested .stop b").click();
    await expect(page.locator(".nested output")).toHaveText("root capture, stopped");
  });

  test("a click inside a disabled button does not run its handler", async ({ page }) => {
    await page.locator(".nested .off b").click({ force: true });
    await expect(page.locator(".nested output")).not.toContainText("disabled");
  });

  test("a handler that throws shows what it had assigned, and the next one still works", async ({ page }) => {
    const failing = page.locator(".failing");
    await press(failing, "Fail");
    await expect(failing.locator("output")).toHaveText("1");
    await press(failing, "Add");
    await expect(failing.locator("output")).toHaveText("11");
    expect(problems.splice(0)).toEqual([expect.stringContaining("expected failure")]);
  });
});

test.describe("rows with state of their own", () => {
  test.beforeEach(({ page }) => open(page, "/lists/"));

  const buttons = (page: Page): Locator => page.locator(".board li button");
  const reorder = (page: Page, order: string): Promise<void> =>
    page.locator(".board .order").evaluate((input, value) => {
      input.value = value;
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }, order);

  test("state, typed text and focus follow the key through every kind of move", async ({ page }) => {
    await buttons(page).nth(1).click();
    await page.getByLabel("Note on b").fill("mine");
    await page.getByLabel("Note on b").focus();
    await expect(page.locator(".board li.pressed")).toHaveText("b 1");
    for (const order of ["dcba", "bacd", "xbya", "acdb", "b", "eabf"]) {
      await reorder(page, order);
      expect(await buttons(page).allTextContents(), order).toEqual(order.split("").map((name) => `${name} ${name === "b" ? 1 : 0}`));
      await expect(page.getByLabel("Note on b")).toHaveValue("mine");
      await expect(page.getByLabel("Note on b")).toBeFocused();
    }
  });

  test("a row that was removed starts again when its key comes back", async ({ page }) => {
    await buttons(page).nth(0).click();
    await reorder(page, "bcd");
    await reorder(page, "");
    await expect(buttons(page)).toHaveCount(0);
    await reorder(page, "abcd");
    await expect(buttons(page)).toHaveText(["a 0", "b 0", "c 0", "d 0"]);
    await buttons(page).nth(0).click();
    await expect(buttons(page).nth(0)).toHaveText("a 1");
  });
});

test.describe("projected rows that are components", () => {
  test.beforeEach(({ page }) => open(page, "/lists/"));

  const shown = (page: Page): Promise<string[]> => page.locator(".directory tr:visible td:first-child").allTextContents();

  test("a filter and a sort hide and move them, and each keeps its state", async ({ page }) => {
    await page.getByRole("button", { name: "Call Mia 0" }).click();
    await expect(page.locator(".directory tr.called")).toHaveCount(1);
    await press(page.locator(".directory"), "Turn");
    expect(await shown(page)).toEqual(["Ben", "Mia", "Adam", "Zoe"]);
    await page.getByLabel("Find").fill("Mia");
    expect(await shown(page)).toEqual(["Mia"]);
    await expect(page.locator(".directory tr:visible")).toHaveClass("called marked");
    await page.getByRole("button", { name: "Call Mia 1" }).click();
    await page.getByLabel("Find").fill("");
    expect(await shown(page)).toEqual(["Ben", "Mia", "Adam", "Zoe"]);
    await expect(page.getByRole("button", { name: "Call Mia 2" })).toBeVisible();
  });

  test("a component that lists itself sorts its own rows and no others", async ({ page }) => {
    const names = (): Promise<string[]> => page.locator(".tree button").allTextContents();
    expect(await names()).toEqual(["root", "a", "a1", "a2", "b", "b1", "b2"]);
    await press(page.locator(".tree"), "a");
    expect(await names()).toEqual(["root", "a", "a2", "a1", "b", "b1", "b2"]);
    await press(page.locator(".tree"), "root");
    expect(await names()).toEqual(["root", "b", "b1", "b2", "a", "a2", "a1"]);
    await press(page.locator(".tree"), "b");
    expect(await names()).toEqual(["root", "b", "b2", "b1", "a", "a2", "a1"]);
  });
});
