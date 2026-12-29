import type { ModuleModel } from "../analyse/model.ts";
import { listsIn } from "../analyse/rows.ts";
import { type CopiedRange, createSplice } from "../splice.ts";
import { meetingImports, wakingHelpers } from "./controls.ts";
import { coreImports, writeAttach, writeIdle } from "./attach.ts";
import { urlCheck } from "./bindings.ts";
import { needsFlush } from "./flush.ts";
import { partImports } from "./parts.ts";
import { pauses } from "./effects.ts";
import { copyWithStores, helperImport, storeHelpers } from "./stores.ts";
import { storesValues } from "./shared.ts";
import { fillsText } from "./lists.ts";

export const devModule = "stato:dev";
export { corePrefix } from "./attach.ts";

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
  } else if (model.components.some((component) => component.live && component.removable)) {
    out.insert(`import { $instance } from "${devModule}";\n`);
  }
  const lists = model.components.filter((component) => component.live && needsFlush(component)).flatMap((component) => listsIn(component));
  out.insert(helperImport("reconcile", { reconcile: lists.length > 0, text: lists.some(fillsText) }));
  const bindings = [...model.components.filter((component) => component.live).flatMap((component) => component.bindings), ...lists.flatMap((list) => list.bindings)];
  if (bindings.some(({ target }) => target.kind === "url")) {
    out.insert(`import { safeUrl as ${urlCheck} } from "stato:helper/safe-url";\n`);
  }
  out.insert(partImports(model.components.filter((component) => component.live && needsFlush(component))));
  const live = model.components.filter((component) => component.live);
  out.insert(coreImports(live, model.file));
  const channels = live.flatMap((component) => component.channels);
  const provides = channels.some(({ kind }) => kind === "provider");
  out.insert(helperImport("props", { push: bindings.some(({ target }) => target.kind === "pass"), receive: live.some(({ receives }) => receives.some(({ state }) => state !== undefined)) }));
  out.insert(helperImport("deep", { deep: live.some(({ deep }) => deep) }));
  out.insert(helperImport("rows", { drop: lists.some(({ ends }) => ends), fresh: lists.some(({ ids }) => ids) }));
  out.insert(helperImport("pause", { pause: live.some(pauses) }));
  out.insert(meetingImports(live));
  out.insert(helperImport("wake", wakingHelpers(live)));
  out.insert(helperImport("context", { consume: channels.some(({ kind }) => kind === "context"), provide: provides }));
  out.insert(helperImport("context-scopes", { scope: live.some(({ rootless }) => rootless) }));
  out.insert(storeHelpers(model.stores, live.some(storesValues)));
  if (live.length === 0 && model.clientScope.length === 0) {
    let start = 0;
    for (const { call } of [...model.contexts].sort((one, other) => one.call.start - other.call.start)) {
      copyWithStores(out, model.stores, { start, end: call.start });
      out.insert("void 0");
      start = call.end;
    }
    copyWithStores(out, model.stores, { start, end: source.length });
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
      writeAttach(out, component, source, model);
    });
  for (const component of model.components) if (component.idle && component.inner) writeIdle(out, component);
  const { text, ranges } = out.finish();
  return { code: text, ranges };
}
