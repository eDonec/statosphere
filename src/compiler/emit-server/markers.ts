import type { ComponentModel, MarkedElement, Range } from "../analyse/model.ts";
import type { Splice } from "../splice.ts";
import { literal } from "./jsx.ts";

export function markerParts(component: ComponentModel, element: MarkedElement): readonly string[] {
  return [` data-r="${component.id}${element.marker}"`];
}

function copyChain(out: Splice, source: string, range: Range): void {
  const text = source.slice(range.start, range.end);
  let cursor = 0;
  for (const dot of text.matchAll(/\??\./g)) {
    out.copy(range.start + cursor, range.start + dot.index);
    out.insert("?.");
    cursor = dot.index + dot[0].length;
  }
  out.copy(range.start + cursor, range.end);
}

export function rootPart(out: Splice, component: ComponentModel, source: string): void {
  const captures = component.captures.filter((capture) => capture.scope === "instance").sort((a, b) => a.slot - b.slot);
  out.insert(`$c($ctx, ${literal(component.id)}, $file, [`);
  captures.forEach((capture, index) => {
    if (index > 0) out.insert(", ");
    const state = component.states.find((s) => s.capture === capture.slot);
    if (state !== undefined) out.insert(state.name, capture.expression.start);
    else copyChain(out, source, capture.expression);
  });
  out.insert(`], [${captures.map((capture) => capture.offset).join(", ")}])`);
}
