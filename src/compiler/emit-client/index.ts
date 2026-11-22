import type { ModuleModel } from "../analyse/model.ts";
import { type CopiedRange, createSplice } from "../splice.ts";
import type { SourceFile } from "../ts/nodes.ts";
import { writeAttach } from "./attach.ts";

export interface EmitClientInput {
  file: string;
  sourceText: string;
  tree: SourceFile;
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
  model.components
    .filter((component) => component.live)
    .forEach((component, index) => {
      if (index > 0 || kept.length > 0) out.insert("\n");
      writeAttach(out, component, source);
    });
  const { text, ranges } = out.finish();
  return { code: text, ranges };
}
