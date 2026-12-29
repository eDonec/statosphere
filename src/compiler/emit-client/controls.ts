import type { ComponentModel, ControlRead } from "../analyse/model.ts";
import type { Splice } from "../splice.ts";
import { indent, lookupName } from "./attach.ts";
import { sendsOf } from "../analyse/shared.ts";
import { hasDirty } from "./flush.ts";

export function hasControls({ controls }: ComponentModel): boolean {
  return controls.reads.length > 0 || controls.written !== 0;
}

export const controlRead = ({ state, element, property, number }: ControlRead): string => `${state} = ${number ? "+" : ""}${lookupName(element)}.${property}`;

export function writeSync(out: Splice, component: ComponentModel): void {
  if (!hasControls(component)) return;
  const { reads, written } = component.controls;
  const depth = indent.repeat(2);
  const dirty = hasDirty(component);
  out.insert(`${indent}const $sync = () => {\n`);
  if (dirty && written !== 0) out.insert(`${depth}$dirty |= ${written};\n`);
  for (const control of reads) {
    const { state, mask } = control;
    const read = controlRead(control);
    const sent = sendsOf(component, mask);
    const tell = sent === 0 ? "" : `$out |= ${sent}`;
    if (dirty) out.insert(`${depth}if (${state} !== (${read})) $dirty |= ${mask}${tell && `, ${tell}`};\n`);
    else out.insert(written === 0 ? `${depth}if (${state} !== (${read})) ${tell && `${tell}, `}$flush();\n` : `${depth}${tell ? `if (${state} !== (${read})) ${tell}` : read};\n`);
  }
  if (dirty || written !== 0) out.insert(`${depth}${written === 0 ? "if ($dirty) " : ""}$flush();\n`);
  out.insert(`${indent}};\n${indent}$sync();\n`);
  out.insert(`${indent}addEventListener("pageshow", $sync${component.removable ? ", { signal: $stop.signal }" : ""});\n`);
}
