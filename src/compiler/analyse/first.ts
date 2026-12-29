import {
  declarationAround,
  type Identifier,
  identifiersIn,
  isBinaryExpression,
  isCallExpression,
  isComponentFunction,
  isConditionalExpression,
  isIdentifier,
  isJsxAttribute,
  isLiveSyntax,
  isNumericLiteral,
  isParameterDeclaration,
  isParenthesizedExpression,
  isPrefixUnaryExpression,
  isSatisfiesExpression,
  isStringLiteral,
  isVariableDeclaration,
  jsxAttributeName,
  type JsxTagged,
  moduleConstants,
  type Node,
  propAt,
  providedContext,
  runeOf,
  SyntaxKind,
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

const settling = new Set([
  SyntaxKind.AmpersandAmpersandToken,
  SyntaxKind.BarBarToken,
  SyntaxKind.QuestionQuestionToken,
  SyntaxKind.EqualsEqualsToken,
  SyntaxKind.EqualsEqualsEqualsToken,
  SyntaxKind.ExclamationEqualsToken,
  SyntaxKind.ExclamationEqualsEqualsToken,
  SyntaxKind.LessThanToken,
  SyntaxKind.LessThanEqualsToken,
  SyntaxKind.GreaterThanToken,
  SyntaxKind.GreaterThanEqualsToken,
  SyntaxKind.PlusToken,
  SyntaxKind.MinusToken,
  SyntaxKind.AsteriskToken,
  SyntaxKind.SlashToken,
  SyntaxKind.PercentToken,
]);

// The props that have to have a value, other than `undefined`, for an expression to have one that the build knows.
// It is `undefined` for what the text alone does not settle.
export function settledBy(given: Node, seen: ReadonlySet<Node> = new Set()): string[] | undefined {
  const all = (nodes: readonly Node[]): string[] | undefined => {
    const found = nodes.map((node) => settledBy(node, seen));
    return found.every((props) => props !== undefined) ? found.flat() : undefined;
  };
  if (isParenthesizedExpression(given) || isSatisfiesExpression(given)) return all([given.expression]);
  if (isStringLiteral(given) || isNumericLiteral(given) || [SyntaxKind.TrueKeyword, SyntaxKind.FalseKeyword, SyntaxKind.NullKeyword].includes(given.kind)) return [];
  if (isPrefixUnaryExpression(given)) return all([given.operand]);
  if (isConditionalExpression(given)) return all([given.condition, given.whenTrue, given.whenFalse]);
  if (isBinaryExpression(given)) return settling.has(given.operatorToken.kind) ? all([given.left, given.right]) : undefined;
  const prop = propAt(given);
  if (prop !== undefined) return [prop];
  const declaration = isIdentifier(given) ? declarationAround(given) : undefined;
  if (declaration === undefined || seen.has(declaration) || !isVariableDeclaration(declaration) || !isIdentifier(declaration.name) || declaration.type !== undefined) return undefined;
  const call = declaration.initializer === undefined ? undefined : unwrap(declaration.initializer);
  if (call === undefined || !isCallExpression(call) || call.typeArguments !== undefined) return undefined;
  const [first] = call.arguments;
  const rune = runeOf(call);
  if (first === undefined || (rune !== "$state" && rune !== "$derived")) return undefined;
  const props = settledBy(first, new Set([...seen, declaration]));
  // The first value of a state that comes from a prop may be the browser's to work out.
  return rune === "$state" && props?.length !== 0 ? undefined : props;
}
