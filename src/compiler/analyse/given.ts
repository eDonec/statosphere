import {
  isAwaitExpression,
  type CallExpression,
  type Identifier,
  identifiersIn,
  isBinaryExpression,
  isBlock,
  isCallExpression,
  isCaseClause,
  isConditionalExpression,
  isDefaultClause,
  isElementAccessExpression,
  isExpressionStatement,
  isForInStatement,
  isForOfStatement,
  isFunctionDeclaration,
  isFunctionLikeDeclaration,
  isIdentifier,
  isIfStatement,
  isNewExpression,
  isParameterDeclaration,
  isPropertyAccessExpression,
  isSourceFile,
  isStatement,
  isStringLiteral,
  isVariableDeclaration,
  isWrapper,
  moduleExports,
  type Node,
  type SourceFile,
  SyntaxKind,
  unwrap,
  unwrapAll,
  walk,
} from "../ts/nodes.ts";
import type { Names } from "./captures.ts";
import { assignmentOf, isCallee, isPureWrite } from "./classify.ts";
import { contains } from "./index.ts";
import { isGenerator } from "./runs.ts";

interface Given {
  // The declaration or the assignment that gives a name its value.
  node: Node;
  value: Node | undefined;
  isPure: boolean;
}

// Where code runs: at its own place, or for a function at the place of the call that the module makes as it loads.
export interface Place {
  id: Identifier;
  root: Node;
  call: Node | undefined;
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
export function isPassedOver(node: Node, root: Node): boolean {
  for (let current = node; current !== root; current = current.parent) {
    const { parent } = current;
    if (isIfStatement(parent) && current !== parent.expression && browserTest(parent.expression) === (current === parent.thenStatement)) return true;
    if (isConditionalExpression(parent) && current !== parent.condition && browserTest(parent.condition) === (current === parent.whenTrue)) return true;
    if (isBinaryExpression(parent) && current === parent.right && parent.operatorToken.kind === SyntaxKind.AmpersandAmpersandToken && browserTest(parent.left) === true) return true;
    if (isCallExpression(parent) && isFunctionLikeDeclaration(current) && listens.has(calledName(parent) ?? "")) return true;
  }
  return false;
}

const loops: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.ForStatement, SyntaxKind.ForInStatement, SyntaxKind.ForOfStatement, SyntaxKind.WhileStatement, SyntaxKind.DoStatement]);
const giving: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.EqualsToken, SyntaxKind.QuestionQuestionEqualsToken, SyntaxKind.BarBarEqualsToken, SyntaxKind.AmpersandAmpersandEqualsToken]);

function valueGiven(id: Identifier, node: Node): Node | undefined {
  if (isBinaryExpression(node) && unwrapAll(node.left) === id && giving.has(node.operatorToken.kind)) return node.right;
  return isForOfStatement(node) && unwrapAll(node.initializer) === id ? node.expression : undefined;
}

// By where a name is declared, all that it is given: by its declaration, as the item of a `for … of` or of a `forEach`, and by assignments.
function givenIn(tree: Node, names: Names): ReadonlyMap<number, readonly Given[]> {
  const found = new Map<number, Given[]>();
  const add = (at: number, given: Given): void => {
    const list = found.get(at);
    if (list === undefined) found.set(at, [given]);
    else list.push(given);
  };
  walk(tree, (node) => {
    if (isVariableDeclaration(node)) {
      add(node.getStart(), { node, value: isForOfStatement(node.parent.parent) ? node.parent.parent.expression : node.initializer, isPure: true });
    } else if (isParameterDeclaration(node)) {
      const fn = node.parent as Node & { parameters?: readonly Node[] };
      const call = fn.parent;
      if (fn.parameters?.[0] === node && isCallExpression(call) && isPropertyAccessExpression(call.expression) && call.expression.name.text === "forEach") add(node.getStart(), { node, value: call.expression.expression, isPure: true });
    }
    return undefined;
  });
  for (const id of identifiersIn(tree)) {
    const node = assignmentOf(id);
    const at = node === undefined ? undefined : names.get(id)?.declaration?.start;
    if (node !== undefined && at !== undefined) add(at, { node, value: valueGiven(id, node), isPure: isPureWrite(id) });
  }
  return found;
}

