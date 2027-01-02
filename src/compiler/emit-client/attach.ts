import { dataVForm, iterationCaptures } from "../analyse/captures.ts";
import { sideOf } from "../analyse/branches.ts";
import { isPassed, markerOf } from "../analyse/ids.ts";
import type { Capture, ComponentModel, Core, DerivedConstant, MarkedElement, ModuleModel, Range, Ref } from "../analyse/model.ts";
import { formName } from "../analyse/forms.ts";
import { isWithin } from "../analyse/index.ts";
import { memberOf } from "../analyse/resource.ts";
import { listsIn } from "../analyse/rows.ts";
import { writesUnarrived } from "../analyse/unarrived.ts";
import type { Splice } from "../splice.ts";
import { copiesAround, copiesIn, listName, type Lookups, search, writeLookupsIn } from "./branches.ts";
import { heldBack, writeMeets, writeSync, writeWakes } from "./controls.ts";
import { islandText, orderNames, writeListFunctions, writeTextFunction } from "./lists.ts";
import { lifecycleLocals, removedRanges, writeClients, writeDispose, writeEnd, writeFirstEffects, writePause } from "./effects.ts";
import { writeGiven, writeListeners } from "./events.ts";
import { awaitRewrites, flushRewrites, hasDirty, needsFlush, runRewrites, usesOld, waitRewrites, writeChecks, writeFlush, writeFreeze, writeWrappers } from "./flush.ts";
import { keepsSends, liveRewrites, passesDown, receivesInPlace, waits, sharedLocals, sharedRewrites, writeChannels, writeFirstRows, writeKeyed, writeJoin, writeLiveState, writeProviders, writePull, writeReceive } from "./shared.ts";
import { keptStates, memberLocal, writeResources } from "./resource.ts";

export const indent = "  ";
export const corePrefix = "stato:core/";

export interface Rewrite {
  start: number;
  end: number;
  write(out: Splice, copy: (range: Range) => void): void;
}

export function captureLocal(component: ComponentModel, capture: Capture, source: string): string {
  const text = source.slice(capture.expression.start, capture.expression.end);
  if (capture.scope === "iteration") return text.includes(".") ? `$p${capture.element}_${capture.slot}` : text;
  const fromState = component.states.some((state) => state.capture === capture.slot);
  return capture.built || fromState || text.includes(".") ? `$p${capture.slot}` : text;
}

const given = ({ optional }: Capture, local: string, waits = false): string => (optional && !waits ? `[${local}]` : local);

function replace(range: Range, text: string): Rewrite {
  return { ...range, write: (out) => out.insert(text, range.start) };
}

const keepsItself = ({ reads, shared }: DerivedConstant): boolean => shared.length > 0 && reads.every((read) => shared.includes(read));

// Code outside a flush may read a value after an assignment, so it drops the kept one first: an argument is evaluated before the call.
function dropFirst(component: ComponentModel, derived: DerivedConstant, isMixed: boolean): string {
  const drop = `$c_${derived.names[0]} = 0`;
  const elsewhere = component.states.some(({ origin, bit }) => (origin === "store" || origin === "context") && (derived.mask & (1 << bit)) !== 0);
  return isMixed && hasDirty(component) && !elsewhere ? `$dirty & ${derived.mask} && (${drop})` : drop;
}

function derivedRewrites(component: ComponentModel, derived: DerivedConstant, source: string): Rewrite[] {
  return derived.reads.map((read) => {
    const name = derived.names[read.name] ?? source.slice(read.range.start, read.range.end);
    const accessor = derived.accessors[read.name] ?? "";
    const label = read.shorthand ? `${name}: ` : "";
    if (derived.kept) {
      const isMixed = derived.mixed.includes(read);
      const drop = isMixed || derived.outside.includes(read) ? dropFirst(component, derived, isMixed) : "";
      return replace(read.range, `${label}$d_${derived.names[0]}(${drop})${accessor}`);
    }
    if (derived.shared.includes(read) && !keepsItself(derived)) return replace(read.range, `${label}($c_${name} ||= $d_${name}())`);
    if (!derived.inlined) return replace(read.range, `${label}$d_${name}()`);
    return {
      ...read.range,
      write(out, copy) {
        out.insert(`${label}(`, read.range.start);
        copy(derived.expression);
        out.insert(`)${accessor}`);
      },
    };
  });
}

