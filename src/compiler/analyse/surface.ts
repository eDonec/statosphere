import { isDeepStrictEqual } from "node:util";
import {
  allImports,
  type ComponentFunction,
  declaredNames,
  holdsComponent,
  isArrowFunction,
  isBlock,
  isExportAssignment,
  isFunctionDeclaration,
  isFunctionExpression,
  isFunctionLikeDeclaration,
  isJsxElementLike,
  isReturnStatement,
  isVariableStatement,
  namesReadInHead,
  type Node,
  NodeFlags,
  type SourceFile,
  unwrap,
  walk,
} from "../ts/nodes.ts";
import { returnsOf } from "./components.ts";
import { type ModuleFacts, moduleFacts } from "./facts.ts";

export interface Surface {
  outline: readonly string[];
  facts: ModuleFacts;
  imports: readonly string[];
  component: boolean;
}

const isJsxResult = (node: Node | undefined): boolean => node !== undefined && isJsxElementLike(unwrap(node));

function givesOnlyJsx(fn: ComponentFunction): boolean {
  const { body } = fn;
  if (body === undefined || !isBlock(body)) return isJsxResult(body);
  const last = body.statements.at(-1);
  return last !== undefined && isReturnStatement(last) && returnsOf(fn).every(({ expression }) => isJsxResult(expression));
}

function holdsFunction(root: Node): boolean {
  let found = false;
  walk(root, (node) => {
    found ||= isFunctionLikeDeclaration(node);
    return !found;
  });
  return found;
}

function hiddenBody(fn: ComponentFunction): Node | undefined {
  const generator = !isArrowFunction(fn) && fn.asteriskToken !== undefined;
  if (fn.body === undefined || (fn.type === undefined && (generator || !givesOnlyJsx(fn)))) return undefined;
  if (fn.parameters.some(holdsFunction)) return undefined;
  const head = namesReadInHead(fn);
  return head.size > 0 && declaredNames(fn.body).some(({ text }) => head.has(text)) ? undefined : fn.body;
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
