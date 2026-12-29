import {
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
  isStringLiteral,
  isVariableDeclaration,
  isWrapper,
  type Node,
  SyntaxKind,
  unwrap,
  unwrapAll,
  walk,
} from "../ts/nodes.ts";
import type { Names } from "./captures.ts";
import { assignmentOf, isCallee, isPureWrite } from "./classify.ts";
import { contains } from "./index.ts";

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

// From where in the text on a value may still be there when the code at `at` runs, if this one surely ends what was given before.
function endsBefore({ node, isPure }: Given, all: readonly Given[], at: Node): number | undefined {
  if (isVariableDeclaration(node) || isParameterDeclaration(node)) return node.getStart();
  if (!isPure) return undefined;
  if (isForOfStatement(node) || isForInStatement(node)) return contains(node.statement, at) ? node.getStart() : undefined;
  const statement = statementOf(node);
  if (statement === undefined) return undefined;
  if (runsBefore(statement, at)) return node.getStart();
  const branch = isBlock(statement.parent) ? statement.parent : statement;
  const choice = branch.parent;
  if (!isIfStatement(choice) || !runsBefore(choice, at)) return undefined;
  const other = branch === choice.thenStatement ? choice.elseStatement : choice.thenStatement;
  const isGiven = all.some((given) => {
    const own = given.isPure ? statementOf(given.node) : undefined;
    return own !== undefined && (own === other || (own.parent === other && isBlock(other)));
  });
  return isGiven ? choice.getStart() : undefined;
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

// Whether a function may run later than where it stands or is called: its name is used as a value, a function that calls it is stored, or it has no name and is no argument of a call.
function isStored(fn: Node, seen: Set<Node> = new Set()): boolean {
  if (seen.has(fn)) return false;
  seen.add(fn);
  let whole = fn;
  while (isWrapper(whole.parent)) whole = whole.parent;
  const { parent } = whole;
  const named = isFunctionDeclaration(fn) ? fn : isVariableDeclaration(parent) ? parent : undefined;
  if (named === undefined) return !isCallExpression(parent) && !isNewExpression(parent);
  const { name } = named;
  const scope = around(named, isSequence);
  if (name === undefined || !isIdentifier(name) || scope === undefined) return true;
  return identifiersIn(scope).some((id) => id.text === name.text && (!isCallee(id) || functionsAround(id).some((outer) => isStored(outer, seen))));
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
export function aliasesIn(tree: Node, names: Names): (place: Place) => readonly Identifier[] {
  const given = givenIn(tree, names);
  const valuesAt = ({ id, root, call }: Place): readonly Given[] => {
    const at = names.get(id)?.declaration?.start;
    const all = (at === undefined ? undefined : given.get(at)) ?? [];
    const split = call === undefined || at === undefined || !contains(root, id) || (root.getStart() <= at && at < root.end) ? undefined : call;
    const isInside = ({ node }: Given): boolean => split === undefined || contains(root, node);
    const inside = reaching(all.filter(isInside), id);
    const outside = split === undefined || inside.from >= 0 ? [] : reaching(all.filter((one) => !isInside(one)), split).values;
    const values = [...inside.values, ...outside];
    if (all.length === values.length || !functionsAround(id).some((fn) => inside.from < fn.getStart() && isStored(fn))) return values;
    // A stored function also sees what the name is given after it, or in another round of a loop around both.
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
