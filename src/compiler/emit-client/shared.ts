import { isPushed } from "../analyse/flush.ts";
import type { Range, Channel, ChannelField, ClientList, ComponentModel, FlushBlock, RowPart, StateVariable } from "../analyse/model.ts";
import { hasInstances } from "../analyse/rows.ts";
import { sendsOf } from "../analyse/shared.ts";
import type { Splice } from "../splice.ts";
import { copyCode, indent, linkOf, type Rewrite } from "./attach.ts";
import { keptStates } from "./resource.ts";
import { hasControls, meetsControls, writeHold } from "./controls.ts";
import { effectMask, isReentrant } from "./effects.ts";
import { hasDirty, needsFlush, writeBlocks } from "./flush.ts";
import { takesNodes } from "./lists.ts";

export const partsOf = (list: ClientList): RowPart[] => [list, ...list.shapes].flatMap(({ parts }) => parts);

export const hasStarted = (list: ClientList): boolean => partsOf(list).some(({ started }) => started);

export const holdsInstances = ({ lists }: ComponentModel): boolean => lists.some(hasInstances);

// Outside every provider a context may have no value, `Channel.absent`.
export const fieldRead = ({ channels }: ComponentModel, { name }: StateVariable): string => (channels.some((channel) => channel.absent && name.startsWith(`${channel.name}.`)) ? name.replace(".", "?.") : name);

const isShared = ({ origin }: StateVariable): boolean => origin === "store" || origin === "context";

const providedFields = ({ channels }: ComponentModel): ChannelField[] => channels.flatMap(({ kind, fields }) => (kind === "provider" ? [...fields] : []));

export function readsInFlush(component: ComponentModel): number {
  const parts = [...component.bindings, ...component.conditionals, ...component.projections, ...component.lists, ...component.effects, ...providedFields(component)];
  return parts.reduce((all, { mask }) => all | mask, 0);
}

export function sharedReads(component: ComponentModel): StateVariable[] {
  const reads = readsInFlush(component);
  return component.states.filter((state) => isShared(state) && (reads & (1 << state.bit)) !== 0);
}

export const liveReads = (component: ComponentModel): boolean =>
  component.states.some(({ origin, bit }) => origin === "live" && (readsInFlush(component) & (1 << bit)) !== 0);

// What a parent, a context or a store changes here moves the fields that this component provides and that read it.
const movedMask = ({ states }: ComponentModel): number => states.reduce((all, { origin, bit }) => (origin === undefined ? all : all | (1 << bit)), 0);

const providers = ({ channels }: ComponentModel): number => channels.reduce((all, { kind }, at) => (kind === "provider" ? all | (1 << at) : all), 0);

const toldOf = (component: ComponentModel, bit: number): number => sendsOf(component, 1 << bit) & providers(component);

// The other providers that read a state which readers of the provider at `at` write.
const besides = (component: ComponentModel, at: number, bit: number): number => sendsOf(component, 1 << bit) & ~(1 << at);

const givenMask = (component: ComponentModel): number =>
  component.channels.reduce((all, { kind, fields }, at) => (kind === "provider" ? fields.reduce((sent, { state }) => (state === undefined ? sent : sent | besides(component, at, state.bit)), all) : all), 0);

const sentMask = (component: ComponentModel): number =>
  [...component.assignments, ...component.controls.reads].reduce((all, { mask }) => all | sendsOf(component, mask), (sendsOf(component, movedMask(component) | resourceMask(component)) & providers(component)) | givenMask(component));

const resourceMask = ({ resources }: ComponentModel): number => resources.reduce((all, { bit }) => all | (7 << bit), 0);

export const sends = (component: ComponentModel): boolean => sentMask(component) !== 0;

