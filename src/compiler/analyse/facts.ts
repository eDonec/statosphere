import {
  calledTags,
  type BindingElement,
  isHandlerProp,
  isWrapper,
  jsxAttributeName,
  isPropertyAssignment,
  isShorthandPropertyAssignment,
  isFunctionDeclaration,
  isStringLiteral,
  isVariableDeclaration,
  declarationAround,
  isObjectBindingPattern,
  isConditionalExpression,
  isPrefixUnaryExpression,
  isIfStatement,
  isBinaryExpression,
  type ComponentFunction,
  componentFunctions,
  entryOf,
  isArrayLiteralExpression,
  isIdentifier,
  isObjectLiteralExpression,
  unwrapAll,
  aliasedName,
  type ExportEdges,
  exportEdges,
  exportNameOfDeclaration,
  exportedComponents,
  exportedFunctions,
  exportedMembers,
  handlerIn,
  functionNameOf,
  holdsDynamicImport,
  identifiersIn,
  keeping,
  namespaceExports,
  isCallExpression,
  isHostTag,
  isJsxAttribute,
  isJsxOpeningElement,
  isJsxSelfClosingElement,
  isPropertyAccessExpression,
  jsxOpenings,
  givesComponents,
  isBindingElement,
  isImportDeclaration,
  jsxTagName,
  topLevelNames,
  moduleConstants,
  type NamedImport,
  genericProps,
  importsAt,
  namespaceImports,
  isPlacedFunction,
  type Identifier,
  placedFunctions,
  type Node,
  ownExports,
  rootLeaves,
  runeOf,
  scopesOf,
  type SourceFile,
  SyntaxKind,
  valueImports,
  walk,
  wrapped,
  holderOf,
  usedOf,
} from "../ts/nodes.ts";
import { isLiveNode } from "./first.ts";
import { isFunctionLike, ownNodes } from "./components.ts";
import { formsOf, handsOf, heldBy, type HeldValues, isHeldTag, rootedLeaves, splitAt, type TaggedLeaf } from "./forms.ts";
import { type ContextMoves, type Follow, followsState, isHolding, type SitePasses } from "./passes.ts";
import type { TagValues } from "./index.ts";
import type { Place } from "./places.ts";
import type { Results } from "./shapes.ts";
import { namesFromReact } from "./react.ts";

export function splitFollowed(followed: ReadonlyMap<string, Follow> | undefined): { live: string[]; handlers: string[]; texts: string[]; hidden?: string } {
  const named = (wanted: (follow: Follow) => boolean): string[] => [...(followed ?? [])].flatMap(([prop, follow]) => (wanted(follow) ? [prop] : []));
  const hidden = followed?.get("hidden");
  return { live: named(followsState), handlers: named(({ handler }) => handler), texts: named(({ text }) => text === true), ...(hidden?.handler === false && { hidden: hidden.place }) };
}

export type Liveness = "live" | "static" | "unknown";

export interface ComponentFact {
  kind: "component";
  liveness: Liveness;
  live: readonly string[];
  // The use that gives it a `hidden` from state.
  hidden?: string;
  handlers: readonly string[];
  // The classes and styles that a use has to give as a text.
  texts: readonly string[];
  file: string;
  name: string;
  leaf: boolean;
  shared: boolean;
  built: boolean;
  late: boolean;
  // The props that hold a function which the build calls, there or in a component that is handed it.
  calls: readonly string[];
  // The results it has that are no one element of its own, by the props that choose them.
  several: Results;
  again: boolean;
  // How many forms it has, where it chooses its root in the build.
  forms?: number;
  // What a row that holds it whole has to do for it.
  ends: boolean;
  ids: boolean;
  asked: readonly string[];
  always: readonly string[];
  runs: readonly (readonly [prop: string, by: string])[];
  // Its props whose type is a type parameter, which each use fills.
  generics: readonly string[];
  // The props that hold the value of a control in it, where some use gives it a handler too.
  heard: readonly string[];
  met: boolean;
  // The names that a function given to a tag takes out of its object, where it takes no others.
  picks?: readonly string[];
  // The props that hold a function which makes an element of it: `{children({ payload })}`.
  makes?: readonly string[];
}

