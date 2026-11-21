import { basename, join, resolve } from "node:path";
import { build } from "esbuild";
import {
  assetLoaders,
  cssEntryPath,
  type ModuleRecord,
  type OutputAsset,
  publicPath,
  statoPlugin,
  toRootPath,
} from "../compiler/plugin.ts";
import type { ResolvedConfig } from "../config/define.ts";
import type { Route } from "../router/routes.ts";
import { rootLayoutOf } from "./server-graph.ts";

export type ModuleRecords = ReadonlyMap<string, ModuleRecord>;

export interface CssPlan {
  order: readonly string[];
  entries: readonly (readonly string[])[];
  entriesFor(route: Route, used: readonly string[]): readonly (readonly string[])[];
}

export interface CssBuild {
  order: readonly string[];
  files: readonly OutputAsset[];
  stylesheets(route: Route, used: readonly string[]): readonly string[];
}

const byCodeUnit = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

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
  for (const file of [...starts].sort(byCodeUnit)) visit(file);
  return order;
}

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
    };
  }

  const html = routes.filter((route) => route.kind !== "file");
  const chains = unique(html.map(chainCss));
  const ownLists = [
    ...html.map((route) => ownCss(route.file)),
    ...[...modules].filter(([file, record]) => record.component && !layoutFiles.has(file)).map(([file]) => ownCss(file)),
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
  };
}

export async function buildCss(
  config: ResolvedConfig,
  root: string,
  routes: readonly Route[],
  modules: ModuleRecords,
): Promise<CssBuild> {
  const absRoot = resolve(root);
  const plan = planCss(modules, routes, rootLayoutOf(config, absRoot, routes), config.css);
  const urls = new Map<string, string>();
  let files: OutputAsset[] = [];
  if (plan.entries.length > 0) {
    const outdir = join(absRoot, config.outDir);
    const run = (indexes: readonly number[]) =>
      build({
        absWorkingDir: absRoot,
        entryPoints: indexes.map((index) => ({
          in: cssEntryPath(index),
          out: `${config.assetsDir}/${basename(plan.entries[index]?.[0] ?? "site", ".css")}`,
        })),
        bundle: true,
        minify: true,
        write: false,
        metafile: true,
        outdir,
        entryNames: "[dir]/[name]-[hash]",
        assetNames: `${config.assetsDir}/[name]-[hash]`,
        publicPath: publicPath(config.base),
        loader: assetLoaders,
        logLevel: "silent",
        plugins: [statoPlugin({ mode: "css", root: absRoot, entries: plan.entries }), ...config.esbuildPlugins],
      });
    const outputsOf = (outputs: Record<string, { entryPoint?: string }>): Map<number, string> => {
      const byEntry = new Map<number, string>();
      for (const [path, output] of Object.entries(outputs)) {
        const entry = output.entryPoint;
        if (entry !== undefined) byEntry.set(Number(entry.slice(entry.lastIndexOf("/") + 1)), toRootPath(outdir, resolve(absRoot, path)));
      }
      return byEntry;
    };
    const result = await run(plan.entries.map((_, index) => index));
    files = result.outputFiles
      .map((output) => ({ path: toRootPath(outdir, output.path), contents: output.contents }))
      .sort((a, b) => byCodeUnit(a.path, b.path));
    const written = new Set(files.map((file) => file.path));
    const paths = outputsOf(result.metafile.outputs);
    for (const [index, list] of plan.entries.entries()) {
      let path = paths.get(index);
      if (path === undefined) path = outputsOf((await run([index])).metafile.outputs).get(index);
      if (path === undefined || !written.has(path)) {
        throw new Error(`The CSS build wrote no stylesheet for the entry ${list.join(", ")}.`);
      }
      urls.set(list.join("\n"), publicPath(config.base) + path);
    }
  }
  return {
    order: plan.order,
    files,
    stylesheets(route, used) {
      const linked = plan.entriesFor(route, used).map((list) => {
        const url = urls.get(list.join("\n"));
        if (url === undefined) throw new Error(`The CSS build has no stylesheet for the entry ${list.join(", ")}.`);
        return url;
      });
      return [...new Set(linked)];
    },
  };
}
