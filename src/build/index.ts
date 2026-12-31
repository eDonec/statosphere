import { rm } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join, posix, resolve } from "node:path";
import type { ClientList, ComponentModel } from "../compiler/analyse/model.ts";
import { type Diagnostic, unique } from "../compiler/diagnostics/index.ts";
import { markWritten } from "../compiler/plugin-modules.ts";
import { filesOfForms, formsShown } from "../compiler/emit-client/compose.ts";
import { componentKey, type LiveComponent, publicPath, routeFiles, toRootPath } from "../compiler/plugin.ts";
import { sourcePackageOf } from "../compiler/source-packages.ts";
import { openSession, type Session } from "../compiler/ts/session.ts";
import { defaults } from "../config/defaults.ts";
import { configFileName, loadConfig } from "../config/load.ts";
import { asciiUrl, redirectClash, redirectLinks, redirectStub, redirectsOf, redirectTarget } from "../router/redirects.ts";
import { byCodeUnit, matchRoute, outputFile, type Route, withBase } from "../router/routes.ts";
import { budgetReport, checkBudgets, gzipBytes, type Measured } from "./budgets.ts";
import { buildClient, type ClientBuild } from "./client-graph.ts";
import { routesAlone } from "./route-modules.ts";
import { changesUnrun, changesUnseen, hasUnrun, type MovedPage, placesOf, reachable, readBy } from "./moved-values.ts";
import { buildCss } from "./css-graph.ts";
import { pageEntry } from "./entry.ts";
import { pagePolicy, styleAttributeWarning } from "./csp.ts";
import { type Entry, finalisePage, policyTag } from "./finalise.ts";
import { type HostFile, hostFiles } from "./host-files.ts";
import { inlineScript } from "./inline.ts";
import { buildLibrary } from "./library.ts";
import { checkLinks } from "./links.ts";
import { createManifest, type Listed, manifestName } from "./manifest.ts";
import type { Alone, Link, SiteInfo, Usage } from "./protocol.ts";
import type { Progress } from "./progress.ts";
import { createRenderPool, type RenderPool, trace } from "./render-pool.ts";
import { capturesOf, measuredComponents, type PageReport, pageScript, type Report } from "./report.ts";
import { cacheDir, createServerGraph, graphRoutes, rootLayoutOf, type ServerBuild, type ServerGraph } from "./server-graph.ts";
import type { StackMap } from "./stack-map.ts";
import { type Arranged, arranged, type Loads, loadsIn } from "./start-order.ts";
import { listFiles, type OutputFile, publicClashes, removeLeftovers, writeOutput } from "./write.ts";

export interface BuildOptions {
  root: string;
  configPath?: string;
  workers?: number;
  renderTimeoutMs?: number;
  sourceMaps?: boolean;
  emit?: readonly HostFile[];
  progress?: Progress;
}

export interface BuildResult {
  ok: boolean;
  diagnostics: readonly Diagnostic[];
  report: Report;
  packages?: readonly string[];
  outDir?: string;
}

function packagesOf(root: string, inputs: ReadonlySet<string>): string[] {
  const dirs = [...inputs].map((file) => sourcePackageOf(resolve(root, file))?.dir);
  return [...new Set(dirs.filter((dir) => dir !== undefined && dir !== root))].sort() as string[];
}

export const hasError = (diagnostics: readonly Diagnostic[]): boolean => diagnostics.some((d) => d.severity === "error");

function pageClash(from: string, { routes, urls }: SiteInfo, built: ReadonlyMap<string, string>): string | undefined {
  const page = matchRoute(routes, from);
  const by = page && built.get(outputFile(page.route, page.params, urls));
  return by && `has the old path ${JSON.stringify(from)}, which is the path of a page of ${by}. Remove one of the two`;
}

const failed = (diagnostics: readonly Diagnostic[]): BuildResult => ({ ok: false, diagnostics, report: { pages: [], budgets: budgetReport(defaults().budgets, []) } });

type Starts = Pick<ClientBuild, "chunks" | "names" | "imports">;

