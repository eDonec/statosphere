import type { ComponentModel } from "../analyse/model.ts";
import type { Splice } from "../splice.ts";
import { indent, lookupName } from "./attach.ts";
import { hasDirty } from "./flush.ts";

export function hasControls({ controls }: ComponentModel): boolean {
  return controls.reads.length > 0 || controls.written !== 0;
}

// Chromium puts the values of a restored page back after the script ran and before `pageshow`, with no event.
export function writeSync(out: Splice, component: ComponentModel): void {
  if (!hasControls(component)) return;
  const { reads, written } = component.controls;
  const depth = indent.repeat(2);
  const dirty = hasDirty(component);
  out.insert(`${indent}const $sync = () => {\n`);
  if (dirty && written !== 0) out.insert(`${depth}$dirty |= ${written};\n`);
  for (const { state, mask, element, property, number } of reads) {
    const read = `${state} = ${number ? "+" : ""}${lookupName(element)}.${property}`;
    if (dirty) out.insert(`${depth}if (${state} !== (${read})) $dirty |= ${mask};\n`);
    else out.insert(written === 0 ? `${depth}if (${state} !== (${read})) $flush();\n` : `${depth}${read};\n`);
  }
  if (dirty || written !== 0) out.insert(`${depth}${written === 0 ? "if ($dirty) " : ""}$flush();\n`);
  out.insert(`${indent}};\n${indent}$sync();\n`);
  out.insert(`${indent}addEventListener("pageshow", $sync${component.dev ? ", { signal: $stop.signal }" : ""});\n`);
}
