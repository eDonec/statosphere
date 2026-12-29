import type { Channel, ClientList, ComponentModel, FlushBlock, RowPart, StateVariable } from "../analyse/model.ts";
import { hasInstances } from "../analyse/rows.ts";
import { sendsOf } from "../analyse/shared.ts";
import type { Splice } from "../splice.ts";
import { copyCode, indent, linkOf, type Rewrite } from "./attach.ts";
import { keptStates } from "./resource.ts";
import { hasControls, meetsControls, metRows } from "./controls.ts";
import { effectMask, isReentrant } from "./effects.ts";
import { hasDirty, needsFlush, writeBlocks } from "./flush.ts";
import { takesNodes } from "./lists.ts";

export const partsOf = (list: ClientList): RowPart[] => [list, ...list.shapes].flatMap(({ parts }) => parts);

export const hasStarted = (list: ClientList): boolean => partsOf(list).some(({ started }) => started);

export const holdsInstances = ({ lists }: ComponentModel): boolean => lists.some(hasInstances);

const isShared = ({ origin }: StateVariable): boolean => origin === "store" || origin === "context";

export function readsInFlush(component: ComponentModel): number {
  const parts = [...component.bindings, ...component.conditionals, ...component.projections, ...component.lists, ...component.effects];
  return parts.reduce((all, { mask }) => all | mask, 0);
}

export function sharedReads(component: ComponentModel): StateVariable[] {
  const reads = readsInFlush(component);
  return component.states.filter((state) => isShared(state) && (reads & (1 << state.bit)) !== 0);
}

export const liveReads = (component: ComponentModel): boolean =>
  component.states.some(({ origin, bit }) => origin === "live" && (readsInFlush(component) & (1 << bit)) !== 0);

const sentMask = (component: ComponentModel): number =>
  [...component.assignments, ...component.controls.reads].reduce((all, { mask }) => all | sendsOf(component, mask), 0);

export const sends = (component: ComponentModel): boolean => sentMask(component) !== 0;

function heard(component: ComponentModel): Channel[] {
  const reads = sharedReads(component);
  return component.channels.filter(({ kind, fields }) => (kind === "provider" ? needsFlush(component) : fields.some(({ state }) => reads.includes(state))));
}

const heardAs = ({ row }: ComponentModel): string => (row ? "$hear" : "$flush");

export function writeHears(out: Splice, component: ComponentModel): void {
  const told = heard(component);
  if (told.length > 0) out.insert(`${indent}const $hear = () => queueMicrotask(() => $root.isConnected && $flush());\n`);
  component.channels.forEach((channel, at) => {
    if (told.includes(channel)) out.insert(`${indent}$y${at}.add($hear);\n`);
  });
}

export const onlySends = (component: ComponentModel): boolean =>
  sends(component) && !component.row && component.channels.length === 1 && component.channels[0]?.kind !== "provider" && component.flush.blocks.length === 0 && effectMask(component) === 0 && !component.dev && component.assignments.every((assignment) => sendsOf(component, assignment.mask) !== 0);

export const keepsSends = (component: ComponentModel): boolean => sends(component) && !onlySends(component);

export function sharedLocals(component: ComponentModel): string[] {
  return keepsSends(component) ? ["$out = 0"] : [];
}

export function writeChannels(out: Splice, component: ComponentModel): void {
  const told = heard(component);
  component.channels.forEach((channel, at) => {
    const { kind, name, id, writes } = channel;
    if (kind === "provider") return;
    if (kind === "context") out.insert(`${indent}const ${name} = $consume(${component.row ? "$at" : "$root"}, "${id}");\n`);
    const readers = told.includes(channel) || writes.length > 0;
    if (!readers) return;
    out.insert(`${indent}const [${writes.length > 0 ? `$x${at}` : ""}, $y${at}] = ${name}.$;\n`);
  });
  if (!hasDirty(component)) return;
  for (const { bit } of sharedReads(component)) out.insert(`${indent}let $z${bit} = $root;\n`);
}

