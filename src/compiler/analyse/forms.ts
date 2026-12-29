import {
  aliasedName,
  attributeValue,
  componentFunctions,
  declarationAround,
  importedAs,
  isBinaryExpression,
  isBindingElement,
  isConditionalExpression,
  isElementAccessExpression,
  isFunctionLikeDeclaration,
  isTypeOfExpression,
  isFunctionDeclaration,
  placedFunctions,
  isHostTag,
  isIfStatement,
  isPrefixUnaryExpression,
  isIdentifier,
  isJsxAttribute,
  isJsxElement,
  isJsxExpression,
  significant,
  isJsxSpreadAttribute,
  isObjectBindingPattern,
  isObjectLiteralExpression,
  isParameterDeclaration,
  isPropertyAccessExpression,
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
  providedContext,
  type RootLeaf,
  type SourceFile,
  SyntaxKind,
  unwrapAll,
} from "../ts/nodes.ts";

export type Named = { local: string } | { specifier: string; name: string };

// What the text of a tag or of an attribute says it can hold: components, names of elements, and props that hold either.
export interface Held {
  components: readonly Named[];
  elements: readonly string[];
  props: readonly string[];
  // Every value it can have is one of those above, so it is never `undefined` unless a prop is.
  sure: boolean;
  // The components and elements stand for a prop that is not given, as a default or behind `??`.
  spare: boolean;
}

// A prop of a component that is given something a tag can hold. The component is named by a tag, which may hold it too.
export interface Hand {
  to: Named;
  prop: string;
  held: Held;
  // Where the tag that takes it starts.
  at: number;
  // A spread of the props, which hands on every one but these.
  except?: readonly string[];
}

const elementName = /^[a-z][a-z0-9-]*$/;

// A tag that is a name in the component, or a member of its props, and no component's own name.
export function isHeldTag(tree: SourceFile, opening: JsxTagged): boolean {
  const { tagName } = opening;
  if (isHostTag(opening) || providedContext(opening) !== undefined) return false;
  if (isIdentifier(tagName)) return declarationAround(tagName) !== undefined || (importedAs(tree, tagName.text) === undefined && !componentFunctions(tree).has(tagName.text));
  return propAt(tagName) !== undefined;
}

export function heldBy(tree: SourceFile, given: Node): Held {
  const components = new Map<string, Named>();
  const elements = new Set<string>();
  const props = new Set<string>();
  const seen = new Set<Node>();
  let sure = true;
  const add = (found: Named): void => {
    components.set(JSON.stringify(found), found);
  };
  const values = (node: Node, key?: string): void => {
    const object = unwrapAll(node);
    const value = isIdentifier(object) ? initialOf(object) : object;
    const literal = value && unwrapAll(value);
    sure = false;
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
    const made = placedFunctions(tree).get(node);
    if (made !== undefined) add({ local: made });
    else if (isStringLiteral(node)) {
      if (elementName.test(node.text)) elements.add(node.text);
      else sure = false;
    } else if (isConditionalExpression(node)) [node.whenTrue, node.whenFalse].forEach(visit);
    else if (isBinaryExpression(node)) {
      const kind = node.operatorToken.kind;
      sure = false;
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
        else if (prop === undefined) sure = false;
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
          else sure = false;
      }
    } else if (isPropertyAccessExpression(node)) {
      const prop = propAt(node);
      const { expression } = node;
      const space = isIdentifier(expression) ? namespaceImports(tree).find(({ local: name }) => name === expression.text) : undefined;
      if (prop !== undefined) props.add(prop);
      else if (space !== undefined) add({ specifier: space.specifier, name: node.name.text });
      else values(expression, node.name.text);
    } else {
      sure = false;
      if (isElementAccessExpression(node)) values(node.expression);
    }
  };
  visit(given);
  return { components: [...components.values()], elements: [...elements], props: [...props], sure, spare: props.size === 1 && isSpare(given, initialOf) };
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
export const propsNeeded = (fn: Node, place: Node): string[] => [...new Set(testsAt(fn, place).flatMap(({ prop, is, spare }) => (is === "yes" && !spare ? [prop] : [])))];

