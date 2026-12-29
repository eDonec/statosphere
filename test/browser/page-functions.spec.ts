import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { early, earlyPage, page as index, parts, shapes, shapesPage } from "../helpers/page-functions.ts";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

for (const kind of ["build", "dev"] as const) {
  test.describe(`a function that a page gives to a component, in a ${kind}`, () => {
    const site = `page-functions-${kind}-${process.pid}`;
    let server: StaticServer | undefined;
    let dev: DevProject | undefined;
    const errors: string[] = [];

    test.beforeAll(async () => {
      const root = writeSite(site, { ...devFiles, "src/parts.tsx": parts, "src/pages/index.tsx": index, "src/pages/shapes.tsx": shapesPage, "src/early.tsx": early, "src/pages/early.tsx": earlyPage });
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
    test.beforeEach(async ({ page }) => {
      errors.length = 0;
      page.on("pageerror", ({ message }) => {
        if (!message.endsWith("/_stato/events due to access control checks.")) errors.push(message);
      });
      await page.goto(server?.url ?? dev?.url ?? "");
    });
    test.afterEach(() => expect(errors).toEqual([]));

    const press = (page: Page, name: string): Promise<void> => page.getByRole("button", { name, exact: true }).click();
    const options = (page: Page, at: number) => page.getByRole("listbox").nth(at).getByRole("option");

    test("a row that the browser makes calls it, with what the page has around it", async ({ page }) => {
      await expect(options(page, 0)).toHaveText(["- United States", "- Canada"]);
      await press(page, "rows");
      await expect(options(page, 0)).toHaveText(["- Canada", "- France"]);
    });

    test("a function of the module, and rows that move", async ({ page }) => {
      await press(page, "named");
      await expect(options(page, 1)).toHaveText(["Canada", "United States"]);
    });

    test("through a prop, passed on, and not given", async ({ page }) => {
      const texts = page.locator(".props .direct");
      await expect(texts).toHaveText(["UNITED STATES", "US", "United States"]);
      await press(page, "props");
      await expect(texts).toHaveText(["FRANCE", "FR", "France"]);
    });

    test("in a control, a row and a side that are written before anything of the page changes", async ({ page }) => {
      await page.goto(new URL("/early/", server?.url ?? dev?.url).href);
      await expect(page.getByLabel("control")).toHaveValue("a1");
      for (const place of ["main > .rows", ".handed"]) {
        await page.locator(place).getByRole("button", { name: "Add" }).click();
        expect(await page.locator(`${place} li`).evaluateAll((rows) => rows.map((row) => row.title))).toEqual(["a1", "a2"]);
      }
      for (const place of ["main > .side", ".spread"]) {
        await page.locator(place).getByRole("button", { name: "Turn" }).click();
        await expect(page.locator(`${place} b`)).toHaveAttribute("title", "a3");
      }
      await page.locator(".listed").getByRole("button", { name: "Add" }).click();
      await expect(page.locator(".listed u")).toHaveText(["a4", "a4"]);
      await press(page, "Mark");
      await expect(page.locator(".listed u")).toHaveText(["ab4", "ab4"]);
      await expect(page.locator(".beside u")).toHaveText("ab4");
      await page.locator(".beside").getByRole("button", { name: "Say" }).click();
      await expect(page.locator(".beside q")).toHaveText("ab5");
      await expect(page.getByLabel("control")).toHaveValue("ab1");
      expect(await page.locator("ul li").evaluateAll((rows) => rows.map((row) => row.title))).toEqual(["ab1", "ab2", "ab1", "ab2"]);
      for (const place of ["main > .side", ".spread"]) await expect(page.locator(`${place} b`)).toHaveAttribute("title", "ab3");
    });

    test("through a function of the component, in a text, a row, a control and a side", async ({ page }) => {
      await page.goto(new URL("/early/", server?.url ?? dev?.url).href);
      const holds = async (mark: string, helped: string[], lines: string[]): Promise<void> => {
        await expect(page.locator(".helped")).toHaveText(helped);
        expect(await page.locator(".helped").evaluateAll((all) => all.map((one) => one.title))).toEqual(helped);
        await expect(page.getByLabel("label")).toHaveValue(`${mark}7`);
        expect(await page.locator(".lines dt").evaluateAll((all) => all.map((one) => one.title))).toEqual(lines);
      };
      await holds("a", ["a6", "a16"], ["a7"]);
      await press(page, "Help");
      await press(page, "More");
      await holds("a", ["a6", "a16", "a26"], ["a7", "a7"]);
      await expect(page.locator(".lines em")).toHaveText("a7");
      await press(page, "Mark");
      await holds("ab", ["ab6", "ab16", "ab26"], ["ab7", "ab7"]);
      await expect(page.locator(".lines em")).toHaveText("ab7");
    });

    test("in rows, through a component whose child calls it in a text and in a handler", async ({ page }) => {
      await page.goto(new URL("/early/", server?.url ?? dev?.url).href);
      const holds = async (texts: string[]): Promise<void> => {
        await expect(page.locator(".passed u")).toHaveText(texts.map((text) => `${text}3`));
        for (const button of await page.locator(".passed ol button").all()) await button.click();
        await expect(page.locator(".passed q")).toHaveText(texts.map((text) => `${text}2`));
      };
      await holds(["a", "a", "xa"]);
      await press(page, "Longer");
      await holds(["a", "a", "xa", "a", "a", "ya"]);
      await press(page, "Mark");
      await holds(["ab", "ab", "xab", "ab", "ab", "yab"]);
      await press(page, "Rename");
      await holds(["ab", "ab", "xzab", "ab", "ab", "yzab"]);
    });

    test("where one use gives `null`, beside other values", async ({ page }) => {
      await page.goto(new URL("/early/", server?.url ?? dev?.url).href);
      await press(page, "Mark");
      for (const button of await page.locator(".maybe button").all()) await button.click();
      await expect(page.locator(".maybe output")).toHaveText(["ab8,x!,8", "null,y!,9"]);
    });

    test("a function that reads a prop of the component that gives it", async ({ page }) => {
      await page.goto(new URL("/early/", server?.url ?? dev?.url).href);
      for (const said of ["a9", "ab9"]) {
        await page.locator(".later button").click();
        await expect(page.locator(".later q")).toHaveText(said);
        await press(page, "Mark");
      }
    });

    test("in a handler", async ({ page }) => {
      await page.locator(".told").click();
      await expect(page.locator(".told")).toHaveText("Canada");
      await page.locator(".inside button").click();
      await expect(page.locator(".inside button")).toHaveText("Canada!");
      await page.locator(".lent button").click();
      await expect(page.locator(".lent button")).toHaveText("Canada?");
      await expect(page.locator(".lent [role=option], .lent .direct")).toHaveText(["Canada", "United States"]);
      await page.locator(".outside button").click();
      await expect(page.locator(".outside button")).toHaveText("none");
    });

    test("every shape shows after a click what the build would show", async ({ page }) => {
      await page.goto(new URL("shapes/", server?.url ?? dev?.url).href);
      for (const [at, { name, texts, later }] of shapes.entries()) {
        const found = page.locator(".shape").nth(at).locator(".direct, [role=option]").filter({ visible: true });
        await expect(found, name).toHaveText([...texts]);
        await press(page, name);
        await expect(found, name).toHaveText([...later]);
      }
    });
  });
}
