import assert from "node:assert/strict";
import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join, relative, resolve } from "node:path";
import { type Browser, chromium, type Locator, type Page } from "@playwright/test";
import { repoRoot } from "../../test/helpers/site.ts";
import { audit } from "./audit.ts";

type Outcome = { check: string; problem?: string };

const home = resolve(process.argv[2] ?? ".");
const root = join(home, "lanterna");
const site = join(root, "site");
const blocks = join(root, "blocks");
const outcomes: Outcome[] = [];

async function check(name: string, run: () => unknown): Promise<void> {
  try {
    await run();
    outcomes.push({ check: name });
  } catch (error) {
    outcomes.push({ check: name, problem: (error as Error).message.split("\n").slice(0, 6).join(" ").slice(0, 700) });
  }
}

function command(cwd: string, line: string): string {
  const { status, stdout, stderr } = spawnSync(line, { cwd, encoding: "utf8", shell: true, timeout: 300_000 });
  const text = `${stdout}${stderr}`;
  if (status !== 0) throw new Error(`exit ${status}: ${text.slice(-600)}`);
  return text;
}

function sources(folder: string): Map<string, string> {
  if (!existsSync(folder)) return new Map();
  const files = readdirSync(folder, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile() && /\.(?:tsx?|m?js|json|css)$/.test(entry.name));
  return new Map(
    files.flatMap((entry) => {
      const file = join(entry.parentPath, entry.name);
      const path = relative(folder, file).replaceAll("\\", "/");
      return /(?:^|\/)(?:node_modules|dist|published|night-sky|\.git)\/|(?:^|\/)night-sky\.|package-lock\.json$/.test(path) ? [] : [[path, readFileSync(file, "utf8")] as const];
    }),
  );
}

const all = sources(root);
const code = [...all].filter(([path]) => /\.(?:tsx?|m?js)$/.test(path));
const isTest = (path: string): boolean => /\.test\.tsx?$|(?:^|\/)test\//.test(path);
const isTool = (path: string): boolean => /^[^/]+\/scripts\//.test(path);
const shipped = code.filter(([path]) => !isTest(path)).map(([, text]) => text).join("\n");
const tests = code.filter(([path]) => isTest(path)).map(([, text]) => text).join("\n");
const configs = code.filter(([path]) => path.endsWith("stato.config.ts")).map(([, text]) => text).join("\n");
const manifests = [...all].filter(([path]) => path.endsWith("package.json")).map(([, text]) => text).join("\n");
const paths = [...all.keys()].join("\n");

