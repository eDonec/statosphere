import {
  aliasedName,
  attributeValue,
  type CaseBlock,
  type CaseOrDefaultClause,
  componentFunctions,
  declarationAround,
  importedAs,
  isArrayLiteralExpression,
  isArrowFunction,
  isAssignmentOperator,
  isBinaryExpression,
  isBindingElement,
  isBlock,
  isCaseBlock,
  isCaseClause,
  isComponentFunction,
  isConditionalExpression,
  isDefaultClause,
  isElementAccessExpression,
  isFunctionExpression,
  isFunctionLikeDeclaration,
  isTypeOfExpression,
  isFunctionDeclaration,
  placedFunctions,
  isHostTag,
  isIfStatement,
  isPrefixUnaryExpression,
  isIdentifier,
  isJsxAttribute,
  isJsxElementLike,
  isJsxElement,
  isJsxExpression,
  isJsxSelfClosingElement,
  significant,
  isJsxSpreadAttribute,
  isNumericLiteral,
  isObjectBindingPattern,
  isObjectLiteralExpression,
  isParameterDeclaration,
  isPropertyAccessExpression,
  isReturnStatement,
  isStringLiteral,
  isVariableDeclaration,
  entryOf,
  type JsxTagged,
  jsxAttributeName,
  jsxOpenings,
  jsxTagName,
  moduleConstants,
  namespaceImports,
  type Node,
  propAt,
  propsBase,
  type Renaming,
  elementTags,
  slotUses,
  providedContext,
  type RootLeaf,
  type SourceFile,
  type Statement,
  type SwitchStatement,
  SyntaxKind,
  unwrapAll,
  walk,
} from "../ts/nodes.ts";

import { holdsMarkup } from "../ts/elements.ts";

export type Named = { local: string } | { specifier: string; name: string };

// What the text of a tag or of an attribute says it can hold: components, names of elements, and props that hold either.
export interface Held {
  components: readonly Named[];
  elements: readonly string[];
  props: readonly string[];
  // Every value it can have is one of those above, so it is never `undefined` unless a prop is.
  sure: boolean;
  // It may be a component that the text does not show. Whether it may be nothing at all is what `sure` says.
  open?: true;
  // The components and elements stand for a prop that is not given, as a default or behind `??`.
  spare: boolean;
  // It is what an element is given as, which is an object where the component asks for its type.
  element?: true;
  // It is called, so none of those is an element.
  called?: true;
}

// A prop of a component that is given something a tag can hold. The component is named by a tag, which may hold it too.
export interface Hand {
  to: Named;
  prop: string;
  held: Held;
  // Where the tag that takes it starts.
  at: number;
  // Its place among the attributes, of which a later one stands for an earlier one of the same name.
  order: number;
  // A spread of the props, which hands on every one but these.
  except?: readonly string[];
  rename?: Renaming;
}

const elementName = /^[a-z][a-z0-9-]*$/;

// A tag that is a name in the component, or a member of its props, and no component's own name.
export function isHeldTag(tree: SourceFile, opening: JsxTagged): boolean {
  const { tagName } = opening;
  if (isHostTag(opening) || providedContext(opening) !== undefined) return false;
  if (slotUses.has(opening)) return true;
  if (isIdentifier(tagName)) return declarationAround(tagName) !== undefined || (importedAs(tree, tagName.text) === undefined && !componentFunctions(tree).has(tagName.text));
  return propAt(tagName) !== undefined;
}

