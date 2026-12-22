import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, describe, test } from "node:test";
import { repoRoot } from "./helpers/site.ts";

const biome = join(repoRoot, "node_modules", "@biomejs", "biome", "bin", "biome");

const statement = /A top-level statement in src\/client\//;
const mutable = /A top-level let or var in src\/client\//;
const call = /A top-level call or new in src\/client\//;
const secondWeakMap = /already holds its one allowed module-level WeakMap/;
const strayWeakMap = /Only src\/client\/props\.ts and src\/client\/context\.ts may hold a module-level WeakMap/;

const probe = "src/client/probe.ts";
const oneWeakMap = "const seen = new WeakMap<object, string>();\nexport const read = (key: object) => seen.get(key);\n";

const refused: [name: string, path: string, source: string, message: RegExp][] = [
  ["a call", probe, "start();\n", statement],
  ["an assignment", probe, "globalThis.name = 'a';\n", statement],
  ["a new expression", probe, "new Thing();\n", statement],
  ["an await", probe, "await ready;\nexport {};\n", statement],
  ["a call in a top-level block", probe, "if (globalThis.name) {\n  start();\n}\n", statement],
  ["a let", probe, "let count = 0;\nexport const next = () => ++count;\n", mutable],
  ["an exported let", probe, "export let count = 0;\n", mutable],
  ["a var", probe, "var count = 0;\nexport const next = () => ++count;\n", mutable],
  ["a const holding a new Map", probe, "export const x = new Map();\n", call],
  ["a const holding the result of a call", probe, "export const x = make();\n", call],
  ["a const holding a call under a cast", probe, "export const x = make() as string;\n", call],
  ["a const holding an object with a call in it", probe, "export const x = { a: make() };\n", call],
  ["a const holding a tagged template", probe, "export const x = make`a`;\n", call],
  ["a const holding an awaited value", probe, "export const x = await ready;\n", call],
  ["a default export of a call", probe, "export default make();\n", call],
  ["a WeakMap in another file", probe, oneWeakMap, strayWeakMap],
  ["a WeakMap in a props.ts of a subfolder", "src/client/nested/props.ts", oneWeakMap, strayWeakMap],
];

for (const file of ["props", "context"]) {
  const path = `src/client/${file}.ts`;
  refused.push(
    [`a second WeakMap in ${file}.ts`, path, `${oneWeakMap}export const more = new WeakMap();\n`, secondWeakMap],
    [`two WeakMaps in one declaration in ${file}.ts`, path, "export const a = new WeakMap(), b = new WeakMap();\n", secondWeakMap],
    [`a Map in ${file}.ts`, path, "export const x = new Map();\n", call],
    [`a call that fills the WeakMap of ${file}.ts`, path, "export const x = new WeakMap(make());\n", call],
  );
}

const accepted: readonly [name: string, path: string, source: string][] = [
  ["one WeakMap in props.ts", "src/client/props.ts", oneWeakMap],
  ["one WeakMap in context.ts", "src/client/context.ts", oneWeakMap],
  [
    "a WeakMap local to a function before the one of props.ts",
    "src/client/props.ts",
    `export const local = () => {\n  const own = new WeakMap();\n  return own;\n};\n${oneWeakMap}`,
  ],
  ["a const string", probe, 'export const x = "a";\n'],
  ["a const number", probe, "export const x = 1;\n"],
  ["a const regular expression", probe, "export const x = /a/;\n"],
  ["an exported arrow function", probe, "export const x = (a = make()) => {\n  let b = a;\n  b = make(b);\n  return new Map([[b, a]]);\n};\n"],
  ["a function expression", probe, "export const x = function () {\n  start();\n};\n"],
  ["an exported function declaration", probe, "export function x() {\n  start();\n  return new Map();\n}\n"],
  ["a default-exported function", probe, "export default function () {\n  start();\n}\n"],
  ["imports and types", probe, 'import type { A } from "./a.ts";\nexport type B = A;\nexport interface C {\n  a: B;\n}\n'],
];

describe("src/client/ has no top-level side effect and no module-level state", () => {
  let site = "";

  before(() => {
    site = mkdtempSync(join(tmpdir(), "statosphere-lint-rule-"));
    copyFileSync(join(repoRoot, "biome.json"), join(site, "biome.json"));
    cpSync(join(repoRoot, "lint-rules"), join(site, "lint-rules"), { recursive: true });
  });

  after(() => {
    rmSync(site, { recursive: true, force: true });
  });

  function lint(filePath: string, source: string) {
    const absolute = join(site, filePath);
    mkdirSync(dirname(absolute), { recursive: true });
    writeFileSync(absolute, source);
    const result = spawnSync(process.execPath, [biome, "lint", "--colors=off", filePath], { cwd: site, encoding: "utf8" });
    return { status: result.status, output: `${result.stdout}${result.stderr}` };
  }

  for (const [name, path, source, message] of refused) {
    test(`refused: ${name}`, () => {
      const { status, output } = lint(path, source);
      assert.notEqual(status, 0, output);
      assert.match(output, message);
    });
  }

  for (const [name, path, source] of accepted) {
    test(`accepted: ${name}`, () => {
      const { status, output } = lint(path, source);
      assert.equal(status, 0, output);
      assert.match(output, /Checked 1 file/);
    });
  }

  for (const file of readdirSync(join(repoRoot, "src", "client")).filter((name) => name.endsWith(".ts"))) {
    test(`accepted: the real ${file}`, () => {
      const { status, output } = lint(`src/client/${file}`, readFileSync(join(repoRoot, "src", "client", file), "utf8"));
      assert.equal(status, 0, output);
    });
  }

  test("does not fire outside src/client/", () => {
    const source = "start();\nlet count = 0;\nexport const next = () => ++count;\nexport const a = new Map();\nexport const b = new WeakMap();\n";
    const inside = lint(probe, source).output;
    for (const message of [statement, mutable, call, strayWeakMap]) assert.match(inside, message);
    for (const folder of ["src", "src/render", "src/clients", "src/compiler/client", "test", "scripts"]) {
      const { status, output } = lint(`${folder}/probe.ts`, source);
      assert.equal(status, 0, `${folder}:\n${output}`);
      assert.match(output, /Checked 1 file/);
    }
  });
});
