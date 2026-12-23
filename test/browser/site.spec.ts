import { expect, type Page, test } from "@playwright/test";
import { type Host, hostUrl, missingMessage, previewHost, referenceHosts } from "./hosts.ts";

const pages: readonly { path: string; heading: string }[] = [
  { path: "/", heading: "StatoSphere example site" },
  { path: "/about/", heading: "About this site" },
  { path: "/media/", heading: "Load strategies" },
  { path: "/people/", heading: "People" },
  { path: "/shop/", heading: "Shop" },
  { path: "/configure/", heading: "Configure a shirt" },
  { path: "/cart/", heading: "Cart" },
  { path: "/blog/first-post/", heading: "The first post" },
  { path: "/blog/second-post/", heading: "The second post" },
  { path: "/blog/third-post/", heading: "The third post" },
];

const notFound = { path: "/404.html", heading: "Page not found" };

function baseUrl(host: Host): string {
  const url = hostUrl(host);
  if (url === undefined) throw new Error(`${host.name} has no URL.`);
  return url;
}

function skipWhenMissing(host: Host): void {
  test.skip(() => hostUrl(host) === undefined, missingMessage(host));
}

async function internalLinks(page: Page): Promise<string[]> {
  const hrefs: string[] = [];
  for (const anchor of await page.locator("a[href^='/']").all()) {
    const href = await anchor.getAttribute("href");
    if (href !== null) hrefs.push(href);
  }
  return hrefs;
}

for (const host of referenceHosts) {
  for (const script of [true, false]) {
    test.describe(`${host.name}, ${script ? "with" : "without"} script`, () => {
      test.use({ javaScriptEnabled: script });
      skipWhenMissing(host);

      test("every page returns 200 and shows its heading", async ({ page }) => {
        const base = baseUrl(host);
        for (const { path, heading } of [...pages, notFound]) {
          const response = await page.goto(new URL(path, base).href);
          expect(response?.status(), path).toBe(200);
          await expect(page.locator("h1"), path).toHaveText(heading);
        }
      });

      test("every internal link reaches a page", async ({ page }) => {
        const base = baseUrl(host);
        const links = new Set<string>();
        for (const { path } of [...pages, notFound]) {
          await page.goto(new URL(path, base).href);
          for (const href of await internalLinks(page)) links.add(href);
        }
        expect(links.size).toBeGreaterThan(0);
        for (const href of [...links].sort()) {
          const response = await page.request.get(new URL(href, base).href);
          expect(response.status(), href).toBe(200);
          if (href.endsWith("/")) expect(response.headers()["content-type"], href).toContain("text/html");
        }
      });

      test("the stylesheet is applied", async ({ page }) => {
        const base = baseUrl(host);
        for (const { path } of [...pages, notFound]) {
          await page.goto(new URL(path, base).href);
          await expect(page.locator("h1"), path).toHaveCSS("color", "rgb(26, 54, 93)");
          await expect(page.locator(".site-nav ul"), path).toHaveCSS("display", "flex");
        }
      });

      if (script) {
        test("the counter attaches: clicking + shows 6 and the root has data-enhanced", async ({ page }) => {
          await page.goto(new URL("/", baseUrl(host)).href);
          const counter = page.locator(".counter");
          await expect(counter).toHaveAttribute("data-enhanced", "");
          await expect(counter.locator("output")).toHaveText("5");
          await counter.getByRole("button", { name: "Increase" }).click();
          await expect(counter.locator("output")).toHaveText("6");
          await counter.getByRole("button", { name: "Decrease" }).click();
          await counter.getByRole("button", { name: "Decrease" }).click();
          await expect(counter.locator("output")).toHaveText("4");
        });

        test("the tabs attach: clicking the second tab selects it and shows its panel only", async ({ page }) => {
          await page.goto(new URL("/", baseUrl(host)).href);
          const tabs = page.locator(".tabs");
          await expect(tabs).toHaveAttribute("data-enhanced", "");
          await tabs.getByRole("tab", { name: "Ship" }).click();
          const buttons = tabs.getByRole("tab");
          await expect(buttons).toHaveCount(3);
          for (const [index, selected] of [false, true, false].entries()) {
            await expect(buttons.nth(index)).toHaveAttribute("aria-selected", String(selected));
            await expect(buttons.nth(index)).toHaveAttribute("tabindex", selected ? "0" : "-1");
          }
          const panels = tabs.locator("[role=tabpanel]");
          await expect(panels.nth(0)).toBeHidden();
          await expect(panels.nth(1)).toBeVisible();
          await expect(panels.nth(1)).toHaveText("Each interactive component ships one small script.");
          await expect(panels.nth(2)).toBeHidden();
          await expect(panels.nth(1)).not.toHaveAttribute("hidden");
          await expect(panels.nth(0)).toHaveAttribute("hidden", "");
        });
      } else {
        test("the counter shows its initial state and nothing is enhanced", async ({ page }) => {
          await page.goto(new URL("/", baseUrl(host)).href);
          await expect(page.locator(".counter output")).toHaveText("5");
          await expect(page.locator(".counter button")).toHaveCount(2);
          await expect(page.locator(".counter button").first()).toBeHidden();
          await expect(page.locator("[data-enhanced]")).toHaveCount(0);
        });

        test("the tabs show the first panel and hide the tab list", async ({ page }) => {
          await page.goto(new URL("/", baseUrl(host)).href);
          const panels = page.locator(".tabs [role=tabpanel]");
          await expect(panels).toHaveCount(3);
          await expect(panels.nth(0)).toBeVisible();
          await expect(panels.nth(1)).toBeHidden();
          await expect(panels.nth(2)).toBeHidden();
          await expect(page.locator(".tabs [role=tablist]")).toBeHidden();
          await expect(page.locator(".tabs")).not.toHaveAttribute("data-enhanced");
        });
      }

      test("/sitemap.xml lists every page", async ({ page }) => {
        const base = baseUrl(host);
        const response = await page.request.get(new URL("/sitemap.xml", base).href);
        expect(response.status()).toBe(200);
        const body = await response.text();
        const listed = [...body.matchAll(/<loc>([^<]*)<\/loc>/g)].map((match) => new URL(match[1] ?? "").pathname);
        expect(listed.sort()).toEqual(pages.map((entry) => entry.path).sort());
        for (const loc of body.matchAll(/<loc>([^<]*)<\/loc>/g)) expect(loc[1]).toMatch(/^https:\/\/example\.com\//);
      });
    });
  }
}

test.describe(previewHost.name, () => {
  skipWhenMissing(previewHost);

  test("an unknown path shows the 404 page", async ({ page }) => {
    const base = baseUrl(previewHost);
    const response = await page.goto(new URL("/no-such-page/", base).href);
    expect(response?.status()).toBe(404);
    await expect(page.locator("h1")).toHaveText("Page not found");
    await expect(page.locator("h1")).toHaveCSS("color", "rgb(26, 54, 93)");
  });
});
