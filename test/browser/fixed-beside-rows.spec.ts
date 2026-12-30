import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const page = `import type { Children } from "statosphere";
const Held = $context<{ picked: readonly string[] }>();
const Fns = $context<{ key(one: string): string }>();
function Store({ value, onPick, label }: { value: string | null; onPick?: (to: string) => void; label?: string }) { return <button type="button" class="store" title={label} onClick={() => onPick?.("new")}>{value ?? "none"}</button>; }
function Root({ value, start, onPick, toText, label, children }: { value?: string; start?: string; onPick?: (to: string) => void; toText?: (one: string) => string; label?: string; children?: Children }) {
  let picked = $state([value ?? start ?? ""]);
  return <Held.Provider value={{ picked }}><Fns.Provider value={{ key: (one) => (toText ? toText(one) : one) }}><div class="root" lang={label}>{children}<Store value={value ?? null} onPick={onPick} label={label} /></div></Fns.Provider></Held.Provider>;
}
function Item({ value }: { value: string }) { const { picked } = $use(Held); const { key } = $use(Fns); return <p aria-selected={picked.some((one) => key(one) === value)}>{key(value)}</p>; }
function Press({ value }: { value: string }) { const { picked } = $use(Held); const { key } = $use(Fns); let n = $state("-"); return <button type="button" class="press" onClick={() => (n += key(value) + picked.length)}>{n}</button>; }
export default function Main() {
  let rows = $state<{ id: number; pick: string }[]>([{ id: 0, pick: "a" }]); let word = $state("a"); let on = $state(false); let to = $state("-");
  return <main><button type="button" class="more" onClick={() => (rows = [...rows, { id: rows.length, pick: "b" }])}>Add</button><button type="button" class="word" onClick={() => (word = "b")}>word</button><button type="button" class="turn" onClick={() => (on = !on)}>turn</button><em>{to}</em>
    <ul>{rows.map((row) => <li key={row.id}><Root value={row.pick} label="r"><Item value="a" /><Press value="a" /></Root></li>)}</ul>
    <div class="f1"><Root start="a"><Item value="a" /></Root></div>
    <div class="f2"><Root start="a"><Item value="a" /><Press value="q" /></Root></div>
    <div class="f3"><Root start="a" onPick={(by) => (to = by)}><Item value="a" /></Root></div>
    <div class="f4"><Root start="a" toText={(one) => one.toUpperCase()}><Item value="A" /><Press value="q" /></Root></div>
    <div class="f5"><Root value={word}><Item value="b" /></Root></div>
    <div class="f6"><Root start="a" label={word}><Item value="a" /></Root></div>
    {on && <div class="s1"><Root start="a"><Item value="a" /><Press value="q" /></Root><Root value={word}><Item value="b" /><Press value="z" /></Root></div>}
  </main>;
}
`;

for (const mode of ["build", "dev"] as const) {
  test.describe(`a use with a fixed value beside a row, in a ${mode}`, () => {
    const site = `fixed-beside-rows-${mode}-${process.pid}`;
    let url: string;
    let close: () => Promise<unknown>;

    test.beforeAll(async () => {
      const root = writeSite(site, { ...devFiles, "src/pages/index.tsx": page });
      if (mode === "dev") {
        const dev = await openDev(root);
        [url, close] = [dev.url, () => dev.close()];
        return;
      }
      const result = await build({ root });
      if (!result.ok) throw new Error(result.diagnostics.map(({ code, message }) => `${code} ${message}`).join("\n"));
      const server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
      [url, close] = [server.url, () => server.close()];
    });
    test.afterAll(async () => {
      await close?.();
      removeSite(site);
    });

    const open = async (page: Page): Promise<string[]> => {
      const errors: string[] = [];
      page.on("pageerror", ({ message }) => errors.push(message));
      page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
      await page.goto(url);
      return errors;
    };

    test("is at rest where nothing in it runs", async ({ page }) => {
      const errors = await open(page);
      await expect(page.locator(".f1 [data-c], .f1 [data-p], .f1 [data-o]")).toHaveCount(0);
      await expect(page.locator(".f1 p")).toHaveAttribute("aria-selected", "true");
      expect(errors).toEqual([]);
    });

    test("runs where a reader calls a function, or a handler or a value is given", async ({ page }) => {
      const errors = await open(page);
      await page.locator(".f2 .press").click();
      await expect(page.locator(".f2 .press")).toHaveText("-q1");
      await page.locator(".f4 .press").click();
      await expect(page.locator(".f4 .press")).toHaveText("-Q1");
      await page.locator(".f3 .store").click();
      await expect(page.locator("em")).toHaveText("new");
      await page.locator(".word").click();
      await expect(page.locator(".f5 .store")).toHaveText("b");
      await expect(page.locator(".f5 p")).toHaveAttribute("aria-selected", "false");
      await expect(page.locator(".f6 .store")).toHaveAttribute("title", "b");
      await expect(page.locator(".f6 .root")).toHaveAttribute("lang", "b");
      expect(errors).toEqual([]);
    });

    test("does not keep the rows and the side from running", async ({ page }) => {
      const errors = await open(page);
      await page.locator(".more").click();
      await expect(page.locator("li p")).toHaveCount(2);
      await expect(page.locator("li p").first()).toHaveAttribute("aria-selected", "true");
      await expect(page.locator("li p").last()).toHaveAttribute("aria-selected", "false");
      await page.locator("li .press").last().click();
      await expect(page.locator("li .press").last()).toHaveText("-a1");
      await page.locator(".word").click();
      await page.locator(".turn").click();
      await expect(page.locator(".s1 p").first()).toHaveAttribute("aria-selected", "true");
      await expect(page.locator(".s1 p").last()).toHaveAttribute("aria-selected", "true");
      await page.locator(".s1 .press").last().click();
      await expect(page.locator(".s1 .press").last()).toHaveText("-z1");
      expect(errors).toEqual([]);
    });
  });
}
