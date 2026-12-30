import { basename, extname, resolve } from "node:path";
import { createHash } from "node:crypto";
import { type BuildContext, context, type Metafile } from "esbuild";
import type { Analysis } from "../compiler/analyse/index.ts";
import type { Diagnostic } from "../compiler/diagnostics/index.ts";
import {
  componentEntryPath,
  frameEntryPath,
  type LiveComponent,
  type OutputAsset,
  publicPath,
  statoPlugin,
  toRootPath,
  variantSuffix,
} from "../compiler/plugin.ts";
import { markWritten } from "../compiler/plugin-modules.ts";
import { createSiteResolve, type SiteResolve } from "../compiler/site-resolve.ts";
import { createQueries } from "../compiler/ts/queries.ts";
import type { Session } from "../compiler/ts/session.ts";
import type { ResolvedConfig } from "../config/define.ts";
import { sourceRootOf } from "../config/library.ts";
import { byCodeUnit } from "../router/routes.ts";

export interface ClientBuild {
  // The script of a component with those of the chunks it loads at once, where the names of the source are kept.
  sources: ReadonlyMap<string, string>;
  codes: ReadonlyMap<string, string>;
  inputs: ReadonlySet<string>;
  // The modules that the script of a component holds, with those of the chunks it loads at once.
  holds: ReadonlyMap<string, ReadonlySet<string>>;
  watched: ReturnType<SiteResolve["watched"]>;
  chunks: ReadonlyMap<string, string>;
  // The name that the chunk of a component exports it by, where that is not `default`.
  names: ReadonlyMap<string, string>;
  frame: string | undefined;
  imports: ReadonlyMap<string, readonly string[]>;
  later: ReadonlyMap<string, readonly string[]>;
  files: readonly OutputAsset[];
  diagnostics: readonly Diagnostic[];
}

function chunkName(file: string): string {
  return basename(file, extname(file))
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "_");
}

function entryName(component: LiveComponent, all: readonly LiveComponent[]): string {
  const name = chunkName(component.file);
  if (component.behaviour === true) {
    return all.some((other) => other !== component && chunkName(other.file) === name) ? `${name}_${component.id.toLowerCase()}` : name;
  }
  const shared = all.filter((other) => other.file === component.file).length > 1;
  return shared ? `${name}_${component.name.toLowerCase().replace(/\$\$\d+$/, "")}` : name;
}

function staticImports(metafile: Metafile, from: string): string[] {
  const seen = new Set<string>();
  const queue = [...(metafile.outputs[from]?.imports ?? [])];
  for (let next = queue.pop(); next !== undefined; next = queue.pop()) {
    if (next.kind !== "import-statement" || next.external === true || seen.has(next.path)) continue;
    seen.add(next.path);
    queue.push(...(metafile.outputs[next.path]?.imports ?? []));
  }
  return [...seen];
}

function laterFiles(metafile: Metafile, from: string, assets: ReadonlyMap<string, string>): string[] {
  const reached = new Set([from]);
  const found = new Set<string>();
  for (const path of reached) {
    const output = metafile.outputs[path];
    for (const used of output?.imports ?? []) if (used.external !== true) reached.add(used.path);
    for (const [input, { bytesInOutput }] of Object.entries(output?.inputs ?? {})) {
      const asset = bytesInOutput > 0 ? assets.get(input) : undefined;
      if (asset !== undefined) found.add(asset);
    }
  }
  const eager = new Set([from, ...staticImports(metafile, from)]);
  return [...found, ...[...reached].filter((path) => !eager.has(path))].sort();
}

const bareImport = (file: string): RegExp => new RegExp(`^((?:import[^;"]*"[^"]*";)*)import"\\./${file.replaceAll(/[.$]/g, "\\$&")}";`);

// Leaves out an import that names nothing, of a chunk with the helpers of esbuild alone, which do nothing by themselves.
function withoutIdle(metafile: Metafile, output: string, text: string): string {
  const meta = metafile.outputs[output];
  if (meta === undefined) return text;
  let left = text;
  meta.imports = meta.imports.filter(({ kind, path }) => {
    if (kind !== "import-statement" || Object.keys(metafile.outputs[path]?.inputs ?? { path }).length > 0) return true;
    const shorter = left.replace(bareImport(path.slice(path.lastIndexOf("/") + 1)), "$1");
    if (shorter === left) return true;
    left = shorter;
    return false;
  });
  return left;
}

