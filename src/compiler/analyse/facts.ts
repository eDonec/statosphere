import {
  type ComponentFunction,
  componentFunctions,
  aliasedName,
  type ExportEdges,
  exportEdges,
  exportNameOfDeclaration,
  exportedComponents,
  functionNameOf,
  identifiersIn,
  isCallExpression,
  isHostTag,
  isJsxOpeningElement,
  isJsxSelfClosingElement,
  isLiveSyntax,
  isPropertyAccessExpression,
  jsxOpenings,
  jsxTagName,
  moduleConstants,
  type NamedImport,
  namespaceImports,
  type Node,
  ownExports,
  runeOf,
  scopesOf,
  type SourceFile,
  SyntaxKind,
  valueImports,
  walk,
} from "../ts/nodes.ts";
import { ownNodes } from "./components.ts";

export type Liveness = "live" | "static" | "unknown";

export interface ComponentFact {
  kind: "component";
  liveness: Liveness;
  live: readonly string[];
  file: string;
  name: string;
  leaf: boolean;
  shared: boolean;
  built: boolean;
}

export type SharedFact = { kind: "context"; live: boolean; file: string; name: string } | { kind: "store"; reflects: boolean };

export type Fact = ComponentFact | SharedFact;

export type Facts = ReadonlyMap<string, Fact>;

type Own = (Omit<ComponentFact, "file" | "live"> & { uses: readonly NamedImport[] }) | { kind: "context"; live: boolean; name: string } | { kind: "store"; reflects: boolean };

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

const isTagOrCallee = (id: Node): boolean =>
  isJsxOpeningElement(id.parent) || id.parent.kind === SyntaxKind.JsxClosingElement || isJsxSelfClosingElement(id.parent) || (isCallExpression(id.parent) && id.parent.expression === id);

export function shareable(tree: SourceFile): Set<string> {
  const imports = new Set(valueImports(tree).map(({ local }) => local));
  const aliases = moduleConstants(tree).filter(({ name }) => imports.has(aliasedName(tree, name))).map(({ name }) => name);
  return new Set([...imports, ...aliases, ...namespaceImports(tree).map(({ local }) => `${local}.*`)]);
}

export function usedAsShared(fn: ComponentFunction, candidates: ReadonlySet<string>): ReadonlySet<string> {
  if (candidates.size === 0) return candidates;
  const found = new Set<string>();
  for (const id of identifiersIn(fn)) {
    const { parent } = id;
    const member = isPropertyAccessExpression(parent) && parent.expression === id ? `${id.text}.${parent.name.text}` : undefined;
    const name = candidates.has(id.text) ? id.text : member !== undefined && (candidates.has(member) || candidates.has(`${id.text}.*`)) ? member : undefined;
    if (name === undefined || found.has(name) || isTagOrCallee(id)) continue;
    if (!scopesOf(fn, id.text).some((scope) => scope.getStart() <= id.getStart() && id.end <= scope.end)) found.add(name);
  }
  return found;
}

export function isLeaf(fn: ComponentFunction): boolean {
  let consumes = false;
  walk(fn, (node) => {
    if (runeOf(node) === "$use") consumes = true;
    return consumes ? false : undefined;
  });
  return !consumes && jsxOpenings(fn).every(isHostTag);
}

function livenessOf(fn: ComponentFunction, components: ReadonlyMap<string, unknown>): Liveness {
  let found: Liveness = "static";
  ownNodes(fn, (node) => {
    if (isLiveSyntax(node, isHostTag)) found = "live";
    else if (isLiveSyntax(node, (opening) => !components.has(jsxTagName(opening)))) found = "unknown";
    return found === "live" ? false : undefined;
  });
  return found;
}

const isBuilt = (fact: Own | Fact | undefined): boolean => fact?.kind === "context" && !fact.live;

const makesLive = (fact: Own | Fact | undefined): boolean => fact?.kind === "store" || (fact?.kind === "context" && fact.live);

export function moduleFacts(tree: SourceFile): ModuleFacts {
  const local = componentFunctions(tree);
  const imports = valueImports(tree);
  const shared = new Map(moduleConstants(tree).flatMap(({ name, declaration, value }): [string, Own][] => {
    const found = sharedOf(value);
    if (found?.kind === "context") return [[name, { ...found, name: exportNameOfDeclaration(declaration, name) ?? name }]];
    return found === undefined ? [] : [[name, found]];
  }));
  const sharedAs = (name: string): Own | undefined => shared.get(aliasedName(tree, name));
  const candidates = new Set([...shareable(tree), ...moduleConstants(tree).map(({ name }) => name).filter((name) => sharedAs(name) !== undefined)]);
  const importOf = (name: string): NamedImport[] => {
    const [local, member] = name.split(".");
    if (member === undefined) return imports.filter((entry) => entry.local === aliasedName(tree, name));
    return namespaceImports(tree).filter((entry) => entry.local === local).map(({ specifier }) => ({ local: name, specifier, name: member }));
  };
  const facts = new Map<string, Own>();
  for (const [name, target] of ownExports(tree)) {
    const found = typeof target === "string" ? sharedAs(target) : undefined;
    if (found !== undefined) facts.set(name, found);
  }
  for (const [name, fn] of exportedComponents(tree)) {
    const used = usedAsShared(fn, candidates);
    const shared = [...used].some((name) => makesLive(sharedAs(name)));
    facts.set(name, { kind: "component", liveness: shared ? "live" : livenessOf(fn, local), shared, built: [...used].some((name) => isBuilt(sharedAs(name))), name: functionNameOf(fn) ?? "default", leaf: isLeaf(fn), uses: [...used].flatMap(importOf) });
  }
  const uses = [...facts.values()].flatMap((fact) => (fact.kind === "component" ? fact.uses.map(({ specifier }) => specifier) : []));
  return { ...exportEdges(tree), facts, uses: [...new Set(uses)] };
}

export interface Links {
  factsOf(file: string): ModuleFacts;
  fileOf(specifier: string, importer: string): string | undefined;
  liveOf(file: string, component: string): readonly string[];
}

function finder({ factsOf, fileOf, liveOf }: Links): (from: string, name: string, seen: Set<string>) => Found | undefined {
  const settle = (from: string, fact: Own | undefined, seen: ReadonlySet<string>): Fact | undefined => {
    if (fact?.kind === "context") return { ...fact, file: from };
    if (fact?.kind !== "component") return fact;
    const { kind, uses, leaf, name: declared } = fact;
    const live = liveOf(from, declared);
    const reads = (matches: (fact: Fact | undefined) => boolean) => ({ specifier, name: imported }: NamedImport): boolean => {
      const target = fileOf(specifier, from);
      return target !== undefined && matches(find(target, imported, new Set(seen))?.fact);
    };
    const shared = fact.shared || uses.some(reads(makesLive));
    return { kind, live, leaf, shared, built: fact.built || uses.some(reads(isBuilt)), file: from, name: declared, liveness: shared || live.length > 0 ? "live" : fact.liveness };
  };
  const find = (from: string, name: string, seen: Set<string>): Found | undefined => {
    const key = `${from}\n${name}`;
    if (seen.has(key)) return undefined;
    seen.add(key);
    const facts = factsOf(from);
    if (facts.own.has(name)) return { origin: key, fact: settle(from, facts.facts.get(name), seen) };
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
  return find;
}

export function findFact(file: string, name: string, links: Links): Fact | undefined {
  return finder(links)(file, name, new Set())?.fact;
}

export function linkFacts(file: string, links: Links): Facts {
  const { factsOf, fileOf } = links;
  const find = finder(links);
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
