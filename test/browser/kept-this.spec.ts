import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

const folder = join(import.meta.dirname, "..", "..", "fixtures", "kept-this");
const html = readFileSync(join(folder, "page.html"), "utf8");
const source = readFileSync(join(folder, "client.ts"), "utf8").replaceAll("export function", "function");

test("a handler that is a function gets its element as this: named, direct, delegated alone and in a group, when a child of its element is clicked", async ({ page }) => {
  await page.setContent(`<!doctype html><title>kept this</title><body>${html}</body>`);
  const { transform } = await import("esbuild");
  const { code: client } = await transform(source, { loader: "ts" });
  await page.evaluate((code) => {
    const attach = new Function(`${code}\nreturn { switch: $Switch, rows: $Rows, pair: $Pair, mark: $Mark };`)() as Record<string, (root: unknown) => void>;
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
  const plus = page.getByRole("button", { name: "Plus" });
  await plus.locator("b").click();
  await expect(plus).toHaveClass("on");
  await expect(plus.locator("b")).not.toHaveClass("on");
  await page.getByRole("button", { name: "Minus" }).click();
  await expect(page.locator(".pair output")).toHaveText("0");
  const mark = page.getByRole("button", { name: "Mark" });
  await mark.click();
  await expect(mark).toHaveClass("on");
  await expect(page.locator(".mark output")).toHaveText("1");
});
