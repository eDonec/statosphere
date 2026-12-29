import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { build } from "../src/build/index.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const site = "row-starts";
const store = "../stores/list.ts";
const input = '<input value={item.text} onInput={(e) => (last = e.currentTarget.value)} />';
const own = (name: string, start: string, list = "items", more = ""): string =>
  `import { rows } from "${store}";\nexport function ${name}() {\n  let last = $state("");\n  let items = $state<{ id: number; text: string }[]>(${start});\n  ${more}\n  return <div><b onClick={() => { items = [{ id: 2, text: last }]; rows.none = items; rows.some = items; }}>{last}</b><ul>{${list}.map((item) => <li key={item.id}>${input}</li>)}</ul></div>;\n}\n`;
const part = (name: string): string => `export function ${name}({ text }: { text: string }) {\n  let own = $state("");\n  return <li><input value={text} onInput={(e) => (own = e.currentTarget.value)} /><i>{own}</i></li>;\n}\n`;
const parted = (name: string, list: string): string =>
  `import { rows } from "${store}";\nimport { ${name}Row } from "./rows.tsx";\nexport function ${name}() {\n  return <div><b onClick={() => { rows.none = [{ id: 2, text: "b" }]; rows.some = []; }}>x</b>${list}</div>;\n}\n`;
const rowsOf = (name: string, field: string): string => `<ul>{rows.${field}.map((item) => <${name}Row key={item.id} text={item.text} />)}</ul>`;
const one = '[{ id: 1, text: "a" }]';

const cases: readonly (readonly [name: string, met: boolean, code: string])[] = [
  ["Empty", false, own("Empty", "[]")],
  ["EmptyChain", false, own("EmptyChain", "[] as { id: number; text: string }[]", "shown", "const shown = $derived(items.filter((item) => item.id > 0).slice(0, 5));")],
  ["EmptyStore", false, own("EmptyStore", one, "rows.none")],
  ["Filled", true, own("Filled", one)],
  ["FilledChain", true, own("FilledChain", one, "shown", "const shown = $derived(items.filter((item) => item.id > 0));")],
  ["FilledStore", true, own("FilledStore", "[]", "rows.some")],
  ["Given", true, own("Given", "start").replace("Given()", `Given({ start = ${one} }: { start?: { id: number; text: string }[] })`)],
  ["PartEmpty", false, parted("PartEmpty", rowsOf("PartEmpty", "none"))],
  ["PartFilled", true, parted("PartFilled", rowsOf("PartFilled", "some"))],
  ["PartBoth", true, parted("PartBoth", rowsOf("PartBoth", "none") + rowsOf("PartBoth", "some"))],
];

let dist = "";
before(async () => {
  const root = writeSite(site, {
    ...devFiles,
    "src/stores/list.ts": `export const rows = $store({ none: [] as { id: number; text: string }[], some: ${one} });\n`,
    "src/components/rows.tsx": ["PartEmpty", "PartFilled", "PartBoth"].map((name) => part(`${name}Row`)).join(""),
    ...Object.fromEntries(cases.map(([name, , code]) => [`src/components/${name}.tsx`, code])),
    "src/pages/index.tsx": `${cases.map(([name]) => `import { ${name} } from "../components/${name}.tsx";\n`).join("")}export default function Page() {\n  return <main>${cases.map(([name]) => `<${name} />`).join("")}</main>;\n}\n`,
  });
  const { diagnostics } = await build({ root });
  assert.deepEqual(diagnostics, []);
  dist = join(root, "dist", "_stato");
});
after(() => removeSite(site));

for (const [name, met] of cases) {
  test(`a control in a row of ${name} ${met ? "takes what came before the script" : "has no code for what cannot have been there"}`, () => {
    const file = readdirSync(dist).find((entry) => entry.replaceAll("_", "").startsWith(`${name.toLowerCase()}-`));
    assert.ok(file, `a chunk for ${name}`);
    assert.equal(/\.isConnected&&/.test(readFileSync(join(dist, file), "utf8")), met);
  });
}
