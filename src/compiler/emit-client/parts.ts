import { bitsOf } from "../analyse/unarrived.ts";
import type { ClientList, ComponentModel, ModuleModel, RowPart } from "../analyse/model.ts";
import { listsIn } from "../analyse/rows.ts";
import { type CopiedRange, createSplice, type Splice } from "../splice.ts";
import { copyCode, indent, writeClientFunctions, writeDerived, writeDrops, writeState } from "./attach.ts";
import { isOrderedStyle, urlCheck } from "./bindings.ts";
import { controlRead, writeRowMeets } from "./controls.ts";
import { writeListeners, writeRowHandlers, writeRowListeners } from "./events.ts";
import { hasDirty, needsFlush, passesValue, usesOld, writeWrappers } from "./flush.ts";
import { fillsText, hearName, writePartFill, writeRowState, writeRowValues, writeUrlFunction } from "./lists.ts";
import { lifecycleLocals, pauses, writeEffects, writeFirstEffects, writePause, writeStops } from "./effects.ts";
import { writeResources } from "./resource.ts";
import { keepsSends, pulls, sharedLocals, writeChannels, writeHears, writeMoved, writeSends } from "./shared.ts";
import { copyWithStores, helperImport, storeHelpers } from "./stores.ts";

export const partPrefix = "stato:part/";

