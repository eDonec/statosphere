import type { ClientList, ComponentModel, Given, Handler, Range } from "../analyse/model.ts";
import { passiveEvents } from "../html-tables.ts";
import type { Splice } from "../splice.ts";
import { anyMarker, copyCode, elementOf, givenRead, indent, lookupName, markerSelector, type Rewrite, readsConstant, readsLoop, searchedNode, trimBlock, writeLoopConstants, writeLoopData, writeLoopLocals } from "./attach.ts";
import { listName } from "./branches.ts";
import { writeRun } from "./flush.ts";
import { listOfHandler, writeItem } from "./lists.ts";

const propertyName = (name: string): string => (/^[\w$]+$/.test(name) ? name : JSON.stringify(name));

function bodyRanges(handler: Handler): readonly Range[] {
  return handler.source.kind === "inline" ? [handler.source.fn] : [];
}

function hitRewrites(handler: Handler, el: string): Rewrite[] {
  if (!handler.delegated) return [];
  return handler.currentTargets.map((range) => ({ ...range, write: (out: Splice) => out.insert(el, range.start) }));
}

// Whether the body names its event anywhere but in the `currentTarget` reads that are written as the element.
function usesEvent(source: string, { currentTargets }: Handler, body: Range, name: string): boolean {
  if (!/^[\w$]+$/.test(name)) return true;
  const word = new RegExp(`(?<![\\w$])${name.replaceAll("$", "\\$")}(?![\\w$])`, "g");
  const count = (text: string): number => text.match(word)?.length ?? 0;
  const rewritten = currentTargets.reduce((all, { start, end }) => all + count(source.slice(start, end)), 0);
  return count(source.slice(body.start, body.end)) > rewritten;
}

function writeCall(out: Splice, component: ComponentModel, source: string, handler: Handler, depth: string, el: string): void {
  const from = handler.source;
  const extra = hitRewrites(handler, el);
  if (handler.before !== undefined) {
    const event = from.kind === "inline" && from.spliced && !handler.delegated ? (from.parameter ?? "$ev") : "$ev";
    out.insert(`${depth}${givenRead(component, handler.before)}?.(${event});\n${depth}if (${event}.defaultPrevented) return;\n`);
  }
  if (from.kind === "named") {
    out.insert(from.readsThis ? `${depth}${from.name}.call(${el}, $ev);\n` : `${depth}${from.name}($ev);\n`);
  } else if (from.kind === "refresh") {
    out.insert(`${depth}$rf_${from.resource}();\n`);
  } else if (from.kind === "given") {
    out.insert(`${depth}${givenRead(component, from.prop)}?.($ev);\n`);
  } else if (!from.spliced) {
    out.insert(`${depth}(`);
    copyCode(out, component, source, from.fn, extra);
    out.insert(from.functionExpression ? `).call(${el}, $ev);\n` : ")($ev);\n");
  } else {
    if (handler.delegated && from.parameter !== undefined && usesEvent(source, handler, from.body, from.parameter)) out.insert(`${depth}const ${from.parameter} = $ev;\n`);
    if (source[from.body.start] === "{") {
      const inner = trimBlock(source, from.body);
      if (inner.start < inner.end) {
        out.insert(depth);
        copyCode(out, component, source, inner, extra);
        out.insert("\n");
      }
    } else {
      out.insert(depth);
      copyCode(out, component, source, from.body, extra);
      out.insert(";\n");
    }
  }
}

function writeBody(
  out: Splice,
  component: ComponentModel,
  source: string,
  handler: Handler,
  depth: string,
  flush: boolean,
  el: string,
): void {
  const flushes = flush && handler.assignsMask !== 0;
  const list = listOfHandler(component, handler);
  if (list !== undefined) {
    const inside = depth + indent;
    out.insert(`${depth}const $it = $at${list.marker}(${el});\n${depth}if ($it) {\n`);
    const block = writeItem(out, source, list, handler, inside);
    writeRun(out, inside, flushes, handler.guarded, block, (inner) => writeCall(out, component, source, handler, inner, el));
    out.insert(`${depth}}\n`);
    return;
  }
  writeLoopLocals(out, component, source, handler.element, el, bodyRanges(handler), depth);
  writeRun(out, depth, flushes, handler.guarded, false, (inner) => writeCall(out, component, source, handler, inner, el));
}

