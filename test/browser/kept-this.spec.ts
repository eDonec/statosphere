import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

const folder = join(import.meta.dirname, "..", "..", "fixtures", "kept-this");
const html = readFileSync(join(folder, "page.html"), "utf8");
const client = readFileSync(join(folder, "client.ts"), "utf8").replaceAll("export function", "function");

test("a kept function expression handler gets its element as this, direct and delegated", async ({ page }) => {
  await page.setContent(`<!doctype html><title>kept this</title><body>${html}</body>`);
  await page.evaluate((code) => {
    const attach = new Function(`${code}\nreturn { switch: $Switch, rows: $Rows };`)() as Record<string, (root: unknown) => void>;
    const document = (globalThis as unknown as { document: { querySelectorAll(s: string): Iterable<{ className: string }> } }).document;
    for (const root of document.querySelectorAll("[data-c]")) attach[root.className]?.(root);
  }, client);
  const flip = page.getByRole("button", { name: "Flip" });
  await flip.click();
  await expect(flip).toHaveClass("on");
  await expect(page.locator(".switch output")).toHaveText("1");
  const second = page.locator(".rows li").nth(1);
  await second.click();
  await expect(second).toHaveClass("on");
  await expect(page.locator(".rows li").first()).not.toHaveClass("on");
  await expect(page.locator(".rows output")).toHaveText("1");
});
