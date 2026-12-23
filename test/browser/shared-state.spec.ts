import { expect, type Page, test } from "@playwright/test";
import { hostUrl, missingMessage, previewHost, referenceHosts } from "./hosts.ts";

for (const host of [...referenceHosts, previewHost]) {
  test.describe(`the cart and the theme on ${host.name}`, () => {
    test.skip(() => hostUrl(host) === undefined, missingMessage(host));
    let problems: string[] = [];

    const open = async (page: Page, path: string): Promise<void> => {
      await page.goto(new URL(path, hostUrl(host)).href);
      await attached(page);
    };
    const attached = (page: Page): Promise<void> => expect(page.locator("[data-c]:not([data-enhanced])")).toHaveCount(0);
    const badge = (page: Page) => page.locator(".cart-badge span");
    const add = (page: Page) => page.getByRole("button", { name: "Add to cart" });
    const store = (page: Page, key: string, text: string): Promise<void> =>
      page.evaluate(`localStorage.setItem(${JSON.stringify(key)}, ${JSON.stringify(text)})`);
    const stored = (page: Page, key: string): Promise<unknown> => page.evaluate(`JSON.parse(localStorage.getItem(${JSON.stringify(key)}))`);

    test.beforeEach(({ page }) => {
      problems = [];
      page.on("pageerror", (error) => problems.push(error.message));
    });

    test("what one page adds the next one shows, and what it removes is gone after Back", async ({ page }) => {
      await open(page, "/configure/");
      await expect(badge(page)).toBeHidden();
      await add(page).click();
      await add(page).click();
      await page.getByRole("button", { name: "l", exact: true }).click();
      await add(page).click();
      await expect(badge(page)).toHaveText("3");
      await page.locator(".cart-badge").click();
      await attached(page);
      const rows = page.locator(".cart li");
      await expect(rows).toHaveCount(2);
      await expect(page.getByText("The cart is empty.")).toBeHidden();
      await expect(rows.first().locator("b")).toHaveText("Shirt, m, black");
      await expect(rows.first().locator(".money")).toHaveText("EUR 50.00");
      await expect(rows.first().locator(".money")).toHaveAttribute("title", "2 at 2500");
      await expect(rows.first().locator("data")).toHaveAttribute("value", "5000");
      await expect(page.locator(".cart output")).toHaveText("7800");
      await rows.first().getByRole("button", { name: "Remove" }).click();
      await expect(rows).toHaveCount(1);
      await expect(badge(page)).toHaveText("1");
      await page.goBack();
      await expect(badge(page)).toHaveText("1");
      expect(problems).toEqual([]);
    });

    test("another tab follows", async ({ page, context }) => {
      await open(page, "/configure/");
      const other = await context.newPage();
      await open(other, "/cart/");
      await add(page).click();
      await expect(badge(other)).toHaveText("1");
      await expect(other.locator(".cart li")).toHaveCount(1);
      await other.getByRole("button", { name: "Remove" }).click();
      await expect(badge(page)).toBeHidden();
      await expect(other.getByText("The cart is empty.")).toBeVisible();
      expect(problems).toEqual([]);
    });

    test("a cart that version 1 stored is migrated once and written back", async ({ page }) => {
      await open(page, "/about/");
      const mug = { id: "mug", name: "Mug", price: 1250 };
      await store(page, "example-cart", JSON.stringify([1, { items: [mug, { id: "lamp", name: "Lamp", price: 5800 }, mug] }]));
      await open(page, "/cart/");
      await expect(page.locator(".cart li b")).toHaveText(["Mug", "Lamp"]);
      await expect(page.locator(".cart .quantity")).toHaveText(["2", "1"]);
      await expect(badge(page)).toHaveText("3");
      expect(await stored(page, "example-cart")).toEqual([2, { lines: [{ ...mug, quantity: 2 }, { id: "lamp", name: "Lamp", price: 5800, quantity: 1 }] }]);
      expect(problems).toEqual([]);
    });

    test("storage that holds something else gives an empty cart, and is left alone until the next change", async ({ page }) => {
      for (const text of ["{", "null", "[3,{}]", '[1,{"items":4}]', '"x"']) {
        await open(page, "/about/");
        await store(page, "example-cart", text);
        await open(page, "/configure/");
        await expect(badge(page)).toBeHidden();
        expect(await page.evaluate("localStorage.getItem('example-cart')")).toBe(text);
      }
      await add(page).click();
      await expect(badge(page)).toHaveText("1");
      expect(await stored(page, "example-cart")).toMatchObject([2, { lines: [{ quantity: 1 }] }]);
      expect(problems).toEqual([]);
    });

    test("markup in a stored name is shown as text", async ({ page }) => {
      await open(page, "/about/");
      const name = "<img src=x onerror=globalThis.ran=1>";
      await store(page, "example-cart", JSON.stringify([2, { lines: [{ id: "x", name, price: 1, quantity: 1 }] }]));
      await open(page, "/cart/");
      await expect(page.locator(".cart li b")).toHaveText(name);
      expect(await page.evaluate("globalThis.ran")).toBeUndefined();
    });

    test("the stored theme is on <html> before the body exists, and needs no module script", async ({ page }) => {
      await open(page, "/configure/");
      await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
      await page.getByRole("button", { name: "Dark theme" }).click();
      await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
      await page.addInitScript(`new MutationObserver((_, observer) => {
        if (!document.body) return;
        globalThis.atBody = document.documentElement.dataset.theme;
        observer.disconnect();
      }).observe(document, { childList: true, subtree: true });`);
      await open(page, "/cart/");
      expect(await page.evaluate("globalThis.atBody")).toBe("dark");
      await expect(page.getByRole("button", { name: "Dark theme" })).toHaveAttribute("aria-pressed", "true");
      await page.route("**/_stato/*.js", (route) => route.abort());
      await page.goto(new URL("/configure/", hostUrl(host)).href);
      await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
      await expect(page.locator("body")).toHaveCSS("background-color", "rgb(20, 24, 28)");
    });

    test("only the pages with a component that names the theme carry its script", async ({ page }) => {
      for (const [path, count] of [["/cart/", 1], ["/configure/", 1], ["/about/", 0], ["/", 0]] as const) {
        const html = await (await page.request.get(new URL(path, hostUrl(host)).href)).text();
        expect(html.split("example-theme").length - 1, path).toBe(count);
      }
    });
  });
}