export function writeProviders(out: Splice, component: ComponentModel): void {
  const provided = component.channels.map((channel, at) => ({ ...channel, at })).filter(({ kind }) => kind === "provider");
  if (provided.length === 0) return;
  const two = indent.repeat(2);
  const dirty = hasDirty(component);
  for (const { at } of provided) out.insert(`${indent}const $y${at} = new Set(${needsFlush(component) ? "[$flush]" : ""});\n`);
  out.insert(`${indent}$provide($root, {\n`);
  for (const { id, fields, at } of provided) {
    out.insert(`${two}${id}: $store({\n`);
    for (const { name, state } of fields) {
      const others = component.channels.reduce((all, channel, other) => (other !== at && channel.fields.some((field) => field.state === state) ? all | (1 << other) : all), 0);
      const marks = [...(dirty ? [`$dirty |= ${1 << state.bit}`] : []), ...(others !== 0 ? [`$out |= ${others}`] : [])];
      const observed = marks.length > 0 && (effectMask(component) & (1 << state.bit)) !== 0;
      const set = observed ? `Object.is(${state.name}, ${state.name} = $v) || (${marks.join(", ")});` : [`${state.name} = $v`, ...marks].map((part) => `${part};`).join(" ");
      out.insert(`${two}${indent}get ${name}() { return ${state.name}; },\n`);
      out.insert(`${two}${indent}set ${name}($v) { ${set} },\n`);
    }
    out.insert(`${two}}, $y${at}),\n`);
  }
  out.insert(`${indent}});\n`);
}

export function writeSeen(out: Splice, component: ComponentModel, depth: string): void {
  for (const { bit, name } of sharedReads(component)) out.insert(`${depth}Object.is($z${bit}, $z${bit} = ${name}) || ($dirty |= ${1 << bit});\n`);
}

export function writePull(out: Splice, component: ComponentModel): void {
  if (!pulls(component) || !(isReentrant(component) || meetsControls(component))) return;
  out.insert(`${indent}const $pull = () => {\n`);
  writeSeen(out, component, indent.repeat(2));
  out.insert(`${indent}${indent}return $dirty;\n${indent}};\n`);
}

export function writeMoved(out: Splice, component: ComponentModel): void {
  if (!pulls(component)) return;
  const seen = sharedReads(component).map(({ bit, name }) => `Object.is($z${bit}, $z${bit} = ${name}) || ($dirty |= ${1 << bit})`);
  out.insert(`${indent}const $pull = () => [${seen.join(", ")}].some(($n) => $n !== true);\n`);
}

export const pulls = (component: ComponentModel): boolean => sharedReads(component).length > 0 && hasDirty(component);

export function writeSends(out: Splice, component: ComponentModel, depth: string): void {
  if (onlySends(component)) {
    out.insert(`${depth}$y0.forEach(($f) => $f());\n`);
    return;
  }
  const told = heard(component);
  component.channels.forEach((channel, at) => {
    const bit = 1 << at;
    if ((sentMask(component) & bit) === 0) return;
    out.insert(`${depth}if ($out & ${bit}) {\n${depth}${indent}$out &= ${~bit};\n`);
    out.insert(`${depth}${indent}$y${at}.forEach(($f) => ${told.includes(channel) ? `$f !== ${heardAs(component)} && ` : ""}$f());\n${depth}}\n`);
  });
}

export function writeJoin(out: Splice, component: ComponentModel): void {
  const told = heard(component);
  component.channels.forEach((channel, at) => {
    if (channel.kind !== "provider" && told.includes(channel)) out.insert(`${indent}$y${at}.add($flush);\n`);
  });
  const rows = component.lists.filter(hasInstances);
  const listed = rows.length === 0 ? 0 : component.first || rows.reduce((all, { mask }) => all | mask, 0);
  const first = listed | (meetsControls(component) ? 0 : metRows(component));
  const marks = first !== 0 && hasDirty(component) ? `${indent}$dirty |= ${first};\n` : "";
  const later = hasControls(component);
  if (!later) out.insert(marks);
  if (later ? marks === "" && !meetsControls(component) && sharedReads(component).length > 0 : sharedReads(component).length > 0 || rows.length > 0 || first !== 0) out.insert(`${indent}$flush();\n`);
  if (later) out.insert(marks);
}

export function writeFirstRows(out: Splice, component: ComponentModel): void {
  if (hasControls(component) && component.controls.written === 0 && !hasDirty(component) && component.lists.some(hasInstances)) out.insert(`${indent}$flush();\n`);
}

export function leaves(component: ComponentModel): string[] {
  const told = heard(component);
  return component.channels.flatMap((channel, at) => (told.includes(channel) ? [`$y${at}.delete(${heardAs(component)});`] : []));
}

