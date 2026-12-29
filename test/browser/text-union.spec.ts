import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";
import { both, either, texts } from "../helpers/text-union.ts";

for (const kind of ["build", "dev"] as const) {
  test(`a text that is a string or a number shows each value (${kind})`, async ({ page }) => {
    const site = `text-union-${kind}-${process.pid}-${test.info().project.name}`;
    const root = writeSite(site, { ...devFiles, "src/pages/index.tsx": texts, "src/pages/either.tsx": either, "src/pages/both.tsx": both });
    const errors: string[] = [];
    page.on("pageerror", ({ message }) => {
      if (!message.endsWith("/_stato/events due to access control checks.")) errors.push(message);
    });
    if (kind === "build") expect((await build({ root })).diagnostics).toEqual([]);
    const server = kind === "dev" ? await openDev(root) : await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
    const open = async (path: string): Promise<void> => {
      await page.goto(new URL(path, server.url).href);
      await expect(page.locator("main")).toHaveAttribute("data-enhanced", "");
    };
    const press = (on: Page, name: string): Promise<void> => on.getByRole("button", { name, exact: true }).click();
    try {
      await open("/");
      const shown = async (id: string, k: string, empty: string): Promise<void> => {
        await expect(page.locator(`#${id} b`), id).toHaveText(k);
        await expect(page.locator(`#${id} i`), id).toHaveText(empty);
        await expect(page.locator(`#${id} u`), id).toHaveText(`is ${k}!`);
      };
      await expect(page.locator("#other")).toHaveText("no");
      await expect(page.locator("#rows li")).toHaveText(["0", "a"]);
      await press(page, "open");
      await press(page, "add");
      const marks = [["0", "a", "7"], ["b", "", "b"], ["", "0", ""], ["0", "b", "0"], ["b", "", "b"], ["", "0", ""]];
      for (const [step, k] of ["1", "1", "", "0", "z", "1"].entries()) {
        const empty = step % 2 === 0 ? "0" : "";
        for (const id of ["own", "sent", "side"]) await shown(id, k, empty);
        await expect(page.locator("#branch")).toHaveText(k);
        for (const id of ["c1", "c2", "c3"]) await shown(id, k, "");
        await expect(page.locator("#rows li")).toHaveText(marks[step] as string[]);
        await press(page, "next");
      }
      const made = page.locator("#made");
      await expect(made.locator("b, i")).toHaveText(["1", "1"]);
      await press(page, "made");
      await expect(made.locator("b, i")).toHaveText(["even1", "two"]);
      await press(page, "next");
      await expect(made.locator("b, i")).toHaveText(["even", "two"]);
      await press(page, "made");
      await expect(made.locator("b, i")).toHaveText(["3", "3"]);

      const all = page.locator("main .t");
      const send = (name: string): Promise<boolean> => page.evaluate(`dispatchEvent(new Event("${name}"))`);
      await open("/either/");
      await expect(all).toHaveText(["1", "1", "A1", "1", "1", "B2", "A1", "B2", "x3", "1", "y3", "1", "N6", "1"]);
      await send("given");
      await expect(all).toHaveText(["2", "2", "A1", "2", "2", "B2", "A1", "B2", "x3", "2", "y3", "2", "N6", "2"]);
      await press(page, "on");
      await send("one");
      await expect(all).toHaveText(["12", "12", "A1", "12", "12", "B2", "A1", "B2", "x3", "12", "y3", "12", "L4", "12", "12", "M5"]);
      await open("/both/");
      await expect(all).toHaveText(["K5", "2"]);
      await press(page, "on");
      await send("given");
      await expect(all).toHaveText(["K5", "4", "L4", "4", "2", "4"]);
      expect(errors).toEqual([]);
    } finally {
      await server.close();
      removeSite(site);
    }
  });
}