export function arrangedOn(route: Route, server: Pick<ServerBuild, "components" | "modules" | "placesOf">, client: Pick<ClientBuild, "chunks" | "startOf">, components: Usage["components"]): Arranged {
  return arranged(components, (id) => client.chunks.get(id), client.startOf, () => {
    const files = [...new Set([route.file, ...route.layouts])].sort(byCodeUnit);
    const places = server.placesOf(files);
    const modules = placesOf(files, server.modules);
    return { component: (id) => places.get(componentOf(server, id)?.file ?? ""), module: (file) => modules.get(file) };
  });
}

const componentOf = ({ components }: Pick<ServerBuild, "components">, id: string): LiveComponent | undefined => components.find((component) => component.id === id || component.id === id.slice(id.lastIndexOf("_") + 1));

export function loadsOn(route: Route, server: Pick<ServerBuild, "components" | "modules" | "placesOf">, client: Pick<ClientBuild, "chunks" | "startOf">, components: Usage["components"], isWhole = false): Loads {
  const { first } = arrangedOn(route, server, client, components);
  return loadsIn(components, first, (id) => client.chunks.get(id), client.startOf, (id) => componentOf(server, id)?.name ?? id, isWhole);
}

// The chunks of one page, by the ids that its roots have.
function startsOf({ chunks, names, imports }: ClientBuild, components: readonly LiveComponent[]): Starts {
  const of = (all: ReadonlyMap<string, string>): Map<string, string> =>
    new Map(components.flatMap((component) => {
      const found = all.get(componentKey(component));
      return found === undefined ? [] : [[component.id, found]];
    }));
  return { chunks: of(chunks), names: of(names), imports };
}

function pageChunks(client: Starts | undefined, components: Usage["components"]): { eager: string[]; preloads: string[]; lazy: string[] } {
  const reach = (found: Usage["components"]): { entries: string[]; imported: string[] } => {
    const entries = [...new Set(found.flatMap(({ id }) => client?.chunks.get(id) ?? []))].sort();
    const imported = [...new Set(entries.flatMap((url) => client?.imports.get(url) ?? []))].filter((url) => !entries.includes(url)).sort();
    return { entries, imported };
  };
  const { entries, imported: preloads } = reach(components.filter(({ load }) => load === "eager"));
  const eager = [...entries, ...preloads];
  const later = reach(components.filter(({ load }) => load !== "eager"));
  return { eager, preloads, lazy: [...later.entries, ...later.imported].filter((url) => !eager.includes(url)) };
}

function entryName(text: string): string {
  return `entry-${createHash("sha256").update(text).digest("hex").slice(0, 12)}.js`;
}

// A list whose finished row template holds no id on any page needs no code that numbers the ids of its rows.
function idlessForm(models: ServerBuild["models"], idless: ReadonlySet<string>): ServerBuild["models"] {
  if (idless.size === 0) return models;
  const lists = new Map<ClientList, ClientList>();
  const known = (id: string, list: ClientList): ClientList => {
    const made = lists.get(list) ?? { ...list, ...(idless.has(`${id}${list.marker}`) && { idless: true as const }), lists: list.lists.map((one) => known(id, one)), shapes: list.shapes.map((one) => known(id, one)) };
    lists.set(list, made);
    return made;
  };
  const formOf = (component: ComponentModel): ComponentModel => ({ ...component, lists: component.lists.map((list) => known(component.id, list)) });
  return new Map([...models].map(([file, analysis]) => [file, { ...analysis, model: { ...analysis.model, components: analysis.model.components.map(formOf) } }]));
}

const heldForm = (models: ServerBuild["models"], held: ReadonlySet<string>): ServerBuild["models"] =>
  new Map([...models].map(([file, analysis]) => [file, { ...analysis, model: { ...analysis.model, components: analysis.model.components.map((component) => (held.has(component.id) ? { ...component, held: true } : component)) } }]));

