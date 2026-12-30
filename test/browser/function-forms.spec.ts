import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { filesOf, forms, optional, optionalFiles, placeFiles, places } from "../helpers/function-forms.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

async function drive(page: Page, name: string, files: Record<string, string>): Promise<void> {
  const site = `function-forms-${name}-${process.pid}`;
  const root = writeSite(site, { ...devFiles, ...files });
  try {
    expect((await build({ root })).diagnostics).toEqual([]);
    const server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
    try {
      const problems: string[] = [];
      page.on("pageerror", ({ message }) => problems.push(message));
      await page.goto(server.url);
      await expect(page.locator("[data-c]:not([data-enhanced])")).toHaveCount(0);
      const texts = page.locator(".direct, .told, .told-inside, .still, [role=option]");
      const go = page.locator(".go");
      const before = await texts.allTextContents();
      if ((await go.count()) > 0) await go.click();
      for (const told of await page.locator(".told, .told-inside").all()) await told.click();
      const after = await texts.allTextContents();
      expect(after.length).toBeGreaterThan(0);
      for (const text of after) expect(text).toMatch(/^(CANADA|UNITED STATES)$/);
      if ((await go.count()) > 0) expect(after).not.toEqual(before);
      expect(problems).toEqual([]);
    } finally {
      await server.close();
    }
  } finally {
    removeSite(site);
  }
}

for (const prop of ["textOf", "onText"] as const) {
  for (const [index, form] of forms.entries()) if (form.refused === undefined) test(`${form.name}, given as ${prop}, runs in the browser`, ({ page }) => drive(page, `${prop}-${index}`, filesOf(form, prop)));
}
for (const [index, { name, page: body, refused }] of optional.entries()) if (refused === undefined) test(`${name} runs in the browser`, ({ page }) => drive(page, `optional-${index}`, optionalFiles(body)));
for (const [index, { name, page: body, refused }] of places.entries()) if (refused === undefined) test(`${name} runs what it is given`, ({ page }) => drive(page, `place-${index}`, placeFiles(body)));
