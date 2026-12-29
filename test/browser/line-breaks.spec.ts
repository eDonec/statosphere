import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

const folder = join(import.meta.dirname, "..", "..", "fixtures", "line-breaks");
const html = readFileSync(join(folder, "page.html"), "utf8");
const source = readFileSync(join(folder, "client.ts"), "utf8").replaceAll("export function", "function");

test("writes of state after each other, in source without semicolons, all happen", async ({ page }) => {
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));
  await page.setContent(`<!doctype html><title>line breaks</title><body>${html}</body>`);
  await page.evaluate((code) => {
    const attach = new Function(`${code}\nreturn { pair: $Pair, steps: $Steps };`)() as Record<string, (root: unknown) => void>;
    const document = (globalThis as unknown as { document: { querySelectorAll(s: string): Iterable<{ className: string }> } }).document;
    for (const root of document.querySelectorAll("[data-c]")) attach[root.className]?.(root);
  }, source);
  await page.getByRole("button", { name: "Go" }).click();
  await expect(page.locator(".pair output")).toHaveText("2 2");
  await page.getByRole("button", { name: "Step" }).click();
  await expect(page.locator(".steps output")).toHaveText("12 0 24 24");
  expect(errors).toEqual([]);
});
