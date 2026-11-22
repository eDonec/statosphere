import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { type BuildContext, context, type Metafile } from "esbuild";
import { idKey, idOf } from "../compiler/analyse/ids.ts";
import type { Analysis } from "../compiler/analyse/index.ts";
import type { Diagnostic } from "../compiler/diagnostics/index.ts";
import {
  type LiveComponent,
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
  components: readonly LiveComponent[];
  models: ReadonlyMap<string, Analysis>;
}

interface Registered extends LiveComponent {
  key: string;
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
  const srcDir = resolve(absRoot, config.srcDir);
  const models = new Map<string, Analysis>();
  const ids = new Map<string, string>();
  const plugin = statoPlugin({
    mode: "server",
    root: absRoot,
    srcDir,
    routes,
    rootLayout: rootLayoutOf(config, absRoot, routes),
    session,
    queries: createQueries(session),
    base: config.base,
    assetsDir: config.assetsDir,
    record,
    models,
    ids,
  });

  const registry = (): Registered[] =>
    [...models.values()]
      .flatMap(({ model }) =>
        model.components
          .filter((component) => component.live)
          .map((component) => ({
            id: component.id,
            file: model.file,
            name: component.name,
            exportName: component.exportName,
            key: idKey({ file: model.file, root: absRoot, srcDir }, component),
          })),
      )
      .sort((a, b) => byCodeUnit(a.id, b.id) || byCodeUnit(a.key, b.key));

  const collisions = (components: readonly Registered[]): Registered[][] => {
    const byId = new Map<string, Registered[]>();
    for (const component of components) byId.set(component.id, [...(byId.get(component.id) ?? []), component]);
    return [...byId.values()].filter((group) => group.length > 1);
  };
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

  const settle = async () => {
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

  const build = async () => {
    const result = await settle();
    const groups = collisions(registry());
    if (groups.length === 0 || record.diagnostics.some((d) => d.severity === "error")) return result;
    for (const component of groups.flat()) ids.set(component.key, idOf(component.key, 5));
    const again = await settle();
    const still = collisions(registry())[0];
    if (still !== undefined) {
      const names = still.map((component) => `${component.name} in ${component.file}`).join(" and ");
      throw new Error(`The components ${names} have the same id, ${still[0]?.id}, even at five letters. Rename one of them.`);
    }
    return again;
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
        components: registry().map(({ key: _key, ...component }) => component),
        models: new Map([...models].sort(([a], [b]) => byCodeUnit(a, b))),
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
