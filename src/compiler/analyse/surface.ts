import { isDeepStrictEqual } from "node:util";
import {
  allImports,
  type ComponentFunction,
  holdsComponent,
  isArrowFunction,
  isBlock,
  isClassLikeDeclaration,
  isExportAssignment,
  isFunctionDeclaration,
  isFunctionExpression,
  isFunctionLikeDeclaration,
  isJsxElement,
  isJsxFragment,
  isJsxSelfClosingElement,
  isParenthesizedExpression,
  isReturnStatement,
  isVariableStatement,
  type Node,
  NodeFlags,
  type SourceFile,
  walk,
} from "../ts/nodes.ts";
import { type ModuleFacts, moduleFacts } from "./facts.ts";

export interface Surface {
  outline: readonly string[];
  facts: ModuleFacts;
  imports: readonly string[];
  component: boolean;
}

function isJsxResult(node: Node | undefined): boolean {
  let inner = node;
  while (inner !== undefined && isParenthesizedExpression(inner)) inner = inner.expression;
  return inner !== undefined && (isJsxElement(inner) || isJsxSelfClosingElement(inner) || isJsxFragment(inner));
}

function givesOnlyJsx({ body }: ComponentFunction): boolean {
  if (body === undefined || !isBlock(body)) return isJsxResult(body);
  const last = body.statements.at(-1);
  let only = last !== undefined && isReturnStatement(last);
  walk(body, (node) => {
    if (isFunctionLikeDeclaration(node) || isClassLikeDeclaration(node)) return false;
    if (isReturnStatement(node)) only &&= isJsxResult(node.expression);
    return undefined;
  });
  return only;
}

function hiddenBody(fn: ComponentFunction): Node | undefined {
  const generator = !isArrowFunction(fn) && fn.asteriskToken !== undefined;
  return fn.type !== undefined || (!generator && givesOnlyJsx(fn)) ? fn.body : undefined;
}

function topFunctions(tree: SourceFile): ComponentFunction[] {
  const values = tree.statements.flatMap((statement): (Node | undefined)[] => {
    if (isVariableStatement(statement)) return statement.declarationList.declarations.map(({ initializer }) => initializer);
    return [isExportAssignment(statement) ? statement.expression : statement];
  });
  return values.filter((node): node is ComponentFunction => node !== undefined && (isFunctionDeclaration(node) || isArrowFunction(node) || isFunctionExpression(node)));
}

function outlineOf(tree: SourceFile): string[] {
  const variable = tree.statements.some((statement) => isVariableStatement(statement) && (statement.declarationList.flags & NodeFlags.Const) === 0);
  if (variable) return [tree.text];
  const parts: string[] = [];
  let at = 0;
  for (const fn of topFunctions(tree)) {
    const body = hiddenBody(fn);
    if (body === undefined) continue;
    parts.push(tree.text.slice(at, body.getStart()));
    at = body.end;
  }
  return [...parts, tree.text.slice(at)];
}

export function surfaceOf(tree: SourceFile): Surface {
  return { outline: outlineOf(tree), facts: moduleFacts(tree), imports: allImports(tree), component: holdsComponent(tree) };
}

export function sameSurface(one: Surface, other: Surface): boolean {
  return isDeepStrictEqual(one, other);
}