function heard(component: ComponentModel): Channel[] {
  const reads = sharedReads(component);
  return component.channels.filter(({ kind, fields }) => (kind === "provider" ? needsFlush(component) && fields.some(({ state }) => state !== undefined) : fields.some(({ state }) => state !== undefined && reads.includes(state))));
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
    const { kind, name, id, writes, capture, absent } = channel;
    if (kind === "provider") return;
    const mayMiss = absent && capture !== undefined;
    if (kind === "context") out.insert(`${indent}const ${name} = ${mayMiss ? "(" : ""}${capture === undefined ? "" : `$p${capture} ?? `}$consume(${component.row ? "$at" : "$root"}, "${id}")${mayMiss ? ") || undefined" : ""};\n`);
    const readers = told.includes(channel) || writes.length > 0;
    if (!readers) return;
    if (capture !== undefined) {
      out.insert(`${indent}const $y${at} = ${name}${mayMiss ? "?." : "."}$?.[1] ?? new Set();\n`);
      return;
    }
    out.insert(`${indent}const [${writes.length > 0 ? `$x${at}` : ""}, $y${at}] = ${name}.$;\n`);
  });
  if (!hasDirty(component)) return;
  for (const { bit } of sharedReads(component)) out.insert(`${indent}let $z${bit} = $root;\n`);
}

const hasSetter = ({ fields }: Channel): boolean => fields.some(({ state }) => state !== undefined);

export const storesValues = (component: ComponentModel): boolean => component.channels.some((channel) => channel.kind === "provider" && hasSetter(channel));

// A value that is made again only when a state it reads has changed, also for a read between a change and its flush.
export function writeKeyed(out: Splice, component: ComponentModel, name: string, mask: number, from: number, write: () => void): void {
  const sources = component.states.filter(({ bit }) => (mask & (1 << bit)) !== 0).map(({ name: read, local, origin }, at) => ({ key: `$k${at}_${name}`, read: origin === "context" ? read.replace(".", "?.") : origin === "store" ? read : (local ?? read) }));
  out.insert(`${indent}let ${[`$c_${name}`, ...sources.map(({ key }) => key)].join(", ")};\n`, from);
  const same = sources.length === 0 ? "" : `(${sources.map(({ key, read }) => `Object.is(${key}, ${key} = ${read})`).join(" & ")}) && `;
  out.insert(`${indent}const $d_${name} = () => (${same}$c_${name} || ($c_${name} = [`);
  write();
  out.insert("]))[0];\n");
}

// A reader skips what is the same as before, so a function that may answer otherwise is given as a new one.
export function writeAgain(out: Splice, component: ComponentModel, source: string, expression: Range): void {
  const isPlain = component.takes.some(({ capture, reads }) => capture === undefined && reads.some(({ range }) => range.start === expression.start && range.end === expression.end));
  if (!isPlain) out.insert("(($given) => $given?.bind?.() ?? $given)(");
  copyCode(out, component, source, expression);
  out.insert(isPlain ? "?.bind()" : ")");
}

export function writeProviders(out: Splice, component: ComponentModel, source: string): void {
  const provided = component.channels.map((channel, at) => ({ ...channel, at })).filter(({ kind }) => kind === "provider");
  if (provided.length === 0) return;
  const two = indent.repeat(2);
  const dirty = hasDirty(component);
  for (const { at } of provided) out.insert(`${indent}const $y${at} = new Set(${heard(component).includes(component.channels[at] as Channel) ? "[$flush]" : ""});\n`);
  for (const { id, fields } of provided) {
    for (const { name, value, mask, fresh } of fields) {
      if (fresh === undefined || value === undefined) continue;
      writeKeyed(out, component, `${id}_${name}`, mask, value.start, () => {
        if (fresh === "handed") writeAgain(out, component, source, value);
        else copyCode(out, component, source, value);
        if (fresh === "named") out.insert(".bind()");
      });
    }
  }
  out.insert(`${indent}$provide($root, {\n`);
  for (const { id, fields, at } of provided) {
    const stores = fields.some(({ state }) => state !== undefined);
    out.insert(`${two}${id}: ${stores ? "$store(" : ""}{\n`);
    for (const { name, state, value, fresh } of fields) {
      if (value !== undefined) {
        out.insert(`${two}${indent}get ${name}() { return `, value.start);
        if (fresh === undefined) copyCode(out, component, source, value);
        else out.insert(`$d_${id}_${name}()`);
        out.insert("; },\n");
      }
      if (state === undefined) continue;
      const others = besides(component, at, state.bit);
      const marks = [...(dirty ? [`$dirty |= ${1 << state.bit}`] : []), ...(others !== 0 ? [`$out |= ${others}`] : [])];
      const observed = marks.length > 0 && (effectMask(component) & (1 << state.bit)) !== 0;
      const set = observed ? `Object.is(${state.name}, ${state.name} = $v) || (${marks.join(", ")});` : [`${state.name} = $v`, ...marks].map((part) => `${part};`).join(" ");
      out.insert(`${two}${indent}get ${name}() { return ${state.name}; },\n`);
      out.insert(`${two}${indent}set ${name}($v) { ${set} },\n`);
    }
    out.insert(stores ? `${two}}, $y${at}),\n` : `${two}${indent}$: [, $y${at}],\n${two}},\n`);
  }
  out.insert(`${indent}});\n`);
}

