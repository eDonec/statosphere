import { deepEqual } from "node:assert/strict";
import { describe, it } from "node:test";
import { NamedValues, readersOf, settle } from "../src/compiler/analyse/settle.ts";

type Step = readonly [from: string, to: string];

function plain(steps: readonly Step[], start: readonly string[]): string[] {
  const found = new Set(start);
  for (let changed = true; changed; ) {
    changed = false;
    for (const [from, to] of steps) if (found.has(from) && !found.has(to)) changed = found.add(to).has(to);
  }
  return [...found];
}

function settled(steps: readonly Step[], start: readonly string[]): string[] {
  const found = new Set(start);
  settle(steps, readersOf(steps, ([from]) => [from]), ([from, to], mark) => {
    if (!found.has(from) || found.has(to)) return;
    found.add(to);
    mark(to);
  });
  return [...found];
}

describe("steps that run until none has news", () => {
  it("find the same in the same order as a loop over all of them", () => {
    let seed = 7;
    const next = (below: number): number => {
      seed = (seed * 48271) % 2147483647;
      return seed % below;
    };
    for (let round = 0; round < 300; round += 1) {
      const steps = Array.from({ length: next(40) }, (): Step => [`n${next(15)}`, `n${next(15)}`]);
      deepEqual(settled(steps, ["n0", "n1"]), plain(steps, ["n0", "n1"]));
    }
  });

  it("keep the names of each owner in the order they came", () => {
    const values = new NamedValues([["a\nb\nx", 1], ["a\nb\ny", 2], ["c\nx", 3]]);
    values.set("a\nb\nx", 4);
    deepEqual([values.namesOf("a\nb"), values.namesOf("c"), values.namesOf("d"), values.get("a\nb\nx")], [["x", "y"], ["x"], [], 4]);
  });
});
