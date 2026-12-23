import { expect, type Page, test } from "@playwright/test";
import { hostUrl, missingMessage, previewHost, referenceHosts } from "./hosts.ts";

for (const host of [...referenceHosts, previewHost]) {
  test.describe(`the configurator on ${host.name}`, () => {
    test.skip(() => hostUrl(host) === undefined, missingMessage(host));
    let problems: string[] = [];

    const open = async (page: Page): Promise<void> => {
      problems = [];
      page.on("pageerror", (error) => problems.push(error.message));
      await page.goto(new URL("/configure/", hostUrl(host)).href);
      await expect(page.locator("[data-c]:not([data-enhanced])")).toHaveCount(0);
    };
    const size = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

    test("a choice in one component shows in every other one", async ({ page }) => {
      await open(page);
      await expect(page.locator(".price")).toHaveText("EUR 25.00");
      await size(page, "l").click();
      await expect(size(page, "l")).toHaveAttribute("aria-pressed", "true");
      await expect(size(page, "m")).toHaveAttribute("aria-pressed", "false");
      await expect(page.locator(".price")).toHaveText("EUR 28.00");
      await expect(page.locator(".configurator output")).toHaveText("l, black");
      await page.getByRole("combobox").selectOption("red");
      await expect(page.locator(".configurator output")).toHaveText("l, red");
      await page.getByRole("button", { name: "Reset" }).click();
      await expect(page.locator(".configurator output")).toHaveText("m, black");
      await expect(page.getByRole("combobox")).toHaveValue("black");
      await expect(size(page, "m")).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator(".price")).toHaveText("EUR 25.00");
      expect(problems).toEqual([]);
    });

    test("the stepper's count reaches its badge, which hides at zero", async ({ page }) => {
      await open(page);
      const badge = page.locator(".stepper .badge");
      await expect(badge).toBeHidden();
      const add = page.locator(".stepper button");
      await add.click();
      await expect(badge).toHaveText("1");
      await expect(badge).toBeVisible();
      for (let click = 0; click < 4; click += 1) await add.click();
      await expect(badge).toHaveText("3");
      await expect(page.locator('.badge[aria-label="Colours"]')).toHaveText("3");
      expect(problems).toEqual([]);
    });

    test.describe("without script", () => {
      test.use({ javaScriptEnabled: false });

      test("the page shows the first choice and its price", async ({ page }) => {
        await page.goto(new URL("/configure/", hostUrl(host)).href);
        await expect(page.locator(".price")).toHaveText("EUR 25.00");
        await expect(page.locator(".configurator output")).toHaveText("m, black");
        await expect(page.locator("html")).not.toHaveAttribute("data-theme");
      });
    });
  });
}
