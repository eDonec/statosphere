import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { after, before, describe, test } from "node:test";
import { build } from "../src/build/index.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const parts = `import type { Children } from "statosphere";
const Held = $context<{ picked: string }>();
const Names = $context<{ key(one: string): string }>();
export function Root({ value, children }: { value: string; children?: Children }) {
  let picked = $state(value);
  return <Held.Provider value={{ picked }}><Names.Provider value={{ key: (one) => one.trim() }}><div>{children}</div></Names.Provider></Held.Provider>;
}
export function Item({ value }: { value: string }) {
  const { picked } = $use(Held);
  const { key } = $use(Names);
  return <p aria-selected={key(picked) === value}>{value}</p>;
}
`;
const uses = {
  fixed: '<Root value="a"><Item value="a" /></Root>',
  state: "<Root value={word}><Item value=\"a\" /></Root>",
  row: '<ul>{rows.map((row) => <li key={row.id}><Root value={row.pick}><Item value="a" /></Root></li>)}</ul>',
};
const states = { fixed: "", state: 'let word = $state("a");', row: 'let rows = $state([{ id: 1, pick: "a" }]);' };
type Use = keyof typeof uses;
const presses = { fixed: "", state: '<button type="button" onClick={() => (word += "b")}>{word}</button>', row: "<button type=\"button\" onClick={() => (rows = [...rows, { id: rows.length + 1, pick: \"b\" }])}>add</button>" };
const page = (...given: readonly Use[]): string => `import { Item, Root } from "../parts.tsx";
export default function Page() {
  ${given.map((use) => states[use]).join("\n  ")}
  return <main>${given.map((use) => `${presses[use]}<section class="${use}">${uses[use]}</section>`).join("")}</main>;
}
`;

const pages = { index: ["fixed"], state: ["state"], row: ["row"], all: ["fixed", "state", "row"] } as const;
const sites = { alone: ["index"], apart: ["index", "state", "row"], again: ["index", "state", "row"], joined: ["all"] } as const;

describe("a component with a fixed value, one from state and one in a row", () => {
  const roots = new Map<string, string>();
  const filesOf = (site: keyof typeof sites): Map<string, string> => {
    const root = `${roots.get(site)}/dist`;
    const files = readdirSync(root, { recursive: true, encoding: "utf8" }).filter((file) => statSync(`${root}/${file}`).isFile());
    return new Map(files.sort().map((file) => [file, readFileSync(`${root}/${file}`, "utf8")]));
  };
  const htmlOf = (site: keyof typeof sites, name: keyof typeof pages): string => readFileSync(`${roots.get(site)}/dist/${name === "index" ? "" : `${name}/`}index.html`, "utf8");
  const loadedBy = (html: string): string[] => [...html.matchAll(/_stato\/[\w-]+\.js/g)].map(([file]) => file);

  before(async () => {
    for (const [site, names] of Object.entries(sites)) {
      const root = writeSite(`fixed-beside-rows-${site}`, { ...devFiles, "src/pages/index.tsx": page("fixed"), "src/parts.tsx": parts, ...Object.fromEntries(names.map((name) => [`src/pages/${name}.tsx`, page(...pages[name])])) });
      roots.set(site, root);
      assert.deepEqual((await build({ root })).diagnostics, [], site);
    }
  });
  after(() => {
    for (const site of Object.keys(sites)) removeSite(`fixed-beside-rows-${site}`);
  });

  test("gives the page with the fixed value the same bytes as a site without the others", () => {
    assert.equal(htmlOf("apart", "index"), htmlOf("alone", "index"));
    assert.doesNotMatch(htmlOf("apart", "index"), /<script|data-[cpox]=/);
  });

  test("ships a script to the pages where the value moves", () => {
    for (const name of ["state", "row"] as const) {
      assert.ok(loadedBy(htmlOf("apart", name)).length > 0, name);
      assert.match(htmlOf("apart", name), /<p[^>]* data-c=/, name);
    }
  });

  test("leaves the fixed use at rest on one page with the others, which loads each script once", () => {
    const html = htmlOf("joined", "all");
    const section = (use: Use): string => html.slice(html.indexOf(`<section class="${use}"`), html.indexOf("</section>", html.indexOf(`<section class="${use}"`)));
    assert.doesNotMatch(section("fixed"), /data-[cpox]=/);
    for (const use of ["state", "row"] as const) assert.match(section(use), /<p[^>]* data-c=/, use);
    const loaded = loadedBy(html);
    assert.equal(new Set(loaded).size, loaded.length);
  });

  test("builds in a side that is shown later, where the component writes an element of its own", async () => {
    const site = "fixed-beside-rows-side";
    const root = writeSite(site, {
      ...devFiles,
      "src/parts.tsx": parts.replace("<div>{children}</div>", "<div><b>{picked}</b>{children}</div>"),
      "src/pages/index.tsx": page("row").replace("return <main>", "let on = $state(false);\n  return <main><button type=\"button\" onClick={() => (on = !on)}>turn</button>{on && <section><Root value=\"q\"><Item value=\"q\" /></Root></section>}"),
    });
    try {
      assert.deepEqual((await build({ root })).diagnostics, []);
    } finally {
      removeSite(site);
    }
  });

  test("is written the same by two builds", () => {
    assert.deepEqual(filesOf("again"), filesOf("apart"));
  });
});