function around(node: Node, test: (outer: Node) => boolean): Node | undefined {
  let outer = node.parent as Node | undefined;
  while (outer !== undefined && !test(outer)) outer = outer.parent;
  return outer;
}

// The statement of its own that an assignment is.
function statementOf(node: Node): Node | undefined {
  let whole = node;
  while (isWrapper(whole.parent)) whole = whole.parent;
  return isExpressionStatement(whole.parent) ? whole.parent : undefined;
}

const isSequence = (node: Node): boolean => isBlock(node) || isSourceFile(node) || isCaseClause(node) || isDefaultClause(node);

// A function declared in a block may be called above the place where it stands, by its name or by another such function.
function isNamedBefore(fn: Node, block: Node & { statements: readonly Node[] }, end: number): boolean {
  const declared = block.statements.filter(isFunctionDeclaration);
  const named = new Set(block.statements.filter((statement) => !isFunctionDeclaration(statement) && statement.getStart() < end));
  for (const node of named) {
    const names = new Set([...identifiersIn(node)].map(({ text }) => text));
    for (const one of declared) if (names.has(one.name?.text ?? "")) named.add(one);
  }
  return named.has(fn);
}

function runsBefore(statement: Node, at: Node): boolean {
  const { parent } = statement;
  if (!isSequence(parent) || !contains(parent, at) || statement.end > at.getStart()) return false;
  const own = around(at, (outer) => outer.parent === parent);
  return own === undefined || !isFunctionDeclaration(own) || (isBlock(parent) && !isNamedBefore(own, parent, statement.end));
}

// Whether a side of an `if` surely gives the name a value, itself or in both sides of one inside it.
function givesIn(side: Node | undefined, statements: ReadonlySet<Node | undefined>): boolean {
  if (side === undefined) return false;
  return (isBlock(side) ? side.statements : [side]).some((one) => statements.has(one) || (isIfStatement(one) && givesIn(one.thenStatement, statements) && givesIn(one.elseStatement, statements)));
}

// From where in the text on a value may still be there when the code at `at` runs, if this one surely ends what was given before.
function endsBefore({ node, isPure }: Given, all: readonly Given[], at: Node): number | undefined {
  if (isVariableDeclaration(node) || isParameterDeclaration(node)) return node.getStart();
  if (!isPure) return undefined;
  if (isForOfStatement(node) || isForInStatement(node)) return contains(node.statement, at) ? node.getStart() : undefined;
  const statement = statementOf(node);
  if (statement === undefined) return undefined;
  if (runsBefore(statement, at)) return node.getStart();
  const statements = new Set(all.map((given) => (given.isPure ? statementOf(given.node) : undefined)));
  for (let inner: Node = statement; ; ) {
    const branch = isBlock(inner.parent) ? inner.parent : inner;
    const choice = branch.parent;
    if (!isIfStatement(choice) || !givesIn(branch === choice.thenStatement ? choice.elseStatement : choice.thenStatement, statements)) return undefined;
    if (runsBefore(choice, at)) return choice.getStart();
    inner = choice;
  }
}

function reaching(all: readonly Given[], at: Node): { values: Given[]; from: number } {
  const ends = all.map((given) => endsBefore(given, all, at)).filter((end) => end !== undefined);
  const from = Math.max(-1, ...ends);
  const values = all.filter(({ node }) => {
    const start = node.getStart();
    if (start === from) return true;
    const fn = around(node, isFunctionLikeDeclaration);
    if (start < from || (fn !== undefined && !contains(fn, at))) return false;
    return start < at.getStart() || loopWith(node, at, from) !== undefined;
  });
  return { values, from };
}

