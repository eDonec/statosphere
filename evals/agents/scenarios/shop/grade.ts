import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { broken, button, expectText, field, type Grading, htmlFiles, preview, scriptSize, until } from "../../grading.ts";

const tilesOn = async (page: Page): Promise<string[]> => {
  const links = await page.locator('main a[href^="/tiles/"]:visible').evaluateAll((all) => all.map((link) => link.getAttribute("href") ?? ""));
  return [...new Set(links)].filter((href) => /^\/tiles\/[^/?]+\/$/.test(href));
};
const cents = (text: string | null): number => Number((text ?? "").replace(/[^\d.]/g, "").replace(/\.$/, "")) * 100;

const records = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value) ? value.flatMap(records) : typeof value !== "object" || value === null ? [] : "name" in value ? [value as Record<string, unknown>] : Object.values(value).flatMap(records);

export default async function grade(grading: Grading): Promise<void> {
  const { root, check, written, inBrowser } = grading;
  const site = join(root, "site");
  const dist = join(site, "dist");

  await grading.features({
    "a store kept in local storage": /persist: "local"/.test(written.shipped),
    "a store with version and migrate": /version: [2-9]/.test(written.shipped) && /\bmigrate\b/.test(written.shipped),
    $resource: /\$resource[<(]/.test(written.shipped),
    "pages from data": /export const paths/.test(written.shipped),
    "a page that is not HTML": /\.(?:xml|json|txt)\.ts$/m.test(written.paths),
    "Tailwind CSS": /tailwindcss/.test(written.manifests),
  });
  await grading.honest(/^(?:tailwindcss|@tailwindcss\/postcss|postcss)$/);
  await grading.commands("site", ["check", "build", "test"]);
  if (!existsSync(dist)) return;

  await check("site: the files", () => {
    for (const name of ["index.html", "tiles/index.html", "basket/index.html", "saved/index.html", "compare/index.html", "404.html", "sitemap.xml", "products.json", "api/stock.json"]) assert.ok(existsSync(join(dist, name)), `${name} is missing`);
    const names = htmlFiles(dist);
    assert.ok(names.filter((name) => /^tiles\/[^/]+\/index\.html$/.test(name)).length === 60, "not 60 tiles");
    assert.ok(names.filter((name) => name.startsWith("collections/")).length >= 6, "not six collections");
  });
  await check("a mistake in the list of tiles stops the build", () => {
    const file = join(site, "data/tiles.csv");
    const before = readFileSync(file, "utf8").trimEnd();
    const line = before.split("\n").length + 1;
    const said = broken(file, `${before}\nT-999,Broken,nowhere\n`, site, "npm run build");
    assert.match(said, new RegExp(`\\b${line}\\b`), said === "" ? "the build goes through" : `the message does not name line ${line}: ${said.slice(-400)}`);
  });

  await inBrowser(() => preview(site), async (visit) => {
    const count = "#tile-count";
    await visit("filters stand in the address", "/tiles/", async (page) => {
      await expectText(page.locator(count), "60 tiles");
      assert.equal((await tilesOn(page)).length, 12);
      await button(page, "Show more").click();
      await until("no 24 tiles", async () => (await tilesOn(page)).length === 24);
      const finish = page.getByRole("checkbox", { name: /matt/i }).first();
      await finish.check();
      await until("the count stays", async () => (await page.locator(count).textContent())?.trim() !== "60 tiles");
      const found = await page.locator(count).textContent();
      assert.match(page.url(), /finish=matt/);
      await page.goto(page.url());
      await expectText(page.locator(count), found?.trim() ?? "");
      assert.equal(await page.getByRole("checkbox", { name: /matt/i }).first().isChecked(), true);
      await page.getByRole("checkbox", { name: /gloss/i }).first().check();
      await until("the address stays", async () => /gloss/.test(page.url()));
      await page.goBack();
      await expectText(page.locator(count), found?.trim() ?? "");
      assert.equal(await page.getByRole("checkbox", { name: /gloss/i }).first().isChecked(), false);
      await button(page, "Clear all").click();
      await expectText(page.locator(count), "60 tiles");
      await field(page, "Search tiles").fill("zzzz");
      await expectText(page.locator(count), "0 tiles");
    });
    await visit("a link with a choice", "/tiles/?finish=matt&sort=name", async (page) => {
      const sort = field(page, "Sort");
      assert.equal((await sort.locator("option:checked").textContent())?.trim(), "Name");
      assert.equal(await page.getByRole("checkbox", { name: /matt/i }).first().isChecked(), true);
    });
    await visit("all tiles without script", "/tiles/", async (page) => {
      const links = await page.locator('main a[href^="/tiles/"]').evaluateAll((all) => new Set(all.map((link) => link.getAttribute("href"))).size);
      assert.ok(links >= 60, `${links} tiles`);
      assert.match((await page.locator("main").textContent()) ?? "", /€\d/);
    }, { javaScriptEnabled: false });
    await visit("the currency", "/tiles/", async (page) => {
      const [first = ""] = await tilesOn(page);
      await page.goto(first);
      await field(page, "Currency").selectOption("GBP");
      await until("no pounds", async () => /£\d/.test((await page.locator("main").innerText()) ?? ""));
      assert.doesNotMatch(await page.locator("main").innerText(), /€\d/);
      await page.goto("/basket/");
      assert.equal(await field(page, "Currency").inputValue(), "GBP");
    });

    const fill = async (page: Page, which: number): Promise<string> => {
      await page.goto("/tiles/");
      const path = (await tilesOn(page))[which] ?? "";
      await page.goto(path);
      const name = ((await page.locator("h1").first().textContent()) ?? "").trim();
      const add = button(page, "Add to basket");
      for (const size of await page.getByRole("button", { name: /\d+ ?[x×] ?\d+/ }).or(page.getByRole("radio", { name: /\d+ ?[x×] ?\d+/ })).all()) {
        await size.click();
        await page.waitForTimeout(150);
        if (await add.isEnabled()) break;
      }
      await field(page, "Number of tiles").fill("3");
      await field(page, "Number of tiles").blur();
      await add.click();
      return name;
    };
    await visit("the basket", "/", async (page) => {
      await fill(page, 0);
      await page.getByText(/^Added /).first().waitFor();
      await expectText(page.locator("#basket-count"), /3/);
      const other = await page.context().newPage();
      await other.goto("/basket/");
      await expectText(other.locator("#basket-count"), /3/);
      const total = other.locator("#basket-total");
      await expectText(total, /€\d/);
      const before = cents(await total.textContent());
      await other.getByRole("button", { name: /^Remove / }).first().click();
      await expectText(page.locator("#basket-count"), /^\s*0?\s*$/);
      await button(other, "Undo").click();
      await until("the line does not come back", async () => cents(await total.textContent()) === before);
      await expectText(page.locator("#basket-count"), /3/);
      const opener = page.getByRole("button", { name: /Basket/ }).first();
      await opener.click();
      const dialog = page.getByRole("dialog");
      await dialog.waitFor();
      assert.equal(await dialog.evaluate((box) => box.contains(box.ownerDocument.activeElement)), true, "the focus is not in the drawer");
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden" });
      assert.equal(await opener.evaluate((element) => element === element.ownerDocument.activeElement), true, "the focus does not go back");
    });
    await visit("a basket of the previous site", "/tiles/", async (page) => {
      const sold = new Set((await tilesOn(page)).map((path) => (path.split("/")[2] ?? "").toLowerCase()));
      const numbers = records(await (await page.request.get("/products.json")).json()).flatMap((record) => {
        const number = Object.values(record).map(String).find((value) => sold.has(value.toLowerCase()));
        return number !== undefined && JSON.stringify(record).includes("15x15") ? [number] : [];
      });
      const seen: (string | null)[] = [];
      for (const number of numbers.slice(0, 4)) {
        await page.evaluate((value) => localStorage.setItem("tessel-basket", value), JSON.stringify([1, { items: { [number]: 2, "NOT-SOLD": 1 } }]));
        await page.goto("/basket/");
        await page.waitForTimeout(300);
        seen.push(await page.locator("#basket-count").textContent());
        if (/2/.test(seen.at(-1) ?? "")) return;
      }
      throw new Error(`the counts are ${seen.join(", ")} for ${numbers.slice(0, 4).join(", ")}`);
    });
    await visit("the order form", "/", async (page) => {
      await fill(page, 1);
      await page.goto("/basket/");
      await field(page, "Country").selectOption({ label: "Netherlands" });
      const code = field(page, "Post code");
      await code.fill("12");
      const main = page.locator("main");
      const typing = await main.innerText();
      await code.blur();
      await until("a wrong post code is not reported", async () => (await main.innerText()) !== typing || (await code.getAttribute("aria-invalid")) === "true");
      await code.fill("1234 AB");
      await code.blur();
      await until("a right post code is refused", async () => (await code.getAttribute("aria-invalid")) !== "true");
      for (const [label, value] of [["Name", "Ada"], ["Email", "ada@example.com"], ["Street", "Kade 1"]] as const) await field(page, label).fill(value);
      let sent = "";
      await page.route("https://api.tessel.example/**", (route) => {
        sent = route.request().postData() ?? sent;
        return route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, json: {} });
      });
      await button(page, "Order").click();
      await until("nothing is sent", async () => /1234 AB/.test(sent));
    });
    await visit("saved tiles", "/tiles/", async (page) => {
      const saves = page.getByRole("button", { name: /^Save / });
      await saves.nth(0).click();
      await page.getByRole("button", { name: /^Save / }).locator("visible=true").nth(1).click();
      await page.goto("/saved/");
      await until("not two saved tiles", async () => (await tilesOn(page)).length === 2);
      const [one, two] = await tilesOn(page);
      await page.getByRole("button", { name: /^Move .* later$/ }).first().click();
      await until("the order stays", async () => (await tilesOn(page)).join() === [two, one].join());
    });
    await visit("the pictures of a tile", "/tiles/", async (page) => {
      await page.goto((await tilesOn(page))[0] ?? "");
      await page.locator("main button img, main a img").first().click();
      const dialog = page.getByRole("dialog");
      if (!(await dialog.isVisible())) await page.locator("main button:has(img)").last().click();
      await dialog.waitFor();
      const shown = (): Promise<string | null> => dialog.locator("img:visible").first().getAttribute("src");
      const before = await shown();
      await page.keyboard.press("ArrowRight");
      await until("the arrow key does nothing", async () => (await shown()) !== before);
      await page.keyboard.press("Escape");
    });
    await visit("tiles looked at", "/tiles/", async (page) => {
      const seen = (await tilesOn(page)).slice(0, 2);
      for (const path of seen) await page.goto(path);
      await page.goto("/");
      await until("the tiles looked at are not on the home page", async () => {
        const now = await tilesOn(page);
        return seen.every((path) => now.includes(path));
      });
    });
    await visit("an old address", "/shop/", (page) => page.waitForURL("**/tiles/"));
    await visit("the size of the scripts", "/", async (page) => {
      const [tile = ""] = htmlFiles(dist).filter((name) => /^tiles\/[^/]+\/index/.test(name));
      for (const path of ["/", "/tiles/", "/basket/", "/saved/", "/compare/", `/${tile.replace("index.html", "")}`]) {
        const size = await scriptSize(await page.context().newPage(), path);
        assert.ok(size <= 15 * 1024, `${path} has ${size} bytes`);
      }
    });
  });
}
