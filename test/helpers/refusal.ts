import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { build } from "../../src/build/index.ts";
import { type Diagnostic, location } from "../../src/compiler/diagnostics/index.ts";

export async function refusedBuild(root: string): Promise<void> {
  throwRefusal((await build({ root })).diagnostics, root);
}

// Throws the one SS1900 of a module as `file:line:column: message`, and fails when there is any other error beside it.
export function throwRefusal(diagnostics: readonly Diagnostic[], root: string): void {
  const errors = diagnostics.filter(({ severity }) => severity === "error");
  const [found] = errors;
  if (found === undefined) return;
  assert.deepEqual(errors.map(({ code, message }) => `${code} ${message}`), [`SS1900 ${found.message}`]);
  assert.equal(found.message.split("\n").length, 2, found.message);
  assert.ok((found.fix ?? "") !== "", "a fix");
  throw new Error(`${location(readFileSync(join(root, found.file), "utf8"), found.file, found.start)}: ${found.message.split("\n")[0]}`);
}