// What a prop has to be for a value to be chosen: one that counts as true, one that does not, given at all, or not given.
export interface PropTest {
  prop: string;
  is: "yes" | "no" | "given" | "absent";
  // It has a default, which stands for one that is not given.
  spare: boolean;
}

export function testsAt(fn: Node, place: Node): PropTest[] {
  const found: PropTest[] = [];
  for (let node = place; node !== fn && node.parent !== undefined; node = node.parent) {
    const { parent } = node;
    if (isConditionalExpression(parent) && parent.condition !== node) trueWhen(parent.condition, parent.whenTrue === node, found);
    if (isIfStatement(parent) && parent.expression !== node) trueWhen(parent.expression, parent.thenStatement === node, found);
    if (isBinaryExpression(parent) && parent.right === node && parent.operatorToken.kind === SyntaxKind.AmpersandAmpersandToken) trueWhen(parent.left, true, found);
  }
  return found;
}

export function trueWhen(test: Node, holds: boolean, found: PropTest[]): void {
  const node = unwrapAll(test);
  if (isPrefixUnaryExpression(node) && node.operator === SyntaxKind.ExclamationToken) {
    trueWhen(node.operand, !holds, found);
    return;
  }
  if (isBinaryExpression(node) && node.operatorToken.kind === (holds ? SyntaxKind.AmpersandAmpersandToken : SyntaxKind.BarBarToken)) {
    trueWhen(node.left, holds, found);
    trueWhen(node.right, holds, found);
    return;
  }
  const prop = propAt(node);
  if (prop !== undefined) found.push({ prop, is: holds ? "yes" : "no", spare: hasDefault(node) });
}

export function hasDefault(node: Node): boolean {
  const parameter = isIdentifier(node) ? declarationAround(node) : undefined;
  if (parameter === undefined || !isParameterDeclaration(parameter) || !isObjectBindingPattern(parameter.name)) return parameter !== undefined && isParameterDeclaration(parameter) && parameter.initializer !== undefined;
  return parameter.initializer !== undefined || parameter.name.elements.some(({ name, initializer }) => initializer !== undefined && name !== undefined && isIdentifier(name) && name.text === (node as { text?: string }).text);
}

export const isEmpty = ({ components, elements, props }: Held): boolean => components.length + elements.length + props.length === 0;

export function handsOf(tree: SourceFile, opening: JsxTagged): Hand[] {
  if (isHostTag(opening) || providedContext(opening) !== undefined) return [];
  const tag = jsxTagName(opening);
  const { tagName } = opening;
  const space = isPropertyAccessExpression(tagName) && isIdentifier(tagName.expression) ? namespaceImports(tree).find(({ local }) => local === (tagName.expression as { text?: string }).text) : undefined;
  const to = space !== undefined && isPropertyAccessExpression(tagName) ? { specifier: space.specifier, name: tagName.name.text } : (importedAs(tree, tag) ?? { local: tag });
  const written = opening.attributes.properties.filter(isJsxAttribute).map(jsxAttributeName);
  const [child, second] = isJsxElement(opening.parent) ? significant(opening.parent.children) : [];
  const inside = child !== undefined && second === undefined && isJsxExpression(child.node) ? child.node.expression : undefined;
  const between: Hand[] = inside === undefined || isEmpty(heldBy(tree, inside)) ? [] : [{ to, prop: "children", held: heldBy(tree, inside), at: opening.getStart() }];
  return [...between, ...opening.attributes.properties.flatMap((attribute): Hand[] => {
    if (isJsxSpreadAttribute(attribute)) {
      const base = propsBase(attribute.expression);
      return base === undefined ? [] : [{ to, prop: "", held: { components: [], elements: [], props: [], sure: false, spare: false }, at: opening.getStart(), except: [...base.except, ...written] }];
    }
    const value = isJsxAttribute(attribute) ? attributeValue(attribute) : undefined;
    if (value === undefined || !isJsxAttribute(attribute)) return [];
    const held = heldBy(tree, value);
    const isNamed = isIdentifier(unwrapAll(value)) || isPropertyAccessExpression(unwrapAll(value));
    return isEmpty(held) && !isNamed ? [] : [{ to, prop: jsxAttributeName(attribute), held, at: opening.getStart() }];
  })];
}