export function heldBy(tree: SourceFile, given: Node, called = false): Held {
  const components = new Map<string, Named>();
  const elements = new Set<string>();
  const props = new Set<string>();
  const seen = new Set<Node>();
  let sure = true;
  let open = false as boolean;
  const lose = (): void => {
    sure = false;
    open = true;
  };
  const add = (found: Named): void => {
    components.set(JSON.stringify(found), found);
  };
  const values = (node: Node, key?: string): void => {
    const object = unwrapAll(node);
    const value = isIdentifier(object) ? initialOf(object) : object;
    const literal = value && unwrapAll(value);
    lose();
    if (literal === undefined || !isObjectLiteralExpression(literal)) return;
    for (const entry of literal.properties) {
      const found = entryOf(entry);
      if (found !== undefined && (key === undefined || (isIdentifier(found.name) || isStringLiteral(found.name) ? found.name.text : key) === key)) visit(found.value);
    }
  };
  const initialOf = (id: Node & { text: string }): Node | undefined => {
    const declaration = isIdentifier(id) ? declarationAround(id) : undefined;
    if (declaration === undefined) return moduleConstants(tree).find(({ name }) => name === aliasedName(tree, id.text))?.value;
    return isVariableDeclaration(declaration) && isIdentifier(declaration.name) ? declaration.initializer : undefined;
  };
  const visit = (from: Node): void => {
    const node = unwrapAll(from);
    if (seen.has(node)) return;
    seen.add(node);
    if ([SyntaxKind.NullKeyword, SyntaxKind.FalseKeyword, SyntaxKind.TrueKeyword].includes(node.kind) || (isIdentifier(node) && node.text === "undefined")) {
      sure = false;
      return;
    }
    if (called && elementTags.has(node)) return;
    const given = elementTags.has(node) ? node.getText() : undefined;
    if (given !== undefined && elementName.test(given)) {
      elements.add(given);
      return;
    }
    const made = placedFunctions(tree).get(node);
    if (made !== undefined) add({ local: made });
    else if (isStringLiteral(node)) {
      if (elementName.test(node.text)) elements.add(node.text);
      else sure = false;
    } else if (isConditionalExpression(node)) [node.whenTrue, node.whenFalse].forEach(visit);
    else if (isBinaryExpression(node)) {
      const kind = node.operatorToken.kind;
      sure = false;
      if (![SyntaxKind.BarBarToken, SyntaxKind.QuestionQuestionToken, SyntaxKind.AmpersandAmpersandToken].includes(kind)) open = true;
      if (kind === SyntaxKind.BarBarToken || kind === SyntaxKind.QuestionQuestionToken) visit(node.left);
      if ([SyntaxKind.BarBarToken, SyntaxKind.QuestionQuestionToken, SyntaxKind.AmpersandAmpersandToken].includes(kind)) visit(node.right);
    } else if (isIdentifier(node)) {
      const prop = propAt(node);
      if (prop !== undefined) props.add(prop);
      const declaration = declarationAround(node);
      if (declaration !== undefined && isParameterDeclaration(declaration)) {
        const pattern = declaration.name;
        const element = isObjectBindingPattern(pattern) ? pattern.elements.find(({ name }) => name !== undefined && isIdentifier(name) && name.text === node.text) : undefined;
        if (element !== undefined && isBindingElement(element) && element.initializer !== undefined) visit(element.initializer);
        else if (prop === undefined) lose();
        return;
      }
      const imported = declaration === undefined ? importedAs(tree, node.text) : undefined;
      if (imported !== undefined) add(imported);
      else if (declaration === undefined && componentFunctions(tree).has(node.text)) add({ local: node.text });
      else if (declaration !== undefined && isFunctionDeclaration(declaration)) visit(declaration);
      else {
        const value = initialOf(node);
        const own = value ?? (declaration === undefined ? tree.statements.find((statement) => isFunctionDeclaration(statement) && statement.name?.text === node.text) : undefined);
        if (own !== undefined) visit(own);
        else lose();
      }
    } else if (isPropertyAccessExpression(node)) {
      const prop = propAt(node);
      const { expression } = node;
      const space = isIdentifier(expression) ? namespaceImports(tree).find(({ local: name }) => name === expression.text) : undefined;
      if (prop !== undefined) props.add(prop);
      else if (space !== undefined) add({ specifier: space.specifier, name: node.name.text });
      else values(expression, node.name.text);
    } else {
      lose();
      if (isElementAccessExpression(node)) values(node.expression);
    }
  };
  visit(given);
  return { components: [...components.values()], elements: [...elements], props: [...props], sure, ...(open && { open: true as const }), spare: props.size === 1 && isSpare(given, initialOf), ...(elementTags.has(unwrapAll(given)) && { element: true as const }), ...(called && { called: true as const }) };
}

// Whether the text of a tag is a prop with a default: `as: Tag = Button`, or `as ?? Button`.
function isSpare(given: Node, initialOf: (id: Node & { text: string }) => Node | undefined): boolean {
  const node = unwrapAll(given);
  if (isBinaryExpression(node)) return [SyntaxKind.BarBarToken, SyntaxKind.QuestionQuestionToken].includes(node.operatorToken.kind) && propAt(node.left) !== undefined;
  if (propAt(node) !== undefined) return true;
  const value = isIdentifier(node) ? initialOf(node) : undefined;
  return value !== undefined && isSpare(value, initialOf);
}


