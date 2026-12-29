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
// `total` is read once in each function and once in the markup, and only `even` is called there: three times in a flush.
const recursive = (first: string, second: string, own: string): string => `const f = (n: number) => n * 2;
export function Turns() {
  let a = $state(1);
  const total = $derived(f(a));
  ${first}
  ${second}
  return <p title={String(even(4))} onClick={() => (a += 1)}>${own}</p>;
}
`;
const even = "const even = (n: number): number => (n === 0 ? total : odd(n - 1));";
const odd = "const odd = (n: number): number => (n === 0 ? total : even(n - 1));";
const alone = "const even = (n: number): number => (n === 0 ? total : even(n - 1));";

const open: Emitter[] = [];
const opened = (name: string, files: Record<string, string>): Emitter => {
  const emitter = openEmitter(name, files);
  open.push(emitter);
  return emitter;
};
after(() => {
  for (const emitter of open) emitter.close();
});

test("a long chain of derived constants, each read three times by the next, is analysed at once", { timeout: 20_000 }, () => {
  const emitter = opened("derived-chain", { "warm.tsx": chain(2, 3), "long.tsx": chain(40, 3) });
  emitter.emit("warm.tsx");
  const started = performance.now();
  const { diagnostics, client } = emitter.emit("long.tsx");
  assert.deepEqual(diagnostics, []);
  assert.ok(client?.code.includes("$c_d0"));
  assert.ok(performance.now() - started < 5000);
});

test("the reads of a derived constant in functions that call each other are counted on every way into them", { timeout: 20_000 }, () => {
  const files = {
    "three.tsx": recursive(even, odd, "{total}"),
    "turned.tsx": recursive(odd, even, "{total}"),
    "two.tsx": recursive(even, odd, "x"),
    "alone.tsx": recursive(alone, "", "{total}"),
  };
  const emitter = opened("derived-recursion", files);
  const isKept = (path: string): boolean => {
    const { diagnostics, client } = emitter.emit(path);
    assert.deepEqual(diagnostics, []);
    return client?.code.includes("$c_total") === true;
  };
  assert.deepEqual(Object.keys(files).map((path) => [path, isKept(path)]), [["three.tsx", true], ["turned.tsx", true], ["two.tsx", false], ["alone.tsx", false]]);
});
