import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

const biome = fileURLToPath(new URL("../node_modules/@biomejs/biome/bin/biome", import.meta.url));
const biomeConfig = fileURLToPath(new URL("../biome.json", import.meta.url));

describe("only src/compiler/ts/ imports typescript", () => {
  let site = "";

  before(() => {
    site = mkdtempSync(join(tmpdir(), "statosphere-lint-"));
    copyFileSync(biomeConfig, join(site, "biome.json"));
  });

  after(() => {
    rmSync(site, { recursive: true, force: true });
  });

  function lint(filePath: string, source: string) {
    const absolute = join(site, filePath);
    mkdirSync(dirname(absolute), { recursive: true });
    writeFileSync(absolute, source);
    const result = spawnSync(process.execPath, [biome, "lint", "--colors=off", filePath], {
      cwd: site,
      encoding: "utf8",
    });
    return { status: result.status, output: `${result.stdout}${result.stderr}` };
  }

  const imports = [
    'import ts from "typescript";\nexport const k = ts;\n',
    'import { SyntaxKind } from "typescript/lib/typescript";\nexport const k = SyntaxKind;\n',
    'import type { Node } from "typescript";\nexport type N = Node;\n',
    'export { createProgram } from "typescript";\n',
  ];

  for (const [index, source] of imports.entries()) {
    const first = source.split("\n")[0];

    test(`refused outside src/compiler/ts/: ${first}`, () => {
      for (const folder of ["src/compiler/analyse", "src/compiler", "src", "test", "scripts"]) {
        const { status, output } = lint(`${folder}/probe${index}.ts`, source);
        assert.notEqual(status, 0, `${folder} accepted it:\n${output}`);
        assert.match(output, /lint\/style\/noRestrictedImports/, output);
      }
    });

    test(`accepted inside src/compiler/ts/: ${first}`, () => {
      const { status, output } = lint(`src/compiler/ts/probe${index}.ts`, source);
      assert.equal(status, 0, output);
      assert.doesNotMatch(output, /noRestrictedImports/, output);
    });
  }
});
