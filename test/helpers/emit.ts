import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { type Facts, linkFacts, moduleFacts } from "../../src/compiler/analyse/facts.ts";
import { analyse } from "../../src/compiler/analyse/index.ts";
import type { ModuleModel } from "../../src/compiler/analyse/model.ts";
import type { Diagnostic } from "../../src/compiler/diagnostics/index.ts";
import { type EmitClientResult, emitClient } from "../../src/compiler/emit-client/index.ts";
import { emitPart } from "../../src/compiler/emit-client/parts.ts";
import { type EmitServerResult, emitServer } from "../../src/compiler/emit-server/index.ts";
import { createQueries } from "../../src/compiler/ts/queries.ts";
import { runtimeImports } from "../../src/compiler/ts/nodes.ts";
import { openSession, type Session } from "../../src/compiler/ts/session.ts";
import { repoRoot, writeSite } from "./site.ts";

export const emitterTsconfig = JSON.stringify({
  compilerOptions: {
    strict: true,
    jsx: "preserve",
    noEmit: true,
    module: "nodenext",
    moduleResolution: "nodenext",
    lib: ["es2023", "dom"],
    types: ["node"],
    typeRoots: [join(repoRoot, "node_modules", "@types")],
  },
  include: ["**/*.tsx", "**/*.ts", join(repoRoot, "src", "types", "*.d.ts")],
});

export interface Emitted {
  server: EmitServerResult;
  client: EmitClientResult | undefined;
  model: ModuleModel | undefined;
  diagnostics: readonly Diagnostic[];
}

export interface Emitter {
  emit(path: string, options?: { file?: string; pageModule?: boolean; rootLayout?: boolean; dev?: boolean }): Emitted;
  part(path: string, name: string): { code: string; diagnostics: readonly Diagnostic[] };
  readonly session: Session;
  close(): void;
}

export function openEmitter(name: string, files: Readonly<Record<string, string>>): Emitter {
  const root = writeSite(name, { ...files, "tsconfig.json": emitterTsconfig });
  const session = openSession(join(root, "tsconfig.json"));
  const queries = createQueries(session);
  const fileOf = (specifier: string, importer: string): string | undefined => {
    const path = resolve(dirname(importer), specifier);
    return specifier.startsWith(".") && existsSync(path) ? path : undefined;
  };
  const factsOf = (path: string): ReadonlyMap<string, Facts> =>
    new Map(
      runtimeImports(session.tree(path)).flatMap((specifier): [string, Facts][] => {
        const file = fileOf(specifier, path);
        return file === undefined || !/\.tsx?$/.test(file) ? [] : [[specifier, linkFacts(file, (from) => moduleFacts(session.tree(from)), fileOf)]];
      }),
    );
  return {
    session,
    emit(path, options) {
      const tree = session.tree(join(root, path));
      const file = options?.file ?? path;
      const pageModule = options?.pageModule ?? true;
      const analysis = analyse({ file, root, srcDir: dirname(join(root, file)), tree, session, queries, pageModule, dev: options?.dev ?? false, rootLayout: options?.rootLayout ?? false, facts: factsOf(join(root, path)) });
      const failed = analysis.diagnostics.some((d) => d.severity === "error");
      const model = failed ? undefined : analysis.model;
      const server = emitServer({
        file,
        sourceText: tree.text,
        tree,
        model,
        pageModule,
        rootLayout: options?.rootLayout ?? false,
        treeOf: (other) => session.tree(join(root, other)),
      });
      const client = model !== undefined && (model.stores.length > 0 || model.components.some((c) => c.live))
        ? emitClient({ sourceText: tree.text, model })
        : undefined;
      return { server, client, model, diagnostics: [...analysis.diagnostics, ...server.diagnostics] };
    },
    part(path, part) {
      const tree = session.tree(join(root, path));
      const file = path.split("/").at(-1) as string;
      const { model, diagnostics } = analyse({ file, root, srcDir: dirname(join(root, file)), tree, session, queries, pageModule: false, facts: factsOf(join(root, path)), part });
      return { code: diagnostics.some(({ severity }) => severity === "error") ? "" : emitPart({ sourceText: tree.text, model }).code, diagnostics };
    },
    close() {
      session.close();
    },
  };
}
