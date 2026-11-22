import type { Capture, ComponentModel, Range } from "../analyse/model.ts";
import type { Splice } from "../splice.ts";
import { writeListeners } from "./events.ts";
import { needsFlush, writeFlush } from "./flush.ts";

export const indent = "  ";

export function captureLocal(component: ComponentModel, capture: Capture, source: string): string {
  const text = source.slice(capture.expression.start, capture.expression.end);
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
  for (const marker of lookups(component, flush)) {
    const element = component.elements.find((e) => e.marker === marker);
    if (element?.count !== "one") throw new Error(`Marker ${marker} of ${component.name} has no lookup the emitter writes yet.`);
    out.insert(`${indent}const ${lookupName(marker)} = $root.querySelector("[data-r=${component.id}${marker}]");\n`);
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
