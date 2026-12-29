import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { components, expected, names, page as index, rowed, steps } from "../helpers/late-texts.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

for (const kind of ["build", "dev"] as const) {
  test(`a text beside elements is written, and leaves them alone, also where the HTML has none yet, in a ${kind}`, async ({ page }) => {
    const site = `late-texts-${kind}-${process.pid}`;
    const errors: string[] = [];
    page.on("pageerror", ({ message }) => {
      if (!message.endsWith("/_stato/events due to access control checks.")) errors.push(message);
    });
    const root = writeSite(site, { ...devFiles, "src/components/cases.tsx": components, "src/pages/index.tsx": index });
    let server: StaticServer | undefined;
    let dev: DevProject | undefined;
    try {
      if (kind === "dev") dev = await openDev(root);
      else {
        expect((await build({ root })).diagnostics).toEqual([]);
        server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
      }
      await page.goto(server?.url ?? dev?.url ?? "");
      const sections = page.locator("main > section");
      await expect(sections).toHaveCount(names.length);
      await expect(page.locator("[data-c]:not([data-enhanced])")).toHaveCount(0);
      for (const [step, button] of ["two", "three", "two", "three"].entries()) {
        const values = steps[button === "two" ? 1 : 2] ?? [];
        for (const [at, name] of names.entries()) {
          const section = sections.nth(at);
          await section.locator(`button.${button}`).click();
          const shown = at < rowed ? values : values.slice(0, 1);
          const cells = section.locator(".cells");
          await expect(cells, name).toHaveCount(shown.length);
          const html = await cells.evaluateAll((found) => found.map((el) => el.innerHTML.replace(/ data-[\w-]+="[^"]*"|<\/?span[^>]*>|<template.*?<\/template>/g, "")));
          expect.soft(html, `${name}, step ${step + 1}`).toEqual(shown.map(expected));
        }
      }
      expect(errors).toEqual([]);
    } finally {
      await dev?.close();
      await server?.close();
      removeSite(site);
    }
  });
}
