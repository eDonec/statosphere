import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import type { ImporterAddress, ModuleAddress, PluginScript, SiteResolve } from "./site-resolve.ts";
import type { Session } from "./ts/session.ts";

export interface PluginModule extends PluginScript {
  address: ModuleAddress;
}

// The modules that plugins of the site write, each under a path in the root of the site that names no file unless it is one.
export interface PluginModules {
  pathOf(address: ModuleAddress): string;
  get(path: string): PluginModule | undefined;
  isVirtual(path: string): boolean;
  mayRead(path: string): boolean;
  // Asks the plugins for a module again, and says whether they write it and whether its text is new.
  read(path: string): Promise<{ written: boolean; changed: boolean }>;
  importer(path: string): ImporterAddress | undefined;
}

function nameOf(root: string, { path, namespace, suffix }: ModuleAddress): string {
  const inside = isAbsolute(path) ? relative(root, path) : path;
  const plain = (isAbsolute(inside) ? path : inside).split(sep).join("/") + suffix;
  return namespace === "file" ? plain : `${namespace}:${plain}`;
}

export function createPluginModules(root: string, session: Session, siteResolve: SiteResolve): PluginModules {
  const placed = new Map<string, ModuleAddress>();
  const modules = new Map<string, PluginModule>();
  const addressOf = (path: string): ModuleAddress => placed.get(path) ?? { path, namespace: "file", suffix: "" };
  return {
    pathOf(address) {
      if (address.namespace === "file" && address.suffix === "" && address.pluginData === undefined) return address.path;
      const path = address.namespace === "file" && address.suffix === "" ? address.path : resolve(root, nameOf(root, address));
      placed.set(path, address);
      return path;
    },
    get: (path) => modules.get(path),
    isVirtual: (path) => addressOf(path).namespace !== "file" || addressOf(path).suffix !== "",
    mayRead: (path) => siteResolve.loads(addressOf(path)),
    async read(path) {
      const address = addressOf(path);
      const script = await siteResolve.script(address);
      const changed = session.provide(path, script);
      if (script === undefined) modules.delete(path);
      else modules.set(path, { ...script, address });
      return { written: script !== undefined, changed };
    },
    importer(path) {
      const module = modules.get(path);
      if (module === undefined) return { path, namespace: "file", resolveDir: dirname(path) };
      const { address, resolveDir } = module;
      return resolveDir === undefined ? undefined : { path: address.path, namespace: address.namespace, resolveDir };
    },
  };
}

// A file that would import by path what a module of a plugin imports.
export const besideImporter = ({ path, namespace, resolveDir }: ImporterAddress): string => (namespace === "file" && dirname(path) === resolveDir ? path : join(resolveDir, "module.ts"));
