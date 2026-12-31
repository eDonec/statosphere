import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { basename, dirname, join, resolve, sep } from "node:path";
import { isDeepStrictEqual } from "node:util";
import type { BuildFailure, Message } from "esbuild";
import { arrangedOn, loadsOn } from "../build/index.ts";
import { fileOf, routesAlone } from "../build/route-modules.ts";
import { changesUnrun, changesUnseen, hasUnrun, reachable, readBy } from "../build/moved-values.ts";
import { buildClient, type ClientBuild, type ClientGraph, createClientGraph } from "../build/client-graph.ts";
import { type CssBuild, type CssGraph, createCssGraph } from "../build/css-graph.ts";
import { finalisePage } from "../build/finalise.ts";
import { createModuleStore } from "../build/module-store.ts";
import { gzipBytes } from "../build/budgets.ts";
import { capturedFields, findComponent } from "../build/report.ts";
import type { Alone, SiteInfo, Usage } from "../build/protocol.ts";
import { trace } from "../build/render-pool.ts";
import { createServerGraph, rootLayoutOf, type ServerBuild, type ServerGraph } from "../build/server-graph.ts";
import type { StackMap } from "../build/stack-map.ts";
import { createModelCache, type ModelCache } from "../compiler/analyse/cache.ts";
import { listsIn } from "../compiler/analyse/rows.ts";
import { type Diagnostic, format } from "../compiler/diagnostics/index.ts";
import ss4001 from "../compiler/diagnostics/ss4001.ts";
import ss4002 from "../compiler/diagnostics/ss4002.ts";
import ss4003 from "../compiler/diagnostics/ss4003.ts";
import ss4004 from "../compiler/diagnostics/ss4004.ts";
import ss4005 from "../compiler/diagnostics/ss4005.ts";
import ss4006 from "../compiler/diagnostics/ss4006.ts";
import { layoutShell } from "../compiler/emit-server/head.ts";
import { configAbove } from "../compiler/aliases.ts";
import { type Compiled, configErrorSource, createSiblingCache, isSiteModule, isTyped, locatedText, publicPath, routeFiles, type SiblingCache, syntaxErrorSource, toRootPath } from "../compiler/plugin.ts";
import { markWritten } from "../compiler/plugin-modules.ts";
import { sourcePackageOf } from "../compiler/source-packages.ts";
import { openSession, type Session, type SessionOptions } from "../compiler/ts/session.ts";
import type { ResolvedConfig } from "../config/define.ts";
import { configFileName, readConfig } from "../config/load.ts";
import { discoverRoutes } from "../router/discover.ts";
import { redirectLinks, redirectOverRoute } from "../router/redirects.ts";
import type { Route } from "../router/routes.ts";
import { classify } from "./classify.ts";
import type { DevChange, ShownError } from "./events.ts";
import { buildForm, buildId, type Explained, type PageInfo, pageComponents } from "./page.ts";
import { createRenderer, PageProblem } from "./renderer.ts";
import { createSurfaces, type Surfaces } from "./surfaces.ts";
import { type FileChanges, ignored } from "./watch.ts";

export interface DevSiteOptions {
  root: string;
  configPath?: string;
  cacheDir: string;
  session?: SessionOptions;
  log(line: string): void;
}

export interface GoodBuild {
  config: ResolvedConfig;
  routes: readonly Route[];
  shell: string;
  server: ServerBuild;
  client: ClientBuild;
  css: CssBuild;
  files: ReadonlyMap<string, Uint8Array>;
}

export type RenderedPage = { ok: true; page: string; info: PageInfo } | { ok: false; errors: readonly ShownError[] };

export interface CheckReport {
  code: string;
  component: string;
  index: number;
  values: readonly string[];
}

export interface DevSite {
  readonly id: string;
  version(): number;
  errors(): readonly ShownError[];
  build(): GoodBuild | undefined;
  settled(): Promise<void>;
  asset(path: string): Uint8Array | undefined;
  outDir(): string;
  packages(): readonly string[];
  update(changes: FileChanges): Promise<readonly DevChange[]>;
  render(route: Route, params: Readonly<Record<string, string>>, options?: { entry?: string; explain?: boolean }): Promise<RenderedPage | undefined>;
  file(route: Route, params: Readonly<Record<string, string>>): Promise<{ ok: true; body: string | Uint8Array } | { ok: false; errors: readonly ShownError[] } | undefined>;
  check(report: CheckReport): string | undefined;
  close(): Promise<void>;
}

