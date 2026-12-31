import type { OnResolveArgs, PartialMessage, PluginBuild, ResolveResult } from "esbuild";
import type { LeftOut, ModuleModel } from "./analyse/model.ts";
import { Asking, Following, OfPart } from "./site-resolve.ts";
import { exportedComponents, exportEdges, identifiersIn, importedAt, type SourceFile, valueImports } from "./ts/nodes.ts";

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
  besideOf?(specifier: string, importer: { path: string; namespace: string }): Promise<ResolveResult | undefined>;
  // The module scope of a module whose components are modules of their own, which is all that its own address gives.
  scopeOf(address: ResolveResult): Promise<{ path: string; suffix?: string; sideEffects: boolean }> | undefined;
}

interface Found {
  target: string;
  name: string;
  // Whether a client variant, which has no re-export, stands on the way.
  isLeftOut: boolean;
  // Why the client variant it ends in does not have the name either.
  without?: { file: string; left: LeftOut };
}

const compiled = /^(?:stato:|statosphere(?:\/|$))|\.css$/;

// Whether the browser gets the client variant of a module, as `emitClient` decides it.
const isVariant = (model: ModuleModel | undefined): boolean => model !== undefined && (model.clientScope.length > 0 || model.components.some(({ live }) => live));

export const hasVariant = (model: ModuleModel): boolean => model.stores.length > 0 || model.components.some(({ live }) => live);

// Such an export of a module, unless it is a component, which client code never reads as a value. A store module with no JSX is written whole.
function leftOutOf({ tree, model }: ClientModule, name: string): LeftOut | undefined {
  if (model === undefined || !hasVariant(model) || !isVariant(model) || exportedComponents(tree).has(name)) return undefined;
  return model.leftOut.find((one) => one.name === name);
}

function explain(file: string, { name, line, reason, movable }: LeftOut): string {
  const what = name === "default" ? "The default export" : `\`${name}\``;
  const fix = movable ? `Move ${name === "default" ? "it" : what}, with what it needs, to a module that holds no component, which the browser gets as it is written, or read the value in a component body.` : "Read the value in a component body, or pass it on as a prop.";
  return `No matching export in "${file}" for import "${name}"\n\n${what} is in line ${line} of ${file}, a module that holds a component. The browser gets only what can run there alone, and ${name === "default" ? "this" : what} ${reason}.\n\nFix:  ${fix}`;
}

function placeOf({ file, tree }: ClientModule, specifier: string, name: string): PartialMessage["location"] {
  const at = importedAt(tree, specifier, name)?.getStart();
  if (at === undefined) return null;
  const before = tree.text.slice(0, at).split("\n");
  return { file, line: before.length, column: Buffer.byteLength(before.at(-1) ?? ""), lineText: (tree.text.split("\n")[before.length - 1] ?? "").trimEnd() };
}

const keyOf = ({ path, namespace, suffix }: ResolveResult): string => `${namespace}:${path}${suffix}`;

export function setupReexports(build: PluginBuild, { moduleAt, besideOf, scopeOf, errorSource }: ReexportOptions): void {
  // Only what is settled: a plugin that asks esbuild from its own `onResolve` would wait for itself.
  const resolved = new Map<string, string | undefined>();
  const targets = new Map<string, ResolveResult>();
  const written = new Map<string, string>();
  build.onStart(() => {
    for (const map of [resolved, targets, written]) map.clear();
  });

  const resolve = async (specifier: string, { path: importer, namespace }: { path: string; namespace: string }, resolveDir: string | undefined, pluginData: unknown): Promise<string | undefined> => {
    const beside = pluginData === undefined ? await besideOf?.(specifier, { path: importer, namespace }) : undefined;
    const result = beside ?? await build.resolve(specifier, { importer, namespace, kind: "import-statement", pluginData: new Following(pluginData), ...(resolveDir === undefined ? {} : { resolveDir }) });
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
    const without = leftOutOf(module, name);
    const left = without?.changed !== true && names.some(({ exported }) => exported === name) ? undefined : without;
    if (left !== undefined || own.has(name)) return { target, name, isLeftOut: false, ...(left === undefined ? {} : { without: { file: module.file, left } }) };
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
    if (args.kind !== "import-statement" || (args.pluginData instanceof Asking && !(args.pluginData instanceof OfPart)) || compiled.test(args.path)) return undefined;
    const importer = moduleAt({ path: args.importer, namespace: args.namespace });
    if (importer === undefined) return undefined;
    const reads = args.pluginData instanceof OfPart ? args.pluginData.reads : isVariant(importer.model) ? importer.model?.clientReads : undefined;
    const names = new Set(valueImports(importer.tree).filter(({ specifier, local }) => specifier === args.path && (reads === undefined || reads.includes(local))).map(({ name }) => name));
    const target = await resolve(args.path, { path: args.importer, namespace: args.namespace }, args.resolveDir, args.pluginData);
    if (target === undefined || moduleAt(targets.get(target) as ResolveResult) === undefined) return undefined;
    if (names.size === 0) return scopeOf(targets.get(target) as ResolveResult);
    const found = await Promise.all([...names].map(async (name) => ({ name, at: await follow(target, name, new Set()) })));
    // esbuild takes a name that is missing behind a re-export for a type, and drops it.
    if (found.some(({ at }) => at?.without !== undefined)) {
      const values = reads ?? identifiersIn(importer.tree).map(({ text }) => text);
      const read = valueImports(importer.tree).filter(({ specifier, local }) => specifier === args.path && values.includes(local));
      const errors = found.flatMap(({ name, at }) => (at?.without !== undefined && read.some((one) => one.name === name) ? [{ pluginName: errorSource, text: explain(at.without.file, at.without.left), location: placeOf(importer, args.path, name) }] : []));
      if (errors.length > 0) return { errors };
    }
    if (!found.some(({ at }) => at?.isLeftOut)) return scopeOf(targets.get(target) as ResolveResult);
    const from = (key: string): string => JSON.stringify(`stato:at/${key}`);
    const lines = found.map(({ name, at }) => (at?.isLeftOut ? `export { ${JSON.stringify(at.name)} as ${JSON.stringify(name)} } from ${from(at.target)};` : `export { ${JSON.stringify(name)} } from ${from(target)};`));
    // One file has several modules in the browser, the parts for its rows among them, and each imports names of its own.
    const path = `reexport/${importer.file}#${args.path}#${[...names].sort().join(",")}`;
    written.set(path, [`import ${from(target)};`, ...lines.sort(), ""].join("\n"));
    return { path, namespace: "stato" };
  });
  build.onResolve({ filter: /^stato:at\// }, async ({ path }) => {
    const found = targets.get(path.slice("stato:at/".length));
    return found && ((await scopeOf(found)) ?? { path: found.path, namespace: found.namespace, suffix: found.suffix, external: found.external, sideEffects: found.sideEffects, pluginData: found.pluginData });
  });
  // As TypeScript, so that a type among the names is left out.
  build.onLoad({ filter: /^reexport\//, namespace: "stato" }, ({ path }) => ({ contents: written.get(path) ?? "", loader: "ts" }));
}