// `empty` are the fields that start as an empty array.
interface StoreFact {
  kind: "store";
  reflects: boolean;
  empty: readonly string[];
}

// Of a context of the build that follows state, `live` is true too: it has the forms and the browser code of a live one.
export interface ContextFact {
  kind: "context";
  live: boolean;
  file: string;
  name: string;
  moves?: ContextMoves | undefined;
}

export type SharedFact = ContextFact | StoreFact;

// A function that makes JSX, which is a component where a tag is given it.
interface Making {
  makes?: { file: string; name: string };
}

export interface GivingFact extends Making {
  kind: "giving";
  callable: boolean;
  // The functions in it by their paths, where it is an object.
  paths?: readonly string[];
}

export interface FunctionFact extends Making {
  kind: "function";
}

// An export made with React, which has an error of its own in its module.
export interface RefusedFact {
  kind: "refused";
}

// An object of functions, by the paths that name them in it.
export interface FunctionsFact {
  kind: "functions";
  paths: readonly string[];
}

export type Fact = ComponentFact | SharedFact | GivingFact | FunctionFact | FunctionsFact | RefusedFact;

export type Facts = ReadonlyMap<string, Fact>;

interface Gives {
  gives: boolean;
  from: readonly NamedImport[];
}

type OwnComponent = Omit<ComponentFact, "calls" | "file" | "live" | "handlers" | "texts" | "late" | "several" | "again" | "forms" | "ends" | "ids" | "asked" | "always" | "runs" | "heard" | "met"> & Gives & { leaves?: readonly TaggedLeaf<undefined>[]; uses: readonly NamedImport[]; handlers: readonly NamedImport[]; consumes: ReadonlyMap<string, readonly string[]>; contexts: readonly ContextRead[] };

type Own = RefusedFact | (Omit<FunctionFact, "makes"> & { makes?: string }) | OwnComponent | (FunctionsFact & { imports: readonly NamedImport[] }) | (Omit<GivingFact, "makes"> & Gives & { makes?: string; imports?: readonly NamedImport[] }) | { kind: "context"; live: boolean; name: string } | StoreFact;

export interface ModuleFacts extends ExportEdges {
  facts: ReadonlyMap<string, Own>;
  uses: readonly string[];
  // The components that are not exported and that a tag of another module may hold.
  handed?: ReadonlyMap<string, Own>;
}

export interface ContextRead {
  name: string;
  fields: readonly string[];
}

interface Found {
  origin: string;
  fact: Fact | undefined;
}

interface Located {
  from: string;
  name: string;
  own: Own | undefined;
}

function emptyFields(initial: Node | undefined): string[] {
  const object = initial === undefined ? undefined : unwrapAll(initial);
  if (object === undefined || !isObjectLiteralExpression(object)) return [];
  return object.properties.flatMap((property) => {
    const entry = entryOf(property);
    const value = entry === undefined ? undefined : unwrapAll(entry.value);
    return entry !== undefined && value !== undefined && isIdentifier(entry.name) && isArrayLiteralExpression(value) && value.elements.length === 0 ? [entry.name.text] : [];
  });
}

export const withMoves = (fact: ContextFact, moves: ContextMoves | undefined): ContextFact => (moves === undefined ? fact : { ...fact, live: fact.live || moves.followed, moves });

