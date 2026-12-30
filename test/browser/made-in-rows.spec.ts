import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const parts = `import type { Children } from "statosphere";
export function Item({ value, children }: { value: string; children?: Children }) {
  const id = $id();
  let n = $state(0);
  return <li><button type="button" class="hit" aria-describedby={id} onClick={() => (n += 1)}>{children}{n}</button><i id={id}>{value}</i></li>;
}
export function Heard({ value }: { value: string }) {
  $effect(() => {
    const hear = () => { document.title += value; };
    window.addEventListener("ping", hear);
    return () => window.removeEventListener("ping", hear);
  });
  return <b>{value}</b>;
}
export function Many({ children }: { children: (item: string) => Children }) { return <ul>{["p", "r"].map((one) => children(one))}</ul>; }
export const itemOf = (item: string) => <Item value={item}>{item}</Item>;
export const heardOf = (item: string) => <Heard value={item} />;
`;

const list = (name: string, row: string) => `function ${name}() {
  let rows = $state([1]);
  return <section id="${name}"><button type="button" class="more" onClick={() => (rows = [...rows, rows.length + 1])}>more</button><button type="button" class="less" onClick={() => (rows = rows.slice(1))}>less</button>{rows.map((row) => <div class="row" key={row}>${row}</div>)}</section>;
}`;

const items = {
  Between: "<Many>{(item) => <Item value={item}>{item}</Item>}</Many>",
  Attribute: "<Many children={(item) => <Item value={item}>{item}</Item>} />",
  Named: "<Many>{near}</Many>",
  Imported: "<Many children={itemOf} />",
};
const heard = {
  HeardBetween: "<Many>{(item) => <Heard value={item} />}</Many>",
  HeardAttribute: "<Many children={(item) => <Heard value={item} />} />",
  HeardImported: "<Many>{heardOf}</Many>",
};

const pageOf = (lists: Readonly<Record<string, string>>) => `import { Heard, heardOf, Item, itemOf, Many } from "../parts";
const near = (item: string) => <Item value={item}>{item}</Item>;
void Heard; void heardOf; void Item; void itemOf; void near;
${Object.entries(lists).map(([name, row]) => list(name, row)).join("\n")}
export default () => <main>${Object.keys(lists).map((name) => `<${name} />`).join("")}</main>;
`;

const sources = { "src/parts.tsx": parts, "src/pages/index.tsx": pageOf(items), "src/pages/heard.tsx": pageOf(heard) };

for (const mode of ["build", "dev"] as const) {
  test.describe(`what a function makes in a row, in a ${mode}`, () => {
    const site = `made-in-rows-${mode}-${process.pid}`;
    let url: string;
    let close: () => Promise<unknown>;

    test.beforeAll(async () => {
      const root = writeSite(site, mode === "dev" ? { ...devFiles, ...sources } : sources);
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

    const open = async (page: Page, path: string) => {
      const errors: string[] = [];
      page.on("pageerror", ({ message }) => errors.push(message));
      await page.goto(new URL(path, url).href);
      return errors;
    };

    for (const name of Object.keys(items)) {
      test(`${name}: a component with state works in each row that is added, and no two have one id`, async ({ page }) => {
        const errors = await open(page, "");
        const found = page.locator(`#${name}`);
        const hits = found.locator(".hit");
        await expect(hits).toHaveText(["p0", "r0"]);
        await found.locator(".more").click();
        await found.locator(".more").click();
        await expect(hits).toHaveText(["p0", "r0", "p0", "r0", "p0", "r0"]);
        await hits.nth(3).click();
        await hits.nth(4).click();
        await hits.nth(4).click();
        await hits.nth(0).click();
        await expect(hits).toHaveText(["p1", "r0", "p0", "r1", "p2", "r0"]);
        const ids = await page.evaluate<string[]>("[...document.querySelectorAll('[id]')].map(({ id }) => id)");
        expect(new Set(ids).size).toBe(ids.length);
        const described = await page.evaluate<string[]>(`[...document.querySelectorAll("#${name} .hit")].map((hit) => document.getElementById(hit.getAttribute("aria-describedby")).textContent)`);
        expect(described).toEqual(["p", "r", "p", "r", "p", "r"]);
        expect(await found.locator("i").evaluateAll((all) => all.length)).toBe(6);
        expect(errors).toEqual([]);
      });
    }

    for (const name of Object.keys(heard)) {
      test(`${name}: an effect ends with its row`, async ({ page }) => {
        const errors = await open(page, "heard/");
        const found = page.locator(`#${name}`);
        for (const other of Object.keys(heard).filter((one) => one !== name)) await page.locator(`#${other} .less`).click();
        const ping = () => page.evaluate<string>(`document.title = ""; dispatchEvent(new Event("ping")); document.title`);
        await expect.poll(ping).toBe("pr");
        await found.locator(".more").click();
        await expect.poll(ping).toBe("prpr");
        await found.locator(".less").click();
        await expect.poll(ping).toBe("pr");
        await found.locator(".less").click();
        await expect.poll(ping).toBe("");
        await page.evaluate(`for (let turn = 0; turn < 100; turn++) for (const name of ["more", "less"]) document.querySelector("#${name} ." + name).click()`);
        await expect(found.locator(".row")).toHaveCount(0);
        await expect.poll(ping).toBe("");
        expect(errors).toEqual([]);
      });
    }
  });
}
