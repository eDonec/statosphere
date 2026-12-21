import { realpathSync, statSync } from "node:fs";
import { createRequire, isBuiltin } from "node:module";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { build as esbuild, type Loader, type Plugin, type PluginBuild } from "esbuild";
import type { Route } from "../router/routes.ts";
import { isNodeModule, nodeImport } from "./analyse/captures.ts";
import { type Analysis, analyse } from "./analyse/index.ts";
import type { Diagnostic } from "./diagnostics/index.ts";
import { emitClient } from "./emit-client/index.ts";
import { emitServer } from "./emit-server/index.ts";
import { holdsComponent, importSpecifierAt, importStatementOf, runtimeImports } from "./ts/nodes.ts";
import type { Queries } from "./ts/queries.ts";
import type { Session } from "./ts/session.ts";

export const assetExtensions: readonly string[] = [
  ".svg",
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".avif",
  ".ico",
  ".woff",
  ".woff2",
  ".ttf",
  ".otf",
  ".mp4",
  ".webm",
  ".mp3",
  ".pdf",
];

export const assetLoaders: Readonly<Record<string, Loader>> = Object.fromEntries(
  assetExtensions.map((extension) => [extension, "file"]),
);

const assetFilter = new RegExp(`\\.(${assetExtensions.map((e) => e.slice(1)).join("|")})$`, "i");
const cssFilter = /\.css$/;
const siteModuleFilter = /\.[cm]?tsx?$/;
export const renderEntryPath = "stato:render-entry";
const cssEntryPrefix = "css/";

export type ModuleImport = { kind: "css"; file: string } | { kind: "module"; file: string };

export interface ModuleRecord {
  component: boolean;
  imports: readonly ModuleImport[];
}

export interface OutputAsset {
  path: string;
  contents: Uint8Array;
}

export interface ServerRecord {
  modules: Map<string, ModuleRecord>;
  assets: Map<string, Uint8Array>;
  diagnostics: Diagnostic[];
}

export interface ServerPluginOptions {
  mode: "server";
  root: string;
  srcDir: string;
  routes: readonly Route[];
  rootLayout: string | undefined;
  session: Session;
  queries: Queries;
  base: string;
  assetsDir: string;
  resolveDirectly: boolean;
  record: ServerRecord;
  models: Map<string, Analysis>;
  ids: ReadonlyMap<string, string>;
}

export interface LiveComponent {
  id: string;
  file: string;
  name: string;
}

export interface ClientPluginOptions {
  mode: "client";
  root: string;
  base: string;
  assetsDir: string;
  components: readonly LiveComponent[];
  models: ReadonlyMap<string, Analysis>;
  session: Session;
  diagnostics: Diagnostic[];
  assets: Map<string, Uint8Array>;
}

export interface CssPluginOptions {
  mode: "css";
  root: string;
  entries: readonly (readonly string[])[];
}

export type PluginOptions = ServerPluginOptions | CssPluginOptions | ClientPluginOptions;

export function publicPath(base: string): string {
  return base.endsWith("/") ? base : `${base}/`;
}

export function toRootPath(root: string, path: string): string {
  return relative(root, path).split(sep).join("/");
}

export function cssEntryPath(index: number): string {
  return `stato:${cssEntryPrefix}${index}`;
}

