import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { type BuildContext, context, type Metafile } from "esbuild";
import type { Diagnostic } from "../compiler/diagnostics/index.ts";
import {
  type ModuleRecord,
  type OutputAsset,
  renderEntryPath,
  type ServerRecord,
  statoPlugin,
  toRootPath,
} from "../compiler/plugin.ts";
import { createQueries } from "../compiler/ts/queries.ts";
import type { Session } from "../compiler/ts/session.ts";
import type { ResolvedConfig } from "../config/define.ts";
import type { Route } from "../router/routes.ts";
import { createModuleStore } from "./module-store.ts";

export interface ServerBuild {
  entryUrl: string;
  written: readonly string[];
  modules: ReadonlyMap<string, ModuleRecord>;
  assets: readonly OutputAsset[];
  diagnostics: readonly Diagnostic[];
}

export interface ServerGraph {
  rebuild(): Promise<ServerBuild>;
  close(): Promise<void>;
}

const byCodeUnit = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export function cacheDir(root: string): string {
  return join(resolve(root), "node_modules", ".cache", "statosphere");
}

export function rootLayoutOf(config: ResolvedConfig, root: string, routes: readonly Route[]): string | undefined {
  const layout = `${toRootPath(resolve(root), resolve(root, config.srcDir, "pages"))}/_layout.tsx`;
  return routes.some((route) => route.layouts[0] === layout) ? layout : undefined;
}

function reachable(metafile: Metafile, from: string): Set<string> {
  const seen = new Set<string>();
  const queue = [from];
  for (let path = queue.pop(); path !== undefined; path = queue.pop()) {
    if (seen.has(path)) continue;
    seen.add(path);
    for (const used of metafile.outputs[path]?.imports ?? []) if (used.external !== true) queue.push(used.path);
  }
  return seen;
}

function compareDiagnostics(a: Diagnostic, b: Diagnostic): number {
  return byCodeUnit(a.file, b.file) || a.start - b.start || byCodeUnit(a.code, b.code) || a.end - b.end;
}

export function createServerGraph(
  config: ResolvedConfig,
  routes: readonly Route[],
  session: Session,
  root: string,
): ServerGraph {
  const absRoot = resolve(root);
  const store = createModuleStore(cacheDir(absRoot));
  const record: ServerRecord = { modules: new Map(), assets: new Map(), diagnostics: [] };
  const plugin = statoPlugin({
    mode: "server",
    root: absRoot,
    srcDir: resolve(absRoot, config.srcDir),
    routes,
    rootLayout: rootLayoutOf(config, absRoot, routes),
    session,
    queries: createQueries(session),
    base: config.base,
    assetsDir: config.assetsDir,
    record,
  });
  let entries = [...new Set(routes.flatMap((route) => [route.file, ...route.layouts]))].sort(byCodeUnit);
  let current: BuildContext<{ metafile: true; write: false }> | undefined;

  const open = (): Promise<BuildContext<{ metafile: true; write: false }>> =>
    context({
      absWorkingDir: absRoot,
      entryPoints: [{ in: renderEntryPath, out: "render-entry" }, ...entries.map((file) => join(absRoot, file))],
      bundle: true,
      splitting: true,
      format: "esm",
      platform: "node",
      target: "node22",
      packages: "external",
      outdir: store.dir,
      outbase: absRoot,
      entryNames: "[dir]/[name]-[hash]",
      chunkNames: "chunks/[name]-[hash]",
      outExtension: { ".js": ".mjs" },
      define: { $dev: "false" },
      minifySyntax: true,
      write: false,
      metafile: true,
      logLevel: "silent",
      plugins: [plugin, ...config.esbuildPlugins],
    });

  const build = async () => {
    for (;;) {
      current ??= await open();
      const result = await current.rebuild();
      const known = new Set(entries);
      const found = [...record.modules.keys()].filter((file) => !known.has(file));
      if (found.length === 0) return result;
      entries = [...entries, ...found].sort(byCodeUnit);
      await current.dispose();
      current = undefined;
    }
  };

  return {
    async rebuild() {
      const result = await build();
      const outputs = Object.entries(result.metafile.outputs);
      const entryOutput = outputs.find(([, output]) => output.entryPoint === renderEntryPath)?.[0];
      if (entryOutput === undefined) throw new Error("The server build wrote no render entry.");
      const used = reachable(result.metafile, entryOutput);
      const code = result.outputFiles
        .filter((output) => used.has(toRootPath(absRoot, output.path)))
        .map((output) => ({ path: toRootPath(store.dir, output.path), contents: output.contents }));
      const written = await store.write(code);
      return {
        entryUrl: pathToFileURL(resolve(absRoot, entryOutput)).href,
        written,
        modules: new Map([...record.modules].sort(([a], [b]) => byCodeUnit(a, b))),
        assets: [...record.assets]
          .sort(([a], [b]) => byCodeUnit(a, b))
          .map(([path, contents]) => ({ path, contents })),
        diagnostics: [...record.diagnostics].sort(compareDiagnostics),
      };
    },
    async close() {
      const open = current;
      current = undefined;
      if (open !== undefined) await open.dispose();
      await store.remove();
    },
  };
}
