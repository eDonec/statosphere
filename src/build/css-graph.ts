import { basename, join, resolve } from "node:path";
import { type BuildContext, build, context } from "esbuild";
import {
  assetLoaders,
  cssEntryPath,
  type ModuleRecord,
  type OutputAsset,
  publicPath,
  statoPlugin,
  toRootPath,
} from "../compiler/plugin.ts";
import { withoutMarks } from "../compiler/site-resolve.ts";
import type { ResolvedConfig } from "../config/define.ts";
import { byCodeUnit, type Route } from "../router/routes.ts";
import { rootLayoutOf } from "./server-graph.ts";

export type ModuleRecords = ReadonlyMap<string, ModuleRecord>;

export interface CssPlan {
  order: readonly string[];
  entries: readonly (readonly string[])[];
  entriesFor(route: Route, used: readonly string[]): readonly (readonly string[])[];
  entryOf(file: string): readonly string[];
}

export interface CssBuild {
  order: readonly string[];
  inputs: ReadonlySet<string>;
  urls: ReadonlyMap<string, string>;
  files: readonly OutputAsset[];
  assets: ReadonlyMap<string, readonly string[]>;
  stylesheetOf(file: string): string | undefined;
  stylesheets(route: Route, used: readonly string[]): readonly string[];
}

export function cssOrder(modules: ModuleRecords, routes: readonly Route[], rootLayout: string | undefined): string[] {
  const order: string[] = [];
  const seenCss = new Set<string>();
  const seenModules = new Set<string>();
  const visit = (file: string): void => {
    if (seenModules.has(file)) return;
    seenModules.add(file);
    for (const imported of modules.get(file)?.imports ?? []) {
      if (imported.kind === "module") visit(imported.file);
      else if (!seenCss.has(imported.file)) {
        seenCss.add(imported.file);
        order.push(imported.file);
      }
    }
  };
  if (rootLayout !== undefined) visit(rootLayout);
  const starts = new Set(routes.flatMap((route) => [route.file, ...route.layouts]));
  for (const file of [...starts].sort()) visit(file);
  return order;
}

export const bringsCss = (record: ModuleRecord | undefined): boolean => record?.component === true || record?.notes === true;

export function moduleCss(modules: ModuleRecords, file: string): Set<string> {
  const css = new Set<string>();
  const seen = new Set<string>();
  const collect = (current: string): void => {
    if (seen.has(current)) return;
    seen.add(current);
    for (const imported of modules.get(current)?.imports ?? []) {
      if (imported.kind === "css") css.add(imported.file);
      else if (modules.get(imported.file)?.component === false) collect(imported.file);
    }
  };
  collect(file);
  return css;
}

export function planCss(
  modules: ModuleRecords,
  routes: readonly Route[],
  rootLayout: string | undefined,
  css: ResolvedConfig["css"],
): CssPlan {
  const order = cssOrder(modules, routes, rootLayout);
  const rank = new Map(order.map((file, index) => [file, index]));
  const sorted = (files: Iterable<string>): string[] =>
    [...new Set(files)].sort((a, b) => (rank.get(a) ?? 0) - (rank.get(b) ?? 0));
  const compare = (a: readonly string[], b: readonly string[]): number => {
    for (let i = 0; i < Math.min(a.length, b.length); i += 1) {
      const d = (rank.get(a[i] ?? "") ?? 0) - (rank.get(b[i] ?? "") ?? 0);
      if (d !== 0) return d;
    }
    return a.length - b.length;
  };
  const unique = (lists: readonly (readonly string[])[]): (readonly string[])[] => {
    const byKey = new Map<string, readonly string[]>();
    for (const list of lists) if (list.length > 0) byKey.set(list.join("\n"), list);
    return [...byKey.values()].sort(compare);
  };
  const layoutFiles = new Set(routes.flatMap((route) => route.layouts));
  const chainCss = (route: Route): string[] =>
    sorted(route.layouts.flatMap((layout) => [...moduleCss(modules, layout)]));
  const ownCss = (file: string): string[] => sorted(moduleCss(modules, file));

  if (css === "site") {
    const all = unique([order]);
    return {
      order,
      entries: all,
      entriesFor: (route) => (route.kind === "file" ? [] : all),
      entryOf: () => order,
    };
  }

  const html = routes.filter((route) => route.kind !== "file");
  const chains = unique(html.map(chainCss));
  const ownLists = [
    ...html.map((route) => ownCss(route.file)),
    ...[...modules].filter(([file, record]) => bringsCss(record) && !layoutFiles.has(file)).map(([file]) => ownCss(file)),
  ];
  const without = (chain: readonly string[], list: readonly string[]): string[] => {
    const linked = new Set(chain);
    return list.filter((file) => !linked.has(file));
  };
  const linkedWith = (chain: readonly string[], lists: readonly (readonly string[])[]): (readonly string[])[] => {
    const own = unique(lists.map((list) => without(chain, list)));
    return chain.length > 0 ? [chain, ...own] : own;
  };
  return {
    order,
    entries: unique([...chains, ...[[], ...chains].flatMap((chain) => linkedWith(chain, ownLists))]),
    entriesFor(route, used) {
      if (route.kind === "file") return [];
      const own = [route.file, ...used].filter((file) => !layoutFiles.has(file));
      return linkedWith(chainCss(route), own.map(ownCss));
    },
    entryOf: ownCss,
  };
}

