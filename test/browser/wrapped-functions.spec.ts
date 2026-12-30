import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";
import { wrappedForms, wrappedPage } from "../helpers/wrapped-functions.ts";

for (const kind of ["build", "dev"] as const) {
  test(`a function around one that is given follows both, beside other state (${kind})`, async ({ page }) => {
    const site = `wrapped-functions-${kind}-${process.pid}-${test.info().project.name}`;
    const root = writeSite(site, { ...devFiles, "src/pages/index.tsx": wrappedPage });
    const errors: string[] = [];
    page.on("pageerror", ({ message }) => {
      if (!message.endsWith("/_stato/events due to access control checks.")) errors.push(message);
    });
    if (kind === "build") expect((await build({ root })).diagnostics).toEqual([]);
    const server = kind === "dev" ? await openDev(root) : await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
    try {
      for (const isMarkFirst of [false, true]) {
        await page.goto(server.url);
        await expect(page.locator("main")).toHaveAttribute("data-enhanced", "");
        let marks = 0;
        const mark = async (): Promise<void> => {
          await page.locator("#mark").click();
          marks += 1;
        };
        if (isMarkFirst) await mark();
        for (const giver of ["state", "pure"]) {
          for (const form of wrappedForms) {
            const id = `${giver}${form}`;
            const part = page.locator(`#${id}`);
            const shown = (k: number): string => (form === "Tested" ? "has" : `${giver === "state" ? `m${"!".repeat(marks)}` : "p"}${k}`);
            const isPressed = form.endsWith("Pressed");
            const says = async (k: number, count: number): Promise<void> => {
              if (isPressed) for (const button of await part.locator(".say").all()) await button.click();
              await expect(part.locator("b"), id).toHaveText(Array.from({ length: count }, () => shown(k)));
            };
            if (form === "Side") {
              await expect(part.locator("b"), id).toHaveCount(0);
              await part.locator(".turn").click();
            }
            await says(0, 1);
            await part.locator(".k").click();
            await says(1, 1);
            if (form.startsWith("Row")) await part.locator(".more").click();
            const count = form.startsWith("Row") ? 2 : 1;
            await says(1, count);
            await mark();
            await says(1, count);
            await part.locator(".k").click();
            await says(2, count);
            if (form === "Tested") await expect(part.locator("i")).toHaveText("2");
          }
        }
      }
      expect(errors).toEqual([]);
    } finally {
      await server.close();
      removeSite(site);
    }
  });
}
