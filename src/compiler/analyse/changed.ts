import type { Type } from "../ts/queries.ts";
import {
  type Identifier,
  identifiersIn,
  importedName,
  isBinaryExpression,
  isCallExpression,
  isDeleteExpression,
  isElementAccessExpression,
  isExportAssignment,
  isExpressionStatement,
  isFunctionLikeDeclaration,
  isImportDeclaration,
  isNamespaceImport,
  isObjectBindingPattern,
  isObjectLiteralExpression,
  isPropertyAccessExpression,
  isStatement,
  isStringLiteral,
  isIdentifier,
  isVariableDeclaration,
  isVariableStatement,
  SyntaxKind,
  walk,
  keyIn,
  moduleConstants,
  moduleExportLists,
  runeOf,
  type Node,
  type SourceFile,
  topLevelNames,
} from "../ts/nodes.ts";
import { aliasesIn, aroundValue, isPassedOver } from "./given.ts";
import type { Names } from "./captures.ts";
import { assignmentOf, isCallee } from "./classify.ts";
import { isFunctionLike } from "./components.ts";
import { retryOnce, typesOf, type Work } from "./index.ts";

export interface Change {
  // Only this property changes, of a function, a class or a namespace.
  property: string | undefined;
  text: string;
  line: number;
}

// By where the name is declared. The client variant has none of the statements that change it.
export type Changes = ReadonlyMap<number, readonly Change[]>;

interface Found {
  id: Identifier;
  // Where the changed value is reached from the name: `config.sizes` for `config.sizes.push(1)`.
  target: Node;
  method: string | undefined;
  root: Node;
  call: Node | undefined;
  // What `Object.assign` and the like set of a function, which is itself the same.
  sets?: readonly string[] | undefined;
}

const setters = /^(Object\.(assign|defineProperty|defineProperties)|Reflect\.set)$/;

// The properties that a call sets of its first argument, as far as the text names them.
function setBy(node: Node): readonly string[] | undefined {
  const { parent } = node;
  if (!isCallExpression(parent) || parent.arguments[0] !== node || !setters.test(parent.expression.getText())) return undefined;
  return parent.arguments.slice(1).flatMap((given) => (isStringLiteral(given) ? [given.text] : isObjectLiteralExpression(given) ? given.properties.flatMap((one) => keyIn(one) ?? []) : []));
}

function changeAt(id: Identifier): Pick<Found, "target" | "method" | "sets"> | undefined {
  let node: Node = id;
  for (;;) {
    const { parent } = node;
    if (assignmentOf(node) !== undefined || isDeleteExpression(parent)) return { target: node, method: undefined };
    const sets = setBy(node);
    if (sets !== undefined) return { target: node, method: undefined, sets };
    if (isPropertyAccessExpression(node) && isCallExpression(parent) && parent.expression === node) return { target: node.expression, method: node.name.text };
    const next = (isPropertyAccessExpression(parent) || isElementAccessExpression(parent)) && parent.expression === node ? parent : aroundValue(node);
    if (next === undefined) return undefined;
    node = next;
  }
}

function wholeOf(id: Identifier): Node {
  let node: Node = id;
  for (let next = aroundValue(node); next !== undefined; next = aroundValue(node)) node = next;
  return node;
}

function propertyOf(id: Identifier): string | undefined {
  const node = wholeOf(id);
  const { parent } = node;
  if (isPropertyAccessExpression(parent) && parent.expression === node) return parent.name.text;
  if (isElementAccessExpression(parent) && parent.expression === node && isStringLiteral(parent.argumentExpression)) return parent.argumentExpression.text;
  return undefined;
}

// Where each import is declared, and the name that the other module has for it, which a namespace has not.
function importsIn(tree: SourceFile): { at: number; specifier: string; name: string | undefined }[] {
  return tree.statements.flatMap((statement) => {
    if (!isImportDeclaration(statement) || !isStringLiteral(statement.moduleSpecifier)) return [];
    const specifier = statement.moduleSpecifier.text;
    const { name, namedBindings } = statement.importClause ?? {};
    const whole = name === undefined ? [] : [{ at: name.getStart(), specifier, name: "default" }];
    if (namedBindings === undefined) return whole;
    if (isNamespaceImport(namedBindings)) return [...whole, { at: namedBindings.getStart(), specifier, name: undefined }];
    return [...whole, ...namedBindings.elements.map((element) => ({ at: element.getStart(), specifier, name: importedName(element) }))];
  });
}

