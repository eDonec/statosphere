import {
  isAssignmentOperator,
  isBinaryExpression,
  isCallExpression,
  isDeleteExpression,
  isElementAccessExpression,
  isExportAssignment,
  isFunctionLikeDeclaration,
  isIdentifier,
  isImportDeclaration,
  isExportDeclaration,
  isNonNullExpression,
  isNumericLiteral,
  isObjectLiteralExpression,
  isParenthesizedExpression,
  isPostfixUnaryExpression,
  isPrefixUnaryExpression,
  isPropertyAccessExpression,
  isStringLiteral,
  type Node,
  type SourceFile,
  type Statement,
  SyntaxKind,
  topLevelNames,
} from "../compiler/ts/nodes.ts";

export interface LoadChange {
  file: string;
  at: number;
  key: string;
  path: readonly string[];
}

const mutates = new Set(["push", "pop", "shift", "unshift", "splice", "sort", "reverse", "fill", "copyWithin", "set", "add", "delete", "clear", "append"]);
const callsAtOnce = new Set(["forEach", "map", "filter", "some", "every", "find", "findIndex", "reduce", "flatMap"]);
const setters = /^(?:Object\.(?:assign|defineProperty|defineProperties)|Reflect\.set)$/;
const isMeant = (statement: Node): boolean => /\b(?:window|document)\b/.test(statement.getText());

export const isBare = (statement: Statement): boolean => topLevelNames(statement).length === 0 && !isImportDeclaration(statement) && !isExportDeclaration(statement) && !isExportAssignment(statement) && !isFunctionLikeDeclaration(statement);

export const mayChange = (tree: SourceFile): boolean => tree.statements.some((statement) => isBare(statement) && !isMeant(statement));

interface Place {
  key: string;
  path: readonly string[];
}

export interface Known {
  fileAt(statement: Node): string;
  keyOf(name: string): string | undefined;
  bodyOf(name: string): Node | undefined;
}

function reached(from: Node, start: Place): { node: Node; path: readonly string[] } {
  const path = [...start.path];
  let node = from;
  for (;;) {
    const { parent } = node;
    if (isParenthesizedExpression(parent) || isNonNullExpression(parent)) node = parent;
    else if (isPropertyAccessExpression(parent) && parent.expression === node) {
      if (isCallExpression(parent.parent) && parent.parent.expression === parent) return { node: parent, path };
      path.push(parent.name.text);
      node = parent;
    } else if (isElementAccessExpression(parent) && parent.expression === node && (isStringLiteral(parent.argumentExpression) || isNumericLiteral(parent.argumentExpression))) {
      path.push(parent.argumentExpression.text);
      node = parent;
    } else return { node, path };
  }
}

function setIn(node: Node): readonly (string | undefined)[] {
  const { parent } = node;
  if (!isCallExpression(parent) || parent.arguments[0] !== node) return [undefined];
  const given = parent.arguments.slice(1);
  if (given.length === 0 || !given.every(isObjectLiteralExpression)) return [undefined];
  return given.flatMap(({ properties }) => [...properties].map((one) => {
    const { name } = one as { name?: Node };
    return name !== undefined && (isIdentifier(name) || isStringLiteral(name)) ? name.text : undefined;
  }));
}

function isChanged(node: Node): boolean {
  const { parent } = node;
  if (isPropertyAccessExpression(node) && isCallExpression(parent) && parent.expression === node) return mutates.has(node.name.text);
  if (isElementAccessExpression(parent) && parent.expression === node) return isChanged(parent);
  if (isBinaryExpression(parent)) return parent.left === node && isAssignmentOperator(parent.operatorToken.kind);
  if (isPostfixUnaryExpression(parent) || isDeleteExpression(parent)) return true;
  if (isPrefixUnaryExpression(parent)) return [SyntaxKind.PlusPlusToken, SyntaxKind.MinusMinusToken].includes(parent.operator);
  return isCallExpression(parent) && parent.arguments[0] === node && setters.test(parent.expression.getText());
}

export function loadChanges(tree: SourceFile, { fileAt, keyOf, bodyOf }: Known): LoadChange[] {
  const found: LoadChange[] = [];
  const counts = new Map<string, number>();
  for (const statement of tree.statements) {
    if (!isBare(statement)) continue;
    const file = fileAt(statement);
    const at = counts.get(file) ?? 0;
    counts.set(file, at + 1);
    if (file === "" || isMeant(statement)) continue;
    const run = (root: Node, given: ReadonlyMap<string, Place | undefined>, open: ReadonlySet<Node>): void => {
      const placeOf = (name: string): Place | undefined => {
        if (given.has(name)) return given.get(name);
        const key = keyOf(name);
        return key === undefined ? undefined : { key, path: [] };
      };
      const enter = (body: Node | undefined, values: readonly (Node | undefined)[]): void => {
        if (body === undefined || open.has(body)) return;
        const { parameters = [] } = body as unknown as { parameters?: readonly { name: Node }[] };
        const inner = new Map(given);
        parameters.forEach(({ name }, index) => {
          if (!isIdentifier(name)) return;
          const value = values[index];
          let base = value;
          while (base !== undefined && (isPropertyAccessExpression(base) || isElementAccessExpression(base) || isParenthesizedExpression(base) || isNonNullExpression(base))) base = base.expression;
          const place = base !== undefined && isIdentifier(base) ? placeOf(base.text) : undefined;
          const way = place === undefined || base === undefined ? undefined : reached(base, place);
          inner.set(name.text, place === undefined || way === undefined ? undefined : { key: place.key, path: way.path });
        });
        body.forEachChild((child) => {
          if (!parameters.some((parameter) => (parameter as unknown as Node) === child)) look(child, inner, new Set([...open, body]));
          return undefined;
        });
      };
      const functionIn = (node: Node | undefined): Node | undefined => (node === undefined ? undefined : isFunctionLikeDeclaration(node) ? node : isIdentifier(node) && !given.has(node.text) ? bodyOf(node.text) : undefined);
      const visit = (node: Node): undefined => {
        if (isFunctionLikeDeclaration(node)) return undefined;
        if (isIdentifier(node) && !(isPropertyAccessExpression(node.parent) && node.parent.name === node)) {
          const place = placeOf(node.text);
          if (place !== undefined) {
            const way = reached(node, place);
            if (isChanged(way.node)) for (const name of setIn(way.node)) found.push({ file, at, key: place.key, path: name === undefined ? way.path : [...way.path, name] });
          }
        }
        if (isCallExpression(node)) {
          let { expression } = node as { expression: Node };
          while (isParenthesizedExpression(expression)) expression = expression.expression;
          enter(functionIn(expression), node.arguments);
          if (isPropertyAccessExpression(expression) && callsAtOnce.has(expression.name.text)) enter(functionIn(node.arguments[0]), []);
        }
        node.forEachChild(visit);
        return undefined;
      };
      visit(root);
    };
    const look = (root: Node, given: ReadonlyMap<string, Place | undefined>, open: ReadonlySet<Node>): void => run(root, given, open);
    look(statement, new Map(), new Set());
  }
  return [...new Map(found.map((one) => [JSON.stringify(one), one])).values()];
}
