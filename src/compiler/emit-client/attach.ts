import { dataVForm, iterationCaptures } from "../analyse/captures.ts";
import type { Capture, ComponentModel, MarkedElement, Range } from "../analyse/model.ts";
import type { Splice } from "../splice.ts";
import { writeListeners } from "./events.ts";
import { needsFlush, writeFlush } from "./flush.ts";

export const indent = "  ";

export function captureLocal(component: ComponentModel, capture: Capture, source: string): string {
  const text = source.slice(capture.expression.start, capture.expression.end);
  if (capture.scope === "iteration") return text.includes(".") ? `$p${capture.element}_${capture.slot}` : text;
  const fromState = component.states.some((state) => state.capture === capture.slot);
  return fromState || text.includes(".") ? `$p${capture.slot}` : text;
}

export function copyCode(out: Splice, component: ComponentModel, source: string, range: Range): void {
  const rewrites = component.captures
    .flatMap((capture) => {
      const local = captureLocal(component, capture, source);
      return capture.reads
        .filter((read) => range.start <= read.start && read.end <= range.end)
        .filter((read) => source.slice(read.start, read.end) !== local)
        .map((read) => ({ ...read, text: local }));
    })
    .sort((a, b) => a.start - b.start);
  let cursor = range.start;
  for (const rewrite of rewrites) {
    out.copy(cursor, rewrite.start);
    out.insert(rewrite.text, rewrite.start);
    cursor = rewrite.end;
  }
  out.copy(cursor, range.end);
}

export function lookupName(marker: number): string {
  return marker === -1 ? "$root" : `$e${marker}`;
}

export function elementOf(component: ComponentModel, marker: number): MarkedElement | undefined {
  return component.elements.find((e) => e.marker === marker);
}

const within = (ranges: readonly Range[]) => (read: Range): boolean =>
  ranges.some((range) => range.start <= read.start && read.end <= range.end);

export function readsLoop(component: ComponentModel, marker: number, ranges: readonly Range[]): boolean {
  const element = elementOf(component, marker);
  if (element === undefined) return false;
  const inside = within(ranges);
  return element.indexReads.some(inside) || iterationCaptures(component, marker).some((c) => c.reads.some(inside));
}

export function writeLoopLocals(
  out: Splice,
  component: ComponentModel,
  source: string,
  marker: number,
  el: string,
  ranges: readonly Range[],
  depth: string,
): void {
  const element = elementOf(component, marker);
  if (element === undefined) return;
  const inside = within(ranges);
  if (element.index !== undefined && element.indexReads.some(inside)) {
    out.insert(`${depth}const ${element.index} = +${el}.dataset.i;\n`);
  }
  const captures = iterationCaptures(component, marker);
  if (!captures.some((c) => c.reads.some(inside))) return;
  const locals = captures.map((capture) => captureLocal(component, capture, source));
  const form = dataVForm(captures.map((c) => c.shape));
  if (form === "s") out.insert(`${depth}const ${locals[0]} = ${el}.dataset.v;\n`);
  else if (form === "n") out.insert(`${depth}const ${locals[0]} = +${el}.dataset.v;\n`);
  else out.insert(`${depth}const [${locals.join(", ")}] = JSON.parse(${el}.dataset.v);\n`);
}

function writeCaptures(out: Splice, component: ComponentModel, source: string): void {
  const captures = component.captures.filter((capture) => capture.scope === "instance").sort((a, b) => a.slot - b.slot);
  if (captures.length === 0) return;
  const locals = captures.map((capture) => captureLocal(component, capture, source));
  out.insert(`${indent}const [${locals.join(", ")}] = JSON.parse($root.dataset.p);\n`);
}

function writeState(out: Splice, component: ComponentModel): void {
  for (const state of component.states) {
    out.insert(`${indent}let ${state.name}`, state.declaration.start);
    if (state.capture !== undefined) {
      out.insert(` = $p${state.capture}`);
    } else if (state.initialiser.start !== state.initialiser.end) {
      out.insert(" = ");
      out.copy(state.initialiser.start, state.initialiser.end);
    }
    out.insert(";\n");
  }
}

function writeClientFunctions(out: Splice, component: ComponentModel, source: string): void {
  for (const fn of component.clientFunctions) {
    out.insert(indent);
    copyCode(out, component, source, fn.declaration);
    out.insert("\n");
  }
}

function lookups(component: ComponentModel, flush: boolean): number[] {
  const used = new Set<number>();
  if (flush) for (const binding of component.bindings) used.add(binding.element);
  for (const handler of component.handlers) if (!handler.delegated) used.add(handler.element);
  used.delete(-1);
  return [...used].sort((a, b) => a - b);
}

function writeLookups(out: Splice, component: ComponentModel, flush: boolean): void {
  const markers = lookups(component, flush);
  const owned = component.nested && (markers.length > 0 || component.handlers.some((handler) => handler.delegated));
  if (owned) out.insert(`${indent}const $own = ($el) => $el.closest("[data-c]") === $root;\n`);
  for (const marker of markers) {
    const many = elementOf(component, marker)?.count === "many";
    const selector = JSON.stringify(`[data-r=${component.id}${marker}]`);
    let lookup: string;
    if (!component.nested) lookup = `$root.${many ? "querySelectorAll" : "querySelector"}(${selector})`;
    else lookup = `[...$root.querySelectorAll(${selector})].${many ? "filter" : "find"}($own)`;
    out.insert(`${indent}const ${lookupName(marker)} = ${lookup};\n`);
  }
}

export function writeAttach(out: Splice, component: ComponentModel, source: string): void {
  out.insert(`export function $${component.name}($root) {\n`, component.fn.start);
  writeCaptures(out, component, source);
  writeState(out, component);
  writeClientFunctions(out, component, source);
  const flush = needsFlush(component);
  writeLookups(out, component, flush);
  if (flush) writeFlush(out, component, source);
  writeListeners(out, component, source, flush);
  out.insert("}\n");
}
