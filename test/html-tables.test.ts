import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { bubblingEvents, nonBubblingEvents } from "../src/compiler/html-tables.ts";
import { repoRoot } from "./helpers/site.ts";

test("each event of the types is in one of the two lists of events, and no other is", () => {
  const types = readFileSync(join(repoRoot, "src", "types", "jsx.d.ts"), "utf8");
  const typed = [...types.matchAll(/^\s+on([A-Z][A-Za-z]*):/gm)].map(([, name = ""]) => name.toLowerCase());
  assert.deepEqual([...bubblingEvents, ...nonBubblingEvents].sort(), [...new Set(typed)].sort());
});
