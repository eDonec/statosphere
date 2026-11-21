import { join } from "node:path";
import { type EmitServerResult, emitServer } from "../../src/compiler/emit-server/index.ts";
import { openSession } from "../../src/compiler/ts/session.ts";
import { writeSite } from "./site.ts";

const tsconfig = JSON.stringify({
  compilerOptions: { jsx: "preserve", noEmit: true, module: "nodenext", moduleResolution: "nodenext", types: [] },
  include: ["**/*.tsx"],
});

export interface Emitter {
  emit(path: string, options?: { file?: string; pageModule?: boolean; rootLayout?: boolean }): EmitServerResult;
  close(): void;
}

export function openEmitter(name: string, files: Readonly<Record<string, string>>): Emitter {
  const root = writeSite(name, { ...files, "tsconfig.json": tsconfig });
  const session = openSession(join(root, "tsconfig.json"));
  return {
    emit(path, options) {
      const tree = session.tree(join(root, path));
      return emitServer({
        file: options?.file ?? path,
        sourceText: tree.text,
        tree,
        pageModule: options?.pageModule ?? true,
        rootLayout: options?.rootLayout ?? false,
      });
    },
    close() {
      session.close();
    },
  };
}
