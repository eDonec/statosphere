import {
  type Identifier,
  identifiersIn,
  isBinaryExpression,
  isBlock,
  isCallExpression,
  isElementAccessExpression,
  isExpressionStatement,
  isForInStatement,
  isForOfStatement,
  isFunctionLikeDeclaration,
  isIdentifier,
  isParameterDeclaration,
  isPropertyAccessExpression,
  isSourceFile,
  isVariableDeclaration,
  isWrapper,
  type Node,
  SyntaxKind,
  unwrapAll,
  walk,
} from "../ts/nodes.ts";
import type { Names } from "./captures.ts";
import { assignmentOf, isPureWrite } from "./classify.ts";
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

// Whether nothing given earlier is left when the code at `at` runs.
function isLast({ node, isPure }: Given, at: Node): boolean {
  if (isVariableDeclaration(node) || isParameterDeclaration(node)) return true;
  if (!isPure) return false;
  if (isForOfStatement(node) || isForInStatement(node)) return contains(node.statement, at);
  let whole = node;
  while (isWrapper(whole.parent)) whole = whole.parent;
  const statement = whole.parent;
  return isExpressionStatement(statement) && (isBlock(statement.parent) || isSourceFile(statement.parent)) && contains(statement.parent, at) && statement.end <= at.getStart();
}

function reaching(all: readonly Given[], at: Node): { values: Given[]; isWhole: boolean } {
  const last = all.filter((given) => isLast(given, at)).reduce<Given | undefined>((found, given) => (found === undefined || given.node.getStart() > found.node.getStart() ? given : found), undefined);
  const from = last?.node.getStart() ?? -1;
  const values = all.filter((given) => {
    const start = given.node.getStart();
    if (given === last) return true;
    const fn = around(given.node, isFunctionLikeDeclaration);
    if (start < from || (fn !== undefined && !contains(fn, at))) return false;
    return start < at.getStart() || around(given.node, (outer) => loops.has(outer.kind) && outer.getStart() > from && contains(outer, at)) !== undefined;
  });
  return { values, isWhole: last !== undefined };
}

function baseOf(value: Node): Identifier | undefined {
  let node = unwrapAll(value);
  while (isPropertyAccessExpression(node) || isElementAccessExpression(node)) node = unwrapAll(node.expression);
  return isIdentifier(node) ? node : undefined;
}

// The names whose value another name may stand for at a place, through other names too.
export function aliasesIn(tree: Node, names: Names): (place: Place) => readonly Identifier[] {
  const given = givenIn(tree, names);
  const valuesAt = ({ id, root, call }: Place): readonly Given[] => {
    const at = names.get(id)?.declaration?.start;
    const all = (at === undefined ? undefined : given.get(at)) ?? [];
    if (call === undefined || at === undefined || !contains(root, id) || (root.getStart() <= at && at < root.end)) return reaching(all, id).values;
    const inside = reaching(all.filter(({ node }) => contains(root, node)), id);
    return inside.isWhole ? inside.values : [...inside.values, ...reaching(all.filter(({ node }) => !contains(root, node)), call).values];
  };
  return (place) => {
    const found = new Set<Identifier>();
    const visit = (id: Identifier): void => {
      for (const { value } of valuesAt({ ...place, id })) {
        const base = value === undefined ? undefined : baseOf(value);
        if (base === undefined || found.has(base)) continue;
        found.add(base);
        visit(base);
      }
    };
    visit(place.id);
    return [...found];
  };
}