type CssContext = BuildContext<{ metafile: true; write: false }>;

export interface CssGraph {
  rebuild(routes: readonly Route[], modules: ModuleRecords): Promise<CssBuild>;
  close(): Promise<void>;
}

export async function buildCss(
  config: ResolvedConfig,
  root: string,
  routes: readonly Route[],
  modules: ModuleRecords,
): Promise<CssBuild> {
  const graph = createCssGraph(config, root);
  try {
    return await graph.rebuild(routes, modules);
  } finally {
    await graph.close();
  }
}

export function createCssGraph(config: ResolvedConfig, root: string): CssGraph {
  const absRoot = resolve(root);
  const outdir = join(absRoot, config.outDir);
  let current: { key: string; context: CssContext } | undefined;
  let last: Promise<unknown> = Promise.resolve();

  const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
    const next = last.then(work);
    last = next.catch(() => undefined);
    return next;
  };

  const optionsFor = (entries: CssPlan["entries"], indexes: readonly number[]) => ({
    absWorkingDir: absRoot,
    entryPoints: indexes.map((index) => ({
      in: cssEntryPath(index),
      out: `${config.assetsDir}/${basename(entries[index]?.[0] ?? "site", ".css")}`,
    })),
    bundle: true,
    minify: true,
    write: false as const,
    metafile: true as const,
    outdir,
    entryNames: "[dir]/[name]-[hash]",
    assetNames: `${config.assetsDir}/[name]-[hash]`,
    ...(config.library === undefined ? { publicPath: publicPath(config.base) } : {}),
    loader: assetLoaders,
    logLevel: "silent" as const,
    plugins: [statoPlugin({ mode: "css", root: absRoot, entries }), ...config.esbuildPlugins.map(withoutMarks)],
  });

  const outputsOf = (outputs: Record<string, { entryPoint?: string }>): Map<number, string> => {
    const byEntry = new Map<number, string>();
    for (const [path, output] of Object.entries(outputs)) {
      const entry = output.entryPoint;
      if (entry !== undefined) byEntry.set(Number(entry.slice(entry.lastIndexOf("/") + 1)), toRootPath(outdir, resolve(absRoot, path)));
    }
    return byEntry;
  };

  const close = async (): Promise<void> => {
    const open = current;
    current = undefined;
    await open?.context.dispose();
  };

  const rebuild = async (routes: readonly Route[], modules: ModuleRecords): Promise<CssBuild> => {
    const plan = planCss(modules, routes, rootLayoutOf(config, absRoot, routes), config.css);
    const { entries } = plan;
    const urls = new Map<string, string>();
    const inputs = new Set<string>(plan.order);
    const assets = new Map<string, readonly string[]>();
    let files: OutputAsset[] = [];
    if (entries.length > 0) {
      const key = JSON.stringify(entries);
      if (current?.key !== key) {
        await close();
        current = { key, context: await context(optionsFor(entries, entries.map((_, index) => index))) };
      }
      const result = await current.context.rebuild();
      for (const input of Object.keys(result.metafile.inputs)) inputs.add(input);
      files = result.outputFiles
        .map((output) => ({ path: toRootPath(outdir, output.path), contents: output.contents }))
        .sort((a, b) => byCodeUnit(a.path, b.path));
      const written = new Set(files.map((file) => file.path));
      const paths = outputsOf(result.metafile.outputs);
      for (const [path, { imports }] of Object.entries(result.metafile.outputs)) {
        const rooted = (output: string): string => toRootPath(outdir, resolve(absRoot, output));
        assets.set(rooted(path), imports.filter(({ external }) => external !== true).map((used) => rooted(used.path)).sort());
      }
      for (const [index, list] of entries.entries()) {
        let path = paths.get(index);
        if (path === undefined) path = outputsOf((await build(optionsFor(entries, [index]))).metafile.outputs).get(index);
        if (path === undefined || !written.has(path)) {
          throw new Error(`The CSS build wrote no stylesheet for the entry ${list.join(", ")}.`);
        }
        urls.set(list.join("\n"), publicPath(config.base) + path);
      }
    }
    return {
      order: plan.order,
      inputs,
      urls,
      files,
      assets,
      stylesheetOf: (file) => urls.get(plan.entryOf(file).join("\n")),
      stylesheets(route, used) {
        const linked = plan.entriesFor(route, used).map((list) => {
          const url = urls.get(list.join("\n"));
          if (url === undefined) throw new Error(`The CSS build has no stylesheet for the entry ${list.join(", ")}.`);
          return url;
        });
        return [...new Set(linked)];
      },
    };
  };

  return { rebuild: (routes, modules) => inTurn(() => rebuild(routes, modules)), close: () => inTurn(close) };
}
