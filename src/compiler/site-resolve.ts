import { dirname, isAbsolute, resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";
import type { Loader, OnLoadOptions, OnLoadResult, OnResolveOptions, OnResolveResult, Plugin, PluginBuild } from "esbuild";

type Resolver = OnResolveOptions & { callback: Parameters<PluginBuild["onResolve"]>[1] };
type LoadCallback = Parameters<PluginBuild["onLoad"]>[1];
type LoadArgs = Parameters<LoadCallback>[0];
type Loading = Promise<OnLoadResult | null | undefined>;
type Reader = OnLoadOptions & { plugin: string; read(args: LoadArgs): Loading };

interface Watched {
  resolvers: Resolver[];
  readers: Reader[];
  altered: boolean;
  ran: boolean;
}

// What esbuild knows a module by.
export interface ModuleAddress {
  path: string;
  namespace: string;
  suffix: string;
  pluginData?: unknown;
}

export interface ImporterAddress {
  path: string;
  namespace: string;
  resolveDir: string;
  // What the plugin gave with the text of the importer, which esbuild hands to whoever resolves its imports.
  pluginData?: unknown;
}

// Marks an import the compiler asks esbuild about again, and keeps what the site's plugins marked it with, by which they stop asking.
export class Asking {
  readonly pluginData: unknown;
  constructor(pluginData: unknown) {
    this.pluginData = pluginData instanceof Asking ? pluginData.pluginData : pluginData;
  }
}

// Asks for what a module exports again, and gets the answer and the errors that its own import would.
export class Following extends Asking {}

// Marks the imports of a component that is written into a row, whose module may be on the page as a whole too, with the names that it reads.
export class OfPart extends Following {
  readonly reads: readonly string[];
  constructor(pluginData: unknown, reads: readonly string[]) {
    super(pluginData);
    this.reads = reads;
  }
}

export const isAskedAgain = (pluginData: unknown): boolean => pluginData instanceof Asking && !(pluginData instanceof Following);

export const asAuthored = <Args extends { pluginData?: unknown }>(args: Args): Args => (args.pluginData instanceof Asking ? { ...args, pluginData: args.pluginData.pluginData } : args);

// The plugin, which never sees the marks of the compiler.
export const withoutMarks = (plugin: Plugin): Plugin => ({
  ...plugin,
  setup: (build) => plugin.setup({ ...build, onResolve: (options, callback) => build.onResolve(options, (args) => callback(asAuthored(args))) }),
});

export type ScriptLoader = Extract<Loader, "js" | "jsx" | "ts" | "tsx">;

export interface PluginScript {
  plugin: string;
  text: string;
  loader: ScriptLoader;
  resolveDir: string | undefined;
  pluginData?: unknown;
}

export interface SiteResolve {
  plugins: readonly Plugin[];
  standard(): boolean;
  ran(): boolean;
  askedAnew(): boolean;
  claim(specifier: string, importer: ImporterAddress): Promise<{ found: ModuleAddress | undefined } | undefined>;
  loads(module: ModuleAddress): boolean;
  // What a plugin gives for a module, called once for this and for esbuild between two calls of `forget`.
  script(module: ModuleAddress): Promise<PluginScript | undefined>;
  // Changes what a plugin gives esbuild for a module.
  transform(change: (module: ModuleAddress, result: OnLoadResult) => Promise<OnLoadResult | undefined>): void;
  // The files and folders that plugins asked esbuild to watch since the last `forget`.
  watched(): { files: ReadonlySet<string>; folders: ReadonlySet<string> };
  forget(): void;
}

const resolveOptions = ({ initialOptions }: PluginBuild): string =>
  JSON.stringify([initialOptions.resolveExtensions, initialOptions.preserveSymlinks, initialOptions.external, initialOptions.alias, initialOptions.tsconfig, initialOptions.tsconfigRaw]);

const addressOf = ({ path = "", namespace, suffix, pluginData }: OnResolveResult): ModuleAddress => ({ path, namespace: namespace || "file", suffix: suffix ?? "", pluginData });

const covers = ({ filter, namespace: only }: OnLoadOptions | OnResolveOptions, path: string, namespace: string): boolean => (only === undefined || only === "" || only === namespace) && filter.test(path);

const isScript = (loader: Loader): loader is ScriptLoader => ["js", "jsx", "ts", "tsx"].includes(loader);

export function createSiteResolve(sitePlugins: readonly Plugin[]): SiteResolve {
  const watched = sitePlugins.map((): Watched => ({ resolvers: [], readers: [], altered: false, ran: false }));

  const settled = new Map<string, ReadonlySet<string>>();
  let round = new Map<string, Set<string>>();
  const ask = (by: string, importer: string, specifier: string): void => {
    const key = `${by}\n${importer}`;
    round.set(key, (round.get(key) ?? new Set()).add(specifier));
  };

  const loaded = new Map<LoadCallback, Map<string, Loading>>();
  let change: Parameters<SiteResolve["transform"]>[0] | undefined;
  const files = new Set<string>();
  const folders = new Set<string>();
  const watch = (result: OnLoadResult | OnResolveResult | null | undefined): void => {
    for (const file of result?.watchFiles ?? []) if (isAbsolute(file)) files.add(resolve(file));
    for (const folder of result?.watchDirs ?? []) if (isAbsolute(folder)) folders.add(resolve(folder));
  };

  const plugins = sitePlugins.map((plugin, index): Plugin => ({
    ...plugin,
    async setup(build) {
      const own: Watched = { resolvers: [], readers: [], altered: false, ran: watched[index]?.ran === true };
      watched[index] = own;
      const before = resolveOptions(build);
      await plugin.setup({
        ...build,
        onResolve(options, callback) {
          build.onResolve(options, async (args) => {
            ask("build", args.importer, args.path);
            const result = await callback(asAuthored(args));
            watch(result);
            return result;
          });
          own.resolvers.push({ ...options, callback });
        },
        onLoad(options, callback) {
          const read = (args: LoadArgs): Loading => {
            own.ran = true;
            const known = loaded.get(callback) ?? new Map<string, Loading>();
            loaded.set(callback, known);
            const key = JSON.stringify([args.namespace, args.path, args.suffix, args.with]);
            const loading = known.get(key) ?? (async () => {
              const result = await callback(args);
              watch(result);
              return result;
            })();
            known.set(key, loading);
            return loading;
          };
          build.onLoad(options, async (args) => {
            const result = await read(args);
            if (change === undefined || result?.contents === undefined || !isScript(result.loader ?? "js")) return result;
            return (await change({ path: args.path, namespace: args.namespace || "file", suffix: args.suffix, pluginData: args.pluginData }, result)) ?? result;
          });
          own.readers.push({ ...options, plugin: plugin.name, read });
        },
        onStart(callback) {
          own.ran = true;
          build.onStart(callback);
        },
        onEnd(callback) {
          own.ran = true;
          build.onEnd(callback);
        },
      });
      own.altered = resolveOptions(build) !== before;
    },
  }));

  const readersOf = ({ path, namespace }: ModuleAddress): Reader[] => watched.flatMap(({ readers }) => readers).filter((reader) => covers(reader, path, namespace));

  return {
    plugins,
    standard: () => !watched.some(({ altered }) => altered),
    ran: () => watched.some(({ ran }) => ran),
    askedAnew() {
      const anew = [...round].some(([key, asked]) => !isDeepStrictEqual(asked, settled.get(key)));
      for (const [key, asked] of round) settled.set(key, asked);
      round = new Map();
      return anew;
    },
    async claim(specifier, { path: importer, namespace, resolveDir, pluginData }) {
      for (const resolver of watched.flatMap(({ resolvers }) => resolvers)) {
        if (!covers(resolver, specifier, namespace)) continue;
        ask("claim", importer, specifier);
        let result: OnResolveResult | null | undefined;
        try {
          result = await resolver.callback({ path: specifier, importer, namespace, resolveDir, kind: "import-statement", pluginData, with: {} });
        } catch {
          return { found: undefined };
        }
        if (!result) continue;
        const failed = (result.errors?.length ?? 0) > 0;
        if (failed || result.external === true) return { found: undefined };
        return result.path ? { found: addressOf(result) } : undefined;
      }
      return undefined;
    },
    loads: (module) => readersOf(module).length > 0,
    async script(module) {
      const { path, namespace, suffix, pluginData } = module;
      for (const { plugin, read } of readersOf(module)) {
        const result = await read({ path, namespace, suffix, pluginData, with: {} }).catch((): OnLoadResult => ({ errors: [{}] }));
        if (!result) continue;
        const { contents, loader = "js", resolveDir = namespace === "file" ? dirname(path) : undefined } = result;
        if ((result.errors?.length ?? 0) > 0) return undefined;
        if (contents === undefined) continue;
        return isScript(loader) ? { plugin, text: typeof contents === "string" ? contents : new TextDecoder().decode(contents), loader, resolveDir, pluginData: result.pluginData } : undefined;
      }
      return undefined;
    },
    transform(given) {
      change = given;
    },
    watched: () => ({ files, folders }),
    forget() {
      loaded.clear();
      files.clear();
      folders.clear();
    },
  };
}
