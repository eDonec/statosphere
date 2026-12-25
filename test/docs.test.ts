import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { definitions } from "../src/compiler/diagnostics/index.ts";
import { repoRoot } from "./helpers/site.ts";

describe("docs/reference/diagnostics.md", () => {
  const page = readFileSync(join(repoRoot, "docs", "reference", "diagnostics.md"), "utf8");

  test("is what scripts/gen-diagnostics-doc.ts writes", () => {
    const out = join(repoRoot, ".tmp", "diagnostics.md");
    const run = spawnSync(process.execPath, [join(repoRoot, "scripts", "gen-diagnostics-doc.ts"), out], { encoding: "utf8" });
    assert.equal(run.status, 0, run.stderr);
    const fresh = readFileSync(out, "utf8");
    rmSync(out);
    assert.equal(page, fresh, "docs/reference/diagnostics.md differs from a fresh run of scripts/gen-diagnostics-doc.ts");
  });

  test("has a section, and so the anchor each printed link names, for every code", () => {
    assert.deepEqual([...page.matchAll(/^### (SS\d{4})$/gm)].map(([, code]) => code), [...definitions.keys()].sort());
  });
});
