import { expect, type Page, test } from "@playwright/test";
import { hostUrl, missingMessage, previewHost, referenceHosts } from "./hosts.ts";

const names = (page: Page): Promise<string[]> => page.locator("tbody tr").locator("visible=true").locator("th").allTextContents();

for (const host of [...referenceHosts, previewHost]) {
  test.describe(`the people table on ${host.name}`, () => {
    test.skip(() => hostUrl(host) === undefined, missingMessage(host));
    const open = async (page: Page): Promise<void> => {
      await page.goto(new URL("/people/", hostUrl(host)).href);
    };

    test("filters, sorts and paginates", async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await open(page);
      await expect(page.locator(".people[data-enhanced]")).toHaveCount(1);
      const [previous, next] = [page.getByRole("button", { name: "Previous" }), page.getByRole("button", { name: "Next" })];
      expect(await names(page)).toEqual(["Ada Lovelace", "Alan Turing", "Annie Easley", "Barbara Liskov", "Donald Knuth"]);
      await expect(previous).toBeDisabled();
      await next.click();
      await next.click();
      expect(await names(page)).toEqual(["Margaret Hamilton", "Tony Hoare"]);
      await expect(next).toBeDisabled();
      await previous.click();
      expect(await names(page)).toEqual(["Edsger Dijkstra", "Frances Allen", "Grace Hopper", "John Backus", "Katherine Johnson"]);

      await page.getByRole("searchbox").fill("AN");
      await expect(page.locator("output")).toHaveText("3 of 12 people");
      expect(await names(page)).toEqual(["Alan Turing", "Annie Easley", "Frances Allen"]);
      await page.getByRole("button", { name: "joined" }).click();
      const joined = await names(page);
      await expect(page.getByRole("columnheader", { name: "joined" })).toHaveAttribute("aria-sort", "ascending");
      await page.getByRole("button", { name: "joined" }).click();
      await expect(page.getByRole("columnheader", { name: "joined" })).toHaveAttribute("aria-sort", "descending");
      expect(await names(page)).toEqual(joined.toReversed());
      expect(errors).toEqual([]);
    });

    test("applies a search the browser restored", async ({ page }) => {
      await open(page);
      await page.getByRole("searchbox").fill("hopper");
      await expect(page.locator("output")).toHaveText("1 of 12 people");
      await page.goto(new URL("/about/", hostUrl(host)).href);
      await page.goBack();
      const query = await page.getByRole("searchbox").inputValue();
      await expect(page.locator("output")).toHaveText(query === "" ? "12 of 12 people" : "1 of 12 people");
    });

    test.describe("without script", () => {
      test.use({ javaScriptEnabled: false });
      test("shows every row", async ({ page }) => {
        await open(page);
        expect((await names(page)).slice(0, 5)).toEqual(["Ada Lovelace", "Alan Turing", "Annie Easley", "Barbara Liskov", "Donald Knuth"]);
        expect(await names(page)).toHaveLength(12);
        await expect(page.getByRole("searchbox")).toBeHidden();
      });
    });
  });
}
