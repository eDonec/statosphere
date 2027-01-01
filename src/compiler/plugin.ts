import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { createRequire, isBuiltin } from "node:module";
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { type BuildFailure, build as esbuild, type Loader, type Message, type OnLoadResult, type OnResolveArgs, type OnResolveResult, type PartialMessage, type Plugin, type PluginBuild, type ResolveResult } from "esbuild";
import { urlOfFile } from "../render/tokens.ts";
import { assetToken } from "./asset-token.ts";
import type { Route } from "../router/routes.ts";
import { isNodeModule, nodeImport } from "./analyse/captures.ts";
import { createModelCache, type ModelCache } from "./analyse/cache.ts";
import { type Fact, type Facts, findFact, handedIn, tagValues, type Links, linkFacts, type ModuleFacts, moduleFacts } from "./analyse/facts.ts";
import { groupedBy } from "./analyse/settle.ts";
import { behaviourOf } from "./analyse/ids.ts";
import { type Analysis, analyse, refusalOf } from "./analyse/index.ts";
import { readsFacts } from "./analyse/load.ts";
import { givenPlaces, type Followed, followPasses, heldIn, type ModulePasses, modulePasses, type SitePasses } from "./analyse/passes.ts";
import type { GivenPlace } from "./ts/elements.ts";
import { followSite, type Places } from "./analyse/places.ts";
import type { Diagnostic } from "./diagnostics/index.ts";
import { composed, isOpen } from "./emit-client/compose.ts";
import { corePrefix, devModule, emitClient, emitWhole, ownPrefix } from "./emit-client/index.ts";
import { emitPart, partPrefix } from "./emit-client/parts.ts";
import { type ClientModule, hasVariant, setupReexports } from "./reexports.ts";
import { emitServer } from "./emit-server/index.ts";
import { besideImporter, createPluginModules, folderOf, markWritten, type PluginModules, placeOf } from "./plugin-modules.ts";
import { Asking, isAskedAgain, OfPart, type ModuleAddress, type SiteResolve } from "./site-resolve.ts";
import { type Aliases, aliasesOf } from "./aliases.ts";
import { importedFrom, packageNameOf } from "./package-from.ts";
import { forgetPackages, isOutside, modulePath, onlyTheSiteHas, packageFolderOf, resolveInPackage, resolveSourcePackage, sideEffectsOf, type SourceRoot, sourcePackageOf } from "./source-packages.ts";
import { withSourceMap } from "./sourcemap.ts";
import type { CopiedRange } from "./splice.ts";
import { allImports, holdsComponent, importSpecifierAt, importStatementOf, isAssignable, runtimeImports, type SourceFile, topLevelNames } from "./ts/nodes.ts";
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
  notes?: boolean;
  // A plugin of the site writes it.
  written?: true;
  imports: readonly ModuleImport[];
  // The files that its client code asks for, with what the build itself does not load.
  reads?: readonly string[];
}

export interface OutputAsset {
  path: string;
  contents: Uint8Array;
}

export interface ServerRecord {
  modules: Map<string, ModuleRecord>;
  codes: Map<string, string>;
  ranges: Map<string, readonly CopiedRange[]>;
  assets: Map<string, Uint8Array>;
  behaviours: Set<string>;
  diagnostics: Diagnostic[];
}

export interface ServerPluginOptions {
  mode: "server";
  root: string;
  srcDir: SourceRoot;
  library?: boolean;
  package?: string | undefined;
  // The code of a test, which may set a function again before it renders.
  testing?: boolean;
  routes: readonly Route[];
  startsApart?(): boolean;
  again?(): boolean;
  others?: readonly string[];
  pages?: readonly string[];
  rootLayout: string | undefined;
  session: Session;
  queries: Queries;
  base: string;
  assetsDir: string;
  siteResolve: SiteResolve;
  record: ServerRecord;
  models: Map<string, Analysis>;
  ids: ReadonlyMap<string, string>;
  dev?: boolean;
  cache?: ModelCache<Compiled>;
  siblings?: SiblingCache;
  written?: ReadonlyMap<string, string>;
  progress?: ((step: "read" | "follow" | "compile", done?: number, of?: number) => void) | undefined;
  // Where the server modules are run from. Left out where they are only written, by a library or for a test.
  runsIn?: string;
}

export interface LiveComponent {
  id: string;
  // The forms that a page shows inside it, by their ids. Without it, all of them.
  shown?: readonly string[];
  file: string;
  name: string;
  behaviour?: true;
}

export interface ClientPluginOptions {
  mode: "client";
  root: string;
  base: string;
  assetsDir: string;
  components: readonly LiveComponent[];
  models(): ReadonlyMap<string, Analysis>;
  siteResolve?: SiteResolve;
  session: Session;
  queries: Queries;
  srcDir: SourceRoot;
  library?: boolean;
  once?(): ReadonlySet<string>;
  plainUrls: boolean;
  diagnostics: Diagnostic[];
  assets: Map<string, Uint8Array>;
  assetsBySource?: Map<string, string>;
  beside?: Map<string, PlainFile | undefined>;
  sourceMaps?: boolean;
  devUrl?: string;
  removable?: boolean;
  // The modules of which a page starts one component later than another.
  split?(): ReadonlySet<string>;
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
  // `relative` cost 10 ms an edit on the bench site, and most paths are plain ones under the root.
  const plain = path.startsWith(root + sep) && !/[\\/]\.{0,2}([\\/]|$)/.test(path.slice(root.length));
  return (plain ? path.slice(root.length + 1) : relative(root, path)).split(sep).join("/");
}

export function cssEntryPath(index: number): string {
  return `stato:${cssEntryPrefix}${index}`;
}

const importerPath = ({ namespace, importer, resolveDir }: OnResolveArgs): string | undefined =>
  namespace === "file" ? importer : resolveDir === "" ? undefined : besideImporter({ path: importer, namespace, resolveDir });

const upperDrive = (path: string): string => path.replace(/^[a-z]:/, (drive) => drive.toUpperCase());

