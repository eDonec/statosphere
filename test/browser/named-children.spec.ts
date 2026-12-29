import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { cases, files } from "../helpers/named-children.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

for (const kind of ["build", "dev"] as const) {
  test.describe(`a function given by its name as the only child, in a ${kind}`, () => {
    const site = `named-children-${kind}-${process.pid}`;
    let server: StaticServer | undefined;
    let dev: DevProject | undefined;

    test.beforeAll(async () => {
      const root = writeSite(site, { ...devFiles, ...files });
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

    for (const place of ["shown", "late"]) {
      test(`a component that is ${place} calls it after a change`, async ({ page }) => {
        const errors: string[] = [];
        page.on("pageerror", ({ message }) => {
          if (!message.endsWith("/_stato/events due to access control checks.")) errors.push(message);
        });
        await page.goto(server?.url ?? dev?.url ?? "");
        const button = page.getByRole("button", { name: place, exact: true });
        await button.click();
        await button.click();
        const found = page.locator(`.${place} i`);
        await expect(found).toHaveCount(cases.length);
        for (const [at, { name, later }] of cases.entries()) {
          await found.nth(at).dispatchEvent("click");
          expect(await found.nth(at).evaluate((node) => `${node.title}|${node.lang}|${node.textContent}`), name).toBe(later);
        }
        expect(errors).toEqual([]);
      });
    }
  });
}
