import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";
import { items, page as index } from "../helpers/unknown-props.ts";

for (const kind of ["build", "dev"] as const) {
  test.describe(`a prop declared unknown, in a ${kind}`, () => {
    const site = `unknown-props-${kind}-${process.pid}`;
    let server: StaticServer | undefined;
    let dev: DevProject | undefined;

    test.beforeAll(async () => {
      const root = writeSite(site, { ...devFiles, ...items, "src/pages/index.tsx": index });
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

    test("every use follows its state, and one that follows nothing stays as the build wrote it", async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", ({ message }) => {
        if (!message.endsWith("/_stato/events due to access control checks.")) errors.push(message);
      });
      await page.goto(server?.url ?? dev?.url ?? "");
      const keys = (part: string) => page.locator(`${part} [data-key]`).evaluateAll((found) => found.map((one) => one.getAttribute("data-key")));
      const [us, ca, fr] = ["us", "ca", "fr"].map((short) => JSON.stringify({ code: short.toUpperCase(), name: { short } }));
      const day = (at: number): string => JSON.stringify(new Date(at));
      const still = await keys(".still");
      expect(await keys(".live")).toEqual(["0", us, us, "US", "US", `${us}0`, "0,US", `0,${day(0)},{},{}`, day(0), day(0), us, ca, "US", "CA", "0"]);
      await page.locator(".live > .told").click();
      await expect(page.locator(".live > .told")).toHaveText(us as string);
      await page.locator(".next").click();
      await expect.poll(() => keys(".live")).toEqual(["1", ca, ca, "CA", "CA", `${ca}1`, "1,CA", `1,${day(0)},{},{}`, day(1), day(1), ca, fr, "CA", "FR", "1"]);
      await page.locator(".live .gen .told").click();
      await expect(page.locator(".live .gen .told")).toHaveText("1");
      await page.locator(".live > .told").click();
      await expect(page.locator(".live > .told")).toHaveText(ca as string);
      await page.locator(".still > .told").click();
      await expect(page.locator(".still > .told")).toHaveText('{"still":[1]}');
      await page.locator(".still .gen .told").click();
      await expect(page.locator(".still .gen .told")).toHaveText('["fixed"]');
      expect(await keys(".still")).toEqual(still);
      expect(errors).toEqual([]);
    });
  });
}
