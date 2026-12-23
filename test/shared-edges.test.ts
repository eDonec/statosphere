import assert from "node:assert/strict";
import { after, describe, test } from "node:test";
import { build } from "../src/build/index.ts";
import { openEmitter } from "./helpers/emit.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const uses: Readonly<Record<string, string>> = {
  element: 'export const C = () => <b>{cart["n"]}</b>;',
  pattern: "export const C = () => { const { n } = cart; return <b>{n}</b>; };",
  whole: "export const C = () => <b>{JSON.stringify(cart)}</b>;",
  wrapped: "export const C = () => <b>{(cart).n}</b>;",
  object: "export const C = () => { const all = { cart }; return <b>{all.cart.n}</b>; };",
  local: "export const C = () => { const c = cart; return <b>{c.n}</b>; };",
};
const rows = (part: string): string => `function P({ n }: { n: number }) { return ${part}; }
export function List() {
  let items = $state([1]);
  return <div><button onClick={() => (items = [2])}>x</button>{items.map((n) => <p key={n}><P n={n} /></p>)}</div>;
}
`;
const many = Array.from({ length: 18 }, (_, index) => `f${index}`);

const emitter = openEmitter("shared-edges-unit", {
  "store.ts": `export const cart = $store({ n: 1 });\nexport const wide = $store({ ${many.map((name) => `${name}: 0`).join(", ")} });\n`,
  ...Object.fromEntries(Object.entries(uses).map(([name, code]) => [`${name}.tsx`, `import { cart } from "./store.ts";\n${code}\n`])),
  "namespace.tsx": 'import * as s from "./store.ts";\nexport const C = () => <b>{s.cart.n}</b>;\n',
  "count.tsx": `import { wide } from "./store.ts";
export function Count() {
  ${Array.from({ length: 15 }, (_, index) => `let o${index} = $state(0);`).join("\n  ")}
  $effect(() => { console.log(${many.map((name) => `wide.${name}`).join(", ")}); });
  return <button onClick={() => { ${Array.from({ length: 15 }, (_, index) => `o${index}++;`).join(" ")} }}>{o0}</button>;
}
`,
  "table.tsx": rows("<table><tr><td>{n}</td></tr></table>"),
  "tbody.tsx": rows("<table><tbody><tr><td>{n}</td></tr></tbody></table>"),
  "secret.ts": "export const flags = $store({ secret: process.env.SECRET ?? null });\n",
  "migrate.ts": 'const old = process.env.OLD;\nexport const flags = $store({ a: 1 }, { persist: "local", key: "a", migrate: () => ({ a: old }) });\n',
  "with-static.tsx": 'import { readFileSync } from "node:fs";\nconst text = readFileSync("a", "utf8");\nexport const flags = $store({ a: 1 });\nexport const Still = () => <p>{text}</p>;\n',
  "unnamed.tsx": "export default ({ n }: { n: number }) => <b>{n}</b>;\n",
  "row-unnamed.tsx": `import P from "./unnamed.tsx";\n${rows("0").replace(/^.*\n/, "")}`,
  // biome-ignore lint/suspicious/noTemplateCurlyInString: source text of a module
  "row-style.tsx": rows("<div><style>{`a{width:${n}px}`}</style></div>"),
});
after(() => {
  emitter.close();
  removeSite("shared-edges-unit");
});
const emit = (file: string) => emitter.emit(file, { pageModule: false });

describe("a store a component uses other than as `store.field`", () => {
  for (const name of Object.keys(uses)) {
    test(`is refused, not compiled as static: ${name}`, () => {
      assert.throws(() => emit(`${name}.tsx`), /A use of the store `cart` other than `cart\.field`/);
    });
  }
});

test("a store read through a namespace import is refused", () => {
  assert.throws(() => emit("namespace.tsx"), /A store or a live context read through `import \* as s`/);
});

test("store fields count towards the 31 state variables", () => {
  assert.deepEqual(emit("count.tsx").diagnostics.map(({ code }) => code), ["SS1103"]);
});

test("a component the compiler cannot find is not called live", () => {
  assert.throws(() => emit("row-unnamed.tsx"), /`<P>` in a client-list row, a tag whose component the compiler cannot find,/);
});

test("text in the `<style>` of a row part is left to the browser", () => {
  assert.doesNotMatch(emit("row-style.tsx").server.code, /data-t.*width:/);
});

test("a row part whose parents the HTML parser would add is refused", () => {
  assert.throws(() => emit("table.tsx"), /`<tr>` that is not in a `<tbody>`, a `<thead>` or a `<tfoot>`/);
  assert.deepEqual(emit("tbody.tsx").diagnostics, []);
});

describe("a store in a module with no live component", () => {
  for (const file of ["secret.ts", "migrate.ts"]) {
    test(`cannot read process.env: ${file}`, () => {
      assert.deepEqual(emit(file).diagnostics.map(({ code }) => code), ["SS1134"]);
    });
  }
  test("leaves out what only the static components beside it read", () => {
    const { client, diagnostics } = emit("with-static.tsx");
    assert.deepEqual(diagnostics, []);
    assert.doesNotMatch(client?.code ?? "", /node:fs|<p>/);
    assert.match(client?.code ?? "", /export const flags = \$store\(\{ a: 1 \}\)/);
  });
});

describe("a store only client code reaches", () => {
  const files = (store: string): Record<string, string> => ({
    ...devFiles,
    "src/late.ts": `${store}\nexport const add = () => { late.n += 1; };\n`,
    "src/button.tsx": 'import { add } from "./late.ts";\nexport const Button = () => <button onClick={() => add()}>x</button>;\n',
    "src/pages/index.tsx": 'import { Button } from "../button.tsx";\nexport default () => <main><Button /></main>;\n',
  });
  after(() => removeSite("shared-edges-late"));
  test("reports its own errors", async () => {
    for (const [store, code] of [['export const late = $store({ n: 1 }, { persist: "local" });', "SS1420"], ["export const late = $store({ n: Number(process.env.N) });", "SS1134"]] as const) {
      const result = await build({ root: writeSite("shared-edges-late", files(store)) });
      assert.deepEqual(result.diagnostics.map((found) => found.code), [code]);
    }
  });
});