function selector(component: ComponentModel, handler: Handler): string {
  return markerSelector(component, handler.element);
}

function listenerOptions(component: ComponentModel, event: string, capture: boolean, passive: boolean): string {
  const listed = passiveEvents.has(event);
  if (!component.removable && !listed) return capture ? ", true" : "";
  const options = [...(capture ? ["capture: true"] : []), ...(listed ? [`passive: ${passive}`] : []), ...(component.removable ? ["signal: $stop.signal"] : [])];
  return `, { ${options.join(", ")} }`;
}

function needsMatch(component: ComponentModel, handler: Handler): boolean {
  const { source } = handler;
  const bound = source.kind === "inline" ? source.functionExpression : source.kind === "named" && source.readsThis;
  return bound || component.nested || handler.currentTargets.length > 0 || listOfHandler(component, handler) !== undefined || readsLoop(component, handler.element, bodyRanges(handler));
}

function writeDelegated(out: Splice, component: ComponentModel, source: string, event: string, flush: boolean): void {
  const group = component.handlers.filter((handler) => handler.delegated && handler.event === event);
  const options = listenerOptions(component, event, false, group.every((handler) => handler.passive));
  const find = (sel: string): string => `$ev.composedPath().find(($el) => $el.matches?.(${sel}) && $own($el))`;
  out.insert(`${indent}${searchedNode(component)}.addEventListener(${JSON.stringify(event)}, ($ev) => {\n`);
  const [only] = group;
  if (group.length === 1 && only !== undefined) {
    const hit = component.nested ? find(selector(component, only)) : `$ev.target.closest(${selector(component, only)})`;
    out.insert(`${indent.repeat(2)}const $hit = ${hit};\n`);
    out.insert(`${indent.repeat(2)}if ($hit) {\n`);
    writeBody(out, component, source, only, indent.repeat(3), flush, "$hit");
    out.insert(`${indent.repeat(2)}}\n${indent}}${options});\n`);
    return;
  }
  const matched = group.some((handler) => needsMatch(component, handler));
  const shared = !component.nested && group.length >= 3;
  if (shared) out.insert(`${indent.repeat(2)}const $in = ($n) => $ev.target.closest(${anyMarker(component)});\n`);
  if (matched) out.insert(`${indent.repeat(2)}let $hit;\n`);
  else if (!shared) out.insert(`${indent.repeat(2)}const $hit = $ev.target;\n`);
  group.forEach((handler, index) => {
    out.insert(index === 0 ? `${indent.repeat(2)}if` : " else if");
    if (shared) out.insert(needsMatch(component, handler) ? ` (($hit = $in(${handler.element}))) {\n` : ` ($in(${handler.element})) {\n`);
    else if (component.nested) out.insert(` (($hit = ${find(selector(component, handler))})) {\n`);
    else if (needsMatch(component, handler)) out.insert(` (($hit = $ev.target.closest(${selector(component, handler)}))) {\n`);
    else out.insert(` (${matched ? "$ev.target" : "$hit"}.closest(${selector(component, handler)})) {\n`);
    writeBody(out, component, source, handler, indent.repeat(3), flush, "$hit");
    out.insert(`${indent.repeat(2)}}`);
  });
  out.insert(`\n${indent}}${options});\n`);
}

function isShared(component: ComponentModel, name: string): boolean {
  return component.clientFunctions.some((fn) => fn.name === name && fn.wrapper !== undefined);
}

const isMet = ({ controls }: ComponentModel, handler: Handler): boolean => controls.meets.some(({ handlers }) => handlers.includes(handler));

