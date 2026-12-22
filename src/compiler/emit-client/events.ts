import type { ComponentModel, Handler, Range } from "../analyse/model.ts";
import type { Splice } from "../splice.ts";
import { copyCode, elementOf, indent, markerSelector, type Rewrite, readsLoop, trimBlock, writeLoopLocals } from "./attach.ts";
import { listName } from "./branches.ts";
import { writeRun } from "./flush.ts";

function bodyRanges(handler: Handler): readonly Range[] {
  return handler.source.kind === "inline" ? [handler.source.fn] : [];
}

function hitRewrites(handler: Handler): Rewrite[] {
  if (!handler.delegated) return [];
  return handler.currentTargets.map((range) => ({ ...range, write: (out: Splice) => out.insert("$hit", range.start) }));
}

function writeCall(out: Splice, component: ComponentModel, source: string, handler: Handler, depth: string, el: string): void {
  const from = handler.source;
  const extra = hitRewrites(handler);
  if (from.kind === "named") {
    out.insert(`${depth}${from.name}($ev);\n`);
  } else if (!from.spliced) {
    out.insert(`${depth}(`);
    copyCode(out, component, source, from.fn, extra);
    out.insert(from.functionExpression ? `).call(${el}, $ev);\n` : ")($ev);\n");
  } else {
    if (handler.delegated && from.parameter !== undefined) out.insert(`${depth}const ${from.parameter} = $ev;\n`);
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
  writeLoopLocals(out, component, source, handler.element, el, bodyRanges(handler), depth);
  writeRun(out, depth, flush && handler.assignsMask !== 0, handler.guarded, false, (inner) => writeCall(out, component, source, handler, inner, el));
}

function selector(component: ComponentModel, handler: Handler): string {
  return markerSelector(component, handler.element);
}

function listenerOptions(component: ComponentModel, capture: boolean): string {
  if (!component.dev) return capture ? ", true" : "";
  return `, { ${capture ? "capture: true, " : ""}signal: $stop.signal }`;
}

function needsMatch(component: ComponentModel, handler: Handler): boolean {
  const bound = handler.source.kind === "inline" && handler.source.functionExpression;
  return bound || component.nested || handler.currentTargets.length > 0 || readsLoop(component, handler.element, bodyRanges(handler));
}

function writeDelegated(out: Splice, component: ComponentModel, source: string, event: string, flush: boolean): void {
  const group = component.handlers.filter((handler) => handler.delegated && handler.event === event);
  const find = (sel: string): string => `$ev.composedPath().find(($el) => $el.matches?.(${sel}) && $own($el))`;
  out.insert(`${indent}$root.addEventListener(${JSON.stringify(event)}, ($ev) => {\n`);
  const [only] = group;
  if (group.length === 1 && only !== undefined) {
    const hit = component.nested ? find(selector(component, only)) : `$ev.target.closest(${selector(component, only)})`;
    out.insert(`${indent.repeat(2)}const $hit = ${hit};\n`);
    out.insert(`${indent.repeat(2)}if ($hit) {\n`);
    writeBody(out, component, source, only, indent.repeat(3), flush, "$hit");
    out.insert(`${indent.repeat(2)}}\n${indent}}${listenerOptions(component, false)});\n`);
    return;
  }
  const matched = group.some((handler) => needsMatch(component, handler));
  out.insert(`${indent.repeat(2)}${matched ? "let $hit;" : "const $hit = $ev.target;"}\n`);
  group.forEach((handler, index) => {
    out.insert(index === 0 ? `${indent.repeat(2)}if` : " else if");
    if (component.nested) out.insert(` (($hit = ${find(selector(component, handler))})) {\n`);
    else if (matched) out.insert(` (($hit = $ev.target.closest(${selector(component, handler)}))) {\n`);
    else out.insert(` ($hit.closest(${selector(component, handler)})) {\n`);
    writeBody(out, component, source, handler, indent.repeat(3), flush, "$hit");
    out.insert(`${indent.repeat(2)}}`);
  });
  out.insert(`\n${indent}}${listenerOptions(component, false)});\n`);
}

function writeListener(out: Splice, component: ComponentModel, source: string, handler: Handler, flush: boolean, target: string, depth: string, close: string): void {
  const event = JSON.stringify(handler.event);
  const phase = listenerOptions(component, handler.capture);
  const from = handler.source;
  const wrapped = flush && handler.assignsMask !== 0;
  if (from.kind === "named") {
    const shared = component.clientFunctions.some(({ name, wrapper }) => name === from.name && wrapper !== undefined);
    if (!wrapped || shared) {
      out.insert(`${target}.addEventListener(${event}, ${wrapped ? "$w_" : ""}${from.name}${phase})${close}`);
      return;
    }
  }
  if (from.kind === "inline" && !from.spliced && !wrapped && !readsLoop(component, handler.element, bodyRanges(handler))) {
    out.insert(`${target}.addEventListener(${event}, `);
    copyCode(out, component, source, from.fn);
    out.insert(`${phase})${close}`);
    return;
  }
  const parameter = from.kind === "inline" && from.spliced ? (from.parameter ?? "") : "$ev";
  out.insert(`${target}.addEventListener(${event}, (${parameter}) => {\n`);
  writeBody(out, component, source, handler, `${depth}${indent}`, flush, target);
  out.insert(`${depth}}${phase})${close}`);
}

function writeDirect(out: Splice, component: ComponentModel, source: string, handler: Handler, flush: boolean): void {
  const target = listName(component, handler.element);
  if (elementOf(component, handler.element)?.count !== "many") {
    out.insert(indent);
    writeListener(out, component, source, handler, flush, target, indent, ";\n");
    return;
  }
  out.insert(`${indent}${target}.forEach(($el) => `);
  writeListener(out, component, source, handler, flush, "$el", indent, ");\n");
}

export function writeListeners(out: Splice, component: ComponentModel, source: string, flush: boolean): void {
  const written = new Set<string>();
  for (const handler of component.handlers) {
    if (!handler.delegated) {
      writeDirect(out, component, source, handler, flush);
    } else if (!written.has(handler.event)) {
      written.add(handler.event);
      writeDelegated(out, component, source, handler.event, flush);
    }
  }
}