const loopWith = (node: Node, at: Node, from: number): Node | undefined => around(node, (outer) => loops.has(outer.kind) && outer.getStart() > from && contains(outer, at));

const functionsAround = (node: Node): Node[] => {
  const fn = around(node, isFunctionLikeDeclaration);
  return fn === undefined ? [] : [fn, ...functionsAround(fn)];
};

const outOfWrappers = (node: Node): Node => (isWrapper(node.parent) ? outOfWrappers(node.parent) : node);

const callOf = (callee: Node): Node => outOfWrappers(callee).parent;

const isAwaited = (call: Node): boolean => isAwaitExpression(outOfWrappers(call).parent);

// Tells whether a function may run later than where it stands or is called: its name is used as a value, it is called where such a function runs, or it has no name and is no argument of a call.
// So does a generator, and an async function past its first `await`, unless all that call it wait for it.
function laterIn(tree: SourceFile, names: Names): (fn: Node, at: Node) => boolean {
  const named = new Map<number, Node>();
  const exported = new Map<string, Node>();
  const waits = new Map<Node, Node[]>();
  const stored = new Set<Node>();
  const loose = new Set<Node>();
  const functions: Node[] = [];
  walk(tree, (node) => {
    if (isAwaitExpression(node) || (isForOfStatement(node) && node.awaitModifier !== undefined)) {
      const fn = around(node, isFunctionLikeDeclaration);
      const known = fn === undefined ? undefined : waits.get(fn);
      if (known !== undefined) known.push(node);
      else if (fn !== undefined) waits.set(fn, [node]);
    }
    if (!isFunctionLikeDeclaration(node)) return undefined;
    functions.push(node);
    const whole = outOfWrappers(node);
    const { parent } = whole;
    const declared = isFunctionDeclaration(node) ? node : isVariableDeclaration(parent) ? parent : undefined;
    const name = declared?.name;
    if (declared !== undefined && name !== undefined && isIdentifier(name)) {
      named.set(declared.getStart(), node);
      if (functionsAround(node).length === 0) exported.set(name.text, node);
    } else if (!isCallExpression(parent) && !isNewExpression(parent)) stored.add(node);
    else if (!isCallExpression(parent) || parent.expression !== whole || !isAwaited(parent)) loose.add(node);
    if (isGenerator(node)) stored.add(node);
    return undefined;
  });
  // In `cur.push(await next())` the call comes after the `await` in it, and in `await cur.push(1)` before it, unless a function within makes it.
  const isBefore = (wait: Node, at: Node): boolean => wait.getStart() < (around(at, isStatement)?.end ?? at.end) && !(isAwaitExpression(wait) && contains(wait, at) && around(at, isFunctionLikeDeclaration) === around(wait, isFunctionLikeDeclaration));
  const isPast = (fn: Node, at: Node): boolean => waits.get(fn)?.some((wait) => isBefore(wait, at) || loopWith(wait, at, fn.getStart()) !== undefined) === true;
  const isLate = (fn: Node, at: Node): boolean => stored.has(fn) || (loose.has(fn) && isPast(fn, at));

  for (const { local } of moduleExports(tree).lists.flatMap(({ specifiers }) => specifiers)) {
    const fn = exported.get(local);
    if (fn !== undefined) stored.add(fn);
  }
  const calls = new Map<Node, { id: Identifier; to: Node }[]>(functions.map((fn) => [fn, []]));
  for (const id of identifiersIn(tree)) {
    const to = named.get(names.get(id)?.declaration?.start ?? -1);
    if (to === undefined) continue;
    if (!isCallee(id)) stored.add(to);
    else {
      if (!isAwaited(callOf(id))) loose.add(to);
      for (const fn of functionsAround(id)) calls.get(fn)?.push({ id, to });
    }
  }
  const left = functions.filter((fn) => stored.has(fn) || loose.has(fn));
  for (const fn of left) {
    for (const { id, to } of calls.get(fn) ?? []) {
      if (!stored.has(to) && isLate(fn, id)) stored.add(to);
      else if (loose.has(to)) continue;
      loose.add(to);
      left.push(to);
    }
  }
  return isLate;
}

