import { existsSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import type { Diagnostic } from "./diagnostics/index.ts";
import type { ImporterAddress, ModuleAddress, PluginScript, SiteResolve } from "./site-resolve.ts";
import { isJsxElement, isJsxFragment, isJsxSelfClosingElement, runeOf, type SourceFile, walk } from "./ts/nodes.ts";
import type { Session } from "./ts/session.ts";

export interface PluginModule extends PluginScript {
  address: ModuleAddress;
  // Whether it holds JSX or a rune, and so is compiled as a file of the site is.
  compiled: boolean;
}

// Kept with what is known of a module that a plugin wrote.
export type Written = Pick<PluginModule, "plugin" | "address" | "resolveDir">;

// The modules that plugins of the site write, each under a path in the root of the site that names no file unless it is one.
export interface PluginModules {
  pathOf(address: ModuleAddress): string;
  get(path: string): PluginModule | undefined;
  // The module that esbuild calls so in an error or its metafile.
  byInput(input: string): { file: string; module: PluginModule } | undefined;
  isVirtual(path: string): boolean;
  mayRead(path: string): boolean;
  // Asks the plugins for a module again, and says whether they write it and whether its text is new.
  read(path: string): Promise<{ written: boolean; changed: boolean }>;
  // The name the module has in the TypeScript project, where it is compiled.
  typedName(path: string): string | undefined;
  importer(path: string): ImporterAddress | undefined;
}

function nameOf(root: string, { path, namespace, suffix }: ModuleAddress): string {
  const inside = isAbsolute(path) ? relative(root, path) : path;
  const plain = (isAbsolute(inside) ? path : inside).split(sep).join("/") + suffix;
  return namespace === "file" ? plain : `${namespace}:${plain}`;
}

export const isPlainFile = ({ namespace, suffix }: ModuleAddress): boolean => namespace === "file" && suffix === "";

export const placeOf = (root: string, address: ModuleAddress): string => (isPlainFile(address) ? address.path : resolve(root, nameOf(root, address)));

// What esbuild calls the module in its metafile.
export function inputOf(root: string, { path, namespace, suffix }: ModuleAddress): string {
  return namespace === "file" ? nameOf(root, { path, namespace, suffix }) : `${namespace}:${path}${suffix}`;
}

export function markWritten(diagnostics: readonly Diagnostic[], models: ReadonlyMap<string, { source: string; written?: Written }>): Diagnostic[] {
  return diagnostics.map((found) => {
    const { source, written } = models.get(found.file) ?? {};
    return source === undefined || written === undefined ? found : { ...found, written: { plugin: written.plugin, source } };
  });
}

function holdsSyntax(tree: SourceFile): boolean {
  let found = false;
  walk(tree, (node) => {
    found ||= isJsxElement(node) || isJsxSelfClosingElement(node) || isJsxFragment(node) || runeOf(node) !== undefined;
    return found ? false : undefined;
  });
  return found;
}

export function createPluginModules(root: string, session: Session, siteResolve: SiteResolve): PluginModules {
  const placed = new Map<string, ModuleAddress>();
  const modules = new Map<string, PluginModule>();
  const addressOf = (path: string): ModuleAddress => placed.get(path) ?? { path, namespace: "file", suffix: "" };
  return {
    pathOf(address) {
      const path = placeOf(root, address);
      if (!isPlainFile(address) || address.pluginData !== undefined) placed.set(path, address);
      return path;
    },
    get: (path) => modules.get(path),
    byInput(input) {
      const module = [...modules.values()].find(({ address }) => inputOf(root, address) === input);
      return module && { file: nameOf(root, module.address), module };
    },
    isVirtual: (path) => !isPlainFile(addressOf(path)),
    mayRead: (path) => siteResolve.loads(addressOf(path)),
    async read(path) {
      const address = addressOf(path);
      const script = await siteResolve.script(address);
      const known = modules.get(path);
      const changed = session.provide(path, script);
      if (script === undefined) modules.delete(path);
      else modules.set(path, { ...script, address, compiled: changed || known === undefined ? holdsSyntax(session.tree(path)) : known.compiled });
      return { written: script !== undefined, changed };
    },
    typedName(path) {
      const module = modules.get(path);
      if (module?.compiled !== true) return undefined;
      const { address, resolveDir = root, loader } = module;
      const base = address.namespace === "file" ? path : join(resolveDir, toFileName(nameOf(root, address)));
      const ending = loader === "ts" ? ".ts" : ".tsx";
      return existsSync(base + ending) ? `${base}~${ending}` : base + ending;
    },
    importer(path) {
      const module = modules.get(path);
      if (module === undefined) return { path, namespace: "file", resolveDir: dirname(path) };
      const { address, resolveDir } = module;
      return resolveDir === undefined ? undefined : { path: address.path, namespace: address.namespace, resolveDir };
    },
  };
}

const toFileName = (name: string): string => name.replace(/[^\w.-]/g, (char) => `~${char.charCodeAt(0).toString(16)}`);

// A file that would import by path what a module of a plugin imports.
export const besideImporter = ({ path, namespace, resolveDir }: ImporterAddress): string => (namespace === "file" && dirname(path) === resolveDir ? path : join(resolveDir, "module.ts"));
