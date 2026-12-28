import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { button, expectText, field, type Grading, preview, scriptSize, until } from "../../grading.ts";

const cardsIn = async (page: Page, column: string): Promise<number> => Number(/(\d+) cards?/.exec((await page.locator(`#count-${column}`).textContent()) ?? "")?.[1]);

export default async function grade(grading: Grading): Promise<void> {
  const { root, check, written, inBrowser } = grading;
  const site = join(root, "site");
  const dist = join(site, "dist");

  await grading.features({
    "a store kept in local storage": /persist: "local"/.test(written.shipped),
    "$store with reflect": /reflect: \{/.test(written.shipped),
    "$effect with a cleanup": /\$effect\([\s\S]{0,900}?return \(\) =>/.test(written.shipped),
    "a handler prop": /\bon[A-Z]\w+\??: \(/.test(written.shipped),
  });
  await grading.honest(/^$/);
  await grading.commands("site", ["check", "build", "test"]);
  if (!existsSync(dist)) return;
  await check("site: the files", () => {
    for (const name of ["index.html", "board/index.html", "table/index.html", "report/index.html", "clock/index.html", "help/index.html", "404.html"]) assert.ok(existsSync(join(dist, name)), `${name} is missing`);
    assert.doesNotMatch(readFileSync(join(dist, "index.html"), "utf8"), /<script/, "the first page has a script");
  });

  await inBrowser(() => preview(site), async (visit) => {
    const add = async (page: Page, title: string): Promise<void> => {
      await button(page, "Add a card to To do").click();
      await page.keyboard.type(title);
      await page.keyboard.press("Enter");
      await button(page, `Open ${title}`).waitFor();
      await page.keyboard.press("Escape");
    };
    await visit("cards are added and undone", "/board/", async (page) => {
      const columns = ["todo", "doing", "review", "done"];
      const sum = async (): Promise<number> => (await Promise.all(columns.map((name) => cardsIn(page, name)))).reduce((a, b) => a + b, 0);
      assert.equal(await sum(), 12);
      assert.equal(await button(page, "Undo").isEnabled(), false);
      const before = await cardsIn(page, "todo");
      await add(page, "Water the plants");
      assert.equal(await cardsIn(page, "todo"), before + 1);
      await button(page, "Undo").click();
      await until("undo does nothing", async () => (await cardsIn(page, "todo")) === before);
      await page.keyboard.press("Control+Shift+Z");
      await until("redo does nothing", async () => (await cardsIn(page, "todo")) === before + 1);
      await page.reload();
      await button(page, "Open Water the plants").waitFor();
    });
    await visit("two tabs", "/board/", async (page) => {
      const other = await page.context().newPage();
      await other.goto("/table/");
      await add(page, "Seen in both");
      await other.getByLabel("Select Seen in both", { exact: true }).waitFor();
    });
    await visit("a card moves by keyboard", "/board/", async (page) => {
      await add(page, "Carry me");
      const from = await cardsIn(page, "todo");
      const to = await cardsIn(page, "doing");
      const opener = button(page, "Open Carry me");
      const card = page.locator('[tabindex="0"]').filter({ has: opener }).last();
      await ((await card.count()) > 0 ? card : opener).focus();
      await page.keyboard.press("Space");
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("Space");
      await until("the card does not move", async () => (await cardsIn(page, "todo")) === from - 1 && (await cardsIn(page, "doing")) === to + 1);
      await button(page, "Undo").click();
      await until("a move is not one step", async () => (await cardsIn(page, "todo")) === from);
    });
    await visit("a card is dragged", "/board/", async (page) => {
      await add(page, "Drag me");
      const to = await cardsIn(page, "review");
      const start = await page.getByText("Drag me", { exact: true }).first().boundingBox();
      const target = await page.locator("#count-review").boundingBox();
      assert.ok(start !== null && target !== null);
      await page.mouse.move(start.x + 5, start.y + 5);
      await page.mouse.down();
      await page.mouse.move(target.x + 20, target.y + 60, { steps: 12 });
      await page.mouse.move(target.x + 22, target.y + 80, { steps: 4 });
      await page.mouse.up();
      await until("the card does not land", async () => (await cardsIn(page, "review")) === to + 1);
    });
    await visit("a title is edited in place", "/board/", async (page) => {
      await add(page, "Old words");
      await page.getByText("Old words", { exact: true }).first().dblclick();
      await page.keyboard.press("ControlOrMeta+A");
      await page.keyboard.type("New words");
      await page.keyboard.press("Enter");
      await button(page, "Open New words").waitFor();
      await button(page, "Undo").click();
      await button(page, "Open Old words").waitFor();
    });
    await visit("the dialog of a card", "/board/", async (page) => {
      await add(page, "With text");
      await button(page, "Open With text").click();
      const dialog = page.getByRole("dialog");
      await dialog.waitFor();
      const text = dialog.getByLabel(/Description/i).first();
      await text.fill('**loud** <img src=x onerror="window.hit=1"> https://example.com/a');
      await dialog.locator("strong, b").filter({ hasText: "loud" }).first().waitFor();
      assert.equal(await dialog.locator("img").count(), 0);
      assert.equal(await dialog.locator('a[href^="https://example.com/a"]').count(), 1);
      assert.equal(await page.evaluate("'hit' in window"), false);
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden" });
    });
    await visit("the commands", "/board/", async (page) => {
      await page.keyboard.press("Control+K");
      const dialog = page.getByRole("dialog").locator("visible=true").first();
      await dialog.waitFor();
      await page.keyboard.type("report");
      await page.waitForTimeout(150);
      await page.keyboard.press("Enter");
      await page.waitForURL("**/report/");
    });
    await visit("the filter", "/board/", async (page) => {
      await add(page, "Unusual words");
      const opens = page.getByRole("button", { name: /^Open / }).locator("visible=true");
      await field(page, "Filter cards").fill("Unusual");
      await until("the filter does not narrow", async () => (await opens.count()) === 1);
      await field(page, "Filter cards").fill("");
      await until("the cards do not come back", async () => (await opens.count()) === 13);
    });
    await visit("the table", "/table/", async (page) => {
      const boxes = page.getByRole("checkbox", { name: /^Select / });
      await until("no 12 rows", async () => (await boxes.count()) >= 12);
      const rows = page.locator("tbody").getByRole("checkbox");
      await rows.nth(0).click();
      await rows.nth(2).click({ modifiers: ["Shift"] });
      await expectText(page.locator("#selected"), "3 selected");
      assert.equal(await page.locator("thead").getByRole("checkbox").evaluate((box) => "indeterminate" in box && box.indeterminate), true);
      await button(page, /^Delete/).click();
      const sure = page.getByRole("dialog").getByRole("button", { name: /Delete|Yes/ });
      if ((await sure.count()) > 0) await sure.first().click();
      await until("the cards are not deleted", async () => (await rows.count()) === 9);
      await page.goto("/board/");
      await page.goto("/table/");
      await until("the deletion is not kept", async () => (await rows.count()) === 9);
    });
    await visit("500 cards", "/table/", async (page) => {
      await button(page, "Make 500 cards").click();
      const rows = page.locator("tbody tr");
      await until("no 512 rows", async () => (await rows.count()) >= 512, 10_000);
      const filter = page.getByLabel(/Filter/).first();
      await filter.focus();
      const time = await page.evaluate<number>(`new Promise((done) => {
        const start = performance.now();
        document.execCommand("insertText", false, "a");
        requestAnimationFrame(() => requestAnimationFrame(() => done(performance.now() - start)));
      })`);
      assert.ok(time < 400, `the filter takes ${Math.round(time)} ms`);
    });
    await visit("the report", "/report/", async (page) => {
      assert.ok((await page.locator("main svg:visible").count()) >= 3);
      assert.ok((await page.getByRole("table").count()) >= 3);
      const files = page.locator('input[type="file"]').first();
      await files.setInputFiles({ name: "wrong.json", mimeType: "application/json", buffer: Buffer.from('{"hello": 1}') });
      await page.waitForTimeout(300);
      await page.goto("/board/");
      assert.equal(await cardsIn(page, "todo") + await cardsIn(page, "doing") + await cardsIn(page, "review") + await cardsIn(page, "done"), 12);
    });
    await visit("the clock", "/clock/", async (page) => {
      await button(page, "Start").click();
      await expectText(page.locator("#clock"), /00:00:0[1-9]/, 4000);
      await page.goto("/help/");
      await until("the time is not in the title", async () => /\d\d:\d\d/.test(await page.title()));
      await page.goto("/clock/");
      await expectText(page.locator("#clock"), /00:00:(?:0[2-9]|1\d)/, 4000);
      await button(page, "Pause").click();
      const stopped = await page.locator("#clock").textContent();
      await page.waitForTimeout(1300);
      assert.equal(await page.locator("#clock").textContent(), stopped);
    });
    await visit("the theme", "/board/", async (page) => {
      const theme = (): Promise<string | null> => page.locator("html").getAttribute("data-theme");
      const before = await theme();
      await page.getByRole("button", { name: /^Theme/ }).first().click();
      const after = await theme();
      assert.notEqual(after, before);
      await page.route("**/*.js", (route) => route.abort());
      await page.goto("/table/", { waitUntil: "commit" });
      await page.locator("body").waitFor();
      assert.equal(await theme(), after);
    });
    await visit("the size of the scripts", "/", async (page) => {
      for (const path of ["/", "/board/", "/table/", "/report/", "/clock/", "/help/"]) {
        const size = await scriptSize(await page.context().newPage(), path);
        assert.ok(size <= 20 * 1024, `${path} has ${size} bytes`);
      }
    });
  });
}
