import {
  isArrayLiteralExpression,
  isArrowFunction,
  isBinaryExpression,
  isBlock,
  isCallExpression,
  isClassLikeDeclaration,
  isConditionalExpression,
  isEmptyStatement,
  isExportAssignment,
  isExportDeclaration,
  isExpressionStatement,
  isFunctionDeclaration,
  isFunctionLikeDeclaration,
  isIdentifier,
  isImportDeclaration,
  isInterfaceDeclaration,
  isNewExpression,
  isObjectLiteralExpression,
  isPrefixUnaryExpression,
  isPropertyAssignment,
  isPropertyDeclaration,
  isShorthandPropertyAssignment,
  isTypeAliasDeclaration,
  isVariableStatement,
  type Node,
  type SourceFile,
  SyntaxKind,
  topLevelNames,
  unwrapAll,
} from "../ts/nodes.ts";
import { hasAwait, logical } from "./runs.ts";

const plainKinds: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.StringLiteral,
  SyntaxKind.NoSubstitutionTemplateLiteral,
  SyntaxKind.OmittedExpression,
  SyntaxKind.NumericLiteral,
  SyntaxKind.BigIntLiteral,
  SyntaxKind.RegularExpressionLiteral,
  SyntaxKind.TrueKeyword,
  SyntaxKind.FalseKeyword,
  SyntaxKind.NullKeyword,
]);
const collections: ReadonlySet<string> = new Set(["Map", "Set", "WeakMap", "WeakSet"]);

const plainCalls: ReadonlySet<string> = new Set(["Symbol", "$store"]);

const isLiteral = (node: Node): boolean => plainKinds.has(node.kind);
const isDecorator = ({ kind }: Node): boolean => kind === SyntaxKind.Decorator;
const partOf = (node: Node, part: string): Node | undefined => (node as unknown as Record<string, Node | undefined>)[part];

const seen = new WeakMap<SourceFile, boolean>();

export function isSeenAtLoad(tree: SourceFile): boolean {
  const known = seen.get(tree) ?? isSeenIn(tree);
  seen.set(tree, known);
  return known;
}

function isSeenIn(tree: SourceFile): boolean {
  const own = new Set([...tree.statements].flatMap((statement) => (isFunctionDeclaration(statement) && statement.name !== undefined ? [statement.name.text] : isImportDeclaration(statement) ? [] : topLevelNames(statement))));
  const isPlainName = (node: Node): boolean => {
    const name = partOf(node, "name");
    const computed = name?.kind === SyntaxKind.ComputedPropertyName ? partOf(name, "expression") : undefined;
    return computed === undefined || isLiteral(unwrapAll(computed));
  };
  const isClassQuiet = (node: Node): boolean => {
    if (!isClassLikeDeclaration(node)) return false;
    const isPlainBase = (node.heritageClauses ?? []).every(({ token, types }) => token === SyntaxKind.ImplementsKeyword || [...types].every((type) => isIdentifier(partOf(type, "expression") ?? type)));
    return isPlainBase && !(node.modifiers ?? []).some(isDecorator) && [...node.members].every((member) => {
      if (member.kind === SyntaxKind.ClassStaticBlockDeclaration || !isPlainName(member)) return false;
      const modifiers = "modifiers" in member ? [...((member.modifiers as readonly Node[] | undefined) ?? [])] : [];
      return !modifiers.some(isDecorator) && !(isPropertyDeclaration(member) && member.initializer !== undefined && modifiers.some(({ kind }) => kind === SyntaxKind.StaticKeyword) && !isQuiet(member.initializer));
    });
  };
  const isQuiet = (value: Node): boolean => {
    const node = unwrapAll(value);
    if (isLiteral(node) || isArrowFunction(node) ) return true;
    if (isIdentifier(node)) return node.text === "undefined" || own.has(node.text);
    if (isClassLikeDeclaration(node)) return isClassQuiet(node);
    if (isFunctionLikeDeclaration(node)) return true;
    if (isPrefixUnaryExpression(node)) return isLiteral(unwrapAll(node.operand)) || (node.operator === SyntaxKind.ExclamationToken && isQuiet(node.operand));
    if (isConditionalExpression(node)) return [node.condition, node.whenTrue, node.whenFalse].every(isQuiet);
    if (isBinaryExpression(node)) return logical.has(node.operatorToken.kind) ? isQuiet(node.left) && isQuiet(node.right) : isLiteral(unwrapAll(node.left)) && isLiteral(unwrapAll(node.right));
    if (isArrayLiteralExpression(node)) return [...node.elements].every(isQuiet);
    if (isObjectLiteralExpression(node)) return [...node.properties].every((one) => (isShorthandPropertyAssignment(one) ? isQuiet(one.name) : isPropertyAssignment(one) ? isPlainName(one) && isQuiet(one.initializer) : isFunctionLikeDeclaration(one) && isPlainName(one)));
    if (isCallExpression(node)) return isIdentifier(node.expression) && plainCalls.has(node.expression.text) && !own.has(node.expression.text) && [...node.arguments].every(isQuiet);
    if (isNewExpression(node)) return isIdentifier(node.expression) && collections.has(node.expression.text) && !own.has(node.expression.text) && [...(node.arguments ?? [])].every((one) => isArrayLiteralExpression(one) && one.elements.length === 0);
    return false;
  };
  const isQuietStatement = (statement: Node): boolean => {
    if (isImportDeclaration(statement) || isExportDeclaration(statement) || isFunctionDeclaration(statement) || isInterfaceDeclaration(statement) || isTypeAliasDeclaration(statement) || isEmptyStatement(statement)) return true;
    if (isClassLikeDeclaration(statement)) return isClassQuiet(statement);
    if (isExportAssignment(statement)) return isQuiet(statement.expression);
    if (isExpressionStatement(statement)) return isLiteral(unwrapAll(statement.expression));
    if (isVariableStatement(statement)) return [...statement.declarationList.declarations].every((one) => isIdentifier(one.name) && (one.initializer === undefined || isQuiet(one.initializer)));
    return isBlock(statement) && [...statement.statements].every(isQuietStatement);
  };
  return ![...tree.statements].every(isQuietStatement);
}

export const waitsAtLoad = (tree: SourceFile): boolean => hasAwait(tree) || /\bfor\s+await\b/.test(tree.text);
