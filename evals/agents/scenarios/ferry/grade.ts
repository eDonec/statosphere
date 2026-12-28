import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { button, expectText, field, type Grading, htmlFiles, scriptSize, serve, until } from "../../grading.ts";

const base = "/ferries/";
const harbours = ["arden", "brim", "corrie", "dunmore", "eyre"];

async function chooseSailing(page: Page): Promise<void> {
  const from = field(page, "From");
  const to = field(page, "To");
  await from.selectOption({ index: ((await from.locator("option").first().getAttribute("value")) ?? "") === "" ? 1 : 0 });
  await until("no harbour to go to", async () => (await to.locator("option:not([disabled])").count()) > 0);
  const free = to.locator('option:not([disabled]):not([hidden]):not([value=""])');
  await to.selectOption((await free.last().getAttribute("value")) ?? (await free.last().textContent()) ?? "");
  const day = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
  await page.locator('input[type="date"]').first().fill(day);
  await page.getByRole("radio").first().check();
}

export default async function grade(grading: Grading): Promise<void> {
  const { root, check, written, inBrowser } = grading;
  const site = join(root, "site");
  const dist = join(site, "dist");

  await grading.features({
    base: /base: "\/ferries\/"/.test(written.configs),
    "files for addresses": /urls: "file"/.test(written.configs),
    "scripts in the page": /scripts: "inline"/.test(written.configs),
    redirects: /redirects:/.test(written.configs),
    "a behaviour": /\.client\.ts/.test(written.paths),
    $resource: /\$resource[<(]/.test(written.shipped),
  });
  await grading.honest(/^$/);
  await grading.commands("site", ["check", "build", "test"]);

  if (!existsSync(dist)) return;
  await check("site: the files", () => {
    for (const name of ["index.html", "timetable.html", "book.html", "fares.html", "contact.html", "times.html", "404.html", "sitemap.xml", "api/service.json", ...harbours.map((name) => `harbours/${name}.html`)]) assert.ok(existsSync(join(dist, name)), `${name} is missing`);
    for (const name of htmlFiles(dist)) {
      const html = readFileSync(join(dist, name), "utf8");
      assert.doesNotMatch(html, /(?:href|src)="?\/(?!ferries\/|\/)/, `${name} has an address outside /ferries/`);
      if (name !== "times.html" && name !== "404.html") for (const part of ["<title>", 'name="description"', 'rel="canonical"']) assert.ok(html.includes(part), `${name} has no ${part}`);
    }
  });

  await inBrowser(() => serve(dist, { base, plain: true }), async (visit) => {
    await visit("the state of the service", base, async (page) => {
      const { text } = JSON.parse(readFileSync(join(dist, "api/service.json"), "utf8")) as { text: string };
      await expectText(page.locator("#service"), new RegExp(text.slice(0, 20).replace(/[^\w ]/g, ".")));
      await page.clock.install();
      await page.goto(`${base}fares.html`);
      await expectText(page.locator("#service"), /\w/);
      await page.waitForTimeout(500);
      await page.route("**/api/service.json*", (route) => route.fulfill({ status: 500 }));
      await page.clock.fastForward(21_000);
      await page.getByText("Not up to date").first().waitFor({ state: "visible" });
      await page.unroute("**/api/service.json*");
      await page.route("**/api/service.json*", (route) => route.fulfill({ json: { level: "stopped", text: "All ferries stay in port" } }));
      await page.clock.fastForward(21_000);
      await expectText(page.locator("#service"), /All ferries stay in port/);
      await page.getByText("Not up to date").first().waitFor({ state: "hidden" });
    }, { expected: /service\.json/ });
    await visit("larger text lasts", base, async (page) => {
      await button(page, "Larger text").click();
      await page.goto(`${base}contact.html`);
      assert.equal(await button(page, "Larger text").getAttribute("aria-pressed"), "true");
    });
    await visit("the next departures", base, async (page) => {
      const items = page.locator("#next li:visible");
      await until("not three departures", async () => (await items.count()) === 3);
      const before = await page.locator("#next").textContent();
      await field(page, "Leaving from").selectOption({ index: 2 });
      await until("the list stays the same", async () => (await page.locator("#next").textContent()) !== before);
      assert.equal(await items.count(), 3);
    });
    await visit("the map", base, async (page) => {
      const link = page.locator('svg a, svg [role="link"], svg [tabindex="0"]').first();
      await link.focus();
      await expectText(page.locator("#map-text"), /(?:Arden|Brim|Corrie|Dunmore|Eyre)[\s\S]*\d|\d[\s\S]*(?:Arden|Brim|Corrie|Dunmore|Eyre)/);
      await page.keyboard.press("Enter");
      await page.waitForURL("**/ferries/harbours/*.html");
    });
    await visit("the timetable", `${base}timetable.html`, async (page) => {
      const table = page.getByRole("table").first();
      const rows = table.locator("tbody tr:visible");
      const caption = table.locator("caption");
      const total = Number(/(\d+) sailings/.exec((await caption.textContent()) ?? "")?.[1]);
      assert.ok(total >= 60, `${total} sailings`);
      assert.equal(await rows.count(), total);
      await field(page, "Sunday").check();
      await until("the caption does not follow", async () => Number(/(\d+) sailings?/.exec((await caption.textContent()) ?? "")?.[1]) === (await rows.count()));
      await field(page, "Sunday").uncheck();
      await field(page, "From").selectOption({ index: 1 });
      const from = await field(page, "From").inputValue();
      await until("the table is not narrowed", async () => (await rows.count()) < total);
      await button(page, "Swap").click();
      assert.equal(await field(page, "To").inputValue(), from);
      await button(page, "Swap").click();
      const head = table.getByRole("columnheader", { name: /Leaves/ });
      const sort = head.getByRole("button").or(head).last();
      await sort.click();
      const one = await head.getAttribute("aria-sort");
      const first = await rows.first().textContent();
      await sort.click();
      assert.notEqual(await head.getAttribute("aria-sort"), one);
      assert.notEqual(await rows.first().textContent(), first);
      const boxes = page.getByRole("checkbox", { name: /^Compare / });
      const shown = boxes.locator("visible=true");
      for (const at of [0, 1, 2]) await shown.nth(at).check();
      assert.ok(!(await shown.nth(3).isEnabled()) || !(await shown.nth(3).click().then(() => shown.nth(3).isChecked())), "a fourth sailing is compared");
    });
    await visit("the timetable without script", `${base}timetable.html`, async (page) => assert.ok((await page.locator("tbody tr").count()) >= 60), { javaScriptEnabled: false });
    await visit("an old address", `${base}times.html`, (page) => page.waitForURL("**/ferries/timetable.html"));
    await visit("the tide", `${base}harbours/arden.html`, async (page) => {
      let two = 0;
      for (const name of harbours) {
        await page.goto(`${base}harbours/${name}.html`);
        assert.equal(await page.locator("[data-charts]").count(), 0, "a chart starts before it is near");
        await until("no chart", async () => {
          await page.mouse.wheel(0, 500);
          return (await page.locator("[data-charts]").count()) > 0;
        }, 5000).catch((error: unknown) => {
          throw new Error(`${name}: ${(error as Error).message}`);
        });
        await page.evaluate("scrollTo(0, document.body.scrollHeight)");
        await page.waitForTimeout(500);
        if ((await page.locator("[data-charts]").count()) === 2) two += 1;
        const chart = page.locator("[data-charts]").first();
        await button(page, "Feet").click();
        await until("the unit does not reach the chart", async () => (await chart.getAttribute("data-unit")) === "ft");
        await button(page, "Tomorrow").click();
        await page.waitForTimeout(100);
        assert.equal(await chart.getAttribute("data-charts"), "1", "the chart is started anew");
        await chart.locator("canvas").hover();
        await expectText(page.locator("#tide-now"), /\d/);
      }
      assert.equal(two, 2, `${two} harbours have a second chart`);
    });
    await visit("a booking", `${base}book.html`, async (page) => {
      await button(page, "Continue").click();
      assert.notEqual(await page.evaluate("document.activeElement?.tagName"), "BODY");
      await chooseSailing(page);
      await button(page, "Continue").click();
      await field(page, "Name of traveller 1").fill("Ada");
      await field(page, "Age of traveller 1").fill("30");
      for (const [n, name, age] of [[2, "Ben", "9"], [3, "Cleo", "3"]] as const) {
        await button(page, "Add a traveller").click();
        await field(page, `Name of traveller ${n}`).fill(name);
        await field(page, `Age of traveller ${n}`).fill(age);
      }
      await expectText(page.locator("#price"), "£27.00");
      await button(page, "Remove traveller 2").click();
      assert.equal(await field(page, "Name of traveller 2").inputValue(), "Cleo");
      await expectText(page.locator("#price"), "£18.00");
      await button(page, "Continue").click();
      await page.getByLabel("With a vehicle").first().check();
      const kind = page.getByRole("radio", { name: /Car/ });
      if ((await kind.count()) > 0) await kind.check();
      else await page.locator("select:visible", { has: page.locator("option", { hasText: "Car" }) }).selectOption({ label: ((await page.locator("option", { hasText: "Car" }).first().textContent()) ?? "").trim() });
      const plate = page.getByLabel(/Registration/i).first();
      await plate.pressSequentially("ab12 cde");
      assert.equal(await plate.inputValue(), "AB12 CDE");
      await page.getByLabel(/Length/i).first().fill("7.5");
      await expectText(page.locator("#price"), "£81.00");
      await page.reload();
      await expectText(page.locator("#price"), "£81.00");
      await button(page, "Continue").click();
      assert.equal(await button(page, "Book").isEnabled(), false);
      await page.getByLabel("I accept the conditions").first().check();
      let status = 409;
      let sent = "";
      await page.route("https://api.northline.example/**", (route) => {
        sent = route.request().postData() ?? sent;
        const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
        return route.fulfill({ status: route.request().method() === "OPTIONS" ? 204 : status, headers, json: { reference: "NL-4711" } });
      });
      await button(page, "Book").click();
      await field(page, "From").waitFor({ state: "visible" });
      status = 201;
      await page.getByRole("radio").first().check();
      for (let step = 0; step < 3; step += 1) await button(page, "Continue").click();
      const terms = page.getByLabel("I accept the conditions").first();
      if (!(await terms.isChecked())) await terms.check();
      await button(page, "Book").click();
      await page.getByText("NL-4711").first().waitFor();
      assert.match(sent, /AB12 CDE/);
    }, { expected: /api\.northline\.example/ });
    await visit("the fares", `${base}fares.html`, async (page) => {
      await field(page, "Adults").fill("1");
      await field(page, "Children").fill("1");
      await field(page, "Small children").fill("2");
      await expectText(page.locator("#fare-total"), "£27.00");
    });
    await visit("the contact form without script", `${base}contact.html`, async (page) => {
      assert.match((await page.locator("form").first().getAttribute("action")) ?? "", /^https:\/\/api\.northline\.example\/contact/);
      assert.ok((await page.locator("details").count()) > 1);
    }, { javaScriptEnabled: false });
    await visit("the size of the scripts", base, async (page) => {
      for (const name of htmlFiles(dist)) {
        const size = await scriptSize(await page.context().newPage(), base + name);
        assert.ok(size <= 12 * 1024, `${name} has ${size} bytes`);
      }
    });
  });
}