export const metName = (component: ComponentModel, handler: Handler, flush: boolean): string => registeredName(component, handler, flush) ?? `$h${component.handlers.indexOf(handler)}`;

// The handler as a function of its event alone, for a control that calls it before a listener could.
export function writeMet(out: Splice, component: ComponentModel, source: string, handler: Handler, flush: boolean, depth: string): void {
  if (registeredName(component, handler, flush) !== undefined) return;
  out.insert(`${depth}const ${metName(component, handler, flush)} = `);
  if (isCopied(component, handler, flush)) {
    copyCode(out, component, source, (handler.source as { fn: Range }).fn);
    out.insert(";\n");
    return;
  }
  out.insert("($ev) => {\n");
  writeBody(out, component, source, { ...handler, delegated: true, list: handler.delegated ? handler.list : undefined }, `${depth}${indent}`, flush, "$ev.currentTarget");
  out.insert(`${depth}};\n`);
}

function registeredName(component: ComponentModel, handler: Handler, flush: boolean): string | undefined {
  if (handler.source.kind !== "named" || handler.before !== undefined) return undefined;
  const { name } = handler.source;
  if (!flush || handler.assignsMask === 0) return name;
  return isShared(component, name) ? `$w_${name}` : undefined;
}

function isCopied(component: ComponentModel, handler: Handler, flush: boolean): boolean {
  const from = handler.source;
  return from.kind === "inline" && handler.before === undefined && !from.spliced && !(flush && handler.assignsMask !== 0) && !readsLoop(component, handler.element, bodyRanges(handler));
}

function writeFunction(out: Splice, component: ComponentModel, source: string, handler: Handler, flush: boolean, target: string, depth: string): void {
  const from = handler.source;
  if (from.kind === "inline" && isCopied(component, handler, flush)) {
    copyCode(out, component, source, from.fn);
    return;
  }
  const unnamed = handler.before === undefined ? "" : "$ev";
  const parameter = from.kind === "refresh" ? unnamed : from.kind === "inline" && from.spliced ? (from.parameter ?? unnamed) : "$ev";
  out.insert(`(${parameter}) => {\n`);
  writeBody(out, component, source, handler, `${depth}${indent}`, flush, target);
  out.insert(`${depth}}`);
}

function writeListener(out: Splice, component: ComponentModel, source: string, handler: Handler, flush: boolean, target: string, depth: string): void {
  const name = isMet(component, handler) ? metName(component, handler, flush) : registeredName(component, handler, flush);
  out.insert(`${target}.addEventListener(${JSON.stringify(handler.event)}, `);
  if (name === undefined) writeFunction(out, component, source, handler, flush, target, depth);
  else out.insert(name);
  out.insert(`${listenerOptions(component, handler.event, handler.capture, handler.passive)})`);
}

function takesEvent({ source, before }: Handler): boolean {
  return before !== undefined || source.kind === "named" || source.kind === "given" || (source.kind === "inline" && source.takesEvent);
}

function firedCall(component: ComponentModel, handler: Handler, flush: boolean, target: string, name: string): string {
  if (takesEvent(handler)) return `$fire(${target}, ${JSON.stringify(handler.event)}, ${name})`;
  const bound = handler.source.kind === "inline" && handler.source.functionExpression && isCopied(component, handler, flush);
  return bound ? `${name}.call(${target})` : `${name}()`;
}

function writeFired(out: Splice, component: ComponentModel, source: string, handler: Handler, flush: boolean, target: string, depth: string): void {
  let name = registeredName(component, handler, flush);
  if (name === undefined) {
    name = `$f${component.handlers.indexOf(handler)}`;
    out.insert(`${depth}const ${name} = `);
    writeFunction(out, component, source, handler, flush, target, depth);
    out.insert(";\n");
  }
  const test = (handler.fired ?? []).map((part) => `${target}.${part}`).join(" && ");
  out.insert(`${depth}${target}.addEventListener(${JSON.stringify(handler.event)}, ${name}${listenerOptions(component, handler.event, handler.capture, handler.passive)});\n`);
  out.insert(`${depth}if (${test}) ${firedCall(component, handler, flush, target, name)};\n`);
}

