import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { corners, fields, form, group, page as index, rows, tasks } from "../helpers/early-input.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

for (const kind of ["build", "dev"] as const) {
  test.describe(`what a visitor does before the script, in a ${kind}`, () => {
    const site = `early-input-${kind}-${process.pid}`;
    let server: StaticServer | undefined;
    let dev: DevProject | undefined;
    const errors: string[] = [];

    test.beforeAll(async () => {
      const root = writeSite(site, {
        ...devFiles,
        "src/components/fields.tsx": fields,
        "src/components/corners.tsx": corners,
        "src/components/form.tsx": form,
        "src/components/group.tsx": group,
        "src/components/rows.tsx": rows,
        "src/components/tasks.ts": tasks,
        "src/pages/index.tsx": index,
        "src/pages/other.tsx": "export default () => <p>Other</p>;\n",
      });
      if (kind === "dev") dev = await openDev(root);
      else {
        const result = await build({ root });
        if (!result.ok) throw new Error(result.diagnostics.map(({ message }) => message).join("\n"));
        server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
      }
    });
    test.afterAll(async () => {
      await dev?.close();
      await server?.close();
      removeSite(site);
    });
    test.beforeEach(({ page }) => {
      errors.length = 0;
      page.on("pageerror", ({ message }) => {
        const isCutConnection = message.endsWith("/_stato/events due to access control checks.");
        if (!isCutConnection) errors.push(message);
      });
    });
    test.afterEach(() => expect(errors).toEqual([]));

    const url = (): string => server?.url ?? dev?.url ?? "";
    const early = async (page: Page, act: () => Promise<void>): Promise<void> => {
      let release = (): void => {};
      const held = new Promise<void>((done) => {
        release = done;
      });
      await page.route(/\.js|\/components\/|\/@/, async (route) => {
        await held;
        await route.continue();
      });
      await page.goto(url(), { waitUntil: "commit" });
      await expect(page.locator("a")).toBeVisible();
      await act();
      expect(await page.locator("[data-enhanced]").count()).toBe(0);
      release();
      await expect(page.locator("form")).toHaveAttribute("data-enhanced", "");
    };
    const started = async (page: Page): Promise<void> => {
      await page.waitForLoadState("load");
      const eager = page.locator('[data-c]:not(section:has(h2, h3), section:has(h2, h3) *, [aria-label="Draft"])').filter({ hasNotText: /-b$/ });
      await expect(eager.first()).toBeVisible();
      await expect(eager.and(page.locator(":not([data-enhanced])"))).toHaveCount(0);
    };
    const field = (page: Page, label: string) => page.getByLabel(label, { exact: true });
    const type = async (page: Page, label: string, text: string): Promise<void> => {
      await field(page, label).click();
      await page.keyboard.type(text);
    };
    const said = (page: Page) => page.locator("output");

    test("nothing is called where nothing was done", async ({ page }) => {
      await early(page, async () => {});
      await expect(said(page)).toHaveText("|||off|a|free|0");
      await expect(page.locator(".choice")).toHaveText("one");
    });

    test("typed text reaches the handler of the parent, for each control", async ({ page }) => {
      await early(page, async () => {
        await type(page, "Name", "ab");
        await type(page, "Mail", "cd");
        await type(page, "Digits", "12");
        await type(page, "Unheard", "xy");
        await field(page, "Terms").click();
        await field(page, "Letter").selectOption("c");
      });
      await expect(said(page)).toHaveText("ab|cd|12|on|c|free|2");
      for (const [label, value] of [["Name", "ab"], ["Mail", "cd"], ["Own name", "ab"], ["Digits", "12"], ["Unheard", ""], ["Letter", "c"], ["Fixed", "fixed"]] as const) await expect(field(page, label)).toHaveValue(value);
      await expect(field(page, "Terms")).toBeChecked();
      await field(page, "Terms").click();
      await expect(said(page)).toHaveText("ab|cd|12|off|c|free|2");
      await page.locator("form").getByRole("button").click();
      await expect(field(page, "Unheard")).toHaveValue("set");
      await expect(field(page, "Mail")).toHaveValue("m");
    });

    test("a handler that refuses the value puts the control back", async ({ page }) => {
      await early(page, () => type(page, "Digits", "1x"));
      await expect(field(page, "Digits")).toHaveValue("");
      await expect(said(page)).toHaveText("|||off|a|free|0");
    });

    test("a radio group calls the handler of the one that is checked", async ({ page }) => {
      await early(page, async () => {
        await field(page, "team").click();
        await field(page, "three").click();
      });
      await expect(said(page)).toHaveText("|||off|a|team|1");
      await expect(field(page, "team")).toBeChecked();
      await expect(page.locator(".choice")).toHaveText("three");
      await expect(field(page, "three")).toBeChecked();
      await field(page, "two").click();
      await expect(page.locator(".choice")).toHaveText("two");
    });

    test("a row of a list calls its handler with its item", async ({ page }) => {
      await early(page, async () => {
        await type(page, "Row 1", "!");
        await field(page, "Done 2").click();
        await type(page, "Part 2", "?");
        await field(page, "Task 2").click();
      });
      await expect(page.locator(".list")).toHaveText("one!:false|two?:true");
      await expect(field(page, "Row 1")).toHaveValue("one!");
      await expect(field(page, "Part 1")).toHaveValue("one!");
      await expect(field(page, "Row 2")).toHaveValue("two?");
      await expect(field(page, "Done 2")).toBeChecked();
      await expect(page.locator(".tasks")).toHaveText("false|true");
      await expect(field(page, "Task 2")).toBeChecked();
      await field(page, "Task 2").click();
      await expect(page.locator(".tasks")).toHaveText("false|false");
    });

    test("a control waits for a parent that starts later", async ({ page }) => {
      await page.goto(url());
      await started(page);
      await field(page, "Lazy").evaluate((input: { value: string }) => {
        input.value = "typed";
      });
      await page.evaluate("void dispatchEvent(new Event('pageshow'))");
      await expect(field(page, "Lazy")).toHaveValue("typed");
      await expect(page.locator(".lazy")).toHaveText("");
      await page.locator("h2").hover();
      await expect(page.locator(".lazy")).toHaveText("typed");
      await expect(field(page, "Lazy")).toHaveValue("typed");
      await type(page, "Lazy", "!");
      await expect(page.locator(".lazy")).toHaveText("typed!");
    });

    test("text typed before the scripts waits for a parent that starts later, though the control also stands in a branch", async ({ page }) => {
      await early(page, async () => {
        for (const label of ["Lazy", "Between"]) {
          await field(page, label).evaluate((input: { value: string }) => {
            input.value = "typed";
          });
        }
      });
      await started(page);
      for (const label of ["Lazy", "Between"]) await expect(field(page, label)).toHaveValue("typed");
      await page.locator("h2").hover();
      await expect(page.locator(".lazy")).toHaveText("typed");
      await page.getByText("Rename").evaluate((button: { click(): void }) => button.click());
      await expect(field(page, "Renamed")).toHaveValue("typed");
      await expect(page.locator(".outer")).toHaveText("");
      await page.locator("h3").hover();
      await expect(page.locator(".outer")).toHaveText("typed");
      await expect(field(page, "Renamed")).toHaveValue("typed");
      await page.getByText("Open").click();
      await type(page, "Hidden", "new");
      await expect(page.locator(".hidden")).toHaveText("new");
    });

    test("a control that cannot hold the bound value, and that nobody touched, calls nothing", async ({ page }) => {
      await early(page, async () => {});
      await started(page);
      await page.evaluate("void dispatchEvent(new Event('pageshow'))");
      await expect(field(page, "Level")).toHaveValue("35");
      await expect(page.locator(".untouched")).toHaveText("|b");
      await page.getByText("More letters").click();
      await expect(field(page, "Late letter")).toHaveValue("b");
      await expect(page.locator(".untouched")).toHaveText("|b");
    });

    test("a tick in a row reaches the list at the start, and a later change of the list stays", async ({ page }) => {
      await early(page, () => field(page, "Tick 2").click());
      await expect(page.locator(".ticks")).toHaveText("false|true");
      await page.getByText("Untick").click();
      await expect(page.locator(".ticks")).toHaveText("false|false");
      await started(page);
      await page.evaluate("void dispatchEvent(new Event('pageshow'))");
      await expect(page.locator(".ticks")).toHaveText("false|false");
      await expect(field(page, "Tick 2")).not.toBeChecked();
    });

    test("a radio group over components that start apart keeps the choice, and a refused one goes back", async ({ page }) => {
      await early(page, async () => {
        await field(page, "kept-b").click();
        await field(page, "put-b").click();
      });
      await started(page);
      await expect(field(page, "kept-b")).toBeChecked();
      await expect(field(page, "put-b")).toBeChecked();
      await page.setViewportSize({ width: 1600, height: 700 });
      await expect(page.locator(".kept")).toHaveText("kept-b|1");
      await expect(field(page, "kept-b")).toBeChecked();
      await expect(page.locator(".put")).toHaveText("put-a|1");
      await expect(field(page, "put-a")).toBeChecked();
    });

    test("text typed in a component that has not started is kept, whatever another one wrote before it starts", async ({ page }) => {
      await page.goto(url());
      await started(page);
      await type(page, "Draft", "typed");
      await page.getByText("Wipe").click();
      await expect(field(page, "Draft")).toHaveValue("typed");
      await page.setViewportSize({ width: 1600, height: 700 });
      await expect(page.locator(".draft")).toHaveText("typed");
      await page.getByText("Wipe").click();
      await expect(field(page, "Draft")).toHaveValue("");
    });

    test("a handler that throws at the start leaves a component that works", async ({ page }) => {
      await early(page, () => type(page, "Throws", "early"));
      await started(page);
      expect(errors.splice(0)).toEqual([expect.stringContaining("refused")]);
      await field(page, "Throws").fill("later");
      await expect(page.locator(".throws")).toHaveText("later|InputEvent");
    });

    test("the handler of `input` gets an `InputEvent`", async ({ page }) => {
      await early(page, () => type(page, "Throws", "x"));
      await expect(page.locator(".throws")).toHaveText("x|InputEvent");
    });

    test("what the browser puts back after a visit elsewhere reaches the handlers", async ({ page }) => {
      await page.goto(url());
      await started(page);
      await type(page, "Plain", "kept");
      await type(page, "Name", "ab");
      await type(page, "Mail", "cd");
      await field(page, "Terms").click();
      await field(page, "team").click();
      await type(page, "Row 1", "!");
      await field(page, "Done 2").click();
      await page.locator("a").click();
      await expect(page.locator("p")).toHaveText("Other");
      await page.goBack();
      await expect(page.locator("[data-enhanced] input").first()).toBeVisible();
      const restored = (await field(page, "Plain").inputValue()) === "kept";
      expect(restored || kind === "dev", "only a page of the dev server, which is not stored, may lose what a plain input held").toBe(true);
      if (!restored) return;
      await expect(said(page)).toHaveText(/^ab\|cd\|\|on\|a\|team\|/);
      await expect(field(page, "Mail")).toHaveValue("cd");
      await expect(page.locator(".list")).toHaveText("one!:false|two:true");
      await expect(field(page, "Row 1")).toHaveValue("one!");
      await expect(field(page, "team")).toBeChecked();
    });
  });
}
