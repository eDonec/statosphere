import { createRequire } from "node:module";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { build as esbuild, type Loader, type Plugin, type PluginBuild } from "esbuild";
import type { Route } from "../router/routes.ts";
import type { Diagnostic } from "./diagnostics/index.ts";
import { emitServer } from "./emit-server/index.ts";
import { isComponentFunction, runtimeImports, type SourceFile, walk } from "./ts/nodes.ts";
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
  routes: readonly Route[];
  rootLayout: string | undefined;
  session: Session;
  base: string;
  assetsDir: string;
  record: ServerRecord;
}

export interface CssPluginOptions {
  mode: "css";
  root: string;
  entries: readonly (readonly string[])[];
}

export type PluginOptions = ServerPluginOptions | CssPluginOptions;

export function publicPath(base: string): string {
  return base.endsWith("/") ? base : `${base}/`;
}

export function toRootPath(root: string, path: string): string {
  return relative(root, path).split(sep).join("/");
}

export function cssEntryPath(index: number): string {
  return `stato:${cssEntryPrefix}${index}`;
}

function isSiteModule(path: string): boolean {
  return siteModuleFilter.test(path) && !/\.d\.[cm]?ts$/.test(path) && !path.split(/[\\/]/).includes("node_modules");
}

interface Compiled {
  text: string;
  code: string;
  component: boolean;
  specifiers: readonly string[];
  diagnostics: readonly Diagnostic[];
}

function hasComponent(tree: SourceFile, pageModule: boolean): boolean {
  let found = false;
  walk(tree, (node) => {
    if (found) return false;
    if (isComponentFunction(node, { pageModule })) found = true;
    return undefined;
  });
  return found;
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

function setupServer(build: PluginBuild, options: ServerPluginOptions): void {
  const { root, record, session } = options;
  const pages = new Set(options.routes.filter((r) => r.kind !== "file").map((r) => r.file));
  const cache = new Map<string, Compiled>();

  const compile = (path: string): Compiled => {
    const file = toRootPath(root, path);
    const tree = session.tree(path);
    const previous = cache.get(file);
    if (previous !== undefined && previous.text === tree.text) return previous;
    const pageModule = pages.has(file);
    const emitted = emitServer({
      file,
      sourceText: tree.text,
      tree,
      pageModule,
      rootLayout: file === options.rootLayout,
    });
    const compiled: Compiled = {
      text: tree.text,
      code: emitted.code,
      component: hasComponent(tree, pageModule),
      specifiers: runtimeImports(tree),
      diagnostics: emitted.diagnostics,
    };
    cache.set(file, compiled);
    return compiled;
  };

  build.onStart(() => {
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

  build.onLoad({ filter: assetFilter, namespace: "file" }, async (args) => {
    const result = await esbuild({
      entryPoints: [args.path],
      absWorkingDir: root,
      bundle: true,
      write: false,
      format: "esm",
      outdir: root,
      loader: assetLoaders,
      assetNames: `${options.assetsDir}/[name]-[hash]`,
      publicPath: publicPath(options.base),
      logLevel: "silent",
    });
    let contents = "";
    for (const output of result.outputFiles) {
      if (output.path.endsWith(".js")) contents = output.text;
      else record.assets.set(toRootPath(root, output.path), output.contents);
    }
    return { contents, loader: "js" };
  });

  build.onLoad({ filter: siteModuleFilter }, async (args) => {
    if (args.namespace !== "file" || !isSiteModule(args.path)) return undefined;
    const compiled = compile(args.path);
    const imports: ModuleImport[] = [];
    for (const specifier of compiled.specifiers) {
      if (cssFilter.test(specifier)) {
        imports.push({ kind: "css", file: toRootPath(root, cssPath(specifier, args.path)) });
        continue;
      }
      const resolved = await build.resolve(specifier, {
        kind: "import-statement",
        importer: args.path,
        resolveDir: dirname(args.path),
      });
      if (resolved.errors.length > 0 || resolved.external || resolved.namespace !== "file") continue;
      if (!isSiteModule(resolved.path)) continue;
      imports.push({ kind: "module", file: toRootPath(root, resolved.path) });
    }
    const file = toRootPath(root, args.path);
    record.modules.set(file, { component: compiled.component, imports });
    record.diagnostics.push(...compiled.diagnostics);
    return { contents: compiled.code, loader: "ts", resolveDir: dirname(args.path) };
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
      else setupCss(build, options);
    },
  };
}
