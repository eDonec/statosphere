import type { Type } from "../ts/queries.ts";
import {
  type CallExpression,
  type Identifier,
  identifiersIn,
  isBinaryExpression,
  isCallExpression,
  isConditionalExpression,
  isDeleteExpression,
  isElementAccessExpression,
  isExportAssignment,
  isForOfStatement,
  isFunctionLikeDeclaration,
  isIdentifier,
  isIfStatement,
  isImportDeclaration,
  isNamespaceImport,
  isObjectBindingPattern,
  isParameterDeclaration,
  isPropertyAccessExpression,
  isStatement,
  isStringLiteral,
  isVariableDeclaration,
  isWrapper,
  moduleConstants,
  runeOf,
  type Node,
  type Statement,
  SyntaxKind,
  topLevelNames,
  unwrap,
  unwrapAll,
  walk,
} from "../ts/nodes.ts";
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
  statement: Statement;
  quoted: Node;
}

const listens: ReadonlySet<string> = new Set(["addEventListener", "addListener", "on", "once"]);
const browserNames: ReadonlySet<string> = new Set(["window", "document"]);

// What a test on `typeof window` says of the browser, or nothing for another test.
function browserTest(test: Node): boolean | undefined {
  const node = unwrap(test);
  if (!isBinaryExpression(node)) return undefined;
  const { kind } = node.operatorToken;
  if (kind === SyntaxKind.AmpersandAmpersandToken) return browserTest(node.left) === true || browserTest(node.right) === true ? true : undefined;
  const same = kind === SyntaxKind.EqualsEqualsEqualsToken || kind === SyntaxKind.EqualsEqualsToken;
  if (!same && kind !== SyntaxKind.ExclamationEqualsEqualsToken && kind !== SyntaxKind.ExclamationEqualsToken) return undefined;
  const asked = unwrap(node.left);
  const name = asked.kind === SyntaxKind.TypeOfExpression ? (asked as Node & { expression: Node }).expression : undefined;
  return name !== undefined && isIdentifier(name) && browserNames.has(name.text) && isStringLiteral(node.right) && node.right.text === "undefined" ? !same : undefined;
}

function calledName({ expression }: CallExpression): string | undefined {
  return isPropertyAccessExpression(expression) ? expression.name.text : isIdentifier(expression) ? expression.text : undefined;
}

// The build does not come here as the module loads: a branch for the browser, or the callback of a listener.
function isPassedOver(node: Node, root: Node): boolean {
  for (let current = node; current !== root; current = current.parent) {
    const { parent } = current;
    if (isIfStatement(parent) && current !== parent.expression && browserTest(parent.expression) === (current === parent.thenStatement)) return true;
    if (isConditionalExpression(parent) && current !== parent.condition && browserTest(parent.condition) === (current === parent.whenTrue)) return true;
    if (isBinaryExpression(parent) && current === parent.right && parent.operatorToken.kind === SyntaxKind.AmpersandAmpersandToken && browserTest(parent.left) === true) return true;
    if (isCallExpression(parent) && isFunctionLikeDeclaration(current) && listens.has(calledName(parent) ?? "")) return true;
  }
  return false;
}

function changeAt(id: Identifier): { target: Node; method: string | undefined } | undefined {
  let node: Node = id;
  for (;;) {
    const { parent } = node;
    if (assignmentOf(node) !== undefined || isDeleteExpression(parent)) return { target: node, method: undefined };
    if (isPropertyAccessExpression(node) && isCallExpression(parent) && parent.expression === node) return { target: node.expression, method: node.name.text };
    if (!isWrapper(parent) && !((isPropertyAccessExpression(parent) || isElementAccessExpression(parent)) && parent.expression === node)) return undefined;
    node = parent;
  }
}

function propertyOf(id: Identifier): string | undefined {
  let node: Node = id;
  while (isWrapper(node.parent)) node = node.parent;
  const { parent } = node;
  if (isPropertyAccessExpression(parent) && parent.expression === node) return parent.name.text;
  if (isElementAccessExpression(parent) && parent.expression === node && isStringLiteral(parent.argumentExpression)) return parent.argumentExpression.text;
  return undefined;
}

