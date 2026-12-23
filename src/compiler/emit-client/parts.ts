import type { ComponentModel, ModuleModel, RowPart } from "../analyse/model.ts";
import { type CopiedRange, createSplice } from "../splice.ts";
import { urlCheck } from "./bindings.ts";
import { writeFill, writeUrlFunction } from "./lists.ts";
import { copyWithStores, storeHelpers } from "./stores.ts";

export const partPrefix = "stato:part/";

export function partImports(components: readonly ComponentModel[]): string {
  const parts = new Map<string, RowPart>();
  for (const part of components.flatMap(({ lists }) => lists).flatMap((list) => list.parts)) parts.set(part.tag, part);
  return [...parts.values()]
    .map(({ tag, name, file }) => `import { $${name}${tag === name ? "" : ` as $${tag}`} } from ${JSON.stringify(`${partPrefix}${file}#${name}`)};\n`)
    .join("");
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
  writeFill(out, component, source, list, `export const $${component.name}`, "");
  const { text, ranges } = out.finish();
  return { code: text, ranges };
}