export function sharedOf(value: Node): { kind: "context"; live: boolean } | StoreFact | undefined {
  const rune = runeOf(value);
  if (!isCallExpression(value)) return undefined;
  if (rune === "$context") return { kind: "context", live: isPropertyAccessExpression(value.expression) };
  if (rune === "$store") return { kind: "store", reflects: /\breflect\b/.test(value.arguments[1]?.getText() ?? ""), empty: emptyFields(value.arguments[0]) };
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

// The contexts a component gives to `$use`, each with the fields it reads by `name.field` or a pattern. `*` is the whole value, and `?` a test of whether there is one.
export function consumedBy(fn: ComponentFunction): ReadonlyMap<string, ReadonlySet<string>> {
  const found = new Map<string, Set<string>>();
  walk(fn, (node) => {
    const [argument] = runeOf(node) === "$use" && isCallExpression(node) ? node.arguments : [];
    if (argument === undefined || !isIdentifier(argument)) return undefined;
    const fields = found.get(argument.text) ?? new Set<string>();
    found.set(argument.text, fields);
    const holder = holderOf(node);
    const name = isVariableDeclaration(holder) ? holder.name : undefined;
    const field = isVariableDeclaration(holder) ? usedOf(holder.initializer)?.field : undefined;
    if (field !== undefined) fields.add(field);
    else if (name !== undefined && isIdentifier(name)) {
      for (const id of identifiersIn(fn)) if (id !== name && id.text === name.text && declarationAround(id) === holder) for (const field of fieldRead(id) ?? ["?"]) fields.add(field);
    } else for (const field of name === undefined ? ["*"] : patternFields(name)) fields.add(field);
    return undefined;
  });
  return found;
}

// Of the fields a component reads, those that it reads in a pass over the page, and not in a handler alone.
export function writtenBy(fn: ComponentFunction): ReadonlyMap<string, ReadonlySet<string>> {
  const found = new Map<string, Set<string>>();
  walk(fn, (node) => {
    const [argument] = runeOf(node) === "$use" && isCallExpression(node) ? node.arguments : [];
    if (argument === undefined || !isIdentifier(argument)) return undefined;
    const holder = holderOf(node);
    const name = isVariableDeclaration(holder) ? holder.name : undefined;
    const fields = found.get(argument.text) ?? new Set<string>();
    found.set(argument.text, fields);
    const field = isVariableDeclaration(holder) ? usedOf(holder.initializer)?.field : undefined;
    if (name === undefined || field !== undefined) {
      fields.add(field ?? "*");
      return undefined;
    }
    for (const id of identifiersIn(fn)) {
      if (id.parent === name || id === name || (isBindingElement(id.parent) && id.parent.name === id) || declarationAround(id) !== holder || !isWritten(fn, id)) continue;
      const elements = isObjectBindingPattern(name) ? name.elements.filter((element) => element.name !== undefined && isIdentifier(element.name) && element.name.text === id.text) : undefined;
      for (const field of elements?.map(patternField) ?? fieldRead(id) ?? []) fields.add(field);
    }
    return undefined;
  });
  return found;
}

function isWritten(fn: ComponentFunction, id: Node, seen: ReadonlySet<Node> = new Set()): boolean {
  for (let node = id; node !== fn; node = node.parent) {
    const { parent } = node;
    if (isJsxAttribute(parent) && (isHandlerProp(jsxAttributeName(parent)) || ["ref", "use"].includes(jsxAttributeName(parent)))) return false;
    if (isPropertyAssignment(parent) && parent.initializer === node && isIdentifier(parent.name) && isHandlerProp(parent.name.text)) return false;
    if (isShorthandPropertyAssignment(parent) && isIdentifier(parent.name) && isHandlerProp(parent.name.text)) return false;
    if (isCallExpression(parent) && parent.expression !== node && runeOf(parent) === "$client") return false;
    const name = isFunctionDeclaration(node) ? node.name : isFunctionLike(node) && isVariableDeclaration(parent) ? parent.name : undefined;
    if (name === undefined || !isIdentifier(name)) continue;
    const declared = name.parent;
    return !seen.has(declared) && identifiersIn(fn).some((read) => read !== name && read.text === name.text && declarationAround(read) === declared && isWritten(fn, read, new Set([...seen, declared])));
  }
  return true;
}

export const patternFields = (name: Node): string[] => (isObjectBindingPattern(name) ? name.elements.map(patternField) : ["*"]);

export function patternField({ propertyName, dotDotDotToken, name }: BindingElement): string {
  const key = dotDotDotToken === undefined ? (propertyName ?? name) : undefined;
  return key !== undefined && (isIdentifier(key) || isStringLiteral(key)) ? key.text : "*";
}

// The field that a name of a context value is read for, or none where it is only tested.
export function fieldRead(id: Node): readonly string[] | undefined {
  const { parent } = wrapped(id);
  if (isPropertyAccessExpression(parent) && unwrapAll(parent.expression) === id) return [parent.name.text];
  return isTested(id) ? undefined : ["*"];
}

export function isTested(node: Node): boolean {
  const { parent } = node;
  if (isWrapper(parent)) return isTested(parent);
  if (isConditionalExpression(parent)) return parent.condition === node;
  if (isPrefixUnaryExpression(parent)) return parent.operator === SyntaxKind.ExclamationToken;
  if (isIfStatement(parent)) return parent.expression === node;
  if (!isBinaryExpression(parent)) return false;
  const { kind } = parent.operatorToken;
  if (kind === SyntaxKind.AmpersandAmpersandToken) return parent.left === node;
  const isNothing = (other: Node): boolean => other.kind === SyntaxKind.NullKeyword || (isIdentifier(other) && other.text === "undefined");
  return [SyntaxKind.EqualsEqualsToken, SyntaxKind.EqualsEqualsEqualsToken, SyntaxKind.ExclamationEqualsToken, SyntaxKind.ExclamationEqualsEqualsToken].includes(kind) && isNothing(parent.left === node ? parent.right : parent.left);
}

function isShadowed(root: Node, id: Node & { text: string }): boolean {
  return scopesOf(root, id.text).some((scope) => scope !== root.parent && scope.getStart() <= id.getStart() && id.end <= scope.end);
}

export const givingOf = keeping((tree: SourceFile): ((root: Node | string, name?: string) => Gives) => {
  const statements = new Map<string, Node>(tree.statements.filter((statement) => !isImportDeclaration(statement)).flatMap((statement) => topLevelNames(statement).map((name) => [name, statement] as const)));
  const imports = new Map(valueImports(tree).map((entry) => [entry.local, entry]));
  const spaces = new Map(namespaceImports(tree).map(({ local, specifier }) => [local, specifier]));
  const direct = givesComponents(tree);
  return (given, own) => {
    const components = componentFunctions(tree);
    const root = typeof given === "string" ? (statements.get(given) ?? tree) : given;
    let gives = own !== undefined && direct;
    const from = new Map<string, NamedImport>();
    const reached = new Set<Node>([root]);
    for (const reader of reached) {
      gives ||= holdsDynamicImport(reader);
      for (const id of identifiersIn(reader)) {
        const { text, parent } = id;
        const [statement, space] = [statements.get(text), spaces.get(text)];
        const imported = imports.get(text) ?? (space !== undefined && isPropertyAccessExpression(parent) && parent.expression === id ? { local: text, specifier: space, name: parent.name.text } : undefined);
        if (statement === undefined && imported === undefined && space === undefined) continue;
        if (components.has(text) || isShadowed(reader, id)) continue;
        if (statement !== undefined) {
          gives ||= direct;
          reached.add(statement);
        } else if (imported === undefined) gives = true;
        else from.set(`${imported.specifier}\n${imported.name}`, imported);
      }
    }
    return { gives, from: [...from.values()] };
  };
});

// The props that the component calls for an element, asked before a form leaves out one of its sides.
export const calledProps = (tree: SourceFile, fn: ComponentFunction): string[] => jsxOpenings(fn).filter((opening) => calledTags.has(opening)).flatMap(({ tagName }) => heldBy(tree, tagName).props);

export function picksOf(fn: ComponentFunction): Pick<ComponentFact, "picks"> {
  if (!isPlacedFunction(fn)) return {};
  const [parameter] = fn.parameters;
  if (parameter === undefined) return { picks: [] };
  if (!isObjectBindingPattern(parameter.name) || parameter.name.elements.some(({ dotDotDotToken }) => dotDotDotToken !== undefined)) return {};
  const keys = parameter.name.elements.map(({ propertyName, name }) => propertyName ?? name);
  return keys.every((key) => key !== undefined && (isIdentifier(key) || isStringLiteral(key))) ? { picks: keys.map((key) => (key as Identifier).text) } : {};
}

export function isLeaf(fn: ComponentFunction): boolean {
  let consumes = false;
  walk(fn, (node) => {
    if (runeOf(node) === "$use") consumes = true;
    return consumes ? false : undefined;
  });
  return !consumes && jsxOpenings(fn).every(isHostTag);
}

export function livenessOf(fn: ComponentFunction, components: ReadonlyMap<string, unknown>): Liveness {
  let found: Liveness = "static";
  ownNodes(fn, (node) => {
    if (isLiveNode(node, isHostTag)) found = "live";
    else if (isLiveNode(node, (opening) => !components.has(jsxTagName(opening)))) found = "unknown";
    return found === "live" ? false : undefined;
  });
  return found;
}

const isBuilt = (fact: Own | Fact | undefined): boolean => fact?.kind === "context" && (!fact.live || isFollowed(fact));

export const isFollowed = (fact: Own | Fact | undefined): boolean => fact?.kind === "context" && "moves" in fact && fact.moves?.followed === true;

// The place whose value makes a field of a context follow state. The whole value follows where any field does.
// Of a field that holds a function, only the components that call it in the browser follow it. No reader asks for any.
export const fieldPlace = (moves: ContextMoves | undefined, field: string, reader?: string, makers?: ReadonlyMap<string, string>): string | undefined => {
  const called = moves?.functions.get(field);
  const isApart = reader !== undefined && (moves?.apart.has(reader) === true || (makers !== undefined && [...makers].some(([prop, maker]) => moves?.parts.get(reader)?.get(prop)?.has(maker) === false)));
  return (isApart ? undefined : statePlace(moves, field)) ?? (called !== undefined && (reader === undefined || called.readers.has(reader)) ? called.place : undefined);
};

export const statePlace = (moves: ContextMoves | undefined, field: string): string | undefined => {
  if (moves?.followed !== true || field === "?") return undefined;
  return moves.fields.get(field) ?? moves.fields.get("*") ?? (field === "*" ? moves.fields.values().next().value : undefined);
};

// A context of the build makes a reader live where one of the fields it reads follows state, and only a value that follows makes a provider live.
export const makesLive = (fact: Own | Fact | undefined, fields: Iterable<string> | undefined, reader?: string, makers?: ReadonlyMap<string, string>): boolean => {
  if (fact?.kind !== "context" || !isFollowed(fact)) return fact?.kind === "store" || (fact?.kind === "context" && fact.live);
  return [...(fields ?? [])].some((field) => fieldPlace("moves" in fact ? fact.moves : undefined, field, reader, makers) !== undefined);
};

export const isFunctionFact = (fact: Fact | undefined): boolean => fact?.kind === "function" || (fact?.kind === "giving" && fact.callable);

const pathsOf = (fact: Fact | undefined): readonly string[] => (fact?.kind === "functions" || fact?.kind === "giving" ? (fact.paths ?? []) : []);

export const functionPaths = (fact: Fact | undefined, local: string): readonly string[] =>
  isFunctionFact(fact) ? [local] : pathsOf(fact).map((path) => `${local}.${path}`);

// Whether a name of a module, or a path such as `formats.upper` that starts at one, is a function.
export function isFunctionAt(find: (name: string) => Fact | undefined, path: string): boolean {
  const [head = "", ...rest] = path.split(".");
  const fact = find(head);
  return rest.length === 0 ? isFunctionFact(fact) : pathsOf(fact).includes(rest.join("."));
}

// The imports a component gives to others as handlers, if they are functions.
export function handlerImports(tree: SourceFile, fn: ComponentFunction): NamedImport[] {
  const names = new Set<string>();
  ownNodes(fn, (node) => {
    if (isJsxAttribute(node)) for (const name of handlerIn(node, undefined).unknown) names.add(name);
    return undefined;
  });
  return importsAt(tree, [...names]);
}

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
  const givesOf = givingOf(tree);
  const refused = namesFromReact(tree);
  const functions = exportedFunctions(tree);
  const makers = new Set(placedFunctions(tree).values());
  const members = exportedMembers(tree);
  for (const { name } of namespaceExports(tree)) facts.set(name, { kind: "giving", callable: false, gives: true, from: [] });
  for (const [name, target] of ownExports(tree)) {
    const found = typeof target === "string" ? sharedAs(target) : undefined;
    if (found !== undefined) facts.set(name, found);
    else if (typeof target === "string" && refused.has(target)) facts.set(name, { kind: "refused" });
    else if (typeof target !== "string" || !local.has(target)) {
      const given = givesOf(target, name);
      const makes = typeof target === "string" && makers.has(target) ? { makes: target } : {};
      const held = members.get(name) ?? { paths: [], imports: [] };
      if (given.gives || given.from.length > 0) facts.set(name, { kind: "giving", callable: functions.has(name), ...makes, ...given, ...held });
      else if (functions.has(name)) facts.set(name, { kind: "function", ...makes });
      else if (members.has(name)) facts.set(name, { kind: "functions", ...held });
    }
  }
  const ownFact = (fn: ComponentFunction): OwnComponent => {
    const used = usedAsShared(fn, candidates);
    const consumes = consumedBy(fn);
    const shared = [...used].some((name) => makesLive(sharedAs(name), consumes.get(name)));
    const contexts = [...used].flatMap((name) => {
      const fields = consumes.get(name);
      const own = fields === undefined ? undefined : sharedAs(name);
      return own?.kind === "context" ? [{ name: own.name, fields: [...(fields ?? [])] }] : [];
    });
    const leaves = rootedLeaves(tree, rootLeaves(fn)).map((leaf) => ({ ...leaf, leaf: undefined }));
    const makes = calledProps(tree, fn);
    return { kind: "component", liveness: shared ? "live" : livenessOf(fn, local), shared, built: [...used].some((name) => isBuilt(sharedAs(name))), name: functionNameOf(fn) ?? "default", leaf: isLeaf(fn), generics: genericProps(fn), uses: [...used].flatMap(importOf), consumes: new Map([...consumes].map(([name, fields]) => [aliasedName(tree, name), [...fields]])), contexts, handlers: handlerImports(tree, fn), ...givesOf(fn), ...picksOf(fn), ...(makes.length > 0 && { makes }), ...((leaves.length > 1 || leaves.some(({ tags }) => tags.length > 0)) && { leaves }) };
  };
  const exported = exportedComponents(tree);
  for (const [name, fn] of exported) facts.set(name, ownFact(fn));
  const known = new Set([...exported.values()]);
  const handed = new Map(
    jsxOpenings(tree).flatMap((opening) => [...handsOf(tree, opening).map(({ held }) => held), ...(isHeldTag(tree, opening) ? [heldBy(tree, opening.tagName)] : [])]).flatMap(({ components }): [string, Own][] => components.flatMap((found): [string, Own][] => {
      const fn = "local" in found ? local.get(found.local) : undefined;
      return fn === undefined || known.has(fn) || !("local" in found) ? [] : [[found.local, ownFact(fn)]];
    })),
  );
  const uses = [...facts.values(), ...handed.values()].flatMap((fact) => [...(fact.kind === "component" ? [...fact.uses, ...fact.handlers] : []), ...("imports" in fact ? (fact.imports ?? []) : []), ...("from" in fact ? fact.from : [])].map(({ specifier }) => specifier));
  return { ...exportEdges(tree), facts, uses: [...new Set(uses)], ...(handed.size > 0 && { handed }) };
}

