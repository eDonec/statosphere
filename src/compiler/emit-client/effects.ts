import { bitsOf } from "../analyse/unarrived.ts";
import { isPushed } from "../analyse/flush.ts";
import type { ClientBody, ComponentModel, Effect, Range } from "../analyse/model.ts";
import type { Splice } from "../splice.ts";
import { copyCode, indent, type Rewrite, trimBlock } from "./attach.ts";
import { hasControls } from "./controls.ts";
import { needsFlush, writeRun } from "./flush.ts";
import { memberLocal } from "./resource.ts";
import { hasStarted, holdsInstances, leaves, sharedReads } from "./shared.ts";

export function hasEffectsInFlush(component: ComponentModel): boolean {
  return needsFlush(component) && component.effects.some((effect) => effect.mask !== 0);
}

export function isReentrant(component: ComponentModel): boolean {
  if (needsFlush(component) && component.flush.reentrant) return true;
  return hasEffectsInFlush(component) && (component.row || component.removable || component.effects.some((effect) => effect.calls || effect.assigns !== 0 || effect.cleanup !== "none"));
}

// Whether a flush may happen before step 7 of the attach order.
export function isGated(component: ComponentModel): boolean {
  if (!hasEffectsInFlush(component)) return false;
  return component.held === true || component.dev || component.row || hasControls(component) || isPushed(component) || sharedReads(component).length > 0 || holdsInstances(component) || component.handlers.some((handler) => handler.fired !== undefined) || component.clients.some((client) => client.calls || client.assigns !== 0);
}

export function effectMask(component: ComponentModel): number {
  return hasEffectsInFlush(component) ? component.effects.reduce((all, effect) => all | effect.mask, 0) : 0;
}

// Whether its effects stop while a branch around it is hidden. A request goes on, as state does.
export const pauses = ({ hideable, effects }: ComponentModel): boolean => hideable && effects.some(({ resource }) => resource === undefined);

function firstBit(component: ComponentModel): number {
  return 1 << bitsOf(component);
}

interface Result {
  name: string;
  entry: Effect;
}

function resultOf(component: ComponentModel, entry: Effect, name: string, kept: boolean): Result | undefined {
  return entry.cleanup !== "none" && (kept || component.removable || component.ends || pauses(component)) ? { name, entry } : undefined;
}

function results(component: ComponentModel): Result[] {
  const kept = component.row || hasEffectsInFlush(component);
  return component.effects.map((entry, index) => resultOf(component, entry, `$u${index}`, kept)).filter((result) => result !== undefined);
}

export function lifecycleLocals(component: ComponentModel): string[] {
  return [
    ...(isReentrant(component) ? ["$busy"] : []),
    ...(isGated(component) ? ["$live"] : []),
    ...(pauses(component) && (component.row || hasEffectsInFlush(component) || component.effects.some(({ resource }) => resource !== undefined)) ? ["$off"] : []),
    ...results(component).map(({ name }) => name),
  ];
}

// The `return` a build leaves out: the cleanup of a body that never runs again.
export function removedRanges(component: ComponentModel): Range[] {
  const kept = results(component).map(({ entry }) => entry);
  return component.effects.flatMap((entry) =>
    entry.trailing === undefined || kept.includes(entry) ? [] : [entry.trailing.statement],
  );
}

function cleanupCall({ name, entry }: Result): string {
  const call = `(${name} = undefined);`;
  return entry.cleanup === "function" ? `${name}?.${call}` : `if (typeof ${name} === "function") ${name}${call}`;
}

function writeEntry(out: Splice, component: ComponentModel, source: string, entry: ClientBody | Effect, result: Result | undefined, depth: string): void {
  const resource = "resource" in entry && entry.resource !== undefined ? component.resources[entry.resource] : undefined;
  if (resource !== undefined) {
    out.insert(`${depth}${memberLocal(resource, "refresh")}();\n`);
    return;
  }
  const target = result === undefined ? "" : `${result.name} = `;
  const trailing = "trailing" in entry ? entry.trailing : undefined;
  if (entry.form === "expression") {
    if (result === undefined && "cleanup" in entry && entry.cleanup === "function") return;
    out.insert(depth + target);
    copyCode(out, component, source, entry.body);
    out.insert(";\n");
    return;
  }
  if (entry.form === "function") {
    const without: Rewrite[] = trailing === undefined || result !== undefined ? [] : [{ ...trailing.statement, write: () => undefined }];
    out.insert(`${depth}${target}(`);
    copyCode(out, component, source, entry.fn, without);
    out.insert(")();\n");
    return;
  }
  const inner = trimBlock(source, entry.body, trailing?.statement.start);
  if (inner.start < inner.end) {
    out.insert(depth);
    copyCode(out, component, source, inner);
    out.insert("\n");
  }
  if (trailing === undefined || result === undefined) return;
  out.insert(depth + target);
  copyCode(out, component, source, trailing.value);
  out.insert(";\n");
}

function writeOnce(out: Splice, component: ComponentModel, source: string, entry: ClientBody | Effect, result: Result | undefined, outer = indent): void {
  const flushes = entry.flushes && needsFlush(component);
  writeRun(out, outer, flushes, entry.guarded, entry.form === "block", (depth) => writeEntry(out, component, source, entry, result, depth));
}

export function writeClients(out: Splice, component: ComponentModel, source: string): void {
  for (const entry of component.clients) writeOnce(out, component, source, entry, undefined);
}

