import type { OnResolveArgs, PluginBuild, ResolveResult } from "esbuild";
import type { ModuleModel } from "./analyse/model.ts";
import { Asking, Following } from "./site-resolve.ts";
import { exportedComponents, exportEdges, exportNodes, identifiersIn, type SourceFile, valueImports } from "./ts/nodes.ts";
import { isWithin, rangeOf } from "./analyse/index.ts";

export interface ClientModule {
  file: string;
  tree: SourceFile;
  // What the server build or a store found of it, or nothing for a module that is bundled as it is written.
  model: ModuleModel | undefined;
  resolveDir: string | undefined;
  pluginData: unknown;
}

export interface ReexportOptions {
  // The name that the command line knows such an error by.
  errorSource: string;
  // The module at an address, or nothing for one that is no module of the site.
  moduleAt(address: { path: string; namespace: string }): ClientModule | undefined;
}

interface Found {
  target: string;
  name: string;
  // Whether a client variant, which has no re-export, stands on the way.
  isLeftOut: boolean;
  // The module whose client variant does not have the name either, though the module exports it.
  without?: string;
}

const compiled = /^(?:stato:|statosphere(?:\/|$))|\.css$/;

// Whether the browser gets the client variant of a module, as `emitClient` decides it.
const isVariant = (model: ModuleModel | undefined): boolean => model !== undefined && (model.clientScope.length > 0 || model.components.some(({ live }) => live));

export const hasVariant = (model: ModuleModel): boolean => model.stores.length > 0 || model.components.some(({ live }) => live);

function lacks({ tree, model }: ClientModule, name: string): boolean {
  if (model === undefined || !hasVariant(model) || exportedComponents(tree).has(name)) return false;
  const nodes = exportNodes(tree, name).map(rangeOf);
  return nodes.length > 0 && ![...model.clientScope, ...model.clientExports.flat()].some((kept) => nodes.some((node) => isWithin(kept, node)));
}

const keyOf = ({ path, namespace, suffix }: ResolveResult): string => `${namespace}:${path}${suffix}`;

export function setupReexports(build: PluginBuild, { moduleAt, errorSource }: ReexportOptions): void {
  // Only what is settled: a plugin that asks esbuild from its own `onResolve` would wait for itself.
  const resolved = new Map<string, string | undefined>();
  const targets = new Map<string, ResolveResult>();
  const written = new Map<string, string>();
  build.onStart(() => {
    for (const map of [resolved, targets, written]) map.clear();
  });

  const resolve = async (specifier: string, { path: importer, namespace }: { path: string; namespace: string }, resolveDir: string | undefined, pluginData: unknown): Promise<string | undefined> => {
    const result = await build.resolve(specifier, { importer, namespace, kind: "import-statement", pluginData: new Following(pluginData), ...(resolveDir === undefined ? {} : { resolveDir }) });
    if (result.errors.length > 0) return undefined;
    targets.set(keyOf(result), result);
    return keyOf(result);
  };

  const step = async (specifier: string, address: { path: string; namespace: string }, { resolveDir, pluginData }: ClientModule): Promise<string | undefined> => {
    const key = JSON.stringify([address.namespace, address.path, specifier]);
    if (!resolved.has(key)) resolved.set(key, await resolve(specifier, address, resolveDir, pluginData));
    return resolved.get(key);
  };

  // What one search has passed gives nothing the second time, on a circle and on another way to it.
  const follow = async (target: string, name: string, seen: Set<string>): Promise<Found | undefined> => {
    const address = targets.get(target) as ResolveResult;
    const module = moduleAt(address);
    const at = `${target} ${name}`;
    if (module === undefined || seen.has(at)) return undefined;
    seen.add(at);
    const { own, names, stars } = exportEdges(module.tree);
    if (own.has(name)) return { target, name, isLeftOut: false, ...(lacks(module, name) ? { without: module.file } : {}) };
    const isLeftOut = isVariant(module.model);
    const named = names.filter(({ exported }) => exported === name).map(({ specifier, imported }) => ({ specifier, imported }));
    const outside: string[] = [];
    for (const { specifier, imported } of named.length > 0 ? named : name === "default" ? [] : stars.map((specifier) => ({ specifier, imported: name }))) {
      const next = await step(specifier, address, module);
      if (next === undefined) continue;
      if (moduleAt(targets.get(next) as ResolveResult) === undefined) {
        if (named.length > 0) return { target: next, name: imported, isLeftOut };
        outside.push(next);
        continue;
      }
      const found = await follow(next, imported, seen);
      if (found !== undefined) return { ...found, isLeftOut: isLeftOut || found.isLeftOut };
    }
    // The names of a package are not read, so one alone is taken to have it, and esbuild reports it when it has not.
    const [only, second] = outside;
    return only === undefined || second !== undefined ? undefined : { target: only, name, isLeftOut };
  };

  build.onResolve({ filter: /.*/ }, async (args: OnResolveArgs) => {
    if (args.kind !== "import-statement" || args.pluginData instanceof Asking || compiled.test(args.path)) return undefined;
    const importer = moduleAt({ path: args.importer, namespace: args.namespace });
    if (importer === undefined) return undefined;
    const reads = isVariant(importer.model) ? importer.model?.clientReads : undefined;
    const names = new Set(valueImports(importer.tree).filter(({ specifier, local }) => specifier === args.path && (reads === undefined || reads.includes(local))).map(({ name }) => name));
    if (names.size === 0) return undefined;
    const target = await resolve(args.path, { path: args.importer, namespace: args.namespace }, args.resolveDir, args.pluginData);
    if (target === undefined || moduleAt(targets.get(target) as ResolveResult) === undefined) return undefined;
    const found = await Promise.all([...names].map(async (name) => ({ name, at: await follow(target, name, new Set()) })));
    // esbuild takes a name that is missing behind a re-export for a type, and drops it.
    const missing = found.filter(({ at }) => at?.without !== undefined && at.target !== target);
    if (missing.length > 0) {
      const values = reads ?? identifiersIn(importer.tree).map(({ text }) => text);
      const read = valueImports(importer.tree).filter(({ specifier, local }) => specifier === args.path && values.includes(local));
      const errors = missing.filter(({ name }) => read.some((one) => one.name === name)).map(({ at }) => ({ pluginName: errorSource, text: `No matching export in "${at?.without}" for import "${at?.name}"` }));
      if (errors.length > 0) return { errors };
    }
    if (!found.some(({ at }) => at?.isLeftOut)) return undefined;
    const from = (key: string): string => JSON.stringify(`stato:at/${key}`);
    const lines = found.map(({ name, at }) => (at?.isLeftOut ? `export { ${JSON.stringify(at.name)} as ${JSON.stringify(name)} } from ${from(at.target)};` : `export { ${JSON.stringify(name)} } from ${from(target)};`));
    // One file has several modules in the browser, the parts for its rows among them, and each imports names of its own.
    const path = `reexport/${importer.file}#${args.path}#${[...names].sort().join(",")}`;
    written.set(path, [`import ${from(target)};`, ...lines.sort(), ""].join("\n"));
    return { path, namespace: "stato" };
  });
  build.onResolve({ filter: /^stato:at\// }, ({ path }) => {
    const found = targets.get(path.slice("stato:at/".length));
    return found && { path: found.path, namespace: found.namespace, suffix: found.suffix, external: found.external, sideEffects: found.sideEffects, pluginData: found.pluginData };
  });
  // As TypeScript, so that a type among the names is left out.
  build.onLoad({ filter: /^reexport\//, namespace: "stato" }, ({ path }) => ({ contents: written.get(path) ?? "", loader: "ts" }));
}
