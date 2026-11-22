import type { ComponentModel } from "../analyse/model.ts";
import type { Splice } from "../splice.ts";
import { copyCode, indent, lookupName } from "./attach.ts";
import { bindingStatement } from "./bindings.ts";

const valueSlot = "\u0000";

export function needsFlush(component: ComponentModel): boolean {
  return component.bindings.length > 0 && component.handlers.some((handler) => handler.assignsMask !== 0);
}

export function writeFlush(out: Splice, component: ComponentModel, source: string): void {
  out.insert(`${indent}const $flush = () => {\n`);
  for (const block of component.flush.blocks) {
    if (block.mask !== undefined) {
      throw new Error(`${component.name} has a flush plan with masks, which the emitter does not write yet.`);
    }
    for (const index of block.bindings) {
      const binding = component.bindings[index];
      if (binding === undefined) continue;
      const html = component.elements.find((e) => e.marker === binding.element)?.html ?? true;
      const parts = bindingStatement(binding.target, binding.shape, html, lookupName(binding.element), valueSlot).split(valueSlot);
      out.insert(indent.repeat(2));
      parts.forEach((part, at) => {
        if (at > 0) copyCode(out, component, source, binding.expression);
        out.insert(part);
      });
      out.insert(";\n");
    }
  }
  out.insert(`${indent}};\n`);
}