function writeDirect(out: Splice, component: ComponentModel, source: string, handler: Handler, flush: boolean): void {
  const target = listName(component, handler.element);
  const many = elementOf(component, handler.element)?.count === "many";
  if (handler.fired !== undefined) {
    if (many) out.insert(`${indent}${target}.forEach(($el) => {\n`);
    writeFired(out, component, source, handler, flush, many ? "$el" : target, many ? indent.repeat(2) : indent);
    if (many) out.insert(`${indent}});\n`);
    return;
  }
  out.insert(many ? `${indent}${target}.forEach(($el) => ` : indent);
  writeListener(out, component, source, handler, flush, many ? "$el" : target, indent);
  out.insert(many ? ");\n" : ";\n");
}

export function writeRowListener(out: Splice, component: ComponentModel, source: string, handler: Handler, target: string, depth: string): void {
  if (handler.fired !== undefined) {
    writeFired(out, component, source, handler, true, target, depth);
    return;
  }
  out.insert(depth);
  writeListener(out, component, source, handler, true, target, depth);
  out.insert(";\n");
}

// Leaves on the root of each component the handlers this one gives it, before that component attaches when both load at once.
export function writeGiven(out: Splice, component: ComponentModel, source: string, flush: boolean): void {
  const gives = component.gives.filter(({ list }) => list === undefined);
  const elements = [...new Set(gives.map(({ element }) => element))].sort((a, b) => a - b);
  for (const element of elements) {
    const group = gives.filter((given) => given.element === element);
    const target = element === -1 ? "$core" : listName(component, element);
    const many = elementOf(component, element)?.count === "many";
    const depth = many ? indent.repeat(2) : indent;
    const el = many ? "$el" : target;
    if (many) out.insert(`${indent}${target}.forEach(($el) => {\n`);
    writeLoopData(out, component, source, element, el, group.map(({ value }) => value), depth);
    writeGivenTo(out, component, source, group, el, depth, flush);
    if (many) out.insert(`${indent}});\n`);
  }
}

export function writeGivenTo(out: Splice, component: ComponentModel, source: string, group: readonly Given[], el: string, depth: string, flush: boolean): void {
  const mayMiss = component.holding && !component.inRows && el !== "$core" && el !== "$el";
  out.insert(`${depth}${mayMiss ? `(${el} ?? {})` : el}.$given = {\n`);
  for (const given of group) {
    const inside = depth + indent;
    const from = given.source;
    const own = given.before !== undefined && given.wins === true ? `${givenRead(component, given.before)} ?? ` : "";
    if (given.before !== undefined && own === "") {
      const inner = inside + indent;
      out.insert(`${inside}${propertyName(given.prop)}: ($ev) => {\n${inner}${givenRead(component, given.before)}?.($ev);\n`);
      if (from.kind !== "refresh") writeLoopConstants(out, component, source, given.element, [given.value], inner);
      out.insert(`${inner}if (!$ev.defaultPrevented) `);
      if (from.kind === "refresh") out.insert(`$rf_${from.resource}()`);
      else if (from.kind === "given") out.insert(`${givenRead(component, from.prop)}?.($ev)`);
      else {
        out.insert("(");
        copyCode(out, component, source, given.value);
        out.insert(")?.($ev)");
      }
      out.insert(`;\n${inside}},\n`);
      continue;
    }
    if (from.kind === "refresh") {
      out.insert(`${inside}${propertyName(given.prop)}: () => {\n`);
      writeRun(out, inside + indent, flush, false, false, (inner) => out.insert(`${inner}$rf_${from.resource}();\n`));
      out.insert(`${inside}},\n`);
      continue;
    }
    const isGetter = own !== "" || from.kind !== "function" || readsConstant(component, [given.value]);
    out.insert(`${inside}${isGetter ? "get " : ""}${propertyName(given.prop)}${isGetter ? "() {" : ": "}`);
    if (isGetter) {
      writeLoopConstants(out, component, source, given.element, [given.value], " ");
      out.insert(" return ");
    }
    out.insert(own === "" ? "" : `${own}(`);
    if (from.kind === "given") out.insert(givenRead(component, from.prop));
    else copyCode(out, component, source, given.value);
    out.insert(own === "" ? "" : ")");
    out.insert(isGetter ? "; },\n" : ",\n");
  }
  out.insert(`${depth}};\n`);
}

