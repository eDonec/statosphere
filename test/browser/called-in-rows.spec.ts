import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

// Rows that give a function, which the build calls, beside a value of the item that nothing reads.
const rows: Readonly<Record<string, string>> = {
  unread: "<Leaf key={row.id} f={(n) => v + n} more={row.id} />",
  still: '<Leaf key={row.id} f={(n) => "x" + n} more={row.id === 1 ? undefined : "b"} />',
  handed: "<Give key={row.id} f={(n) => v + n} more={row.id} />",
  inner: "<article key={row.id}><Leaf f={(n) => v + n} more={row.id} /></article>",
  side: '<article key={row.id}>{v === "b" && <Leaf f={(n) => v + n} more={row.id} />}</article>',
  shown: '<article key={row.id}>{v === "a" && <Leaf f={(n) => v + n} more={row.id} />}</article>',
  item: '<article key={row.id}>{row.id === 1 && <Leaf f={(n) => "x" + n} more={row.id} />}</article>',
  outer: "<ul key={row.id}>{row.kids.map((kid) => <Leaf key={kid} f={(n) => v + n} more={row.id} />)}</ul>",
  nested: "<ul key={row.id}>{row.kids.map((kid) => <Leaf key={kid} f={(n) => v + n} more={kid + row.id} />)}</ul>",
  known: '<ul key={row.id}>{["p", "q"].map((one) => <Leaf key={one} f={(n) => v + n} more={one} />)}</ul>',
  both: '<ul key={row.id}>{["p", "q"].map((one) => <Leaf key={one} f={(n) => v + n} more={one + row.id} />)}</ul>',
  sided: '<div key={row.id}>{v === "a" && <ul>{row.kids.map((kid) => <Leaf key={kid} f={(n) => v + n} more={kid} />)}</ul>}</div>',
  around: "<Wrap key={row.id} more={row.id}><Leaf f={(n) => v + n} more={row.id} /></Wrap>",
  mapped: "<Leaf key={row.id} f={(n) => v + n} more={[1].map((one) => one + row.id)} />",
  read: "<Shown key={row.id} f={(n) => v + n} more={row.id} />",
};

const source = `import type { Children } from "statosphere";
const Ctx = $context<string>("c");
interface Given { f: (n: number) => string; more?: unknown }
function Leaf(props: Given) { const c = $use(Ctx); return <div><b title={props.f(0)}>{c}</b></div>; }
function Shown(props: Given) { const c = $use(Ctx); return <div><b title={props.f(0) + String(props.more)}>{c}</b></div>; }
function Give(props: Given) { return <div><Leaf f={props.f} more={props.more} /></div>; }
function Wrap(props: { more?: unknown; children?: Children }) { const c = $use(Ctx); return <div>{props.children}{c}</div>; }
function List() {
  let v = $state("a");
  let list = $state([{ id: 1, kids: [1] }]);
  return <section><button type="button" onClick={() => { v = "b"; list = [{ id: 1, kids: [1, 2] }, { id: 2, kids: [3] }]; }}>step</button>${Object.entries(rows).map(([name, row]) => `<div id="${name}">{list.map((row) => ${row})}</div>`).join("")}</section>;
}
export default () => <main><List /></main>;
`;

const wanted = {
  unread: ["b0", "b0"], still: ["x0", "x0"], handed: ["b0", "b0"], inner: ["b0", "b0"], side: ["b0", "b0"], shown: [], item: ["x0"], outer: ["b0", "b0", "b0"], nested: ["b0", "b0", "b0"], known: ["b0", "b0", "b0", "b0"], both: ["b0", "b0", "b0", "b0"], sided: [], around: ["b0", "b0"], mapped: ["b0", "b0"], read: ["b01", "b02"],
};

for (const kind of ["build", "dev"] as const) {
  test(`a row gives a function that the build calls beside a value that nothing reads (${kind})`, async ({ page }) => {
    const site = `called-in-rows-${kind}-${process.pid}-${test.info().project.name}`;
    const root = writeSite(site, { ...devFiles, "src/pages/index.tsx": source });
    const errors: string[] = [];
    page.on("pageerror", ({ message }) => errors.push(message));
    if (kind === "build") expect((await build({ root })).diagnostics).toEqual([]);
    const server = kind === "dev" ? await openDev(root) : await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
    try {
      await page.goto(new URL("/", server.url).href);
      await expect(page.locator("section")).toHaveAttribute("data-enhanced", "");
      await page.getByRole("button", { name: "step" }).click();
      const shown = await page.evaluate(`Object.fromEntries(${JSON.stringify(Object.keys(rows))}.map((id) => [id, [...document.querySelectorAll("#" + id + " b")].map((node) => node.title)]))`);
      expect(shown).toEqual(wanted);
      expect(errors).toEqual([]);
    } finally {
      await server.close();
      removeSite(site);
    }
  });
}
