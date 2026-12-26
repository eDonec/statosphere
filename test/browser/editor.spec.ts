import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, type FrameLocator, type Page, test } from "@playwright/test";
import { type LibraryManifest, renderPage } from "../../dist/library/index.js";
import { repoRoot } from "../helpers/site.ts";
import { type Host, hostUrl, kitHosts, missingMessage } from "./hosts.ts";

const dist = join(repoRoot, "examples", "block-kit", "dist");

async function published(content: unknown): Promise<string> {
  const library = JSON.parse(readFileSync(join(dist, "stato-library.json"), "utf8")) as LibraryManifest;
  const { Page } = (await import(pathToFileURL(join(dist, "index.js")).href)) as { Page: (props: { content: unknown }) => unknown };
  return (await renderPage(library, Page, { content }, { assets: "/editor/_blocks/" })).html;
}

// Compares two `<main>` elements, the one of the canvas without what the editor put in it, whatever the order of their attributes.
const mains = (page: Page, html: string): Promise<[canvas: string, page: string]> =>
  page.evaluate(`(() => {
    const frame = document.querySelector("iframe").contentDocument;
    const clean = (main) => {
      for (const own of main.querySelectorAll('[data-editor], [data-h]:not([class])')) own.replaceWith(...own.childNodes);
      for (const hole of main.querySelectorAll("[data-h]")) hole.removeAttribute("data-h");
      for (const root of main.querySelectorAll("[data-enhanced]")) root.removeAttribute("data-enhanced");
      main.normalize();
      for (const element of main.querySelectorAll("*")) {
        const attributes = [...element.attributes].sort((a, b) => (a.name < b.name ? -1 : 1));
        for (const { name } of attributes) element.removeAttribute(name);
        for (const { name, value } of attributes) element.setAttribute(name, value);
      }
      return main.outerHTML;
    };
    const page = new DOMParser().parseFromString(${JSON.stringify(html)}, "text/html");
    return [clean(frame.querySelector("main").cloneNode(true)), clean(page.querySelector("main"))];
  })()`) as Promise<[string, string]>;

async function expectSame(page: Page): Promise<void> {
  const [canvas, wanted] = await mains(page, await published(await page.evaluate("globalThis.content()")));
  expect(canvas).toBe(wanted);
}

async function open(page: Page, host: Host): Promise<{ canvas: FrameLocator; problems: string[] }> {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && !message.text().includes("404")) problems.push(message.text());
  });
  await page.goto(new URL("editor/", hostUrl(host)).href);
  const canvas = page.frameLocator("iframe");
  await expect(canvas.locator("[data-c]")).toHaveCount(4);
  await expect(canvas.locator("[data-c]:not([data-enhanced])")).toHaveCount(0);
  return { canvas, problems };
}

const button = (page: Page, name: string) => page.getByRole("navigation").getByRole("button", { name, exact: true });

