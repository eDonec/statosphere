import {
  type ArrowFunction,
  type CallExpression,
  type FunctionDeclaration,
  type FunctionExpression,
  getCombinedModifierFlags,
  isArrowFunction,
  isCallExpression,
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
  isVariableDeclaration,
  type JsxAttribute,
  type JsxElement,
  type JsxFragment,
  type JsxOpeningElement,
  type JsxSelfClosingElement,
  ModifierFlags,
  type Node,
} from "typescript/ast";
import {
  isArrayLiteralExpression,
  isExportDeclaration,
  isImportDeclaration,
  isNamedExports,
  isNoSubstitutionTemplateLiteral,
  isNumericLiteral,
  isObjectLiteralExpression,
  isPrefixUnaryExpression,
  isPropertyAssignment,
  isStringLiteral,
  type SourceFile,
  SyntaxKind,
  type VariableDeclaration,
} from "typescript/ast";

export type {
  ArrayBindingPattern,
  ArrayLiteralExpression,
  ArrowFunction,
  AwaitExpression,
  BinaryExpression,
  BindingElement,
  Block,
  CallExpression,
  ElementAccessExpression,
  Expression,
  Identifier,
  ObjectBindingPattern,
  ObjectLiteralExpression,
  ParameterDeclaration,
  PostfixUnaryExpression,
  PrefixUnaryExpression,
  PropertyAccessExpression,
  PropertyAssignment,
  ReturnStatement,
  ShorthandPropertyAssignment,
  Statement,
  VariableDeclaration,
  VariableDeclarationList,
  VariableStatement,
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
  isArrayBindingPattern,
  isArrayLiteralExpression,
  isArrowFunction,
  isAwaitExpression,
  isBinaryExpression,
  isBindingElement,
  isBlock,
  isCallExpression,
  isElementAccessExpression,
  isFunctionDeclaration,
  isFunctionExpression,
  isObjectBindingPattern,
  isObjectLiteralExpression,
  isParameterDeclaration,
  isParenthesizedExpression,
  isPostfixUnaryExpression,
  isPrefixUnaryExpression,
  isPropertyAccessExpression,
  isPropertyAssignment,
  isReturnStatement,
  isShorthandPropertyAssignment,
  isVariableDeclaration,
  isVariableDeclarationList,
  isVariableStatement,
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
  return (named || pageDefault) && containsJsx(node);
}

function hasComponentName(node: ComponentFunction): boolean {
  return /^[A-Z]/.test(functionNameOf(node) ?? "");
}

export function functionNameOf(fn: ComponentFunction): string | undefined {
  const name = isFunctionDeclaration(fn) ? fn.name : isVariableDeclaration(fn.parent) ? fn.parent.name : undefined;
  return name !== undefined && isIdentifier(name) ? name.text : undefined;
}

export function exportNameOf(fn: ComponentFunction): string | undefined {
  if (isDefaultExport(fn)) return "default";
  const declaration = isFunctionDeclaration(fn) ? fn : isVariableDeclaration(fn.parent) ? fn.parent : undefined;
  const name = functionNameOf(fn);
  if (declaration === undefined || name === undefined) return undefined;
  if ((getCombinedModifierFlags(declaration) & ModifierFlags.Export) !== 0) return name;
  const statement = isVariableDeclaration(declaration) ? declaration.parent.parent : declaration;
  const tree = fn.getSourceFile();
  if (statement.parent !== tree) return undefined;
  for (const exported of tree.statements) {
    if (isExportAssignment(exported) && !exported.isExportEquals) {
      if (isIdentifier(exported.expression) && exported.expression.text === name) return "default";
    } else if (isExportDeclaration(exported) && !exported.isTypeOnly && exported.moduleSpecifier === undefined) {
      const clause = exported.exportClause;
      if (clause === undefined || !isNamedExports(clause)) continue;
      for (const specifier of clause.elements) {
        if (!specifier.isTypeOnly && (specifier.propertyName ?? specifier.name).text === name) return specifier.name.text;
      }
    }
  }
  return undefined;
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

function containsJsx(fn: ComponentFunction): boolean {
  const body = fn.body;
  if (body === undefined) return false;
  let found = false;
  walk(body, (node) => {
    if (found) return false;
    if (isJsxElementLike(node)) found = true;
    return undefined;
  });
  return found;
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

export function stateInitialiser(
  declaration: VariableDeclaration,
): { rune: "$state" | "$derived"; argument: Node | undefined } | undefined {
  const call = declaration.initializer;
  if (call === undefined || !isCallExpression(call) || !isIdentifier(call.expression)) return undefined;
  const rune = call.expression.text;
  if (rune !== "$state" && rune !== "$derived") return undefined;
  return { rune, argument: call.arguments[0] };
}

export function isLiteralInitialiser(node: Node): boolean {
  if (isNumericLiteral(node) || isStringLiteral(node) || isNoSubstitutionTemplateLiteral(node)) return true;
  if (
    node.kind === SyntaxKind.TrueKeyword ||
    node.kind === SyntaxKind.FalseKeyword ||
    node.kind === SyntaxKind.NullKeyword
  ) {
    return true;
  }
  if (isPrefixUnaryExpression(node)) {
    return node.operator === SyntaxKind.MinusToken && isNumericLiteral(node.operand);
  }
  if (isArrayLiteralExpression(node)) return node.elements.every(isLiteralInitialiser);
  if (isObjectLiteralExpression(node)) {
    return node.properties.every(
      (property) =>
        isPropertyAssignment(property) &&
        (isIdentifier(property.name) || isStringLiteral(property.name) || isNumericLiteral(property.name)) &&
        isLiteralInitialiser(property.initializer),
    );
  }
  return false;
}

export function mapCallbackOf(
  call: CallExpression,
): { callback: ArrowFunction | FunctionExpression; index: string | undefined } | undefined {
  const callee = call.expression;
  if (!isPropertyAccessExpression(callee) || callee.name.text !== "map") return undefined;
  const callback = call.arguments[0];
  if (callback === undefined || (!isArrowFunction(callback) && !isFunctionExpression(callback))) return undefined;
  const index = callback.parameters[1]?.name;
  return { callback, index: index !== undefined && isIdentifier(index) ? index.text : undefined };
}
