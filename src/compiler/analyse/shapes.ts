import {
  attributeValue,
  type ComponentFunction,
  findJsxAttribute,
  importedAs,
  isBinaryExpression,
  isCallExpression,
  isConditionalExpression,
  isHandlerProp,
  isHostTag,
  isIdentifier,
  isJsxAttribute,
  isJsxElement,
  isJsxExpression,
  isNumericLiteral,
  isStringLiteral,
  propAt,
  isJsxFragment,
  isJsxSelfClosingElement,
  isObjectBindingPattern,
  isPropertyAccessExpression,
  isReturnStatement,
  type JsxElement,
  type JsxFragment,
  jsxAttributeName,
  type JsxTagged,
  type JsxSelfClosingElement,
  jsxTagName,
  mapCallbackOf,
  type Node,
  openingOf,
  providedContext,
  rootLeaves,
  significant,
  type SourceFile,
  SyntaxKind,
  unwrapAll,
} from "../ts/nodes.ts";
import { hasDefault, isHeldTag, type PropTest, testsAt, trueWhen } from "./forms.ts";
import type { Origin, Target } from "./passes.ts";

// What stands in the page where a component writes its result, as far as the text says.
export type Shape =
  | { kind: "none" }
  | { kind: "either"; of: readonly Shape[] }
  // The build comes to it only where the props pass the tests. With `guard`, what is written where they do not is nothing.
  | { kind: "when"; tests: readonly PropTest[]; guard: boolean; shape: Shape }
  | { kind: "children" }
  // One element, or a value that the text does not show and that the build takes for one. Its component marks it where it takes a handler or one of these values follows state.
  | { kind: "one"; marked: boolean; reads: readonly Origin[] }
  // `nested` is one that a provider or another component holds, so the component around it is not the one that returns it.
  | { kind: "component"; target: Target; at: number; nested: boolean; holds: Shape; given: Given };

// What a use says of a prop in its text: that it counts as true or not, that this is not told, or that it is a prop of the component that writes the use. `open` is a use with a spread.
export interface Given {
  props: ReadonlyMap<string, "yes" | "no" | "maybe" | { prop: string }>;
  open: boolean;
}

// Nothing, a text or several things, at least at times.
const none: Shape = { kind: "none" };

const truth = (value: Node | undefined): "yes" | "no" | "maybe" | { prop: string } => {
  if (value === undefined) return "yes";
  const node = unwrapAll(value);
  if (isJsxElement(node) || isJsxSelfClosingElement(node) || isJsxFragment(node) || node.kind === SyntaxKind.TrueKeyword) return "yes";
  if (node.kind === SyntaxKind.FalseKeyword) return "no";
  if (isStringLiteral(node)) return node.text === "" ? "no" : "yes";
  if (isNumericLiteral(node)) return Number(node.text) === 0 ? "no" : "yes";
  const prop = propAt(node);
  return prop === undefined || hasDefault(node) ? "maybe" : { prop };
};
export const givenIn = (node: JsxElement | JsxSelfClosingElement): Given => {
  const { properties } = openingOf(node).attributes;
  const props = new Map<string, "yes" | "no" | "maybe" | { prop: string }>();
  let open = false;
  for (const entry of properties) {
    if (isJsxAttribute(entry)) props.set(jsxAttributeName(entry), truth(attributeValue(entry)));
    else {
      props.clear();
      open = true;
    }
  }
  const [only, second] = isJsxElement(node) ? significant(node.children) : [];
  if (only !== undefined) props.set("children", truth(second === undefined && isJsxExpression(only.node) ? only.node.expression : undefined));
  return { props, open };
};

// What a use says of a prop, or undefined where its text does not.
export type Known = (prop: string) => "yes" | "no" | "absent" | undefined;

export const knownIn = ({ props, open }: Given, outer: Known): Known => (prop) => {
  const given = props.get(prop);
  if (typeof given === "object") return outer(given.prop);
  return given === "maybe" ? undefined : (given ?? (open ? undefined : "absent"));
};

export function meets({ prop, is, spare }: PropTest, known: Known): boolean | undefined {
  const value = known(prop);
  if (value === undefined || (value === "absent" && spare)) return undefined;
  if (is === "yes") return value === "yes";
  if (is === "no") return value !== "yes";
  return (value === "absent") === (is === "absent");
}

// The results of a component that may be something other than one element, each with what its props have to be for the build to choose it.
export type Several = readonly (readonly PropTest[])[];

// The first of them that this use comes to for certain. What the text does not settle, the build finds in the finished page.
export const severalAt = (several: Several, opening: JsxTagged): readonly PropTest[] | undefined => {
  const known = knownIn(givenIn(isJsxElement(opening.parent) && opening.parent.openingElement === opening ? opening.parent : (opening as JsxSelfClosingElement)), () => undefined);
  return several.find((tests) => tests.every((test) => meets(test, known) === true));
};

