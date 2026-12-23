import {
  type ComponentFunction,
  componentFunctions,
  declaredNames,
  type ExportEdges,
  exportEdges,
  exportedComponents,
  functionNameOf,
  identifiersIn,
  isCallExpression,
  isHostTag,
  isLiveSyntax,
  isPropertyAccessExpression,
  jsxOpenings,
  jsxTagName,
  moduleConstants,
  type NamedImport,
  type Node,
  ownExports,
  runeOf,
  type SourceFile,
  valueImports,
} from "../ts/nodes.ts";
import { ownNodes } from "./components.ts";
import { livePropsOf } from "./live-props.ts";

export type Liveness = "live" | "static" | "unknown";

export interface ComponentFact {
  kind: "component";
  liveness: Liveness;
  // The live props it declares, in order.
  live: readonly string[];
  // Where it is declared, and its name there.
  file: string;
  name: string;
  // It renders no other component of its own.
  leaf: boolean;
}

// `file` and `name` are where it is declared, which its id depends on.
export type SharedFact = { kind: "context"; live: boolean; file: string; name: string } | { kind: "store"; reflects: boolean };

export type Fact = ComponentFact | SharedFact;

export type Facts = ReadonlyMap<string, Fact>;

type Own = (Omit<ComponentFact, "file"> & { uses: readonly NamedImport[] }) | { kind: "context"; live: boolean } | { kind: "store"; reflects: boolean };

export interface ModuleFacts extends ExportEdges {
  facts: ReadonlyMap<string, Own>;
  uses: readonly string[];
}

interface Found {
  origin: string;
  fact: Fact | undefined;
}

export function sharedOf(value: Node): { kind: "context"; live: boolean } | { kind: "store"; reflects: boolean } | undefined {
  const rune = runeOf(value);
  if (!isCallExpression(value)) return undefined;
  if (rune === "$context") return { kind: "context", live: isPropertyAccessExpression(value.expression) };
  if (rune === "$store") return { kind: "store", reflects: /\breflect\b/.test(value.arguments[1]?.getText() ?? "") };
  return undefined;
}

// The names of `candidates` a component reads a member of or gives to `$use`: what a store and a context are for.
export function usedAsShared(fn: ComponentFunction, candidates: ReadonlySet<string>): ReadonlySet<string> {
  if (candidates.size === 0) return candidates;
  const declared = new Set(declaredNames(fn).map((id) => id.text));
  const found = new Set<string>();
  for (const id of identifiersIn(fn)) {
    if (!candidates.has(id.text) || declared.has(id.text)) continue;
    const { parent } = id;
    if (isPropertyAccessExpression(parent) ? parent.expression === id : isCallExpression(parent) && runeOf(parent) === "$use") found.add(id.text);
  }
  return found;
}

export const isLeaf = (fn: ComponentFunction): boolean => jsxOpenings(fn).every(isHostTag);

function livenessOf(fn: ComponentFunction, components: ReadonlyMap<string, unknown>): Liveness {
  let found: Liveness = "static";
  ownNodes(fn, (node) => {
    if (isLiveSyntax(node, isHostTag)) found = "live";
    else if (isLiveSyntax(node, (opening) => !components.has(jsxTagName(opening)))) found = "unknown";
    return found === "live" ? false : undefined;
  });
  return found;
}

const makesLive = (fact: Own | Fact | undefined): boolean => fact?.kind === "store" || (fact?.kind === "context" && fact.live);

export function moduleFacts(tree: SourceFile): ModuleFacts {
  const local = componentFunctions(tree);
  const imports = valueImports(tree);
  const shared = new Map(moduleConstants(tree).flatMap(({ name, value }) => {
    const found = sharedOf(value);
    return found === undefined ? [] : [[name, found] as const];
  }));
  const candidates = new Set([...shared.keys(), ...imports.map((entry) => entry.local)]);
  const facts = new Map<string, Own>();
  for (const [name, target] of ownExports(tree)) {
    const found = typeof target === "string" ? shared.get(target) : undefined;
    if (found !== undefined) facts.set(name, found);
  }
  for (const [name, fn] of exportedComponents(tree)) {
    const live = livePropsOf(tree, fn).map((prop) => prop.name);
    const used = usedAsShared(fn, candidates);
    const surely = live.length > 0 || [...used].some((id) => makesLive(shared.get(id)));
    facts.set(name, { kind: "component", liveness: surely ? "live" : livenessOf(fn, local), live, name: functionNameOf(fn) ?? "default", leaf: isLeaf(fn), uses: imports.filter((entry) => used.has(entry.local)) });
  }
  const uses = [...facts.values()].flatMap((fact) => (fact.kind === "component" && fact.liveness !== "live" ? fact.uses.map(({ specifier }) => specifier) : []));
  return { ...exportEdges(tree), facts, uses: [...new Set(uses)] };
}

// `fileOf` answers for the re-exports and the `uses` of every module reached; `file` is the module the import names.
export function linkFacts(
  file: string,
  factsOf: (file: string) => ModuleFacts,
  fileOf: (specifier: string, importer: string) => string | undefined,
): Facts {
  const settle = (from: string, name: string, fact: Own | undefined, seen: ReadonlySet<string>): Fact | undefined => {
    if (fact?.kind === "context") return { ...fact, file: from, name };
    if (fact?.kind !== "component") return fact;
    const { kind, live, uses, leaf, name: declared } = fact;
    const reads = ({ specifier, name: imported }: NamedImport): boolean => {
      const target = fileOf(specifier, from);
      return target !== undefined && makesLive(find(target, imported, new Set(seen))?.fact);
    };
    return { kind, live, leaf, file: from, name: declared, liveness: fact.liveness !== "live" && uses.some(reads) ? "live" : fact.liveness };
  };
  const find = (from: string, name: string, seen: Set<string>): Found | undefined => {
    const key = `${from}\n${name}`;
    if (seen.has(key)) return undefined;
    seen.add(key);
    const facts = factsOf(from);
    if (facts.own.has(name)) return { origin: key, fact: settle(from, name, facts.facts.get(name), seen) };
    const edge = facts.names.find((candidate) => candidate.exported === name);
    if (edge !== undefined) {
      const target = fileOf(edge.specifier, from);
      return target === undefined ? undefined : find(target, edge.imported, seen);
    }
    if (name === "default") return undefined;
    const origins = new Map<string, Found>();
    for (const specifier of facts.stars) {
      const target = fileOf(specifier, from);
      const found = target === undefined ? undefined : find(target, name, new Set(seen));
      if (found !== undefined) origins.set(found.origin, found);
    }
    return origins.size === 1 ? [...origins.values()][0] : undefined;
  };
  const names = new Set<string>();
  const reached = new Set([file]);
  for (const from of reached) {
    const facts = factsOf(from);
    for (const name of facts.own) if (from === file || name !== "default") names.add(name);
    for (const { exported } of facts.names) if (from === file || exported !== "default") names.add(exported);
    for (const specifier of facts.stars) {
      const target = fileOf(specifier, from);
      if (target !== undefined) reached.add(target);
    }
  }
  const linked = new Map<string, Fact>();
  for (const name of names) {
    const fact = find(file, name, new Set())?.fact;
    if (fact !== undefined) linked.set(name, fact);
  }
  return linked;
}
