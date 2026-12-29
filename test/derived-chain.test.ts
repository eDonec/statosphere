import assert from "node:assert/strict";
import { after, test } from "node:test";
import { type Emitter, openEmitter } from "./helpers/emit.ts";

const chain = (length: number, reads: number): string =>
  [
    "const f = (...a: number[]) => a.reduce((sum, x) => sum + x, 0);",
    "export function Chain() {",
    "  let a = $state(1);",
    "  const d0 = $derived(f(a));",
    ...Array.from({ length }, (_, at) => `  const d${at + 1} = $derived(f(${Array(reads).fill(`d${at}`).join(", ")}));`),
    `  return <p title={String(d${length})} onClick={() => (a += 1)}>{d${length}}</p>;`,
    "}",
    "",
  ].join("\n");
let emitter: Emitter | undefined;
after(() => emitter?.close());

test("a long chain of derived constants, each read three times by the next, is analysed at once", { timeout: 20_000 }, () => {
  emitter = openEmitter("derived-chain", { "warm.tsx": chain(2, 3), "long.tsx": chain(40, 3) });
  emitter.emit("warm.tsx");
  const started = performance.now();
  const { diagnostics, client } = emitter.emit("long.tsx");
  assert.deepEqual(diagnostics, []);
  assert.ok(client?.code.includes("$c_d0"));
  assert.ok(performance.now() - started < 5000);
});