const within = (ranges: readonly Range[]) => (read: Range): boolean =>
  ranges.some((range) => isWithin(range, read));

function captureRewrites(component: ComponentModel, capture: Capture, reads: readonly Range[], source: string): Rewrite[] {
  const local = captureLocal(component, capture, source);
  return reads.flatMap((read) => {
    const text = source.slice(read.start, read.end);
    if (text === local) return [];
    const [gap = "", next] = text.includes("?.") ? (/^((?:[\s!]|\/\/.*|\/\*[\s\S]*?\*\/)*)(.)/.exec(source.slice(read.end))?.slice(1) ?? []) : [];
    // Nothing may stand between the two characters of `?.`, and a `!` ends no chain.
    const joined = (next === "." && gap !== "") || (next === "[" && gap.includes("!")) ? [replace({ start: read.end, end: read.end + gap.length }, "")] : [];
    return [replace(read, next === "." ? `${local}?` : next === "[" ? `${local}?.` : local), ...joined];
  });
}

function openRewrites({ open }: ComponentModel): Rewrite[] {
  return open.map((range) => ({
    ...range,
    write(out, copy) {
      copy(range);
      out.insert(";");
    },
  }));
}

function componentRewrites(component: ComponentModel, source: string): Rewrite[] {
  // Of two with the same range the first is the outer one.
  const rewrites = [...openRewrites(component), ...waitRewrites(component), ...runRewrites(component, source), ...awaitRewrites(component), ...flushRewrites(component)];
  // Each element that computes a loop constant has names of its own for what the constant reads of the item.
  const isInConstant = within(component.loopConstants.map(({ expression }) => expression));
  for (const capture of component.captures) rewrites.push(...captureRewrites(component, capture, capture.scope === "iteration" ? capture.reads.filter((read) => !isInConstant(read)) : capture.reads, source));
  rewrites.push(...sharedRewrites(component), ...liveRewrites(component));
  for (const { prop, reads, capture } of component.takes) {
    const read = capture === undefined ? givenRead(component, prop) : `(${givenRead(component, prop)} ?? $p${capture})`;
    for (const { range, shorthand } of reads) rewrites.push(replace(range, `${shorthand ? `${source.slice(range.start, range.end)}: ` : ""}${read}`));
  }
  for (const derived of component.derived) rewrites.push(...derivedRewrites(component, derived, source));
  for (const resource of component.resources) {
    for (const call of resource.calls) {
      const write: Rewrite["write"] = (out, copy) => {
        out.insert("void ", call.start);
        copy(call);
      };
      rewrites.push({ ...call, write });
    }
    for (const { range, member } of resource.reads) rewrites.push(replace(range, memberLocal(resource, member)));
  }
  for (const ref of component.refs) {
    for (const read of ref.reads) rewrites.push(replace(read.range, `${read.shorthand ? `${ref.name}: ` : ""}${refLocal(component, ref)}`));
  }
  return rewrites;
}

// What stands for the instance between it and the component around it: its root, or an object where the two share that root.
export const linkOf = ({ inner, row }: ComponentModel): string => (inner && !row ? "$link" : "$root");

export const givenRead = (component: ComponentModel, prop: string): string => `${linkOf(component)}.$given?.${/^[\w$]+$/.test(prop) ? prop : `[${JSON.stringify(prop)}]`}`;

export function copyCode(out: Splice, component: ComponentModel, source: string, range: Range, extra: readonly Rewrite[] = []): void {
  const all = [...componentRewrites(component, source), ...extra];
  const copy = (outer: Range, skip: readonly Rewrite[]): void => {
    const inside = all
      .filter((rewrite) => !skip.includes(rewrite) && outer.start <= rewrite.start && rewrite.end <= outer.end)
      .sort((a, b) => a.start - b.start || b.end - a.end);
    let cursor = outer.start;
    for (const rewrite of inside) {
      if (rewrite.start < cursor) continue;
      out.copy(cursor, rewrite.start);
      rewrite.write(out, (inner) => copy(inner, inner.start === rewrite.start && inner.end === rewrite.end ? [...skip, rewrite] : []));
      cursor = rewrite.end;
    }
    out.copy(cursor, outer.end);
  };
  copy(range, []);
}

