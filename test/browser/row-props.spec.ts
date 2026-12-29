import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { filesOf, rows } from "../helpers/row-props.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const all = Object.values(rows);

for (const kind of ["build", "dev"] as const) {
  test.describe(`a component of a row that its build must read, in a ${kind}`, () => {
    test.fixme(true, "waits for feat/library-roots");
    const site = `row-props-${kind}-${process.pid}`;
    let server: StaticServer | undefined;
    let dev: DevProject | undefined;
    const errors: string[] = [];

    test.beforeAll(async () => {
      const root = writeSite(site, { ...devFiles, ...filesOf(all.map(({ row }) => row).join(""), all.map(({ still }) => still).join("")) });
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
    test.beforeEach(async ({ page }) => {
      errors.length = 0;
      page.on("pageerror", ({ message }) => errors.push(message));
      await page.goto(server?.url ?? dev?.url ?? "");
      await expect(page.locator("section")).toHaveAttribute("data-enhanced", "");
    });
    test.afterEach(() => expect(errors).toEqual([]));

    test("follows its item", async ({ page }) => {
      await expect(page.locator("#f-a")).toHaveValue("ONE");
      await page.locator(".change").click();
      await expect(page.locator("#f-a")).toHaveValue("NEW");
      await expect(page.locator("li b")).toHaveText(["new", "new"]);
      await expect(page.locator("li b").first()).toHaveAttribute("class", "tone-new");
      await expect(page.locator(".chosen")).toHaveText(["new", "new"]);
      await expect(page.locator(".content")).toHaveText(["new", "new"]);
    });

    test("is whole in a new row, with an id of its own", async ({ page }) => {
      await page.locator(".add").click();
      const row = page.locator("li").nth(2);
      await expect(row.locator("#f-c")).toHaveValue("THREE");
      await expect(row.locator("b")).toHaveAttribute("class", "tone-three");
      await expect(row.locator("#s-c")).toHaveText("three");
      await row.locator(".trigger").click();
      await expect(page.locator(".content:visible")).toHaveText(["three"]);
      expect(new Set(await page.locator(".content").evaluateAll((menus) => menus.map(({ id }) => id))).size).toBe(3);
    });
  });
}