export async function build(options: BuildOptions): Promise<BuildResult> {
  const root = resolve(options.root);
  const { progress } = options;
  let session: Session | undefined;
  let graph: ServerGraph | undefined;
  let pool: RenderPool | undefined;
  let mapStack: StackMap = async (stack) => stack;
  try {
    progress?.("config");
    const config = await loadConfig(root, options.configPath);
    const outDir = resolve(root, config.outDir);
    await removeLeftovers(outDir);

    const { library } = config;
    if (library !== undefined && options.emit !== undefined) throw new Error("--emit writes files for the host of a site, and this config builds a library.");

    const discovered = graphRoutes(config, root);
    if (hasError(discovered.diagnostics)) return failed(discovered.diagnostics);
    const { routes } = discovered;

    progress?.("read");
    const opened = openSession(join(root, "tsconfig.json"));
    session = opened;
    graph = createServerGraph(config, routes, session, root, undefined, [], progress);
    const server = await graph.rebuild();
    mapStack = server.mapStack;
    if (hasError(server.diagnostics)) return { ...failed(server.diagnostics), packages: packagesOf(root, new Set(server.diagnostics.map(({ file }) => file))) };
    if (library !== undefined) return { ...(await buildLibrary({ config, library, root, routes, session, graph, server, sourceMaps: options.sourceMaps === true, progress })), packages: packagesOf(root, server.inputs) };
    const emit = [...new Set(options.emit)];
    const hasStubs = !emit.includes("redirects");
    const site: SiteInfo = { site: config.site, base: config.base, urls: config.urls, assetsDir: config.assetsDir, routes, redirects: redirectLinks(config.redirects, config.urls, hasStubs) };
    progress?.("styles");
    const noted = reachable(server);
    pool = createRenderPool({
      entryUrl: server.entryUrl,
      noted,
      site,
      progress,
      ...(options.workers === undefined ? {} : { workers: options.workers }),
      ...(config.workers === "auto" ? {} : { maxWorkers: config.workers }),
      ...(options.renderTimeoutMs === undefined ? {} : { renderTimeoutMs: options.renderTimeoutMs }),
    });
    const reading = pool.changed();
    reading.catch(() => undefined);
    const css = await buildCss(config, root, routes, server.modules);
    progress?.("load");
    const changed = await reading;
    const { alone, diagnostics: turned } = changed.length === 0
      ? { alone: new Map<Route, Alone>(), diagnostics: [] }
      : await routesAlone(routes, routes, server, (await trace(server.entryUrl, noted, changed, [])).changes, readBy(root, session).read, () => buildClient({ config, root, session: opened, components: server.components, models: server.models, named: true }), server.components);
    pool.part(alone);
    const planned = await pool.paths();
    if (planned.diagnostics.length > 0) return failed(planned.diagnostics);
    const rendered = await pool.render();
    const moved = await pool.moved();
    const { movedOn } = pool;
    const files = await pool.renderFiles();

    progress?.("scripts");
    const inline = config.scripts === "inline";
    const used = new Set(rendered.flatMap((page) => page.usage.components.map((component) => component.id)));
    const live = server.components.filter((component) => used.has(component.id));
    const late = new Set(rendered.flatMap((page) => page.usage.components.filter(({ load }) => load !== "eager").map(({ id }) => id)));
    const numbered = rendered.flatMap(({ usage }) => usage.numbered);
    const withId = new Set(numbered.filter(([, holds]) => holds).map(([marker]) => marker));
    const numberless = idlessForm(server.models, new Set(numbered.map(([marker]) => marker).filter((marker) => !withId.has(marker))));
    const held = new Set(rendered.flatMap(({ usage }) => usage.made.flatMap((id) => [id, ...usage.components.filter((one) => one.id === id).flatMap(({ inner = [] }) => inner)])));
    const behaviours = new Set(live.filter(({ behaviour }) => behaviour === true).map(({ id }) => id));
    const models = held.size === 0 ? numberless : heldForm(numberless, held);
    const split = new Set([...live.filter(({ id }) => late.has(id)).map(({ file }) => file), ...filesOfForms(server.models)]);
    const shownOn = (components: Usage["components"]): LiveComponent[] => {
      const inner = new Map(components.map(({ id, inner = [] }) => [id, new Set(inner)]));
      return live.filter(({ id }) => inner.has(id)).map((component) => {
        const shown = formsShown(server.models, component.file, component.name, inner.get(component.id) ?? new Set());
        return shown === undefined ? component : { ...component, shown };
      });
    };
    const loadsOf = (components: Usage["components"]): MovedPage["components"] => {
      const atOnce = new Set(components.flatMap(({ id, load }) => (load === "eager" ? [id] : [])));
      return shownOn(components).map((component) => ({ id: componentKey(component), name: component.name, load: atOnce.has(component.id) ? "eager" : "later" }));
    };
    const shown = new Map(rendered.flatMap((page) => shownOn(page.usage.components)).map((component) => [componentKey(component), component]));
    const started = [...shown].sort(([a], [b]) => byCodeUnit(a, b)).map(([, component]) => component);
    const client =
      live.length === 0
        ? undefined
        : await buildClient({ config, root, session, components: started, models, split, direct: true, sourceMaps: options.sourceMaps === true && !inline });
    if (client !== undefined && hasError(client.diagnostics)) return failed(client.diagnostics);
    const groups = [{ pages: rendered.filter(({ route }) => !alone.has(route)), moved, only: undefined }, ...[...alone].map(([own, only]) => ({ pages: rendered.filter(({ route }) => route === own), moved: movedOn(own), only }))].filter(({ pages, moved }) => pages.length > 0 && moved.length > 0);
    const seenOn = new Map<string, MovedPage>();
    const movedPage = ({ route, usage }: (typeof rendered)[number], starts: ClientBuild): MovedPage => {
      const files = routeFiles([route]);
      const key = JSON.stringify([files, usage.components]);
      const page = seenOn.get(key) ?? { files, components: loadsOf(usage.components), loads: loadsOn(route, server, { chunks: startsOf(starts, shownOn(usage.components)).chunks, startOf: starts.startOf }, [...usage.components].sort((a, b) => byCodeUnit(a.id, b.id)), inline) };
      seenOn.set(key, page);
      return page;
    };
    progress?.("compare");
    const by = readBy(root, session);
    const unrun = client === undefined ? [] : [...new Set(rendered.map((page) => movedPage(page, client)))].filter((page) => hasUnrun(page, { ranOn: server.placesOf, isActive: by.isActive }));
    const compared = client === undefined || groups.length + unrun.length === 0 ? undefined : await buildClient({ config, root, session, components: started, models, split, named: true });
    const found = new Map<string, Diagnostic>();
    if (compared !== undefined && client !== undefined) {
      for (const { pages, moved, only } of groups) {
        for (const one of await changesUnseen({
          moved,
          client: compared,
          ...by,
          modules: server.modules,
          ranOn: server.placesOf,
          pages: pages.map((page) => movedPage(page, client)),
          trace: (keys, declarations) => trace(server.entryUrl, noted, keys, declarations, only),
        })) found.set(JSON.stringify(one), one);
      }
      for (const one of changesUnrun({ client: compared, ...by, pages: unrun, modules: server.modules, ranOn: server.placesOf })) found.set(JSON.stringify(one), one);
    }
    const unseen = [...found.values()];
    const prefix = publicPath(config.base);
    const serverAssets = new Set(server.assets.map((file) => file.path));
    const clientFiles = (client?.files ?? []).filter((file) => !serverAssets.has(file.path));
    const chunkFiles = new Map(clientFiles.map((file) => [prefix + file.path, file]));
    const entryFiles = new Map<string, OutputFile>();
    const inlined = new Map<string, string>();
    const entryOf = async (text: string): Promise<Entry> => {
      if (inline) {
        const script = inlined.get(text) ?? (await inlineScript(text, chunkFiles, config.target));
        inlined.set(text, script);
        return { classic: script };
      }
      if (config.entry === "inline") return text;
      const path = `${config.assetsDir}/${entryName(text)}`;
      entryFiles.set(path, { path, contents: text });
      return { src: prefix + path };
    };

    const rootLayout = rootLayoutOf(config, root, routes);
    const expectedLayout = `${toRootPath(root, join(root, config.srcDir, "pages"))}/_layout.tsx`;
    const linked = new Set<string>();
    const pages: { url: string; file: string; source: string; html: string; policy: string | undefined; links: readonly Link[]; report: PageReport }[] = [];
    const finaliseDiagnostics: Diagnostic[] = [];
    const renderDiagnostics = markWritten(rendered.flatMap((page) => page.usage.diagnostics).concat(unseen), server.models);
    for (const [index, page] of rendered.entries()) {
      progress?.("finish", index, rendered.length);
      if (page.html === "" && hasError(page.usage.diagnostics)) continue;
      const linkedHere = css.stylesheets(page.route, page.usage.stylesheets);
      for (const url of linkedHere) linked.add(url);
      const relative = inline && page.route.kind === "page";
      const stylesheets = relative ? linkedHere.map((url) => posix.relative(posix.dirname(page.file), url.slice(prefix.length))) : linkedHere;
      const layout = page.route.layouts[0] === rootLayout ? rootLayout : undefined;
      const here = client && startsOf(client, shownOn(page.usage.components));
      const text = here === undefined ? undefined : pageEntry(page.usage.components, here.chunks, config.load, { whole: inline, branches: page.usage.branches, shared: page.usage.shared, nested: page.usage.nested, held: page.usage.made.filter((id) => behaviours.has(id)), names: here.names, imports: here.imports, ...(client === undefined ? {} : arrangedOn(page.route, server, { chunks: here.chunks, startOf: client.startOf }, page.usage.components)) });
      const entry = text === undefined ? undefined : await entryOf(text);
      const { eager, preloads, lazy } = pageChunks(here, page.usage.components);
      const result = finalisePage(page.html, page.usage, {
        stylesheets,
        layout,
        file: page.route.file,
        expectedLayout,
        preloads: inline ? [] : config.entry === "file" ? eager : preloads,
        entry,
        csp: config.csp,
        ...(config.speculation ? { speculation: prefix } : {}),
      });
      const filesOf = (urls: readonly string[]) => urls.flatMap((url) => chunkFiles.get(url) ?? []);
      const script = typeof entry === "object" && "classic" in entry ? pageScript(entry.classic, []) : pageScript(text, filesOf(eager), filesOf(lazy));
      if (result.ok) {
        const report = {
          url: page.url,
          file: page.file,
          htmlBytes: Buffer.byteLength(result.html),
          htmlGzipBytes: gzipBytes(result.html),
          ...script,
          captures: capturesOf(server.models, page.usage.captures),
          captureGzipBytes: page.usage.captureGzipBytes,
        };
        pages.push({ url: page.url, file: page.file, source: page.route.file, html: result.html, policy: result.policy, links: page.usage.links, report });
        const warning = styleAttributeWarning(config.csp, { url: page.url, html: result.html, file: page.route.file });
        if (warning !== undefined) finaliseDiagnostics.push(warning);
      }
      else if (layout !== undefined || finaliseDiagnostics.every(({ code }) => code !== result.diagnostic.code)) finaliseDiagnostics.push(result.diagnostic);
    }
    const early = unique([...server.diagnostics, ...turned, ...(client?.diagnostics ?? []), ...renderDiagnostics, ...finaliseDiagnostics]);
    if (hasError(early)) return failed(early);

    const writtenCss = css.files.filter((file) => !file.path.endsWith(".css") || linked.has(prefix + file.path));
    const writtenClient = [...clientFiles.filter((file) => !(inline && client?.imports.has(prefix + file.path))), ...entryFiles.values()];
    const redirects = redirectsOf(config.redirects, config.urls).map((redirect) => ({ ...redirect, target: redirectTarget(redirect.to, site) }));
    const stubs = hasStubs ? redirects : [];
    const stubPolicy = pagePolicy(config.csp, { scripts: [], styles: [] }, []);
    const output: OutputFile[] = [
      ...pages.map((page) => ({ path: page.file, contents: page.html })),
      ...files.map((file) => ({ path: file.file, contents: file.body })),
      ...writtenCss,
      ...server.assets,
      ...writtenClient,
    ];
    const publicDir = resolve(root, config.publicDir);
    const publicFiles = listFiles(publicDir);
    const builtBy = new Map<string, string>([
      ...server.assets.map((file): [string, string] => [file.path, "the build of an imported asset"]),
      ...writtenClient.map((file): [string, string] => [file.path, "the client build"]),
      [manifestName, "the build"],
      ...emit.map((name): [string, string] => [hostFiles[name].path, `\`--emit ${name}\``]),
      ...writtenCss.map((file): [string, string] => [file.path, "the CSS build"]),
      ...files.map((file): [string, string] => [file.file, `\`${file.route.file}\``]),
      ...rendered.map((page): [string, string] => [page.file, `\`${page.route.file}\``]),
    ]);
    const clash = redirectClash(redirects, hasStubs, builtBy, publicFiles) ?? redirects.map(({ from }) => pageClash(from, site, builtBy)).find((found) => found !== undefined);
    if (clash !== undefined) throw new Error(`Config option "redirects" ${clash}.`);
    for (const { from, file } of stubs) builtBy.set(file, `the redirect from \`${from}\``);
    const clashes = publicClashes(toRootPath(root, publicDir), publicFiles, builtBy);
    if (clashes.length > 0) return failed([...early, ...clashes]);
    const written = new Set([...output.map((file) => file.path), ...publicFiles]);
    const linkDiagnostics =
      config.links === "off"
        ? []
        : checkLinks(
            [...pages, ...redirects.filter(({ to }) => to.startsWith("/")).map(({ from, to }) => ({ url: from, links: [{ href: to, attribute: "href", file: toRootPath(root, resolve(root, options.configPath ?? configFileName)), start: 0 }] }))],
            { ...site, written, redirects: Object.keys(config.redirects) },
            config.links === "warn" ? "warning" : "error",
          );
    const measured: Measured[] = [
      ...measuredComponents(started.filter((component) => client?.names.has(componentKey(component)) !== true), server.models, (key) => chunkFiles.get(client?.chunks.get(key) ?? "")),
      ...pages.flatMap(({ url: at, source: file, report }): Measured[] => [
        { budget: "pageJs", at, file, bytes: report.scriptGzipBytes },
        { budget: "pageHtml", at, file, bytes: report.htmlGzipBytes },
        { budget: "captures", at, file, bytes: report.captureGzipBytes },
      ]),
    ];
    const diagnostics = [...early, ...linkDiagnostics, ...checkBudgets(config.budgets, measured)];
    if (hasError(diagnostics)) return failed(diagnostics);

    const listed: Listed[] = [
      ...publicFiles.map((path): Listed => ({ path, from: "public" })),
      ...pages.map((page): Listed => ({ path: page.file, from: "page", csp: page.policy })),
      ...files.map(({ file }): Listed => ({ path: file, from: "page" })),
      ...stubs.map(({ file }): Listed => ({ path: file, from: "page", csp: stubPolicy?.header })),
      ...[...writtenCss, ...server.assets, ...writtenClient].map(({ path }): Listed => ({ path, from: "asset" })),
    ];
    const manifest = createManifest(listed, redirects.map(({ from, target }) => ({ from: withBase(config.base, asciiUrl(from)), to: target })));
    output.push(
      ...stubs.map(({ file, target }) => ({ path: file, contents: redirectStub(target, config.site, stubPolicy === undefined ? "" : policyTag(stubPolicy.meta)) })),
      { path: manifestName, contents: `${JSON.stringify(manifest, null, 2)}\n` },
      ...emit.map((name) => ({ path: hostFiles[name].path, contents: hostFiles[name].write(manifest, config) })),
    );
    const byPath = new Map(output.map((file) => [file.path, file]));
    progress?.("write");
    await writeOutput(outDir, publicDir, [...byPath.values()]);
    return {
      ok: true,
      outDir: config.outDir,
      diagnostics,
      report: {
        pages: pages.map(({ report }) => report),
        budgets: budgetReport(config.budgets, measured),
      },
    };
  } catch (error) {
    if (error instanceof Error && error.stack !== undefined) error.stack = await mapStack(error.stack);
    throw error;
  } finally {
    await pool?.close();
    await graph?.close();
    session?.close();
    await rm(cacheDir(root), { recursive: true, force: true });
  }
}