export function trimBlock(source: string, body: Range, limit = body.end - 1): Range {
  let start = body.start + 1;
  let end = limit;
  while (start < end && /\s/.test(source[start] as string)) start += 1;
  while (end > start && /\s/.test(source[end - 1] as string)) end -= 1;
  return { start, end };
}

export function lookupName(marker: number): string {
  return marker === -1 ? "$root" : `$e${marker}`;
}

export function elementOf(component: ComponentModel, marker: number): MarkedElement | undefined {
  return component.elements.find((e) => e.marker === marker);
}

// The loop constants that some ranges read, in source order, and the ranges with what those constants are computed from.
function withConstants(component: ComponentModel, ranges: readonly Range[]): { ranges: readonly Range[]; constants: readonly DerivedConstant[] } {
  const all = [...ranges];
  const constants: DerivedConstant[] = [];
  for (const constant of [...component.loopConstants].reverse()) {
    if (!constant.reads.some(({ range }) => within(all)(range))) continue;
    all.push(constant.expression);
    constants.unshift(constant);
  }
  return { ranges: all, constants };
}

export function readsLoop(component: ComponentModel, marker: number, ranges: readonly Range[]): boolean {
  const element = elementOf(component, marker);
  if (element === undefined) return false;
  const found = withConstants(component, ranges);
  const inside = within(found.ranges);
  return found.constants.length > 0 || element.indexReads.some(inside) || iterationCaptures(component, marker).some((c) => c.reads.some(inside));
}

// Whether both groups of ranges need the same loop local.
export function shareLoop(component: ComponentModel, marker: number, one: readonly Range[], other: readonly Range[]): boolean {
  const [first, second] = [withConstants(component, one), withConstants(component, other)];
  const both = (reads: readonly Range[]): boolean => reads.some(within(first.ranges)) && reads.some(within(second.ranges));
  return first.constants.some((constant) => second.constants.includes(constant)) || both(elementOf(component, marker)?.indexReads ?? []) || both(iterationCaptures(component, marker).flatMap((c) => c.reads));
}

// The index and the captures stay as the build wrote them. A constant follows state, so it is written where it is read.
export function writeLoopLocals(out: Splice, component: ComponentModel, source: string, marker: number, el: string, ranges: readonly Range[], depth: string): void {
  writeLoopData(out, component, source, marker, el, ranges, depth);
  writeLoopConstants(out, component, source, marker, ranges, depth);
}

export function writeLoopConstants(out: Splice, component: ComponentModel, source: string, marker: number, ranges: readonly Range[], depth: string): void {
  const extra = iterationCaptures(component, marker).flatMap((capture) => captureRewrites(component, capture, capture.reads, source));
  for (const { declaration } of withConstants(component, ranges).constants) {
    out.insert(`${depth}const `, declaration.start);
    copyCode(out, component, source, declaration, extra);
    out.insert(";\n");
  }
}

export const readsConstant = (component: ComponentModel, ranges: readonly Range[]): boolean => withConstants(component, ranges).constants.length > 0;

export function writeLoopData(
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
  const inside = within(withConstants(component, ranges).ranges);
  if (element.index !== undefined && element.indexReads.some(inside)) {
    out.insert(`${depth}const ${element.index} = +${el}.dataset.i;\n`);
  }
  const captures = iterationCaptures(component, marker);
  if (!captures.some((c) => c.reads.some(inside))) return;
  const locals = captures.map((capture) => given(capture, captureLocal(component, capture, source)));
  const form = dataVForm(captures.map((c) => c.shape));
  if (form === "s") out.insert(`${depth}const ${locals[0]} = ${el}.dataset.v;\n`);
  else if (form === "n") out.insert(`${depth}const ${locals[0]} = +${el}.dataset.v;\n`);
  else out.insert(`${depth}const [${locals.join(", ")}] = JSON.parse(${el}.dataset.v);\n`);
}