function baseOf(value: Node): Identifier | undefined {
  let node = unwrapAll(value);
  while (isPropertyAccessExpression(node) || isElementAccessExpression(node)) node = unwrapAll(node.expression);
  return isIdentifier(node) ? node : undefined;
}

// The values that other names are given, by where those are declared: an alias, the item of a `for … of` or of a `forEach`.
function aliasesIn(tree: Node): ReadonlyMap<number, Node> {
  const found = new Map<number, Node>();
  walk(tree, (node) => {
    if (isVariableDeclaration(node)) {
      const value = isForOfStatement(node.parent.parent) ? node.parent.parent.expression : node.initializer;
      if (value !== undefined) found.set(node.getStart(), value);
    } else if (isParameterDeclaration(node)) {
      const fn = node.parent as Node & { parameters?: readonly Node[] };
      const call = fn.parent;
      if (fn.parameters?.[0] === node && isCallExpression(call) && isPropertyAccessExpression(call.expression) && call.expression.name.text === "forEach") found.set(node.getStart(), call.expression.expression);
    }
    return undefined;
  });
  return found;
}

function isNamespace(work: Work, at: number): boolean {
  const statement = work.input.tree.statements.find((one) => one.getStart() <= at && at < one.end);
  const bindings = statement !== undefined && isImportDeclaration(statement) ? statement.importClause?.namedBindings : undefined;
  return bindings !== undefined && isNamespaceImport(bindings) && bindings.getStart() === at;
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
  const visit = (root: Node, statement: Statement, call: Node | undefined, called: Set<Node>): void => {
    for (const id of identifiersIn(root)) {
      if (isPassedOver(id, root)) continue;
      const change = changeAt(id);
      if (change !== undefined) found.push({ id, ...change, statement, quoted: call ?? id });
      const fn = isCallee(id) && bundledAt(id) !== undefined ? functions.get(id.text) : undefined;
      if (fn === undefined || called.has(fn)) continue;
      called.add(fn);
      visit(fn, statement, call ?? id, called);
    }
  };
  for (const statement of bare) visit(statement, statement, undefined, new Set());
  if (found.length === 0) return changes;

  const changing = new Set<Found>();
  const owners = new Set<Found>();
  const isPlace = ({ id, target }: Found): boolean => target === id || isWrapper(target.parent) && unwrapAll(target) === id;
  retryOnce(work, () => {
    changing.clear();
    owners.clear();
    const calls = found.filter(({ method }) => method !== undefined);
    const held = found.filter((one) => propertyOf(one.id) !== undefined && !(one.method !== undefined && isPlace(one)));
    const nodes = [...new Set([...calls.map(({ target }) => target), ...held.map(({ id }) => id)])];
    const types = nodes.length === 0 ? new Map<Node, Type>() : typesOf(work, nodes);
    for (const one of found) if (one.method === undefined || work.input.queries.changedBy(types.get(one.target) as Type, one.method)) changing.add(one);
    for (const one of held) if (work.input.queries.isFunction(types.get(one.id) as Type)) owners.add(one);
  });

  const aliases = aliasesIn(tree);
  // A name that is given another value somewhere may no longer stand for the first one.
  const moved = new Set(identifiersIn(tree).filter((id) => assignmentOf(id) !== undefined).map((id) => names.get(id)?.declaration?.start));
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
  for (const one of found) {
    if (!changing.has(one)) continue;
    const { id, target, quoted } = one;
    const at = bundledAt(id);
    if (at !== undefined) {
      add(at, owners.has(one) || isNamespace(work, at) ? propertyOf(id) : undefined, quoted);
    }
    if (target === id && one.method === undefined) continue;
    const seen = new Set<Node>();
    for (let from: Identifier | undefined = id; from !== undefined && !seen.has(from); ) {
      seen.add(from);
      const declared: number = names.get(from)?.declaration?.start ?? -1;
      const value: Node | undefined = moved.has(declared) ? undefined : aliases.get(declared);
      from = value === undefined ? undefined : baseOf(value);
      const source = from === undefined ? undefined : bundledAt(from);
      if (source !== undefined) add(source, undefined, quoted);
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