export function changedAtLoad(work: Work, names: Names): Changes {
  const { tree } = work.input;
  const bare = tree.statements.filter((statement) => topLevelNames(statement).length === 0 && !isImportDeclaration(statement) && !isExportAssignment(statement) && !isFunctionLike(statement));
  const changes = new Map<number, Change[]>();
  if (bare.length === 0) return changes;
  const functions = new Map(tree.statements.flatMap((statement) => (isFunctionLikeDeclaration(statement) ? topLevelNames(statement).map((name) => [name, statement as Node] as const) : [])));
  for (const { name, value } of moduleConstants(tree)) if (isFunctionLikeDeclaration(value)) functions.set(name, value);
  const stores = new Set(moduleConstants(tree).filter(({ value }) => runeOf(value) === "$store").map(({ name }) => name));
  // Not a name of a block at the top of the module.
  const bundledAt = (id: Identifier): number | undefined => {
    const { class: kind, declaration } = names.get(id) ?? {};
    const at = declaration?.start;
    if (kind !== "bundled" || at === undefined || stores.has(id.text)) return undefined;
    return tree.statements.some((statement) => statement.getStart() <= at && at < statement.end && topLevelNames(statement).includes(id.text)) ? at : undefined;
  };

  const found: Found[] = [];
  const visit = (root: Node, call: Node | undefined, called: Set<Node>): void => {
    for (const id of identifiersIn(root)) {
      if (isPassedOver(id, root)) continue;
      const change = changeAt(id);
      if (change !== undefined) found.push({ id, ...change, root, call });
      const fn = isCallee(id) && bundledAt(id) !== undefined ? functions.get(id.text) : undefined;
      if (fn === undefined || called.has(fn)) continue;
      called.add(fn);
      visit(fn, call ?? id, called);
    }
  };
  for (const statement of bare) visit(statement, undefined, new Set());
  if (found.length === 0) return changes;

  const changing = new Set<Found>();
  const owners = new Set<Found>();
  const isPlace = ({ id, target }: Found): boolean => target === id || target === wholeOf(id);
  retryOnce(work, () => {
    changing.clear();
    owners.clear();
    const calls = found.filter(({ method }) => method !== undefined);
    const held = found.filter((one) => (one.sets !== undefined && isPlace(one)) || (propertyOf(one.id) !== undefined && !(one.method !== undefined && isPlace(one))));
    const nodes = [...new Set([...calls.map(({ target }) => target), ...held.map(({ id }) => id)])];
    const types = nodes.length === 0 ? new Map<Node, Type>() : typesOf(work, nodes);
    for (const one of found) if (one.method === undefined || work.input.queries.changedBy(types.get(one.target) as Type, one.method)) changing.add(one);
    for (const one of held) if (work.input.queries.isFunction(types.get(one.id) as Type)) owners.add(one);
  });

  const aliases = aliasesIn(tree, names);
  const imported = importsIn(tree);
  const isNamespace = (at: number): boolean => imported.some((one) => one.at === at && one.name === undefined);
  const { text } = tree;
  const add = (at: number, property: string | undefined, quoted: Node): void => {
    let shown = quoted;
    while (!isStatement(shown)) shown = shown.parent;
    const start = shown.getStart();
    const line = text.slice(0, start).split("\n").length;
    const list = changes.get(at) ?? [];
    list.push({ property, text: (text.slice(start, shown.end).split("\n")[0] ?? "").trim(), line });
    changes.set(at, list);
  };
  // A module may import one value by several names, and in its whole namespace.
  const addAll = (at: number, property: string | undefined, quoted: Node): void => {
    add(at, property, quoted);
    const own = imported.find((one) => one.at === at);
    const name = own?.name ?? property;
    if (own === undefined || name === undefined) return;
    const inner = own.name === undefined ? undefined : property;
    for (const other of imported) {
      if (other.at === at || other.specifier !== own.specifier) continue;
      if (other.name === name) add(other.at, inner, quoted);
      else if (other.name === undefined && inner === undefined) add(other.at, name, quoted);
    }
  };
  for (const one of found) {
    if (!changing.has(one)) continue;
    const { id, target, root, call } = one;
    const quoted = call ?? id;
    const at = bundledAt(id);
    const properties = one.sets !== undefined && isPlace(one) && owners.has(one) ? one.sets : [owners.has(one) || (at !== undefined && isNamespace(at)) ? propertyOf(id) : undefined];
    if (at !== undefined) for (const property of properties) addAll(at, property, quoted);
    if (target === id && one.method === undefined && one.sets === undefined) continue;
    for (const from of aliases({ id, root, call })) {
      const source = bundledAt(from);
      if (source !== undefined) addAll(source, isNamespace(source) ? propertyOf(from) : undefined, quoted);
    }
  }
  return changes;
}

// The change that a read sees. A function whose property changes is itself the same.
export function changeOf(changes: Changes, names: Names, id: Identifier): Change | undefined {
  if (changes.size === 0) return undefined;
  const read = propertyOf(id);
  const { parent } = id;
  const picks = isElementAccessExpression(parent) && parent.expression === id && read === undefined;
  const takesApart = isVariableDeclaration(parent) && parent.initializer === id && isObjectBindingPattern(parent.name);
  return changes.get(names.get(id)?.declaration?.start ?? -1)?.find(({ property }) => property === undefined || property === read || picks || takesApart);
}