export function heldTagsIn(tree: SourceFile, root: Node): string[] {
  return [...new Set(jsxOpenings(root).filter((opening) => isHeldTag(tree, opening)).map(jsxTagName))];
}

// The values of the tags of one component, and where it has several, the places of those that a use gives together.
export interface HeldValues<Value> {
  tags: ReadonlyMap<string, readonly Value[]>;
  together: readonly ReadonlyMap<string, number>[];
}

// A use that gives the tag no value: the build does not come to it.
export type NoValue = { none: TagTest };

export interface Form<Leaf, Value> {
  leaf: Leaf;
  picks: readonly { tag: string; value: Value | NoValue }[];
}

export interface TaggedLeaf<Leaf> {
  leaf: Leaf;
  tags: readonly string[];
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

function testOf(opening: JsxTagged): TagTest | undefined {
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

function testedIn(root: Node, tags: readonly string[]): Record<string, TagTest> {
  const openings = jsxOpenings(root);
  return Object.fromEntries(tags.flatMap((tag) => {
    const tests = openings.filter((opening) => jsxTagName(opening) === tag).map(testOf);
    const [first] = tests;
    return first !== undefined && tests.every((test) => test === first) ? [[tag, first]] : [];
  }));
}

// Each element a component may return, once for every value of the tags in it that are chosen in the build.
// A tag that only ever holds names of elements needs no form for each: one element is written with the name it has.
// Of several such tags, only the values that some use of the component gives together make a form.
export function formsOf<Leaf, Value extends object>(leaves: readonly TaggedLeaf<Leaf>[], values: HeldValues<Value> | undefined): Form<Leaf, Value>[] {
  return leaves.flatMap(({ leaf, tags, tested }): Form<Leaf, Value>[] => {
    const isEmptyTag = (tag: string): boolean => tested[tag] !== undefined && (values?.tags.get(tag) ?? []).length === 0;
    const chosen = tags.filter((tag) => values?.tags.get(tag)?.some((value) => !("element" in value)) === true || isEmptyTag(tag));
    const valuesOf = (tag: string): readonly (Value | NoValue)[] => [...(values?.tags.get(tag) ?? []), ...(tested[tag] === undefined ? [] : [{ none: tested[tag] }])];
    const [only] = chosen;
    if (only === undefined) return [{ leaf, picks: [] }];
    if (chosen.length === 1) return valuesOf(only).map((value) => ({ leaf, picks: [{ tag: only, value }] }));
    const places = new Map((values?.together ?? []).flatMap((together) => {
      const found = chosen.map((tag) => together.get(tag) ?? (tested[tag] === undefined ? undefined : valuesOf(tag).length - 1));
      return found.includes(undefined) ? [] : [[found.join(), found as number[]] as const];
    }));
    const sorted = [...places.values()].sort((one, other) => one.reduce((order, place, index) => order || place - (other[index] ?? 0), 0));
    if (sorted.length === 0) sorted.push(chosen.map((tag) => Math.max(0, valuesOf(tag).length - 1)));
    return sorted.map((found) => ({ leaf, picks: chosen.map((tag, index) => ({ tag, value: valuesOf(tag)[found[index] ?? 0] as Value | NoValue })) }));
  });
}

export function rootedLeaves(tree: SourceFile, leaves: readonly RootLeaf[]): TaggedLeaf<RootLeaf>[] {
  return leaves.filter(({ element }) => element !== undefined).map((leaf) => {
    const tags = heldTagsIn(tree, leaf.node);
    return { leaf, tags, tested: testedIn(leaf.node, tags) };
  });
}

// The first form is the component as it would be alone, so it keeps the name.
export const formName = (name: string, form: number): string => (form === 0 ? name : `${name}$$${form}`);
