import { resolve } from "node:path";
import { assetKey } from "../compiler/asset-token.ts";
import { type Diagnostic, unique } from "../compiler/diagnostics/index.ts";
import { toRootPath } from "../compiler/plugin.ts";
import type { LiveComponent } from "../compiler/plugin.ts";
import type { Session } from "../compiler/ts/session.ts";
import type { Library, ResolvedConfig } from "../config/define.ts";
import { byCodeUnit, type Route } from "../router/routes.ts";
import { budgetReport, checkBudgets } from "./budgets.ts";
import { buildClient, type ClientBuild } from "./client-graph.ts";
import { bringsCss, buildCss, type CssBuild, moduleCss } from "./css-graph.ts";
import { libraryFormat, type LibraryComponent, type LibraryManifest, type LibraryModule, type LibraryMount, libraryManifestName, lineLengths } from "./library-manifest.ts";
import { componentReport, measuredComponents, type Report } from "./report.ts";
import { type KeptValues, placesOf, readBy, unrunParts, valuesKept } from "./moved-values.ts";
import type { Progress } from "./progress.ts";
import type { ServerBuild, ServerGraph } from "./server-graph.ts";
import { loadsFor } from "./start-order.ts";
import { unrunOn } from "./unrun.ts";
import { type OutputFile, writeOutput } from "./write.ts";

export interface LibraryInput {
  config: ResolvedConfig;
  library: Library;
  root: string;
  routes: readonly Route[];
  session: Session;
  graph: ServerGraph;
  server: ServerBuild;
  sourceMaps: boolean;
  progress?: Progress | undefined;
}

const sorted = <T>(entries: Iterable<readonly [string, T]>): Record<string, T> => Object.fromEntries([...entries].sort(([a], [b]) => byCodeUnit(a, b)));

function lostStylesheet(server: ServerBuild, css: CssBuild): string | undefined {
  const brought = new Set([...server.modules].filter(([, record]) => bringsCss(record)).flatMap(([file]) => [...moduleCss(server.modules, file)]));
  return css.order.find((file) => !brought.has(file));
}