export interface Links {
  factsOf(file: string): ModuleFacts;
  fileOf(specifier: string, importer: string): string | undefined;
  // An empty map is of a component that is given nothing and gives a function, which makes it live.
  followedOf(file: string, component: string): ReadonlyMap<string, Follow> | undefined;
  placeOf?(file: string, component: string): Place | undefined;
  movesOf?(file: string, context: string): ContextMoves | undefined;
  tagsOf?(file: string, component: string): HeldValues<object> | undefined;
}

const keyOf = ({ from, name }: { from: string; name: string }): string => `${from}\n${name}`;

function finder({ factsOf, fileOf, followedOf, placeOf, movesOf, tagsOf }: Links): { find(from: string, name: string, seen: Set<string>): Found | undefined; settle(from: string, fact: Own | undefined, seen: ReadonlySet<string>): Fact | undefined } {
  const locate = (from: string, name: string, seen: Set<string>): Located | undefined => {
    const key = keyOf({ from, name });
    if (seen.has(key)) return undefined;
    seen.add(key);
    const facts = factsOf(from);
    if (facts.own.has(name)) return { from, name, own: facts.facts.get(name) };
    const edge = facts.names.find((candidate) => candidate.exported === name);
    if (edge !== undefined) {
      const target = fileOf(edge.specifier, from);
      return target === undefined ? undefined : locate(target, edge.imported, seen);
    }
    if (name === "default") return undefined;
    const origins = new Map<string, Located>();
    gather(from, facts.stars, name, new Set(seen), origins);
    return origins.size === 1 ? [...origins.values()][0] : undefined;
  };
  // Each module is passed once: what a second way to it leads to has been gathered on the first.
  const gather = (from: string, stars: readonly string[], name: string, seen: Set<string>, origins: Map<string, Located>): void => {
    for (const specifier of stars) {
      const target = fileOf(specifier, from);
      if (target === undefined) continue;
      const { own, names, stars: inner } = factsOf(target);
      if (own.has(name) || names.some(({ exported }) => exported === name)) {
        const found = locate(target, name, new Set(seen));
        if (found !== undefined) origins.set(keyOf(found), found);
      } else if (!seen.has(keyOf({ from: target, name }))) {
        seen.add(keyOf({ from: target, name }));
        gather(target, inner, name, seen, origins);
      }
    }
  };
  const mayGive = (from: string, own: Gives, seen = new Set<string>()): boolean =>
    own.gives ||
    own.from.some(({ specifier, name }) => {
      const target = fileOf(specifier, from);
      const found = target === undefined ? undefined : locate(target, name, new Set());
      if (found?.own?.kind !== "giving" || seen.has(keyOf(found))) return false;
      seen.add(keyOf(found));
      return mayGive(found.from, found.own, seen);
    });
  const settle = (from: string, fact: Own | undefined, seen: ReadonlySet<string>): Fact | undefined => {
    if (fact?.kind === "context") return withMoves({ ...fact, file: from }, movesOf?.(from, fact.name));
    const isFunctionIn = ({ specifier, name }: NamedImport): boolean => {
      const target = fileOf(specifier, from);
      return target !== undefined && isFunctionAt((head) => find(target, head, new Set(seen))?.fact, name);
    };
    const makes = (fact?.kind === "giving" || fact?.kind === "function") && fact.makes !== undefined ? { makes: { file: from, name: fact.makes } } : {};
    if (fact?.kind === "function") return { kind: "function", ...makes };
    if (fact?.kind === "functions" || fact?.kind === "giving") {
      const paths = [...(fact.paths ?? []), ...(fact.imports ?? []).filter(isFunctionIn).map(({ local }) => local)];
      if (fact.kind === "giving" && mayGive(from, fact)) return { kind: "giving", callable: fact.callable, paths, ...makes };
      return fact.kind === "giving" && fact.callable ? { kind: "function", ...makes } : paths.length > 0 ? { kind: "functions", paths } : undefined;
    }
    if (fact?.kind !== "component") return fact;
    const { kind, uses, name: declared } = fact;
    const place = placeOf?.(from, declared);
    const followed = followedOf(from, declared);
    const passed = splitFollowed(followed);
    const { live, handlers } = passed;
    const forms = fact.leaves === undefined ? 1 + splitAt(place).length : formsOf(fact.leaves, tagsOf?.(from, declared), splitAt(place)).length;
    const reads = (matches: (fact: Fact | undefined, local: string) => boolean) => ({ local, specifier, name: imported }: NamedImport): boolean => {
      const target = fileOf(specifier, from);
      return target !== undefined && matches(find(target, imported, new Set(seen))?.fact, local);
    };
    const shared = fact.shared || fact.contexts.some(({ name, fields }) => fields.some((field) => fieldPlace(movesOf?.(from, name), field, `${from}\n${declared}`) !== undefined)) || uses.some(reads((read, local) => makesLive(read, fact.consumes.get(local), `${from}\n${declared}`)));
    return { kind, ...passed, leaf: fact.leaf && !mayGive(from, fact), shared, built: fact.built || uses.some(reads(isBuilt)), file: from, name: declared, late: place?.late === true, calls: place === undefined ? [] : [...place.calls].sort(), several: place?.several ?? [], again: place?.again === true, ends: place?.ends === true, ids: place?.ids === true, heard: place?.heard?.values ?? [], met: place?.heard?.met === true, generics: fact.generics, ...(fact.picks && { picks: fact.picks }), ...(fact.makes && { makes: fact.makes }), asked: place?.asked ?? [], runs: place?.runs ?? [], always: place?.always ?? [], liveness: shared || place?.gives === true || fact.handlers.some(isFunctionIn) || (live.length + handlers.length > 0 && !isHolding(followed)) || place?.linked === true ? "live" : fact.liveness, ...(forms > 1 && { forms }) };
  };
  const find = (from: string, name: string, seen: Set<string>): Found | undefined => {
    const located = locate(from, name, seen);
    return located === undefined ? undefined : { origin: keyOf(located), fact: settle(located.from, located.own, seen) };
  };
  return { find, settle };
}

