import type { ComponentModel } from "./model.ts";

type Marked = Pick<ComponentModel, "states" | "bindings" | "conditionals" | "projections" | "lists">;

// How many bits the state of a component takes. The props of a crowded one that no use gives state share one.
export const bitsOf = ({ states }: Pick<ComponentModel, "states">): number => states.reduce((all, { bit }) => Math.max(all, bit + 1), 0);

// A bit that no state has. `$live` has the one before it.
export const ownBitOf = (component: Marked): number => (bitsOf(component) < 30 ? 1 << (bitsOf(component) + 1) : 0);

// Whether a flush of these bits would write a live prop that has no first value, in something else than what `own` holds.
export function writesUnarrived({ states, bindings, conditionals, projections, lists }: Marked, bits: number, own: readonly object[] = []): boolean {
  const unarrived = states.reduce((all, { origin, bit, capture }) => (origin === "live" && capture === undefined ? all | (1 << bit) : all), 0);
  return [...bindings, ...conditionals, ...projections, ...lists].some((read) => (read.mask & bits) !== 0 && (read.mask & unarrived) !== 0 && !own.includes(read));
}
