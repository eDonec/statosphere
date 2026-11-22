import { dirname, join } from "node:path";
import { analyse } from "../../src/compiler/analyse/index.ts";
import { type EmitServerResult, emitServer } from "../../src/compiler/emit-server/index.ts";
import { createQueries } from "../../src/compiler/ts/queries.ts";
import { openSession } from "../../src/compiler/ts/session.ts";
import { repoRoot, writeSite } from "./site.ts";

export const emitterTsconfig = JSON.stringify({
  compilerOptions: {
    strict: true,
    jsx: "preserve",
    noEmit: true,
    module: "nodenext",
    moduleResolution: "nodenext",
    lib: ["es2022", "dom"],
    types: ["node"],
    typeRoots: [join(repoRoot, "node_modules", "@types")],
  },
  include: ["**/*.tsx", join(repoRoot, "src", "types", "*.d.ts")],
});

export interface Emitter {
  emit(path: string, options?: { file?: string; pageModule?: boolean; rootLayout?: boolean }): EmitServerResult;
  close(): void;
}

export function openEmitter(name: string, files: Readonly<Record<string, string>>): Emitter {
  const root = writeSite(name, { ...files, "tsconfig.json": emitterTsconfig });
  const session = openSession(join(root, "tsconfig.json"));
  const queries = createQueries(session);
  return {
    emit(path, options) {
      const tree = session.tree(join(root, path));
      const file = options?.file ?? path;
      const pageModule = options?.pageModule ?? true;
      analyse({ file, root, srcDir: dirname(join(root, file)), tree, session, queries, pageModule });
      return emitServer({
        file,
        sourceText: tree.text,
        tree,
        pageModule,
        rootLayout: options?.rootLayout ?? false,
      });
    },
    close() {
      session.close();
    },
  };
}
