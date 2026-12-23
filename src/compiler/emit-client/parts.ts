import type { ClientList, ComponentModel, ModuleModel, RowPart } from "../analyse/model.ts";
import { type CopiedRange, createSplice, type Splice } from "../splice.ts";
import { indent, lookupName, writeClientFunctions, writeDerived, writeState } from "./attach.ts";
import { urlCheck } from "./bindings.ts";
import { writeListeners } from "./events.ts";
import { needsFlush, passesValue, writeWrappers } from "./flush.ts";
import { writeFill, writeInstanceFill, writeUrlFunction } from "./lists.ts";
import { copyWithStores, storeHelpers } from "./stores.ts";

export const partPrefix = "stato:part/";

export function partImports(components: readonly ComponentModel[]): string {
  const parts = new Map<string, RowPart>();
  for (const part of components.flatMap(({ lists }) => lists).flatMap((list) => list.parts)) parts.set(part.tag, part);
  return [...parts.values()]
    .map(({ local, name, file }) => `import { $${name}${local === `$${name}` ? "" : ` as ${local}`} } from ${JSON.stringify(`${partPrefix}${file}#${name}`)};\n`)
    .join("");
}

// Each row keeps the function that takes its next props; the first pass over a row makes it.
function writeInstance(out: Splice, component: ComponentModel, source: string, list: ClientList): void {
  const two = indent.repeat(2);
  const [props] = list.parameters;
  if (props === undefined) {
    out.insert(`const $rows = new WeakSet();\nexport const $${component.name} = ($root) => {\n`);
    out.insert(`${indent}if ($rows.has($root)) return;\n${indent}$rows.add($root);\n`);
  } else {
    out.insert(`const $rows = new WeakMap();\nexport const $${component.name} = ($root, $props) => {\n`);
    out.insert(`${indent}const $next = $rows.get($root);\n${indent}if ($next) return $next($props);\n`);
    out.insert(`${indent}let `);
    out.copy(props.pattern.start, props.pattern.end);
    out.insert(" = $props;\n");
  }
  writeState(out, component);
  writeDerived(out, component, source);
  writeClientFunctions(out, component, source);
  if (needsFlush(component)) writeWrappers(out, component);
  for (const { marker, path } of list.elements) out.insert(`${indent}const ${lookupName(marker)} = $root${path};\n`);
  const value = passesValue(component);
  out.insert(`${indent}const $flush = (${value ? "$v" : ""}) => {\n`);
  writeInstanceFill(out, component, source, list, two);
  out.insert(`${value ? `${two}return $v;\n` : ""}${indent}};\n`);
  writeListeners(out, component, source, needsFlush(component));
  if (props !== undefined) {
    out.insert(`${indent}$rows.set($root, ($props) => {\n${two}(`);
    out.copy(props.pattern.start, props.pattern.end);
    out.insert(` = $props);\n${two}$flush();\n${indent}});\n`);
  }
  out.insert(`${indent}$flush();\n};\n`);
}

export function emitPart({ sourceText: source, model }: { sourceText: string; model: ModuleModel }): { code: string; ranges: readonly CopiedRange[] } {
  const component = model.components.find(({ live }) => live) as ComponentModel;
  const out = createSplice(source);
  const [list] = component.lists;
  if (list?.bindings.some(({ target }) => target.kind === "url") === true) out.insert(`import { safeUrl as ${urlCheck} } from "stato:helper/safe-url";\n`);
  out.insert(storeHelpers(model.stores, false));
  for (const range of [...model.clientImports, ...model.clientScope]) {
    copyWithStores(out, model.stores, range);
    out.insert("\n");
  }
  if (list === undefined) return { code: "", ranges: [] };
  writeUrlFunction(out, component, "");
  if (component.states.length > 0 || component.handlers.length > 0) writeInstance(out, component, source, list);
  else {
    writeFill(out, component, source, list, `export const $${component.name}`, "", () => {
      writeDerived(out, component, source);
      writeClientFunctions(out, component, source);
    });
  }
  const { text, ranges } = out.finish();
  return { code: text, ranges };
}
