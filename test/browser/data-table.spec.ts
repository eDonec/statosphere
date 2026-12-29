import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { hidden, parts, payments, table, tabs } from "../helpers/data-table.ts";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

for (const kind of ["build", "dev"] as const) {
  test.describe(`a data table made of components, in a ${kind}`, () => {
    const site = `data-table-${kind}-${process.pid}`;
    let server: StaticServer | undefined;
    let dev: DevProject | undefined;
    const errors: string[] = [];

    test.beforeAll(async () => {
      const root = writeSite(site, {
        ...devFiles,
        "src/components/parts.tsx": parts,
        "src/components/table.tsx": table,
        "src/components/tabs.tsx": tabs,
        "src/pages/hidden.tsx": hidden,
        "src/pages/index.tsx": `import { DataTable } from "../components/table.tsx";\nexport default () => <main><DataTable payments={${JSON.stringify(payments)}} /></main>;\n`,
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
    test.beforeEach(async ({ page }) => {
      errors.length = 0;
      page.on("pageerror", ({ message }) => errors.push(message));
      await page.goto(server?.url ?? dev?.url ?? "");
      await page.waitForLoadState("networkidle");
    });
    test.afterEach(() => expect(errors).toEqual([]));

    const emails = (page: Page) => page.locator("tbody tr:visible .email");
    const names = (...found: string[]): string[] => found.map((name) => `${name}@example.com`);

    test("filters what is typed, and says when nothing is left", async ({ page }) => {
      await expect(emails(page)).toHaveText(names("ken99", "Abe45", "Monserrat44"));
      const input = page.getByPlaceholder("Filter emails...");
      await input.click();
      await page.keyboard.type("s");
      await expect(emails(page)).toHaveText(names("Monserrat44", "Silas22"));
      await page.keyboard.type("il");
      await expect(emails(page)).toHaveText(names("Silas22"));
      await expect(page.locator(".count")).toHaveText("0 of 1 row(s) selected.");
      await page.keyboard.type("x");
      await expect(page.locator("tbody tr:visible")).toHaveText(["No results."]);
      await expect(input).toHaveValue("silx");
      await input.fill("");
      await expect(emails(page)).toHaveText(names("ken99", "Abe45", "Monserrat44"));
      await expect(page.locator(".none")).toHaveCount(0);
    });

    test("a row of another page is hidden by its own state", async ({ page }) => {
      await page.goto(new URL("hidden/", page.url()).href);
      await expect(page.locator("tbody tr:visible")).toHaveText(["Row"]);
      await page.getByRole("button", { name: "Turn" }).click();
      await expect(page.locator("tbody tr:visible")).toHaveCount(0);
      await page.getByRole("button", { name: "Turn" }).click();
      await expect(page.locator("tbody tr:visible")).toHaveText(["Row"]);
    });

    test("sorts both ways, and turns the pages of what is sorted", async ({ page }) => {
      await page.locator(".sort").click();
      await expect(emails(page)).toHaveText(names("Abe45", "carmella", "ken99"));
      await page.locator(".next").click();
      await expect(emails(page)).toHaveText(names("Monserrat44", "Silas22"));
      await expect(page.locator(".next")).toBeDisabled();
      await page.locator(".sort").click();
      await expect(emails(page)).toHaveText(names("carmella", "Abe45"));
      await page.locator(".previous").click();
      await expect(emails(page)).toHaveText(names("Silas22", "Monserrat44", "ken99"));
      await expect(page.locator(".previous")).toBeDisabled();
    });

    test("hides a column in every row, those of another page too", async ({ page }) => {
      await page.getByRole("button", { name: "Columns" }).click();
      await page.getByLabel("status").click();
      await expect(page.locator("th:visible")).toHaveText(["", "Email", "Amount"]);
      await expect(page.locator(".status:visible")).toHaveCount(0);
      await page.locator(".next").click();
      await expect(page.locator("tbody tr:visible")).toHaveCount(2);
      await expect(page.locator(".status:visible")).toHaveCount(0);
      await page.getByRole("button", { name: "Columns" }).click();
      await page.getByLabel("status").click();
      await expect(page.locator(".status:visible")).toHaveText(["success", "failed"]);
    });

    test("keeps a selection by row, through pages, filters and sorting", async ({ page }) => {
      const rows = page.locator("tbody tr:visible");
      await rows.nth(1).getByLabel("Select row").click();
      await expect(rows.nth(1)).toHaveAttribute("data-state", "selected");
      await expect(rows).toHaveCount(3);
      await expect(page.locator(".count")).toHaveText("1 of 5 row(s) selected.");
      await page.locator(".sort").click();
      await expect(rows.first()).toHaveAttribute("data-state", "selected");
      await expect(rows.first().getByLabel("Select row")).toBeChecked();
      await page.getByLabel("Select all").click();
      await expect(page.locator(".count")).toHaveText("3 of 5 row(s) selected.");
      await page.locator(".next").click();
      await expect(page.locator("tbody tr:visible[data-state]")).toHaveCount(0);
      await expect(page.getByLabel("Select all")).not.toBeChecked();
      await page.locator(".previous").click();
      await expect(page.getByLabel("Select all")).toBeChecked();
      await page.getByLabel("Select all").click();
      await expect(page.locator(".count")).toHaveText("0 of 5 row(s) selected.");
      await expect(page.locator("tr[data-state]")).toHaveCount(0);
    });

    test("the component that is its root keeps its own state", async ({ page }) => {
      await page.getByRole("tab", { name: "Notes" }).click();
      await expect(page.locator(".data")).toHaveAttribute("data-picked", "notes");
      await expect(page.getByRole("tab", { name: "Notes" })).toHaveAttribute("aria-selected", "true");
      await page.locator(".sort").click();
      await expect(emails(page)).toHaveText(names("Abe45", "carmella", "ken99"));
      await expect(page.locator(".data")).toHaveAttribute("data-picked", "notes");
    });

    test("opens the menu of one row, which acts on that row", async ({ page }) => {
      const rows = page.locator("tbody tr:visible");
      await page.locator(".sort").click();
      await rows.nth(1).locator(".trigger").click();
      await expect(page.locator("tbody [role=menu]:visible")).toHaveCount(1);
      await rows.nth(1).locator(".copy").click();
      await expect(page.locator("output")).toHaveText("bhqecj4p");
      await expect(page.locator("tbody [role=menu]:visible")).toHaveCount(0);
      await page.locator(".next").click();
      await rows.nth(0).locator(".trigger").click();
      await rows.nth(0).locator(".copy").click();
      await expect(page.locator("output")).toHaveText("derv1ws0");
    });
  });
}
