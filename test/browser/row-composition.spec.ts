import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { chat, log } from "../helpers/row-composition.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const page = (name: string): string => `import { ${name} } from "../components/chat.tsx";\nexport default function Page() {\n  return <main><${name} /></main>;\n}\n`;

const files: Readonly<Record<string, string>> = {
  ...devFiles,
  "src/log.ts": log,
  "src/components/chat.tsx": chat,
  "src/pages/index.tsx": page("Chat"),
  "src/pages/thread.tsx": page("Thread"),
  "src/pages/nested.tsx": page("Nested"),
  "src/pages/tags.tsx": page("Tags"),
  "src/pages/passed.tsx": page("Passed"),
};

const logged = (page: Page): Promise<string[]> => page.evaluate("globalThis.log ?? []");

for (const kind of ["build", "dev"] as const) {
  test.describe(`rows made of components, in a ${kind}`, () => {
    const site = `row-composition-${kind}-${process.pid}`;
    let server: StaticServer | undefined;
    let dev: DevProject | undefined;
    const errors: string[] = [];

    test.beforeAll(async () => {
      const root = writeSite(site, files);
      if (kind === "dev") dev = await openDev(root);
      else {
        const result = await build({ root });
        if (!result.ok) throw new Error(result.diagnostics.map(({ message }) => message).join("\n"));
        server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
      }
    });
    test.afterAll(async () => {
      await dev?.close();
      await server?.close();
      removeSite(site);
    });
    test.beforeEach(({ page }) => {
      errors.length = 0;
      page.on("pageerror", ({ message }) => errors.push(message));
      page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
    });
    test.afterEach(() => expect(errors).toEqual([]));

    const open = (page: Page, path: string): Promise<unknown> => page.goto(new URL(path, server?.url ?? dev?.url).href);

    test("a row is a component with children, and follows its item", async ({ page }) => {
      await open(page, "/");
      const rows = page.locator(".bubbles > .bubble");
      await expect(rows).toHaveText(["Hello", "Hi"]);
      await page.locator(".add").click();
      await expect(rows).toHaveText(["Hello", "Hi", "New 1"]);
      await expect(rows.nth(2)).toHaveAttribute("data-align", "end");
      await page.locator(".swap").click();
      await expect(rows).toHaveText(["Hello!", "Hi!", "New 1!"]);
      await expect(rows.nth(0)).toHaveAttribute("data-align", "start");
      await expect(rows.nth(2)).toHaveAttribute("data-align", "start");
      await expect(page.locator(".inner").nth(2)).toHaveAttribute("class", "bubble inner");
    });

    test("a component with a condition, state and a handler prop keeps its state and focus by key", async ({ page }) => {
      await open(page, "/");
      const cards = page.locator(".card");
      await page.locator(".add").click();
      await cards.nth(2).locator(".fold").click();
      await cards.nth(2).locator("input").fill("kept");
      await expect(cards.nth(2).locator("i")).toHaveText("you");
      await page.locator(".turn").dispatchEvent("click");
      await expect(cards.nth(0).locator("input")).toHaveValue("kept");
      await expect(cards.nth(0).locator("input")).toBeFocused();
      await page.locator(".swap").click();
      await expect(cards.nth(0).locator("b")).toHaveText("model");
      await expect(cards.nth(0).locator("input")).toHaveValue("kept");
      await cards.nth(1).locator(".remove").click();
      await expect(cards.locator(".bubble")).toHaveText(["New 1!", "Hello!"]);
      await expect(cards.nth(0).locator("input")).toHaveValue("kept");
      await expect(cards.nth(1).locator("input")).toHaveCount(0);
    });

    test("a component with a `$ref` works in its row, and its effect ends with the row", async ({ page }) => {
      await open(page, "/");
      const rows = page.locator(".markdown");
      await expect(rows).toHaveText(["Hello", "Hi"]);
      await page.locator(".add").click();
      await expect(rows).toHaveText(["Hello", "Hi", "New 1"]);
      await page.evaluate("globalThis.log.length = 0");
      await page.locator(".turn").click();
      expect(await logged(page)).toEqual([]);
      await page.locator(".first").click();
      await expect(rows).toHaveText(["Hi", "Hello"]);
      expect(await logged(page)).toEqual(["end New 1"]);
      await page.locator(".swap").click();
      await expect(rows).toHaveText(["Hi!", "Hello!"]);
      expect((await logged(page)).slice(1).sort()).toEqual(["end Hello!", "end Hi!", "start Hello!", "start Hi!"]);
    });

    test("`$id` is one id for each row, and `$client` runs in each", async ({ page }) => {
      await open(page, "/");
      await page.locator(".add").click();
      await page.locator(".add").click();
      await expect(page.locator(".clock")).toHaveText(["a", "b", "n1", "n2"]);
      const ids = await page.locator(".field input").evaluateAll((all) => all.map(({ id }) => id));
      expect(new Set(ids).size).toBe(4);
      expect(await page.locator(".field label").evaluateAll((all) => all.map((label) => label.getAttribute("for")))).toEqual(ids);
    });

    test("a row holds a list, whose rows keep what they hold", async ({ page }) => {
      await open(page, "/thread/");
      await page.locator(".load").click();
      const rows = page.locator("article");
      await rows.nth(0).getByLabel("p2").fill("typed");
      await rows.nth(0).locator(".flip").click();
      await expect(rows.nth(0).locator("li button")).toHaveText(["two", "one"]);
      await expect(rows.nth(0).getByLabel("p2")).toHaveValue("typed");
      await expect(rows.nth(0).locator("div > *").first()).toHaveText("two");
      await rows.nth(1).locator(".more").click();
      await expect(rows.nth(1).locator("li .bubble")).toHaveText(["three", "more"]);
      await page.locator(".turn").click();
      await expect(rows.locator("h3")).toHaveText(["m2", "m1"]);
      await expect(rows.nth(1).getByLabel("p2")).toHaveValue("typed");
      await rows.nth(1).locator("li button").nth(1).click();
      await expect(page.locator("output")).toHaveText("1:m1:p1");
      await page.locator(".new").click();
      await rows.nth(2).locator(".more").click();
      await expect(rows.nth(2).locator("li .bubble")).toHaveText(["new", "more"]);
      await rows.nth(2).locator("li button").nth(1).click();
      await expect(page.locator("output")).toHaveText("2:m3:p2");
    });

    test("a list in a row that the build wrote starts from its rows", async ({ page }) => {
      await open(page, "/tags/");
      const groups = page.locator(".tags li");
      await groups.nth(0).locator(".hit").nth(1).click();
      await expect(groups.nth(0).locator(".hit")).toHaveText(["x 0", "y 1"]);
      await groups.nth(1).locator(".push").click();
      await expect(groups.nth(1).locator(".hit")).toHaveText(["x 0", "z1 0"]);
      await expect(groups.nth(1).locator(".bubble")).toHaveText("x,z1");
      await expect(groups.nth(1).locator("em")).toHaveCount(0);
      await page.locator(".new").click();
      await groups.nth(2).locator(".push").click();
      await expect(groups.nth(2).locator(".bubble")).toHaveAttribute("data-align", "g3");
      await groups.nth(0).locator(".take").nth(0).click();
      await expect(page.locator("output")).toHaveText("x");
      await expect(groups.locator(".hit")).toHaveText(["y 1", "z1 0", "q 0", "z1 0"]);
    });

    test("a row is one of two elements, and its item chooses", async ({ page }) => {
      await open(page, "/thread/");
      await page.locator(".load").click();
      const first = page.locator("article").nth(0);
      const names = () => first.locator("div > :is(p, pre)").evaluateAll((all) => all.map((element) => `${element.localName} ${element.textContent}`));
      expect(await names()).toEqual(["p one", "pre two"]);
      await first.locator(".kind").click();
      expect(await names()).toEqual(["pre one", "p two"]);
      await first.locator(".more").click();
      expect(await names()).toEqual(["pre one", "p two", "p more"]);
    });

    test("the props of the component that has the list reach its rows, also through a rest of them", async ({ page }) => {
      await open(page, "/passed/");
      const rows = page.locator("section .bubble");
      const props = () => rows.evaluateAll((all) => all.map((row) => `${row.getAttribute("title")} ${row.getAttribute("data-align")}`));
      await page.locator(".step").click();
      expect(await props()).toEqual(["at 1 end", "at 1 end"]);
      await page.locator(".add").click();
      await expect.poll(props).toEqual(["at 1 end", "at 1 end", "at 1 end"]);
      await page.locator(".step").click();
      expect(await props()).toEqual(["at 2 start", "at 2 start", "at 2 start"]);
      await expect(rows).toHaveText(["a", "b", "c"]);
    });

    test("handlers of one event nest in a row and around it", async ({ page }) => {
      await open(page, "/nested/");
      const said = page.locator("output");
      await page.locator(".bubble").nth(1).click();
      await expect(said).toHaveText("button-b row-b box");
      await page.locator(".stop").nth(0).click();
      await expect(said).toHaveText("button-b row-b box stop-a");
      await page.locator(".add").click();
      await page.locator("li .bubble").nth(2).click();
      await expect(said).toHaveText("button-b row-b box stop-a box button-c row-c box");
      await page.locator(".tick").nth(2).click();
      await expect(page.locator(".tick")).toHaveText(["0", "0", "1"]);
      await expect(said).toContainText("button-c row-c box row-c box");
      await page.locator(".count").nth(0).click();
      await expect(page.locator(".count")).toHaveText(["1", "0", "0"]);
      await expect(said).toContainText("heard-a row-a box");
      await page.locator(".focus").nth(2).focus();
      await expect(said).toContainText("focus-c");
    });

    if (kind === "dev") {
      test("an edit of a component in a row reaches the rows, and their state stays", async ({ page }) => {
        await open(page, "/");
        await page.locator(".add").click();
        await page.locator(".card .fold").nth(0).click();
        await dev?.after(() => dev?.edit("src/components/chat.tsx", "<b>model</b>", "<b>robot</b>"));
        await expect(page.locator(".card b")).toHaveText(["robot"]);
        await expect(page.locator(".card .fold").nth(0)).toHaveAttribute("aria-expanded", "true");
        await page.locator(".add").click();
        await page.locator(".card .remove").last().click();
        await expect(page.locator(".card i")).toHaveText(["you", "you"]);
      });
    }
  });
}
