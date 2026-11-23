import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

const folder = join(import.meta.dirname, "..", "..", "fixtures", "ownership");
const html = readFileSync(join(folder, "page.html"), "utf8");
const client = readFileSync(join(folder, "client.ts"), "utf8").replaceAll("export function", "function");

test("elements passed as children into another live component belong to the instance that rendered them", async ({ page }) => {
  await page.setContent(`<!doctype html><title>ownership</title><body>${html}</body>`);
  await page.evaluate((code) => {
    const attach = new Function(`${code}\nreturn { panel: $Panel, badge: $Badge, tally: $Tally, menu: $Menu, tree: $Tree };`)() as Record<string, (root: unknown) => void>;
    const document = (globalThis as unknown as { document: { querySelectorAll(s: string): Iterable<{ className: string }> } }).document;
    for (const root of document.querySelectorAll("[data-c]")) attach[root.className]?.(root);
  }, client);
  const tally = page.locator(".tally");
  await tally.getByRole("button", { name: "Add" }).click();
  await tally.getByRole("button", { name: "Add" }).click();
  await expect(tally.locator("output")).toHaveText("2");
  await tally.getByRole("button", { name: "Reset" }).click();
  await expect(tally.locator("output")).toHaveText("0");
  await tally.getByRole("button", { name: "Tally" }).click();
  await expect(tally.getByRole("button", { name: "Tally" })).toHaveAttribute("aria-expanded", "false");
  await page.getByRole("button", { name: "Outer" }).click();
  await expect(page.getByRole("button", { name: "Outer" })).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByRole("button", { name: "Inner", includeHidden: true })).toHaveAttribute("aria-expanded", "true");
});

test("a click that bubbles out of a nested instance reaches the outer instance's own delegated element, as a direct listener would", async ({ page }) => {
  await page.setContent(`<!doctype html><title>ownership</title><body>${html}</body>`);
  await page.evaluate((code) => {
    const attach = new Function(`${code}\nreturn { menu: $Menu, tree: $Tree };`)() as Record<string, (root: unknown) => void>;
    const document = (globalThis as unknown as { document: { querySelectorAll(s: string): Iterable<{ className: string }> } }).document;
    for (const root of document.querySelectorAll("[data-c]")) attach[root.className]?.(root);
  }, client);
  const outerMenu = page.locator(".menu").first();
  const innerMenu = outerMenu.locator(".menu");
  await innerMenu.getByText("c", { exact: true }).click();
  await expect(innerMenu.locator("output")).toHaveText("c");
  await expect(outerMenu.locator("> output")).toHaveText("a");
  const outerTree = page.locator(".tree").first();
  const innerTree = outerTree.locator(".tree");
  await innerTree.locator("section").click();
  await expect(innerTree.locator("output")).toHaveText("1");
  await expect(outerTree.locator("> output")).toHaveText("1");
  await innerTree.getByRole("button", { name: "Clear" }).click();
  await expect(innerTree.locator("output")).toHaveText("0");
  await expect(outerTree.locator("> output")).toHaveText("2");
});
