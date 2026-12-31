import {
  declarationAround,
  type Identifier,
  identifiersIn,
  isBinaryExpression,
  isCallExpression,
  isComponentFunction,
  isConditionalExpression,
  isHandlerProp,
  isHostTag,
  isIdentifier,
  isJsxAttribute,
  isJsxElement,
  isJsxExpression,
  isJsxSpreadAttribute,
  isLiveSyntax,
  isNumericLiteral,
  isParameterDeclaration,
  isParenthesizedExpression,
  isPrefixUnaryExpression,
  isSatisfiesExpression,
  isStringLiteral,
  isVariableDeclaration,
  jsxAttributeName,
  jsxOpenings,
  jsxTagName,
  type JsxTagged,
  moduleConstants,
  type Node,
  propAt,
  providedContext,
  runeOf,
  SyntaxKind,
  unwrap,
  unwrapAll,
  type VariableDeclaration,
  usedOf,
} from "../ts/nodes.ts";
import { assignmentOf } from "./classify.ts";
import { isFunctionLike } from "./components.ts";
import { sharedOf } from "./facts.ts";
import { isChangedInPlace } from "./state.ts";

const isProp = (id: Identifier): boolean => {
  const found = declarationAround(id);
  if (found === undefined) return false;
  if (isParameterDeclaration(found)) return isComponentFunction(found.parent, { pageModule: true });
  return isVariableDeclaration(found) && found.initializer !== undefined && runeOf(unwrapAll(found.initializer)) === "$use";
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
  return call.arguments.some((argument) => identifiersIn(argument).some(isProp)) && readsOf(declaration).every((id) => assignmentOf(id) === undefined && !isChangedInPlace(id));
}

// Whether a value comes from a prop that a parent makes follow state, which has none yet where the build hides the component.
export function readsFollowed(node: Node, isFollowed: (prop: string) => boolean): boolean {
  return readsSource(node, (id, source) => {
    const prop = isParameterDeclaration(source) ? (propAt(id) ?? propAt(id.parent)) : "";
    return prop === undefined || (prop !== "" && isFollowed(prop));
  });
}

// Whether a value comes, by itself or through the constants it is made of, from a parameter of the component or a `$use` that passes the test.
export function readsSource(node: Node, test: (id: Identifier, source: Node) => boolean, seen: ReadonlySet<Node> = new Set()): boolean {
  return identifiersIn(node).some((id) => {
    const found = declarationAround(id);
    if (found === undefined || seen.has(found)) return false;
    if (isVariableDeclaration(found) && usedOf(found.initializer) !== undefined) return test(id, found);
    if (isVariableDeclaration(found)) return found.initializer !== undefined && readsSource(found.initializer, test, new Set([...seen, found]));
    return isParameterDeclaration(found) && isComponentFunction(found.parent, { pageModule: true }) && test(id, found);
  });
}

// One that no other component is given is no state either: the page shows what the build wrote, and client code that reads it captures the value.
export const isStill = (node: Node): boolean => isReadBy(node, (id) => isBuildRead(id) || isOwnRead(id));

function isReadBy(node: Node, test: (id: Identifier) => boolean): boolean {
  if (runeOf(node) !== "$state") return false;
  let declaration = node.parent;
  while (unwrap(declaration) === node) declaration = declaration.parent;
  if (!isVariableDeclaration(declaration) || !isFirstValue(declaration)) return false;
  const reads = readsOf(declaration);
  return reads.length > 0 && reads.every(test);
}

const isPlainTag = (opening: JsxTagged): boolean =>
  isHostTag(opening) && (!["input", "select", "textarea"].includes(jsxTagName(opening).toLowerCase()) || opening.attributes.properties.every((attribute) => isJsxAttribute(attribute) && !["value", "checked"].includes(jsxAttributeName(attribute).toLowerCase())));

// The control of a page may hold another value than the build wrote, so `value` and `checked` keep their state.
function isOwnRead(id: Identifier): boolean {
  let own: boolean | undefined;
  for (let node: Node = id.parent; !isComponentFunction(node, { pageModule: true }); node = node.parent) {
    if (node.kind === SyntaxKind.SourceFile) return false;
    if (isJsxAttribute(node)) {
      const name = jsxAttributeName(node);
      const isHost = isHostTag(node.parent.parent as JsxTagged);
      if (!isHost && !(own === true && isHandlerProp(name))) return false;
      if (own === undefined && ["key", "load", "ref", "value", "checked"].includes(name.toLowerCase())) return false;
      own ??= true;
    } else if (isJsxExpression(node) && own === undefined) {
      if (isJsxAttribute(node.parent)) continue;
      if (!isJsxElement(node.parent) || !isHostTag(node.parent.openingElement) || !jsxOpenings(node).every(isPlainTag)) return false;
      own = true;
    } else if (isJsxSpreadAttribute(node) && own === undefined) return false;
    else if (isFunctionLike(node)) own ??= true;
    else if (isCallExpression(node) && ["$state", "$derived", "$resource"].includes(runeOf(node) ?? "")) return false;
  }
  return own === true;
}

function isBuildRead(id: Identifier): boolean {
  let node: Node = id.parent;
  for (; !isFunctionLike(node); node = node.parent) {
    if (isJsxExpression(node) && !isJsxAttribute(node.parent)) return false;
    if (isJsxSpreadAttribute(node) || (isCallExpression(node) && runeOf(node) !== undefined)) return false;
    if (isJsxAttribute(node)) return jsxAttributeName(node) === "value" && isBuildProvider(node.parent.parent as JsxTagged);
    if (isVariableDeclaration(node)) return node.initializer !== undefined && !["$state", "$derived", "$resource"].includes(runeOf(unwrap(node.initializer)) ?? "");
  }
  return isComponentFunction(node, { pageModule: true });
}

function isBuildProvider(opening: JsxTagged): boolean {
  const context = providedContext(opening);
  const value = context !== undefined && isIdentifier(context) ? moduleConstants(opening.getSourceFile()).find(({ name }) => name === context.text)?.value : undefined;
  const shared = value === undefined ? undefined : sharedOf(value);
  return shared?.kind === "context" && !shared.live;
}

export const isLiveNode = (node: Node, onHost: (opening: JsxTagged) => boolean, imported?: ReadonlySet<string>): boolean => isLiveSyntax(node, onHost, imported) && !isStill(node);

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