for (const host of kitHosts) {
  test.describe(`the editor of block-kit on ${host.name}`, () => {
    test.skip(() => hostUrl(host) === undefined, missingMessage(host));

    test("the canvas has the DOM, the styles and the behaviour of the published page", async ({ page }) => {
      const { canvas, problems } = await open(page, host);
      await expectSame(page);
      await expect(canvas.locator(".split")).toHaveCSS("display", "grid");
      const rye = canvas.getByRole("group", { name: "Loaves of rye" });
      await rye.getByRole("button", { name: "More" }).click();
      await expect(rye.locator("output")).toHaveText("2");
      await canvas.getByRole("button", { name: "Oven light" }).click();
      await expect(canvas.getByRole("button", { name: "Oven light" })).toHaveAttribute("aria-pressed", "true");
      await canvas.getByRole("link", { name: "Link to this page" }).click();
      await expect(canvas.locator("#top a")).toHaveText("Copied");
      expect(problems).toEqual([]);
    });

    test("typing in a hole keeps the caret, and the state of the blocks inside", async ({ page }) => {
      const { canvas, problems } = await open(page, host);
      const buns = canvas.getByRole("group", { name: "Buns" });
      await buns.getByRole("button", { name: "More" }).click();
      const title = canvas.locator("article h3 [data-editor=text]").nth(1);
      await title.click();
      await page.keyboard.press("Home");
      await page.keyboard.type("Hot ");
      await expect(title).toHaveText("Hot Buns");
      await button(page, "Theme").evaluate((theme) => (theme as unknown as { click(): void }).click());
      await expect(canvas.locator(".card-dark")).toHaveCount(2);
      await page.keyboard.type("and sweet ");
      await expect(title).toHaveText("Hot and sweet Buns");
      await expect(buns.locator("output")).toHaveText("1");
      expect(problems).toEqual([]);
    });

    test("props, moves, a removal and undo each leave the DOM of the published page, and nothing removed runs on", async ({ page }) => {
      const { canvas, problems } = await open(page, host);
      const buns = canvas.getByRole("group", { name: "Buns" });
      await buns.getByRole("button", { name: "More" }).click();
      await expectSameButFor(page, canvas);
      await canvas.getByRole("group", { name: "Loaves of rye" }).locator("output").click();
      await page.getByRole("spinbutton", { name: "start" }).fill("2");
      await expect(canvas.getByRole("group", { name: "Loaves of rye" }).locator("output")).toHaveText("2");
      await expect(buns.locator("output")).toHaveText("1");

      await canvas.getByText("Baked at").click();
      await button(page, "Down").click();
      await expect(canvas.locator("#rye")).toHaveText(/Less\s*2\s*More.*Baked/s);
      await expect(canvas.locator("[data-c]:not([data-enhanced])")).toHaveCount(0);
      await expectSameButFor(page, canvas);

      await canvas.getByRole("button", { name: "Oven light" }).click();
      await button(page, "Up").click();
      await expect(canvas.locator("main > [data-editor=block]").nth(1).getByRole("button", { name: "Oven light" })).toHaveAttribute("aria-pressed", "true");

      await canvas.locator("section[aria-label=Order]").evaluate((section) => {
        (section as unknown as { dispatchEvent(event: unknown): void }).dispatchEvent(new (globalThis as unknown as { PointerEvent: new (type: string, init: object) => unknown }).PointerEvent("pointerdown", { bubbles: true }));
      });
      const old = await buns.getByRole("button", { name: "More" }).elementHandle();
      await button(page, "Remove").click();
      await expect(canvas.locator("article")).toHaveCount(0);
      expect(await old?.evaluate((more) => { const own = more as unknown as { click(): void; parentElement: { textContent: string } }; own.click(); return own.parentElement.textContent; })).toBe("Less1More");

      await canvas.getByRole("button", { name: "Oven light" }).click();
      await expectSame(page);
      await canvas.getByRole("button", { name: "Oven light" }).click();

      await button(page, "Undo").click();
      await expect(canvas.locator("article")).toHaveCount(2);
      for (let left = 0; left < 3; left += 1) await button(page, "Undo").click();
      await expect(button(page, "Undo")).toBeDisabled();
      await expect(canvas.locator("[data-c]:not([data-enhanced])")).toHaveCount(0);
      await expect(canvas.getByRole("group", { name: "Loaves of rye" }).locator("output")).toHaveText("1");
      await canvas.getByRole("button", { name: "Oven light" }).click();
      await expect(canvas.getByRole("button", { name: "Oven light" })).toHaveAttribute("aria-pressed", "false");
      await expectSame(page);
      await buns.getByRole("button", { name: "More" }).click();
      await expect(buns.locator("output")).toHaveText("1");
      expect(problems).toEqual([]);
    });
  });
}

// The state of a block is its own, so the page is compared once the block is back where the page starts.
async function expectSameButFor(page: Page, canvas: FrameLocator): Promise<void> {
  const buns = canvas.getByRole("group", { name: "Buns" });
  await buns.getByRole("button", { name: "Less" }).click();
  await expectSame(page);
  await buns.getByRole("button", { name: "More" }).click();
}