// The marks a change of one state leaves: for the flush of this component, and for those that read what it provides.
function marksOf(component: ComponentModel, bit: number): string {
  const told = toldOf(component, bit);
  return [...(hasDirty(component) ? [`$dirty |= ${1 << bit}`] : []), ...(told === 0 ? [] : [`$out |= ${told}`])].join(", ");
}

export function writeSeen(out: Splice, component: ComponentModel, depth: string): void {
  for (const state of sharedReads(component)) out.insert(`${depth}Object.is($z${state.bit}, $z${state.bit} = ${fieldRead(component, state)}) || (${marksOf(component, state.bit)});\n`);
}

// With no mask to compare for, every pass tells the readers of what is computed from another context or a store.
export function writeTold(out: Splice, component: ComponentModel, depth: string): void {
  const told = hasDirty(component) ? 0 : sharedReads(component).reduce((all, { bit }) => all | toldOf(component, bit), 0);
  if (told !== 0) out.insert(`${depth}$out |= ${told};\n`);
}

export function writePull(out: Splice, component: ComponentModel): void {
  if (!pulls(component) || !(isReentrant(component) || meetsControls(component))) return;
  out.insert(`${indent}const $pull = () => {\n`);
  writeSeen(out, component, indent.repeat(2));
  out.insert(`${indent}${indent}return $dirty;\n${indent}};\n`);
}

export function writeMoved(out: Splice, component: ComponentModel): void {
  if (!pulls(component)) return;
  const seen = sharedReads(component).map((state) => `Object.is($z${state.bit}, $z${state.bit} = ${fieldRead(component, state)}) || (${marksOf(component, state.bit)})`);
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
  const marks = listed !== 0 && hasDirty(component) ? `${indent}$dirty |= ${listed};\n` : "";
  const later = hasControls(component);
  if (!later) out.insert(marks);
  if (later ? marks === "" && !meetsControls(component) && sharedReads(component).length > 0 : sharedReads(component).length > 0 || rows.length > 0) out.insert(`${indent}$flush();\n`);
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
  return component.channels.flatMap(({ name, writes, picked = [] }, at) => [
    ...writes.map(({ range, field }): Rewrite => ({ ...range, write: (out) => out.insert(`$x${at}.${field}`, range.start) })),
    ...picked.map(({ range, shorthand, field, local, fallback }): Rewrite => {
      if (local === undefined) return { ...range, write: (out) => out.insert(name, range.start) };
      const read = `${name}.${field}`;
      return { ...range, write: (out) => out.insert(`${shorthand ? `${local}: ` : ""}${fallback === undefined ? read : `(${read} === undefined ? ${fallback} : ${read})`}`, range.start) };
    }),
  ]);
}

export function liveRewrites(component: ComponentModel): Rewrite[] {
  return component.receives.flatMap(({ state, reads }) =>
    state?.local === undefined || state.called === true ? [] : reads.map((range): Rewrite => ({ ...range, write: (out) => out.insert(state.local as string, range.start) })),
  );
}

