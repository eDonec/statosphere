import type { ModuleModel } from "../analyse/model.ts";
import { type CopiedRange, createSplice } from "../splice.ts";
import { writeAttach } from "./attach.ts";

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