const naming = /^import\{([\w$]+)(?: as ([\w$]+))?\}from"\.\/([^"]+)";((?:import"\.\/[^"]+";)*)export\{([\w$]+) as default\};\s*(?:\/\/# sourceMappingURL=\S*\s*)?$/;

// The chunk and the name that an entry only passes on, unless it also starts a chunk that this one does not reach. A chunk with no input holds the helpers of esbuild alone, which do nothing by themselves.
function passedOn(metafile: Metafile, output: string, text: string): { chunk: string; name: string } | undefined {
  const [, name, local = name, file, others = "", exported] = naming.exec(text) ?? [];
  if (name === undefined || file === undefined || local !== exported) return undefined;
  const folder = output.slice(0, output.lastIndexOf("/") + 1);
  const chunk = folder + file;
  const reached = new Set([chunk, ...staticImports(metafile, chunk)]);
  return [...others.matchAll(/"\.\/([^"]+)"/g)].every(([, other]) => reached.has(folder + other) || Object.keys(metafile.outputs[folder + other]?.inputs ?? {}).length === 0) ? { chunk, name } : undefined;
}

const hashedImport = /((?:\bfrom|\bimport)\s*"\.\/[^"\n]*)-[A-Z0-9]{8}\.js"/g;

function codeOf(text: string): string {
  return text.replace(/\n\/\/# sourceMappingURL=\S*\s*$/, "").replace(hashedImport, '$1.js"');
}

export interface ClientGraphOptions {
  config: ResolvedConfig;
  root: string;
  session: Session;
  sourceMaps?: boolean;
  devUrl?: string;
  library?: boolean;
  mount?: boolean;
  // Whether the script keeps the names of the source.
  named?: boolean;
}

export interface ClientGraphInput {
  components: readonly LiveComponent[];
  models: ReadonlyMap<string, Analysis>;
  split?: ReadonlySet<string>;
  // Whether an entry that only names an export of a chunk is left out, for a build that writes the pages itself.
  direct?: boolean;
}

export interface ClientGraph {
  rebuild(input: ClientGraphInput): Promise<ClientBuild>;
  close(): Promise<void>;
}

type ClientContext = BuildContext<{ metafile: true; write: false }>;

export async function buildClient(options: ClientGraphOptions & ClientGraphInput): Promise<ClientBuild> {
  const graph = createClientGraph(options);
  try {
    return await graph.rebuild(options);
  } finally {
    await graph.close();
  }
}

export function createClientGraph(options: ClientGraphOptions): ClientGraph {
  const { config } = options;
  const root = resolve(options.root);
  const diagnostics: Diagnostic[] = [];
  const assets = new Map<string, Uint8Array>();
  const assetsBySource = new Map<string, string>();
  let models: ReadonlyMap<string, Analysis> = new Map();
  let split: ReadonlySet<string> = new Set();
  let current: { key: string; context: ClientContext; siteResolve: SiteResolve } | undefined;
  const dev = options.devUrl !== undefined;
  const mount = options.mount === true;
  const named = dev || options.named === true;
  const queries = createQueries(options.session);

  const open = (components: readonly LiveComponent[], siteResolve: SiteResolve): Promise<ClientContext> =>
    context({
      absWorkingDir: root,
      entryPoints: [
        ...components.map((component) => ({
          in: componentEntryPath(component),
          out: `${config.assetsDir}/${entryName(component, components)}${mount ? ".mount" : ""}`,
        })),
        ...(mount ? [{ in: frameEntryPath, out: `${config.assetsDir}/frame.mount` }] : []),
      ],
      bundle: true,
      format: "esm",
      splitting: !(named && options.library === true),
      minify: !named,
      ...(options.sourceMaps === true ? { sourcemap: "linked" as const } : {}),
      platform: "browser",
      target: config.target,
      define: { $dev: String(dev) },
      write: false,
      metafile: true,
      outdir: root,
      entryNames: "[dir]/[name]-[hash]",
      chunkNames: `${config.assetsDir}/[name]${mount ? ".mount" : ""}-[hash]`,
      logLevel: "silent",
      plugins: [
        statoPlugin({
          mode: "client",
          root,
          base: config.base,
          assetsDir: config.assetsDir,
          components,
          models: () => models,
          split: () => split,
          siteResolve,
          sourceMaps: options.sourceMaps ?? false,
          ...(options.devUrl === undefined ? {} : { devUrl: options.devUrl }),
          session: options.session,
          queries,
          plainUrls: config.base === "/" && config.urls === "directory",
          srcDir: sourceRootOf(config, root),
          library: options.library ?? false,
          removable: mount,
          diagnostics,
          assets,
          assetsBySource,
        }),
        ...siteResolve.plugins,
      ],
    });

  const close = async (): Promise<void> => {
    const open = current;
    current = undefined;
    await open?.context.dispose();
  };

  const rebuild = async (input: ClientGraphInput): Promise<ClientBuild> => {
    models = input.models;
    split = input.split ?? new Set();
    diagnostics.length = 0;
    assets.clear();
    assetsBySource.clear();
    const key = JSON.stringify(input.components);
    if (current?.key !== key) {
      await close();
      const siteResolve = createSiteResolve(config.esbuildPlugins);
      current = { key, context: await open(input.components, siteResolve), siteResolve };
    }
    const { context, siteResolve } = current;
    const result = await context.rebuild();
    const prefix = publicPath(config.base);
    const url = (output: string): string => prefix + output;
    const outputs = result.outputFiles.map((output) => {
      const path = toRootPath(root, output.path);
      const text = named || options.sourceMaps === true ? output.text : withoutIdle(result.metafile, path, output.text);
      return { path, text, contents: text === output.text ? output.contents : Buffer.from(text) };
    });
    const files = [
      ...outputs.map(({ path, contents }) => ({ path, contents })),
      ...[...assets].map(([path, contents]) => ({ path, contents })),
    ].sort((a, b) => byCodeUnit(a.path, b.path));
    const chunks = new Map<string, string>();
    const names = new Map<string, string>();
    const left = new Set<string>();
    const plain = new Map(input.direct === true ? outputs.map(({ path, text }) => [path, text]) : []);
    const holds = new Map<string, ReadonlySet<string>>();
    let frame: string | undefined;
    const codes = new Map<string, string>();
    const sources = new Map<string, string>();
    const whole = new Map(named ? outputs.map(({ path, text }) => [path, text]) : []);
    const texts = new Map(outputs.map(({ path, text }) => [path, codeOf(text)]));
    const imports = new Map<string, readonly string[]>();
    const later = new Map<string, readonly string[]>();
    for (const [output, meta] of Object.entries(result.metafile.outputs).sort(([a], [b]) => byCodeUnit(a, b))) {
      imports.set(url(output), staticImports(result.metafile, output).map(url).sort());
      later.set(url(output), laterFiles(result.metafile, output, assetsBySource).map(url));
      if (meta.entryPoint === frameEntryPath) frame = url(output);
      const id = meta.entryPoint?.startsWith("stato:component/") ? meta.entryPoint.slice("stato:component/".length) : undefined;
      if (id === undefined) continue;
      const passed = passedOn(result.metafile, output, plain.get(output) ?? "");
      chunks.set(id, url(passed?.chunk ?? output));
      if (passed !== undefined) {
        names.set(id, passed.name);
        for (const file of [output, `${output}.map`]) left.add(file);
      }
      const loaded = [output, ...staticImports(result.metafile, output)];
      holds.set(id, new Set(loaded.flatMap((path) => Object.keys(result.metafile.outputs[path]?.inputs ?? {}))));
      if (named) sources.set(id, loaded.map((path) => whole.get(path) ?? "").join("\n"));
      const parts = loaded.map((path) => texts.get(path) ?? "");
      codes.set(id, createHash("sha256").update(parts.sort().join("\0")).digest("hex").slice(0, 12));
    }
    return {
      codes,
      sources,
      watched: siteResolve.watched(),
      inputs: new Set(Object.keys(result.metafile.inputs).map((input) => input.replace(variantSuffix, ""))),
      holds,
      chunks,
      names,
      frame,
      imports,
      later,
      files: files.filter(({ path }) => !left.has(path)),
      diagnostics: markWritten(diagnostics, models).sort((a, b) => byCodeUnit(a.file, b.file) || a.start - b.start || byCodeUnit(a.message, b.message)),
    };
  };

  return { rebuild, close };
}
