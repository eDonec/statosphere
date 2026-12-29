import {
  attributeValue,
  declarationAround,
  entryOf,
  type Identifier,
  identifiersIn,
  isArrayLiteralExpression,
  isBinaryExpression,
  isCallExpression,
  isConditionalExpression,
  isElementAccessExpression,
  isIdentifier,
  isJsxAttribute,
  isJsxElement,
  elementTags,
  isJsxSpreadAttribute,
  type JsxSpreadAttribute,
  slotUses,
  spareAt,
  isMapCallback,
  isMethodDeclaration,
  isNumericLiteral,
  isObjectLiteralExpression,
  isParameterDeclaration,
  isPropertyAccessExpression,
  isSpreadAssignment,
  isStringLiteral,
  isVariableDeclaration,
  type JsxTagged,
  jsxAttributeName,
  moduleConstants,
  type Node,
  type CallExpression,
  NodeFlags,
  type PropsBase,
  propsBase,
  type Renaming,
  significant,
  type SourceFile,
  SyntaxKind,
  unwrapAll,
  type VariableDeclaration,
  wrapped,
} from "../ts/nodes.ts";

// A spread of a use: `place` says where, `except` are the names that it cannot give, and `own` that it holds the props of the component around it. What another one holds is not told by the text.
export interface GivenSpread {
  place: string;
  except: readonly string[];
  own: boolean;
  // Under which names it gives them.
  rename?: Renaming;
}

// The props that a use gives by its text.
export interface GivenProps {
  names: readonly string[];
  spreads: readonly GivenSpread[];
}

const nothing: GivenProps = { names: [], spreads: [] };
const unknown: GivenProps = { names: [], spreads: [{ place: "", except: [], own: false }] };

const ownSpread = ({ except, rename }: PropsBase): GivenProps => ({ names: [], spreads: [{ place: "", except, own: true, ...(rename !== undefined && { rename }) }] });

const both = (all: readonly GivenProps[]): GivenProps => ({ names: all.flatMap(({ names }) => names), spreads: all.flatMap(({ spreads }) => spreads) });

const isUndefined = (node: Node | undefined): boolean => node !== undefined && isIdentifier(unwrapAll(node)) && (unwrapAll(node) as Identifier).text === "undefined";

const choices: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.AmpersandAmpersandToken, SyntaxKind.BarBarToken, SyntaxKind.QuestionQuestionToken]);

// A constant that is only spread or read by a name holds what its initialiser says.
function constantAt(tree: SourceFile, id: Identifier): Node | undefined {
  const around = declarationAround(id);
  const declaration: Node | undefined = around ?? moduleConstants(tree).find(({ name }) => name === id.text)?.declaration;
  if (declaration === undefined || !isVariableDeclaration(declaration) || !isIdentifier(declaration.name) || ((declaration as VariableDeclaration).parent.flags & NodeFlags.Const) === 0) return undefined;
  const isRead = (read: Identifier): boolean => {
    let { parent } = wrapped(read);
    while (isConditionalExpression(parent) || (isBinaryExpression(parent) && choices.has(parent.operatorToken.kind))) parent = wrapped(parent).parent;
    if (isJsxSpreadAttribute(parent) || isSpreadAssignment(parent)) return true;
    if (!isPropertyAccessExpression(parent) || unwrapAll(parent.expression) !== read) return false;
    const { parent: outer } = parent;
    if (isCallExpression(outer) && outer.expression === parent) return ["filter", "map", "slice"].includes(parent.name.text);
    return !(isBinaryExpression(outer) && outer.left === parent) && !isPropertyAccessExpression(outer) && !isElementAccessExpression(outer) && outer.kind !== SyntaxKind.DeleteExpression;
  };
  const isKept = identifiersIn(tree).every((read) => read === declaration.name || read.text !== id.text || isRead(read));
  return isKept ? declaration.initializer : undefined;
}

