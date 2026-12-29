import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

// The two rows a callback chooses between, where the second one reads state of the component as well.
const forms: Readonly<Record<string, string>> = {
  elements: "row.id === 1 ? <i key={row.id} title={v}>a</i> : <u key={row.id} title={v}>b</u>",
  component: "row.id === 1 ? <Leaf key={row.id} label={v} /> : <i key={row.id} title={v}>i</i>",
  second: "row.id === 1 ? <i key={row.id} title={v}>i</i> : <Leaf key={row.id} label={v} />",
  components: "row.id === 1 ? <Leaf key={row.id} label={v} /> : <Leaf key={row.id} label={v + row.id} />",
  functions: "row.id === 1 ? <Called key={row.id} f={(n) => v + n} /> : <Called key={row.id} f={(n) => v + n + row.id} />",
  texts: "row.id === 1 ? <i key={row.id} title={v}>a</i> : <u key={row.id} title={v}>{v} {row.id}</u>",
};

const source = `const Ctx = $context<string>("c");
function Leaf({ label }: { label: string }) { let n = $state(0); return <b title={label} onClick={() => (n += 1)}>{n}</b>; }
function Called(props: { f: (n: number) => string }) { const c = $use(Ctx); return <b title={props.f(0)}>{c}</b>; }
function List() {
  let v = $state("a");
  let list = $state([{ id: 1 }, { id: 2 }]);
  return <section><button type="button" onClick={() => { v += "b"; list = [...list, { id: list.length + 1 }]; }}>step</button>${Object.entries(forms).map(([name, row]) => `<div id="${name}">{list.map((row) => ${row})}</div>`).join("")}</section>;
}
export default () => <main><List /></main>;
`;

for (const kind of ["build", "dev"] as const) {
  test(`each of the rows that a list chooses between follows the state it reads (${kind})`, async ({ page }) => {
    const site = `row-forms-${kind}-${process.pid}-${test.info().project.name}`;
    const root = writeSite(site, { ...devFiles, "src/pages/index.tsx": source });
    const errors: string[] = [];
    page.on("pageerror", ({ message }) => errors.push(message));
    if (kind === "build") expect((await build({ root })).diagnostics).toEqual([]);
    const server = kind === "dev" ? await openDev(root) : await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
    try {
      await page.goto(new URL("/", server.url).href);
      await expect(page.locator("section")).toHaveAttribute("data-enhanced", "");
      for (const v of ["ab", "abb"]) {
        await page.getByRole("button", { name: "step" }).click();
        const titles = (of: (id: number) => string): string[] => Array.from({ length: v.length + 1 }, (_, at) => of(at + 1));
        for (const name of ["elements", "component", "second", "texts"]) expect(await page.locator(`#${name} [title]`).evaluateAll((all) => all.map((node) => node.title)), name).toEqual(titles(() => v));
        expect(await page.locator("#components [title]").evaluateAll((all) => all.map((node) => node.title))).toEqual(titles((id) => (id === 1 ? v : `${v}${id}`)));
        expect(await page.locator("#functions [title]").evaluateAll((all) => all.map((node) => node.title))).toEqual(titles((id) => (id === 1 ? `${v}0` : `${v}0${id}`)));
        expect(await page.locator("#texts u").allTextContents()).toEqual(titles((id) => `${v} ${id}`).slice(1));
      }
      expect(errors).toEqual([]);
    } finally {
      await server.close();
      removeSite(site);
    }
  });
}
