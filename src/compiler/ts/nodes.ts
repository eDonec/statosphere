import {
  type ArrowFunction,
  type CallExpression,
  type Expression,
  type FunctionDeclaration,
  type FunctionExpression,
  getCombinedModifierFlags,
  isArrowFunction,
  isBlock,
  isCallExpression,
  isConditionalExpression,
  isExportAssignment,
  isFunctionDeclaration,
  isFunctionExpression,
  isIdentifier,
  isJsxAttribute as isTsJsxAttribute,
  isJsxElement,
  isJsxFragment,
  isJsxNamespacedName,
  isJsxSelfClosingElement,
  isParenthesizedExpression,
  isPropertyAccessExpression,
  isReturnStatement,
  isVariableDeclaration,
  type JsxAttribute,
  type JsxElement,
  type JsxFragment,
  type JsxOpeningElement,
  type JsxSelfClosingElement,
  ModifierFlags,
  type Node,
} from "typescript/ast";
import { isExportDeclaration, isImportDeclaration, isStringLiteral, type SourceFile, SyntaxKind } from "typescript/ast";

export type {
  ArrowFunction,
  Block,
  CallExpression,
  Expression,
  FunctionDeclaration,
  FunctionExpression,
  ImportDeclaration,
  InterfaceDeclaration,
  JsxAttribute,
  JsxAttributeLike,
  JsxChild,
  JsxElement,
  JsxExpression,
  JsxFragment,
  JsxSelfClosingElement,
  JsxTagNameExpression,
  JsxText,
  Node,
  NodeArray,
  SourceFile,
  TypeNode,
} from "typescript/ast";
export {
  isArrowFunction,
  isBlock,
  isIdentifier,
  isImportDeclaration,
  isInterfaceDeclaration,
  isLiteralTypeNode,
  isParenthesizedTypeNode,
  isPropertySignatureDeclaration,
  isSetAccessorDeclaration,
  isTemplateLiteralTypeNode,
  isTypeAliasDeclaration,
  isTypeReferenceNode,
  isUnionTypeNode,
  SyntaxKind,
  isJsxElement,
  isJsxExpression,
  isJsxFragment,
  isJsxNamespacedName,
  isJsxOpeningElement,
  isJsxSelfClosingElement,
  isJsxSpreadAttribute,
  isJsxText,
  isNamedImports,
  isStringLiteral,
} from "typescript/ast";

export const runes = [
  "$state",
  "$derived",
  "$effect",
  "$client",
  "$ref",
  "$id",
  "$dev",
  "$resource",
  "$context",
  "$use",
  "$store",
] as const;

export type Rune = (typeof runes)[number];

export type ComponentFunction = FunctionDeclaration | ArrowFunction | FunctionExpression;

const runeNames: ReadonlySet<string> = new Set(runes);

export function walk(root: Node, visit: (node: Node) => boolean | undefined): void {
  const step = (node: Node): undefined => {
    if (visit(node) !== false) node.forEachChild(step);
    return undefined;
  };
  step(root);
}

export function isJsxElementLike(node: Node): node is JsxElement | JsxSelfClosingElement | JsxFragment {
  return isJsxElement(node) || isJsxSelfClosingElement(node) || isJsxFragment(node);
}

export function isJsxAttribute(node: Node): node is JsxAttribute {
  return isTsJsxAttribute(node);
}

export function runeOf(node: Node): Rune | undefined {
  if (!isCallExpression(node)) return undefined;
  const callee = isPropertyAccessExpression(node.expression) ? node.expression.expression : node.expression;
  return isIdentifier(callee) && runeNames.has(callee.text) ? (callee.text as Rune) : undefined;
}

export function isRuneCall(node: Node): node is CallExpression {
  return runeOf(node) !== undefined;
}

export function isComponentFunction(node: Node, options?: { pageModule?: boolean }): node is ComponentFunction {
  if (!isFunctionDeclaration(node) && !isArrowFunction(node) && !isFunctionExpression(node)) return false;
  const named = hasComponentName(node);
  const pageDefault = options?.pageModule === true && isDefaultExport(node);
  return (named || pageDefault) && returnsJsx(node);
}

function hasComponentName(node: ComponentFunction): boolean {
  const name = isFunctionDeclaration(node)
    ? node.name
    : isVariableDeclaration(node.parent)
      ? node.parent.name
      : undefined;
  return name !== undefined && isIdentifier(name) && /^[A-Z]/.test(name.text);
}

function isDefaultExport(node: ComponentFunction): boolean {
  if (isFunctionDeclaration(node)) {
    const flags = getCombinedModifierFlags(node);
    return (flags & ModifierFlags.Export) !== 0 && (flags & ModifierFlags.Default) !== 0;
  }
  let parent = node.parent;
  while (isParenthesizedExpression(parent)) parent = parent.parent;
  return isExportAssignment(parent) && !parent.isExportEquals;
}

function returnsJsx(fn: ComponentFunction): boolean {
  const body = fn.body;
  if (body === undefined) return false;
  if (!isBlock(body)) return isJsxResult(body as Expression);
  let found = false;
  walk(body, (node) => {
    if (found) return false;
    if (isFunctionDeclaration(node) || isArrowFunction(node) || isFunctionExpression(node)) return false;
    if (isReturnStatement(node) && node.expression !== undefined && isJsxResult(node.expression)) found = true;
    return undefined;
  });
  return found;
}

function isJsxResult(expression: Expression): boolean {
  let inner = expression;
  while (isParenthesizedExpression(inner)) inner = inner.expression;
  if (isConditionalExpression(inner)) return isJsxResult(inner.whenTrue) || isJsxResult(inner.whenFalse);
  return isJsxElementLike(inner);
}

export type JsxTagged = JsxOpeningElement | JsxSelfClosingElement;

export function jsxTagName(opening: JsxTagged): string {
  return opening.tagName.getText();
}

export function isHostTag(opening: JsxTagged): boolean {
  const tag = opening.tagName;
  if (isJsxNamespacedName(tag)) return true;
  return isIdentifier(tag) && (/^[a-z]/.test(tag.text) || tag.text.includes("-"));
}

export function jsxAttributeName(attribute: JsxAttribute): string {
  return attribute.name.getText();
}

export function findJsxAttribute(opening: JsxTagged, name: string): JsxAttribute | undefined {
  for (const property of opening.attributes.properties) {
    if (isTsJsxAttribute(property) && jsxAttributeName(property) === name) return property;
  }
  return undefined;
}

export function runtimeImports(tree: SourceFile): readonly string[] {
  const specifiers: string[] = [];
  for (const statement of tree.statements) {
    if (isImportDeclaration(statement)) {
      if (statement.importClause?.phaseModifier === SyntaxKind.TypeKeyword) continue;
      if (isStringLiteral(statement.moduleSpecifier)) specifiers.push(statement.moduleSpecifier.text);
    } else if (isExportDeclaration(statement) && !statement.isTypeOnly && statement.moduleSpecifier !== undefined) {
      if (isStringLiteral(statement.moduleSpecifier)) specifiers.push(statement.moduleSpecifier.text);
    }
  }
  return specifiers;
}
