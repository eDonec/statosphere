import type { Channel, ComponentModel, FlushBlock, StateVariable } from "../analyse/model.ts";
import { sendsOf } from "../analyse/shared.ts";
import type { Splice } from "../splice.ts";
import { indent, type Rewrite } from "./attach.ts";
import { hasControls } from "./controls.ts";
import { effectMask, isReentrant } from "./effects.ts";
import { hasDirty, needsFlush, writeBlocks } from "./flush.ts";

const isShared = ({ origin }: StateVariable): boolean => origin === "store" || origin === "context";

// What the flush of a component writes or runs for: the bits its bindings, branches, lists and effects read.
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

// The channels this component can change: in its own code, or when a browser restores a control.
const sentMask = (component: ComponentModel): number =>
  [...component.assignments, ...component.controls.reads].reduce((all, { mask }) => all | sendsOf(component, mask), 0);

export const sends = (component: ComponentModel): boolean => sentMask(component) !== 0;

// The channels that call this component's flush.
function heard(component: ComponentModel): Channel[] {
  const reads = sharedReads(component);
  return component.channels.filter(({ kind, fields }) => (kind === "provider" ? needsFlush(component) : fields.some(({ state }) => reads.includes(state))));
}

// A component that only assigns one channel tells its readers after every run, with nothing to remember.
export const onlySends = (component: ComponentModel): boolean =>
  sends(component) && component.channels.length === 1 && component.channels[0]?.kind !== "provider" && component.flush.blocks.length === 0 && effectMask(component) === 0 && !component.dev && component.assignments.every((assignment) => sendsOf(component, assignment.mask) !== 0);

export const keepsSends = (component: ComponentModel): boolean => sends(component) && !onlySends(component);

export function sharedLocals(component: ComponentModel): string[] {
  return keepsSends(component) ? ["$out = 0"] : [];
}

export function writeChannels(out: Splice, component: ComponentModel): void {
  const told = heard(component);
  component.channels.forEach((channel, at) => {
    const { kind, name, id, writes } = channel;
    if (kind === "provider") return;
    if (kind === "context") out.insert(`${indent}const ${name} = $consume($root, "${id}");\n`);
    const readers = told.includes(channel) || writes.length > 0;
    if (!readers) return;
    out.insert(`${indent}const [${writes.length > 0 ? `$x${at}` : ""}, $y${at}] = ${name}.$;\n`);
  });
  if (!hasDirty(component)) return;
  for (const { bit } of sharedReads(component)) out.insert(`${indent}let $z${bit} = $root;\n`);
}

// The provider's state stays in its own variables, and the channel reads and assigns those.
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
      const marks = `${dirty ? ` $dirty |= ${1 << state.bit};` : ""}${others !== 0 ? ` $out |= ${others};` : ""}`;
      out.insert(`${two}${indent}get ${name}() { return ${state.name}; },\n`);
      out.insert(`${two}${indent}set ${name}($v) { ${state.name} = $v;${marks} },\n`);
    }
    out.insert(`${two}}, $y${at}),\n`);
  }
  out.insert(`${indent}});\n`);
}

export function writeSeen(out: Splice, component: ComponentModel, depth: string): void {
  for (const { bit, name } of sharedReads(component)) out.insert(`${depth}Object.is($z${bit}, $z${bit} = ${name}) || ($dirty |= ${1 << bit});\n`);
}

export function writePull(out: Splice, component: ComponentModel): void {
  if (!pulls(component) || !isReentrant(component)) return;
  out.insert(`${indent}const $pull = () => {\n`);
  writeSeen(out, component, indent.repeat(2));
  out.insert(`${indent}${indent}return $dirty;\n${indent}};\n`);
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
    out.insert(`${depth}${indent}$y${at}.forEach(($f) => ${told.includes(channel) ? "$f !== $flush && " : ""}$f());\n${depth}}\n`);
  });
}

// Before the listeners: what a store or a context holds now may differ from what the build wrote.
export function writeJoin(out: Splice, component: ComponentModel): void {
  const told = heard(component);
  component.channels.forEach((channel, at) => {
    if (channel.kind !== "provider" && told.includes(channel)) out.insert(`${indent}$y${at}.add($flush);\n`);
  });
  if (sharedReads(component).length > 0) out.insert(`${indent}$flush();\n`);
}

export function leaves(component: ComponentModel): string[] {
  const told = heard(component);
  return component.channels.flatMap((channel, at) => (told.includes(channel) ? [`$y${at}.delete($flush);`] : []));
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

// A push writes the bindings in place when they all read the same props and nothing else can start a flush.
export function receivesInPlace(component: ComponentModel): boolean {
  return component.passive && !component.dev && !hasControls(component) && component.flush.blocks.every(isPlain) && component.derived.every(({ inlined, reads }) => inlined || reads.length === 0);
}

export function writeLiveState(out: Splice, component: ComponentModel): void {
  if (receivesInPlace(component)) return;
  for (const { state } of component.receives) {
    if (state === undefined) continue;
    const start = state.capture === undefined ? (hasDirty(component) ? " = $root" : "") : ` = $p${state.capture}`;
    out.insert(`${indent}let ${localOf(state)}${start};\n`, state.declaration.start);
  }
}

export function writeReceive(out: Splice, component: ComponentModel, source: string): void {
  const { receives } = component;
  if (receives.every(({ state }) => state === undefined)) return;
  const inPlace = receivesInPlace(component);
  const two = indent.repeat(2);
  const last = receives.reduce((found, { state }, slot) => (state === undefined ? found : slot), 0);
  out.insert(`${indent}$receive($root, ([`);
  receives.slice(0, last + 1).forEach(({ state, fallback }, slot) => {
    if (slot > 0) out.insert(", ");
    if (state === undefined) return;
    out.insert(inPlace ? localOf(state) : `$n${slot}`);
    if (fallback === undefined) return;
    out.insert(" = ");
    out.copy(fallback.start, fallback.end);
  });
  out.insert("]) => {\n");
  if (inPlace) writeBlocks(out, component, source, component.flush.blocks, "$mask", two);
  else {
    receives.forEach(({ state }, slot) => {
      if (state === undefined) return;
      const local = localOf(state);
      out.insert(hasDirty(component) ? `${two}Object.is(${local}, ${local} = $n${slot}) || ($dirty |= ${1 << state.bit});\n` : `${two}${local} = $n${slot};\n`);
    });
    if (component.dev || liveReads(component)) out.insert(`${two}$flush();\n`);
  }
  out.insert(`${indent}});\n`);
}
