import { expect, type Locator, type Page, test } from "@playwright/test";
import { attach } from "../helpers/attach.ts";

const visible = (rows: Locator): Promise<string[]> => rows.locator("visible=true").allTextContents();
const press = (page: Page, name: string): Promise<void> => page.getByRole("button", { name, exact: true }).click();

test.describe("projections", () => {
  let errors: string[];
  test.beforeEach(async ({ page }) => {
    errors = await attach(page, "projection", { "section": "People", "main > table": "Rows", "main > div": "Colours", "form": "Edits", "aside": "Levels" });
  });
  test.afterEach(() => expect(errors).toEqual([]));

  test("a filter, a sort and a slice show, order and hide rows between static siblings", async ({ page }) => {
    const rows = page.locator("section tr");
    const next = page.getByRole("button", { name: "Next" });
    expect(await visible(rows)).toEqual(["Name", "Adam </script>", "Ben", "End"]);
    await next.click();
    expect(await visible(rows)).toEqual(["Name", "Zoe", "End"]);
    await expect(next).toBeDisabled();
    await page.getByRole("searchbox").fill("e");
    expect(await visible(rows)).toEqual(["Name", "Ben", "Zoe", "End"]);
    await expect(page.locator("section p")).toHaveText("2 people");
    await press(page, "By team");
    expect(await visible(rows)).toEqual(["Name", "Zoe", "Ben", "End"]);
    await expect(rows.locator("visible=true").nth(1)).toHaveClass("core");
    await page.getByRole("searchbox").fill("nobody");
    expect(await visible(rows)).toEqual(["Name", "End"]);
    await page.getByRole("searchbox").fill("");
    expect(await visible(rows)).toEqual(["Name", "Zoe", "Ben", "End"]);
  });

  test("a row that is in place is not moved", async ({ page }) => {
    const moved = await page.evaluate(`(() => {
      const observer = new MutationObserver(() => {});
      observer.observe(document.querySelector("section tbody"), { childList: true });
      const input = document.querySelector("input");
      return ["ben", "", "zoe"].map((query) => {
        input.value = query;
        input.dispatchEvent(new Event("input"));
        return observer.takeRecords().flatMap((record) => [...record.addedNodes]).length;
      });
    })()`);
    expect(moved).toEqual([0, 0, 0]);
  });

  test("the rows of a table without a <tbody> are reversed and put back", async ({ page }) => {
    const rows = page.locator("main > table tr");
    await rows.first().click();
    expect(await visible(rows)).toEqual(["4. Ben", "3. Mia", "2. Adam </script>", "1. Zoe"]);
    await rows.first().click();
    expect(await visible(rows)).toEqual(["1. Zoe", "2. Adam </script>", "3. Mia", "4. Ben"]);
  });

  test("a projection in a hidden branch is brought up to date when the branch is shown", async ({ page }) => {
    await press(page, "Last");
    await press(page, "Open");
    expect(await visible(page.locator("main > div li"))).toEqual(["green", "blue"]);
    await press(page, "Last");
    expect(await visible(page.locator("main > div li"))).toEqual(["red", "green", "blue"]);
  });

  test("a module-scope array read inside its own chain is one array, and a list that is missing stops nothing", async ({ page }) => {
    expect(await visible(page.locator("aside ol li"))).toEqual(["mid", "high"]);
    await page.locator("aside ol").click();
    expect(await visible(page.locator("aside ol li"))).toEqual(["high"]);
    await expect(page.locator("aside output")).toHaveText("2");
  });

  test("a handler that a move runs is not lost", async ({ page }) => {
    const input = page.locator("form input").first();
    await input.focus();
    await input.press("a");
    expect(await page.evaluate(`[...document.querySelectorAll("form input")].map((one) => one.name)`)).toEqual(["Ben", "Mia", "Adam </script>", "Zoe"]);
    const edits = await page.locator("form output").textContent();
    await page.locator("form input").last().focus();
    await page.locator("form input").nth(1).focus();
    await expect(page.locator("form output")).not.toHaveText(edits ?? "");
  });
});

test.describe("data islands and narrowed captures", () => {
  test("an instance reads data-p or its island", async ({ page }) => {
    for (const root of ["main > p:nth-of-type(1)", "main > p:nth-of-type(2)"]) {
      const errors = await attach(page, "data-island", { [root]: "Note" });
      await page.locator(`${root} button`).click();
      await expect(page.locator(`${root} button`)).toBeDisabled();
      expect(errors).toEqual([]);
    }
  });

  test("a <select> root with a projection of its options reads its island", async ({ page }) => {
    const errors = await attach(page, "data-island", { "main > select": "Picker" });
    const select = page.locator("main > select");
    await expect(select).toHaveValue("b");
    await select.selectOption("a");
    await expect(select).toHaveValue("a");
    expect(await select.locator("option:not([hidden])").allTextContents()).toEqual(["a"]);
    expect(errors).toEqual([]);
  });

  test("a computed key and nested fields read what was captured", async ({ page }) => {
    const errors = await attach(page, "capture-narrowing", { "main > button": "Greeting", "main > ul": "Cities", "main > div": "Names" });
    await page.locator("main > button").click();
    await expect(page.locator("main > button")).toHaveText("Bonjour");
    for (let click = 0; click < 4; click += 1) await page.locator("main > ul").dispatchEvent("click");
    await expect(page.locator("main > ul li")).toBeHidden();
    await page.locator("main input").fill("x");
    await expect(page.locator("main > div li")).toBeHidden();
    expect(errors).toEqual([]);
  });
});

test.describe("control bindings", () => {
  const roots = { "form:nth-of-type(1)": "Search", "form:nth-of-type(2)": "Order" };

  test("state follows a value the browser put in a control before the script ran", async ({ page }) => {
    const errors = await attach(page, "control-binding", roots, "load", async () => {
      await page.getByRole("searchbox").fill("early");
      await page.locator("select").first().selectOption("s");
      await page.getByRole("spinbutton").fill("4");
      await page.getByRole("radio", { name: "pro" }).check();
    });
    await expect(page.locator("output")).toHaveText("early");
    expect(await page.title()).toBe("4 x s");
    await expect(page.getByRole("radio", { name: "free" })).toBeChecked();
    expect(errors).toEqual([]);
  });

  test("a control shows its state, and typing a decimal point is not undone", async ({ page }) => {
    const errors = await attach(page, "control-binding", roots);
    await expect(page.locator("textarea").first()).toHaveValue("\nSecond line");
    const number = page.getByRole("spinbutton");
    await number.fill("");
    await number.pressSequentially("1.5");
    await expect(number).toHaveValue("1.5");
    await page.getByRole("checkbox").uncheck();
    await expect(page.locator("form:nth-of-type(2) textarea")).toHaveCount(0);
    await page.locator("input:not([type])").first().fill("typed");
    await page.getByRole("button", { name: "Reset" }).click();
    await expect(page.locator("input:not([type])").first()).toHaveValue("");
    expect(errors).toEqual([]);
  });

  test("a control that holds no number yet is left as it is typed", async ({ page }) => {
    const errors = await attach(page, "control-binding", roots);
    const number = page.locator('input[data-r$="1"][type="number"]');
    await number.evaluate((control) => control.setAttribute("type", "text"));
    const text = page.locator('input[type="text"]');
    await text.fill("");
    await text.pressSequentially("-5");
    await expect(text).toHaveValue("-5");
    expect(errors).toEqual([]);
  });
});
