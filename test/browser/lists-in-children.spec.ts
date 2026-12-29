import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { lists } from "../helpers/lists-in-children.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const page = (name: string): string => `import { ${name} } from "../components/lists.tsx";\nexport default function Page() {\n  return <main><${name} /></main>;\n}\n`;

for (const kind of ["build", "dev"] as const) {
  test.describe(`lists in the children of components, in a ${kind}`, () => {
    const site = `lists-in-children-${kind}-${process.pid}`;
    let server: StaticServer | undefined;
    let dev: DevProject | undefined;
    const errors: string[] = [];

    test.beforeAll(async () => {
      const root = writeSite(site, {
        ...devFiles,
        "src/components/lists.tsx": lists,
        "src/pages/index.tsx": page("Emails"),
        "src/pages/direct.tsx": page("Direct"),
        "src/pages/copies.tsx": page("Copies"),
        "src/pages/projected.tsx": page("Projected"),
        "src/pages/held.tsx": page("Held"),
      });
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

    test("a list and the button that adds to it share the state of a component whose root is a component", async ({ page }) => {
      await open(page, "/");
      await page.locator(".add").click();
      await page.locator(".add").click();
      await expect(page.locator(".rows > p")).toHaveText(["1", "2", "3"]);
    });

    test("a list is the children of a component, stands in a prop, and in a branch inside and around one", async ({ page }) => {
      await open(page, "/direct/");
      const rows = page.locator(".body > .row .hit");
      await rows.nth(1).click();
      await page.locator(".add").click();
      await page.locator(".turn").click();
      await expect(rows).toHaveText(["n2 0", "b 1", "a 0"]);
      await expect(page.locator(".head > li")).toHaveText(["n2", "b", "a"]);
      await page.locator(".head > li").nth(0).click();
      await expect(page.locator("output")).toHaveText("n2");
      await expect(page.locator(".shown li")).toHaveText(["n2", "b", "a"]);
      await expect(page.locator(".held li")).toHaveText(["n2", "b", "first"]);
      await page.locator(".show").click();
      await expect(page.locator(".shown, .held li")).toHaveCount(0);
      await page.locator(".body .drop").nth(1).click();
      await page.locator(".show").click();
      await expect(rows).toHaveText(["n2 0", "a 0"]);
      await expect(page.locator(".shown li")).toHaveText(["n2", "a"]);
      await expect(page.locator(".held li")).toHaveText(["n2", "first"]);
    });

    test("a component that writes its children twice has two lists, and each keeps its own rows", async ({ page }) => {
      await open(page, "/copies/");
      await page.locator(".one .kept input").nth(1).fill("typed");
      await page.locator(".add").click();
      for (const copy of [".one", ".two"]) {
        await expect(page.locator(`${copy} .kept li`)).toHaveText(["n2", "a", "b"]);
        await expect(page.locator(`${copy} ol li`)).toHaveText(["n2", "a", "b"]);
        await expect(page.locator(`${copy} ol i`)).toHaveCount(1);
      }
      await expect(page.locator(".one .kept input").nth(2)).toHaveValue("typed");
      await expect(page.locator(".two .kept input").nth(2)).toHaveValue("");
      await page.locator(".open").click();
      await expect(page.locator("ol")).toHaveCount(0);
      await page.locator(".add").click();
      await page.locator(".open").click();
      for (const copy of [".one", ".two"]) await expect(page.locator(`${copy} ol li`)).toHaveText(["n3", "n2", "a", "b"]);
    });

    test("a list in a live component changes while that component hides it", async ({ page }) => {
      await open(page, "/copies/");
      await page.locator(".fold").click();
      await expect(page.locator(".live")).toHaveCount(0);
      await page.locator(".add").click();
      await page.locator(".fold").click();
      await expect(page.locator(".live li")).toHaveText(["n2", "a", "b"]);
    });

    test("a projection orders each copy, also where the root is a component", async ({ page }) => {
      await open(page, "/projected/");
      const names = (copy: string) => page.locator(`${copy} li`).filter({ visible: true });
      for (const copy of [".one", ".two"]) await expect(names(copy)).toHaveText(["Xavier", "Yann", "Zoe"]);
      await page.locator(".age").click();
      for (const copy of [".one", ".two"]) await expect(names(copy)).toHaveText(["Yann", "Zoe", "Xavier"]);
      await page.locator(".min").click();
      for (const copy of [".one", ".two"]) await expect(names(copy)).toHaveText(["Zoe", "Xavier"]);
      await expect(page.locator("output")).toHaveText("2");
      await expect(page.locator("li.on")).toHaveCount(0);
      await open(page, "/held/");
      await page.locator(".min").click();
      await expect(page.locator(".held").filter({ visible: true })).toHaveText(["Xavier", "Zoe"]);
    });
  });
}
