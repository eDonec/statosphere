import {
  isArrowFunction,
  isFunctionDeclaration,
  isFunctionExpression,
  isParameterDeclaration,
  isPropertyAccessExpression,
  isBinaryExpression,
  isBlock,
  isCallExpression,
  isConditionalExpression,
  isFunctionLikeDeclaration,
  isIdentifier,
  isJsxElement,
  isJsxExpression,
  isObjectLiteralExpression,
  isParenthesizedExpression,
  isPropertyAssignment,
  isReturnStatement,
  isShorthandPropertyAssignment,
  isSpreadAssignment,
  isStringLiteral,
  isVariableDeclaration,
  type CallExpression,
  type Expression,
  type JsxElement,
  type Node,
  type ObjectLiteralExpression,
  type SourceFile,
  SyntaxKind,
} from "typescript/ast";
import { showSlots } from "./elements.ts";
import { edited, calledTags, declarationAround, declaredAs, hiding, isHostTag, isJsxElementLike, isNamedAsComponent, madeNodes, sidesOf, significant, unwrapAll, walk } from "./nodes.ts";

const shorthands = new WeakMap<Node, Node>();
const seen = new WeakSet<SourceFile>();
const inside = new WeakMap<SourceFile, readonly CallExpression[]>();
const inRows = new WeakMap<SourceFile, readonly CallExpression[]>();
const given = new WeakMap<SourceFile, readonly CallExpression[]>();
export const madeInRows = new WeakSet<Node>();
const callsWithObject = /[\w)]\s*\(\s*\{/;

// The entry that a name was written as, where the tree now shows it as the value of an attribute.
export const shorthandOf = (node: Node): Node | undefined => shorthands.get(node);

const calls = new WeakMap<Node, Node>();

// The call that an element was written as, which is what the type checker knows.
export const callOf = (node: Node): Node => calls.get(node) ?? node;

export type Loose = Record<string, unknown>;

export const setParent = (node: Node, parent: Node): void => {
  Object.defineProperty(node, "parent", { value: parent, configurable: true, writable: true });
};

export function make(kind: SyntaxKind, at: Node, fields: Loose, children: readonly Node[]): Node {
  const node = {
    kind,
    pos: at.pos,
    end: at.end,
    flags: 0,
    getStart: () => at.getStart(),
    getEnd: () => at.end,
    getText: () => at.getText(),
    getSourceFile: () => at.getSourceFile(),
    forEachChild(visit: (child: Node) => unknown): unknown {
      for (const child of children) {
        const found = visit(child);
        if (found) return found;
      }
      return undefined;
    },
    ...fields,
  } as unknown as Node;
  for (const child of children) setParent(child, node);
  madeNodes.add(node);
  return node;
}

const braced = (value: Node): Node => make(SyntaxKind.JsxExpression, value, { expression: value }, [value]);

function attributeOf(entry: Node): Node | undefined {
  if (isSpreadAssignment(entry)) return make(SyntaxKind.JsxSpreadAttribute, entry, { expression: entry.expression }, [entry.expression]);
  const value = isPropertyAssignment(entry) ? entry.initializer : isShorthandPropertyAssignment(entry) ? entry.name : undefined;
  const key = isPropertyAssignment(entry) || isShorthandPropertyAssignment(entry) ? entry.name : undefined;
  if (value === undefined || key === undefined || !(isIdentifier(key) || isStringLiteral(key))) return undefined;
  if (isShorthandPropertyAssignment(entry)) shorthands.set(value, entry);
  const { text } = key;
  const name = make(SyntaxKind.Identifier, key, { text, getText: () => text }, []);
  const initializer = braced(value);
  const attribute = make(SyntaxKind.JsxAttribute, entry, { name, initializer }, [initializer]);
  setParent(name, attribute);
  return attribute;
}

function elementOf(call: CallExpression, given: ObjectLiteralExpression): Node | undefined {
  const entries = given.properties.map((entry) => ({ entry, attribute: attributeOf(entry) }));
  if (entries.some(({ attribute }) => attribute === undefined)) return undefined;
  const last = entries.at(-1);
  const spread = entries.findLastIndex(({ entry }) => isSpreadAssignment(entry));
  const inside = entries.findLast(({ attribute }, index) => index > spread && (attribute as unknown as { name?: { text: string } }).name?.text === "children");
  const written = entries.filter((entry) => entry !== inside).map(({ attribute }) => attribute as Node);
  const attributes = make(SyntaxKind.JsxAttributes, last?.entry ?? given, { properties: written }, written);
  const tagName = call.expression;
  if (inside === undefined) return tagged(make(SyntaxKind.JsxSelfClosingElement, call, { tagName, attributes }, [tagName, attributes]));
  const openingElement = tagged(make(SyntaxKind.JsxOpeningElement, call, { tagName, attributes }, [tagName, attributes]));
  const child = (inside.attribute as unknown as { initializer: Node }).initializer;
  return make(SyntaxKind.JsxElement, call, { openingElement, children: [child] }, [openingElement, child]);
}

function tagged(opening: Node): Node {
  calledTags.add(opening);
  return opening;
}

export function replace(old: Node, by: Node): void {
  const { parent } = old;
  const fields = parent as unknown as Loose;
  const field = ["expression", "body", "whenTrue", "whenFalse", "right", "initializer"].find((name) => fields[name] === old);
  const inList = ["children", "elements", "arguments"].find((name) => Array.isArray(fields[name]) && (fields[name] as Node[]).includes(old));
  if (field === undefined && inList === undefined) return;
  const visitAll = parent.forEachChild.bind(parent);
  if (field !== undefined) Object.defineProperty(parent, field, { value: by, configurable: true });
  else if (inList !== undefined) Object.defineProperty(parent, inList, { value: (fields[inList] as Node[]).map((node) => (node === old ? by : node)), configurable: true });
  Object.defineProperty(parent, "forEachChild", {
    configurable: true,
    value: (visit: (child: Node) => unknown, list?: (children: readonly Node[]) => unknown) => visitAll(((child: Node) => visit(child === old ? by : child)) as never, list as never),
  });
  setParent(by, parent);
  edited(parent);
}

// Whether a value comes from the props of a component, as far as the names in the text tell.
function holdsProp(given: Node): boolean {
  const node = unwrapAll(given);
  if (isConditionalExpression(node)) return holdsProp(node.whenTrue) || holdsProp(node.whenFalse);
  if (isBinaryExpression(node)) return holdsProp(node.left) || holdsProp(node.right);
  const isMember = isPropertyAccessExpression(node);
  const object = isMember ? node.expression : node;
  const declaration = isIdentifier(object) ? declarationAround(object) : undefined;
  if (declaration === undefined) return false;
  if (isParameterDeclaration(declaration)) return isComponentLike(declaration.parent) && isMember === isIdentifier(declaration.name);
  return !isMember && isVariableDeclaration(declaration) && isIdentifier(declaration.name) && declaration.initializer !== undefined && holdsProp(declaration.initializer);
}

const isComponentLike = (fn: Node): boolean => (isFunctionDeclaration(fn) || isArrowFunction(fn) || isFunctionExpression(fn)) && isNamedAsComponent(fn);

function leaves(given: Node): Node[] {
  const node = isParenthesizedExpression(given) ? undefined : given;
  if (node === undefined) return leaves((given as unknown as { expression: Expression }).expression);
  if (isConditionalExpression(node)) return [...leaves(node.whenTrue), ...leaves(node.whenFalse)];
  return isBinaryExpression(node) && node.operatorToken.kind === SyntaxKind.AmpersandAmpersandToken ? leaves(node.right) : [node];
}

// `return render({ … })`, where `render` comes from a prop, is `return <Render … />` for every stage: an object that names the attributes of the element the function makes.
// A call that is a child of an element is one only where its type is JSX: `answers` says so for each of `callsInside`.
export function showCalls(tree: SourceFile, answers: readonly boolean[] = []): SourceFile {
  if (seen.has(tree)) return tree;
  seen.add(tree);
  const own = callsInside(tree).length;
  if (answers.length > own) for (const [index, call] of callsInRows(tree).entries()) if (answers[own + index] === true) madeInRows.add(call);
  showGiven(tree, answers);
  // What is kept of the tree here is found again once it has changed.
  hiding(new Set(), () => showChildren(tree));
  showSlots(tree);
  return tree;
}

const childCalls = (tree: SourceFile): readonly CallExpression[] => {
  const known = given.get(tree);
  if (known !== undefined) return known;
  const found: Node[] = [];
  if (callsWithObject.test(tree.text)) walk(tree, (node) => {
    if (isJsxExpression(node) && node.expression !== undefined && isJsxElement(node.parent)) found.push(...leaves(node.expression));
    return undefined;
  });
  const calls = found.filter(isGiven);
  given.set(tree, calls);
  return calls;
};

export function callsInside(tree: SourceFile): readonly CallExpression[] {
  const known = inside.get(tree);
  if (known !== undefined) return known;
  const calls = childCalls(tree).filter(isRoot);
  inside.set(tree, calls);
  return calls;
}

export function callsInRows(tree: SourceFile): readonly CallExpression[] {
  const known = inRows.get(tree);
  if (known !== undefined) return known;
  const calls = childCalls(tree).filter((call) => !isRoot(call));
  inRows.set(tree, calls);
  return calls;
}

function showGiven(tree: SourceFile, answers: readonly boolean[]): void {
  if (!callsWithObject.test(tree.text)) return;
  const found: Node[] = [];
  walk(tree, (node) => {
    if (isReturnStatement(node) && node.expression !== undefined) found.push(...leaves(node.expression));
    else if (isArrowFunction(node) && node.body !== undefined && !isBlock(node.body)) found.push(...leaves(node.body));
    return undefined;
  });
  for (const call of [...found.filter(givesObject), ...callsInside(tree).filter((_, index) => answers[index])]) {
    const element = elementOf(call, call.arguments[0] as ObjectLiteralExpression);
    if (element === undefined) continue;
    calls.set(element, call);
    replace(call, element);
  }
}

// Whether a function that a use gives is called with one object, in the component itself.
const givesObject = (call: Node): call is CallExpression => isGiven(call) && isRoot(call);

function isGiven(call: Node): call is CallExpression {
  if (!isCallExpression(call) || !(isIdentifier(call.expression) || isPropertyAccessExpression(call.expression)) || call.questionDotToken !== undefined) return false;
  const [given, second] = call.arguments;
  return given !== undefined && second === undefined && isObjectLiteralExpression(given) && holdsProp(call.expression);
}

function holdsJsx(node: Node): boolean {
  let found = false;
  walk(node, (inner) => {
    found ||= isJsxElementLike(inner);
    return undefined;
  });
  return found;
}

// The functions that a value is or names, on each side of a condition. Nothing where one side may be something else, or is imported.
function functionsNamed(value: Node): readonly Node[] | undefined {
  const node = unwrapAll(value);
  if (isIdentifier(node) && node.text === "undefined") return [];
  const sides = sidesOf(node);
  if (sides.length > 0) {
    const found = sides.map(functionsNamed);
    return found.includes(undefined) ? undefined : found.flatMap((side) => side ?? []);
  }
  const found = declaredAs(node);
  if (found === undefined || !("node" in found)) return undefined;
  if (isFunctionLikeDeclaration(found.node)) return [found.node];
  return sidesOf(found.node).length > 0 ? functionsNamed(found.node) : undefined;
}

// `<List>{(n) => …}</List>` is `<List children={(n) => …} />` for every stage, where the function makes no JSX.
function showChildren(tree: SourceFile): void {
  if (!/>\s*\{/.test(tree.text)) return;
  const found: { element: JsxElement; value: Node }[] = [];
  walk(tree, (node) => {
    if (!isJsxElement(node) || isHostTag(node.openingElement)) return undefined;
    const [child, second] = significant(node.children);
    const value = child !== undefined && second === undefined && isJsxExpression(child.node) ? child.node.expression : undefined;
    const functions = value === undefined ? undefined : functionsNamed(value);
    if (value !== undefined && functions?.[0] !== undefined && !functions.some(holdsJsx)) found.push({ element: node, value });
    return undefined;
  });
  for (const { element, value } of found) {
    const { tagName, attributes: given } = element.openingElement;
    const name = make(SyntaxKind.Identifier, value, { text: "children", getText: () => "children" }, []);
    const initializer = value.parent;
    const attribute = make(SyntaxKind.JsxAttribute, initializer, { name, initializer }, [initializer]);
    setParent(name, attribute);
    const properties = [...given.properties, attribute];
    const attributes = make(SyntaxKind.JsxAttributes, given, { properties }, properties);
    replace(element, make(SyntaxKind.JsxSelfClosingElement, element, { tagName, attributes }, [tagName, attributes]));
  }
}

// Whether the call is what the component itself returns, and not a function inside it.
function isRoot(call: Node): boolean {
  let fn = call.parent;
  while (!isFunctionLikeDeclaration(fn)) fn = fn.parent;
  return isComponentLike(fn);
}