function manifestOf({ config, library, root, server }: LibraryInput, css: CssBuild, client: ClientBuild | undefined, assets: readonly string[], mount: ClientBuild | undefined, kept: KeptValues | undefined, unrun: LibraryManifest["unrun"]): LibraryManifest {
  const folder = `${config.assetsDir}/`;
  const inside = (path: string): string => path.replace(/^\//, "").slice(folder.length);
  const entries = Object.values(library.entries).map((path) => toRootPath(resolve(root), resolve(root, path)));
  const [places, modules] = [server.placesOf(entries), placesOf(entries, server.modules)];
  const component = ({ id, name, file, behaviour }: LiveComponent): [string, LibraryComponent] => {
    const chunk = client?.chunks.get(id);
    if (chunk === undefined) throw new Error(`The client build wrote no chunk for \`${name}\` in ${file}.`);
    const { runs, apart } = client?.startOf(chunk) ?? { runs: [], apart: [] };
    return [id, { name, file, chunk: inside(chunk), imports: (client?.imports.get(chunk) ?? []).map(inside), ...(behaviour === true ? { behaviour } : {}), ...(runs.length === 0 ? {} : { runs, place: places.get(file), ...(kept === undefined && unrun === undefined ? {} : { places: runs.map((module) => modules.get(module) ?? -1) }) }), ...(apart.length === 0 ? {} : { apart: apart.map(inside) }) }];
  };
  const linesOf = (file: string): string => lineLengths(server.models.get(file)?.source ?? "");
  const module = (file: string): [string, LibraryModule] => {
    const sheet = css.stylesheetOf(file);
    return [file, { stylesheets: sheet === undefined ? [] : [inside(sheet)], lines: linesOf(file) }];
  };
  const chunks = new Set(client?.chunks.values());
  if (mount !== undefined && mount.frame === undefined) throw new Error("The client build wrote no script for the window of a mount.");
  const mounted: LibraryMount | undefined = mount?.frame === undefined ? undefined : { frame: inside(mount.frame), chunks: sorted([...mount.chunks].map(([id, chunk]) => [id, inside(chunk)])) };
  const uses = [...[...(client?.later ?? [])].filter(([path]) => chunks.has(path)), ...css.assets].filter(([, used]) => used.length > 0);
  return {
    format: libraryFormat,
    package: library.name,
    assetsDir: config.assetsDir,
    components: sorted(server.components.map(component)),
    modules: sorted([...server.modules].filter(([, record]) => bringsCss(record)).map(([file]) => module(file))),
    stylesheets: [...new Set([...css.urls.values()].map(inside))],
    assets: sorted(assets.map((path) => [assetKey(inside(path)), inside(path)])),
    uses: sorted(uses.map(([path, used]) => [inside(path), used.map(inside)])),
    load: config.load,
    ...(mounted === undefined ? {} : { mount: mounted }),
    ...(kept === undefined ? {} : { kept: { names: sorted(kept.names), reads: sorted(kept.reads), runs: sorted(kept.runs), lines: sorted(kept.files.map((file) => [file, linesOf(file)])) } }),
    ...(unrun === undefined ? {} : { unrun }),
  };
}

const removableForm = (models: ServerBuild["models"]): ServerBuild["models"] =>
  new Map([...models].map(([file, analysis]) => [file, { ...analysis, model: { ...analysis.model, components: analysis.model.components.map((component) => ({ ...component, removable: true })) } }]));

async function unrunIn({ root, session, server }: LibraryInput, client: ClientBuild, entries: readonly string[], buildNamed: () => Promise<ClientBuild>): Promise<LibraryManifest["unrun"]> {
  const [ran, by] = [server.placesOf(entries), readBy(root, session)];
  if (!server.components.some(({ id }) => client.startOf(client.chunks.get(id) ?? "").runs.some((file) => !ran.has(file) && by.isActive(file)))) return undefined;
  const parts = unrunParts({ client: await buildNamed(), ...by, modules: server.modules })(server.components, placesOf(entries, server.modules), ran);
  const found = server.components.flatMap(({ id }, at) => {
    const part = parts[at];
    return part === undefined || part.changes.length + part.reads.length === 0 ? [] : [[id, part] as const];
  });
  return found.some(([, { changes }]) => changes.length > 0) && found.some(([, { reads }]) => reads.length > 0) ? { parts: sorted(found), lines: sorted([...new Set(found.flatMap(([, { changes }]) => changes.map(({ file }) => file)))].map((file) => [file, lineLengths(by.source(file))])) } : undefined;
}

export async function buildLibrary(input: LibraryInput): Promise<{ ok: boolean; outDir?: string; diagnostics: readonly Diagnostic[]; report: Report }> {
  const { config, library, root, routes, session, graph, server, sourceMaps } = input;
  input.progress?.("styles");
  const css = await buildCss(config, root, routes, server.modules);
  const lost = config.css === "split" ? lostStylesheet(server, css) : undefined;
  if (lost !== undefined) {
    throw new Error(`No component brings the stylesheet \`${lost}\` to a page. With \`css: "split"\` a stylesheet comes with the module of a component that is rendered. Import it in one, such as the component that writes \`<html>\`, or set \`css: "site"\`.`);
  }
  const { components, models } = server;
  input.progress?.("scripts");
  const client = components.length === 0 ? undefined : await buildClient({ config, root, session, components, models, sourceMaps, library: true });
  const mount = library.mount === true ? await buildClient({ config, root, session, components, models: removableForm(models), sourceMaps, library: true, mount: true }) : undefined;
  const chunkOf = (id: string): OutputFile | undefined => client?.files.find(({ path }) => `/${path}` === client.chunks.get(id));
  const measured = measuredComponents(components, models, chunkOf);
  const diagnostics = [...server.diagnostics, ...(client?.diagnostics ?? []), ...checkBudgets(config.budgets, measured)];
  const report: Report = { pages: [], components: componentReport(components, chunkOf), budgets: budgetReport(config.budgets, measured) };
  if (diagnostics.some(({ severity }) => severity === "error")) return { ok: false, diagnostics, report };

  const entries = Object.values(library.entries).map((path) => toRootPath(resolve(root), resolve(root, path)));
  let named: Promise<ClientBuild> | undefined;
  const buildNamed = (): Promise<ClientBuild> => (named ??= buildClient({ config, root, session, components, models, library: true, named: true }));
  const kept = client === undefined ? undefined : await valuesKept(server, entries, buildNamed, readBy(root, session).read);
  const unrun = client === undefined ? undefined : await unrunIn(input, client, entries, buildNamed);
  const manifest = manifestOf(input, css, client, server.assets.map(({ path }) => path), mount, kept, unrun);
  if (mount !== undefined && unrun !== undefined) diagnostics.push(...unrunOn(Object.values(unrun.parts), loadsFor(manifest, Object.keys(unrun.parts).map((id) => ({ id, load: "later" })), true)));
  input.progress?.("write");
  const bundled = await graph.bundle(library.entries, sourceMaps, new Set([...(kept?.names.values() ?? [])].flat()));
  const files: OutputFile[] = [
    ...bundled.files,
    ...css.files,
    ...(client?.files ?? []),
    ...(mount?.files ?? []),
    ...server.assets,
    { path: libraryManifestName, contents: `${JSON.stringify(manifest, null, 2)}\n` },
  ];
  await writeOutput(resolve(root, config.outDir), undefined, [...new Map(files.map((file) => [file.path, file])).values()]);
  return { ok: true, outDir: config.outDir, diagnostics: unique([...diagnostics, ...bundled.diagnostics]), report };
}
