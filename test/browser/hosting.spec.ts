import { writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { copySite, removeSite, repoRoot } from "../helpers/site.ts";
import { fileHost, type Host, hostUrl, missingMessage, previewHost, referenceHosts } from "./hosts.ts";

const paths = ["/", "/about/", "/media/", "/people/", "/shop/", "/configure/", "/cart/", "/blog/first-post/", "/404.html"];
const fileOf = (path: string): string => (path === "/" ? "/index.html" : path.replace(/\/$/, ".html"));

const at = (host: Host, path: string): string => new URL(path, hostUrl(host)).href;

async function watchPolicy(page: Page): Promise<() => Promise<string[]>> {
  await page.addInitScript('window.blocked = []; document.addEventListener("securitypolicyviolation", (event) => blocked.push(event.violatedDirective + " " + event.blockedURI));');
  return () => page.evaluate<string[]>("blocked");
}

async function closesTheNotice(page: Page): Promise<void> {
  const notice = page.locator(".notice");
  await expect(notice).toHaveAttribute("data-enhanced", "");
  await expect(notice).toHaveCSS("display", "flex");
  await notice.getByRole("button", { name: "Close" }).click();
  await expect(notice).toHaveJSProperty("hidden", true);
}

async function counts(page: Page): Promise<void> {
  const counter = page.locator(".counter");
  await expect(counter).toHaveAttribute("data-enhanced", "");
  await counter.getByRole("button", { name: "Increase" }).click();
  await expect(counter.locator("output")).toHaveText("6");
}

for (const [host, level] of [[fileHost, 0], ...referenceHosts.map((reference) => [reference, 1] as const), [previewHost, 2]] as const) {
  const path = level === 0 ? fileOf : (given: string): string => given;
  const old = level === 0 ? "/about-us/index.html" : "/about-us/";

  test.describe(`level ${level}, ${host.name}`, () => {
    test.skip(() => hostUrl(host) === undefined, missingMessage(host));

    test("no page asks for what its policy blocks", async ({ page }) => {
      const blocked = await watchPolicy(page);
      for (const given of paths) {
        await page.goto(at(host, path(given)), { waitUntil: "domcontentloaded" });
        await expect(page.locator("h1"), given).toBeVisible();
        expect(await blocked(), given).toEqual([]);
      }
    });

    test("the components of the site and of its source package attach", async ({ page }) => {
      await page.goto(at(host, path("/")), { waitUntil: "domcontentloaded" });
      await counts(page);
      await page.goto(at(host, path("/shop/")), { waitUntil: "domcontentloaded" });
      await closesTheNotice(page);
    });

    test("an old path leads to the new page", async ({ page }) => {
      const answer = await page.request.get(at(host, old), { maxRedirects: 0 });
      expect(answer.status()).toBe(level === 2 ? 301 : 200);
      await page.goto(at(host, old), { waitUntil: "commit" });
      await page.waitForURL(at(host, path("/about/")));
      await expect(page.locator("h1")).toHaveText("About this site");
    });
  });
}

test.describe("level 0", () => {
  test("every link the build wrote names a file", async ({ page }) => {
    for (const given of paths) {
      await page.goto(at(fileHost, fileOf(given)), { waitUntil: "domcontentloaded" });
      const links = await page.locator("a[href^='/']:not([data-c] *)").evaluateAll((all) => all.map((link) => link.getAttribute("href") ?? ""));
      for (const href of new Set(links)) expect((await page.request.get(at(fileHost, href))).status(), href).toBe(200);
    }
  });
});

test.describe("level 2", () => {
  test("the page, the assets and the policy carry the headers of the manifest", async ({ page }) => {
    const answer = await page.request.get(at(previewHost, "/shop/"));
    expect(answer.headers()["cache-control"]).toBe("no-cache");
    expect(answer.headers()["content-security-policy"]).toContain("default-src 'self'");
    const chunk = /\/_stato\/notice-[A-Z0-9]{8}\.js/.exec(await answer.text())?.[0] ?? "";
    expect((await page.request.get(at(previewHost, chunk))).headers()["cache-control"]).toBe("public, max-age=31536000, immutable");
    expect((await page.request.get(at(previewHost, "/stato-manifest.json"))).status()).toBe(404);
    expect((await page.request.get(at(previewHost, "/shop?x=1"), { maxRedirects: 0 })).headers().location).toBe("/shop/?x=1");
  });
});

test.describe('scripts: "inline"', () => {
  let root = "";

  test.beforeAll(async ({ browserName }) => {
    root = copySite(`inline-${browserName}-${process.pid}`, join(repoRoot, "examples", "site"), ["node_modules", "dist", "dist-file", "package-lock.json"]);
    writeFileSync(join(root, "stato.config.ts"), `export default ${JSON.stringify({ site: "https://example.com", scripts: "inline" })};\n`);
    const result = await build({ root, workers: 1 });
    expect(result.diagnostics).toEqual([]);
  });

  test.afterAll(() => {
    removeSite(basename(root));
  });

  test("a page opened from disk is styled and works", async ({ page }) => {
    const blocked = await watchPolicy(page);
    await page.goto(pathToFileURL(join(root, "dist", "index.html")).href, { waitUntil: "domcontentloaded" });
    await expect(page.locator("h1")).toHaveCSS("color", "rgb(26, 54, 93)");
    await counts(page);
    expect((await blocked()).filter((entry) => entry.startsWith("script-src"))).toEqual([]);
    await page.setViewportSize({ width: 500, height: 700 });
    await page.goto(pathToFileURL(join(root, "dist", "media", "index.html")).href, { waitUntil: "domcontentloaded" });
    await expect(page.locator("#visible [data-c]").first()).not.toHaveAttribute("data-enhanced");
    await page.locator("#visible [data-c]").first().scrollIntoViewIfNeeded();
    await expect(page.locator("#visible [data-c]").first()).toHaveAttribute("data-enhanced");
    await page.goto(pathToFileURL(join(root, "dist", "shop", "index.html")).href, { waitUntil: "domcontentloaded" });
    await closesTheNotice(page);
  });
});