function writeCaptures(out: Splice, component: ComponentModel, source: string): void {
  const captures = component.captures.filter((capture) => capture.scope === "instance").sort((a, b) => a.slot - b.slot);
  if (captures.length === 0) return;
  const waiting = component.starts.map(({ capture }) => capture);
  const locals = [...captures.map((capture) => given(capture, captureLocal(component, capture, source), waiting.includes(capture.slot))), ...orderNames(component)];
  const text = islandText(component);
  if (component.dev && component.island !== "never" && component.island !== "late") out.insert(`${indent}$find(${JSON.stringify(component.id)}, [[-1, ${text.replace(/\.textContent$/, "")}]]);\n`);
  out.insert(`${indent}const [${locals.join(", ")}] = JSON.parse(${text});\n`);
}

export function writeState(out: Splice, component: ComponentModel, copy = (range: Range): void => out.copy(range.start, range.end)): void {
  for (const state of keptStates(component)) {
    out.insert(`${indent}let ${state.local ?? state.name}`, state.declaration.start);
    if (memberOf(component, state)?.member === "loading") out.insert(" = false");
    if (state.capture !== undefined) {
      out.insert(` = $p${state.capture}${component.starts.includes(state) ? "?.[0]" : ""}`);
    } else if (state.initialiser.start !== state.initialiser.end) {
      out.insert(" = ");
      copy(state.initialiser);
    }
    out.insert(";\n");
  }
}

export function writeDerived(out: Splice, component: ComponentModel, source: string): void {
  for (const derived of component.derived) {
    if (derived.reads.length === 0 || derived.inlined) continue;
    if (derived.kept) {
      const [name] = derived.names;
      if (derived.keyed) {
        writeKeyed(out, component, name as string, derived.mask, derived.declaration.start, () => copyCode(out, component, source, derived.expression));
        continue;
      }
      out.insert(`${indent}let $c_${name};\n${indent}const $d_${name} = () => ($c_${name} ||= [`, derived.declaration.start);
      copyCode(out, component, source, derived.expression);
      out.insert("])[0];\n");
      continue;
    }
    if (derived.shared.length > 0) out.insert(`${indent}let $c_${derived.names[0]};\n`);
    derived.names.forEach((name, index) => {
      if (!derived.reads.some((read) => read.name === index)) return;
      out.insert(`${indent}const $d_${name} = () => (${keepsItself(derived) ? `$c_${name} ||= ` : ""}`, derived.declaration.start);
      copyCode(out, component, source, derived.expression);
      out.insert(`)${derived.accessors[index] ?? ""};\n`);
    });
  }
}

// The kept values that a change of this pass makes old. A row has no mask, and what it reads of its item is no state.
export function writeDrops(out: Splice, component: ComponentModel, isMasked: boolean, isRow: boolean, depth: string): void {
  const every = component.states.reduce((all, { bit }) => all | (1 << bit), 0);
  const drops = new Map<number, string[]>();
  for (const { kept, keyed, shared, mask, names } of component.derived) {
    if (keyed) continue;
    if (shared.length === 0 && (!kept || (mask === 0 && !isRow))) continue;
    const by = kept && isMasked && (mask & every) !== every ? mask : 0;
    drops.set(by, [...(drops.get(by) ?? []), `$c_${names[0]} = `]);
  }
  for (const [mask, dropped] of drops) out.insert(`${depth}${mask === 0 ? "" : `if ($mask & ${mask}) `}${dropped.join("")}0;\n`);
}

export function writeClientFunctions(out: Splice, component: ComponentModel, source: string): void {
  for (const fn of component.clientFunctions) {
    out.insert(fn.keyword === undefined ? indent : `${indent}${fn.keyword} `);
    copyCode(out, component, source, fn.declaration);
    out.insert(fn.keyword === undefined ? "\n" : ";\n");
  }
}

export function selectorText(component: ComponentModel, marker: number): string {
  const name = markerOf(component, marker);
  return component.dev ? `[data-r="${name}"]` : `[data-r=${name}]`;
}


const isPlainLookup = (component: ComponentModel, { marker, scope, each }: MarkedElement): boolean =>
  scope === undefined && each === "one" && !component.nested && !isPassed(component, marker) && sideOf(component, marker) !== marker;