export function sharedRewrites(component: ComponentModel): Rewrite[] {
  return component.channels.flatMap(({ writes }, at) => writes.map(({ range, field }): Rewrite => ({ ...range, write: (out) => out.insert(`$x${at}.${field}`, range.start) })));
}

export function liveRewrites(component: ComponentModel): Rewrite[] {
  return component.receives.flatMap(({ state, reads }) =>
    state?.local === undefined ? [] : reads.map((range): Rewrite => ({ ...range, write: (out) => out.insert(state.local as string, range.start) })),
  );
}

const localOf = (state: StateVariable): string => state.local ?? state.name;

const isPlain = (block: FlushBlock): boolean => block.mask === undefined;

export const passesDown = (component: ComponentModel): boolean => component.gives.length > 0 || component.bindings.some(({ target }) => target.kind === "pass");

// Code that runs after a delivery, in a handler or a getter of one, may read a prop, which then has to be kept.
const readsLater = ({ handlers, gives }: ComponentModel): boolean => handlers.some(({ source }) => source.kind !== "given") || gives.some(({ source }) => source.kind === "expression");

export function receivesInPlace(component: ComponentModel): boolean {
  return component.passive && !readsLater(component) && component.lists.length + component.projections.length === 0 && !component.dev && !hasControls(component) && component.flush.blocks.every(isPlain) && component.derived.every(({ inlined, reads }) => inlined || reads.length === 0);
}

// JSON has no `undefined`, which the default of a prop needs.
const isPassedOn = (component: ComponentModel, { local }: StateVariable): boolean => local !== undefined && component.bindings.some(({ held, target }) => held?.local === local && target.kind === "pass");

export function writeLiveState(out: Splice, component: ComponentModel): void {
  if (receivesInPlace(component)) return;
  for (const { state } of component.receives) {
    if (state === undefined) continue;
    const start = state.capture === undefined ? (hasDirty(component) ? " = $root" : "") : ` = $p${state.capture}${isPassedOn(component, state) ? " ?? void 0" : ""}`;
    out.insert(`${indent}let ${localOf(state)}${start};\n`, state.declaration.start);
  }
}

// The first values that the build could not compute, taken once, from the first delivery.
export const waits = (component: ComponentModel): boolean => component.starts.length > 0;

function writeStarts(out: Splice, component: ComponentModel, source: string, depth: string): void {
  if (!waits(component)) return;
  const kept = keptStates(component).filter((state) => component.starts.includes(state));
  const inner = depth + indent;
  out.insert(`${depth}if ($wait) {\n${inner}$wait = false;\n`);
  for (const state of kept) {
    out.insert(`${inner}${localOf(state)} = `);
    copyCode(out, component, source, state.initialiser);
    out.insert(";\n");
  }
  if (hasDirty(component)) out.insert(`${inner}$dirty |= ${kept.reduce((all, { bit }) => all | (1 << bit), 0)};\n`);
  out.insert(`${depth}}\n`);
}

export function writeReceive(out: Splice, component: ComponentModel, source: string): void {
  const { receives } = component;
  if (receives.every(({ state }) => state === undefined)) return;
  const inPlace = receivesInPlace(component);
  const two = indent.repeat(2);
  const last = receives.reduce((found, { state }, slot) => (state === undefined ? found : slot), 0);
  out.insert(`${indent}$receive(${linkOf(component)}, ([`);
  receives.slice(0, last + 1).forEach(({ state, fallback }, slot) => {
    if (slot > 0) out.insert(", ");
    if (state === undefined) return;
    out.insert(inPlace ? localOf(state) : `$n${slot}`);
    if (fallback === undefined) return;
    out.insert(" = ");
    out.copy(fallback.start, fallback.end);
  });
  out.insert(takesNodes(component) ? "], [$node = $root, $more] = $root.childNodes) => {\n" : "]) => {\n");
  if (inPlace) writeBlocks(out, component, source, component.flush.blocks, "$mask", two);
  else {
    receives.forEach(({ state }, slot) => {
      if (state === undefined) return;
      const local = localOf(state);
      out.insert(hasDirty(component) ? `${two}Object.is(${local}, ${local} = $n${slot}) || ($dirty |= ${1 << state.bit});\n` : `${two}${local} = $n${slot};\n`);
    });
    writeStarts(out, component, source, two);
    if (needsFlush(component) && (component.dev || liveReads(component) || waits(component))) out.insert(`${two}${meetsControls(component) ? "$on && " : ""}$flush();\n`);
  }
  out.insert(`${indent}});\n`);
}
