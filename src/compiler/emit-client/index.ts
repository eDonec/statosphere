import type { ModuleModel } from "../analyse/model.ts";
import { type CopiedRange, createSplice } from "../splice.ts";
import { writeAttach } from "./attach.ts";
import { urlCheck } from "./bindings.ts";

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
    out.insert(`import { $find, $freeze, $instance, $loop, $same, $shown } from "${devModule}";\n`);
  }
  if (model.components.some((component) => component.live && component.bindings.some(({ target }) => target.kind === "url"))) {
    out.insert(`import { safeUrl as ${urlCheck} } from "stato:helper/safe-url";\n`);
  }
  const kept = [...model.clientImports, ...model.clientScope];
  for (const range of kept) {
    out.copy(range.start, range.end);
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