export function siblingFile(specifier: string, importer: string): string | undefined {
  if (!/^\.\.?\//.test(specifier) || /(^|\/)\.{0,2}$/.test(specifier)) return undefined;
  const base = resolve(dirname(importer), specifier);
  const file = [base, `${base}.tsx`, `${base}.ts`].find((path) => statSync(path, { throwIfNoEntry: false })?.isFile());
  return file !== undefined && realpathSync.native(file) === file ? file : undefined;
}

function isSiteModule(path: string): boolean {
  return siteModuleFilter.test(path) && !/\.d\.[cm]?ts$/.test(path) && !path.split(/[\\/]/).includes("node_modules");
}

interface Compiled {
  key: string;
  code: string;
  component: boolean;
  specifiers: readonly string[];
  clientOnly: ReadonlySet<string>;
  diagnostics: readonly Diagnostic[];
  analysis: Analysis;
}

function idsFor(ids: ReadonlyMap<string, string>, srcDir: string, path: string): string {
  const prefix = `${toRootPath(srcDir, path)}#`;
  return JSON.stringify([...ids].filter(([key]) => key.startsWith(prefix)).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

function renderEntrySource(routes: readonly Route[]): string {
  const files = [...new Set(routes.flatMap((route) => [route.file, ...route.layouts]))].sort((a, b) =>
    a < b ? -1 : a > b ? 1 : 0,
  );
  const names = new Map(files.map((file, index) => [file, `m${index}`]));
  const lines = files.map((file) => `import * as ${names.get(file)} from ${JSON.stringify(`./${file}`)};`);
  const entries = routes.map(
    (route) =>
      `  ${JSON.stringify(route.pattern)}: { module: ${names.get(route.file)}, layouts: [${route.layouts.map((l) => names.get(l)).join(", ")}] },`,
  );
  return `${lines.join("\n")}\nexport const routes = {\n${entries.join("\n")}\n};\n`;
}

function cssPath(specifier: string, importer: string): string {
  if (specifier.startsWith(".") || isAbsolute(specifier)) return resolve(dirname(importer), specifier);
  return createRequire(importer).resolve(specifier);
}

async function loadAsset(
  path: string,
  options: { root: string; assetsDir: string; base: string },
  keep: (path: string, contents: Uint8Array) => void,
): Promise<{ contents: string; loader: "js" }> {
  const result = await esbuild({
    entryPoints: [path],
    absWorkingDir: options.root,
    bundle: true,
    write: false,
    format: "esm",
    outdir: options.root,
    loader: assetLoaders,
    assetNames: `${options.assetsDir}/[name]-[hash]`,
    publicPath: publicPath(options.base),
    logLevel: "silent",
  });
  let contents = "";
  for (const output of result.outputFiles) {
    if (output.path.endsWith(".js")) contents = output.text;
    else keep(toRootPath(options.root, output.path), output.contents);
  }
  return { contents, loader: "js" };
}

function setupServer(build: PluginBuild, options: ServerPluginOptions): void {
  const { root, srcDir, record, session, queries } = options;
  const pages = new Set(options.routes.filter((r) => r.kind !== "file").map((r) => r.file));
  const cache = new Map<string, Compiled>();

  const compile = (path: string): Compiled => {
    const file = toRootPath(root, path);
    const tree = session.tree(path);
    const key = JSON.stringify([tree.text, idsFor(options.ids, srcDir, path)]);
    const previous = cache.get(file);
    if (previous !== undefined && previous.key === key) return previous;
    const pageModule = pages.has(file);
    const analysis = analyse({ file, root, srcDir, tree, session, queries, pageModule, ids: options.ids });
    const emitted = emitServer({
      file,
      sourceText: tree.text,
      tree,
      model: analysis.diagnostics.some((d) => d.severity === "error") ? undefined : analysis.model,
      pageModule,
      rootLayout: file === options.rootLayout,
    });
    const compiled: Compiled = {
      key,
      code: emitted.code,
      component: analysis.model.components.length > 0,
      specifiers: runtimeImports(tree),
      clientOnly: new Set(analysis.model.clientOnlyImports.flatMap((range) => importSpecifierAt(tree, range.start) ?? [])),
      diagnostics: [...analysis.diagnostics, ...emitted.diagnostics],
      analysis,
    };
    cache.set(file, compiled);
    return compiled;
  };

  build.onStart(() => {
    options.models.clear();
    record.modules.clear();
    record.assets.clear();
    record.diagnostics.length = 0;
  });

  build.onResolve({ filter: /^stato:render-entry$/ }, () => ({ path: "render-entry", namespace: "stato" }));
  build.onLoad({ filter: /^render-entry$/, namespace: "stato" }, () => ({
    contents: renderEntrySource(options.routes),
    resolveDir: root,
    loader: "js",
  }));

  build.onResolve({ filter: cssFilter }, (args) => {
    if (args.namespace !== "file") return undefined;
    return { path: cssPath(args.path, args.importer), sideEffects: false };
  });
  build.onLoad({ filter: cssFilter, namespace: "file" }, () => ({ contents: "", loader: "js" }));

  build.onLoad({ filter: assetFilter, namespace: "file" }, (args) =>
    loadAsset(args.path, options, (path, contents) => record.assets.set(path, contents)),
  );

  const resolveSite = async (specifier: string, importer: string): Promise<string | undefined> => {
    const sibling = options.resolveDirectly ? siblingFile(specifier, importer) : undefined;
    if (sibling !== undefined) return isSiteModule(sibling) ? sibling : undefined;
    const resolved = await build.resolve(specifier, { kind: "import-statement", importer, resolveDir: dirname(importer) });
    if (resolved.errors.length > 0 || resolved.external || resolved.namespace !== "file") return undefined;
    return isSiteModule(resolved.path) ? resolved.path : undefined;
  };

  const clientCss = async (path: string, seen: Set<string>): Promise<ModuleImport[]> => {
    if (seen.has(path)) return [];
    seen.add(path);
    const tree = session.tree(path);
    if (holdsComponent(tree)) return [];
    const found: ModuleImport[] = [];
    for (const specifier of runtimeImports(tree)) {
      if (cssFilter.test(specifier)) {
        found.push({ kind: "css", file: toRootPath(root, cssPath(specifier, path)) });
        continue;
      }
      const resolved = await resolveSite(specifier, path);
      if (resolved !== undefined) found.push(...(await clientCss(resolved, seen)));
    }
    return found;
  };

  build.onLoad({ filter: siteModuleFilter }, async (args) => {
    if (args.namespace !== "file" || !isSiteModule(args.path)) return undefined;
    const compiled = compile(args.path);
    const imports: ModuleImport[] = [];
    const seen = new Set<string>([args.path]);
    for (const specifier of compiled.specifiers) {
      if (cssFilter.test(specifier)) {
        imports.push({ kind: "css", file: toRootPath(root, cssPath(specifier, args.path)) });
        continue;
      }
      const resolved = await resolveSite(specifier, args.path);
      if (resolved === undefined) continue;
      imports.push({ kind: "module", file: toRootPath(root, resolved) });
      if (compiled.clientOnly.has(specifier)) imports.push(...(await clientCss(resolved, seen)));
    }
    const file = toRootPath(root, args.path);
    options.models.set(file, compiled.analysis);
    record.modules.set(file, { component: compiled.component, imports });
    record.diagnostics.push(...compiled.diagnostics);
    return { contents: compiled.code, loader: "ts", resolveDir: dirname(args.path) };
  });
}

export function componentEntryPath(id: string): string {
  return `stato:component/${id}`;
}

const builtinProbe = Symbol("builtin probe");

function setupClient(build: PluginBuild, options: ClientPluginOptions): void {
  const { root, models, session } = options;
  const byId = new Map(options.components.map((component) => [component.id, component]));

  build.onResolve({ filter: /.*/ }, async (args) => {
    if (args.namespace !== "file" || args.importer === "" || args.pluginData === builtinProbe) return undefined;
    if (!isNodeModule(args.path)) {
      if (!isBuiltin(args.path)) return undefined;
      const { resolveDir, kind, importer } = args;
      const found = await build.resolve(args.path, { resolveDir, kind, importer, pluginData: builtinProbe });
      if (found.errors.length === 0) return undefined;
    }
    const statement = isSiteModule(args.importer) ? importStatementOf(session.tree(args.importer), args.path) : undefined;
    const file = toRootPath(root, args.importer);
    options.diagnostics.push(nodeImport(file, statement?.getStart() ?? 0, statement?.end ?? 0, args.path));
    return { path: args.path, external: true };
  });

  build.onResolve({ filter: /^stato:component\// }, (args) => ({ path: args.path.slice("stato:".length), namespace: "stato" }));
  build.onLoad({ filter: /^component\//, namespace: "stato" }, (args) => {
    const component = byId.get(args.path.slice("component/".length));
    if (component === undefined) throw new Error(`No live component has the id in ${args.path}.`);
    const module = resolve(root, component.file).split(sep).join("/");
    return {
      contents: `export { $${component.name} as default } from ${JSON.stringify(module)};\n`,
      resolveDir: root,
      loader: "js",
    };
  });

  build.onResolve({ filter: cssFilter }, (args) => {
    if (args.namespace !== "file") return undefined;
    return { path: cssPath(args.path, args.importer), sideEffects: false };
  });
  build.onLoad({ filter: cssFilter, namespace: "file" }, () => ({ contents: "", loader: "js" }));
  build.onLoad({ filter: assetFilter, namespace: "file" }, (args) =>
    loadAsset(args.path, options, (path, contents) => options.assets.set(path, contents)),
  );

  build.onLoad({ filter: siteModuleFilter }, (args) => {
    if (args.namespace !== "file" || !isSiteModule(args.path)) return undefined;
    const model = models.get(toRootPath(root, args.path))?.model;
    if (model === undefined || !model.components.some((component) => component.live)) return undefined;
    const emitted = emitClient({ sourceText: session.tree(args.path).text, model });
    return { contents: emitted.code, loader: "ts", resolveDir: dirname(args.path) };
  });
}

function setupCss(build: PluginBuild, options: CssPluginOptions): void {
  build.onResolve({ filter: /^stato:css\/\d+$/ }, (args) => ({
    path: args.path.slice("stato:".length),
    namespace: "stato",
  }));
  build.onLoad({ filter: /^css\/\d+$/, namespace: "stato" }, (args) => {
    const files = options.entries[Number(args.path.slice(cssEntryPrefix.length))] ?? [];
    return {
      contents: files.map((file) => `@import ${JSON.stringify(`./${file}`)};\n`).join(""),
      resolveDir: options.root,
      loader: "css",
    };
  });
}

export function statoPlugin(options: PluginOptions): Plugin {
  return {
    name: "statosphere",
    setup(build) {
      if (options.mode === "server") setupServer(build, options);
      else if (options.mode === "client") setupClient(build, options);
      else setupCss(build, options);
    },
  };
}