// The props a use has to give for the build to reach this place: `render` in `render ? <Part … /> : …`.
export const propsNeeded = (fn: Node, place: Node): string[] => [...new Set(testsAt(fn, place).tests.flatMap(({ prop, is, spare }) => (is === "yes" && !spare ? [prop] : [])))];

// What a prop has to be for a result to be chosen. `yes` and `no` ask whether it counts as true, `same` and `other` whether it is `value`, `none` and `some` whether it is `null` or not given.
export interface PropTest {
  prop: string;
  is: "yes" | "no" | "same" | "other" | "none" | "some";
  value?: string;
  // It has a default, which stands for one that is not given, and what that is where the text shows it.
  spare: boolean;
  fallback?: string;
  // The code that reads the value of the prop, where a component asks for one that it hands on.
  read?: string;
  // What it asks for is made of more than one prop, so `prop` is only a name for `read` and no use of the component settles it.
  local?: boolean;
}
// The tests on the way to a place, and whether they are all that decides.
export interface Tests {
  tests: readonly PropTest[];
  sure: boolean;
}

// A value as text: a literal as written in JSON, or `{}` for any other that counts as true.
export function literalText(given: Node): string | undefined {
  const node = unwrapAll(given);
  // An entity in an attribute stands for another character than the text shows.
  if (isStringLiteral(node)) return node.parent !== undefined && isJsxAttribute(node.parent) && node.text.includes("&") ? undefined : JSON.stringify(node.text);
  if (isNumericLiteral(node)) return String(Number(node.text));
  if (node.kind === SyntaxKind.TrueKeyword) return "true";
  if (node.kind === SyntaxKind.FalseKeyword) return "false";
  if (node.kind === SyntaxKind.NullKeyword) return "null";
  if (isIdentifier(node) && node.text === "undefined") return "undefined";
  return isJsxElementLike(node) || isArrowFunction(node) || isFunctionExpression(node) || isObjectLiteralExpression(node) || isArrayLiteralExpression(node) ? "{}" : undefined;
}

const falsy: ReadonlySet<string> = new Set(['""', "0", "false", "null", "undefined"]);
const missing: ReadonlySet<string> = new Set(["null", "undefined"]);

export function holdsFor({ is, value }: Pick<PropTest, "is" | "value">, given: string): boolean {
  if (is === "yes" || is === "no") return falsy.has(given) === (is === "no");
  if (is === "none" || is === "some") return missing.has(given) === (is === "none");
  return (given === value) === (is === "same");
}

const opposite = { yes: "no", no: "yes", same: "other", other: "same", none: "some", some: "none" } as const;

export const contrary = (test: PropTest): PropTest => ({ ...test, is: opposite[test.is] });

// Statements that may run what they hold several times, or leave it.
const unsettling: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.ForStatement, SyntaxKind.ForInStatement, SyntaxKind.ForOfStatement, SyntaxKind.WhileStatement, SyntaxKind.DoStatement, SyntaxKind.TryStatement, SyntaxKind.LabeledStatement]);

const ends = (statement: Node | undefined): boolean =>
  statement !== undefined && (isReturnStatement(statement) || statement.kind === SyntaxKind.ThrowStatement || (isBlock(statement) && ends(statement.statements.at(-1))) || (isIfStatement(statement) && ends(statement.thenStatement) && ends(statement.elseStatement)));

const mayReturn = (node: Node): boolean => {
  let found = false;
  walk(node, (child) => {
    if (isFunctionLikeDeclaration(child)) return false;
    if (isReturnStatement(child)) found = true;
    return !found;
  });
  return found;
};