const localOf = (state: StateVariable): string => state.local ?? state.name;

const isPlain = (block: FlushBlock): boolean => block.mask === undefined;

export const passesDown = (component: ComponentModel): boolean => component.gives.length > 0 || component.bindings.some(({ target }) => target.kind === "pass");

// Code that runs after a delivery, in a handler, a getter of one or a function that is given, may read a prop, which then has to be kept.
const readsLater = ({ handlers, gives }: ComponentModel): boolean => handlers.some(({ source }) => source.kind !== "given") || gives.some(({ source }) => source.kind === "expression" || (source.kind === "function" && source.reads !== 0));

export function receivesInPlace(component: ComponentModel): boolean {
  return component.passive && !waits(component) && component.channels.length === 0 && !readsLater(component) && component.conditionals.every(({ each }) => each === "one") && component.lists.length + component.projections.length === 0 && !component.dev && !hasControls(component) && component.flush.blocks.every(isPlain) && component.derived.every(({ inlined, reads }) => inlined || reads.length === 0) && component.receives.every(({ spare }) => spare !== true);
}

// The functions of the component stand before `$receive`, outside the scope of the names it takes.
const isReadOutside = ({ clientFunctions }: ComponentModel, { bit }: StateVariable): boolean => clientFunctions.some(({ reads }) => (reads & (1 << bit)) !== 0);

// JSON has no `undefined`, which the default of a prop needs.
const isPassedOn = (component: ComponentModel, { local }: StateVariable): boolean => local !== undefined && component.bindings.some(({ held, target }) => held?.local === local && target.kind === "pass");

export function writeLiveState(out: Splice, component: ComponentModel): void {
  const inPlace = receivesInPlace(component);
  for (const { state } of component.receives) {
    if (state === undefined || (inPlace && !isReadOutside(component, state))) continue;
    if (inPlace) {
      out.insert(`${indent}let ${localOf(state)};\n`, state.declaration.start);
      continue;
    }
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
  if (!isPushed(component)) return;
  const inPlace = receivesInPlace(component);
  const two = indent.repeat(2);
  // A condition in the same body has `$n0` for the side that comes next.
  const taken = (state: StateVariable, slot: number): string => (!inPlace ? `$n${slot}` : isReadOutside(component, state) ? `$g${slot}` : localOf(state));
  const last = receives.reduce((found, { state }, slot) => (state === undefined ? found : slot), 0);
  out.insert(`${indent}$receive(${linkOf(component)}, ([`);
  receives.slice(0, last + 1).forEach(({ state, fallback, spare }, slot) => {
    if (slot > 0) out.insert(", ");
    if (state === undefined) return;
    out.insert(taken(state, slot));
    if (spare === true) out.insert(` = ${localOf(state)}`);
    if (fallback === undefined) return;
    out.insert(" = ");
    out.copy(fallback.start, fallback.end);
  });
  out.insert(takesNodes(component) ? "], [$node = $root, $more] = $root.childNodes) => {\n" : "]) => {\n");
  if (inPlace) {
    for (const [slot, { state }] of receives.entries()) if (state !== undefined && isReadOutside(component, state)) out.insert(`${two}${localOf(state)} = ${taken(state, slot)};\n`);
    writeBlocks(out, component, source, component.flush.blocks, "$mask", two);
  } else {
    receives.forEach(({ state }, slot) => {
      if (state === undefined) return;
      const local = localOf(state);
      const marks = marksOf(component, state.bit);
      out.insert(marks !== "" ? `${two}Object.is(${local}, ${local} = $n${slot}) || (${marks});\n` : `${two}${local} = $n${slot};\n`);
    });
    writeStarts(out, component, source, two);
    writeHold(out, component, two);
    if (needsFlush(component) && (component.dev || liveReads(component) || waits(component))) out.insert(`${two}$flush();\n`);
  }
  out.insert(`${indent}});\n`);
}
