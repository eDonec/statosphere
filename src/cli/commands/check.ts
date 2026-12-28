import { existsSync } from "node:fs";
import { rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import type { BuildFailure } from "esbuild";
import { buildClient } from "../../build/client-graph.ts";
import { hasError } from "../../build/index.ts";
import { cacheDir, createServerGraph, graphRoutes, type ServerBuild, type ServerGraph } from "../../build/server-graph.ts";
import { type Diagnostic, format, location, position } from "../../compiler/diagnostics/index.ts";
import { docsLink, guideCommand } from "../../compiler/diagnostics/print.ts";
import { isBehaviour, isSiteModule, toRootPath } from "../../compiler/plugin.ts";
import { importSpecifiers, ownExports } from "../../compiler/ts/nodes.ts";
import { openSession, type Session } from "../../compiler/ts/session.ts";
import type { ResolvedConfig } from "../../config/define.ts";
import { configFileName, loadConfig } from "../../config/load.ts";
import { byCodeUnit } from "../../router/routes.ts";
import type { Flags } from "../args.ts";
import type { Io } from "../main.ts";
import { isSyntaxError, locatedErrorsOf, projectOf, requireInstall, sourceOf } from "./build.ts";

interface Problem {
  code: string | null;
  severity: "error" | "warning";
  file: string | null;
  line: number | null;
  column: number | null;
  endLine: number | null;
  endColumn: number | null;
  message: string;
  fix: string | null;
  guide: string | null;
  docs: string | null;
}

interface Found {
  text: string;
  problems: readonly Problem[];
}

const uncoded = { code: null, severity: "error", file: null, line: null, column: null, endLine: null, endColumn: null, fix: null, guide: null, docs: null } as const;

function rangeOf(source: string, start: number, end: number): Pick<Problem, "line" | "column" | "endLine" | "endColumn"> {
  const last = position(source, end);
  return { ...position(source, start), endLine: last.line, endColumn: last.column };
}

function typeErrors(session: Session, root: string): Found[] {
  const found = [...session.diagnostics()].sort((a, b) => byCodeUnit(a.file, b.file) || a.start - b.start);
  return found.map(({ file: path, start, end, code, message }) => {
    const file = toRootPath(root, path);
    const source = sourceOf(root, file);
    return { text: `${location(source, file, start)}: TS${code}: ${message}`, problems: [{ ...uncoded, code: `TS${code}`, file, ...rangeOf(source, start, end), message }] };
  });
}

function compilerError(root: string, diagnostic: Diagnostic): Found {
  const { code, severity, file, start, end, message, fix = null } = diagnostic;
  const source = sourceOf(root, file);
  return { text: format(diagnostic, source), problems: [{ code, severity, file, ...rangeOf(source, start, end), message, fix, guide: guideCommand(code), docs: docsLink(code) }] };
}

function messagesOf(error: unknown): BuildFailure["errors"] {
  const { errors, cause } = (error ?? {}) as Partial<BuildFailure>;
  return Array.isArray(errors) ? errors : cause === undefined ? [] : messagesOf(cause);
}

function plainError(error: unknown, file: string | null = null): Found {
  const located = locatedErrorsOf(error);
  const message = error instanceof Error ? error.message : String(error);
  const problems = messagesOf(error).map(({ text, location: at }): Problem => {
    if (at === null) return { ...uncoded, file, message: text };
    if (at.line === 0) return { ...uncoded, file: at.file, message: text };
    const column = at.column + 1;
    return { ...uncoded, file: at.file, line: at.line, column, ...(at.length > 0 ? { endLine: at.line, endColumn: column + at.length } : {}), message: text };
  });
  return { text: located.length > 0 ? located.join("\n\n") : message, problems: problems.length > 0 ? problems : [{ ...uncoded, file, message }] };
}

function testOnly(session: Session): Set<string> {
  const files = session.files();
  const known = new Map(files.flatMap((file) => [[file.toLowerCase(), file], [file, file]] as const));
  const reached = new Set(files.filter((file) => isSiteModule(file) && /\.test\.tsx?$/.test(file)));
  for (const file of reached) {
    for (const [declaration] of session.declarations(importSpecifiers(session.tree(file)), file)) {
      const path = declaration === undefined ? undefined : (known.get(declaration.file) ?? known.get(declaration.file.toLowerCase()));
      if (path !== undefined && isSiteModule(path)) reached.add(path);
    }
  }
  return reached;
}

function modulesBeside(config: ResolvedConfig, root: string, session: Session): string[] {
  const folders =
    config.library === undefined
      ? [toRootPath(root, resolve(root, config.srcDir))]
      : Object.values(config.library.entries).map((path) => toRootPath(root, resolve(root, path)).split("/").slice(0, -1)[0] ?? "");
  const tested = testOnly(session);
  return session
    .files()
    .filter((path) => {
      const file = toRootPath(root, resolve(path));
      const inside = folders.some((folder) => folder === "" || file.startsWith(`${folder}/`)) && !file.startsWith("../") && !file.split("/").includes("node_modules");
      if (!inside || tested.has(path) || !isSiteModule(path) || !/\.tsx?$/.test(path)) return false;
      return !isBehaviour(path) || ownExports(session.tree(path)).has("default");
    })
    .map((path) => toRootPath(root, resolve(path)));
}

interface Compiled {
  diagnostics: readonly Diagnostic[];
  server?: ServerBuild;
}

async function compile(root: string, config: ResolvedConfig, session: Session, graphs: ServerGraph[], whole: boolean): Promise<Compiled> {
  const discovered = graphRoutes(config, root);
  if (hasError(discovered.diagnostics)) return { diagnostics: discovered.diagnostics };
  const graph = createServerGraph(config, discovered.routes, session, root, undefined, whole ? modulesBeside(config, root, session) : []);
  graphs.push(graph);
  const server = await graph.rebuild();
  const diagnostics = [...discovered.diagnostics, ...server.diagnostics];
  if (hasError(diagnostics) || server.components.length === 0) return { diagnostics, server };
  const client = await buildClient({ config, root, session, components: server.components, models: server.models });
  return { diagnostics: [...diagnostics, ...client.diagnostics], server };
}

export async function compileSite(cwd: string, given: string | undefined, { types }: { types: boolean }): Promise<{ server?: ServerBuild; found: readonly Found[] }> {
  const { root, configPath } = projectOf(cwd, given);
  const graphs: ServerGraph[] = [];
  const found: Found[] = [];
  let session: Session | undefined;
  try {
    requireInstall(root, configPath);
    const configFile = configPath ?? join(root, configFileName);
    const config = await loadConfig(root, configPath).catch((error: unknown) => {
      found.push(plainError(error, existsSync(configFile) ? toRootPath(root, configFile) : null));
    });
    if (config === undefined && !types) return { found };
    session = openSession(join(root, "tsconfig.json"));
    if (types) found.push(...typeErrors(session, root));
    if (config === undefined) return { found };
    const wrongTypes = found.length > 0;
    const { diagnostics, server } = await compile(root, config, session, graphs, types);
    found.push(...diagnostics.map((diagnostic) => compilerError(root, diagnostic)));
    return wrongTypes || hasError(diagnostics) || server === undefined ? { found } : { server, found };
  } catch (error) {
    if (!types || !isSyntaxError(error)) found.push(plainError(error));
    return { found };
  } finally {
    for (const graph of graphs) await graph.close();
    session?.close();
    await rm(cacheDir(root), { recursive: true, force: true });
  }
}

export async function check(cwd: string, flags: Flags, io: Io): Promise<number> {
  const { server, found } = await compileSite(cwd, flags.config, { types: true });
  const ok = server !== undefined;
  if (flags.report === "json") io.out(JSON.stringify({ ok, diagnostics: found.flatMap(({ problems }) => problems) }, null, 2));
  else for (const { text } of found) io.err(text);
  return ok ? 0 : 1;
}