export function findFact(file: string, name: string, links: Links): Fact | undefined {
  return finder(links).find(file, name, new Set())?.fact;
}

// The component a module declares by a name, exported or not.
export function factOfDeclared(file: string, declared: string, links: Links): ComponentFact | undefined {
  const { facts, handed } = links.factsOf(file);
  const own = [...facts.values()].find((fact) => fact.kind === "component" && fact.name === declared) ?? handed?.get(declared);
  const fact = finder(links).settle(file, own, new Set());
  return fact?.kind === "component" ? fact : undefined;
}

export function linkFacts(file: string, links: Links): Facts {
  const { factsOf, fileOf } = links;
  const { find } = finder(links);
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

type SiteTags = ReadonlyMap<string, ReadonlyMap<string, ReadonlyMap<string, readonly ({ element: string } | { file: string; name: string })[]>>>;

// The values of the tags of a module's components, with what is known of each component among them.
export function tagValues(file: string, { tags, together }: Pick<SitePasses, "tags" | "together">, links: Links): ReadonlyMap<string, TagValues> | undefined {
  const components = tags.get(file);
  if (components === undefined) return undefined;
  const known = (value: { element: string } | { file: string; name: string }): ({ element: string } | { fact: ComponentFact })[] => {
    if ("element" in value) return [value];
    const fact = factOfDeclared(value.file, value.name, links);
    return fact === undefined ? [] : [{ fact }];
  };
  return new Map([...components].map(([name, held]) => {
    const places = new Map([...held].map(([tag, values]) => [tag, values.flatMap((value, place) => (known(value).length === 0 ? [] : [place]))]));
    const found = (together.get(file)?.get(name) ?? []).map((given) => new Map([...given].map(([tag, place]) => [tag, places.get(tag)?.indexOf(place) ?? -1] as const).filter(([, place]) => place !== -1)));
    return [name, { tags: new Map([...held].map(([tag, values]) => [tag, values.flatMap(known)])), together: found }];
  }));
}

// The components of a module that a tag of a component may hold.
export function handedIn(file: string, tags: SiteTags): string[] {
  const values = [...tags.values()].flatMap((components) => [...components.values()].flatMap((held) => [...held.values()].flat()));
  return [...new Set(values.flatMap((value) => ("file" in value && value.file === file ? [value.name] : [])))].sort();
}