export function partImports(components: readonly ComponentModel[]): string {
  const parts = new Map<string, RowPart>();
  for (const part of components.flatMap((component) => listsIn(component)).flatMap((list) => list.parts)) parts.set(part.tag, part);
  return [...parts.values()]
    .map((part) => ({ ...part, heard: part.hears ? `, $on_${part.name}${hearName(part) === `$on_${part.name}` ? "" : ` as ${hearName(part)}`}` : "" }))
    .map(({ local, name, file, heard }) => `import { $${name}${local === `$${name}` ? "" : ` as ${local}`}${heard} } from ${JSON.stringify(`${partPrefix}${file}#${name}`)};\n`)
    .join("");
}

function writeKnown(out: Splice, component: ComponentModel): void {
  const two = indent.repeat(2);
  if (component.dev) out.insert(`${indent}const $known = $rows.get($root);\n${indent}if ($known) {\n${two}$known($props);\n${two}return $known;\n${indent}}\n`);
}

const keep = (component: ComponentModel): string => (component.dev ? `${indent}$rows.set($root, $next);\n` : "");
const rowsMap = (component: ComponentModel): string => (component.dev ? "const $rows = new WeakMap();\n" : "");

function writeInstance(out: Splice, component: ComponentModel, source: string, list: ClientList): void {
  writeRowListeners(out, component);
  const two = indent.repeat(2);
  const [props] = list.parameters;
  if (props === undefined) {
    out.insert(`${rowsMap(component)}export const $${component.name} = ($root) => {\n${indent}const $next = () => {};\n`);
    if (component.dev) out.insert(`${indent}if ($rows.has($root)) return $next;\n${keep(component)}`);
  } else {
    out.insert(`${rowsMap(component)}export const $${component.name} = ($root, $props) => {\n`);
    writeKnown(out, component);
    out.insert(`${indent}let `);
    out.copy(props.pattern.start, props.pattern.end);
    out.insert(" = $props;\n");
  }
  writeDerived(out, component, source);
  writeClientFunctions(out, component, source);
  writeState(out, component, (range) => copyCode(out, component, source, range));
  if (needsFlush(component)) writeWrappers(out, component);
  writeRowState(out, component, list, "$root", indent);
  const value = passesValue(component);
  const flushes = needsFlush(component);
  const writes = flushes || (props === undefined && list.bindings.length > 0);
  if (writes) {
    writeRowMeets(out, component, source, list, "$root", indent);
    out.insert(`${indent}const $flush = (${value ? "$v" : ""}) => {\n`);
    writeDrops(out, component, false, true, two);
    writeRowValues(out, component, source, list, "$root", two);
    out.insert(`${value ? `${two}return $v;\n` : ""}${indent}};\n`);
    writeReads(out, component);
    out.insert(`${indent}$flush();\n`);
  }
  writeRowHandlers(out, component, source, list, needsFlush(component));
  writeListeners(out, component, source, needsFlush(component));
  if (props !== undefined) {
    out.insert(`${indent}const $next = ($props) => {\n${two}(`);
    out.copy(props.pattern.start, props.pattern.end);
    out.insert(" = $props);\n");
    if (writes) out.insert(`${two}$flush();\n`);
    else {
      writeDrops(out, component, false, true, two);
      writeRowValues(out, component, source, list, "$root", two);
    }
    out.insert(`${indent}};\n${writes || list.bindings.length === 0 ? "" : `${indent}$next($props);\n`}${keep(component)}`);
  }
  out.insert(`${indent}return $next;\n};\n`);
}

function writeTake(out: Splice, component: ComponentModel): void {
  const { receives } = component;
  if (receives.length === 0) return;
  const [two, dirty] = [indent.repeat(2), hasDirty(component)];
  const local = (at: number): string => receives[at]?.state?.local ?? (receives[at]?.state?.name as string);
  out.insert(`${indent}let ${receives.map((_, at) => local(at)).join(", ")};\n${indent}const $take = ({ `);
  receives.forEach(({ prop, fallback }, at) => {
    out.insert(`${at === 0 ? "" : ", "}${JSON.stringify(prop)}: $n${at}`);
    if (fallback === undefined) return;
    out.insert(" = ");
    out.copy(fallback.start, fallback.end);
  });
  out.insert(" }) => {\n");
  receives.forEach(({ state }, at) => {
    out.insert(dirty ? `${two}Object.is(${local(at)}, ${local(at)} = $n${at}) || ($dirty |= ${1 << (state?.bit as number)});\n` : `${two}${local(at)} = $n${at};\n`);
  });
  out.insert(`${indent}};\n${indent}$take($props);\n`);
}

function writeStartedFlush(out: Splice, component: ComponentModel, source: string, list: ClientList): void {
  const [two, three, four] = [2, 3, 4].map((times) => indent.repeat(times)) as [string, string, string];
  const value = passesValue(component);
  const tells = keepsSends(component);
  const loops = hasDirty(component);
  if (tells) {
    out.insert(`${indent}const $tell = () => {\n`);
    writeSends(out, component, two);
    out.insert(`${indent}};\n`);
  }
  out.insert(`${indent}const $flush = (${value ? "$v" : ""}) => {\n${tells ? `${two}$tell();\n` : ""}${two}if ($busy) return${value ? " $v" : ""};\n`);
  const depth = loops ? four : two;
  if (loops) out.insert(`${two}$busy = 1;\n${pulls(component) ? `${two}$pull();\n` : ""}${two}try {\n${three}do {\n${four}const $mask = $dirty;\n${four}$dirty = 0;\n`);
  writeDrops(out, component, loops, true, depth);
  writeRowValues(out, component, source, list, "$root", depth);
  if (loops) {
    writeEffects(out, component, source, four);
    out.insert(`${three}} while ($busy < 2 && ${pulls(component) ? "!$pull() && " : ""}$dirty);\n${two}} finally {\n${three}if (--$busy) $stop();\n${tells ? `${three}$tell();\n` : ""}${two}}\n${pulls(component) ? `${two}if ($dirty) $hear();\n` : ""}`);
  }
  out.insert(`${value ? `${two}return $v;\n` : ""}${indent}};\n`);
}

function writeStarted(out: Splice, component: ComponentModel, source: string, list: ClientList): void {
  const [two, three] = [indent.repeat(2), indent.repeat(3)];
  const takes = component.receives.length > 0;
  const loops = hasDirty(component);
  const consumes = component.channels.some(({ kind }) => kind === "context");
  out.insert(`${rowsMap(component)}export const $${component.name} = ($root, $props, $kept, $row${consumes ? ", $at" : ""}) => {\n`);
  writeKnown(out, component);
  writeChannels(out, component);
  if (loops) out.insert(`${indent}let $dirty = 0;\n`);
  const once = !loops && component.effects.length > 0;
  const locals = [...new Set(["$busy", ...(once ? ["$live"] : []), ...lifecycleLocals(component), ...(usesOld(component) ? ["$old"] : []), ...sharedLocals(component)])];
  out.insert(`${indent}let ${locals.join(", ")};\n`);
  writeTake(out, component);
  writeDerived(out, component, source);
  writeClientFunctions(out, component, source);
  writeState(out, component, (range) => copyCode(out, component, source, range));
  if (needsFlush(component)) writeWrappers(out, component);
  writeResources(out, component, source);
  writeRowState(out, component, list, "$root", indent);
  writeMoved(out, component);
  out.insert(`${indent}const $stop = () => {\n${two}$busy = 2;\n${loops ? `${two}$live = 0;\n` : ""}`);
  if (pauses(component)) out.insert(`${two}$watch.disconnect();\n`);
  writeStops(out, component, two);
  out.insert(`${indent}};\n`);
  const writes = loops || needsFlush(component) || list.bindings.length > 0;
  if (writes) {
    writeRowMeets(out, component, source, list, "$root", indent);
    writeStartedFlush(out, component, source, list);
    writeReads(out, component);
    out.insert(`${indent}$flush();\n`);
  }
  writeHears(out, component);
  writeListeners(out, component, source, needsFlush(component));
  const effects = component.effects.length > 0;
  if (takes || (writes && !effects)) {
    out.insert(`${indent}const $next = ${effects ? "$take" : `(${takes ? "$props" : ""}) => {\n${takes ? `${two}$take($props);\n` : ""}${two}$flush();\n${indent}}`};\n`);
  } else out.insert(`${indent}const $next = () => {};\n`);
  out.insert(keep(component));
  writePause(out, component, source);
  if (!effects) {
    out.insert(`${indent}$kept.push([$row, ($on) => $on || $stop()]);\n${indent}return $next;\n};\n`);
    return;
  }
  out.insert(`${indent}$kept.push([$row, ($on) => {\n${two}if (!$on) return $stop();\n${two}if ($root.isConnected) {\n`);
  if (loops) out.insert(`${three}if (!$live) $dirty = $live = ${1 << bitsOf(component)};\n${three}$flush();\n`);
  else {
    out.insert(`${writes ? `${three}$flush();\n` : ""}${three}if (!$live) {\n${three}${indent}$live = 1;\n`);
    writeFirstEffects(out, component, source, three + indent);
    out.insert(`${three}}\n`);
  }
  out.insert(`${two}}\n${two}return 1;\n${indent}}]);\n${indent}return $next;\n};\n`);
}

function writeReads(out: Splice, component: ComponentModel): void {
  const reads = component.controls.reads.map((read) => `${indent.repeat(2)}${controlRead(read)};\n`).join("");
  if (reads !== "") out.insert(`${indent}if ($root.isConnected) {\n${reads}${indent}}\n`);
}

export function emitPart({ sourceText: source, model }: { sourceText: string; model: ModuleModel }): { code: string; ranges: readonly CopiedRange[] } {
  const component = model.components.find(({ live }) => live) as ComponentModel;
  const out = createSplice(source);
  const [list] = component.lists;
  const targets = listsIn(component).flatMap(({ bindings }) => bindings.map(({ target }) => target));
  if (targets.some(({ kind }) => kind === "url")) out.insert(`import { safeUrl as ${urlCheck} } from "stato:helper/safe-url";\n`);
  out.insert(helperImport("reconcile", { text: list !== undefined && fillsText(list) }));
  out.insert(helperImport("style", { style: targets.some(isOrderedStyle) }));
  out.insert(helperImport("pause", { pause: pauses(component) }));
  out.insert(helperImport("context", { consume: component.channels.some(({ kind }) => kind === "context") }));
  out.insert(storeHelpers(model.stores, false));
  for (const range of [...model.clientImports, ...model.clientScope]) {
    copyWithStores(out, model.stores, range);
    out.insert("\n");
  }
  if (list === undefined) return { code: "", ranges: [] };
  writeUrlFunction(out, component, "");
  if (component.effects.length + component.resources.length + component.channels.length > 0) writeStarted(out, component, source, list);
  else if (component.states.length > 0 || component.handlers.length > 0) writeInstance(out, component, source, list);
  else writePartFill(out, component, source, list);
  const { text, ranges } = out.finish();
  return { code: text, ranges };
}
