import { isPushed } from "../analyse/flush.ts";
import type { ComponentModel, ModuleModel } from "../analyse/model.ts";
import { listsIn } from "../analyse/rows.ts";
import { type CopiedRange, createSplice } from "../splice.ts";
import { meetingImports, wakingHelpers } from "./controls.ts";
import { coreForms, coreImports, takesTurns, writeAttach, writeIdle } from "./attach.ts";
import { isOrderedStyle, urlCheck } from "./bindings.ts";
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
  // For a module whose components are modules of their own: the names of its module scope, and the component that is written, or "" for the scope.
  split?: { names: readonly string[]; own: string };
  // The components whose script is given the ones that they return.
  open?: ReadonlySet<ComponentModel>;
}

const severalForms = ({ core }: ComponentModel): boolean => core?.live === true && core.forms > 1;

export const ownPrefix = "stato:own/";
const shareName = (name: string): string => `$m_${name}`;

export interface EmitClientResult {
  code: string;
  ranges: readonly CopiedRange[];
}

const holds = (text: string, name: string): boolean => new RegExp(`(?<![\\w$])${name.replaceAll("$", "\\$&")}(?![\\w$])`).test(text);

const from = (file: string, name: string): string => JSON.stringify(`${ownPrefix}${file}#${name}`);

// What the address of a split module itself gives, to those that import from it. The components are not in it: whoever imports a constant would have the code of all of them with it.
export function emitWhole({ sourceText, model }: EmitClientInput): string {
  const scope = [...model.clientScope, ...model.clientExports.flat()].map(({ start, end }) => sourceText.slice(start, end));
  return [
    `export * from ${from(model.file, "")};`,
    ...(scope.some((text) => /\bexport\s+default\b|\bdefault\s*$/.test(text)) ? [`export { default } from ${from(model.file, "")};`] : []),
    "",
  ].join("\n");
}

// A component takes the names of its module that its text holds.
function splitImports({ sourceText, model, split }: EmitClientInput, component: ComponentModel, isOpen: boolean): string {
  const text = sourceText.slice(component.fn.start, component.fn.end);
  const names = (split?.names ?? []).filter((name) => holds(text, name)).map((name) => `${shareName(name)} as ${name}`);
  const { core } = component;
  return [
    names.length === 0 ? "" : `import { ${names.join(", ")} } from ${from(model.file, "")};\n`,
    ...(core?.file === model.file && !isOpen ? coreForms(component, model.file) : []).map(({ exported }) => `import { ${exported} } from ${from(model.file, exported.slice(1))};\n`),
  ].join("");
}

export function emitClient(input: EmitClientInput): EmitClientResult {
  const { sourceText: source, model, split, open } = input;
  const isOpen = (component: ComponentModel): boolean => (open === undefined ? severalForms(component) : open.has(component));
  const out = createSplice(source);
  const all = model.components.filter((component) => component.live);
  const isOwn = split !== undefined && split.own !== "";
  const live = split === undefined ? all : all.filter(({ name }) => name === split.own);
  if (live.some((component) => component.dev)) {
    out.insert(`import { $find, $freeze, $instance, $keys, $loop, $same, $shown, $signal } from "${devModule}";\n`);
  } else if (live.some((component) => component.removable)) {
    out.insert(`import { $instance } from "${devModule}";\n`);
  }
  const lists = live.filter(needsFlush).flatMap((component) => listsIn(component));
  out.insert(helperImport("reconcile", { reconcile: lists.length > 0, text: lists.some(fillsText) }));
  const bindings = [...live.flatMap((component) => component.bindings), ...lists.flatMap((list) => list.bindings)];
  if (bindings.some(({ target }) => target.kind === "url")) {
    out.insert(`import { safeUrl as ${urlCheck} } from "stato:helper/safe-url";\n`);
  }
  out.insert(partImports(live.filter(needsFlush)));
  out.insert(coreImports(live.filter((component) => !isOpen(component)), model.file));
  if (split !== undefined && live[0] !== undefined) out.insert(splitImports(input, live[0], isOpen(live[0])));
  const channels = live.flatMap((component) => component.channels);
  const provides = channels.some(({ kind }) => kind === "provider");
  out.insert(helperImport("props", { push: bindings.some(({ target }) => target.kind === "pass"), receive: live.some(isPushed) }));
  out.insert(helperImport("turn", { turn: live.some(takesTurns) }));
  out.insert(helperImport("style", { style: bindings.some(({ target }) => isOrderedStyle(target)) }));
  out.insert(helperImport("deep", { deep: live.some(({ deep }) => deep) }));
  out.insert(helperImport("rows", { drop: lists.some(({ ends }) => ends), fresh: lists.some(({ ids }) => ids) }));
  out.insert(helperImport("pause", { pause: live.some(pauses) }));
  out.insert(meetingImports(live));
  out.insert(helperImport("wake", wakingHelpers(live)));
  out.insert(helperImport("context", { consume: channels.some(({ kind }) => kind === "context"), provide: provides }));
  out.insert(helperImport("context-scopes", { scope: live.some(({ rootless }) => rootless) }));
  out.insert(storeHelpers(!isOwn ? model.stores : [], live.some(storesValues)));
  if (all.length === 0 && model.clientScope.length === 0) {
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
  const kept = [...model.clientImports, ...(isOwn ? [] : model.clientScope)];
  for (const range of kept) {
    copyWithStores(out, model.stores, range);
    out.insert("\n");
  }
  if (split?.own === "" && split.names.length > 0) out.insert(`export { ${split.names.map((name) => `${name} as ${shareName(name)}`).join(", ")} };\n`);
  for (const specifiers of isOwn ? [] : model.clientExports) {
    out.insert("export { ");
    specifiers.forEach((range, index) => {
      if (index > 0) out.insert(", ");
      out.copy(range.start, range.end);
    });
    out.insert(" };\n");
  }
  const before = kept.length + model.clientExports.length;
  live.forEach((component, index) => {
    if (index > 0 || before > 0) out.insert("\n");
    writeAttach(out, component, source, model, isOpen(component));
  });
  for (const component of model.components) if (component.idle && component.inner && (split === undefined || component.name === split.own)) writeIdle(out, component);
  const { text, ranges } = out.finish();
  return { code: text, ranges };
}