function sharesLookup(component: ComponentModel, used: ReadonlySet<number>): boolean {
  return component.elements.filter((element) => used.has(element.marker) && isPlainLookup(component, element)).length >= 3;
}

export function anyMarker(component: ComponentModel): string {
  return JSON.stringify(selectorText(component, 0)).replace(/0(?=\D*$)/, '" + $n + "');
}

export function lookupOf(component: ComponentModel, element: MarkedElement, shares: boolean): string {
  if (shares && isPlainLookup(component, element)) return `$one(${element.marker})`;
  return search(component, element.scope, markerSelector(component, element.marker), element.each === "many");
}

export function templateSelector(component: ComponentModel, marker: number): string {
  return JSON.stringify(selectorText(component, marker).replace("data-r", "data-t"));
}

export function markerSelector(component: ComponentModel, marker: number): string {
  const text = selectorText(component, marker);
  return JSON.stringify(isPassed(component, marker) ? text.replace("data-r", "data-o") : text);
}

function refLocal(component: ComponentModel, ref: Ref): string {
  const marker = ref.elements[0] ?? -1;
  return ref.all || elementOf(component, marker)?.count === "many" ? `$r_${ref.name}` : lookupName(marker);
}

function readRefs(component: ComponentModel): Ref[] {
  const removed = within(removedRanges(component));
  return component.refs.filter((ref) => ref.reads.some(({ range }) => !removed(range)));
}

function writeRefs(out: Splice, component: ComponentModel, refs: readonly Ref[]): void {
  for (const ref of refs) {
    const markers = [...ref.elements].filter((marker) => marker !== -1).sort((a, b) => a - b);
    const selector = JSON.stringify(markers.map((marker) => selectorText(component, marker)).join(","));
    let value: string;
    if (!ref.all) {
      const marker = markers[0] ?? -1;
      const scope = elementOf(component, marker)?.scope;
      if (copiesAround(component, marker) !== undefined) value = `${listName(component, marker)}[0] ?? null`;
      else value = `${search(component, scope, selector, false)}${component.nested && scope === undefined ? " ?? null" : ""}`;
    } else if (markers.length === 0) value = "[$root]";
    else {
      const own = component.nested ? search(component, undefined, selector, true) : `[...${search(component, undefined, selector, true)}]`;
      value = ref.elements.includes(-1) ? `[$root, ...${own}]` : own;
    }
    out.insert(`${indent}const ${refLocal(component, ref)} = ${value};\n`);
  }
}

function lookups(component: ComponentModel, flush: boolean, refs: readonly Ref[]): Pick<Lookups, "used" | "listed"> {
  const used = new Set<number>(component.dev ? component.elements.map((element) => element.marker) : []);
  if (flush) {
    for (const binding of component.bindings) used.add(binding.element);
    for (const { sides } of component.conditionals) for (const { marker } of sides) used.add(marker);
    for (const { element } of component.projections) used.add(element);
    for (const { marker } of component.lists) used.add(marker);
  }
  const outside = new Set([...component.gives, ...component.handlers.filter((handler) => !handler.delegated)].filter(({ list }) => list === undefined).map(({ element }) => element));
  const inRows = new Set(listsIn(component).flatMap(({ elements }) => elements.map(({ marker }) => marker)));
  for (const marker of [...component.controls.wakes, ...component.controls.meets.map(({ binding }) => binding.element)]) if (!inRows.has(marker)) outside.add(marker);
  const inside: number[] = [];
  for (const ref of refs) {
    const marker = ref.elements[0] ?? -1;
    if (ref.all) continue;
    if (refLocal(component, ref).startsWith("$e") || copiesAround(component, marker) !== undefined) outside.add(marker);
    else inside.push(marker);
  }
  const listed = new Set([...outside].filter((marker) => copiesAround(component, marker) !== undefined));
  for (const { marker, scope } of flush ? component.lists : []) if (copiesIn(component, scope) !== undefined) listed.add(marker);
  for (const marker of outside) used.add(marker);
  used.delete(-1);
  for (const marker of [...used, ...inside]) {
    for (let side = elementOf(component, marker)?.scope; side !== undefined; side = elementOf(component, side)?.scope) used.add(side);
  }
  return { used, listed };
}

