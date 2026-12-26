import { expect, type Page, test } from "@playwright/test";
import { type Host, hostUrl, kitHosts, missingMessage } from "./hosts.ts";

const problems: string[] = [];

async function open(page: Page, host: Host, path: string): Promise<void> {
  problems.length = 0;
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(message.text());
  });
  page.on("response", (response) => {
    if (response.status() >= 400 && !response.url().endsWith("/favicon.ico")) problems.push(`${response.status()} ${response.url()}`);
  });
  const response = await page.goto(new URL(path, hostUrl(host)).href);
  expect(response?.status()).toBe(200);
}

const found = (): string[] => problems.filter((problem) => !/favicon|Failed to load resource/.test(problem));

for (const host of kitHosts) {
  for (const script of [true, false]) {
    test.describe(`the published pages of block-kit on ${host.name}, ${script ? "with" : "without"} script`, () => {
      test.use({ javaScriptEnabled: script });
      test.skip(() => hostUrl(host) === undefined, missingMessage(host));

      test("hold their blocks, styles and images", async ({ page }) => {
        await open(page, host, "/");
        await expect(page).toHaveTitle("Bread & more");
        await expect(page.locator("h1")).toHaveText("Bread & more");
        await expect(page.getByRole("article", { name: "Rye bread" })).toContainText("Baked at <five> in the morning");
        await expect(page.locator(".split")).toHaveCSS("display", "grid");
        await expect(page.locator("#rye")).toHaveCSS("background-image", /\/_blocks\/corner-[A-Z0-9]{8}\.svg/);
        expect(await page.locator("header img").evaluate((image) => (image as unknown as { naturalWidth: number }).naturalWidth)).toBe(48);
        await expect(page.getByRole("group", { name: "Loaves of rye" }).locator("output")).toHaveText("1");
        expect(found()).toEqual([]);
      });

      test("link to each other", async ({ page }) => {
        await open(page, host, "/");
        await page.getByRole("link", { name: "About" }).click();
        await expect(page.locator("h1")).toHaveText("À propos");
        await expect(page.locator("html")).toHaveAttribute("lang", "fr");
        await expect(page.locator(".card-dark")).toHaveCSS("border-top-style", "dashed");
        await page.getByRole("link", { name: "Accueil" }).click();
        await expect(page.locator("h1")).toHaveText("Bread & more");
        expect(found()).toEqual([]);
      });

      test("have no script where no block needs one", async ({ page }) => {
        await open(page, host, "/about/");
        await expect(page.locator("script")).toHaveCount(0);
      });
    });
  }

  test.describe(`the live blocks of block-kit on ${host.name}`, () => {
    test.skip(() => hostUrl(host) === undefined, missingMessage(host));

    test("each instance of a component has its own state and the props of its block", async ({ page }) => {
      await open(page, host, "/");
      await expect(page.locator("[data-c]:not([data-enhanced])")).toHaveCount(0);
      const rye = page.getByRole("group", { name: "Loaves of rye" });
      const buns = page.getByRole("group", { name: "Buns" });
      await rye.getByRole("button", { name: "More" }).click();
      await rye.getByRole("button", { name: "More" }).click();
      await expect(rye.locator("output")).toHaveText("3");
      await expect(rye.getByRole("button", { name: "More" })).toBeDisabled();
      await expect(buns.locator("output")).toHaveText("0");
      await expect(buns.getByRole("button", { name: "Less" })).toBeDisabled();
      expect(found()).toEqual([]);
    });

    test("a script gives an imported picture the address the markup gives it", async ({ page }) => {
      await open(page, host, "/");
      const lamp = page.getByRole("button", { name: "Oven light" });
      const picture = lamp.locator("img");
      const off = await picture.getAttribute("src");
      expect(off).toMatch(/^\/_blocks\/corner-[A-Z0-9]{8}\.svg$/);
      await lamp.click();
      await expect(lamp).toHaveAttribute("aria-pressed", "true");
      await expect(picture).toHaveAttribute("src", (await page.locator("header img").getAttribute("src")) ?? "");
      await lamp.click();
      await expect(picture).toHaveAttribute("src", off ?? "");
      expect(found()).toEqual([]);
    });

    test("the behaviour gets what its block was given", async ({ page }) => {
      await open(page, host, "/");
      await page.getByRole("link", { name: "Link to this page" }).click();
      await expect(page.locator("#top a")).toHaveText("Copied");
      expect(found()).toEqual([]);
    });
  });
}
