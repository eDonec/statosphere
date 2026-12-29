import assert from "node:assert/strict";
import { after, test } from "node:test";
import { openEmitter } from "./helpers/emit.ts";
import { removeSite } from "./helpers/site.ts";

const name = "changed-at-load";
const own = (read: string, more = ""): string => `export function Own() {\n  let n = $state(0);\n  ${more}\n  return <p onClick={() => { n = ${read}; }}>{n}</p>;\n}\n`;
const quiet = own("n + 1");
const page = (jsx: string): string => `export default function Page() {\n  return <main>${jsx}<Own /></main>;\n}\n`;
const row =
  `let mark = 'x';\nmark = 'y';\nfunction Row({ name }: { name: string }) {\n  return <li>{name + mark}</li>;\n}\nexport function Own() {\n  let names = $state(["a"]);\n  return <ul onClick={() => { names = [...names, "b"]; }}>{names.map((name) => <Row key={name} name={name} />)}</ul>;\n}\n`;

const refused: Readonly<Record<string, readonly [source: string, name: string, statement: string, line: number]>> = {
  assigned: [`let size = 1;\nsize = 2;\n${own("size")}`, "size", "size = 2;", 2],
  after: [`let size = 1;\n${own("size")}size += 1;\n`, "size", "size += 1;", 7],
  condition: [`let size = 1;\nif (Date.now() > 0) size = 2;\n${own("size")}`, "size", "if (Date.now() > 0) size = 2;", 2],
  filled: [`const map = new Map<string, number>();\nfor (const key of ["a"]) {\n  map.set(key, 1);\n}\n${own("map.size")}`, "map", 'for (const key of ["a"]) {', 2],
  callback: [`const list: number[] = [];\n[1, 2].forEach((one) => list.push(one));\n${own("list.length")}`, "list", "[1, 2].forEach((one) => list.push(one));", 2],
  called: [`const list: number[] = [];\nfunction add() {\n  list.push(1);\n}\nconst fill = () => add();\nfill();\n${own("list.length")}`, "list", "fill();", 6],
  through: [`let size = 1;\nsize = 2;\nconst twice = () => size * 2;\n${own("twice()")}`, "size", "size = 2;", 2],
  field: [`const config = { size: 1 };\nconfig.size = 2;\n${own("config.size")}`, "config", "config.size = 2;", 2],
  bound: [`const list: number[] = [];\nlist.push(1);\nexport function Own() {\n  let on = $state(false);\n  return <p title={on ? String(list.length) : ""} onClick={() => { on = true; }}>x</p>;\n}\n`, "list", "list.push(1);", 2],
  imported: [`import { shared } from "./shared.ts";\nshared.push(1);\n${own("shared.length")}`, "shared", "shared.push(1);", 2],
};
const kept: Readonly<Record<string, string>> = {
  counted: `let count = 0;\nconst next = () => (count += 1);\n${own("next() + count")}`,
  build: `const map = new Map<string, number>();\nfor (const key of ["a"]) map.set(key, 1);\nmap.set("b", 2);\n${quiet}${page("<b>{map.size}</b>")}`,
  list: `const list: string[] = [];\nlist.push("a");\nlist.push("b");\n${quiet}${page("<ul>{list.map((one) => <li>{one}</li>)}</ul>")}`,
  captured: `let size = 1;\nsize = 2;\n${own("held", "const held = size;")}`,
  shadowed: `let size = 1;\n{\n  let size = 3;\n  size = 4;\n}\n${own("size")}`,
  beside: `let one = 1, two = 2;\ntwo = 3;\n${own("one")}`,
  called: `const list: number[] = [];\nfunction fill() {\n  let at = 0;\n  at += 1;\n  list.push(at);\n}\nfill();\n${own("n + 1")}`,
  projection: `const items = [{ id: "a", text: "A" }];\nitems.push({ id: "b", text: "B" });\nexport function Own() {\n  let word = $state("");\n  return <div><input value={word} onInput={(event) => { word = event.currentTarget.value; }} /><ul>{items.filter((item) => item.text.includes(word)).map((item) => <li key={item.id}>{item.text}</li>)}</ul></div>;\n}\n`,
  made: `const make = () => {\n  const list: number[] = [];\n  list.push(1);\n  return list;\n};\nconst list = make();\n${own("list.length")}`,
};

const files = Object.fromEntries([["row.tsx", row], ...Object.entries(refused).map(([key, [source]]) => [`refused-${key}.tsx`, source]), ...Object.entries(kept).map(([key, source]) => [`kept-${key}.tsx`, source])]);
const emitter = openEmitter(name, { ...files, "shared.ts": "export const shared: number[] = [];\n" });
after(() => {
  emitter.close();
  removeSite(name);
});

for (const [key, [, read, statement, line]] of Object.entries(refused)) {
  test(`client code that reads a value which a bare statement changes is SS1134: ${key}`, () => {
    const { diagnostics } = emitter.emit(`refused-${key}.tsx`);
    assert.deepEqual(diagnostics.map(({ code }) => code), ["SS1134"], JSON.stringify(diagnostics));
    assert.ok(diagnostics[0]?.message.includes(`reads \`${read}\`, which \`${statement}\` in line ${line} changes`), diagnostics[0]?.message);
  });
}
for (const key of Object.keys(kept)) {
  test(`a value that the browser has right, or never reads, stays: ${key}`, () => {
    assert.deepEqual(emitter.emit(`kept-${key}.tsx`).diagnostics, []);
  });
}
test("so is a row of a component", () => {
  const { diagnostics } = emitter.part("row.tsx", "Row");
  assert.deepEqual(diagnostics.map(({ code }) => code), ["SS1134"]);
  assert.match(diagnostics[0]?.message ?? "", /^The component `Row`, which runs in the browser because a client-list row uses it, reads `mark`, which `mark = 'y';` in line 2/);
});