export function testsAt(fn: Node, place: Node): Tests {
  const found: PropTest[] = [];
  let sure = true;
  const add = (test: Node, holds: boolean): void => {
    if (!trueWhen(test, holds, found)) sure = false;
  };
  const passes = (before: Node): void => {
    if (isIfStatement(before) && before.elseStatement === undefined && ends(before.thenStatement)) add(before.expression, false);
    else if (mayReturn(before)) sure = false;
  };
  for (let node = place; node !== fn && node.parent !== undefined; node = node.parent) {
    const { parent } = node;
    if (isConditionalExpression(parent) && parent.condition !== node) add(parent.condition, parent.whenTrue === node);
    else if (isIfStatement(parent) && parent.expression !== node) add(parent.expression, parent.thenStatement === node);
    else if (isBinaryExpression(parent) && parent.right === node && parent.operatorToken.kind === SyntaxKind.AmpersandAmpersandToken) add(parent.left, true);
    else if (isBlock(parent) || isCaseClause(parent) || isDefaultClause(parent)) parent.statements.slice(0, parent.statements.indexOf(node as Statement)).forEach(passes);
    else if (isCaseBlock(parent)) {
      if (!switchTests(parent, node, found)) sure = false;
    } else if (unsettling.has(parent.kind)) sure = false;
  }
  const names = new Set(found.map(({ prop }) => prop));
  if (names.size > 0 && isAnyAssigned(fn, names)) return { tests: [], sure: false };
  return { tests: found, sure };
}

// The props object is never assigned to in part, so only a name taken from it counts.
function isAnyAssigned(fn: Node, props: ReadonlySet<string>): boolean {
  let found = false;
  walk(fn, (node) => {
    if (isBinaryExpression(node) && isAssignmentOperator(node.operatorToken.kind) && props.has(propAt(node.left) ?? "")) found = true;
    return !found;
  });
  return found;
}

// Each side of a `switch` on a prop, where every one before ends and none has two labels.
function switchTests(block: CaseBlock, clause: Node, found: PropTest[]): boolean {
  const { clauses } = block;
  const at = clauses.indexOf(clause as CaseOrDefaultClause);
  if (clauses.slice(0, -1).some(({ statements }) => !ends(statements.at(-1)))) return false;
  const test = (one: Node, is: "same" | "other"): boolean => {
    const value = isCaseClause(one) ? literalText(one.expression) : undefined;
    const made = value === undefined || value === "{}" ? undefined : testOf((block.parent as SwitchStatement).expression, { is, value });
    if (made !== undefined) found.push(made);
    return made !== undefined;
  };
  const chosen = clauses[at];
  if (chosen !== undefined && isCaseClause(chosen)) return test(chosen, "same");
  return clauses.filter((other) => other !== chosen).every((other) => test(other, "other"));
}

export function testOf(given: Node, test: Pick<PropTest, "is" | "value">): PropTest | undefined {
  const node = unwrapAll(given);
  const prop = propAt(node);
  return prop === undefined ? undefined : { prop, ...test, ...defaultOf(node), read: node.getText() };
}

// Adds what the props have to be for the test to come out so, and says whether that is all of it.
export function trueWhen(test: Node, holds: boolean, found: PropTest[]): boolean {
  const node = unwrapAll(test);
  if (isPrefixUnaryExpression(node) && node.operator === SyntaxKind.ExclamationToken) return trueWhen(node.operand, !holds, found);
  let made = testOf(node, { is: holds ? "yes" : "no" });
  if (isBinaryExpression(node)) {
    const { kind } = node.operatorToken;
    if (kind === (holds ? SyntaxKind.AmpersandAmpersandToken : SyntaxKind.BarBarToken)) {
      const left = trueWhen(node.left, holds, found);
      return trueWhen(node.right, holds, found) && left;
    }
    const isEqual = kind === SyntaxKind.EqualsEqualsEqualsToken || kind === SyntaxKind.EqualsEqualsToken;
    const isLoose = kind === SyntaxKind.EqualsEqualsToken || kind === SyntaxKind.ExclamationEqualsToken;
    if (!isEqual && !isLoose && kind !== SyntaxKind.ExclamationEqualsEqualsToken) return false;
    const [asked, literal] = literalText(node.left) === undefined ? [node.left, literalText(node.right)] : [node.right, literalText(node.left)];
    if (literal === undefined || literal === "{}" || (isLoose && !missing.has(literal))) return false;
    made = testOf(asked, isLoose ? { is: isEqual === holds ? "none" : "some" } : { is: isEqual === holds ? "same" : "other", value: literal });
  }
  if (made !== undefined) found.push(made);
  return made !== undefined;
}

