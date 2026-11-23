import { basename, extname, resolve } from "node:path";
import { build as esbuild, type Metafile } from "esbuild";
import type { Analysis } from "../compiler/analyse/index.ts";
import type { Diagnostic } from "../compiler/diagnostics/index.ts";
import {
  componentEntryPath,
  type LiveComponent,
  type OutputAsset,
  publicPath,
  statoPlugin,
  toRootPath,
} from "../compiler/plugin.ts";
import type { Session } from "../compiler/ts/session.ts";
import type { ResolvedConfig } from "../config/define.ts";

export interface ClientBuild {
  chunks: ReadonlyMap<string, string>;
  imports: ReadonlyMap<string, readonly string[]>;
  sizes: ReadonlyMap<string, number>;
  files: readonly OutputAsset[];
  diagnostics: readonly Diagnostic[];
}

const byCodeUnit = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

function chunkName(file: string): string {
  return basename(file, extname(file))
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "_");
}

function entryName(component: LiveComponent, all: readonly LiveComponent[]): string {
  const name = chunkName(component.file);
  const shared = all.filter((other) => other.file === component.file).length > 1;
  return shared ? `${name}_${component.name.toLowerCase()}` : name;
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

export async function buildClient(options: {
  config: ResolvedConfig;
  root: string;
  session: Session;
  components: readonly LiveComponent[];
  models: ReadonlyMap<string, Analysis>;
}): Promise<ClientBuild> {
  const { config, components } = options;
  const root = resolve(options.root);
  const diagnostics: Diagnostic[] = [];
  const result = await esbuild({
    absWorkingDir: root,
    entryPoints: components.map((component) => ({
      in: componentEntryPath(component.id),
      out: `${config.assetsDir}/${entryName(component, components)}`,
    })),
    bundle: true,
    format: "esm",
    splitting: true,
    minify: true,
    platform: "browser",
    target: config.target,
    define: { $dev: "false" },
    write: false,
    metafile: true,
    outdir: root,
    entryNames: "[dir]/[name]-[hash]",
    chunkNames: `${config.assetsDir}/[name]-[hash]`,
    logLevel: "silent",
    plugins: [
      statoPlugin({
        mode: "client",
        root,
        base: config.base,
        assetsDir: config.assetsDir,
        components,
        models: options.models,
        session: options.session,
        diagnostics,
      }),
      ...config.esbuildPlugins,
    ],
  });
  const prefix = publicPath(config.base);
  const url = (output: string): string => prefix + output;
  const files = result.outputFiles
    .map((output) => ({ path: toRootPath(root, output.path), contents: output.contents }))
    .sort((a, b) => byCodeUnit(a.path, b.path));
  const chunks = new Map<string, string>();
  const imports = new Map<string, readonly string[]>();
  for (const [output, meta] of Object.entries(result.metafile.outputs).sort(([a], [b]) => byCodeUnit(a, b))) {
    imports.set(url(output), staticImports(result.metafile, output).map(url).sort(byCodeUnit));
    const id = meta.entryPoint?.startsWith("stato:component/") ? meta.entryPoint.slice("stato:component/".length) : undefined;
    if (id !== undefined) chunks.set(id, url(output));
  }
  return {
    chunks,
    imports,
    sizes: new Map(files.map((file) => [url(file.path), file.contents.byteLength])),
    files,
    diagnostics: diagnostics.sort((a, b) => byCodeUnit(a.file, b.file) || a.start - b.start || byCodeUnit(a.message, b.message)),
  };
}