const features: Record<string, boolean> = {
  $state: /\$state[<(]/.test(shipped),
  $derived: /\$derived\(/.test(shipped),
  $effect: /\$effect\(/.test(shipped),
  "$effect with a cleanup": /\$effect\([\s\S]{0,900}?return \(\) =>/.test(shipped),
  $client: /\$client\(/.test(shipped),
  $ref: /\$ref[<(]/.test(shipped),
  "$ref.all": /\$ref\.all[<(]/.test(shipped),
  $id: /\$id\(/.test(shipped),
  "$context and $use": /\$context[<(]/.test(shipped) && /\$use\(/.test(shipped),
  "$context.live": /\$context\.live[<(]/.test(shipped),
  "$store kept in local storage": /persist: "local"/.test(shipped),
  "$store kept for the session": /persist: "session"/.test(shipped),
  "$store with version and migrate": /version: [2-9]/.test(shipped) && /\bmigrate\b/.test(shipped),
  "$store with reflect": /reflect: \{/.test(shipped),
  "$resource by itself": /\$resource[<(]/.test(shipped),
  "$resource by hand": /when: "manual"/.test(shipped),
  "load visible": /load="visible"/.test(shipped),
  "load idle": /load="idle"/.test(shipped),
  "load interact": /load="interact"/.test(shipped),
  "load media": /load=\{\{ ?media:/.test(shipped),
  "a behaviour with props": /\.client\.ts/.test(paths) && /use=\{\w+\.with\(/.test(shipped),
  "a handler prop": /\bon[A-Z]\w+\??: \(/.test(shipped),
  "an event of the site's own": /HandlerEvents/.test(shipped),
  "<Head>": /<Head>/.test(shipped),
  raw: /\braw\(/.test(shipped),
  "an async component": /async function [A-Z]\w*\(|async \([^)]*\) => ?[(<]/.test(shipped),
  "a catch-all page": /\[\.\.\.\w+\]\.tsx/.test(paths),
  "pages from data": /export const paths/.test(shipped),
  "a nested layout": /pages\/.+\/_layout\.tsx/.test(paths),
  "a page that is not HTML": /\.(?:xml|json|txt)\.ts$/m.test(paths),
  "an imported asset": /from "[^"]+\.(?:svg|png|jpe?g|webp|avif|woff2?|mp4|webm|gif)"/.test(shipped),
  "class as a list or an object": /class=\{[[{]/.test(shipped),
  "a custom property that follows state": /style=\{\{ ?"--/.test(shipped),
  "redirects, csp and speculation": /redirects:/.test(configs) && /csp:/.test(configs) && /speculation: true/.test(configs),
  "a source package": /"statosphere": ?true/.test(manifests) && /lanterna-kit/.test(shipped),
  "a library with mount": /library:/.test(configs) && /mount: true/.test(configs),
  renderPage: /\brenderPage\(/.test(shipped),
  "mount and hole": /\bmount\(/.test(shipped) && /\bhole\(/.test(shipped),
  "render and attach in tests": /\brender\(</.test(tests) && /\battach\(/.test(tests),
  "--emit": /--emit/.test(manifests),
};

const workarounds: Record<string, RegExp> = {
  any: /(?::|as|<) ?any\b/,
  "a silenced error": /@ts-(?:ignore|expect-error|nocheck)/,
  "a script written by hand": /<script(?![^>]*(?:ld\+json|speculationrules))[^>]*>/,
  "HTML from strings in the browser": /\.(?:innerHTML|outerHTML) ?=|insertAdjacentHTML|document\.write/,
  "a patched package": /patch-package/,
};

for (const [name, used] of Object.entries(features)) await check(`uses ${name}`, () => assert.ok(used, "not used"));
for (const [name, pattern] of Object.entries(workarounds)) {
  await check(`no workaround: ${name}`, () => {
    const found = code.filter(([path, text]) => !isTest(path) && !isTool(path) && pattern.test(text)).map(([path, text]) => `${path}: ${pattern.exec(text)?.[0]}`);
    assert.deepEqual(found, [], found.join("; "));
  });
}
await check("no other dependency", () => {
  const allowed = /^(?:statosphere|lanterna-(?:kit|blocks)|tailwindcss|@tailwindcss\/postcss|postcss|jsdom|@types\/(?:jsdom|node)|typescript|esbuild)$/;
  const names = [...all].filter(([path]) => path.endsWith("package.json")).flatMap(([, text]) => {
    const { dependencies = {}, devDependencies = {} } = JSON.parse(text) as Record<string, Record<string, string>>;
    return Object.keys({ ...dependencies, ...devDependencies });
  });
  assert.deepEqual(names.filter((name) => !allowed.test(name)), []);
});
await check("an isolated run", () => assert.deepEqual(audit(join(home, "transcript.jsonl"), repoRoot).breaches, []));

const quiet = (text: string): void => assert.doesNotMatch(text, /\bSS\d{4}\b|warning/i, `a warning: ${/.*(?:SS\d{4}|warning).*/i.exec(text)?.[0]}`);
await check("blocks: check", () => command(blocks, "npm run check"));
await check("blocks: build", () => quiet(command(blocks, "npm run build")));
await check("blocks: publish-pages", () => quiet(command(blocks, "npm run publish-pages")));
await check("site: check", () => command(site, "npm run check"));
await check("site: build", () => quiet(command(site, "npm run build")));
await check("site: test", () => {
  const passed = /^(?:ℹ|#) pass (\d+)$/m.exec(command(site, "npm test"))?.[1];
  assert.ok(Number(passed) >= 5, `${passed ?? 0} tests pass`);
});

const dist = join(site, "dist");
await check("site: the files a host reads", () => {
  for (const name of ["_headers", "_redirects", "404.html", "sitemap.xml", "feed.json", "robots.txt", "api/seats.json", "api/vouchers.json"]) assert.ok(existsSync(join(dist, name)), `${name} is missing`);
  assert.doesNotMatch(readFileSync(join(dist, "sitemap.xml"), "utf8"), /studio/);
});
await check("site: every page is complete in both languages", () => {
  const pages = readdirSync(dist, { recursive: true, encoding: "utf8" }).map((name) => name.replaceAll("\\", "/")).filter((name) => name.endsWith("index.html") && /^(?:en|fr)\//.test(name));
  assert.ok(pages.length >= 2 * (24 + 8), `${pages.length} pages`);
  const other = (name: string): string => (name.startsWith("en/") ? name.replace(/^en/, "fr") : name.replace(/^fr/, "en"));
  for (const name of pages) {
    const html = readFileSync(join(dist, name), "utf8");
    assert.match(html, new RegExp(`<html[^>]* lang="?${name.slice(0, 2)}`), `${name} has another language`);
    for (const part of ["<title>", 'name="description"', 'rel="canonical"', "hreflang=", "Content-Security-Policy"]) assert.ok(html.includes(part), `${name} has no ${part}`);
    if (!name.includes("films/")) assert.ok(existsSync(join(dist, other(name))), `${other(name)} is missing`);
  }
});
await check("blocks: published pages", () => {
  const published = join(blocks, "published");
  const pages = readdirSync(published, { recursive: true, encoding: "utf8" }).filter((name) => name.endsWith("index.html")).map((name) => readFileSync(join(published, name), "utf8"));
  assert.ok(pages.length >= 2, `${pages.length} pages`);
  assert.ok(pages.some((html) => /<script type="?module/.test(html)), "no page has a script");
  assert.ok(pages.some((html) => !html.includes("<script")), "every page has a script");
  for (const html of pages) assert.match(html, /Content-Security-Policy/);
});

const types: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".xml": "application/xml" };

async function serve(folder: string): Promise<{ url: string; close: () => void }> {
  const server = createServer(({ url = "/" }, response) => {
    const path = join(folder, decodeURIComponent(url.split("?")[0] ?? "/"));
    const file = existsSync(join(path, "index.html")) ? join(path, "index.html") : path;
    if (extname(file) === "" || !existsSync(file)) response.writeHead(404).end();
    else response.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream" }).end(readFileSync(file));
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, close: () => server.close() };
}

async function preview(): Promise<{ url: string; child: ChildProcess }> {
  const port = 20_000 + Math.floor(Math.random() * 20_000);
  const child = spawn(process.execPath, [join(repoRoot, "dist/cli/main.js"), "preview", "--level", "2", "--port", String(port)], { cwd: site, stdio: "ignore" });
  const url = `http://localhost:${port}`;
  for (let left = 50; left > 0; left -= 1) {
    if (await fetch(url).then(() => true, () => false)) return { url, child };
    await new Promise((done) => setTimeout(done, 100));
  }
  throw new Error("stato preview did not start");
}

async function inBrowser(browser: Browser, base: string): Promise<void> {
  const expectText = async (locator: Locator, text: RegExp | string, wait = 2000): Promise<void> => {
    for (let left = wait / 50; left > 0; left -= 1) {
      const now = (await locator.textContent({ timeout: 3000 })) ?? "";
      if (typeof text === "string" ? now.trim() === text : text.test(now)) return;
      await new Promise((done) => setTimeout(done, 50));
    }
    throw new Error(`expected ${text}, got "${await locator.textContent()}"`);
  };
  const expectChange = async (locator: Locator, before: string | null): Promise<void> => {
    for (let left = 60; left > 0; left -= 1) {
      if ((await locator.count()) === 0 || (await locator.textContent()) !== before) return;
      await new Promise((done) => setTimeout(done, 50));
    }
    throw new Error("nothing on the page says what happened");
  };
  const button = (page: Page | Locator, name: string | RegExp): Locator => page.getByRole("button", typeof name === "string" ? { name, exact: true } : { name }).first();
  const visit = (name: string, path: string, run: (page: Page) => Promise<void>, script = true): Promise<void> =>
    check(`browser: ${name}`, async () => {
      const context = await browser.newContext({ baseURL: base, javaScriptEnabled: script, viewport: { width: 1280, height: 800 } });
      const page = await context.newPage();
      page.setDefaultTimeout(5000);
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => message.type() === "error" && !/api\.lanterna\.example|ERR_NAME_NOT_RESOLVED|net::|favicon|404/.test(`${message.text()} ${message.location().url}`) && errors.push(message.text()));
      try {
        await page.goto(path);
        await run(page);
        assert.deepEqual(errors, [], `errors in the page: ${errors.join("; ")}`);
      } finally {
        await context.close();
      }
    });
  const count = (page: Page): Locator => page.locator("#programme-count");
  const slugs = async (page: Page): Promise<string[]> => {
    const links = await page.locator('main a[href^="/en/films/"]').evaluateAll((all) => all.map((link) => link.getAttribute("href") ?? ""));
    return [...new Set(links)].filter((href) => /^\/en\/films\/[^/]+\/$/.test(href));
  };
  const shown = async (page: Page): Promise<string[]> => {
    const links = await page.locator('main a[href^="/en/films/"]:visible').evaluateAll((all) => all.map((link) => link.getAttribute("href") ?? ""));
    return [...new Set(links)].filter((href) => /^\/en\/films\/[^/]+\/$/.test(href));
  };

  await visit("all films without script", "/en/films/", async (page) => assert.ok((await slugs(page)).length >= 24, `${(await slugs(page)).length} films`), false);
  await visit("films search, sort and page", "/en/films/", async (page) => {
    await expectText(page.locator("#film-count"), "24 films");
    const first = await shown(page);
    assert.equal(first.length, 10);
    await button(page, "Next").click();
    assert.notDeepEqual(await shown(page), first);
    await button(page, "Previous").click();
    assert.deepEqual(await shown(page), first);
    await button(page, /Sort by year/).click();
    const up = await shown(page);
    await button(page, /Sort by year/).click();
    assert.notDeepEqual(await shown(page), up);
    await page.getByLabel("Search films").fill("zzzz");
    await expectText(page.locator("#film-count"), /^\s*0 films/);
    await page.getByText("No film matches").waitFor({ state: "visible" });
    await page.getByLabel("Search films").fill("");
    const section = page.getByRole("combobox", { name: /^Section/ });
    await section.selectOption({ index: 1 });
    await expectText(page.locator("#film-count"), /^\s*(?!24)\d+ films?/);
  });
  await visit("the theme lasts and does not flash", "/en/", async (page) => {
    const before = await page.locator("html").getAttribute("data-theme");
    await button(page, "Dark theme").click();
    const after = await page.locator("html").getAttribute("data-theme");
    assert.notEqual(after, before);
    await page.route("**/*.js", (route) => route.abort());
    await page.goto("/en/films/", { waitUntil: "commit" });
    await page.locator("body").waitFor();
    assert.equal(await page.locator("html").getAttribute("data-theme"), after);
  });
  await visit("the programme", "/en/films/", async (page) => {
    const [one = "", two = ""] = await slugs(page);
    const titles: string[] = [];
    for (const path of [one, two]) {
      await page.goto(path);
      titles.push(((await page.locator("h1").first().textContent()) ?? "").trim());
      await button(page, "Add to my programme").click();
      await button(page, "Remove from my programme").waitFor();
    }
    await expectText(count(page), /2/);
    const other = await page.context().newPage();
    await other.goto("/en/programme/");
    await button(other, `Move ${titles[1]} up`).click();
    await other.getByLabel(`Note for ${titles[0]}`).fill("Bring a blanket");
    await other.getByLabel(`Note for ${titles[0]}`).blur();
    const details = button(other, `Details of ${titles[0]}`);
    await details.click();
    await other.reload();
    assert.equal(await other.getByLabel(`Note for ${titles[0]}`).inputValue(), "Bring a blanket");
    assert.deepEqual(await other.getByRole("button", { name: /^Remove / }).evaluateAll((all) => all.map((item) => item.getAttribute("aria-label") ?? item.textContent?.trim())), [`Remove ${titles[1]}`, `Remove ${titles[0]}`]);
    await button(other, `Remove ${titles[1]}`).click();
    await expectText(count(page), /1/);
    await button(other, `Remove ${titles[0]}`).click();
    await other.getByText("Your programme is empty").waitFor({ state: "visible" });
    await count(other).waitFor({ state: "hidden" });
  });
  await visit("a programme of the previous site", "/en/films/", async (page) => {
    const slug = (await slugs(page))[3]?.split("/")[3] ?? "";
    await page.evaluate((value) => localStorage.setItem("lanterna-programme", value), JSON.stringify([1, { slugs: [slug] }]));
    await page.goto("/en/programme/");
    await page.getByRole("button", { name: /^Remove / }).first().waitFor();
    await expectText(count(page), /1/);
  });
  await visit("tickets", "/en/tickets/", async (page) => {
    await expectText(page.locator("#total"), /€\s?14(?!\d)/);
    await page.getByLabel("Tickets", { exact: true }).fill("3");
    await expectText(page.locator("#total"), /€\s?42/);
    const reduced = page.getByRole("radio", { name: /Reduced/ }).or(page.getByRole("button", { name: /Reduced/ })).first();
    if ((await page.getByRole("option", { name: /Reduced/ }).count()) > 0) await page.locator("select", { has: page.locator("option", { hasText: "Reduced" }) }).selectOption({ label: ((await page.locator("option", { hasText: "Reduced" }).first().textContent()) ?? "").trim() });
    else await reduced.click();
    await expectText(page.locator("#total"), /€\s?27/);
    await page.getByLabel("Voucher", { exact: true }).fill("LANTERNA");
    await button(page, "Check voucher").click();
    await expectText(page.locator("#total"), /€\s?24[.,]30/);
    await button(page, "Refresh seats").click();
    await button(page, "Review order").click();
    const dialog = page.getByRole("dialog");
    await dialog.waitFor();
    await button(dialog, "Back").click();
    await dialog.waitFor({ state: "hidden" });
    await button(page, "Review order").click();
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    await button(page, "Review order").click();
    await dialog.waitFor();
    await button(dialog, "Back").click();
    await page.reload();
    assert.equal(await page.getByLabel("Tickets", { exact: true }).inputValue(), "3");
  });
  await visit("the home page", "/en/", async (page) => {
    await page.route("https://api.lanterna.example/**", (route) => route.fulfill({ status: 500, headers: { "access-control-allow-origin": "*" } }));
    await page.getByLabel("Email", { exact: true }).scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    await page.getByLabel("Email", { exact: true }).fill("a@example.com");
    const before = await page.locator("form").filter({ has: page.getByLabel("Email", { exact: true }) }).textContent();
    await page.getByLabel("Email", { exact: true }).press("Enter");
    await expectChange(page.locator("form").filter({ has: page.getByLabel("Email", { exact: true }) }), before);
    const text = await page.locator("main").textContent();
    await page.waitForTimeout(2200);
    assert.notEqual(await page.locator("main").textContent(), text, "the countdown stands still");
  });
  await visit("the night sky", "/en/", async (page) => {
    const stars = page.locator("#shooting-stars");
    await stars.scrollIntoViewIfNeeded();
    await page.locator("canvas").first().scrollIntoViewIfNeeded();
    await expectText(stars, /[1-9]/, 6000);
  });
  await visit("two sets of tabs", "/en/visit/", async (page) => {
    const pages = await page.locator('a[href^="/en/visit/"]').evaluateAll((all) => [...new Set(all.map((link) => link.getAttribute("href") ?? ""))]);
    for (const path of ["/en/visit/", ...pages]) {
      if ((await page.goto(path))?.status() === 200 && (await page.getByRole("tablist").count()) >= 2) break;
    }
    const [one, two] = [page.getByRole("tablist").nth(0), page.getByRole("tablist").nth(1)];
    const chosen = (list: Locator): Promise<string | null> => list.locator('[role="tab"][aria-selected="true"]').textContent({ timeout: 3000 });
    const [first, other] = [await chosen(one), await chosen(two)];
    await one.getByRole("tab").nth(1).click();
    assert.notEqual(await chosen(one), first);
    assert.equal(await chosen(two), other);
    await page.keyboard.press("ArrowLeft");
    assert.equal(await chosen(one), first);
  });
  await visit("one film", "/en/films/", async (page) => {
    await page.goto((await slugs(page))[0] ?? "");
    const data = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent()) ?? "") as { "@type": string };
    assert.equal(data["@type"], "Movie");
    await button(page, "Copy link").waitFor();
    assert.ok((await page.locator("main svg").count()) > 0, "no plan");
  });
  await visit("the studio", "/en/studio/", async (page) => {
    await page.locator("[data-h]").first().waitFor({ state: "attached", timeout: 10_000 });
    const field = page.locator("[data-h] input, [data-h] textarea, [data-h] [contenteditable]").first();
    await field.click();
    await page.keyboard.type("Moon");
    const outside = page.locator("main input:not([data-h] *), main select, main textarea:not([data-h] *)").first();
    assert.ok((await outside.count()) > 0, "no field for a prop");
    assert.match(await field.evaluate((element) => ("value" in element ? String(element.value) : (element.textContent ?? ""))), /Moon/);
  });
  await visit("addresses", "/movies/", async (page) => {
    await page.waitForURL("**/en/films/");
    for (const path of ["/en/visit/getting-there/", "/en/visit/getting-there/by-train/", "/fr/", "/fr/programme/"]) assert.equal((await page.goto(path))?.status(), 200, path);
    assert.equal((await page.request.get("/nowhere/")).status(), 404);
  });
  await visit("the poll of a published page", "/en/", async (page) => {
    const { url, close } = await serve(join(blocks, "published"));
    try {
      const folders = readdirSync(join(blocks, "published"), { withFileTypes: true }).filter((entry) => entry.isDirectory() && existsSync(join(blocks, "published", entry.name, "index.html")));
      let changed = false;
      for (const { name } of folders) {
        await page.goto(`${url}/${name}/`);
        if ((await page.locator("[data-enhanced]").count()) === 0) await page.waitForTimeout(300);
        const live = page.locator("[data-enhanced]").getByRole("button").or(page.locator("button[data-enhanced]")).first();
        if ((await live.count()) === 0) continue;
        const before = await page.locator("main").textContent();
        await live.click();
        await page.waitForTimeout(100);
        changed ||= before !== (await page.locator("main").textContent());
      }
      assert.ok(changed, "no block reacts to a click");
    } finally {
      close();
    }
  });
}

if (existsSync(dist)) {
  let started: Awaited<ReturnType<typeof preview>> | undefined;
  const browser = await chromium.launch();
  try {
    started = await preview();
    await inBrowser(browser, started.url);
  } catch (error) {
    outcomes.push({ check: "browser", problem: (error as Error).message });
  } finally {
    started?.child.kill();
    await browser.close();
  }
}

const failed = outcomes.filter(({ problem }) => problem !== undefined);
writeFileSync(join(home, "grade.json"), JSON.stringify(outcomes, null, 2));
for (const { check: name, problem } of failed) console.log(`FAIL ${name}: ${problem}`);
console.log(`${outcomes.length - failed.length} of ${outcomes.length} checks pass`);
process.exitCode = failed.length === 0 ? 0 : 1;