export function siblingFile(specifier: string, importer: string): string | undefined {
  if (!(/^\.\.?\//.test(specifier) || isAbsolute(specifier)) || /(^|\/)\.{0,2}$/.test(specifier)) return undefined;
  const base = resolve(dirname(importer), specifier);
  const stem = /\.jsx?$/.test(base) ? base.slice(0, base.lastIndexOf(".")) : undefined;
  const typed = stem === undefined ? [] : [`${stem}.ts`, `${stem}.tsx`];
  const file = [base, `${base}.tsx`, `${base}.ts`, ...typed].find((path) => statSync(path, { throwIfNoEntry: false })?.isFile());
  return file !== undefined && upperDrive(realpathSync.native(file)) === upperDrive(file) ? file : undefined;
}

export interface PlainFile {
  path: string;
  sideEffects: boolean;
}

function plainFile(specifier: string, importer: string): PlainFile | undefined {
  const path = siblingFile(specifier, importer);
  const sideEffects = path === undefined || cssFilter.test(path) || assetFilter.test(path) ? undefined : sideEffectsOf(path);
  return path === undefined || sideEffects === undefined ? undefined : { path, sideEffects };
}

export interface SiblingCache {
  find(specifier: string, importer: string): string | undefined;
  invalidate(files: readonly string[]): void;
  clear(): void;
}

export function createSiblingCache(watched: (file: string) => boolean): SiblingCache {
  const found = new Map<string, string>();
  return {
    find(specifier, importer) {
      const key = `${dirname(importer)}\n${specifier}`;
      const known = found.get(key);
      if (known !== undefined) return known;
      const file = siblingFile(specifier, importer);
      if (file !== undefined && watched(file)) found.set(key, file);
      return file;
    },
    invalidate(files) {
      const changed = new Set(files.map((file) => resolve(file)));
      for (const [key, file] of found) if (changed.has(file)) found.delete(key);
    },
    clear: () => found.clear(),
  };
}

const isForeign = (path: string): boolean => path.split(/[\\/]/).includes("node_modules") && sourcePackageOf(path) === undefined;

export function isSiteModule(path: string): boolean {
  return siteModuleFilter.test(path) && !/\.d\.[cm]?ts$/.test(path) && !isForeign(path);
}

export function isBehaviour(path: string): boolean {
  return path.endsWith(".client.ts") && isSiteModule(path);
}

export function behaviourStub(id: string, file: string): string {
  return `import { BehaviourReference } from "statosphere/render";\nexport default new BehaviourReference(${JSON.stringify(id)}, ${JSON.stringify(file)});\n`;
}

export function isTyped(path: string): boolean {
  return isSiteModule(path) || (/\.([cm]?jsx?|json)$/.test(path) && !isForeign(path));
}

export interface Compiled {
  ids: string;
  followed: string;
  typed: boolean;
  imports: readonly string[];
  trees: readonly string[];
  records: Pick<ModuleRecord, "imports" | "reads">;
  code: string;
  ranges: readonly CopiedRange[];
  component: boolean;
  notes: boolean;
  diagnostics: readonly Diagnostic[];
  analysis: Analysis;
}

export const syntaxErrorSource = "typescript";
export const configErrorSource = "tsconfig";
export const importErrorSource = "import";

function syntaxMessage(file: string, source: string, start: number, text: string, plugin?: string): PartialMessage {
  const before = source.slice(0, start).split("\n");
  const line = before.length;
  const column = Buffer.byteLength(before.at(-1) ?? "");
  return { pluginName: plugin === undefined ? syntaxErrorSource : importErrorSource, text: plugin === undefined ? text : `${text}\n\nThis is in what the plugin "${plugin}" writes.`, location: { file, line, column, lineText: (source.split("\n")[line - 1] ?? "").trimEnd() } };
}

class UnreadConfig extends Error {
  readonly messages: Message[];
  constructor(messages: Message[]) {
    super(messages[0]?.text);
    this.messages = messages;
  }
}

// A fault of the compiler itself says which file it was reading.
export function reading<Found>(file: string, read: () => Found): Found {
  try {
    return read();
  } catch (error) {
    if (!(error instanceof TypeError || error instanceof RangeError || error instanceof ReferenceError)) throw error;
    throw new Error(`${file}: the compiler failed on this file, by a fault of its own: ${error.message}`, { cause: error });
  }
}

const configErrors = (errors: readonly Message[]): Message[] =>
  errors.filter(({ location }) => location?.file.endsWith(".json") === true).map((error) => ({ ...error, pluginName: configErrorSource }));

function placeInSource(root: string, errors: readonly Message[], written: PluginModules): void {
  for (const { location, pluginName } of errors) {
    if (pluginName === syntaxErrorSource || location === null) continue;
    const own = written.byInput(location.file);
    const path = resolve(root, location.file);
    if (own === undefined && ((location.namespace !== "file" && location.namespace !== "") || !isTyped(path) || !existsSync(path))) continue;
    if (own !== undefined) location.file = own.file;
    const { line } = location;
    const found = (own?.module.text ?? readFileSync(path, "utf8")).split(/\r?\n/).flatMap((text, index) => (text === location.lineText ? [index + 1] : []));
    const nearest = found.sort((a, b) => Math.abs(a - line) - Math.abs(b - line))[0];
    if (nearest === undefined) Object.assign(location, { line: 0, column: 0, lineText: "" });
    else location.line = nearest;
  }
}

export function locatedText({ file, line, column, lineText }: NonNullable<Message["location"]>, text: string): string {
  return line === 0 ? `${file}\n\n${text}` : `${file}:${line}:${column + 1}\n\n  ${line} | ${lineText}\n\n${text}`;
}

function idsFor(ids: ReadonlyMap<string, string>, srcDir: SourceRoot, path: string): string {
  const prefix = `${modulePath(srcDir, path)}#`;
  return JSON.stringify([...ids].filter(([key]) => key.startsWith(prefix)).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

export const routeFiles = (routes: readonly Route[]): string[] => [...new Set(routes.flatMap((route) => [route.file, ...route.layouts]))].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

export const isData = (module: string): boolean => {
  const file = module.replace(variantSuffix, "");
  return !file.includes(":") && (assetFilter.test(file) || /\.(?:css|json)$/i.test(file));
};

export const startPrefix = "stato:start/";

function renderEntrySource(routes: readonly Route[], startsApart: boolean): string {
  const files = routeFiles(routes);
  const names = new Map(files.map((file, index) => [file, `m${index}`]));
  const lines = files.map((file) => (startsApart ? `import { m as ${names.get(file)} } from ${JSON.stringify(`${startPrefix}${file}`)};` : `import * as ${names.get(file)} from ${JSON.stringify(`./${file}`)};`));
  const entries = routes.map(
    (route) =>
      `  ${JSON.stringify(route.pattern)}: { module: ${names.get(route.file)}, layouts: [${route.layouts.map((l) => names.get(l)).join(", ")}] },`,
  );
  return `${lines.join("\n")}\nexport const routes = {\n${entries.join("\n")}\n};\n`;
}

function setupApart(build: PluginBuild, root: string, fileAt: (file: string, suffix: string) => OnResolveResult | Promise<OnResolveResult>): void {
  build.onResolve({ filter: /^stato:apart\// }, (args) => ({ path: args.path.slice("stato:".length), namespace: "stato" }));
  build.onLoad({ filter: /^apart\//, namespace: "stato" }, (args) => ({ contents: `import ${JSON.stringify(args.path)};\n`, resolveDir: root, loader: "js" }));
  build.onResolve({ filter: /^stato:once\// }, (args) => ({ path: args.path.slice("stato:".length), namespace: "stato" }));
  build.onLoad({ filter: /^once\//, namespace: "stato" }, (args) => ({ contents: `export const once = () => require(${JSON.stringify(args.path.replace("once", "apart"))});\n`, resolveDir: root, loader: "js" }));
  build.onResolve({ filter: /^apart\// }, (args) => {
    const [, file = "", suffix = ""] = /^apart\/(.*?)(\?.*)?$/.exec(args.path) ?? [];
    return file.startsWith("stato:") ? { path: file.slice("stato:".length), namespace: "stato", suffix } : fileAt(file, suffix);
  });
}

function cssPath(specifier: string, importer: string, root: string, aliases: Aliases): string {
  if (specifier.startsWith(".") || isAbsolute(specifier)) return resolve(dirname(importer), specifier);
  const aliased = aliases.file(specifier, importer);
  if (aliased !== undefined) return aliased;
  return createRequire(onlyTheSiteHas(specifier, importer, root) ? join(root, "package.json") : importer).resolve(specifier);
}

// For the builds whose packages esbuild finds: what a file of a library imports and only the site has.
function findInSite(build: PluginBuild, root: string): void {
  build.onResolve({ filter: /^[^./\\]/ }, async (args) => {
    const { path, kind, namespace, pluginData } = args;
    const importer = importerPath(args);
    if (!importer || isAskedAgain(pluginData) || !isOutside(root, importer) || isForeign(importer) || !onlyTheSiteHas(path, importer, root)) return undefined;
    const own = await build.resolve(path, { kind, importer: args.importer, namespace, resolveDir: args.resolveDir, pluginData: new Asking(pluginData) });
    if (own.errors.length === 0) return undefined;
    const found = await build.resolve(path, { kind, resolveDir: root, pluginData: new Asking(pluginData) });
    return found.errors.length === 0 ? found : undefined;
  });
}

async function loadAsset(
  path: string,
  options: { root: string; assetsDir: string; base: string; library?: boolean; mode: "server" | "client" },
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
    else {
      const kept = toRootPath(options.root, output.path);
      keep(kept, output.contents);
      if (options.library !== true) continue;
      const inside = kept.slice(options.assetsDir.length + 1);
      if (options.mode === "server") return { contents: `export default ${JSON.stringify(assetToken(inside))};\n`, loader: "js" };
      return { contents: `export default /* @__PURE__ */ (({ origin, pathname, href }) => (origin === location.origin ? pathname : href))(new URL(${JSON.stringify(`./${urlOfFile(inside)}`)}, import.meta.url));\n`, loader: "js" };
    }
  }
  return { contents, loader: "js" };
}

interface Target {
  specifier: string;
  file: string;
  // Whether it is a module only if a plugin writes it.
  asked: boolean;
}

interface Site {
  live: ReadonlyMap<string, Followed>;
  places: ReadonlyMap<string, Places>;
  contexts: SitePasses["contexts"];
  tags: SitePasses["tags"];
  together: SitePasses["together"];
  doubted: SitePasses["doubted"];
  lost: SitePasses["lost"];
}

// What the builds of one server plugin share: the build of a site finds its modules in the first and has them all as entries in the second.
function serverState({ root, session, siteResolve, cache }: ServerPluginOptions) {
  return {
    cache: cache ?? createModelCache<Compiled>(),
    facts: new Map<string, { text: string; tree: SourceFile; named: string; found: ModuleFacts }>(),
    named: new Map<string, readonly string[]>(),
    passes: new Map<string, { text: string; tree: SourceFile; named: string; found: ModulePasses; targets: readonly Target[] }>(),
    shown: new Map<string, readonly GivenPlace[]>(),
    written: createPluginModules(root, session, siteResolve),
    last: { followed: undefined } as { followed: FollowedSite | undefined },
  };
}

interface FollowedSite {
  site: Site;
  files: ReadonlyMap<string, string>;
  asks: readonly (readonly Ask[])[];
  own: readonly string[];
}

interface Ask {
  importer: string;
  specifier: string;
  file: string;
  written: boolean;
}

function setupServer(build: PluginBuild, options: ServerPluginOptions, { cache, facts, named, passes, shown, written, last }: ReturnType<typeof serverState>): void {
  const { root, srcDir, record, session, queries } = options;
  const pages = new Set(options.pages ?? options.routes.filter((r) => r.kind !== "file").map((r) => r.file));
  const siblings = options.siblings ?? createSiblingCache(() => true);
  const aliases = aliasesOf(root, session);
  const direct = new Map<string, Promise<(string | undefined)[]>>();
  const nameKeys = new Map<string, string>();
  const namesIn = (path: string): string => {
    const known = nameKeys.get(path) ?? JSON.stringify([named.get(path) ?? [], shown.get(path) ?? []]);
    nameKeys.set(path, known);
    return known;
  };
  const files = new Map<string, string>();
  const resolved = new Map<string, Promise<string | undefined>>();
  const packages = new Map<string, Promise<string | undefined>>();
  const external = new Map<string, Promise<boolean>>();
  let followed: Promise<Site> | undefined;
  let compiledCount = 0;

  const isOurs = (path: string): boolean => written.get(path) !== undefined || (!written.isVirtual(path) && isSiteModule(path));

  const factsOf = (path: string): ModuleFacts => {
    const tree = session.tree(path);
    const known = facts.get(path);
    if (known?.text === tree.text && known.tree === tree && known.named === namesIn(path)) return known.found;
    const found = moduleFacts(tree);
    facts.set(path, { text: tree.text, tree, named: namesIn(path), found });
    return found;
  };

  const fileOf = (specifier: string, importer: string): string | undefined => files.get(`${importer}\n${specifier}`);
  const linksTo = ({ live, places, contexts, ...held }: Site): Links => ({ factsOf, fileOf, followedOf: (file, name) => live.get(file)?.get(name), placeOf: (file, name) => places.get(file)?.get(name), movesOf: (file, name) => contexts.get(file)?.get(name), tagsOf: (file, name) => heldIn(held, file, name) });

  const passesOf = async (path: string, isRead: (file: string) => boolean) => {
    const tree = session.tree(path);
    const known = passes.get(path);
    if (known?.text === tree.text && known.tree === tree && known.named === namesIn(path)) return known;
    const found = reading(toRootPath(root, path), () => modulePasses(tree, toRootPath(root, path)));
    options.progress?.("read", passes.size + 1);
    const targets = await Promise.all(found.imports.map((specifier) => (cssFilter.test(specifier) ? undefined : resolveFile(specifier, path))));
    const kept = found.imports.flatMap((specifier, index): Target[] => {
      const file = targets[index];
      if (file === undefined) return [];
      const asked = (written.isVirtual(file) || !isSiteModule(file)) && !assetFilter.test(file) && !isForeign(file) && written.mayRead(file);
      return asked || isRead(file) ? [{ specifier, file, asked }] : [];
    });
    const read = { text: tree.text, tree, named: namesIn(path), found, targets: kept };
    passes.set(path, read);
    return read;
  };

  const isAsBefore = async ({ asks }: FollowedSite): Promise<boolean> => {
    for (const level of asks) {
      const found = await Promise.all(level.map(({ importer, specifier }) => resolveFile(specifier, importer)));
      if (found.some((file, index) => file !== level[index]?.file)) return false;
      const reads = await Promise.all([...new Map(level.map((ask) => [ask.file, ask.written]))].map(async ([file, before]) => ({ file, before, ...(await written.read(file)) })));
      cache.invalidate(reads.filter(({ changed }) => changed).map(({ file }) => toRootPath(root, file)));
      if (reads.some(({ before, written, changed }) => changed || written !== before)) return false;
    }
    return true;
  };

  const recordOwn = async (own: readonly string[]): Promise<void> => {
    for (const path of own) record.modules.set(toRootPath(root, path), { component: false, written: true, ...(await recordsOf(path, runtimeImports(session.tree(path)), new Set(), new Set())) });
  };

  const findFollowed = async (): Promise<Site> => {
    const before = last.followed;
    last.followed = undefined;
    if (before !== undefined && options.again?.() === true && (await isAsBefore(before))) {
      for (const [key, file] of before.files) files.set(key, file);
      await recordOwn(before.own);
      last.followed = before;
      return before.site;
    }
    const modules = new Map<string, ModulePasses>();
    session.forgetUses();
    named.clear();
    shown.clear();
    nameKeys.clear();
    const asked = new Map<string, Promise<boolean>>();
    const isWritten = (path: string): Promise<boolean> => {
      const found = asked.get(path) ?? written.read(path).then((read) => {
        if (read.changed) cache.invalidate([toRootPath(root, path)]);
        return read.written;
      });
      asked.set(path, found);
      return found;
    };
    let scripts: ReadonlySet<string> | undefined;
    const isRead = (file: string): boolean => {
      if (written.isVirtual(file)) return false;
      if (isSiteModule(file) || !isTyped(file) || file.endsWith(".json")) return isSiteModule(file);
      scripts ??= new Set(session.files().map((known) => resolve(known)));
      return scripts.has(file);
    };
    const asks: Ask[][] = [];
    const reached = new Set([...options.routes.flatMap(({ file, layouts }) => [file, ...layouts]), ...(options.others ?? [])].map((file) => resolve(root, file)).filter(isSiteModule));
    // Goes from importers to what they import a level at a time, so that the plugins load side by side as they do for esbuild.
    const follow = async (from: readonly string[], goesInto: (path: string) => boolean, keep: (path: string, found: ModulePasses) => void): Promise<void> => {
      for (let level = from; level.length > 0; ) {
        const reads = await Promise.all(
          level.map(async (path) => {
            const { found, targets } = await passesOf(path, isRead);
            const writes = await Promise.all(targets.map(async ({ file, asked }) => asked && (await isWritten(file))));
            return { path, found, targets: targets.filter(({ asked, file }, index) => !asked || writes[index] || isRead(file)), asks: targets.flatMap(({ specifier, file, asked }, index): Ask[] => (asked ? [{ importer: path, specifier, file, written: writes[index] === true }] : [])) };
          }),
        );
        asks.push(reads.flatMap(({ asks }) => asks));
        const next: string[] = [];
        for (const { path, found, targets } of reads) {
          keep(path, found);
          for (const { specifier, file } of targets) {
            files.set(`${path}\n${specifier}`, file);
            if (reached.has(file)) continue;
            reached.add(file);
            next.push(file);
          }
        }
        level = next.filter(goesInto);
      }
    };
    const isPlain = (path: string): boolean => !isBehaviour(path);
    await follow([...reached].filter(isPlain), isPlain, (path, found) => modules.set(path, found));
    // Behaviours give and take no props, and are followed only to what plugins write.
    if (options.siteResolve.plugins.length > 0) await follow([...reached].filter(isBehaviour), () => true, () => undefined);
    const own = [...reached].filter((path) => written.get(path) !== undefined);
    if (asked.size > 0) session.include(new Map([...asked.keys()].map((path) => [path, written.typedName(path)])));
    const plain = own.filter((path) => modules.has(path) && written.get(path)?.compiled !== true);
    await recordOwn(plain);
    const linked = new Map(files);
    const links = linksTo({ live: new Map(), places: new Map(), contexts: new Map(), tags: new Map(), together: new Map(), doubted: new Set(), lost: new Map() });
    const facts = new Map<string, Fact | undefined>();
    const find = (specifier: string, name: string, importer: string): Fact | undefined => {
      const file = fileOf(specifier, importer);
      if (file === undefined) return undefined;
      const key = `${file}\n${name}`;
      if (!facts.has(key)) facts.set(key, findFact(file, name, links));
      return facts.get(key);
    };
    const forget = (path: string): void => {
      nameKeys.delete(path);
      facts.clear();
    };
    const name = (path: string, functions: readonly string[]): void => {
      named.set(path, functions);
      forget(path);
      session.name(path, functions);
    };
    options.progress?.("follow");
    // A function that a tag is given is a component too, and what it passes on may name others.
    let found = followPasses(modules, find);
    for (let changed = true; changed; ) {
      changed = false;
      options.progress?.("follow");
      for (const path of modules.keys()) {
        const given = handedIn(path, found.tags).filter((name) => modules.get(path)?.placed.includes(name));
        const known = named.get(path) ?? [];
        if (given.every((name) => known.includes(name))) continue;
        name(path, [...new Set([...known, ...given])].sort());
        modules.set(path, (await passesOf(path, isRead)).found);
        changed = true;
      }
      options.progress?.("follow");
      for (const [path, given] of givenPlaces(modules, find, found.tags)) {
        const known = shown.get(path) ?? [];
        const more = given.filter(({ at, prop }) => !known.some((one) => one.at === at && one.prop === prop));
        if (more.length === 0) continue;
        const places = [...known, ...more].sort((one, other) => one.at - other.at || (one.prop < other.prop ? -1 : 1));
        shown.set(path, places);
        forget(path);
        session.give(path, places);
        modules.set(path, (await passesOf(path, isRead)).found);
        changed = true;
      }
      if (changed) found = followPasses(modules, find);
    }
    const site = followSite(modules, find, found, () => options.progress?.("follow"));
    last.followed = { site, files: linked, asks, own: plain };
    return site;
  };

  const linkedFacts = new WeakMap<Site, Map<string, Facts>>();
  let following = 0;
  const factsIn = (file: string, site: Site): Facts => {
    const known = linkedFacts.get(site) ?? new Map<string, Facts>();
    linkedFacts.set(site, known);
    const found = known.get(file) ?? linkFacts(file, linksTo(site));
    if (following === 0) known.set(file, found);
    return found;
  };

  const importedFacts = async (path: string, specifiers: readonly string[], site: Site): Promise<Map<string, Facts>> => {
    const follow = async (importer: string, asked: readonly string[]): Promise<void> => {
      for (const specifier of asked) {
        if (fileOf(specifier, importer) !== undefined) continue;
        const file = await resolveSite(specifier, importer);
        if (file === undefined) continue;
        files.set(`${importer}\n${specifier}`, file);
        const { names, stars, uses } = factsOf(file);
        await follow(file, [...names.map((name) => name.specifier), ...stars, ...uses]);
      }
    };
    following += 1;
    try {
      await follow(path, specifiers);
    } finally {
      following -= 1;
    }
    const linked = new Map<string, Facts>();
    for (const specifier of specifiers) {
      const file = fileOf(specifier, path);
      if (file !== undefined) linked.set(specifier, factsIn(file, site));
    }
    return linked;
  };

  const texts = new WeakMap<Site, Readonly<Record<"placedIn" | "liveIn" | "movingIn", (name: string) => readonly string[]>>>();
  const textsOf = (site: Site) => {
    const known = texts.get(site);
    if (known !== undefined) return known;
    const byName = <T>(entries: ReadonlyMap<string, T>, textOf: (name: string, entry: T) => string) => {
      const named = groupedBy([...entries], ([path]) => toRootPath(root, path));
      const made = new Map<string, readonly string[]>();
      return (name: string): readonly string[] => {
        const found = made.get(name) ?? (named.get(name) ?? []).map(([, entry]) => textOf(name, entry));
        made.set(name, found);
        return found;
      };
    };
    const found = {
      placedIn: byName(site.places, (name, components) => JSON.stringify([name, ...[...components].sort(([a], [b]) => (a < b ? -1 : 1)).map(([component, { gives, written, unused, asked, always, runs, gets, inner, linked, late, unfed, deep, holds, hideable, several, apart, through, split, rowed, ends, ids, again, controls, away, calls, heard, filled }]) => [component, gives, unused, asked, always, runs, [...gets].sort(), [...written].sort((a, b) => a - b), inner, linked, late, unfed, deep, holds, hideable, several, apart, through, [...split], rowed, ends, ids, again, away, [...calls].sort(), heard, filled, ...[...controls].sort(([a], [b]) => (a < b ? -1 : 1))])])),
      liveIn: byName(site.live, (name, components) => JSON.stringify([name, ...[...components].map(([component, props]) => [component, ...[...props].map(([prop, { handler, moves, given, settled, echo, text }]) => [prop, handler, moves === true, settled, echo === true, text === true, ...[...given].sort()])])])),
      movingIn: byName(site.contexts, (name, named) => JSON.stringify([name, ...[...named].map(([context, { fields, fixed, first, unread, written, functions, asked, apart, parts }]) => [context, [...asked].sort(), [...apart].map((reader) => toRootPath(root, reader)).sort(), [...parts].map(([reader, tags]) => [toRootPath(root, reader), [...tags].map(([prop, found]) => [prop, [...found].map((one) => toRootPath(root, one)).sort()])]), [...fields.keys()].sort(), [...first].sort(), [...unread].sort(), [...written].sort(), [...functions].map(([field, { readers }]) => [field, ...[...readers].map((reader) => toRootPath(root, reader)).sort()]).sort(([a], [b]) => (String(a) < String(b) ? -1 : 1)), ...[...fixed.keys()].sort()]).sort(([a], [b]) => (String(a) < String(b) ? -1 : 1))])),
    };
    texts.set(site, found);
    return found;
  };

  const compile = async (path: string): Promise<Compiled | PartialMessage[]> => {
    const file = toRootPath(root, path);
    const ids = idsFor(options.ids, srcDir, path);
    followed ??= findFollowed();
    const site = await followed;
    const { live, places, contexts, tags, doubted } = site;
    const lost = site.lost.get(path);
    const values = tagValues(path, site, linksTo(site));
    const handed = handedIn(path, tags);
    const given = values === undefined && handed.length === 0 ? "" : JSON.stringify([handed, [...(values ?? [])].map(([component, held]) => [component, [...held.tags], held.together.map((given) => [...given])])]);
    const own = live.get(path);
    const used = places.get(path);
    const { placedIn, liveIn, movingIn } = textsOf(site);
    const followedBy = (imports: readonly string[]): string => {
      const reached = [...new Set([file, ...imports])];
      const textsIn = (of: (name: string) => readonly string[]): string[] => reached.flatMap(of).sort();
      return [...textsIn(liveIn), "", ...textsIn(placedIn), "", ...textsIn(movingIn), String(doubted.has(path)), JSON.stringify(lost ?? []), given].join("\n");
    };
    const previous = cache.get(file);
    const fresh = previous?.ids === ids && previous.followed === followedBy(previous.imports) && ((own === undefined && contexts.size === 0) || previous.diagnostics.length === 0) && (options.cache !== undefined || previous.analysis.source === session.tree(path).text);
    if (previous !== undefined && fresh) return previous;
    const tree = session.tree(path);
    const errors = session.syntaxErrors(path);
    if (errors.length > 0) return errors.map(({ start, message }) => syntaxMessage(file, tree.text, start, message, written.get(path)?.plugin));
    const pageModule = pages.has(file);
    const rootLayout = options.library === true || file === options.rootLayout;
    const usesFacts = readsFacts(tree, own !== undefined || used !== undefined || doubted.has(path) || (passes.get(path)?.found.components.size ?? 0) > 0);
    const facts = usesFacts ? await importedFacts(path, runtimeImports(tree).filter((specifier) => !cssFilter.test(specifier)), site) : new Map<string, Facts>();
    const trees = new Set<string>();
    const noting: Session = {
      ...session,
      tree(other) {
        if (other !== path) trees.add(toRootPath(root, other));
        return session.tree(other);
      },
    };
    const module = written.get(path);
    const analysed = reading(file, () => analyse({ file, path, root, srcDir, tree, session: noting, queries, pageModule, ids: options.ids, dev: options.dev ?? false, rootLayout, facts, followed: own, contexts: contexts.get(path), tags: values, lost, ...(used === undefined ? {} : { places: used }) }));
    const analysis: Analysis = module === undefined ? analysed : { ...analysed, written: { plugin: module.plugin, address: module.address, resolveDir: module.resolveDir, pluginData: module.pluginData } };
    const emitted = reading(file, () => emitServer({
      file,
      sourceText: tree.text,
      tree,
      model: analysis.diagnostics.some((d) => d.severity === "error") ? undefined : analysis.model,
      pageModule,
      rootLayout,
      library: options.library === true,
      isSite: (specifier) => {
        const target = fileOf(specifier, path);
        return target !== undefined && isSiteModule(target);
      },
      comparesHandlers: options.library !== true && options.testing !== true,
      comparesValues: options.testing !== true,
      package: options.package,
      named: handed,
      treeOf: (other) => noting.tree(resolve(root, other)),
    }));
    const specifiersOf = (ranges: Analysis["model"]["clientImports"]): Set<string> => new Set(ranges.flatMap((range) => importSpecifierAt(tree, range.start) ?? []));
    const clientOnly = specifiersOf(analysis.model.clientOnlyImports);
    const typed = usesFacts || analysis.model.tags.length > 0 || analysis.model.stores.length > 0 || analysis.model.components.some((component) => component.live);
    const imports = await importedFiles(path, typed);
    const compiled: Compiled = {
      ids,
      followed: followedBy(imports),
      typed,
      imports,
      trees: [...trees],
      records: await recordsOf(path, runtimeImports(tree), clientOnly, specifiersOf(analysis.model.clientImports)),
      code: emitted.code,
      ranges: emitted.ranges,
      component: analysis.model.components.length > 0,
      notes: emitted.notes,
      diagnostics: markWritten([...analysis.diagnostics, ...emitted.diagnostics], new Map([[file, analysis]])),
      analysis,
    };
    cache.set(file, compiled);
    compiledCount += 1;
    options.progress?.("compile", compiledCount, places.size === 0 ? undefined : Math.max(compiledCount, passes.size));
    return compiled;
  };

  build.onStart(() => {
    forgetPackages();
    external.clear();
    aliases.forget();
    direct.clear();
    if (options.siblings === undefined) siblings.clear();
    files.clear();
    options.siteResolve.forget();
    resolved.clear();
    followed = undefined;
    options.models.clear();
    record.modules.clear();
    record.codes.clear();
    record.ranges.clear();
    record.assets.clear();
    record.behaviours.clear();
    record.diagnostics.length = 0;
  });

  build.onEnd(({ errors }) => placeInSource(root, errors, written));

  setupApart(build, root, (file, suffix) => ({ path: resolve(root, file), suffix }));
  build.onResolve({ filter: /^stato:render-entry$/ }, () => ({ path: "render-entry", namespace: "stato" }));
  build.onLoad({ filter: /^render-entry$/, namespace: "stato" }, () => ({
    contents: renderEntrySource(options.routes, options.startsApart?.() === true),
    resolveDir: root,
    loader: "js",
  }));
  build.onResolve({ filter: /^stato:start\// }, (args) => ({ path: args.path.slice("stato:".length), namespace: "stato" }));
  build.onLoad({ filter: /^start\//, namespace: "stato" }, (args) => ({ contents: `import * as m from ${JSON.stringify(args.path.replace("start", "."))};\nexport { m };\n`, resolveDir: root, loader: "js" }));

  build.onResolve({ filter: cssFilter }, (args) => {
    const importer = importerPath(args);
    if (importer === undefined) return undefined;
    const path = cssPath(args.path, importer, root, aliases);
    return existsSync(path) ? { path, sideEffects: false } : undefined;
  });
  build.onLoad({ filter: cssFilter, namespace: "file" }, () => ({ contents: "", loader: "js" }));

  const packageFile = (specifier: string, importer: string, asset: boolean): Promise<string | undefined> => {
    const key = `${dirname(importer)}\n${specifier}`;
    const found = packages.get(key) ?? (asset ? resolveInPackage(specifier, importer, root, "browser") : resolveSourcePackage(specifier, importer, root));
    packages.set(key, found);
    return found;
  };

  // TypeScript finds packages from the library alone, so it reads a source package that only the site has where a module of the site imports it.
  const isBuiltFor = (specifier: string, importer: string, path: string): boolean => {
    if (!onlyTheSiteHas(specifier, importer, root) || session.files().some((known) => resolve(known) === resolve(path))) return true;
    const statement = isSiteModule(importer) ? importStatementOf(session.tree(importer), specifier) : undefined;
    const found = refusalOf(
      toRootPath(root, importer),
      { start: statement?.getStart() ?? 0, end: statement?.end ?? 0 },
      `The import of \`${specifier}\`, a source package that is installed for the site and not for this file,`,
      "TypeScript looks for it from this file alone, so its types are not known and it is not compiled.",
      `Install \`${packageNameOf(specifier)}\` for the package of this file, in its \`dependencies\` or \`devDependencies\`.`,
    );
    if (!record.diagnostics.some(({ file, start, code }) => file === found.file && start === found.start && code === found.code)) record.diagnostics.push(found);
    return false;
  };

  build.onResolve({ filter: /^[^./\\]/ }, async ({ path: specifier, importer: from, namespace, resolveDir, kind, pluginData }) => {
    if (from === "" || pluginData instanceof Asking || kind === "entry-point" || ((namespace || "file") !== "file" && resolveDir === "")) return undefined;
    const importer = (namespace || "file") === "file" ? from : besideImporter({ path: from, namespace, resolveDir });
    const key = `${dirname(importer)}\n${specifier}`;
    const asset = assetFilter.test(specifier);
    // Asked of esbuild only where something else than a package may have the name, since each question waits for its next answer.
    const isPackage = async (): Promise<boolean> => {
      const claimed = await options.siteResolve.claim(specifier, { path: from, namespace: namespace || "file", resolveDir, pluginData });
      if (claimed !== undefined && asset) return false;
      const ask = async (): Promise<boolean> => {
        const own = await build.resolve(specifier, { kind, importer: from, namespace, resolveDir, pluginData: new Asking(pluginData) });
        // An import of the package's own name for another keeps that name, which Node looks up in the same place.
        return own.external && (own.path === specifier || specifier.startsWith("#"));
      };
      if (claimed !== undefined || !options.siteResolve.standard() || pluginData !== undefined) return ask();
      if (!specifier.startsWith("#") && aliases.targets(specifier, importer) === undefined) return true;
      const scope = JSON.stringify([specifier, kind, packageFolderOf(importer), aliases.configOf(importer)]);
      const answer = external.get(scope) ?? ask();
      external.set(scope, answer);
      return answer;
    };
    if (asset && !(await isPackage())) return undefined;
    // For the browser, as in the client build, so that both give one address.
    const found = packageFile(specifier, importer, asset);
    let unread: Message[] = [];
    const path = await found.catch((error: unknown) => {
      const { errors = [] } = error as Partial<BuildFailure>;
      unread = asset ? errors.map((message) => ({ ...message, pluginName: importErrorSource, location: null })) : configErrors(errors);
      return undefined;
    });
    if (path === undefined) packages.delete(key);
    if (unread.length > 0) return { errors: unread };
    if (path !== undefined) {
      if (asset || isBuiltFor(specifier, importer, path)) return { path };
      return { path: specifier, external: true };
    }
    if (options.runsIn === undefined || !["import-statement", "dynamic-import"].includes(kind) || /^(?:statosphere(?:\/|$)|[a-z][a-z\d+.-]*:)/i.test(specifier) || isBuiltin(specifier) || !isOutside(root, importer)) return undefined;
    return (await isPackage()) ? { path: importedFrom(specifier, importer, options.runsIn), external: true } : undefined;
  });

  build.onLoad({ filter: assetFilter, namespace: "file" }, (args) =>
    loadAsset(args.path, options, (path, contents) => record.assets.set(path, contents)),
  );

  const resolveFile = (specifier: string, importer: string): Promise<string | undefined> => {
    const key = `${importer}\n${specifier}`;
    const found = resolved.get(key) ?? findFile(specifier, importer);
    resolved.set(key, found);
    return found;
  };

  const fileAt = (address: ModuleAddress): string => (address.namespace === "file" && isSiteModule(address.path) ? address.path : written.pathOf(address));

  const findFile = async (specifier: string, importer: string): Promise<string | undefined> => {
    const from = written.importer(importer);
    if (from === undefined) return undefined;
    const claimed = await options.siteResolve.claim(specifier, from);
    if (claimed !== undefined) return claimed.found && fileAt(claimed.found);
    const beside = besideImporter(from);
    const sibling = options.siteResolve.standard() ? siblings.find(aliases.asRelative(specifier, beside) ?? specifier, beside) : undefined;
    if (sibling !== undefined) return sibling;
    if (options.siteResolve.standard() && from.pluginData === undefined && /^[^./\\#]/.test(specifier) && !isAbsolute(specifier) && !assetFilter.test(specifier) && !specifier.startsWith("stato:")) {
      const found = await packageFile(specifier, beside, false).catch(() => undefined);
      if (found !== undefined && isBuiltFor(specifier, beside, found)) return found;
      if (found === undefined && aliases.targets(specifier, beside) === undefined) return undefined;
    }
    const resolved = await build.resolve(specifier, { kind: "import-statement", importer: from.path, namespace: from.namespace, resolveDir: from.resolveDir, pluginData: from.pluginData });
    const unread = configErrors(resolved.errors);
    if (unread.length > 0) throw new UnreadConfig(unread);
    return resolved.errors.length > 0 || resolved.external ? undefined : fileAt(resolved);
  };

  const resolveSite = async (specifier: string, importer: string): Promise<string | undefined> => {
    const path = await resolveFile(specifier, importer);
    return path !== undefined && isOurs(path) ? path : undefined;
  };

  const besideOf = (path: string): string => {
    const from = written.importer(path);
    return from === undefined ? path : besideImporter(from);
  };

  // A stylesheet by its name, or by one that `imports` of package.json or `paths` lead to it.
  const sheetOf = async (specifier: string, importer: string): Promise<ModuleImport | undefined> => {
    const path = cssFilter.test(specifier) ? cssPath(specifier, besideOf(importer), root, aliases) : await resolveFile(specifier, importer);
    return path !== undefined && cssFilter.test(path) ? { kind: "css", file: toRootPath(root, path) } : undefined;
  };

  const clientCss = async (path: string, seen: Set<string>): Promise<ModuleImport[]> => {
    if (seen.has(path)) return [];
    seen.add(path);
    const tree = session.tree(path);
    if (holdsComponent(tree)) return [];
    const found: ModuleImport[] = [];
    for (const specifier of runtimeImports(tree)) {
      const sheet = await sheetOf(specifier, path);
      if (sheet !== undefined) {
        found.push(sheet);
        continue;
      }
      const resolved = await resolveSite(specifier, path);
      if (resolved !== undefined) found.push(...(await clientCss(resolved, seen)));
    }
    return found;
  };

  const typedImports = (importer: string): Promise<(string | undefined)[]> => {
    const known = direct.get(importer);
    if (known !== undefined) return known;
    const specifiers = isOurs(importer) ? allImports(session.tree(importer)).filter((specifier) => !cssFilter.test(specifier)) : [];
    const found = Promise.all(specifiers.map((specifier) => resolveFile(specifier, importer)));
    direct.set(importer, found);
    return found;
  };

  const importedFiles = async (path: string, deep: boolean): Promise<string[]> => {
    if (options.cache === undefined) return [];
    const seen = new Set([path]);
    for (const importer of seen) {
      if (importer !== path && !deep) break;
      for (const file of await typedImports(importer)) if (file !== undefined && (isOurs(file) || (!written.isVirtual(file) && isTyped(file)))) seen.add(file);
    }
    seen.delete(path);
    return [...seen].map((file) => toRootPath(root, file));
  };

  const readsOf = (paths: Iterable<string>, own: string): Pick<ModuleRecord, "reads"> => {
    const reads = [...new Set(paths)].filter((path) => path !== own).map((path) => toRootPath(root, path));
    return reads.length === 0 ? {} : { reads };
  };

  const recordsOf = async (path: string, specifiers: readonly string[], clientOnly: ReadonlySet<string>, client: ReadonlySet<string>): Promise<Pick<ModuleRecord, "imports" | "reads">> => {
    const reads = new Set<string>();
    const records: ModuleImport[] = [];
    const seen = new Set<string>([path]);
    for (const specifier of specifiers) {
      const sheet = await sheetOf(specifier, path);
      if (sheet !== undefined) {
        records.push(sheet);
        continue;
      }
      const resolved = await resolveSite(specifier, path);
      if (resolved === undefined) continue;
      records.push({ kind: "module", file: toRootPath(root, resolved) });
      if (client.has(specifier)) reads.add(resolved);
      if (clientOnly.has(specifier)) records.push(...(await clientCss(resolved, seen)));
    }
    return { imports: records, ...readsOf([...reads, ...seen], path) };
  };

  build.onLoad({ filter: siteModuleFilter }, async (args) => {
    if (args.namespace !== "file" || !isSiteModule(args.path)) return undefined;
    const file = toRootPath(root, args.path);
    const written = options.written?.get(file);
    if (written !== undefined) return { contents: written, loader: "ts", resolveDir: dirname(args.path) };
    if (isBehaviour(args.path)) {
      followed ??= findFollowed();
      await followed;
      record.behaviours.add(file);
      const seen = new Set<string>();
      const imports = await clientCss(args.path, seen);
      record.modules.set(file, { component: true, imports, ...readsOf(seen, args.path) });
      const { id } = behaviourOf({ file, root, srcDir, ids: options.ids, dev: options.dev ?? false });
      return { contents: behaviourStub(id, file), loader: "js", resolveDir: dirname(args.path) };
    }
    return load(args.path, dirname(args.path));
  });

  const load = async (path: string, resolveDir: string): Promise<OnLoadResult> => {
    const file = toRootPath(root, path);
    const compiled = await compile(path).catch((error: unknown) => {
      if (error instanceof UnreadConfig) return error.messages;
      throw error;
    });
    if ("length" in compiled) return { errors: compiled };
    options.models.set(file, compiled.analysis);
    record.codes.set(file, compiled.code);
    record.ranges.set(file, compiled.ranges);
    record.modules.set(file, { component: compiled.component, ...(compiled.notes ? { notes: true } : {}), ...(written.get(path) === undefined ? {} : { written: true }), ...compiled.records });
    const isKnown = (found: Diagnostic): boolean => record.diagnostics.some(({ code, file, start }) => code === found.code && file === found.file && start === found.start);
    record.diagnostics.push(...compiled.diagnostics.filter((found) => !isKnown(found)));
    return { contents: compiled.code, loader: "ts", resolveDir };
  };

  options.siteResolve.transform(async (address, result) => {
    const path = placeOf(root, address);
    const resolveDir = folderOf(root, address, result.resolveDir);
    if (options.written !== undefined) {
      const contents = options.written.get(toRootPath(root, path));
      return contents === undefined ? undefined : { ...result, contents, loader: "ts", resolveDir };
    }
    followed ??= findFollowed();
    await followed;
    return written.get(path)?.compiled === true ? { ...result, ...(await load(path, resolveDir)) } : undefined;
  });
}

// An entry whose modules run in functions, in the order of their imports: a `require` that is never called makes esbuild write them so, and is dropped.
const inFunctions = (contents: string): string => contents + [...contents.matchAll(/^(?:import|export)\b[^"]*("[^"\n]*");/gm)].map(([, specifier], at) => `const once${at} = () => require(${specifier});\n`).join("");

export const frameEntryPath = "stato:own/frame";

// One component has an entry for each set of forms that a page shows inside it.
export const componentKey = ({ id, shown }: Pick<LiveComponent, "id" | "shown">): string => (shown === undefined ? id : [id, ...shown].join("+"));

export function componentEntryPath(component: Pick<LiveComponent, "id" | "shown">): string {
  return `stato:component/${componentKey(component)}`;
}

const ownFile = fileURLToPath(import.meta.url);

const besideCompiler = (...path: readonly string[]): string => `${resolve(dirname(ownFile), "..", ...path)}${extname(ownFile)}`;

function helperFile(name: string): string {
  const file = besideCompiler("client", name);
  if (!/^[a-z-]+$/.test(name) || statSync(file, { throwIfNoEntry: false })?.isFile() !== true) {
    throw new Error(`StatoSphere has no browser helper named ${JSON.stringify(name)}: ${file} is not a file.`);
  }
  return file;
}

export const partSuffix = "?part=";
const ownSuffix = "?own=";
const formNumber = /\$\$\d+$/;
export const variantSuffix = /\?(?:part|own)=.*$/;

const stub = (part: string) => ({ contents: `export const $${part} = () => {};\nexport const $on_${part} = () => {};`, loader: "js" as const });

function setupClient(build: PluginBuild, options: ClientPluginOptions): void {
  const { root, session } = options;
  const aliases = aliasesOf(root, session);
  const byId = new Map(options.components.map((component) => [componentKey(component), component]));
  const emitted = new WeakMap<Analysis, Map<string, string>>();
  build.onStart(() => options.siteResolve?.forget());

  build.onResolve({ filter: /.*/ }, async (args) => {
    if (args.importer === "" || isAskedAgain(args.pluginData)) return undefined;
    const importer = placeOf(root, { path: args.importer, namespace: args.namespace, suffix: "" });
    const provided = options.siteResolve !== undefined && session.provides(importer);
    if (args.namespace !== "file" && !provided) return undefined;
    if (!isNodeModule(args.path)) {
      if (!isBuiltin(args.path)) return undefined;
      const { resolveDir, kind, importer, namespace } = args;
      const found = await build.resolve(args.path, { resolveDir, kind, importer, namespace, pluginData: new Asking(args.pluginData) });
      if (found.errors.length === 0) return undefined;
    }
    const statement = provided || isSiteModule(importer) ? importStatementOf(session.tree(importer), args.path) : undefined;
    const file = toRootPath(root, importer);
    options.diagnostics.push(nodeImport(file, statement?.getStart() ?? 0, statement?.end ?? 0, args.path));
    return { path: args.path, external: true };
  });

  build.onResolve({ filter: /^statosphere(?:\/|$)/ }, async ({ path, kind, importer, pluginData }) => {
    if (importer === "" || isAskedAgain(pluginData)) return undefined;
    const found = await build.resolve(path, { kind, importer, resolveDir: root, pluginData: new Asking(pluginData) });
    return found.errors.length === 0 ? found : undefined;
  });
  findInSite(build, root);

  if (options.removable === true) {
    // One module for the frame script and every chunk, so that they share the running instance.
    const own: Readonly<Record<string, string>> = { record: besideCompiler("dev", "browser", "record"), frame: besideCompiler("mount", "frame"), window: besideCompiler("mount", "window") };
    build.onResolve({ filter: /^stato:(dev|own\/frame)$/ }, ({ path }) => ({ path: path === frameEntryPath ? "own/frame" : "own/record", namespace: "stato" }));
    build.onResolve({ filter: /\/(record|window)\.[jt]s$/, namespace: "stato" }, ({ path, importer }) =>
      importer.startsWith("own/") ? { path: `own/${basename(path, extname(path))}`, namespace: "stato" } : undefined,
    );
    build.onLoad({ filter: /^own\//, namespace: "stato" }, (args) => ({
      contents: readFileSync(own[args.path.slice("own/".length)] as string, "utf8"),
      loader: extname(ownFile) === ".ts" ? "ts" : "js",
    }));
  } else build.onResolve({ filter: /^stato:dev$/ }, () => ({ path: options.devUrl ?? devModule, external: true }));

  const helperFor = (name: string): string =>
    name === "context" && [...options.models().values()].some(({ model }) => model.components.some(({ live, rootless }) => live && rootless)) ? "context-scopes" : name;
  build.onResolve({ filter: /^stato:helper\// }, ({ path }) => ({ path: `helper/${helperFor(path.slice("stato:helper/".length))}`, namespace: "stato", sideEffects: false }));
  build.onLoad({ filter: /^helper\//, namespace: "stato" }, (args) => ({
    contents: readFileSync(helperFile(args.path.slice("helper/".length)), "utf8"),
    loader: extname(ownFile) === ".ts" ? "ts" : "js",
  }));

  const writtenAt = (file: string): ModuleAddress | undefined => options.models().get(file)?.written?.address;
  build.onResolve({ filter: /^stato:written\// }, (args) => writtenAt(args.path.slice("stato:written/".length)));

  // The names of the module scope of a module whose components are written apart. A name that may be assigned cannot be imported and assigned, so such a module stays whole.
  const splitNames = (file: string): readonly string[] | undefined => {
    const model = options.split?.().has(file) === true && writtenAt(file) === undefined ? options.models().get(file)?.model : undefined;
    if (model === undefined || model.components.filter(({ live }) => live).length < 2) return undefined;
    const kept = [...session.tree(resolve(root, file)).statements].filter((statement) => model.clientScope.some(({ start, end }) => statement.pos <= start && end <= statement.end));
    return kept.some(isAssignable) ? undefined : [...new Set(kept.flatMap(topLevelNames))];
  };

  setupApart(build, root, (file, suffix) => fileAt(file, suffix));
  build.onResolve({ filter: /^stato:component\// }, (args) => ({ path: args.path.slice("stato:".length), namespace: "stato" }));
  build.onLoad({ filter: /^component\//, namespace: "stato" }, (args) => {
    const component = byId.get(args.path.slice("component/".length));
    if (component === undefined) throw new Error(`No live component has the id in ${args.path}.`);
    const whole = component.behaviour === true ? undefined : composed(options.models(), component.file, component.name, component.shown && new Set(component.shown));
    const written = options.once?.().has(`stato:${args.path}`) === true ? inFunctions : (contents: string): string => contents;
    if (whole !== undefined) return { contents: written(whole), resolveDir: root, loader: "js" };
    const module = writtenAt(component.file) === undefined ? resolve(root, component.file).split(sep).join("/") : `stato:written/${component.file}`;
    return {
      contents:
        written(component.behaviour === true
          ? options.devUrl !== undefined
            ? `import attach from ${JSON.stringify(module)};\nexport default (root) => { const p = root.dataset.p && JSON.parse(root.dataset.p), go = () => { end = attach(root, p); }; let end; root.$h ? root.$h(go) : go(); return () => end?.(); };\n`
            : `import attach from ${JSON.stringify(module)};\nexport default (root) => attach(root, root.dataset.p && JSON.parse(root.dataset.p));\n`
          : `export { $${component.name} as default } from ${JSON.stringify(splitNames(component.file) === undefined ? module : `${ownPrefix}${component.file}#${component.name}`)};\n`),
      resolveDir: root,
      loader: "js",
    };
  });

  build.onResolve({ filter: cssFilter }, (args) => {
    const importer = importerPath(args);
    if (importer === undefined) return undefined;
    const path = cssPath(args.path, importer, root, aliases);
    return existsSync(path) ? { path, sideEffects: false } : undefined;
  });
  build.onLoad({ filter: cssFilter, namespace: "file" }, () => ({ contents: "", loader: "js" }));
  build.onLoad({ filter: assetFilter, namespace: "file" }, (args) =>
    loadAsset(args.path, options, (path, contents) => {
      options.assets.set(path, contents);
      options.assetsBySource?.set(toRootPath(root, args.path), path);
    }),
  );

  build.onResolve({ filter: /^stato:part\// }, (args) => {
    const [file = "", name = ""] = args.path.slice(partPrefix.length).split("#");
    return writtenAt(file) === undefined ? { path: resolve(root, file), suffix: `${partSuffix}${name}` } : { path: `written-part/${file}#${name}`, namespace: "stato" };
  });

  // esbuild keeps what the first import of a module says of its side effects, so every way to a module gives the answer of esbuild.
  const effects = new Map<string, Promise<boolean>>();
  build.onStart(() => effects.clear());
  const plainEffects = (path: string): Promise<boolean> | undefined => {
    const found = existsSync(path) ? sideEffectsOf(path) : undefined;
    return found === undefined ? undefined : Promise.resolve(found);
  };
  const fileAt = async (file: string, suffix?: string) => {
    const path = resolve(root, file);
    const asked = effects.get(path) ?? plainEffects(path) ?? build.resolve(path, { kind: "import-statement", resolveDir: root, pluginData: new Asking(undefined) }).then(({ sideEffects }) => sideEffects);
    effects.set(path, asked);
    return { path, sideEffects: await asked, ...(suffix === undefined ? {} : { suffix }) };
  };
  // The address is part of the hash in the name of a chunk, so it holds no number of a form, which another page can change.
  const addressOf = ({ name, variant, id }: { name: string; variant: string; id: string }): string => `${name.replace(formNumber, "")}${variant === "" ? "" : `$$${id}`}`;
  const formAt = (file: string, address: string): string => options.models().get(file)?.model.components.find((component) => addressOf(component) === address)?.name ?? address;
  const ownAt = (file: string, name: string) => {
    const component = options.models().get(file)?.model.components.find((one) => one.name === name);
    return fileAt(file, `${ownSuffix}${component === undefined ? name : addressOf(component)}`);
  };
  build.onResolve({ filter: /^stato:own\/.*#/ }, ({ path }) => {
    const [file = "", name = ""] = path.slice(ownPrefix.length).split("#");
    return ownAt(file, name);
  });

  build.onResolve({ filter: /^stato:core\// }, async ({ path }) => {
    const [file = "", name = ""] = path.slice(corePrefix.length).split("#");
    return writtenAt(file) ?? (splitNames(file) === undefined ? fileAt(file) : ownAt(file, name));
  });

  const storeModules = new Map<string, Analysis | undefined>();
  build.onStart(() => {
    storeModules.clear();
  });
  const analyseStores = (file: string, path: string): Analysis | undefined => {
    if (!storeModules.has(path)) storeModules.set(path, storesOf(file, path));
    return storeModules.get(path);
  };
  const storesOf = (file: string, path: string): Analysis | undefined => {
    const tree = session.tree(path);
    if (!tree.text.includes("$store") && !tree.text.includes("$context")) return undefined;
    const analysis = analyse({ file, root, srcDir: options.srcDir, tree, session, queries: options.queries, pageModule: false });
    options.diagnostics.push(...analysis.diagnostics);
    return analysis.diagnostics.some(({ severity }) => severity === "error") ? undefined : analysis;
  };

  const partOf = (path: string, part: string, resolveDir: string, pluginData?: unknown): OnLoadResult => {
    const file = toRootPath(root, path);
    const whole = options.models().get(file);
    const { hideable, filled, heard } = whole?.model.components.find(({ name }) => name === part) ?? {};
    const { model, source, diagnostics } = analyse({ file, root, srcDir: options.srcDir, tree: session.tree(path), session, queries: options.queries, pageModule: false, dev: options.devUrl !== undefined, facts: whole?.facts, part, hideable, filled, heard });
    options.diagnostics.push(...diagnostics);
    if (diagnostics.some(({ severity }) => severity === "error")) return stub(part);
    const url = options.plainUrls ? undefined : model.components.flatMap(({ lists }) => lists).flatMap(({ bindings }) => bindings).find(({ target }) => target.kind === "url");
    if (url !== undefined) {
      options.diagnostics.push(
        refusalOf(
          file,
          url.expression,
          `A URL that a client-list row fills in the component \`${part}\`, on a site with a \`base\` or with \`urls: "file"\`,`,
          "The build rewrites the links of such a site, and the browser would write this one as it stands.",
          `Write the element with the link in the row itself, in the place of \`<${part}>\`, and give its address whole, with the \`base\` in it: the build writes that one as it stands too.`,
        ),
      );
      return stub(part);
    }
    const { code, ranges } = emitPart({ sourceText: source, model });
    return { contents: options.sourceMaps === true ? withSourceMap(basename(path), source, code, ranges) : code, loader: "ts", resolveDir, pluginData: new OfPart(pluginData, model.clientReads) };
  };

  build.onLoad({ filter: /^written-part\//, namespace: "stato" }, (args) => {
    const [file = "", part = ""] = args.path.slice("written-part/".length).split("#");
    const from = options.models().get(file)?.written;
    return partOf(resolve(root, file), part, from?.resolveDir ?? root, from?.pluginData);
  });

  const wholeOf = (path: string, resolveDir: string, own?: string): OnLoadResult | undefined => {
    const file = toRootPath(root, path);
    const analysis = options.models().get(file) ?? analyseStores(file, path);
    if (analysis === undefined) return undefined;
    const { model, source } = analysis;
    // The browser runs any other module as it is written, and has no `$context`.
    if (!hasVariant(model) && model.contexts.length === 0) return undefined;
    const names = splitNames(file);
    const variants = emitted.get(analysis) ?? new Map<string, string>();
    emitted.set(analysis, variants);
    const open = new Set(model.components.filter((component) => isOpen(options.models(), component)));
    // Whether a component returns one of several depends on other modules too.
    const variant = JSON.stringify([own, ...[...open].map(({ name }) => name)]);
    let contents = variants.get(variant);
    if (contents === undefined) {
      const isSplit = names !== undefined && own !== undefined;
      const { code, ranges } = names !== undefined && own === undefined ? { code: emitWhole({ sourceText: source, model }), ranges: [] } : emitClient({ sourceText: source, model, open, ...(isSplit ? { split: { names, own } } : {}) });
      contents = options.sourceMaps === true ? withSourceMap(basename(path), source, code, ranges) : code;
      variants.set(variant, contents);
    }
    return { contents, loader: !hasVariant(model) && path.endsWith("x") ? "tsx" : "ts", resolveDir };
  };

  const { beside = new Map<string, PlainFile | undefined>() } = options;
  const besideOf = async (specifier: string, { path: importer, namespace }: { path: string; namespace: string }): Promise<ResolveResult | undefined> => {
    if (namespace !== "file" || options.siteResolve?.standard() === false) return undefined;
    const key = `${dirname(importer)}\n${specifier}`;
    if (!beside.has(key)) beside.set(key, plainFile(specifier, importer));
    const found = beside.get(key);
    if (found === undefined) return undefined;
    const claimed = await options.siteResolve?.claim(specifier, { path: importer, namespace, resolveDir: dirname(importer) });
    return claimed === undefined ? { errors: [], warnings: [], ...found, external: false, namespace: "file", suffix: "", pluginData: undefined } : undefined;
  };

  setupReexports(build, {
    errorSource: importErrorSource,
    besideOf,
    scopeOf({ path, namespace, suffix }) {
      if (namespace !== "file" || suffix !== "" || !isSiteModule(path)) return undefined;
      const file = toRootPath(root, path);
      return splitNames(file) === undefined ? undefined : ownAt(file, "");
    },
    moduleAt({ path: given, namespace }): ClientModule | undefined {
      const isPart = namespace === "stato" && given.startsWith("written-part/");
      const path = isPart ? resolve(root, given.slice("written-part/".length).split("#")[0] ?? "") : placeOf(root, { path: given, namespace, suffix: "" });
      if (!session.provides(path) && (namespace !== "file" || !isSiteModule(path))) return undefined;
      const file = toRootPath(root, path);
      const analysis = options.models().get(file) ?? analyseStores(file, path);
      return { file, tree: session.tree(path), model: analysis?.model, resolveDir: analysis?.written?.resolveDir ?? (namespace === "file" ? dirname(path) : undefined), pluginData: analysis?.written?.pluginData };
    },
  });

  build.onLoad({ filter: siteModuleFilter }, ({ path, namespace, suffix }) => {
    if (namespace !== "file" || !isSiteModule(path)) return undefined;
    return reading(toRootPath(root, path), () => {
      if (suffix.startsWith(ownSuffix)) return wholeOf(path, dirname(path), formAt(toRootPath(root, path), suffix.slice(ownSuffix.length)));
      return suffix.startsWith(partSuffix) ? partOf(path, suffix.slice(partSuffix.length), dirname(path)) : wholeOf(path, dirname(path));
    });
  });

  options.siteResolve?.transform(async (address, result) => {
    const path = placeOf(root, address);
    if (!session.provides(path)) return undefined;
    const found = wholeOf(path, folderOf(root, address, result.resolveDir));
    return found && { ...result, ...found };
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
  findInSite(build, options.root);
}

export function statoPlugin(options: PluginOptions): Plugin {
  const state = options.mode === "server" ? serverState(options) : undefined;
  return {
    name: "statosphere",
    setup(build) {
      if (options.mode === "server") setupServer(build, options, state ?? serverState(options));
      else if (options.mode === "client") setupClient(build, options);
      else setupCss(build, options);
    },
  };
}