// What holds the elements of an instance: its root, or what stands around the template of one with no element of its own.
export const searchedNode = ({ rootless }: ComponentModel): string => (rootless ? "$root.parentNode" : "$root");

function writeLookups(out: Splice, component: ComponentModel, source: string, flush: boolean): void {
  const refs = readRefs(component);
  const { used, listed } = lookups(component, flush, refs);
  const named = refs.filter((ref) => refLocal(component, ref).startsWith("$r_"));
  const owned = component.nested && (used.size > 0 || named.length > 0 || component.handlers.some((handler) => handler.delegated));
  if (owned) {
    const above = passesDown(component) || component.projections.some((list) => list.component) || component.conditionals.some(({ sides }) => sides.some((side) => side.component !== undefined));
    const closest = `closest("[data-c=${component.id}]${component.inner ? `,[data-b~=${component.id}]` : ""}")`;
    const found = component.rootless ? `$scope($el, "${component.id}")` : `$el.${above ? `parentElement${component.mixed ? "?" : ""}.` : ""}${closest}`;
    out.insert(`${indent}const $own = ($el) => ${component.mixed ? `(${found} ?? $root)` : found} === $root;\n`);
  }
  const shares = sharesLookup(component, used);
  if (shares) out.insert(`${indent}const $one = ($n) => $root.querySelector(${anyMarker(component)});\n`);
  for (const marker of [...listed].sort((a, b) => a - b)) out.insert(`${indent}const $l${marker} = [];\n`);
  writeLookupsIn({ out, component, source, used, listed, shares }, undefined, indent);
  writeRefs(out, component, named);
}

// What the build wrote for a prop with no value is not what the binding gives for it, so the first delivery writes them all.
export const keptProps = ({ receives }: ComponentModel): number => receives.reduce((all, { state }) => (state?.capture === undefined ? all : all | (1 << state.bit)), 0);

// What an edit has to leave as it was for the next instance to take over the state of this one.
function writeKept(out: Splice, component: ComponentModel, source: string, types: readonly Range[]): void {
  const states = keptStates(component).filter((state) => memberOf(component, state) === undefined);
  if (states.length === 0) return;
  const text = ({ start, end }: Range): string => source.slice(start, end).replace(/\s+/g, " ");
  const key = JSON.stringify([component.id, ...states.map(({ declaration }) => text(declaration)), ...types.map(text)]);
  const names = states.map(({ local, name }) => local ?? name).join(", ");
  const two = indent.repeat(2);
  const mask = states.reduce((all, { bit }) => all | (1 << bit), 0);
  out.insert(`${indent}$me.keep(${JSON.stringify(key)}, [${names}], () => [${names}], ($kept) => {\n${two}[${names}] = $kept;\n`);
  if (waits(component)) out.insert(`${two}$wait = false;\n`);
  if (hasDirty(component)) out.insert(`${two}$dirty |= ${mask};\n`);
  if (keepsSends(component)) out.insert(`${two}$out |= ${(1 << component.channels.length) - 1};\n`);
  if (needsFlush(component)) out.insert(`${two}$flush();\n`);
  out.insert(`${indent}});\n`);
}

interface CoreForm {
  exported: string;
  local: string;
}

export const coreNames = ({ name, forms }: Core): string[] => Array.from({ length: forms }, (_, form) => formName(name, form));

// The attach functions of the component that another one returns. Where it has several forms the script is given them, since only the page knows which.
export function coreForms({ name, core }: ComponentModel, file: string): CoreForm[] {
  if (core?.live !== true) return [];
  return coreNames(core).map((form, index) => ({ exported: `$${form}`, local: core.file === file ? `$${form}` : `$core_${formName(name, index)}` }));
}

export const takesTurns = ({ core }: ComponentModel): boolean => core?.live === true && core.again && core.forms > 1;

