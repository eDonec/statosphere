import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { basename, extname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { type MessagePort, workerData } from "node:worker_threads";
import { build as esbuild, type Loader, type Plugin, transform } from "esbuild";
import { locatedErrorsOf, printed } from "../cli/commands/build.ts";
import { buildClient } from "../build/client-graph.ts";
import type { SiteInfo } from "../build/protocol.ts";
import { liveRegistry, rootLayoutOf } from "../build/server-graph.ts";
import { longerIds } from "../compiler/analyse/ids.ts";
import type { Analysis } from "../compiler/analyse/index.ts";
import type { Diagnostic } from "../compiler/diagnostics/index.ts";
import { type LiveComponent, renderEntryPath, type ServerRecord, statoPlugin, toRootPath } from "../compiler/plugin.ts";
import { inputOf } from "../compiler/plugin-modules.ts";
import { createSiteResolve } from "../compiler/site-resolve.ts";
import { withSourceMap } from "../compiler/sourcemap.ts";
import { createQueries, type Queries } from "../compiler/ts/queries.ts";
import { openSession, type Session } from "../compiler/ts/session.ts";
import { defaults } from "../config/defaults.ts";
import type { ResolvedConfig } from "../config/define.ts";
import { sourceRootOf } from "../config/library.ts";
import { configFileName, loadConfig } from "../config/load.ts";
import { discoverRoutes } from "../router/discover.ts";
import { redirectLinks } from "../router/redirects.ts";
import type { Route } from "../router/routes.ts";

export type CompilerRequest = { kind: "modules"; file: string } | { kind: "client" };

export interface CompiledModule {
  url: string;
  code: string | undefined;
  imports: ReadonlyMap<string, string>;
}

export type CompilerAnswer =
  | { ok: true; kind: "modules"; root: string; info: SiteInfo; modules: readonly CompiledModule[] }
  | { ok: true; kind: "client"; entries: ReadonlyMap<string, string>; files: ReadonlyMap<string, string> }
  | { ok: false; message: string; dead?: true };

export interface CompilerData {
  root: string;
  lock: SharedArrayBuffer;
  port: MessagePort;
}

interface Site {
  config: ResolvedConfig;
  routes: readonly Route[];
  session: Session;
  queries: Queries;
  info: SiteInfo;
}

export const moduleScheme = "stato-module:";

// What esbuild makes of a file no plugin loads and Node does not import as it is.
const plainLoaders: Readonly<Record<string, Loader>> = { ".json": "json", ".txt": "text" };

const registryUrl = new URL(`./registry${extname(import.meta.url)}`, import.meta.url).href;

function check(root: string, diagnostics: readonly Diagnostic[]): void {
  const errors = diagnostics.filter(({ severity }) => severity === "error");
  if (errors.length > 0) throw new Error(printed(root, errors));
  if (diagnostics.length > 0) process.stderr.write(printed(root, diagnostics));
}

async function openSite(root: string): Promise<Site> {
  const found = existsSync(join(root, configFileName)) ? await loadConfig(root) : { ...defaults(), site: "" };
  const config = found.site === "" ? { ...found, site: "http://localhost" } : found;
  const pages = join(root, config.srcDir, "pages");
  const { routes, diagnostics } = config.library === undefined && existsSync(pages) ? discoverRoutes(pages, root) : { routes: [], diagnostics: [] };
  check(root, diagnostics);
  const session = openSession(join(root, "tsconfig.json"));
  const { site, base, urls, assetsDir } = config;
  return { config, routes, session, queries: createQueries(session), info: { site, base, urls, assetsDir, routes, redirects: redirectLinks(config.redirects, urls, true) } };
}

interface Loaded {
  contents: string | Uint8Array;
  loader: Loader;
}

function recording(plugin: Plugin, root: string, loaded: Map<string, Loaded>): Plugin {
  return {
    ...plugin,
    setup: (build) =>
      plugin.setup({
        ...build,
        onLoad(options, callback) {
          build.onLoad(options, async (args) => {
            const result = await callback(args);
            if (result?.contents !== undefined) {
              const key = args.namespace === "file" ? toRootPath(root, args.path) : `${args.namespace}:${args.path}`;
              loaded.set(`${key}${args.suffix}`, { contents: result.contents, loader: result.loader ?? "js" });
            }
            return result;
          });
        },
      }),
  };
}

const knownLine = ({ id, name }: LiveComponent): string =>
  `$known(${JSON.stringify(id)}, ${JSON.stringify(name)}, () => { try { return ${/^[A-Za-z_$][\w$]*$/.test(name) ? name : "undefined"}; } catch {} });`;

function createCompiler(root: string) {
  const models = new Map<string, Analysis>();
  const components = new Map<string, LiveComponent>();
  const ids = new Map<string, string>();
  let opened: Promise<Site> | undefined;

  const siteOf = (): Promise<Site> => {
    opened ??= openSite(root);
    return opened;
  };

  const bundle = async (site: Site, file: string) => {
    const { config, routes, session, queries } = site;
    const srcDir = sourceRootOf(config, root);
    const record: ServerRecord = { modules: new Map(), codes: new Map(), ranges: new Map(), assets: new Map(), behaviours: new Set(), diagnostics: [] };
    const found = new Map<string, Analysis>();
    const loaded = new Map<string, Loaded>();
    const siteResolve = createSiteResolve(config.esbuildPlugins);
    const compiler = statoPlugin({
      mode: "server",
      testing: true,
      root,
      srcDir,
      routes: [{ kind: "file", pattern: "/", file, layouts: [], params: [] }],
      pages: routes.filter(({ kind }) => kind !== "file").map((route) => route.file),
      rootLayout: rootLayoutOf(config, root, routes),
      session,
      queries,
      base: config.base,
      assetsDir: config.assetsDir,
      siteResolve,
      record,
      models: found,
      ids,
    });
    const built = await esbuild({
      absWorkingDir: root,
      entryPoints: [renderEntryPath],
      bundle: true,
      format: "esm",
      platform: "node",
      target: "node22",
      packages: "external",
      define: { $dev: "false" },
      outdir: root,
      write: false,
      metafile: true,
      logLevel: "silent",
      plugins: [compiler, ...siteResolve.plugins].map((plugin) => recording(plugin, root, loaded)),
    }).catch((error: unknown) => {
      check(root, record.diagnostics);
      throw error;
    });
    const { metafile } = built;
    check(root, record.diagnostics);
    const live = liveRegistry({ models: found, behaviours: record.behaviours, root, srcDir, ids });
    return { metafile, record, found, loaded, live };
  };

  const urlOf = (input: string): string => (/^[a-z][\w-]+:/i.test(input) ? moduleScheme + encodeURIComponent(input) : pathToFileURL(resolve(root, input)).href);

  const modules = async (path: string): Promise<CompilerAnswer> => {
    const site = await siteOf();
    const file = toRootPath(root, path);
    let built = await bundle(site, file);
    const five = longerIds(built.live);
    if (five.size > 0) {
      for (const [key, id] of five) ids.set(key, id);
      built = await bundle(site, file);
    }
    const { metafile, record, found, loaded, live } = built;
    for (const [name, analysis] of found) models.set(name, analysis);
    for (const { key: _key, ...component } of live) components.set(component.id, component);

    const written = new Map([...found].flatMap(([name, analysis]) => (analysis.written === undefined ? [] : [[inputOf(root, analysis.written.address), name]])));
    const codeOf = async (input: string): Promise<string | undefined> => {
      const loader = plainLoaders[extname(input)];
      const own = loaded.get(input) ?? (loader === undefined ? undefined : { contents: await readFile(resolve(root, input)), loader });
      if (own === undefined) return undefined;
      const file = written.get(input) ?? input;
      const { source } = found.get(file) ?? {};
      const code = record.codes.get(file);
      const known = live.filter((component) => component.file === file && component.behaviour !== true);
      const registered = known.length === 0 ? "" : `import { registerComponent as $known } from ${JSON.stringify(registryUrl)}; ${known.map(knownLine).join(" ")} `;
      const contents = source === undefined || code === undefined ? own.contents : withSourceMap(basename(input), source, code, record.ranges.get(file) ?? []);
      const made = await transform(contents, { loader: own.loader, format: "esm", target: "node22", define: { $dev: "false" }, sourcemap: "inline", sourcefile: basename(input) });
      return registered + made.code;
    };

    const inputs = Object.entries(metafile.inputs).filter(([input]) => input !== renderEntryPath);
    const answered = await Promise.all(
      inputs.map(async ([input, { imports }]): Promise<CompiledModule> => ({
        url: urlOf(input),
        code: await codeOf(input),
        imports: new Map(imports.flatMap(({ original, path: to, external }): [string, string][] => (original === undefined || external === true ? [] : [[original, urlOf(to)]]))),
      })),
    );
    return { ok: true, kind: "modules", root, info: site.info, modules: answered };
  };

  const client = async (): Promise<CompilerAnswer> => {
    const { config, session } = await siteOf();
    const { chunks, files, diagnostics } = await buildClient({ config, root, session, components: [...components.values()], models });
    check(root, diagnostics);
    const texts = files.filter(({ path }) => path.endsWith(".js")).map(({ path, contents }): [string, string] => [`/${path}`, Buffer.from(contents).toString("utf8")]);
    const prefix = config.base.endsWith("/") ? config.base : `${config.base}/`;
    return { ok: true, kind: "client", entries: new Map([...chunks].map(([id, url]) => [id, `/${url.slice(prefix.length)}`])), files: new Map(texts) };
  };

  return (request: CompilerRequest): Promise<CompilerAnswer> => (request.kind === "modules" ? modules(request.file) : client());
}

function messageOf(error: unknown): string {
  const located = locatedErrorsOf(error);
  if (located.length > 0) return located.join("\n\n");
  return error instanceof Error ? error.message : String(error);
}

const { root, lock, port } = workerData as CompilerData;
const flag = new Int32Array(lock);
const answer = createCompiler(root);
const reply = (result: CompilerAnswer): void => {
  port.postMessage(result);
  Atomics.store(flag, 0, 1);
  Atomics.notify(flag, 0);
};
const stopped = (error: unknown): void => {
  reply({ ok: false, message: messageOf(error), dead: true });
  process.removeAllListeners("exit");
  process.exit(1);
};
process.on("uncaughtException", stopped);
process.on("unhandledRejection", stopped);
process.on("exit", (code) => reply({ ok: false, message: `The compiler of statosphere/register stopped with exit code ${code}. Something it loads, such as stato.config.ts or a plugin, may have ended the process.`, dead: true }));
port.on("message", async (request: CompilerRequest) => {
  reply(await answer(request).catch((error: unknown): CompilerAnswer => ({ ok: false, message: messageOf(error) })));
});