function writeOnceAll(out: Splice, component: ComponentModel, source: string): void {
  out.insert(`${indent}const $run = () => {\n`);
  component.effects.forEach((entry, index) => {
    const once = entry.resource !== undefined;
    if (once) out.insert(`${indent.repeat(2)}if ($off === undefined) {\n`);
    writeOnce(out, component, source, entry, resultOf(component, entry, `$u${index}`, true), indent.repeat(once ? 3 : 2));
    if (once) out.insert(`${indent.repeat(2)}}\n`);
  });
  out.insert(`${indent}};\n`);
}

export function writePause(out: Splice, component: ComponentModel, source: string): void {
  if (!pauses(component)) return;
  const [two, three] = [indent.repeat(2), indent.repeat(3)];
  const loops = hasEffectsInFlush(component);
  const first = firstBit(component);
  if (component.row && !loops) writeOnceAll(out, component, source);
  out.insert(`${indent}${component.row ? "const $watch = " : ""}$pause($root, ($on) => {\n`);
  if (component.row) out.insert(`${two}if ($on && $live && !$off) return;\n`);
  const off = lifecycleLocals(component).includes("$off");
  out.insert(`${two}if ($on) {\n`);
  if (loops) out.insert(`${three}$dirty |= ${component.row ? "$live = " : ""}${first};\n`);
  else out.insert(`${component.row ? `${three}$live = 1;\n` : ""}${three}$run();\n`);
  if (off) out.insert(`${three}$off &&= false;\n`);
  out.insert(`${two}} else {\n${off ? `${three}$off = true;\n` : ""}`);
  for (const result of results(component)) out.insert(`${three}${cleanupCall(result)}\n`);
  out.insert(`${two}}\n${needsFlush(component) ? `${two}$flush();\n` : ""}${indent}}${component.row ? ", document" : ""});\n`);
}

export function writeFirstEffects(out: Splice, component: ComponentModel, source: string, outer = indent): void {
  if (hasEffectsInFlush(component)) {
    out.insert(`${outer}$dirty = ${isGated(component) ? "$live = " : ""}${firstBit(component)};\n${outer}$flush();\n`);
    return;
  }
  if (pauses(component)) {
    if (!component.row) writeOnceAll(out, component, source);
    out.insert(`${outer}$run();\n`);
    return;
  }
  component.effects.forEach((entry, index) => {
    writeOnce(out, component, source, entry, resultOf(component, entry, `$u${index}`, component.row), outer);
  });
}

export function writeEffects(out: Splice, component: ComponentModel, source: string, depth: string): void {
  if (!hasEffectsInFlush(component)) return;
  component.effects.forEach((entry: Effect, index) => {
    const result = resultOf(component, entry, `$u${index}`, true);
    const [bits, first] = [entry.mask | firstBit(component), pauses(component)];
    const own = first && entry.resource === undefined ? "!$off && " : "";
    // A pass that wakes the effects is no first pass for a request, which went on.
    const mask = first && entry.resource !== undefined ? `($off === undefined ? ${bits} : ${entry.mask})` : bits;
    out.insert(`${depth}if (${isGated(component) ? "$live && " : ""}${own}$mask & ${mask}) {\n`);
    if (result !== undefined) out.insert(`${depth}${indent}${cleanupCall(result)}\n`);
    writeEntry(out, component, source, entry, result, depth + indent);
    if (component.dev) out.insert(`${depth}${indent}if ($dirty) $by ??= ${index};\n`);
    out.insert(`${depth}}\n`);
  });
}

export function writeStops(out: Splice, component: ComponentModel, depth: string): void {
  for (const leave of leaves(component)) out.insert(`${depth}${leave}\n`);
  for (const { name } of component.resources) out.insert(`${depth}$rc_${name} = $rc_${name}?.abort();\n`);
  for (const result of results(component)) out.insert(`${depth}${cleanupCall(result)}\n`);
}

// What the row of a client list that holds this instance calls when it leaves for good. Components that share a root call each other.
export function writeEnd(out: Splice, component: ComponentModel): void {
  if (!component.ends) return;
  const depth = indent.repeat(2);
  const shares = component.inner || component.core?.live === true;
  if (shares) out.insert(`${indent}const $also = $root.$end;\n`);
  out.insert(`${indent}$root.$end = () => {\n${isReentrant(component) ? `${depth}$busy = 1;\n` : ""}`);
  if (shares) out.insert(`${depth}$also?.();\n`);
  writeStops(out, component, depth);
  for (const { marker } of component.lists.filter(hasStarted)) out.insert(`${depth}$kept${marker}.forEach(($r) => $safe($r));\n`);
  out.insert(`${indent}};\n`);
}

export function writeDispose(out: Splice, component: ComponentModel): void {
  const cleanups = results(component);
  const rows = component.lists.filter(hasStarted);
  if (cleanups.length === 0 && component.resources.length === 0 && leaves(component).length === 0 && rows.length === 0) {
    out.insert(component.core?.live === true ? `${indent}return () => {\n${indent.repeat(2)}$stop.abort();\n${indent.repeat(2)}$end();\n${indent}};\n` : `${indent}return () => $stop.abort();\n`);
    return;
  }
  const depth = indent.repeat(2);
  out.insert(`${indent}return () => {\n${depth}$stop.abort();\n`);
  if (isReentrant(component)) out.insert(`${depth}$busy = 1;\n`);
  writeStops(out, component, depth);
  for (const { marker } of rows) out.insert(`${depth}$kept${marker}.forEach(($r) => $safe($r));\n`);
  if (component.core?.live === true) out.insert(`${depth}$end();\n`);
  out.insert(`${indent}};\n`);
}
