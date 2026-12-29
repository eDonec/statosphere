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
  isFunctionDeclaration,
  placedFunctions,
  isHostTag,
  isIfStatement,
  isPrefixUnaryExpression,
  isIdentifier,
  isJsxAttribute,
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
  type Renaming,
  elementTags,
  slotUses,
  providedContext,
  type RootLeaf,
  type SourceFile,
  SyntaxKind,
  unwrapAll,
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
  return { components: [...components.values()], elements: [...elements], props: [...props], sure, spare: props.size === 1 && isSpare(given, initialOf), ...(elementTags.has(unwrapAll(given)) && { element: true as const }), ...(called && { called: true as const }) };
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
  return opening.attributes.properties.flatMap((attribute): Hand[] => {
    if (isJsxSpreadAttribute(attribute)) {
      const base = propsBase(attribute.expression);
      return base === undefined ? [] : [{ to, prop: "", held: { components: [], elements: [], props: [], sure: false, spare: false }, at: opening.getStart(), except: [...base.except, ...(base.rename?.from === undefined && base.rename?.to === undefined ? written : [])], ...(base.rename !== undefined && { rename: base.rename }) }];
    }
    const value = isJsxAttribute(attribute) ? attributeValue(attribute) : undefined;
    if (value === undefined || !isJsxAttribute(attribute)) return [];
    const held = heldBy(tree, value);
    const isNamed = isIdentifier(unwrapAll(value)) || isPropertyAccessExpression(unwrapAll(value));
    return isEmpty(held) && !isNamed ? [] : [{ to, prop: jsxAttributeName(attribute), held, at: opening.getStart() }];
  });
}

// The attributes that hold markup, which a component may write or add to.
export function giftsOf(tree: SourceFile, opening: JsxTagged): Hand[] {
  if (isHostTag(opening) || providedContext(opening) !== undefined || slotUses.has(opening)) return [];
  const { tagName } = opening;
  const space = isPropertyAccessExpression(tagName) && isIdentifier(tagName.expression) ? namespaceImports(tree).find(({ local }) => local === (tagName.expression as { text?: string }).text) : undefined;
  const to = space !== undefined && isPropertyAccessExpression(tagName) ? { specifier: space.specifier, name: tagName.name.text } : (importedAs(tree, jsxTagName(opening)) ?? { local: jsxTagName(opening) });
  return opening.attributes.properties.filter(isJsxAttribute).flatMap((attribute) => {
    const value = attributeValue(attribute);
    return value !== undefined && holdsMarkup(value) ? [{ to, prop: jsxAttributeName(attribute), held: { components: [], elements: [], props: [], sure: false, spare: false }, at: opening.getStart() }] : [];
  });
}

export function heldTagsIn(tree: SourceFile, root: Node): string[] {
  return [...new Set(jsxOpenings(root).filter((opening) => isHeldTag(tree, opening)).map(jsxTagName))];
}

// The values of the tags of one component, and where it has several, the places of those that a use gives together.
export interface HeldValues<Value> {
  tags: ReadonlyMap<string, readonly Value[]>;
  together: readonly ReadonlyMap<string, number>[];
}

export interface Form<Leaf, Value> {
  leaf: Leaf;
  picks: readonly { tag: string; value: Value }[];
}

// No use of the component gives one of the tags a value, so the build refuses the result where it is returned all the same.
export const isUnseen = (tags: readonly string[], values: HeldValues<object> | undefined): boolean => tags.some((tag) => values?.tags.get(tag)?.length === 0);

// Each element a component may return, once for every value of the tags in it that are chosen in the build.
// A tag that only ever holds names of elements needs no form for each: one element is written with the name it has.
// Of several such tags, only the values that some use of the component gives together make a form.
export function formsOf<Leaf, Value extends object>(leaves: readonly { leaf: Leaf; tags: readonly string[] }[], values: HeldValues<Value> | undefined): Form<Leaf, Value>[] {
  const reached = leaves.filter(({ tags }) => !isUnseen(tags, values));
  return (reached.length === 0 ? leaves : reached).flatMap(({ leaf, tags }): Form<Leaf, Value>[] => {
    const chosen = tags.filter((tag) => values?.tags.get(tag)?.some((value) => !("element" in value)) === true);
    const valuesOf = (tag: string): readonly Value[] => values?.tags.get(tag) ?? [];
    const [only] = chosen;
    if (only === undefined) return [{ leaf, picks: [] }];
    if (chosen.length === 1) return valuesOf(only).map((value) => ({ leaf, picks: [{ tag: only, value }] }));
    const places = new Map((values?.together ?? []).flatMap((together) => {
      const found = chosen.map((tag) => together.get(tag));
      return found.includes(undefined) ? [] : [[found.join(), found as number[]] as const];
    }));
    const sorted = [...places.values()].sort((one, other) => one.reduce((order, place, index) => order || place - (other[index] ?? 0), 0));
    if (sorted.length === 0) sorted.push(chosen.map(() => 0));
    return sorted.map((found) => ({ leaf, picks: chosen.map((tag, index) => ({ tag, value: valuesOf(tag)[found[index] ?? 0] as Value })) }));
  });
}

export function rootedLeaves(tree: SourceFile, leaves: readonly RootLeaf[]): { leaf: RootLeaf; tags: readonly string[] }[] {
  return leaves.filter(({ element }) => element !== undefined).map((leaf) => ({ leaf, tags: heldTagsIn(tree, leaf.node) }));
}

// The first form is the component as it would be alone, so it keeps the name.
export const formName = (name: string, form: number): string => (form === 0 ? name : `${name}$$${form}`);
