import assert from "node:assert/strict";
import { test } from "node:test";

test("a control in a row is judged where `performance` knows no navigation, as under Node", async () => {
  assert.equal("navigation" in performance, false);
  const { judge } = (await import(new URL("../src/client/early-hard.ts", import.meta.url).href)) as { judge(...given: unknown[]): unknown };
  const el = { localName: "input", name: "", type: "checkbox", matches: () => false, closest: () => ({}) };
  const run = ["change", () => undefined];
  assert.deepEqual(judge(false, el, false, [run], () => undefined), [run]);
});