function writeFire(out: Splice): void {
  const element = "{ value: $el }";
  out.insert(`${indent}const $fire = ($el, $type, $handler) =>\n`);
  out.insert(`${indent.repeat(2)}$handler.call($el, Object.defineProperties(new Event($type), { target: ${element}, currentTarget: ${element} }));\n`);
}

const rowEvents = ({ handlers }: ComponentModel): string[] => [...new Set(handlers.filter(({ delegated }) => delegated).map(({ event }) => event))];

// One listener for all the rows of a list: a row holds its handlers by event under a symbol of the module, and the parent of the list holds 0, since such a parent may stand in another.
export function writeRowListeners(out: Splice, component: ComponentModel): void {
  if (component.handlers.length === 0) return;
  const events = rowEvents(component);
  const two = indent.repeat(2);
  if (events.length > 0) {
    out.insert(`const $on = Symbol();\nconst $hear = ($ev) => {\n${indent}let $row;\n${indent}for (const $el of $ev.composedPath()) {\n`);
    out.insert(`${two}if ($el[$on] === 0) return $el === $ev.currentTarget && $row?.[$ev.type]($ev);\n${two}$row ??= $el[$on];\n${indent}}\n};\n`);
  }
  out.insert(`export const $on_${component.name} = ($list) => {\n`);
  if (events.length > 0) out.insert(`${indent}$list[$on] = 0;\n`);
  for (const event of events) {
    const passive = component.handlers.every((handler) => !handler.delegated || handler.event !== event || handler.passive);
    out.insert(`${indent}$list.addEventListener(${JSON.stringify(event)}, $hear${listenerOptions({ ...component, removable: false }, event, false, passive)});\n`);
  }
  out.insert("};\n");
}

export function writeRowHandlers(out: Splice, component: ComponentModel, source: string, list: ClientList, flush: boolean): void {
  const [two, three] = [indent.repeat(2), indent.repeat(3)];
  const events = rowEvents(component);
  if (events.length === 0) return;
  out.insert(`${indent}$root[$on] = {\n`);
  for (const event of events) {
    out.insert(`${two}${/^[a-z]+$/.test(event) ? event : JSON.stringify(event)}: ($ev) => {\n`);
    let nested = false;
    component.handlers
      .filter((handler) => handler.delegated && handler.event === event)
      .forEach((handler, index) => {
        const path = list.elements.find(({ marker }) => marker === handler.element)?.path ?? "";
        const el = path === "" ? "$root" : lookupName(handler.element);
        nested ||= path !== "";
        const inside = path === "" ? three : three + indent;
        if (path !== "") out.insert(`${index === 0 ? three : " else "}if (${el}.contains($ev.target)) {\n`);
        writeBody(out, component, source, handler, inside, flush, el);
        if (path !== "") out.insert(`${three}}`);
      });
    out.insert(`${nested ? "\n" : ""}${two}},\n`);
  }
  out.insert(`${indent}};\n`);
}

export function writeListeners(out: Splice, component: ComponentModel, source: string, flush: boolean): void {
  if (component.handlers.some((handler) => handler.fired !== undefined && takesEvent(handler))) writeFire(out);
  const written = new Set<string>();
  for (const handler of component.handlers) {
    if (!handler.delegated) {
      if (handler.list === undefined) writeDirect(out, component, source, handler, flush);
    } else if (!component.row && !written.has(handler.event)) {
      written.add(handler.event);
      writeDelegated(out, component, source, handler.event, flush);
    }
  }
}
