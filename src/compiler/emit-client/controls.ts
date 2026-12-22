import type { ComponentModel } from "../analyse/model.ts";
import type { Splice } from "../splice.ts";
import { indent, lookupName } from "./attach.ts";
import { hasEffectsInFlush } from "./effects.ts";
import { hasDirty } from "./flush.ts";

export function writeControlReads(out: Splice, component: ComponentModel): void {
  const { reads, written } = component.controls;
  for (const { state, mask, element, property, number } of reads) {
    const read = `${state} = ${number ? "+" : ""}${lookupName(element)}.${property}`;
    if (hasDirty(component)) out.insert(`${indent}if (${state} !== (${read})) $dirty |= ${mask};\n`);
    else out.insert(written === 0 ? `${indent}const $late = ${state} !== (${read});\n` : `${indent}${read};\n`);
  }
}

// In a component with effects, the flush that runs them for the first time does this.
export function writeControlFlush(out: Splice, component: ComponentModel): void {
  const { reads, written } = component.controls;
  if ((reads.length === 0 && written === 0) || hasEffectsInFlush(component)) return;
  if (written !== 0) out.insert(`${indent}$flush();\n`);
  else out.insert(`${indent}if (${hasDirty(component) ? "$dirty" : "$late"}) $flush();\n`);
}
