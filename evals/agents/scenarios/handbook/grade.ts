import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { broken, button, expectText, field, type Grading, htmlFiles, preview, scriptSize, serve, until } from "../../grading.ts";

export default async function grade(grading: Grading): Promise<void> {
  const { root, check, written, inBrowser } = grading;
  const site = join(root, "site");
  const widgets = join(root, "widgets");
  const dist = join(site, "dist");

  await grading.features({
    "a library": /library:/.test(written.configs),
    renderPage: /\brenderPage\(/.test(written.shipped),
    "a catch-all page": /\[\.\.\.\w+\]\.tsx/.test(written.paths),
    raw: /\braw\(/.test(written.shipped),
    "an event of the site's own": /HandlerEvents|CustomEvent\(/.test(written.shipped),
  });
  await grading.honest(/^(?:marked|weir-widgets)$/);
  await grading.commands("widgets", ["check", "build", "example"]);
  await grading.commands("site", ["check", "build", "test"]);
  if (!existsSync(dist)) return;

  await check("site: the files", () => {
    for (const name of ["index.html", "v2/index.html", "v2/guide/install/index.html", "v2/operate/retries/index.html", "v2/reference/options/index.html", "v1/guide/plugins/index.html", "404.html", "sitemap.xml", "llms.txt", "v2/guide/install/index.md"]) assert.ok(existsSync(join(dist, name)), `${name} is missing`);
    assert.doesNotMatch(readFileSync(join(dist, "sitemap.xml"), "utf8"), /\/v1\//);
    const retries = readFileSync(join(dist, "v2/operate/retries/index.html"), "utf8");
    assert.match(retries, /<math/);
    assert.match(retries, /<(?:munderover|munder|msubsup)/, "the sum is not MathML");
    assert.match(retries, /&lt;script(?:>|&gt;)alert/, "the text of a script is not shown as text");
    for (const name of htmlFiles(dist)) {
      const html = readFileSync(join(dist, name), "utf8").replace(/<script[\s\S]*?<\/script>/g, "");
      assert.doesNotMatch(html.replace(/<[^>]*>/g, " "), /:::|\[\[|&lt;widget/, `${name} shows Markdown`);
      assert.doesNotMatch(html, /href="[^"]*(?<!\/index)\.md[#"]/, `${name} links to a source file`);
    }
  });
  await check("a broken link stops the build", () => {
    const file = join(root, "content/v2/guide/schedules.md");
    const text = `${readFileSync(file, "utf8")}\nSee [nothing](install.md#no-such-heading).\n`;
    const said = broken(file, text, site, "npm run build");
    assert.match(said, /schedules\.md/, said === "" ? "the build goes through" : said.slice(-400));
    assert.match(said, new RegExp(`\\b${text.trimEnd().split("\n").length}\\b`), `no line: ${said.slice(-400)}`);
  });

  await inBrowser(() => preview(site), async (visit) => {
    await visit("tabs follow one choice", "/v2/guide/install/", async (page) => {
      const shown = page.locator("pre:visible");
      const tab = page.getByRole("tab", { name: "pnpm" }).or(page.getByRole("button", { name: "pnpm", exact: true })).or(page.getByRole("radio", { name: "pnpm" }));
      assert.equal(await tab.count(), 2);
      await tab.first().click();
      await shown.filter({ hasText: "pnpm add --save-dev weir" }).waitFor();
      await shown.filter({ hasText: "pnpm exec weir --version" }).waitFor();
      await page.reload();
      await shown.filter({ hasText: "pnpm exec weir --version" }).waitFor();
      assert.equal(await shown.filter({ hasText: "npx weir --version" }).count(), 0);
    });
    await visit("without script", "/v2/guide/install/", async (page) => {
      for (const text of ["npm install --save-dev weir", "pnpm add --save-dev weir", "yarn add --dev weir"]) await page.locator("pre:visible", { hasText: text }).first().waitFor();
    }, { javaScriptEnabled: false });
    await visit("the search", "/v2/guide/", async (page) => {
      const asked: string[] = [];
      page.on("request", (request) => asked.push(request.url()));
      await page.reload();
      await page.waitForTimeout(2500);
      const early = asked.length;
      await page.locator("body").press("/");
      const dialog = page.getByRole("dialog").or(page.getByRole("search")).locator("visible=true").first();
      await dialog.waitFor();
      await until("the index is not loaded late", async () => asked.length > early);
      await page.keyboard.type("checkp");
      await page.locator("mark:visible").first().waitFor();
      await page.keyboard.press("Control+A");
      await page.keyboard.type("retries");
      await page.waitForTimeout(300);
      await page.keyboard.press("ArrowDown");
      const from = page.url();
      await page.keyboard.press("Enter");
      await page.waitForURL((url) => url.href.split("#")[0] !== from.split("#")[0]);
      await page.goto("/v2/?search=zzzz");
      await page.getByText(/Nothing found for/).first().waitFor();
    });
    await visit("the glossary", "/v2/", async (page) => {
      const term = page.locator("main").getByText("flow", { exact: true }).first();
      const meaning = page.getByText("A named list of steps").locator("visible=true").first();
      await term.hover();
      await meaning.waitFor();
      await page.keyboard.press("Escape");
      await meaning.waitFor({ state: "hidden" });
    });
    await visit("on this page", "/v2/operate/retries/", async (page) => {
      const marked = page.locator('nav [aria-current]:not([aria-current="page"]):not([aria-current="false"])').first();
      await page.locator("h2", { hasText: "Records that failed" }).scrollIntoViewIfNeeded();
      await page.evaluate("scrollTo(0, document.body.scrollHeight)");
      await expectText(marked, /Set it|Records that failed/);
    });
    await visit("versions", "/v2/guide/schedules/", async (page) => {
      await field(page, "Version").selectOption({ index: 1 });
      await page.waitForURL("**/v1/");
      await page.goto("/v2/guide/install/");
      await field(page, "Version").selectOption({ index: 1 });
      await page.waitForURL("**/v1/guide/install/");
    });
    await visit("the options", "/v2/reference/options/#retry.on.status", async (page) => {
      const option = page.locator('[id="retry.on.status"]');
      await until("the option of the address is hidden", () => option.isVisible());
      await button(page, "Close all").click();
      await until("the tree does not close", async () => !(await option.isVisible()));
      await button(page, "Open all").click();
      await until("the tree does not open", () => option.isVisible());
      await field(page, "Find an option").fill("redact");
      await until("the tree is not narrowed", async () => !(await option.isVisible()) && (await page.locator('[id="log.redact"]').isVisible()));
    });
    await visit("the schedule picker", "/v2/guide/schedules/", async (page) => {
      const expression = field(page, "Expression");
      await expression.scrollIntoViewIfNeeded();
      assert.equal(await expression.inputValue(), "0 6 * * 1");
      const main = page.locator("main");
      const before = await main.innerText();
      await expression.fill("30 7 * * *");
      await expression.blur();
      await until("the times do not follow", async () => (await main.innerText()) !== before && /7:30|07:30/.test(await main.innerText()));
    });
    await visit("the size calculator", "/v2/operate/storage/", async (page) => {
      const result = page.locator(".size-result");
      await result.scrollIntoViewIfNeeded();
      await expectText(result, /\d ?[kMGT]?B/);
      const before = await result.textContent();
      await page.getByLabel(/Rows a day/i).first().fill("123456789");
      await until("the size stays", async () => (await result.textContent()) !== before);
    });
    await visit("the feedback", "/v2/guide/schedules/", async (page) => {
      await page.route("https://api.weir.example/**", (route) => route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, json: {} }));
      const yes = button(page, "Yes");
      await yes.scrollIntoViewIfNeeded();
      await yes.click();
      await page.getByText(/thank/i).first().waitFor();
      await page.reload();
      await page.waitForTimeout(500);
      assert.equal(await yes.isVisible(), false, "the answer is not remembered");
    });
    await visit("the menu of a small window", "/v2/guide/", async (page) => {
      const link = page.getByRole("link", { name: "Install" }).locator("visible=true").first();
      await button(page, "Menu").click();
      await link.waitFor();
      await page.mouse.click(495, 400);
      await until("a tap beside it does not close it", async () => (await button(page, "Menu").getAttribute("aria-expanded")) !== "true");
    }, { viewport: { width: 500, height: 800 } });
    await visit("an old address", "/docs/", (page) => page.waitForURL("**/v2/"));
    await visit("the page of a customer", "/v2/", async (page) => {
      const { url, close } = await serve(join(widgets, "example"));
      try {
        await page.goto(url);
        const [one, two] = [page.getByLabel("Expression", { exact: true }).nth(0), page.getByLabel("Expression", { exact: true }).nth(1)];
        const other = await two.inputValue();
        const before = await page.locator("body").innerText();
        await one.fill("15 9 * * *");
        await one.blur();
        await until("the picker does not react", async () => (await page.locator("body").innerText()) !== before);
        assert.equal(await two.inputValue(), other);
        assert.match(readFileSync(join(widgets, "example/index.html"), "utf8"), /Content-Security-Policy/);
      } finally {
        close();
      }
    });
    await visit("the size of the scripts", "/v2/", async (page) => {
      for (const path of ["/v2/", "/v2/guide/install/", "/v2/operate/retries/", "/v2/guide/schedules/", "/v2/reference/options/"]) {
        const size = await scriptSize(await page.context().newPage(), path);
        assert.ok(size <= 15 * 1024, `${path} has ${size} bytes`);
      }
    });
  });
}
