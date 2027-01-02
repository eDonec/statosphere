import { deepEqual, equal, match } from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { build } from "../src/build/index.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const head = `const Star = ({ n }: { n?: number }) => <u>{\`star\${n ?? ""}\`}</u>;
type Row = { key: string; Icon?: (props: { n?: number }) => JSX.Element };
`;
const page = `export default () => <main><List rows={[{ key: "a", Icon: Star }, { key: "b" }]} /></main>;
`;
const listOf = (row: string, item = "<i>{count}</i>"): string => `${head}function List({ rows }: { rows: Row[] }) {
  let count = $state(0);
  return <ul onClick={() => count++}>{rows.map(${row.replace("ITEM", item)})}</ul>;
}
${page}`;

async function run(name: string, source: string) {
  const site = `row-tags-${name}-${process.pid}`;
  const root = writeSite(site, { ...devFiles, "src/pages/index.tsx": source });
  try {
    const { diagnostics } = await build({ root });
    const html = diagnostics.some(({ severity }) => severity === "error") ? "" : readFileSync(`${root}/dist/index.html`, "utf8");
    return { diagnostics, rows: [...html.matchAll(/<li>(.*?)<\/li>/g)].map(([, row = ""]) => row.replace(/ data-[\w-]+="[^"]*"/g, "")) };
  } finally {
    removeSite(site);
  }
}

const forms = {
  pattern: "({ key, Icon }) => <li>{Icon ? <Icon /> : <b>{key}</b>}ITEM</li>",
  renamed: "({ key, Icon: Mark }) => <li>{Mark ? <Mark /> : <b>{key}</b>}ITEM</li>",
  and: "({ key, Icon }) => <li>{Icon && <Icon />}{!Icon && <b>{key}</b>}ITEM</li>",
  constant: "(row) => { const Icon = row.Icon; return <li>{Icon ? <Icon /> : <b>{row.key}</b>}ITEM</li>; }",
  member: "(row) => <li>{row.Icon ? <row.Icon /> : <b>{row.key}</b>}ITEM</li>",
};

describe("a component held in a name of a row", () => {
  for (const [name, row] of Object.entries(forms)) {
    it(`is written behind a condition, as a ${name}`, async () => {
      const { diagnostics, rows } = await run(name, listOf(row));
      deepEqual(diagnostics, []);
      deepEqual(rows, ["<u>star</u><i>0</i>", "<b>b</b><i>0</i>"]);
    });
  }

  it("is refused with its place where it is given state, as a member of the row is", async () => {
    for (const row of ["({ key, Icon }) => <li>{Icon ? <Icon n={count} /> : key}</li>", "(row) => <li>{row.Icon ? <row.Icon n={count} /> : row.key}</li>"]) {
      const { diagnostics: [first, ...others] } = await run("state", listOf(row));
      equal(first?.code, "SS1900");
      match(first?.message ?? "", /State passed to `<(row\.)?Icon>`, a tag whose component the compiler cannot find/);
      deepEqual(others, []);
    }
  });

  it("leaves the tag of the same name in the component as it was", async () => {
    const source = `${head}function List({ rows, Icon }: { rows: Row[]; Icon?: () => JSX.Element }) {
  let count = $state(0);
  return <ul onClick={() => count++}><li>{Icon ? <Icon /> : "none"}{count}</li>{rows.map(({ key, Icon }) => <li>{Icon ? <Icon /> : key}</li>)}</ul>;
}
${page}`;
    const { diagnostics, rows } = await run("shadow", source);
    deepEqual(diagnostics, []);
    deepEqual(rows, ["none<span>0</span>", "<u>star</u>", "b"]);
  });
});