export function coreImports(components: readonly ComponentModel[], file: string): string {
  return components
    .filter(({ core }) => core?.file !== file)
    .flatMap((component) => coreForms(component, file).map(({ exported, local }) => `import { ${exported} as ${local} } from ${JSON.stringify(`${corePrefix}${component.core?.file}#${exported.slice(1)}`)};\n`))
    .join("");
}

function writeCores(out: Splice, component: ComponentModel, file: string, isOpen: boolean): void {
  if (component.core?.live !== true) return;
  const [form] = coreForms(component, file);
  const one = takesTurns(component) ? `$turn($root, $cores, $core, "${component.id}")` : isOpen ? undefined : `${form?.local}($root, $core)`;
  if (one !== undefined) out.insert(`${indent}${component.removable ? "const $end = " : ""}${one};\n`);
  else if (component.removable) out.insert(`${indent}const $ends = $cores.map(($each) => $each($root, $core));\n${indent}const $end = () => $ends.forEach(($each) => $each?.());\n`);
  else out.insert(`${indent}for (const $each of $cores) $each($root, $core);\n`);
}

// Nothing of an idle form runs, but a component that returns this one calls all its forms.
export function writeIdle(out: Splice, component: ComponentModel): void {
  out.insert(`export function $${component.name}() {}\n`);
}

export function writeAttach(out: Splice, component: ComponentModel, source: string, { file, types }: ModuleModel, isOpen: boolean): void {
  out.glue(component.fn.start);
  out.insert(`export function $${component.name}($root${component.inner ? ", $link = $root" : ""}${isOpen ? ", $cores" : ""}) {\n`);
  if (component.again && component.chosen) out.insert(`${indent}if (!$root) return "${component.id}";\n`);
  else if (component.inner && (component.chosen || (component.passive && component.channels.some(({ kind, followed, capture }) => kind === "context" && followed !== undefined && capture === undefined)))) out.insert(`${indent}if (!$root.matches("[data-c=${component.id}],[data-b~=${component.id}]")) return;\n`);
  if (component.core?.live === true) out.insert(`${indent}const $core = {${component.controls.wakes.includes(-1) ? ' dataset: { o: "" } ' : ""}};\n`);
  if (component.removable) out.insert(`${indent}const $me = $instance();\n${indent}const $stop = new AbortController();\n`);
  writeCaptures(out, component, source);
  writeState(out, component);
  writeLiveState(out, component);
  if (waits(component)) out.insert(`${indent}let $wait = !$p${component.starts[0]?.capture};\n`);
  writeChannels(out, component);
  if (component.dev) writeFreeze(out, component, indent);
  if (component.dev) writeKept(out, component, source, types);
  const flush = needsFlush(component);
  if (hasDirty(component)) out.insert(`${indent}let $dirty = ${component.late ? keptProps(component) & ~heldBack(component) : 0};\n`);
  const locals = [...lifecycleLocals(component), ...(usesOld(component) ? ["$old"] : []), ...sharedLocals(component)];
  if (locals.length > 0) out.insert(`${indent}let ${locals.join(", ")};\n`);
  writeDerived(out, component, source);
  writeClientFunctions(out, component, source);
  if (flush) writeWrappers(out, component);
  writeResources(out, component, source);
  writeTextFunction(out, component);
  writeLookups(out, component, source, flush);
  writeListFunctions(out, component, source);
  writePull(out, component);
  if (flush && !receivesInPlace(component)) writeFlush(out, component, source);
  writeProviders(out, component, source);
  if (component.dev) writeChecks(out, component, source);
  writeMeets(out, component, source);
  writeReceive(out, component, source);
  if (component.late && hasDirty(component) && writesUnarrived(component, keptProps(component))) out.insert(`${indent}$dirty = 0;\n`);
  writeJoin(out, component);
  writeSync(out, component, source);
  writeFirstRows(out, component);
  writeGiven(out, component, source, flush);
  writeWakes(out, component);
  writeListeners(out, component, source, flush);
  const held = (component.held === true || component.dev) && component.clients.length + component.effects.length > 0;
  if (held) out.insert(`${indent}const $go = () => {\n`);
  writeClients(out, component, source);
  writeFirstEffects(out, component, source);
  writePause(out, component, source);
  if (held) out.insert(`${indent}};\n${indent}$root.$h ? $root.$h($go) : $go();\n`);
  writeEnd(out, component);
  writeCores(out, component, file, isOpen);
  if (component.removable) writeDispose(out, component);
  out.insert("}\n");
  out.glue(undefined);
}