export function shapesOf(tree: SourceFile, fn: ComponentFunction, of: (node: Node) => Origin[]): Shape[] {
  const pattern = fn.parameters[0]?.name;
  const elements = pattern !== undefined && isObjectBindingPattern(pattern) ? pattern.elements : [];
  const named = elements.find((element) => (element.propertyName ?? element.name)?.getText() === "children");
  const rest = elements.find(({ dotDotDotToken }) => dotDotDotToken !== undefined);
  const holdsRest = (node: Node, name: Node | undefined): boolean => isIdentifier(node) && name !== undefined && isIdentifier(name) && node.text === name.text;
  const holdsChildren = (node: Node): boolean => holdsRest(node, pattern) || (named === undefined && holdsRest(node, rest?.name));
  const isChildren = (node: Node): boolean => holdsRest(node, named?.name) || (isPropertyAccessExpression(node) && node.name.text === "children" && holdsChildren(node.expression));

  const inside = (parent: JsxElement | JsxFragment): Shape => {
    const [only, second] = significant(parent.children);
    return only === undefined || second !== undefined || only.text !== undefined ? none : shape(only.node, true);
  };
  const element = (node: JsxElement | JsxSelfClosingElement): Shape => {
    const attributes = openingOf(node).attributes.properties;
    const children = isJsxElement(node) ? significant(node.children).map((child) => child.node).filter(isJsxExpression) : [];
    const marked = attributes.some((entry) => isJsxAttribute(entry) && (isHandlerProp(jsxAttributeName(entry)) || jsxAttributeName(entry) === "ref"));
    return { kind: "one", marked, reads: [...attributes, ...children].flatMap(of) };
  };
  const held = (node: JsxElement | JsxSelfClosingElement): Shape => {
    const opening = openingOf(node);
    if (isJsxElement(node) && significant(node.children).length > 0) return inside(node);
    const given = findJsxAttribute(opening, "children");
    const value = given === undefined ? undefined : attributeValue(given);
    if (value !== undefined) return shape(value, true);
    return opening.attributes.properties.some((entry) => !isJsxAttribute(entry) && holdsChildren(unwrapAll(entry.expression))) ? { kind: "children" } : none;
  };
  const when = (tests: readonly PropTest[], found: Shape): Shape => (tests.length === 0 ? found : { kind: "when", tests, guard: false, shape: found });
  const shape = (given: Node, nested: boolean): Shape => {
    const node = unwrapAll(isJsxExpression(given) && given.expression !== undefined ? given.expression : given);
    if (isChildren(node)) return { kind: "children" };
    if (isJsxFragment(node)) return inside(node);
    const sideOf = (test: Node, holds: boolean, side: Node): Shape => {
      const tests: PropTest[] = [];
      trueWhen(test, holds, tests);
      return when(tests, shape(side, true));
    };
    if (isConditionalExpression(node)) return { kind: "either", of: [sideOf(node.condition, true, node.whenTrue), sideOf(node.condition, false, node.whenFalse), { kind: "one", marked: false, reads: of(node.condition) }] };
    if (isBinaryExpression(node) && (node.operatorToken.kind === SyntaxKind.QuestionQuestionToken || node.operatorToken.kind === SyntaxKind.BarBarToken)) {
      const prop = propAt(node.left);
      if (prop === undefined || hasDefault(unwrapAll(node.left))) return { kind: "either", of: [shape(node.left, true), shape(node.right, true)] };
      const [left, right] = node.operatorToken.kind === SyntaxKind.BarBarToken ? (["yes", "no"] as const) : (["given", "absent"] as const);
      return { kind: "either", of: [when([{ prop, is: left, spare: false }], shape(node.left, true)), when([{ prop, is: right, spare: false }], shape(node.right, true))] };
    }
    if (!isJsxElement(node) && !isJsxSelfClosingElement(node)) return isIdentifier(node) && node.text === "undefined" ? none : isIdentifier(node) || isPropertyAccessExpression(node) || (isCallExpression(node) && mapCallbackOf(node) === undefined) ? { kind: "one", marked: false, reads: of(node) } : none;
    const opening = openingOf(node);
    if (providedContext(opening) !== undefined) return isJsxElement(node) ? inside(node) : none;
    if (isHostTag(opening)) return element(node);
    const tag = jsxTagName(opening);
    const target: Target | undefined = isHeldTag(tree, opening) ? { held: tag } : isIdentifier(opening.tagName) ? (importedAs(tree, tag) ?? { local: tag }) : undefined;
    return target === undefined ? none : { kind: "component", target, at: opening.getStart(), nested, holds: held(node), given: givenIn(node) };
  };
  return rootLeaves(fn).map(({ node, guard }) => {
    const tests = testsAt(fn, guard && isBinaryExpression(node) ? node.right : node);
    const found = guard && isBinaryExpression(node) ? shape(node.right, false) : isReturnStatement(node) ? none : shape(node, false);
    return guard ? { kind: "when", tests, guard, shape: found } : when(tests, found);
  });
}
