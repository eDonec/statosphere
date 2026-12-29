import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { fields, form } from "../helpers/optional-controls.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

for (const kind of ["build", "dev"] as const) {
  test.describe(`controls that some uses give no value, in a ${kind}`, () => {
    const site = `optional-controls-${kind}-${process.pid}`;
    let server: StaticServer | undefined;
    let dev: DevProject | undefined;
    const errors: string[] = [];

    test.beforeAll(async () => {
      const root = writeSite(site, {
        ...devFiles,
        "src/components/fields.tsx": fields,
        "src/components/form.tsx": form,
        "src/pages/index.tsx": 'import { Form } from "../components/form.tsx";\nexport default () => <main><Form /><input class="plain" /><a href="/other/">Other</a></main>;\n',
        "src/pages/other.tsx": 'import { Area, Field, NativeSelect } from "../components/fields.tsx";\nexport default () => <main><Field value="built" /><Field /><Area value="text" /><NativeSelect value="b"><option value="a">A</option><option value="b">B</option></NativeSelect></main>;\n',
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

    const at = (path: string): string => new URL(path, server?.url ?? dev?.url).href;
    const values = (page: Page, group: string): Promise<(string | boolean)[]> =>
      page.locator(`.${group}`).locator("input, textarea, select").evaluateAll((found) => (found as unknown as { type: string; checked: boolean; value: string }[]).map((each) => (each.type === "checkbox" ? each.checked : each.value)));
    const type = async (page: Page, group: string): Promise<void> => {
      const inside = page.locator(`.${group}`);
      const texts = inside.locator("input:not([type]), textarea");
      for (let index = 0; index < (await texts.count()); index += 1) {
        await texts.nth(index).click();
        await texts.nth(index).pressSequentially("xy");
      }
      for (const select of await inside.locator("select").all()) await select.selectOption("a");
      await inside.locator("[type=checkbox]").click();
      await inside.locator(".amount").fill("7");
    };
    const typed = ["xy", "xy", "kept textxy", "a", "a", true, "7", "xy"];

    test("a use that gives none keeps what the visitor does, before the script and after", async ({ page }) => {
      let release = (): void => {};
      const held = new Promise<void>((done) => {
        release = done;
      });
      let asked = 0;
      await page.route(/\.js|\/components\/|\/@/, async (route) => {
        asked += 1;
        await held;
        await route.continue();
      });
      await page.goto(at("/"), { waitUntil: "commit" });
      await expect(page.locator("a")).toBeVisible();
      expect(await values(page, "free")).toEqual(["", "", "kept text", "b", "b", false, "", ""]);
      await type(page, "free");
      expect(asked).toBeGreaterThan(0);
      release();
      const busy = page.locator(".free input").first();
      await expect(async () => {
        await page.locator(".busy").click();
        await expect(busy).toBeDisabled({ timeout: 200 });
      }).toPass();
      expect(await values(page, "free")).toEqual(typed);
      await page.locator(".set").click();
      await page.evaluate("void dispatchEvent(new Event('pageshow'))");
      expect(await values(page, "free")).toEqual(typed);
      expect(await values(page, "given")).toEqual(["set", "set", "set", "c", "c", true, "5", "set"]);
    });

    test("a use that gives one follows it, and writes it again at `pageshow`", async ({ page }) => {
      await page.goto(at("/"));
      await page.waitForLoadState("networkidle");
      expect(await values(page, "given")).toEqual(["", "", "", "b", "b", false, "1", ""]);
      await page.getByLabel("Field", { exact: true }).click();
      await page.keyboard.type("abc");
      await expect(page.locator("output")).toHaveText("abc");
      expect(await values(page, "given")).toEqual(["abc", "abc", "abc", "b", "b", false, "1", "abc"]);
      await page.locator(".given textarea").fill("changed");
      await page.evaluate("void dispatchEvent(new Event('pageshow'))");
      await expect(page.locator(".given textarea")).toHaveValue("abc");
    });

    test("state that becomes `undefined` leaves the control as it is, and an empty value empties it", async ({ page }) => {
      await page.goto(at("/"));
      await page.waitForLoadState("networkidle");
      expect(await values(page, "loose")).toEqual(["start", "start", true, true, "start", "start", "", "a"]);
      await expect(page.locator(".loose input").nth(5)).not.toHaveAttribute("value");
      await page.locator(".none").click();
      expect(await values(page, "loose")).toEqual(["start", "start", true, true, "start", "start", "", "a"]);
      await expect(page.locator("li input:not([type])")).toHaveValue("one");
      await page.locator(".loose input").first().fill("typed");
      await page.locator(".busy").click();
      await page.evaluate("void dispatchEvent(new Event('pageshow'))");
      expect((await values(page, "loose"))[0]).toBe("typed");
      await page.locator(".again").click();
      expect(await values(page, "loose")).toEqual(["b", "b", true, true, "b", "b", "b", "b"]);
      await page.locator(".empty").click();
      expect(await values(page, "loose")).toEqual(["", "", false, false, "", "", "", ""]);
      await expect(page.locator("li input:not([type])")).toHaveValue("");
    });

    test("a row that gives none keeps what was typed when the list changes", async ({ page }) => {
      await page.goto(at("/"));
      await page.waitForLoadState("networkidle");
      await page.locator("li .amount").fill("3");
      await page.locator(".more").click();
      await expect(page.locator("li input:not([type])")).toHaveCount(2);
      await expect(page.locator("li .amount").first()).toHaveValue("3");
      await expect(page.locator("li .amount").nth(1)).toHaveValue("");
      await expect(page.locator("li input:not([type])").nth(1)).toHaveValue("new");
    });

    test("typed text stays after a visit to another page and back", async ({ page }) => {
      await page.goto(at("/"));
      await page.waitForLoadState("networkidle");
      await type(page, "free");
      await page.locator(".plain").fill("kept");
      expect(await values(page, "free")).toEqual(typed);
      await page.locator("a").click();
      await expect(page.locator("main input").first()).toHaveValue("built");
      await expect(page.locator("textarea")).toHaveValue("text");
      await expect(page.locator("select")).toHaveValue("b");
      await expect(page.locator("[data-c], [data-p]")).toHaveCount(0);
      await page.goBack();
      await expect(page.locator("[data-enhanced] input").first()).toBeVisible();
      const restored = (await page.locator(".plain").inputValue()) === "kept";
      expect(restored || kind === "dev", "only a page of the dev server, which is not stored, may lose what a plain input held").toBe(true);
      if (restored) await expect.poll(() => values(page, "free")).toEqual(typed);
      await page.locator(".busy").click();
      await expect(page.locator(".free input").first()).toBeDisabled();
    });
  });
}
