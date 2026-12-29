import { existsSync, readdirSync, readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { lists } from "../helpers/fixed-lists.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const fixed = `import { Derived, films, Sorted } from "../components/lists.tsx";
export default () => <main><Sorted films={films} year={1990} open /><Sorted films={films} year={1990} open={false} /><Derived words={["a", "b"]} /></main>;
`;
const started = `import { List } from "../components/lists.tsx";
export default () => <main><List items={[{ id: "a", parts: ["x"] }, { id: "b", parts: ["y", "z"] }]} note="Fixed" /></main>;
`;

for (const kind of ["build", "dev"] as const) {
  test.describe(`a list that is fixed on one page and follows state on another, in a ${kind}`, () => {
    const site = `fixed-lists-${kind}-${process.pid}`;
    let server: StaticServer | undefined;
    let dev: DevProject | undefined;
    let dist = "";
    const errors: string[] = [];

    test.beforeAll(async () => {
      const root = writeSite(site, {
        ...devFiles,
        "src/components/lists.tsx": lists,
        "src/pages/index.tsx": 'import { Demo } from "../components/lists.tsx";\nexport default () => <main><Demo /></main>;\n',
        "src/pages/fixed.tsx": fixed,
        "src/pages/started.tsx": started,
      });
      dist = `${root}/dist`;
      if (kind === "dev") dev = await openDev(root);
      else {
        const result = await build({ root });
        if (!result.ok) throw new Error(result.diagnostics.map(({ message }) => message).join("\n"));
        server = await startStaticServer({ root: dist, level: 1, port: 0 });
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
    });
    test.afterEach(() => expect(errors).toEqual([]));

    const open = (page: Page, path: string): Promise<unknown> => page.goto(new URL(path, server?.url ?? dev?.url).href);

    test("the fixed page is plain HTML with the rows that are shown", async ({ page }) => {
      await open(page, "/fixed/");
      await expect(page.locator("ol li")).toHaveText(["Mid", "New"]);
      await expect(page.locator(".derived li")).toHaveText(["b", "a"]);
      await expect(page.locator("[data-c], [data-p], [data-k], [data-r], main template, main script")).toHaveCount(0);
      if (kind === "build") {
        expect(readFileSync(`${dist}/fixed/index.html`, "utf8")).not.toContain("<script");
        expect(existsSync(`${dist}/_stato`) && readdirSync(`${dist}/_stato`).length).toBeGreaterThan(0);
      }
    });

    test("a component that a fixed row holds whole starts by itself", async ({ page }) => {
      await open(page, "/started/");
      await expect(page.locator("main > ul")).toHaveAttribute("title", "Fixed");
      await expect(page.locator("main > ul[data-c], main template, [data-k]")).toHaveCount(0);
      await expect(page.locator(".tag")).toHaveText(["a", "b"]);
      await expect(page.locator("section i")).toHaveText(["x", "y", "z"]);
      await expect(page.locator("li > em, li > u")).toHaveText(["few", "many"]);
      const counters = page.locator(".counter button");
      await expect(async () => {
        await counters.nth(1).click();
        await expect(counters.nth(1)).not.toHaveText("1", { timeout: 200 });
      }).toPass();
      await expect(counters.first()).toHaveText("0");
    });

    test("the page whose list follows state works as before", async ({ page }) => {
      await open(page, "/");
      await expect(page.locator(".demo ol li")).toHaveCount(0);
      await expect(async () => {
        if ((await page.locator(".derived li").count()) === 1) await page.locator(".add").click();
        await expect(page.locator(".derived li")).toHaveText(["b", "a"], { timeout: 200 });
      }).toPass();
      await expect(page.locator("ol li:visible")).toHaveText(["Old", "Mid", "New"]);
      await expect(page.locator("li > em, li > u")).toHaveText(["few", "many"]);
      const counters = page.locator(".counter button");
      await counters.nth(1).click();
      await expect(counters).toHaveText(["0", "2"]);
    });
  });
}
