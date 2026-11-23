import type { Binding, ComponentModel } from "../analyse/model.ts";
import type { Splice } from "../splice.ts";
import { copyCode, elementOf, indent, lookupName, writeLoopLocals } from "./attach.ts";
import { bindingStatement } from "./bindings.ts";

const valueSlot = "\u0000";

export function needsFlush(component: ComponentModel): boolean {
  return component.bindings.length > 0 && component.handlers.some((handler) => handler.assignsMask !== 0);
}

export function hasDirty(component: ComponentModel): boolean {
  return needsFlush(component) && component.flush.blocks.some((block) => block.mask !== undefined);
}

function writeValue(out: Splice, component: ComponentModel, source: string, binding: Binding): void {
  const { target } = binding;
  if (target.kind !== "class" || target.form !== "literal") {
    copyCode(out, component, source, binding.expression);
    return;
  }
  out.insert("[");
  target.entries.forEach((entry, at) => {
    if (at > 0) out.insert(", ");
    if (entry.name === undefined) {
      copyCode(out, component, source, entry.value);
      return;
    }
    out.insert("(");
    copyCode(out, component, source, entry.value);
    out.insert(`) && ${JSON.stringify(entry.name)}`);
  });
  out.insert('].filter(Boolean).join(" ")');
}

function writeStatement(out: Splice, component: ComponentModel, source: string, binding: Binding, el: string, depth: string): void {
  const html = binding.element === -1 ? component.rootHtml : (elementOf(component, binding.element)?.html ?? true);
  const parts = bindingStatement(binding.target, binding.shape, html, el, valueSlot).split(valueSlot);
  out.insert(depth);
  parts.forEach((part, at) => {
    if (at > 0) writeValue(out, component, source, binding);
    out.insert(part);
  });
  out.insert(";\n");
}

function groups(component: ComponentModel, indices: readonly number[]): Binding[][] {
  const found: Binding[][] = [];
  for (const index of indices) {
    const binding = component.bindings[index];
    if (binding === undefined) continue;
    const last = found.at(-1);
    if (last !== undefined && last[0]?.element === binding.element) last.push(binding);
    else found.push([binding]);
  }
  return found;
}

function writeBlock(out: Splice, component: ComponentModel, source: string, indices: readonly number[], depth: string): void {
  for (const group of groups(component, indices)) {
    const marker = group[0]?.element ?? -1;
    if (elementOf(component, marker)?.count !== "many") {
      for (const binding of group) writeStatement(out, component, source, binding, lookupName(marker), depth);
      continue;
    }
    out.insert(`${depth}${lookupName(marker)}.forEach(($el) => {\n`);
    const ranges = group.map((binding) => binding.expression);
    writeLoopLocals(out, component, source, marker, "$el", ranges, depth + indent);
    for (const binding of group) writeStatement(out, component, source, binding, "$el", depth + indent);
    out.insert(`${depth}});\n`);
  }
}

export function writeFlush(out: Splice, component: ComponentModel, source: string): void {
  out.insert(`${indent}const $flush = () => {\n`);
  const masked = hasDirty(component);
  if (masked) out.insert(`${indent.repeat(2)}const $mask = $dirty;\n${indent.repeat(2)}$dirty = 0;\n`);
  for (const block of component.flush.blocks) {
    if (!masked) {
      writeBlock(out, component, source, block.bindings, indent.repeat(2));
      continue;
    }
    out.insert(`${indent.repeat(2)}if ($mask & ${block.mask}) {\n`);
    writeBlock(out, component, source, block.bindings, indent.repeat(3));
    out.insert(`${indent.repeat(2)}}\n`);
  }
  out.insert(`${indent}};\n`);
}