export function defaultOf(node: Node): Pick<PropTest, "spare" | "fallback"> {
  const parameter = isIdentifier(node) ? declarationAround(node) : undefined;
  if (parameter === undefined || !isParameterDeclaration(parameter)) return { spare: false };
  if (parameter.initializer !== undefined) return { spare: true };
  const element = isObjectBindingPattern(parameter.name) ? parameter.name.elements.find(({ name }) => name !== undefined && isIdentifier(name) && name.text === (node as { text?: string }).text) : undefined;
  if (element?.initializer === undefined) return { spare: false };
  const fallback = literalText(element.initializer);
  return { spare: true, ...(fallback !== undefined && { fallback }) };
}

export const isEmpty = ({ components, elements, props }: Held): boolean => components.length + elements.length + props.length === 0;

export function handsOf(tree: SourceFile, opening: JsxTagged): Hand[] {
  if (isHostTag(opening) || providedContext(opening) !== undefined) return [];
  const tag = jsxTagName(opening);
  const { tagName } = opening;
  const space = isPropertyAccessExpression(tagName) && isIdentifier(tagName.expression) ? namespaceImports(tree).find(({ local }) => local === (tagName.expression as { text?: string }).text) : undefined;
  const to = space !== undefined && isPropertyAccessExpression(tagName) ? { specifier: space.specifier, name: tagName.name.text } : (importedAs(tree, tag) ?? { local: tag });
  const { properties } = opening.attributes;
  const [child, second] = isJsxElement(opening.parent) ? significant(opening.parent.children) : [];
  const inside = child !== undefined && second === undefined && isJsxExpression(child.node) ? child.node.expression : undefined;
  const between: Hand[] = inside === undefined || isEmpty(heldBy(tree, inside)) ? [] : [{ to, prop: "children", held: heldBy(tree, inside), at: opening.getStart(), order: properties.length }];
  return [...between, ...properties.flatMap((attribute, order): Hand[] => {
    if (isJsxSpreadAttribute(attribute)) {
      const base = propsBase(attribute.expression);
      return base === undefined ? [] : [{ to, prop: "", held: { components: [], elements: [], props: [], sure: false, spare: false }, at: opening.getStart(), order, except: [...base.except, ...(base.rename?.from === undefined && base.rename?.to === undefined ? properties.slice(order).filter(isJsxAttribute).map(jsxAttributeName) : [])], ...(base.rename !== undefined && { rename: base.rename }) }];
    }
    const value = isJsxAttribute(attribute) ? attributeValue(attribute) : undefined;
    if (value === undefined || !isJsxAttribute(attribute)) return [];
    const held = heldBy(tree, value);
    const isNamed = isIdentifier(unwrapAll(value)) || isPropertyAccessExpression(unwrapAll(value));
    return isEmpty(held) && !isNamed ? [] : [{ to, prop: jsxAttributeName(attribute), held, at: opening.getStart(), order }];
  })];
}

export interface WrittenName {
  name: string;
  order: number;
  // The text shows that it is no component and no function.
  isSettled: boolean;
}

export const namesWritten = (tree: SourceFile, { attributes, parent }: JsxTagged): WrittenName[] => [
  ...attributes.properties.flatMap((attribute, order): WrittenName[] => {
    if (!isJsxAttribute(attribute)) return [];
    const value = attributeValue(attribute);
    const held = value === undefined || isStringLiteral(unwrapAll(value)) || isNumericLiteral(unwrapAll(value)) ? undefined : heldBy(tree, value);
    return [{ name: jsxAttributeName(attribute), order, isSettled: held === undefined || (isEmpty(held) && held.open !== true) }];
  }),
  ...(isJsxElement(parent) && parent.openingElement.attributes === attributes && significant(parent.children).length > 0 ? [{ name: "children", order: attributes.properties.length, isSettled: false }] : []),
];

// The attributes that hold markup, which a component may write or add to.
export function giftsOf(tree: SourceFile, opening: JsxTagged): Hand[] {
  if (isHostTag(opening) || providedContext(opening) !== undefined || slotUses.has(opening)) return [];
  const { tagName } = opening;
  const space = isPropertyAccessExpression(tagName) && isIdentifier(tagName.expression) ? namespaceImports(tree).find(({ local }) => local === (tagName.expression as { text?: string }).text) : undefined;
  const to = space !== undefined && isPropertyAccessExpression(tagName) ? { specifier: space.specifier, name: tagName.name.text } : (importedAs(tree, jsxTagName(opening)) ?? { local: jsxTagName(opening) });
  return opening.attributes.properties.flatMap((attribute, order) => {
    const value = isJsxAttribute(attribute) ? attributeValue(attribute) : undefined;
    return isJsxAttribute(attribute) && value !== undefined && holdsMarkup(value) ? [{ to, prop: jsxAttributeName(attribute), held: { components: [], elements: [], props: [], sure: false, spare: false }, at: opening.getStart(), order }] : [];
  });
}