interface Graphs {
  config: ResolvedConfig;
  configInputs: ReadonlySet<string>;
  session: Session;
  settings: Map<string, string>;
  cache: ModelCache<Compiled>;
  siblings: SiblingCache;
  surfaces: Surfaces;
  client: ClientGraph;
  css: CssGraph;
}

interface Opened extends Graphs {
  routes: readonly Route[];
  server: ServerGraph;
}

class Refused extends Error {
  readonly shown: readonly ShownError[];
  constructor(shown: readonly ShownError[]) {
    super(shown.map((error) => error.title).join("\n"));
    this.shown = shown;
  }
}

export function devPrefix(config: Pick<ResolvedConfig, "base" | "assetsDir">): string {
  return `${publicPath(config.base)}${config.assetsDir}/`;
}

export function createDevSite(options: DevSiteOptions): DevSite {
  const root = resolve(options.root);
  const renderer = createRenderer(options.log);
  const store = createModuleStore(options.cacheDir);
  const id = randomUUID();
  let opened: Opened | undefined;
  let good: GoodBuild | undefined;
  let older: ReadonlyMap<string, Uint8Array> = new Map();
  let known: ReadonlySet<string> = new Set();
  let watched: ServerBuild["watched"] = { files: new Set(), folders: new Set() };
  let errors: readonly ShownError[] = [];
  let version = 0;
  let mapStack: StackMap | undefined;
  let reload = false;
  let queue: Promise<unknown> = Promise.resolve();

  const serial = <T>(work: () => Promise<T>): Promise<T> => {
    const next = queue.then(work, work);
    queue = next.catch(() => undefined);
    return next;
  };

  const show = (diagnostic: Diagnostic): ShownError => {
    let source = "";
    try {
      source = readFileSync(join(root, diagnostic.file), "utf8");
    } catch {}
    return { title: `${diagnostic.code}  ${diagnostic.file}`, text: format(diagnostic, source) };
  };

  const showMessage = (message: Message): ShownError => {
    const { location } = message;
    if (location === null || message.pluginName === "statosphere") {
      const [title = ""] = message.text.split("\n");
      return { title: title === "" ? "The build failed" : title, text: message.text };
    }
    if (![syntaxErrorSource, configErrorSource].includes(message.pluginName) && location.file.split("/").includes("node_modules")) {
      return { title: `The plugin ${message.pluginName} failed`, text: message.text };
    }
    const text = locatedText(location, message.text);
    return { title: message.pluginName === syntaxErrorSource ? message.text : (text.split("\n")[0] ?? ""), text };
  };

  const shownOf = (error: unknown): readonly ShownError[] => {
    if (error instanceof Refused) return error.shown;
    if (error instanceof PageProblem) return [show(error.diagnostic)];
    const messages = (error as Partial<BuildFailure> | null)?.errors;
    if (Array.isArray(messages) && messages.length > 0) return messages.map(showMessage);
    if (!(error instanceof Error)) return [{ title: "Error", text: String(error) }];
    return [{ title: error.message.split("\n")[0] ?? "Error", text: error.stack ?? error.message }];
  };

  const mapped = async (error: unknown): Promise<unknown> => {
    if (error instanceof Error && error.stack !== undefined && mapStack !== undefined) error.stack = await mapStack(error.stack);
    return error;
  };

  const report = (diagnostics: readonly Diagnostic[]): void => {
    const failed = diagnostics.filter((d) => d.severity === "error");
    if (failed.length > 0) throw new Refused(failed.map(show));
    for (const warning of diagnostics) options.log(show(warning).text);
  };

  const closeOpened = async (): Promise<void> => {
    const old = opened;
    opened = undefined;
    if (old === undefined) return;
    await Promise.all([old.server.close(), old.client.close(), old.css.close()]);
    old.session.close();
  };

  const withServer = (graphs: Graphs): Opened => {
    const { config, session, cache, siblings } = graphs;
    if (config.library !== undefined) throw new Error("This config builds a library, which has no pages to serve. Use stato build --watch.");
    const { routes, diagnostics } = discoverRoutes(join(root, config.srcDir, "pages"), root);
    report(diagnostics);
    const wrong = redirectOverRoute(config.redirects, routes);
    if (wrong !== undefined) throw new Error(`Config option "redirects" ${wrong}.`);
    return { ...graphs, routes, server: createServerGraph(config, routes, session, root, { store, cache, siblings }) };
  };

  const open = async (): Promise<Opened> => {
    await closeOpened();
    const { config, inputs } = await readConfig(root, options.configPath);
    const session = openSession(join(root, "tsconfig.json"), options.session);
    const client = createClientGraph({ config, root, session, sourceMaps: true, devUrl: `${devPrefix(config)}dev.js` });
    const css = createCssGraph(config, root);
    try {
      return withServer({ config, configInputs: new Set(inputs), session, settings: new Map([[join(root, "tsconfig.json"), session.settings()]]), cache: createModelCache<Compiled>(), siblings: createSiblingCache((file) => !ignored(root, config.outDir, file)), surfaces: createSurfaces(session), client, css });
    } catch (error) {
      session.close();
      throw error;
    }
  };

  const siteInfo = ({ config, routes }: Pick<Opened, "config" | "routes">): SiteInfo => ({
    site: config.site,
    base: config.base,
    urls: config.urls,
    assetsDir: config.assetsDir,
    routes,
    redirects: redirectLinks(config.redirects, config.urls, true),
  });

  const shellOf = ({ config, routes, session }: Opened, models: ServerBuild["models"]): string => {
    const layout = rootLayoutOf(config, root, routes);
    return layout === undefined ? "" : layoutShell(session.tree(join(root, layout)), models.get(layout)?.model.tags ?? []);
  };

  const withFiles = (build: Omit<GoodBuild, "files">): GoodBuild => {
    const files = [...build.server.assets, ...build.css.files, ...build.client.files];
    return { ...build, files: new Map(files.map((file) => [file.path, file.contents])) };
  };

  const restyle = async (current: Opened, build: GoodBuild): Promise<GoodBuild> => {
    renderer.prepare(build.server);
    if (current.config.esbuildPlugins.length === 0) return build;
    const css = await current.css.rebuild(build.routes, build.server.modules);
    known = new Set([...known, ...css.inputs]);
    return withFiles({ ...build, css });
  };

  const compile = async (current: Opened): Promise<GoodBuild> => {
    const { config, routes } = current;
    const before = good?.routes === routes ? good.server.modules : undefined;
    const early = before === undefined || current.server.pluginsRan() ? undefined : current.css.rebuild(routes, before);
    early?.catch(() => undefined);
    const server = await current.server.rebuild();
    const learned = current.server.pluginsAskedAnew() || current.server.pluginsRan();
    mapStack = server.mapStack;
    watched = server.watched;
    known = new Set([...known, ...server.inputs]);
    report(server.diagnostics);
    const stale = server.entryUrl !== good?.server.entryUrl || good.routes !== routes;
    renderer.prepare(server);
    const settled = await Promise.allSettled([
      current.client.rebuild({ components: server.components, models: server.models }),
      early !== undefined && !learned && isDeepStrictEqual(before, server.modules) ? early : current.css.rebuild(routes, server.modules),
    ]);
    const [client, css] = settled;
    if (client.status === "rejected") throw client.reason;
    if (css.status === "rejected") throw css.reason;
    known = new Set([...server.inputs, ...client.value.inputs, ...css.value.inputs]);
    watched = { files: new Set([...server.watched.files, ...client.value.watched.files]), folders: new Set([...server.watched.folders, ...client.value.watched.folders]) };
    report(client.value.diagnostics);
    if (stale) await renderer.load(server, siteInfo(current));
    return withFiles({ config, routes, shell: shellOf(current, server.models), server, client: client.value, css: css.value });
  };

  const stateOf = (build: GoodBuild) => ({
    routes: build.routes,
    shell: build.shell,
    server: build.server.entryUrl,
    chunks: build.client.chunks,
    codes: build.client.codes,
    stylesheets: build.css.urls,
  });

  const packages = (): string[] => {
    const dirs = [...known].map((file) => sourcePackageOf(resolve(root, file))?.dir);
    return [...new Set(dirs.filter((dir) => dir !== undefined && dir !== root))].sort() as string[];
  };

  const isResettled = ({ session, settings }: Opened): boolean => [...settings].some(([config, before]) => session.settings(config) !== before);

  // The configs of linked packages, whose `paths` the compiler follows in them.
  const settle = ({ session, settings }: Opened): void => {
    for (const dir of packages()) {
      const config = dir.split(sep).includes("node_modules") ? undefined : configAbove(dir);
      if (config !== undefined && !settings.has(config)) settings.set(config, session.settings(config));
    }
  };

  const isConfig = (path: string): boolean =>
    opened?.configInputs.has(path) === true ||
    path === resolve(root, options.configPath ?? configFileName) ||
    /(^|\/)tsconfig[^/]*\.json$/.test(toRootPath(root, path)) ||
    (basename(path) === "package.json" && packages().includes(dirname(path)));

  const prepare = async ({ added, changed, removed }: FileChanges): Promise<{ current: Opened; outside: boolean; rebuild: boolean }> => {
    const all = [...added, ...changed, ...removed];
    if (opened === undefined || all.some(isConfig) || isResettled(opened)) {
      opened = await open();
      return { current: opened, outside: true, rebuild: true };
    }
    const typed = (path: string): boolean => isTyped(path) || /\.d\.[cm]?ts$/.test(path);
    const moved = [...added, ...removed].some(isSiteModule);
    const files = all.map((path) => toRootPath(root, path));
    const imported = (file: string): boolean => known.has(file) || opened?.cache.imported(file) === true;
    const ambient = files.some((file) => /\.d\.[cm]?ts$/.test(file) || (isSiteModule(file) && !imported(file)));
    const inside = files.some(imported) || all.some((path) => watched.files.has(path) || (!changed.includes(path) && watched.folders.has(dirname(path))));
    const outside = all.some((path, index) => !imported(files[index] ?? "") && !(isSiteModule(path) && !changed.includes(path)));
    if (added.length + removed.length > 0) opened.siblings.clear();
    else opened.siblings.invalidate(changed);
    const { cache, surfaces } = opened;
    if (moved || ambient) cache.clear();
    let hidden: ReadonlySet<string> = new Set();
    try {
      hidden = surfaces.change(changed.filter(typed), [...added, ...removed].filter(typed), moved || ambient);
    } finally {
      cache.invalidate(files, new Set([...hidden].map((path) => toRootPath(root, path))));
    }
    if (moved) {
      const { server, ...graphs } = opened;
      await server.close();
      try {
        opened = withServer(graphs);
      } catch (error) {
        await closeOpened();
        throw error;
      }
    }
    return { current: opened, outside, rebuild: moved || ambient || inside };
  };

  const update = async (changes: FileChanges): Promise<readonly DevChange[]> => {
    const before = good;
    try {
      const { current, outside, rebuild } = await prepare(changes);
      reload ||= outside || before === undefined;
      if (outside) await renderer.recycle();
      if (!rebuild && before !== undefined && errors.length === 0) {
        good = await restyle(current, before);
        older = before.files;
        reload = false;
        version += 1;
        return [{ type: "reload" }];
      }
      const after = await compile(current);
      settle(current);
      if (before !== undefined) older = before.files;
      good = after;
      store.pin();
      version += 1;
      const cleared: DevChange = { type: "error", errors: [] };
      const hadErrors = errors.length > 0;
      errors = [];
      if (reload || before === undefined) {
        reload = false;
        return [{ type: "reload" }];
      }
      const found = classify(stateOf(before), stateOf(after));
      return hadErrors ? [cleared, ...found] : found;
    } catch (error) {
      errors = shownOf(await mapped(error));
      return [{ type: "error", errors }];
    }
  };

  const compared = new WeakMap<GoodBuild, Promise<ClientBuild>>();
  const comparedClient = (build: GoodBuild, session: Session): Promise<ClientBuild> => {
    const made = compared.get(build) ?? buildClient({ config: build.config, root, session, ...buildForm(build.server.components, build.server.models), named: true });
    compared.set(build, made);
    return made;
  };

  const partedBy = new WeakMap<readonly string[], Map<Route, Alone | undefined>>();
  const aloneOf = async (build: GoodBuild, route: Route): Promise<Alone | undefined> => {
    const { server, routes } = build;
    const changed = await renderer.changed();
    if (opened === undefined || changed.length === 0) return undefined;
    const known = partedBy.get(changed) ?? new Map<Route, Alone | undefined>();
    partedBy.set(changed, known);
    if (known.has(route)) return known.get(route);
    const { session } = opened;
    const own = server.placesOf(routeFiles([route]));
    const found = changed.some((key) => own.has(fileOf(key)))
      ? await routesAlone(routes, [route], server, await renderer.changes(), readBy(root, session).read, () => comparedClient(build, session), server.components.map(({ id, file }) => ({ id: buildId(id), file })))
      : undefined;
    if (found !== undefined) report(found.diagnostics);
    known.set(route, found?.alone.get(route));
    return known.get(route);
  };

  const unseenIn = async (build: GoodBuild, route: Route, usage: Usage, alone: Alone | undefined): Promise<Diagnostic[]> => {
    if (opened === undefined || usage.components.length === 0) return [];
    const moved = await renderer.moved(reachable(build.server), alone);
    const page = { files: routeFiles([route]), components: usage.components.map(({ id, load }) => ({ id: buildId(id), name: build.server.components.find((one) => one.id === id)?.name ?? id, load })), loads: loadsOn(route, build.server, build.client, usage.components) };
    const by = readBy(root, opened.session);
    const isUnrun = hasUnrun(page, { ranOn: build.server.placesOf, isActive: by.isActive });
    if (moved.length === 0 && !isUnrun) return [];
    const input = { client: await comparedClient(build, opened.session), ...by, modules: build.server.modules, pages: [page] };
    const unrun = isUnrun ? changesUnrun({ ...input, ranOn: build.server.placesOf }) : [];
    return [...unrun, ...await changesUnseen({
      ...input,
      moved,
      trace: (keys, declarations) => trace(build.server.entryUrl, reachable(build.server), keys, declarations, alone),
    })];
  };

  const componentBytes = async (build: GoodBuild, component: string): Promise<{ bytes: number; gzip: number }> => {
    if (opened === undefined) return { bytes: 0, gzip: 0 };
    const live = build.server.components.filter((candidate) => candidate.id === component);
    const form = buildForm(live, build.server.models);
    const { files, chunks } = await buildClient({ config: build.config, root, session: opened.session, ...form });
    const prefix = publicPath(build.config.base);
    const own = files.find((file) => [...chunks.values()].includes(prefix + file.path));
    return {
      bytes: files.filter((file) => file.path.endsWith(".js")).reduce((sum, file) => sum + file.contents.byteLength, 0),
      gzip: own === undefined ? 0 : gzipBytes(own.contents),
    };
  };

  const explain = async (build: GoodBuild, live: ReadonlySet<string>): Promise<Record<string, Explained>> => {
    const out: Record<string, Explained> = {};
    for (const component of live) {
      const found = findComponent(build.server.models, component);
      if (found === undefined) continue;
      out[component] = {
        name: found.component.name,
        file: found.analysis.model.file,
        ...(await componentBytes(build, component)),
        budget: build.config.budgets.component,
        captures: capturedFields(found),
      };
    }
    return out;
  };

  return {
    id,
    version: () => version,
    errors: () => errors,
    build: () => good,
    async settled() {
      for (let last: typeof queue | undefined; last !== queue; ) {
        last = queue;
        await last;
      }
    },
    asset: (path) => good?.files.get(path) ?? older.get(path),
    outDir: () => resolve(root, opened?.config.outDir ?? good?.config.outDir ?? "dist"),
    packages,
    update: (changes) => serial(() => update(changes)),

    render: (route, params, wants = {}) =>
      serial(async (): Promise<RenderedPage | undefined> => {
        const { entry, explain: wanted } = wants;
        const build = good;
        if (build === undefined) return { ok: false, errors };
        try {
          const own = await aloneOf(build, route);
          let rendered = await renderer.page(route, params, own);
          if (rendered === undefined) return undefined;
          let unseen = await unseenIn(build, route, rendered.usage, own);
          if (unseen.length > 0 && own === undefined && (await renderer.renew())) {
            rendered = await renderer.page(route, params);
            if (rendered === undefined) return undefined;
            unseen = await unseenIn(build, route, rendered.usage, own);
          }
          const { usage, html: written } = rendered;
          report(markWritten([...usage.diagnostics, ...unseen], build.server.models));
          const layout = rootLayoutOf(build.config, root, build.routes);
          const finalise = (src?: string): string => {
            const result = finalisePage(written, usage, {
              stylesheets: build.css.stylesheets(route, usage.stylesheets),
              layout: route.layouts[0] === layout ? layout : undefined,
              file: route.file,
              expectedLayout: `${toRootPath(root, join(root, build.config.srcDir, "pages"))}/_layout.tsx`,
              preloads: [],
              entry: src === undefined ? undefined : { src, waits: build.config.entry !== "file" },
            });
            if (!result.ok) throw new PageProblem(result.diagnostic);
            return result.html;
          };
          const html = finalise();
          const info: PageInfo = {
            server: id,
            version,
            html,
            components: pageComponents(usage, build.client, arrangedOn(route, build.server, build.client, usage.components).first),
            errors,
            load: build.config.load,
            ...(wanted === true ? { explain: await explain(build, new Set(usage.captures.map(({ component }) => component))) } : {}),
          };
          return { ok: true, page: entry === undefined ? html : finalise(entry), info };
        } catch (error) {
          return { ok: false, errors: shownOf(await mapped(error)) };
        }
      }),

    file: (route, params) =>
      serial(async () => {
        try {
          const build = good;
          const body = await renderer.file(route, params, async (other) => (build === undefined ? undefined : aloneOf(build, other)));
          return body === undefined ? undefined : { ok: true, body };
        } catch (error) {
          return { ok: false, errors: shownOf(await mapped(error)) };
        }
      }),

    check({ code, component: name, index, values }) {
      const found = good === undefined ? undefined : findComponent(good.server.models, name);
      if (found === undefined) return undefined;
      const { analysis, component } = found;
      const range =
        code === "SS4004"
          ? index === -1
            ? component.root
            : (component.elements.find((e) => e.marker === index)?.opening ?? listsIn(component).find((list) => list.marker === index)?.site)
          : code === "SS4002"
            ? component.effects[index]?.statement
            : code === "SS4005"
              ? listsIn(component)[index]?.site
              : code === "SS4006"
                ? component.resources[index]?.site
                : component.bindings[index]?.expression;
      if (range === undefined) return undefined;
      const [first = "", second = ""] = values;
      if (code === "SS4003" && !/^[\w -]+$/.test(first)) return undefined;
      const [message, fix] =
        code === "SS4001"
          ? [ss4001.message(first, second), ss4001.fix(first, second)]
          : code === "SS4002"
            ? [ss4002.message(component.name), ss4002.fix(component.name)]
            : code === "SS4003"
              ? [ss4003.message(first), ss4003.fix(first)]
              : code === "SS4004"
                ? [ss4004.message(component.name), ss4004.fix(component.name)]
                : code === "SS4005"
                  ? [ss4005.message(first), ss4005.fix(first)]
                  : code === "SS4006"
                    ? [ss4006.message(component.resources[index]?.name ?? ""), ss4006.fix(component.resources[index]?.name ?? "")]
                    : [];
      if (message === undefined || fix === undefined) return undefined;
      const diagnostic: Diagnostic = {
        code: code as Diagnostic["code"],
        severity: "warning",
        file: analysis.model.file,
        start: range.start,
        end: range.end,
        message,
        fix,
        ...(analysis.written === undefined ? {} : { written: { plugin: analysis.written.plugin, source: analysis.source } }),
      };
      const text = format(diagnostic, analysis.source);
      options.log(text);
      return text;
    },

    close: () =>
      serial(async () => {
        await renderer.close();
        await closeOpened();
        await store.remove();
      }),
  };
}
