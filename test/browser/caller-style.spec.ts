import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { page as index, parts } from "../helpers/caller-style.ts";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const red = "rgb(255, 0, 0)";

for (const kind of ["build", "dev"] as const) {
  test.describe(`the \`style\` of a caller beside properties that follow state, in a ${kind}`, () => {
    const site = `caller-style-${kind}-${process.pid}`;
    let server: StaticServer | undefined;
    let dev: DevProject | undefined;
    const errors: string[] = [];

    test.beforeAll(async () => {
      const root = writeSite(site, { ...devFiles, "src/parts.tsx": parts, "src/pages/index.tsx": index });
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
    });
    test.afterEach(() => expect(errors).toEqual([]));

    const styles = (page: Page, name: string, ...names: string[]): Promise<string[]> =>
      page.locator(`.${name}`).evaluate((element, found) => found.map((property) => (element as unknown as { style: { getPropertyValue(name: string): string } }).style.getPropertyValue(property)), names);
    const press = (page: Page, name: string): Promise<void> => page.getByRole("button", { name, exact: true }).click();

    test("a property after the spread wins, and the caller keeps the others", async ({ page }) => {
      expect(await styles(page, "after", "--w", "color")).toEqual(["1", red]);
      await expect(async () => {
        await press(page, "after");
        expect(await styles(page, "after", "--w", "color")).not.toEqual(["1", red]);
      }).toPass();
      expect((await styles(page, "after", "--w", "color"))[1]).toBe(red);
      await press(page, "after-bare");
      expect(await styles(page, "after-bare", "--w", "color")).toEqual(["2", ""]);
    });

    test("a property before the spread follows state only where the caller does not give it", async ({ page }) => {
      await press(page, "before");
      await expect.poll(() => styles(page, "before", "--w", "color")).toEqual(["2", "rgb(0, 0, 255)"]);
      for (const [name, given] of [["before-own", ["7", red]], ["before-none", ["2", ""]]] as const) {
        await press(page, name);
        await press(page, "before");
        expect(await styles(page, name, "--w", "color")).toEqual(given);
      }
    });

    test("several spreads, of a call too", async ({ page }) => {
      expect(await styles(page, "between", "--w", "--side", "--last")).toEqual(["1", "9px", "1"]);
      await press(page, "between");
      await expect.poll(() => styles(page, "between", "--w", "--side", "--last")).toEqual(["2", "9px", "2"]);
    });

    test("each use of one component has its own", async ({ page }) => {
      expect(await styles(page, "fixed", "--value", "color")).toEqual(["3", red]);
      expect(await page.locator(".fixed").getAttribute("data-c")).toBeNull();
      await press(page, "bars");
      await expect.poll(() => styles(page, "bar-plain", "--value", "color")).toEqual(["2", ""]);
      expect(await styles(page, "bar-own", "--value", "color")).toEqual(["9", red]);
    });

    test("in a row that the browser makes", async ({ page }) => {
      await press(page, "rows");
      await expect(page.locator(".row-b")).toHaveCount(1);
      expect(await styles(page, "row-b", "--value", "color")).toEqual(["1", red]);
      expect(await styles(page, "row-a", "--value", "color")).toEqual(["0", red]);
    });
  });
}
