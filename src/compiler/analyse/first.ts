import {
  declarationAround,
  type Identifier,
  identifiersIn,
  isCallExpression,
  isComponentFunction,
  isIdentifier,
  isJsxAttribute,
  isLiveSyntax,
  isParameterDeclaration,
  isVariableDeclaration,
  jsxAttributeName,
  type JsxTagged,
  moduleConstants,
  type Node,
  providedContext,
  runeOf,
  unwrap,
  type VariableDeclaration,
} from "../ts/nodes.ts";
import { assignmentOf } from "./classify.ts";
import { isFunctionLike } from "./components.ts";
import { sharedOf } from "./facts.ts";

const isProp = (id: Identifier): boolean => {
  const found = declarationAround(id);
  if (found === undefined) return false;
  if (isParameterDeclaration(found)) return isComponentFunction(found.parent, { pageModule: true });
  return isVariableDeclaration(found) && found.initializer !== undefined && runeOf(unwrap(found.initializer)) === "$use";
};

function readsOf(declaration: VariableDeclaration): Identifier[] {
  const { name } = declaration;
  const block = declaration.parent.parent.parent;
  return isIdentifier(name) ? identifiersIn(block).filter((id) => id !== name && id.text === name.text && declarationAround(id) === declaration) : [];
}

// `let first = $state(value)` with a value from the props or a context, and nothing that assigns it.
export function isFirstValue(declaration: VariableDeclaration): boolean {
  const call = declaration.initializer === undefined ? undefined : unwrap(declaration.initializer);
  if (call === undefined || runeOf(call) !== "$state" || !isCallExpression(call) || !isIdentifier(declaration.name)) return false;
  return call.arguments.some((argument) => identifiersIn(argument).some(isProp)) && readsOf(declaration).every((id) => assignmentOf(id) === undefined);
}

// One that only plain constants and the providers of contexts of the build read is a value of the build.
export function isBuildState(node: Node): boolean {
  if (runeOf(node) !== "$state") return false;
  let declaration = node.parent;
  while (unwrap(declaration) === node) declaration = declaration.parent;
  if (!isVariableDeclaration(declaration) || !isFirstValue(declaration)) return false;
  const reads = readsOf(declaration);
  return reads.length > 0 && reads.every(isBuildRead);
}

function isBuildRead(id: Identifier): boolean {
  for (let node: Node = id.parent; !isFunctionLike(node); node = node.parent) {
    if (isJsxAttribute(node)) return jsxAttributeName(node) === "value" && isBuildProvider(node.parent.parent as JsxTagged);
    if (isVariableDeclaration(node)) return node.initializer !== undefined && !["$state", "$derived", "$resource"].includes(runeOf(unwrap(node.initializer)) ?? "");
  }
  return false;
}

function isBuildProvider(opening: JsxTagged): boolean {
  const context = providedContext(opening);
  const value = context !== undefined && isIdentifier(context) ? moduleConstants(opening.getSourceFile()).find(({ name }) => name === context.text)?.value : undefined;
  const shared = value === undefined ? undefined : sharedOf(value);
  return shared?.kind === "context" && !shared.live;
}

export const isLiveNode = (node: Node, onHost: (opening: JsxTagged) => boolean, imported?: ReadonlySet<string>): boolean => isLiveSyntax(node, onHost, imported) && !isBuildState(node);
