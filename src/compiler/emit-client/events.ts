import type { ComponentModel, Handler } from "../analyse/model.ts";
import type { Splice } from "../splice.ts";
import { copyCode, indent, lookupName } from "./attach.ts";

function writeBody(out: Splice, component: ComponentModel, source: string, handler: Handler, depth: string, flush: boolean): void {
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

function writeDelegated(out: Splice, component: ComponentModel, source: string, event: string, flush: boolean): void {
  const group = component.handlers.filter((handler) => handler.delegated && handler.event === event);
  out.insert(`${indent}$root.addEventListener(${JSON.stringify(event)}, ($ev) => {\n`);
  out.insert(`${indent.repeat(2)}const $hit = $ev.target;\n`);
  group.forEach((handler, index) => {
    out.insert(index === 0 ? `${indent.repeat(2)}if` : " else if");
    out.insert(` ($hit.closest(${selector(component, handler)})) {\n`);
    writeBody(out, component, source, handler, indent.repeat(3), flush);
    out.insert(`${indent.repeat(2)}}`);
  });
  out.insert(`\n${indent}});\n`);
}

function writeDirect(out: Splice, component: ComponentModel, source: string, handler: Handler, flush: boolean): void {
  const target = lookupName(handler.element);
  const event = JSON.stringify(handler.event);
  if (handler.source.kind === "named" && !(flush && handler.assignsMask !== 0)) {
    out.insert(`${indent}${target}.addEventListener(${event}, ${handler.source.name});\n`);
    return;
  }
  const parameter = handler.source.kind === "named" ? "$ev" : "";
  out.insert(`${indent}${target}.addEventListener(${event}, (${parameter}) => {\n`);
  writeBody(out, component, source, handler, indent.repeat(2), flush);
  out.insert(`${indent}});\n`);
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
