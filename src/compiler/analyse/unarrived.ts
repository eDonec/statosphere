import type { ClientList, ComponentModel } from "./model.ts";

type Marked = Pick<ComponentModel, "states" | "bindings" | "conditionals" | "projections" | "lists">;

// A bit that no state has. `$live` has the one before it.
export const ownBitOf = ({ states }: Marked): number => (states.length < 30 ? 1 << (states.length + 1) : 0);

// Whether a flush of these bits would write a live prop that has no first value, in something else than what `own` holds.
export function writesUnarrived({ states, bindings, conditionals, projections, lists }: Marked, bits: number, own: readonly object[] = []): boolean {
  const unarrived = states.reduce((all, { origin, bit, capture }) => (origin === "live" && capture === undefined ? all | (1 << bit) : all), 0);
  return [...bindings, ...conditionals, ...projections, ...lists].some((read) => (read.mask & bits) !== 0 && (read.mask & unarrived) !== 0 && !own.includes(read));
}

// Whether its rows need a first pass at attach.
export const hasInstances = (list: ClientList): boolean => list.keeps || [list, ...list.shapes].some(({ parts }) => parts.some(({ instance }) => instance));
