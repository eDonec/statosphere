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
  isJsxFragment,
  isJsxSelfClosingElement,
  isObjectBindingPattern,
  isPropertyAccessExpression,
  isReturnStatement,
  type JsxElement,
  type JsxFragment,
  jsxAttributeName,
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
import { isHeldTag } from "./forms.ts";
import type { Origin, Target } from "./passes.ts";

// What stands in the page where a component writes its result, as far as the text says.
export type Shape =
  | { kind: "none" }
  | { kind: "either"; of: readonly Shape[] }
  | { kind: "children" }
  // One element, or a value that the text does not show and that the build takes for one. Its component marks it where it takes a handler or one of these values follows state.
  | { kind: "one"; marked: boolean; reads: readonly Origin[] }
  // `nested` is one that a provider or another component holds, so the component around it is not the one that returns it.
  | { kind: "component"; target: Target; at: number; nested: boolean; holds: Shape };

// Nothing, a text or several things, at least at times.
const none: Shape = { kind: "none" };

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
    const marked = attributes.some((entry) => isJsxAttribute(entry) && (isHandlerProp(jsxAttributeName(entry)) || ["ref", "use"].includes(jsxAttributeName(entry))));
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
  const shape = (given: Node, nested: boolean): Shape => {
    const node = unwrapAll(isJsxExpression(given) && given.expression !== undefined ? given.expression : given);
    if (isChildren(node)) return { kind: "children" };
    if (isJsxFragment(node)) return inside(node);
    if (isConditionalExpression(node)) return { kind: "either", of: [shape(node.whenTrue, true), shape(node.whenFalse, true), { kind: "one", marked: false, reads: of(node.condition) }] };
    if (isBinaryExpression(node) && (node.operatorToken.kind === SyntaxKind.QuestionQuestionToken || node.operatorToken.kind === SyntaxKind.BarBarToken)) return { kind: "either", of: [shape(node.left, true), shape(node.right, true)] };
    if (!isJsxElement(node) && !isJsxSelfClosingElement(node)) return isIdentifier(node) && node.text === "undefined" ? none : isIdentifier(node) || isPropertyAccessExpression(node) || (isCallExpression(node) && mapCallbackOf(node) === undefined) ? { kind: "one", marked: false, reads: of(node) } : none;
    const opening = openingOf(node);
    if (providedContext(opening) !== undefined) return isJsxElement(node) ? inside(node) : none;
    if (isHostTag(opening)) return element(node);
    const tag = jsxTagName(opening);
    const target: Target | undefined = isHeldTag(tree, opening) ? { held: tag } : isIdentifier(opening.tagName) ? (importedAs(tree, tag) ?? { local: tag }) : undefined;
    return target === undefined ? none : { kind: "component", target, at: opening.getStart(), nested, holds: held(node) };
  };
  return rootLeaves(fn).map(({ node, guard }) => (guard || isReturnStatement(node) ? none : shape(node, false)));
}
