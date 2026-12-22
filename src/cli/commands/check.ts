import { rm } from "node:fs/promises";
import { join } from "node:path";
import { buildClient } from "../../build/client-graph.ts";
import { hasError } from "../../build/index.ts";
import { cacheDir, createServerGraph, type ServerBuild, type ServerGraph } from "../../build/server-graph.ts";
import { type Diagnostic, format, location } from "../../compiler/diagnostics/index.ts";
import { toRootPath } from "../../compiler/plugin.ts";
import { openSession, type Session } from "../../compiler/ts/session.ts";
import { loadConfig } from "../../config/load.ts";
import { discoverRoutes } from "../../router/discover.ts";
import { byCodeUnit } from "../../router/routes.ts";
import type { Flags } from "../args.ts";
import type { Io } from "../main.ts";
import { projectOf, sourceOf, syntaxErrorsOf } from "./build.ts";

const allowed: ReadonlySet<string> = new Set(["config"]);

function typeErrors(session: Session, root: string): string[] {
  const found = [...session.diagnostics()].sort((a, b) => byCodeUnit(a.file, b.file) || a.start - b.start);
  return found.map((d) => {
    const file = toRootPath(root, d.file);
    return `${location(sourceOf(root, file), file, d.start)}: TS${d.code}: ${d.message}`;
  });
}

interface Compiled {
  diagnostics: readonly Diagnostic[];
  server?: ServerBuild;
}

async function compile(root: string, configPath: string | undefined, session: Session, graphs: ServerGraph[]): Promise<Compiled> {
  const config = await loadConfig(root, configPath);
  const discovered = discoverRoutes(join(root, config.srcDir, "pages"), root);
  if (hasError(discovered.diagnostics)) return { diagnostics: discovered.diagnostics };
  const graph = createServerGraph(config, discovered.routes, session, root);
  graphs.push(graph);
  const server = await graph.rebuild();
  const diagnostics = [...discovered.diagnostics, ...server.diagnostics];
  if (hasError(diagnostics) || server.components.length === 0) return { diagnostics, server };
  const client = await buildClient({ config, root, session, components: server.components, models: server.models });
  return { diagnostics: [...diagnostics, ...client.diagnostics], server };
}

export async function compileSite(cwd: string, config: string | undefined, io: Io, options: { types: boolean }): Promise<ServerBuild | undefined> {
  const { root, configPath } = projectOf(cwd, config);
  const graphs: ServerGraph[] = [];
  let session: Session | undefined;
  try {
    session = openSession(join(root, "tsconfig.json"));
    const types = options.types ? typeErrors(session, root) : [];
    for (const line of types) io.err(line);
    const { diagnostics, server } = await compile(root, configPath, session, graphs);
    for (const diagnostic of diagnostics) io.err(format(diagnostic, sourceOf(root, diagnostic.file)));
    return types.length > 0 || hasError(diagnostics) ? undefined : server;
  } catch (error) {
    const syntax = syntaxErrorsOf(error);
    if (syntax.length === 0) io.err(error instanceof Error ? error.message : String(error));
    else if (!options.types) io.err(syntax.join("\n\n"));
    return undefined;
  } finally {
    for (const graph of graphs) await graph.close();
    session?.close();
    await rm(cacheDir(root), { recursive: true, force: true });
  }
}

export async function check(cwd: string, flags: Flags, io: Io): Promise<number> {
  const extra = Object.keys(flags).find((flag) => !allowed.has(flag));
  if (extra !== undefined) {
    io.err(`stato check takes --config and no other flag, got --${extra}.`);
    return 1;
  }
  return (await compileSite(cwd, flags.config, io, { types: true })) === undefined ? 1 : 0;
}
