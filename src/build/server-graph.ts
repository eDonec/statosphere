import { basename, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { type BuildResult, build as bundle, type BuildContext, type BuildFailure, type BuildOptions, context, type Metafile } from "esbuild";
import { isSeenAtLoad, waitsAtLoad } from "../compiler/analyse/at-load.ts";
import { behaviourOf, longerIds, idKey } from "../compiler/analyse/ids.ts";
import type { ModelCache } from "../compiler/analyse/cache.ts";
import type { Analysis } from "../compiler/analyse/index.ts";
import type { Diagnostic } from "../compiler/diagnostics/index.ts";
import {
  type Compiled,
  isData,
  type LiveComponent,
  type ModuleRecord,
  type OutputAsset,
  renderEntryPath,
  routeFiles,
  startPrefix,
  type ServerRecord,
  statoPlugin,
  toRootPath,
  type SiblingCache,
} from "../compiler/plugin.ts";
import { isPlainFile } from "../compiler/plugin-modules.ts";
import { createSiteResolve, type SiteResolve } from "../compiler/site-resolve.ts";
import { withSourceMap } from "../compiler/sourcemap.ts";
import { createQueries } from "../compiler/ts/queries.ts";
import type { Session } from "../compiler/ts/session.ts";
import type { ResolvedConfig } from "../config/define.ts";
import { chunksDir, sourceRootOf } from "../config/library.ts";
import type { SourceRoot } from "../compiler/source-packages.ts";
import { discoverRoutes } from "../router/discover.ts";
import { byCodeUnit, type Route } from "../router/routes.ts";
import { orderKey, textsKey } from "./kept-order.ts";
import { apartPrefix, inSourceOrder, oncePrefix, withoutApart } from "./module-order.ts";
import { createModuleStore, type ModuleStore } from "./module-store.ts";
import { withoutUnkept } from "./moved-values.ts";
import { chunksOf, namedSwaps, orderOf, placesFrom, type Swap, swapsIn, wrapFor } from "./run-order.ts";
import type { Progress } from "./progress.ts";
import { createStackMap, type StackMap, writtenPrefix } from "./stack-map.ts";

export interface ServerBuild {
  inputs: ReadonlySet<string>;
  // What plugins asked to watch: files, and folders for what comes and goes in them.
  watched: { files: ReadonlySet<string>; folders: ReadonlySet<string> };
  entryUrl: string;
  written: readonly string[];
  modules: ReadonlyMap<string, ModuleRecord>;
  assets: readonly OutputAsset[];
  diagnostics: readonly Diagnostic[];
  components: readonly LiveComponent[];
  models: ReadonlyMap<string, Analysis>;
  codes: ReadonlyMap<string, string>;
  mapStack: StackMap;
  placesOf: (files: readonly string[]) => ReadonlyMap<string, number>;
  chunks: ReadonlyMap<string, string>;
  isSeen: (module: string) => boolean;
  startsOf: (files: readonly string[]) => Promise<{ urls: ReadonlyMap<string, string>; diagnostics: readonly Diagnostic[] }>;
}

export interface RegisteredComponent extends LiveComponent {
  key: string;
}

export interface ServerGraph {
  rebuild(): Promise<ServerBuild>;
  bundle(entries: Readonly<Record<string, string>>, sourceMaps: boolean, kept?: ReadonlySet<string>): Promise<{ files: OutputAsset[]; diagnostics: Diagnostic[] }>;
  pluginsRan(): boolean;
  pluginsAskedAnew(): boolean;
  close(): Promise<void>;
}

export function cacheDir(root: string): string {
  return join(resolve(root), "node_modules", ".cache", "statosphere");
}

export function rootLayoutOf(config: ResolvedConfig, root: string, routes: readonly Route[]): string | undefined {
  const layout = `${toRootPath(resolve(root), resolve(root, config.srcDir, "pages"))}/_layout.tsx`;
  return routes.some((route) => route.layouts[0] === layout) ? layout : undefined;
}

export function graphRoutes(config: ResolvedConfig, root: string): ReturnType<typeof discoverRoutes> {
  if (config.library === undefined) return discoverRoutes(join(root, config.srcDir, "pages"), root);
  const files = Object.entries(config.library.entries).map(([name, path]): Route => ({ kind: "file", pattern: `/${name}.js`, file: toRootPath(resolve(root), resolve(root, path)), layouts: [], params: [] }));
  return { routes: files.sort((a, b) => byCodeUnit(a.pattern, b.pattern)), diagnostics: [] };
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

function linkedInputs({ inputs }: Metafile, others: readonly string[]): Set<string> {
  const seen = new Set([renderEntryPath, ...others]);
  for (const path of seen) for (const used of inputs[path]?.imports ?? []) if (used.external !== true) seen.add(used.path);
  return seen;
}

function compareDiagnostics(a: Diagnostic, b: Diagnostic): number {
  return byCodeUnit(a.file, b.file) || a.start - b.start || byCodeUnit(a.code, b.code) || a.end - b.end;
}

interface RegistryInput {
  models: ReadonlyMap<string, Analysis>;
  behaviours: ReadonlySet<string>;
  root: string;
  srcDir: SourceRoot;
  ids: ReadonlyMap<string, string>;
  dev?: boolean;
}

export function liveRegistry({ models, behaviours, root, srcDir, ids, dev = false }: RegistryInput): RegisteredComponent[] {
  return [...models.values()]
    .flatMap(({ model }): RegisteredComponent[] =>
      model.components
        .filter((component) => component.live)
        .map((component) => ({ id: component.id, file: model.file, name: component.name, key: idKey({ file: model.file, root, srcDir }, component) })),
    )
    .concat([...behaviours].map((file) => ({ ...behaviourOf({ file, root, srcDir, ids, dev }), file, behaviour: true })))
    .sort((a, b) => byCodeUnit(a.id, b.id) || byCodeUnit(a.key, b.key));
}

export function createServerGraph(
  config: ResolvedConfig,
  routes: readonly Route[],
  session: Session,
  root: string,
  dev?: { store: ModuleStore; cache: ModelCache<Compiled>; siblings: SiblingCache },
  others: readonly string[] = [],
  progress?: Progress,
): ServerGraph {
  const absRoot = resolve(root);
  const store = dev?.store ?? createModuleStore(cacheDir(absRoot));
  const emptyRecord = (): ServerRecord => ({ modules: new Map(), codes: new Map(), ranges: new Map(), assets: new Map(), behaviours: new Set(), diagnostics: [] });
  const record = emptyRecord();
  const srcDir = sourceRootOf(config, absRoot);
  const models = new Map<string, Analysis>();
  const ids = new Map<string, string>();
  const siteResolve = createSiteResolve(config.esbuildPlugins);
  const pluginOptions = {
    mode: "server" as const,
    root: absRoot,
    srcDir,
    library: config.library !== undefined,
    package: config.library?.name,
    routes,
    others,
    rootLayout: rootLayoutOf(config, absRoot, routes),
    session,
    queries: createQueries(session),
    base: config.base,
    assetsDir: config.assetsDir,
    siteResolve,
    record,
    models,
    ids,
    ...(config.library === undefined ? { runsIn: store.dir } : {}),
    ...(dev === undefined ? {} : { dev: true, cache: dev.cache, siblings: dev.siblings }),
    startsApart: () => startsApart,
    again: () => again,
    progress,
  };
  let startsApart = false;
  let again = false;
  const plugin = statoPlugin(pluginOptions);

  const registry = (): RegisteredComponent[] => liveRegistry({ models, behaviours: record.behaviours, root: absRoot, srcDir, ids, dev: dev !== undefined });

  const firstEntries = [...new Set(routes.flatMap((route) => [route.file, ...route.layouts]).concat(others))].sort();
  let entries = firstEntries;
  let current: BuildContext<{ metafile: true; write: false }> | undefined;

  let once: readonly string[] = [];

  const entryPointsOf = (files: readonly string[]) => [{ in: renderEntryPath, out: "render-entry" }, ...files.map((file) => join(absRoot, file)), ...once.map((module, index) => ({ in: `${oncePrefix}${module}`, out: `once-${index}` })), ...(startsApart ? routeFiles(routes).map((file, index) => ({ in: `${startPrefix}${file}`, out: `start-${index}` })) : [])];

  const optionsOf = (compiler: ReturnType<typeof statoPlugin>, site: SiteResolve) =>
    ({
      absWorkingDir: absRoot,
      entryPoints: entryPointsOf(entries),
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
      define: { $dev: String(dev !== undefined) },
      minifySyntax: true,
      write: false,
      metafile: true,
      logLevel: "silent",
      plugins: [compiler, ...site.plugins],
    }) satisfies BuildOptions;

  const open = (): Promise<BuildContext<{ metafile: true; write: false }>> => context(optionsOf(plugin, siteResolve));

  const compiledAgain = (site: SiteResolve) => {
    const codes = new Map(record.codes);
    const ranges = new Map(record.ranges);
    const sources = new Map([...models].map(([file, { source }]) => [file, source]));
    const nameIn = (file: string): string => {
      const address = models.get(file)?.written?.address;
      return address === undefined || isPlainFile(address) ? basename(file) : writtenPrefix + file;
    };
    return (sourceMaps: boolean, kept: ReadonlySet<string> = new Set()): ReturnType<typeof statoPlugin> => {
      const written = new Map([...codes].map(([file, whole]) => [file, config.library === undefined ? whole : withoutUnkept(file, whole, kept)] as const).map(([file, code]) => [file, sourceMaps ? withSourceMap(nameIn(file), sources.get(file) ?? "", code, ranges.get(file) ?? []) : code]));
      return statoPlugin({ ...pluginOptions, siteResolve: site, record: emptyRecord(), models: new Map(), written });
    };
  };

  const mapped = (): (() => ReturnType<typeof bundle<{ metafile: true; write: false }>>) => {
    const site = createSiteResolve(config.esbuildPlugins);
    const compiler = compiledAgain(site);
    const from = entries;
    return async () => {
      const made: BuildResult<{ metafile: true; write: false }> = await bundle({ ...optionsOf(compiler(true), site), entryPoints: entryPointsOf(from), sourcemap: "external" });
      return inSourceOrder(made, absRoot, renderEntryPath);
    };
  };

  const settle = async () => {
    for (;;) {
      current ??= await open();
      const result = await current.rebuild();
      again = true;
      const known = new Set(entries);
      const found = [...record.modules].flatMap(([file, { written }]) => (written === true || known.has(file) ? [] : [file]));
      if (found.length === 0) return result;
      progress?.("link");
      entries = [...entries, ...found].sort();
      await current.dispose();
      current = undefined;
    }
  };

  const restart = async (files: readonly string[]) => {
    entries = [...files];
    await current?.dispose();
    current = undefined;
    return settle();
  };

  const settleAgain = async () => {
    if (entries.length === firstEntries.length) return settle();
    let result: Awaited<ReturnType<typeof settle>>;
    try {
      result = await settle();
    } catch {
      return restart(firstEntries);
    }
    const linked = linkedInputs(result.metafile, others);
    const kept = entries.filter((file) => linked.has(file));
    return kept.length === entries.length ? result : restart(kept);
  };

  const build = async () => {
    const result = await settleAgain();
    if (record.diagnostics.some((d) => d.severity === "error")) return result;
    const five = longerIds(registry(), dev !== undefined);
    if (five.size === 0) return result;
    for (const [key, id] of five) ids.set(key, id);
    return settle();
  };

  let listed: ReadonlySet<string> | undefined;
  const treeOf = (module: string) => {
    const file = resolve(absRoot, module);
    listed ??= new Set(session.files().map((one) => resolve(one)));
    return !session.provides(file) && !listed.has(file) ? undefined : session.tree(file);
  };
  const isSeen = (module: string): boolean => {
    if (module.startsWith(startPrefix) || isData(module)) return false;
    const tree = treeOf(module);
    return tree === undefined || isSeenAtLoad(tree);
  };
  const waits = (module: string): boolean => {
    const tree = treeOf(module);
    return tree !== undefined && waitsAtLoad(tree);
  };
  const orderOfAll = (metafile: Metafile): string => orderKey(metafile, (module) => String(isSeen(module)));

  let starts: ReadonlySet<string> = new Set();

  interface Made {
    result: ReturnType<typeof inSourceOrder<Awaited<ReturnType<typeof build>>>>;
    swaps: readonly Swap[];
  }
  let last: { texts: string; order: string; made: Made } | undefined;

  const inOrder = async (): Promise<Made> => {
    for (;;) {
      const built = await build().catch(async (error: unknown) => {
        if (once.length === 0) throw error;
        once = [];
        await current?.dispose();
        current = undefined;
        return build();
      });
      listed = undefined;
      const texts = dev === undefined || starts.size > 0 ? undefined : textsKey(built);
      if (last !== undefined && texts === last.texts) return last.made;
      const result = inSourceOrder(built, absRoot, renderEntryPath);
      const order = texts === undefined ? "" : orderOfAll(result.metafile);
      const isAsBefore = texts !== undefined && order === last?.order && last.made.swaps.length === 0;
      const swaps = isAsBefore ? [] : swapsIn(result.metafile, isSeen, (entry) => entry === renderEntryPath || starts.has(entry));
      if (swaps.length > 0 && !startsApart) {
        startsApart = true;
        await current?.dispose();
        current = undefined;
        continue;
      }
      const more = wrapFor(result.metafile, swaps, isSeen, waits).filter((module) => !once.includes(module));
      if (more.length === 0) {
        last = texts === undefined ? undefined : { texts, order, made: { result, swaps } };
        return { result, swaps };
      }
      once = [...once, ...more].sort(byCodeUnit);
      await current?.dispose();
      current = undefined;
    }
  };

  const placesIn = (metafile: Metafile): ServerBuild["placesOf"] => {
    const known = new Map<string, ReadonlyMap<string, number>>();
    return (files) => {
      const key = files.join("\n");
      const places = known.get(key) ?? placesFrom(metafile, files);
      known.set(key, places);
      return places;
    };
  };

  const watched = (): ServerBuild["watched"] => {
    const { files, folders } = siteResolve.watched();
    return { files: new Set(files), folders: new Set(folders) };
  };

  return {
    async rebuild() {
      let made: Awaited<ReturnType<typeof inOrder>>;
      starts = new Set();
      again = false;
      try {
        made = await inOrder();
      } catch (error) {
        const refused = new Set(record.diagnostics.filter((d) => d.severity === "error").map((d) => d.file));
        const errors = (error as Partial<BuildFailure>).errors ?? [];
        // What a refused module emits is not worth an error of its own.
        if (errors.length === 0 || !errors.every(({ pluginName, location }) => pluginName === "" && location !== null && refused.has(location.file))) throw error;
        return { entryUrl: "", written: [], inputs: new Set(), watched: watched(), modules: new Map(), assets: [], diagnostics: [...record.diagnostics].sort(compareDiagnostics), components: [], models: new Map(), codes: new Map(), mapStack: async (stack) => stack, placesOf: () => new Map(), chunks: new Map(), isSeen: () => true, startsOf: async () => ({ urls: new Map(), diagnostics: [] }) };
      }
      const { result, swaps } = made;
      const outputs = Object.entries(result.metafile.outputs);
      const entryOutput = outputs.find(([, output]) => output.entryPoint === renderEntryPath)?.[0];
      if (entryOutput === undefined) throw new Error("The server build wrote no render entry.");
      const used = reachable(result.metafile, entryOutput);
      const code = result.outputFiles
        .filter((output) => used.has(toRootPath(absRoot, output.path)))
        .map((output) => ({ path: toRootPath(store.dir, output.path), contents: output.contents }));
      const started = new Map<string, OutputAsset>();
      const failed = record.diagnostics.some((d) => d.severity === "error");
      const written = failed ? [] : await store.write(code);
      return {
        entryUrl: pathToFileURL(resolve(absRoot, entryOutput)).href,
        written,
        inputs: new Set(Object.keys(result.metafile.inputs)),
        watched: watched(),
        modules: new Map([...record.modules].sort(([a], [b]) => byCodeUnit(a, b))),
        assets: [...record.assets]
          .sort(([a], [b]) => byCodeUnit(a, b))
          .map(([path, contents]) => ({ path, contents })),
        diagnostics: [...record.diagnostics, ...namedSwaps(swaps)].sort(compareDiagnostics),
        components: registry().map(({ key: _key, ...component }) => component),
        models: new Map([...models].sort(([a], [b]) => byCodeUnit(a, b))),
        codes: new Map(record.codes),
        placesOf: placesIn(result.metafile),
        chunks: chunksOf(result.metafile),
        isSeen,
        async startsOf(files) {
          const isAsked = (entry: string): boolean => files.includes(entry);
          const isTurned = swapsIn(result.metafile, isSeen, isAsked).length > 0;
          if (isTurned) starts = new Set([...starts, ...files]);
          const own = isTurned ? (await inOrder()).result : result;
          const found = new Map(Object.entries(own.metafile.outputs).flatMap(([output, { entryPoint = "" }]) => (files.includes(entryPoint) ? [[entryPoint, output] as const] : [])));
          const needed = new Set([...found.values()].flatMap((output) => [...reachable(own.metafile, output)]));
          const more = own.outputFiles
            .filter((output) => needed.has(toRootPath(absRoot, output.path)) && !used.has(toRootPath(absRoot, output.path)))
            .map((output) => ({ path: toRootPath(store.dir, output.path), contents: output.contents }))
            .filter(({ path }) => !started.has(path));
          for (const file of more) started.set(file.path, file);
          if (more.length > 0) await store.write([...code, ...started.values()]);
          return {
            urls: new Map([...found].map(([file, output]) => [file, pathToFileURL(resolve(absRoot, output)).href])),
            diagnostics: isTurned ? namedSwaps(swapsIn(own.metafile, isSeen, isAsked)) : [],
          };
        },
        mapStack: createStackMap({ root: absRoot, metafile: result.metafile, files: result.outputFiles, lines: result.lines, mapped: mapped() }),
      };
    },
    async bundle(modules, sourceMaps, kept) {
      const site = createSiteResolve(config.esbuildPlugins);
      const outdir = resolve(absRoot, config.outDir);
      const inOrderApart = async (apart: readonly string[], wrapped: readonly string[]): Promise<{ made: BuildResult<{ metafile: true; write: false }>; swaps: readonly Swap[] }> => {
        const made = inSourceOrder(await bundle({
          ...optionsOf(compiledAgain(site)(sourceMaps, kept), site),
          entryPoints: [
            ...Object.entries(modules).map(([out, file]) => ({ in: resolve(absRoot, file), out })),
            ...apart.map((module, at) => ({ in: `${apartPrefix}${module}`, out: `${chunksDir}/apart-${at}` })),
            ...wrapped.map((module, at) => ({ in: `${oncePrefix}${module}`, out: `${chunksDir}/once-${at}` })),
          ],
          outdir,
          entryNames: "[name]",
          chunkNames: `${chunksDir}/[name]-[hash]`,
          outExtension: { ".js": ".js" },
          sourcemap: sourceMaps ? "linked" : false,
        }), absRoot);
        const more = orderOf(made.metafile, () => new Map(), isSeen).apart.filter((module) => !apart.includes(module));
        if (more.length > 0) return inOrderApart([...apart, ...more].sort(byCodeUnit), wrapped);
        const settled = withoutApart(made);
        const swaps = swapsIn(settled.metafile, isSeen);
        const next = wrapFor(settled.metafile, swaps, isSeen, waits).filter((module) => !wrapped.includes(module));
        return next.length === 0 ? { made: settled, swaps } : inOrderApart(apart, [...wrapped, ...next].sort(byCodeUnit));
      };
      const { made: result, swaps } = await inOrderApart([], []);
      return {
        files: result.outputFiles.map(({ path, contents }) => ({ path: toRootPath(outdir, path), contents })).sort((a, b) => byCodeUnit(a.path, b.path)),
        diagnostics: namedSwaps(swaps),
      };
    },
    pluginsRan: () => siteResolve.ran(),
    pluginsAskedAnew: () => siteResolve.askedAnew(),
    async close() {
      const open = current;
      current = undefined;
      if (open !== undefined) await open.dispose();
      if (dev === undefined) await store.remove();
    },
  };
}
