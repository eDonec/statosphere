import { expect, type Page, type Route, test } from "@playwright/test";
import { hostUrl, missingMessage, previewHost, referenceHosts } from "./hosts.ts";

const api = "**/api/products.json";
const built = ["Stoneware mug", "Wall clock", "Steel kettle", "Wall shelf", "Desk lamp", "Oak stool"];
const fresh = ["Stoneware mug", "Willow basket", "Steel kettle", "Wall shelf", "Brass desk lamp", "Oak stool"];

const names = (page: Page): Promise<string[]> => page.locator(".products li a").allTextContents();
const button = (page: Page, name: string) => page.getByRole("button", { name });
const pin = (page: Page, id: string) => page.locator(`#${id} button`);

const markup = `<img src=x onerror="globalThis.ran = 1"><script>globalThis.ran = 1</script>`;
const hostile = [
  { id: "bad", name: markup, price: 1, image: "javascript:globalThis.ran=1", url: " java\nscript:globalThis.ran=1", stock: 1 },
  { id: "plain", name: 42, price: "2", url: "/shop/", stock: "none" },
  { name: "No id", price: 3, image: "/products/fresh.png", url: "/shop/", stock: 0 },
  { id: "twin", name: "Twin one", price: 4, image: "/products/fresh.png", url: "/shop/", stock: 1 },
  { id: "twin", name: "Twin two", price: 5, image: "/products/fresh.png", url: "/shop/", stock: 1 },
  { id: 'q"]', name: "Quote", image: null, url: null },
];