export function heldTagsIn(tree: SourceFile, root: Node): string[] {
  return [...new Set(jsxOpenings(root).filter((opening) => isHeldTag(tree, opening) && !isInnerName(opening)).map(jsxTagName))];
}

// A name of a function inside a component, such as the callback of a list, has another value at each call, and none for the component.
export function isInnerName({ tagName }: JsxTagged): boolean {
  let node = isIdentifier(tagName) ? declarationAround(tagName) : undefined;
  while (node !== undefined && !isFunctionLikeDeclaration(node)) node = node.parent;
  return node !== undefined && !isComponentFunction(node, { pageModule: true });
}

// The values of the tags of one component, and where it has several, the places of those that a use gives together.
export interface HeldValues<Value> {
  tags: ReadonlyMap<string, readonly Value[]>;
  together: readonly ReadonlyMap<string, number>[];
}

// The places of the results of a component that share an element in some uses only.
export const splitAt = (place: { split: ReadonlyMap<number, { place: number }> } | undefined): number[] => [...(place?.split.values() ?? [])].map((split) => split.place);

// A use that gives the tag no value: the build does not come to it.
export type NoValue = { none: TagTest | undefined };

export interface Form<Leaf, Value> {
  leaf: Leaf;
  place: number;
  picks: readonly { tag: string; value: Value | NoValue }[];
  // For a leaf that shares the element of the component it returns in some uses only: whether this is for the others.
  apart?: boolean;
}

// One result of a component that is a tag, with its place among all of them.
export interface TaggedLeaf<Leaf> {
  leaf: Leaf;
  tags: readonly string[];
  place: number;
  // The tags that stand behind a test of their own value, and what it asks.
  tested: Readonly<Record<string, TagTest>>;
}

export type TagTest = "function" | "given";

// `typeof children === "function" ? children({ … }) : children`, or `as ? <Tag /> : null`.
function askedOf(tag: string, given: Node): TagTest | undefined {
  const isTag = (node: Node): boolean => unwrapAll(node).getText() === tag;
  const test = unwrapAll(given);
  if (isTag(test)) return "given";
  if (!isBinaryExpression(test)) return undefined;
  const { kind } = test.operatorToken;
  const isFunction = (kind === SyntaxKind.EqualsEqualsEqualsToken || kind === SyntaxKind.EqualsEqualsToken) && isTypeOfExpression(test.left) && isTag(test.left.expression) && isStringLiteral(test.right) && test.right.text === "function";
  return isFunction ? "function" : undefined;
}

// Whether a condition only asks whether the tag has a value, which a form settles.
export function isSettledSide(opening: JsxTagged, node: Node): boolean {
  if (isConditionalExpression(node)) return askedOf(jsxTagName(opening), node.condition) !== undefined;
  return isBinaryExpression(node) && node.operatorToken.kind === SyntaxKind.AmpersandAmpersandToken && askedOf(jsxTagName(opening), node.left) !== undefined;
}

function tagTestOf(opening: JsxTagged): TagTest | undefined {
  const tag = jsxTagName(opening);
  const asks = (given: Node): TagTest | undefined => {
    const test = unwrapAll(given);
    const isBoth = isBinaryExpression(test) && test.operatorToken.kind === SyntaxKind.AmpersandAmpersandToken;
    return isBoth ? (asks(test.left) ?? asks(test.right)) : askedOf(tag, test);
  };
  for (let node: Node = opening; node.parent !== undefined && !isFunctionLikeDeclaration(node); node = node.parent) {
    const { parent } = node;
    const isSide = (isConditionalExpression(parent) && parent.whenTrue === node) || (isBinaryExpression(parent) && parent.right === node && parent.operatorToken.kind === SyntaxKind.AmpersandAmpersandToken);
    const found = isSide ? asks(isConditionalExpression(parent) ? parent.condition : (parent as unknown as { left: Node }).left) : undefined;
    if (found !== undefined) return found;
  }
  return undefined;
}