function itemsOf(tree: SourceFile, node: Node, seen: ReadonlySet<Node>): GivenProps {
  const inner = unwrapAll(node);
  if (seen.has(inner)) return unknown;
  const next = new Set([...seen, inner]);
  if (isArrayLiteralExpression(inner)) return both(inner.elements.map((element) => namesIn(tree, element, next)));
  if (isCallExpression(inner) && isPropertyAccessExpression(inner.expression) && ["filter", "slice"].includes(inner.expression.name.text)) return itemsOf(tree, inner.expression.expression, next);
  const value = isIdentifier(inner) ? constantAt(tree, inner) : undefined;
  return value === undefined ? unknown : itemsOf(tree, value, next);
}

function namesIn(tree: SourceFile, node: Node, seen: ReadonlySet<Node> = new Set()): GivenProps {
  const inner = unwrapAll(node);
  if (seen.has(inner)) return unknown;
  const next = new Set([...seen, inner]);
  if (isUndefined(inner) || inner.kind === SyntaxKind.NullKeyword || inner.kind === SyntaxKind.FalseKeyword) return nothing;
  if (isConditionalExpression(inner)) return both([namesIn(tree, inner.whenTrue, next), namesIn(tree, inner.whenFalse, next)]);
  if (isBinaryExpression(inner)) {
    const { kind } = inner.operatorToken;
    if (kind === SyntaxKind.AmpersandAmpersandToken) return namesIn(tree, inner.right, next);
    return kind === SyntaxKind.BarBarToken || kind === SyntaxKind.QuestionQuestionToken ? both([namesIn(tree, inner.left, next), namesIn(tree, inner.right, next)]) : unknown;
  }
  if (isObjectLiteralExpression(inner)) {
    return both(inner.properties.map((entry) => {
      if (isSpreadAssignment(entry)) return namesIn(tree, entry.expression, next);
      const { name: key, value } = entryOf(entry) ?? { name: isMethodDeclaration(entry) ? entry.name : undefined, value: undefined };
      if (key === undefined || !(isIdentifier(key) || isStringLiteral(key) || isNumericLiteral(key))) return unknown;
      return isUndefined(value) ? nothing : { ...nothing, names: [key.text] };
    }));
  }
  if (!isIdentifier(inner)) return unknown;
  const base = propsBase(inner);
  if (base !== undefined) return ownSpread(base);
  const around = declarationAround(inner);
  if (around !== undefined && isParameterDeclaration(around) && isMapCallback(around.parent) && around.parent.parameters[0] === around && isIdentifier(around.name)) {
    return itemsOf(tree, ((around.parent.parent as CallExpression).expression as unknown as { expression: Node }).expression, next);
  }
  const value = constantAt(tree, inner);
  return value === undefined ? unknown : namesIn(tree, value, next);
}

// A later attribute stands in the place of the same name in a spread before it, and one that is `undefined` gives nothing.
export function givenBy(tree: SourceFile, opening: JsxTagged, at: (spread: string) => string): GivenProps {
  let found = nothing;
  for (const attribute of opening.attributes.properties) {
    if (isJsxSpreadAttribute(attribute)) {
      const base = propsBase(attribute.expression);
      const { names, spreads } = base === undefined ? namesIn(tree, attribute.expression) : ownSpread(base);
      found = both([found, { names, spreads: spreads.map((spread) => ({ ...spread, place: at(`{...${attribute.expression.getText()}}`) })) }]);
      const spare = slotUses.get(opening)?.value === attribute.expression ? (spareAt.get(attribute.expression) ?? elementTags.get(attribute.expression)?.attributes ?? []) : [];
      found = both([found, ...spare.map((one) => (isJsxAttribute(one) ? { ...nothing, names: [jsxAttributeName(one)] } : namesIn(tree, (one as JsxSpreadAttribute).expression)))]);
    } else if (isJsxAttribute(attribute)) {
      const name = jsxAttributeName(attribute);
      const given = isUndefined(attributeValue(attribute)) ? [] : [name];
      found = { names: [...found.names.filter((other) => other !== name), ...given], spreads: found.spreads.map((spread) => ({ ...spread, except: [...spread.except, name] })) };
    }
  }
  const { parent } = opening;
  return isJsxElement(parent) && parent.openingElement === opening && significant(parent.children).length > 0 ? both([found, { ...nothing, names: ["children"] }]) : found;
}