for (const host of [...referenceHosts, previewHost]) {
  test.describe(`the product list on ${host.name}`, () => {
    test.skip(() => hostUrl(host) === undefined, missingMessage(host));
    let problems: string[] = [];

    const open = async (page: Page): Promise<void> => {
      problems = [];
      page.on("pageerror", (error) => problems.push(error.message));
      page.on("dialog", (dialog) => {
        problems.push(dialog.message());
        void dialog.dismiss();
      });
      page.on("console", (message) => {
        if (message.type() === "error") problems.push(message.text());
      });
      await page.goto(new URL("/shop/", hostUrl(host)).href);
      await expect(page.locator(".products")).toHaveAttribute("data-enhanced", "");
    };

    test("refetches: the rows show the response, and the list is busy while it waits", async ({ page }) => {
      const held: Route[] = [];
      await page.route(api, (route) => {
        held.push(route);
      });
      await open(page);
      expect(await names(page)).toEqual(built);
      expect(held).toHaveLength(0);
      const list = page.locator(".products");
      await expect(list).toHaveAttribute("aria-busy", "false");
      const mug = await page.locator("#mug").elementHandle();
      await button(page, "Refresh").click();
      await expect(list).toHaveAttribute("aria-busy", "true");
      await expect.poll(() => held.length).toBe(1);
      expect(await names(page)).toEqual(built);
      await held[0]?.continue();
      await expect(page.locator("#basket")).toHaveCount(1);
      await expect(list).toHaveAttribute("aria-busy", "false");
      expect(await names(page)).toEqual(fresh);
      await expect(page.locator("#clock")).toHaveCount(0);
      await expect(page.locator("#lamp span")).toHaveText("€62.00");
      await expect(page.locator("#mug em")).toHaveText("Out of stock");
      await expect(page.locator("#basket img")).toHaveAttribute("src", "/products/fresh.png");
      await expect(page.locator("#basket a")).toHaveAttribute("href", "/shop/#basket");
      expect(await mug?.evaluate((row) => row.isConnected)).toBe(true);
      expect(problems).toEqual([]);
    });

    test("reorders: rows move, are not made again, and the button of a moved row keeps the focus", async ({ page }) => {
      await open(page);
      await page.evaluate(`globalThis.rows = [...document.querySelectorAll(".products li")]`);
      const kept = (): Promise<boolean> => page.evaluate(`[...document.querySelectorAll(".products li")].every((row) => rows.includes(row)) && rows.every((row) => row.isConnected)`);
      await button(page, "Highest price first").click();
      expect(await names(page)).toEqual(built.toReversed());
      await expect(button(page, "Lowest price first")).toHaveCount(1);
      for (const [id, first] of [["mug", "Stoneware mug"], ["kettle", "Steel kettle"]] as const) {
        await pin(page, id).focus();
        await page.keyboard.press("Enter");
        await expect(page.locator(".products li a").first()).toHaveText(first);
        await expect(pin(page, id)).toBeFocused();
        await expect(pin(page, id)).toHaveAttribute("aria-pressed", "true");
      }
      expect(await names(page)).toEqual(["Steel kettle", "Stoneware mug", "Oak stool", "Desk lamp", "Wall shelf", "Wall clock"]);
      await page.keyboard.press("Enter");
      await expect(page.locator(".products li a").first()).toHaveText("Stoneware mug");
      await expect(pin(page, "kettle")).toBeFocused();
      expect(await kept()).toBe(true);

      await pin(page, "kettle").press("Enter");
      await page.evaluate(`document.querySelector(".products-actions button").click()`);
      await expect(page.locator("#basket")).toHaveCount(1);
      expect((await names(page)).slice(0, 2)).toEqual(["Steel kettle", "Stoneware mug"]);
      await expect(pin(page, "kettle")).toBeFocused();
      expect(problems).toEqual([]);
    });

    test("keeps its rows when a response fails, and a later success clears the message", async ({ page }) => {
      await open(page);
      await page.route(api, (route) => route.fulfill({ status: 500, body: "" }));
      await button(page, "Refresh").click();
      await expect(page.getByRole("alert")).toHaveCount(1);
      await expect(page.locator(".products")).toHaveAttribute("aria-busy", "false");
      expect(await names(page)).toEqual(built);
      await page.unroute(api);
      await button(page, "Refresh").click();
      await expect(page.locator("#basket")).toHaveCount(1);
      await expect(page.getByRole("alert")).toHaveCount(0);
      expect(await names(page)).toEqual(fresh);
    });

    test("survives hostile data: every item is a row, nothing in it runs, and the page goes on working", async ({ page }) => {
      await open(page);
      await page.route(api, (route) => route.fulfill({ json: hostile }));
      await button(page, "Refresh").click();
      await expect(page.locator("#bad")).toHaveCount(1);
      await expect(page.locator(".products li")).toHaveCount(hostile.length);
      expect((await names(page)).toSorted()).toEqual([markup, "42", "No id", "Twin one", "Twin two", "Quote"].toSorted());
      const bad = page.locator("#bad");
      await expect(bad.locator("a")).toHaveAttribute("href", "#");
      await expect(bad.locator("img")).toHaveAttribute("src", "#");
      await expect(bad.locator("a > *, script")).toHaveCount(0);
      expect(await page.locator("#plain img").getAttribute("src")).toBeNull();
      await bad.locator("a").click();
      await pin(page, "bad").click();
      await page.locator("li", { hasText: "Twin two" }).getByRole("button").click();
      await page.locator("li", { hasText: "No id" }).getByRole("button").click();
      await page.locator("li", { hasText: "Quote" }).getByRole("button").click();
      await button(page, "Highest price first").click();
      await expect(page.locator(".products li")).toHaveCount(hostile.length);
      await page.unroute(api);
      await button(page, "Refresh").click();
      await expect(page.locator("#basket")).toHaveCount(1);
      expect(await names(page)).toEqual(fresh.toReversed());
      expect(await page.evaluate("globalThis.ran")).toBeUndefined();
      expect(problems).toEqual([]);
    });

    test.describe("without script", () => {
      test.use({ javaScriptEnabled: false });
      test("shows the products the build knew", async ({ page }) => {
        await page.goto(new URL("/shop/", hostUrl(host)).href);
        expect(await names(page)).toEqual(built);
        await expect(page.locator("#clock em")).toHaveText("Out of stock");
        await expect(page.locator("#mug em")).toHaveCount(0);
        await expect(button(page, "Refresh")).toBeHidden();
      });
    });
  });
}