export function changeWithin(changes: Changes, node: Node): Change | undefined {
  const start = node.getStart();
  for (const [at, list] of changes) {
    const whole = start <= at && at < node.end ? list.find(({ property }) => property === undefined) : undefined;
    if (whole !== undefined) return whole;
  }
  return undefined;
}

const fills = /^(set|add|push|unshift|append)$/;
const mutates = /^(push|pop|shift|unshift|splice|sort|reverse|fill|copyWithin|set|add|delete|clear|append)$/;

const outermost = (node: Node): Node | undefined => {
  let found: Node | undefined;
  for (let at = node; at.parent !== undefined; at = at.parent) if (isFunctionLikeDeclaration(at)) found = at;
  return found;
};

// The names that are read only in functions which fill them, as a cache is: the browser fills its own.
export function cachesIn(tree: SourceFile): string[] {
  const uses = new Map<string, Use[]>();
  const exported = new Set(moduleExportLists(tree).map(({ local }) => local));
  const declared = new Set(tree.statements.flatMap((statement) => (isVariableStatement(statement) && !isExported(statement) ? topLevelNames(statement).filter((name) => !exported.has(name)) : [])));
  for (const id of identifiersIn(tree)) {
    if (!declared.has(id.text) || (isVariableDeclaration(id.parent) && id.parent.name === id)) continue;
    const change = changeAt(id);
    uses.set(id.text, [...(uses.get(id.text) ?? []), { fn: outermost(id), fills: change !== undefined && (change.method === undefined || fills.test(change.method)), reads: change === undefined || !isDropped(id) }]);
  }
  return filledWhereRead(uses);
}

interface Use {
  fn: Node | undefined;
  fills: boolean;
  reads: boolean;
}

const filledWhereRead = (uses: ReadonlyMap<string, readonly Use[]>): string[] =>
  [...uses].filter(([, found]) => found.every(({ fn }) => fn !== undefined && found.some((one) => one.fn === fn && one.fills) && found.some((one) => one.fn === fn && one.reads))).map(([name]) => name);

// The fields of a class that are such a cache, `this.all ??= make()`. What its constructor writes is their first value.
export function cachesOf(made: Node): string[] {
  const uses = new Map<string, Use[]>();
  walk(made, (node) => {
    if (node.kind === SyntaxKind.Constructor) return false;
    if (!isPropertyAccessExpression(node) || !isIdentifier(node.name)) return undefined;
    const isOwn = node.expression.kind === SyntaxKind.ThisKeyword;
    const writes = assignmentOf(node) !== undefined;
    const call = isPropertyAccessExpression(node.parent) && isCallExpression(node.parent.parent) && node.parent.parent.expression === node.parent ? node.parent.name.text : undefined;
    const isChange = writes || (call !== undefined && mutates.test(call));
    uses.set(node.name.text, [...(uses.get(node.name.text) ?? []), { fn: isOwn ? methodOf(node, made) : undefined, fills: writes || (call !== undefined && fills.test(call)), reads: !isChange || !isDropped(node) }]);
    return undefined;
  });
  return filledWhereRead(uses);
}

function methodOf(node: Node, made: Node): Node | undefined {
  let found: Node | undefined;
  for (let at = node; at !== made; at = at.parent) if (isFunctionLikeDeclaration(at)) found = at;
  return found;
}

// Whether a change leaves the old value unread: `word = "b"`, or a call whose result nothing takes.
function isDropped(id: Node): boolean {
  let at = id;
  for (let node = id; !isStatement(node); node = node.parent) if (isBinaryExpression(node) && node.operatorToken.kind === SyntaxKind.EqualsToken) return true;
  while (!isStatement(at) && !isFunctionLikeDeclaration(at.parent)) at = at.parent;
  return isExpressionStatement(at);
}

// Whether a declaration changes something in its own text, and not only in a function that it calls.
export function changesInPlace(statement: Node): boolean {
  let isFound = false;
  walk(statement, (node) => {
    if (isFunctionLikeDeclaration(node)) return false;
    isFound ||= (isIdentifier(node) && assignmentOf(node) !== undefined) || isDeleteExpression(node) || (isCallExpression(node) && ((isPropertyAccessExpression(node.expression) && mutates.test(node.expression.name.text)) || setters.test(node.expression.getText())));
    isFound ||= (isPropertyAccessExpression(node) || isElementAccessExpression(node)) && assignmentOf(node) !== undefined;
    return isFound ? false : undefined;
  });
  return isFound;
}

export const isExported = (statement: Node): boolean => (statement as { modifiers?: readonly Node[] }).modifiers?.some(({ kind }) => kind === SyntaxKind.ExportKeyword) === true;
