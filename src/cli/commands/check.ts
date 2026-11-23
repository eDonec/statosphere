import { readFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { join, relative } from "node:path";
import { buildClient } from "../../build/client-graph.ts";
import { cacheDir, createServerGraph, type ServerGraph } from "../../build/server-graph.ts";
import { type Diagnostic, format, location } from "../../compiler/diagnostics/index.ts";
import { openSession, type Session } from "../../compiler/ts/session.ts";
import { loadConfig } from "../../config/load.ts";
import { discoverRoutes } from "../../router/discover.ts";
import type { Flags } from "../args.ts";
import type { Io } from "../main.ts";
import { projectOf } from "./build.ts";

const allowed: ReadonlySet<string> = new Set(["config"]);

function sourceOf(file: string): string {
  try {
    return readFileSync(file, "utf8");
  } catch {
    return "";
  }
}

function typeErrors(session: Session, root: string): string[] {
  const found = [...session.diagnostics()].sort(
    (a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0) || a.start - b.start,
  );
  return found.map((d) => {
    const file = relative(root, d.file).replaceAll("\\", "/");
    return `${location(sourceOf(d.file), file, d.start)}: TS${d.code}: ${d.message}`;
  });
}

async function compile(root: string, configPath: string | undefined, session: Session, graphs: ServerGraph[]): Promise<Diagnostic[]> {
  const config = await loadConfig(root, configPath);
  const discovered = discoverRoutes(join(root, config.srcDir, "pages"), root);
  if (discovered.diagnostics.some((d) => d.severity === "error")) return [...discovered.diagnostics];
  const graph = createServerGraph(config, discovered.routes, session, root);
  graphs.push(graph);
  const server = await graph.rebuild();
  const diagnostics = [...discovered.diagnostics, ...server.diagnostics];
  if (diagnostics.some((d) => d.severity === "error") || server.components.length === 0) return diagnostics;
  const client = await buildClient({ config, root, session, components: server.components, models: server.models });
  return [...diagnostics, ...client.diagnostics];
}

export async function check(cwd: string, flags: Flags, io: Io): Promise<number> {
  const extra = Object.keys(flags).find((flag) => !allowed.has(flag));
  if (extra !== undefined) {
    io.err(`stato check takes --config and no other flag, got --${extra}.`);
    return 1;
  }
  const { root, configPath } = projectOf(cwd, flags.config);
  const graphs: ServerGraph[] = [];
  let session: Session | undefined;
  try {
    session = openSession(join(root, "tsconfig.json"));
    const types = typeErrors(session, root);
    for (const line of types) io.err(line);
    const diagnostics = await compile(root, configPath, session, graphs);
    for (const diagnostic of diagnostics) io.err(format(diagnostic, sourceOf(join(root, diagnostic.file))));
    return types.length > 0 || diagnostics.some((d) => d.severity === "error") ? 1 : 0;
  } catch (error) {
    io.err(error instanceof Error ? error.message : String(error));
    return 1;
  } finally {
    for (const graph of graphs) await graph.close();
    session?.close();
    await rm(cacheDir(root), { recursive: true, force: true });
  }
}