const eitherSide: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.QuestionQuestionToken, SyntaxKind.BarBarToken, SyntaxKind.QuestionQuestionEqualsToken, SyntaxKind.BarBarEqualsToken]);
const rightSide: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.AmpersandAmpersandToken, SyntaxKind.AmpersandAmpersandEqualsToken, SyntaxKind.CommaToken, SyntaxKind.EqualsToken]);

// The expression around `node` that may have its value: brackets, a cast, a choice, or an assignment that gives it.
export function aroundValue(node: Node): Node | undefined {
  const { parent } = node;
  if (isWrapper(parent)) return parent;
  if (isConditionalExpression(parent)) return node === parent.condition ? undefined : parent;
  if (!isBinaryExpression(parent)) return undefined;
  const { kind } = parent.operatorToken;
  return eitherSide.has(kind) || (rightSide.has(kind) && node === parent.right) ? parent : undefined;
}

function sidesOf(value: Node): Identifier[] {
  const node = unwrapAll(value);
  if (isPropertyAccessExpression(node) || isElementAccessExpression(node)) return sidesOf(node.expression);
  if (isConditionalExpression(node)) return [...sidesOf(node.whenTrue), ...sidesOf(node.whenFalse)];
  if (isBinaryExpression(node) && eitherSide.has(node.operatorToken.kind)) return [...sidesOf(node.left), ...sidesOf(node.right)];
  if (isBinaryExpression(node) && rightSide.has(node.operatorToken.kind)) return sidesOf(node.right);
  return isIdentifier(node) ? [node] : [];
}

const basesOf = (value: Node): Identifier[] => sidesOf(value).filter((id) => !isPassedOver(id, value));

// The names whose value another name may stand for at a place, through other names too.
export function aliasesIn(tree: SourceFile, names: Names): (place: Place) => readonly Identifier[] {
  const given = givenIn(tree, names);
  let later: ReturnType<typeof laterIn> | undefined;
  const valuesAt = ({ id, root, call }: Place): readonly Given[] => {
    const at = names.get(id)?.declaration?.start;
    const all = (at === undefined ? undefined : given.get(at)) ?? [];
    const split = call === undefined || at === undefined || !contains(root, id) || (root.getStart() <= at && at < root.end) ? undefined : call;
    const isInside = ({ node }: Given): boolean => split === undefined || contains(root, node);
    const inside = reaching(all.filter(isInside), id);
    const outside = split === undefined || inside.from >= 0 ? [] : reaching(all.filter((one) => !isInside(one)), split).values;
    const values = [...inside.values, ...outside];
    if (all.length === values.length) return values;
    later ??= laterIn(tree, names);
    if (!functionsAround(id).some((fn) => inside.from < fn.getStart() && later?.(fn, id) === true)) return values;
    // Such a function also sees what the name is given after it, or in another round of a loop around both.
    const isLate = (one: Given): boolean => {
      const place = isInside(one) || split === undefined ? id : split;
      const fn = around(one.node, isFunctionLikeDeclaration);
      if (fn !== undefined && !contains(fn, id) && !contains(fn, place)) return false;
      return one.node.getStart() > (place === id ? inside.from : place.getStart()) || loopWith(one.node, place, at ?? -1) !== undefined;
    };
    return all.filter((one) => values.includes(one) || isLate(one));
  };
  return (place) => {
    const found = new Set<Identifier>();
    const visit = (id: Identifier): void => {
      for (const { value } of valuesAt({ ...place, id })) {
        for (const base of value === undefined ? [] : basesOf(value)) {
          if (found.has(base)) continue;
          found.add(base);
          visit(base);
        }
      }
    };
    visit(place.id);
    return [...found];
  };
}
