import type { ModuleModel } from "../analyse/model.ts";
import { type CopiedRange, createSplice } from "../splice.ts";
import { writeAttach } from "./attach.ts";
import { urlCheck } from "./bindings.ts";
import { needsFlush } from "./flush.ts";
import { partImports } from "./parts.ts";
import { copyWithStores, storeHelpers } from "./stores.ts";

export const devModule = "stato:dev";

export interface EmitClientInput {
  sourceText: string;
  model: ModuleModel;
}

export interface EmitClientResult {
  code: string;
  ranges: readonly CopiedRange[];
}

export function emitClient(input: EmitClientInput): EmitClientResult {
  const { sourceText: source, model } = input;
  const out = createSplice(source);
  if (model.components.some((component) => component.live && component.dev)) {
    out.insert(`import { $find, $freeze, $instance, $keys, $loop, $same, $shown, $signal } from "${devModule}";\n`);
  }
  const lists = model.components.filter((component) => component.live && needsFlush(component)).flatMap((component) => component.lists);
  if (lists.length > 0) out.insert('import { reconcile as $reconcile } from "stato:helper/reconcile";\n');
  const bindings = [...model.components.filter((component) => component.live).flatMap((component) => component.bindings), ...lists.flatMap((list) => list.bindings)];
  if (bindings.some(({ target }) => target.kind === "url")) {
    out.insert(`import { safeUrl as ${urlCheck} } from "stato:helper/safe-url";\n`);
  }
  out.insert(partImports(model.components.filter((component) => component.live && needsFlush(component))));
  const live = model.components.filter((component) => component.live);
  const channels = live.flatMap((component) => component.channels);
  const props = [...(bindings.some(({ target }) => target.kind === "pass") ? ["push as $push"] : []), ...(live.some(({ receives }) => receives.some(({ state }) => state !== undefined)) ? ["receive as $receive"] : [])];
  if (props.length > 0) out.insert(`import { ${props.join(", ")} } from "stato:helper/props";\n`);
  const contexts = [...(channels.some(({ kind }) => kind === "context") ? ["consume as $consume"] : []), ...(channels.some(({ kind }) => kind === "provider") ? ["provide as $provide"] : [])];
  if (contexts.length > 0) out.insert(`import { ${contexts.join(", ")} } from "stato:helper/context";\n`);
  out.insert(storeHelpers(model.stores, channels.some(({ kind }) => kind === "provider")));
  if (live.length === 0) {
    copyWithStores(out, model.stores, { start: 0, end: source.length });
    const { text, ranges } = out.finish();
    return { code: text, ranges };
  }
  const kept = [...model.clientImports, ...model.clientScope];
  for (const range of kept) {
    copyWithStores(out, model.stores, range);
    out.insert("\n");
  }
  for (const specifiers of model.clientExports) {
    out.insert("export { ");
    specifiers.forEach((range, index) => {
      if (index > 0) out.insert(", ");
      out.copy(range.start, range.end);
    });
    out.insert(" };\n");
  }
  const before = kept.length + model.clientExports.length;
  model.components
    .filter((component) => component.live)
    .forEach((component, index) => {
      if (index > 0 || before > 0) out.insert("\n");
      writeAttach(out, component, source);
    });
  const { text, ranges } = out.finish();
  return { code: text, ranges };
}