// A tag that is the whole result needs no such form: the build comes to another result where it has no value.
function testedIn(root: Node, tags: readonly string[]): Record<string, TagTest> {
  const openings = jsxOpenings(root);
  return Object.fromEntries(tags.flatMap((tag) => {
    const own = openings.filter((opening) => jsxTagName(opening) === tag && !isInnerName(opening));
    if (own.some((opening) => (isJsxSelfClosingElement(opening) ? opening : opening.parent) === unwrapAll(root))) return [];
    const tests = own.map(tagTestOf);
    const [first] = tests;
    return first !== undefined && tests.every((test) => test === first) ? [[tag, first]] : [];
  }));
}

// No use of the component gives one of the tags a value, so the build refuses the result where it is returned all the same.
export const isUnseen = ({ tags, tested }: Pick<TaggedLeaf<unknown>, "tags" | "tested">, values: HeldValues<object> | undefined): boolean => tags.some((tag) => tested[tag] === undefined && values?.tags.get(tag)?.length === 0);

// Each element a component may return, once for every value of the tags in it that are chosen in the build.
// A tag that only ever holds names of elements needs no form for each: one element is written with the name it has.
// Of several such tags, only the values that some use of the component gives together make a form.
// `split` holds the places of the leaves that are compiled twice, with a root they share and with one of their own.
export function formsOf<Leaf, Value extends object>(leaves: readonly TaggedLeaf<Leaf>[], values: HeldValues<Value> | undefined, split: readonly number[]): Form<Leaf, Value>[] {
  const reached = leaves.filter((leaf) => !isUnseen(leaf, values));
  return (reached.length === 0 ? leaves : reached).flatMap((leaf) => {
    const forms = pickedForms(leaf, values);
    return split.includes(leaf.place) ? [false, true].flatMap((apart) => forms.map((form) => ({ ...form, apart }))) : forms;
  });
}

function pickedForms<Leaf, Value extends object>({ leaf, tags, tested, place }: TaggedLeaf<Leaf>, values: HeldValues<Value> | undefined): Form<Leaf, Value>[] {
  // Without a test of its own, one that no use gives a value stands behind a test somewhere else, or the build stops at it.
  const isEmptyTag = (tag: string): boolean => (tested[tag] === undefined ? values?.tags.get(tag)?.length === 0 : (values?.tags.get(tag) ?? []).length === 0);
  const chosen = tags.filter((tag) => values?.tags.get(tag)?.some((value) => !("element" in value)) === true || isEmptyTag(tag));
  const valuesOf = (tag: string): readonly (Value | NoValue)[] => [...(values?.tags.get(tag) ?? []), ...(tested[tag] === undefined && !isEmptyTag(tag) ? [] : [{ none: tested[tag] }])];
  const [only] = chosen;
  if (only === undefined) return [{ leaf, place, picks: [] }];
  if (chosen.length === 1) return valuesOf(only).map((value) => ({ leaf, place, picks: [{ tag: only, value }] }));
  const places = new Map((values?.together ?? []).flatMap((together) => {
    const found = chosen.map((tag) => together.get(tag) ?? (tested[tag] === undefined ? undefined : valuesOf(tag).length - 1));
    return found.includes(undefined) ? [] : [[found.join(), found as number[]] as const];
  }));
  const sorted = [...places.values()].sort((one, other) => one.reduce((order, place, index) => order || place - (other[index] ?? 0), 0));
  if (sorted.length === 0) sorted.push(chosen.map((tag) => Math.max(0, valuesOf(tag).length - 1)));
  return sorted.map((found) => ({ leaf, place, picks: chosen.map((tag, index) => ({ tag, value: valuesOf(tag)[found[index] ?? 0] as Value | NoValue })) }));
}

export function rootedLeaves(tree: SourceFile, leaves: readonly RootLeaf[]): TaggedLeaf<RootLeaf>[] {
  return leaves.flatMap((leaf, place) => {
    if (leaf.element === undefined) return [];
    const tags = heldTagsIn(tree, leaf.node);
    return [{ leaf, tags, place, tested: testedIn(leaf.node, tags) }];
  });
}

// The first form is the component as it would be alone, so it keeps the name.
export const formName = (name: string, form: number): string => (form === 0 ? name : `${name}$$${form}`);
