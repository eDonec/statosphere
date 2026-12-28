import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { after, describe, test } from "node:test";
import { type Diagnostic, type DiagnosticCode, definitions, format } from "../src/compiler/diagnostics/index.ts";
import { type Emitter, openEmitter } from "./helpers/emit.ts";
import { copySite, removeSite, repoRoot } from "./helpers/site.ts";

describe("format", () => {
  test("prints the code, the location, the code frame, the message, the fix and the docs link", () => {
    const source = [
      "export function Cart() {",
      ...Array.from({ length: 11 }, () => ""),
      "  function add(item: string) {",
      "    items.push(item);",
      "  }",
      "}",
      "",
    ].join("\n");
    const start = source.indexOf("items.push");
    const diagnostic: Diagnostic = {
      code: "SS1102",
      severity: "error",
      file: "src/components/cart.tsx",
      start,
      end: start + "items.push(item)".length,
      message: "State is replaced, never mutated. `push` changes the array in place,\nso nothing would update.",
      fix: "items = [...items, item];",
    };
    assert.equal(
      format(diagnostic, source),
      [
        "SS1102  src/components/cart.tsx:14:5",
        "",
        "  14 |     items.push(item);",
        "     |     ^^^^^^^^^^^^^^^^",
        "  State is replaced, never mutated. `push` changes the array in place,",
        "  so nothing would update.",
        "",
        "  Fix:  items = [...items, item];",
        "",
        "  Docs: npx statosphere guide SS1102",
        "        https://statosphere.dev/diagnostics/ss1102",
        "",
      ].join("\n"),
    );
  });

  test("keeps tabs in the underline, stops it at the line end and leaves out a missing fix", () => {
    const source = "<div>\r\n\t<p>one\r\ntwo</p>\r\n</div>\r\n";
    const start = source.indexOf("<p>");
    const diagnostic: Diagnostic = {
      code: "SS3010",
      severity: "warning",
      file: "src/pages/index.tsx",
      start,
      end: source.indexOf("</p>"),
      message: "An inline style is blocked by the policy.",
    };
    assert.equal(
      format(diagnostic, source),
      [
        "SS3010  src/pages/index.tsx:2:2",
        "",
        "  2 | \t<p>one",
        "    | \t^^^^^^",
        "  An inline style is blocked by the policy.",
        "",
        "  Docs: npx statosphere guide SS3010",
        "        https://statosphere.dev/diagnostics/ss3010",
        "",
      ].join("\n"),
    );
  });
});

const fixturesRoot = join(repoRoot, "fixtures", "diagnostics");

const folders = existsSync(fixturesRoot)
  ? readdirSync(fixturesRoot)
      .filter((name) => /^ss\d{4}$/.test(name) && statSync(join(fixturesRoot, name)).isDirectory())
      .sort()
  : [];

type Shape = "single" | "project" | "browser";

function shapeOf(folder: string, code: number): Shape {
  if (code >= 4000) return "browser";
  if (existsSync(join(folder, "trigger")) && existsSync(join(folder, "near-miss"))) return "project";
  if (existsSync(join(folder, "trigger.tsx")) && existsSync(join(folder, "near-miss.tsx"))) return "single";
  throw new Error(`${folder} holds neither trigger.tsx and near-miss.tsx nor trigger/ and near-miss/.`);
}

interface BuildModule {
  build(options: { root: string }): Promise<{ diagnostics: readonly Diagnostic[] }>;
}

async function buildProject(name: string, from: string): Promise<readonly Diagnostic[]> {
  const specifier = pathToFileURL(join(repoRoot, "src", "build", "index.ts")).href;
  const { build } = (await import(specifier)) as BuildModule;
  try {
    return (await build({ root: copySite(name, from) })).diagnostics;
  } finally {
    removeSite(name);
  }
}

const singleFiles: Record<string, string> = {};
for (const name of folders) {
  const folder = join(fixturesRoot, name);
  if (shapeOf(folder, Number(name.slice(2))) !== "single") continue;
  for (const side of ["trigger", "near-miss"]) {
    singleFiles[`${name}/${side}.tsx`] = readFileSync(join(folder, `${side}.tsx`), "utf8");
  }
}

let emitter: Emitter | undefined;
after(() => emitter?.close());

async function compileSingleFile(name: string, side: string): Promise<readonly Diagnostic[]> {
  emitter ??= openEmitter("diagnostics-single", singleFiles);
  return emitter.emit(`${name}/${side}.tsx`, { file: `${side}.tsx` }).diagnostics;
}

async function run(folder: string, name: string, shape: Exclude<Shape, "browser">, side: string) {
  return shape === "project"
    ? buildProject(`diagnostics-${name}-${side}`, join(folder, side))
    : compileSingleFile(name, side);
}

describe("diagnostics fixtures", () => {
  for (const name of folders) {
    const folder = join(fixturesRoot, name);
    const code = `SS${name.slice(2)}` as DiagnosticCode;
    const shape = shapeOf(folder, Number(name.slice(2)));
    if (shape === "browser") continue;

    test(`${code} has a definition`, () => {
      assert.ok(definitions.has(code), `${code} is registered in src/compiler/diagnostics/index.ts`);
    });

    test(`${code} trigger reports exactly ${code}`, async () => {
      const diagnostics = await run(folder, name, shape, "trigger");
      assert.ok(diagnostics.length > 0, "the trigger reports something");
      assert.deepEqual([...new Set(diagnostics.map((d) => d.code))], [code]);
      if (shape !== "single") return;
      const length = (singleFiles[`${name}/trigger.tsx`] ?? "").length;
      for (const diagnostic of diagnostics) {
        assert.equal(diagnostic.message.split("\n").length, 2, `two-line message: ${diagnostic.message}`);
        assert.ok((diagnostic.fix ?? "").trim() !== "", "a fix");
        assert.equal(diagnostic.file, "trigger.tsx");
        assert.ok(0 <= diagnostic.start && diagnostic.start < diagnostic.end && diagnostic.end <= length, "a range inside the trigger file");
      }
    });

    test(`${code} near miss reports nothing`, async () => {
      assert.deepEqual(await run(folder, name, shape, "near-miss"), []);
    });
  }
});
