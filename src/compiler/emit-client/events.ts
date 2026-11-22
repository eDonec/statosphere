import type { ComponentModel, Handler, Range } from "../analyse/model.ts";
import type { Splice } from "../splice.ts";
import { copyCode, elementOf, indent, lookupName, readsLoop, writeLoopLocals } from "./attach.ts";

function bodyRanges(handler: Handler): readonly Range[] {
  return handler.source.kind === "inline" ? [handler.source.fn] : [];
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
  const from = handler.source;
  if (from.kind === "named") {
    out.insert(`${depth}${from.name}($ev);\n`);
  } else if (source[from.body.start] === "{") {
    let start = from.body.start + 1;
    let end = from.body.end - 1;
    while (start < end && /\s/.test(source[start] as string)) start += 1;
    while (end > start && /\s/.test(source[end - 1] as string)) end -= 1;
    if (start < end) {
      out.insert(depth);
      copyCode(out, component, source, { start, end });
      out.insert("\n");
    }
  } else {
    out.insert(depth);
    copyCode(out, component, source, from.body);
    out.insert(";\n");
  }
  if (flush && handler.assignsMask !== 0) out.insert(`${depth}$flush();\n`);
}

function selector(component: ComponentModel, handler: Handler): string {
  return JSON.stringify(`[data-r=${component.id}${handler.element}]`);
}

function needsMatch(component: ComponentModel, handler: Handler): boolean {
  return component.nested || readsLoop(component, handler.element, bodyRanges(handler));
}

function writeDelegated(out: Splice, component: ComponentModel, source: string, event: string, flush: boolean): void {
  const group = component.handlers.filter((handler) => handler.delegated && handler.event === event);
  const own = component.nested ? " && $own($hit)" : "";
  out.insert(`${indent}$root.addEventListener(${JSON.stringify(event)}, ($ev) => {\n`);
  const [only] = group;
  if (group.length === 1 && only !== undefined) {
    out.insert(`${indent.repeat(2)}const $hit = $ev.target.closest(${selector(component, only)});\n`);
    out.insert(`${indent.repeat(2)}if ($hit${own}) {\n`);
    writeBody(out, component, source, only, indent.repeat(3), flush, "$hit");
    out.insert(`${indent.repeat(2)}}\n${indent}});\n`);
    return;
  }
  const matched = group.some((handler) => needsMatch(component, handler));
  out.insert(`${indent.repeat(2)}${matched ? "let $hit;" : "const $hit = $ev.target;"}\n`);
  group.forEach((handler, index) => {
    out.insert(index === 0 ? `${indent.repeat(2)}if` : " else if");
    if (matched) out.insert(` (($hit = $ev.target.closest(${selector(component, handler)}))${own}) {\n`);
    else out.insert(` ($hit.closest(${selector(component, handler)})) {\n`);
    writeBody(out, component, source, handler, indent.repeat(3), flush, "$hit");
    out.insert(`${indent.repeat(2)}}`);
  });
  out.insert(`\n${indent}});\n`);
}

function writeListener(out: Splice, component: ComponentModel, source: string, handler: Handler, flush: boolean, target: string, depth: string, close: string): void {
  const event = JSON.stringify(handler.event);
  if (handler.source.kind === "named" && !(flush && handler.assignsMask !== 0)) {
    out.insert(`${target}.addEventListener(${event}, ${handler.source.name})${close}`);
    return;
  }
  const parameter = handler.source.kind === "named" ? "$ev" : "";
  out.insert(`${target}.addEventListener(${event}, (${parameter}) => {\n`);
  writeBody(out, component, source, handler, `${depth}${indent}`, flush, target);
  out.insert(`${depth}})${close}`);
}

function writeDirect(out: Splice, component: ComponentModel, source: string, handler: Handler, flush: boolean): void {
  const target = lookupName(handler.element);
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
