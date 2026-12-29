import {
  attributeValue,
  type ComponentFunction,
  findJsxAttribute,
  importedAs,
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
  type JsxElement,
  type JsxFragment,
  jsxAttributeName,
  type JsxSelfClosingElement,
  jsxTagName,
  type Node,
  openingOf,
  providedContext,
  rootLeaves,
  significant,
  type SourceFile,
  unwrapAll,
} from "../ts/nodes.ts";
import { isHeldTag } from "./forms.ts";
import type { Origin, Target } from "./passes.ts";

// What stands in the page where a component writes its result, as far as the text says.
export type Shape =
  | { kind: "unsure" }
  | { kind: "children" }
  // One element, which its component marks where it takes a handler or one of these values follows state.
  | { kind: "element"; marked: boolean; reads: readonly Origin[] }
  // `nested` is one that a provider or another component holds, so the component around it is not the one that returns it.
  | { kind: "component"; target: Target; at: number; nested: boolean; holds: Shape };

const unsure: Shape = { kind: "unsure" };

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
    return only === undefined || second !== undefined || only.text !== undefined ? unsure : shape(only.node, true);
  };
  const element = (node: JsxElement | JsxSelfClosingElement): Shape => {
    const attributes = openingOf(node).attributes.properties;
    const children = isJsxElement(node) ? significant(node.children).map((child) => child.node).filter(isJsxExpression) : [];
    const marked = attributes.some((entry) => isJsxAttribute(entry) && (isHandlerProp(jsxAttributeName(entry)) || ["ref", "use"].includes(jsxAttributeName(entry))));
    return { kind: "element", marked, reads: [...attributes, ...children].flatMap(of) };
  };
  const held = (node: JsxElement | JsxSelfClosingElement): Shape => {
    const opening = openingOf(node);
    if (isJsxElement(node) && significant(node.children).length > 0) return inside(node);
    const given = findJsxAttribute(opening, "children");
    const value = given === undefined ? undefined : attributeValue(given);
    if (value !== undefined) return shape(value, true);
    return opening.attributes.properties.some((entry) => !isJsxAttribute(entry) && holdsChildren(unwrapAll(entry.expression))) ? { kind: "children" } : unsure;
  };
  const shape = (given: Node, nested: boolean): Shape => {
    const node = unwrapAll(isJsxExpression(given) && given.expression !== undefined ? given.expression : given);
    if (isChildren(node)) return { kind: "children" };
    if (isJsxFragment(node)) return inside(node);
    if (!isJsxElement(node) && !isJsxSelfClosingElement(node)) return unsure;
    const opening = openingOf(node);
    if (providedContext(opening) !== undefined) return isJsxElement(node) ? inside(node) : unsure;
    if (isHostTag(opening)) return element(node);
    const tag = jsxTagName(opening);
    const target: Target | undefined = isHeldTag(tree, opening) ? { held: tag } : isIdentifier(opening.tagName) ? (importedAs(tree, tag) ?? { local: tag }) : undefined;
    return target === undefined ? unsure : { kind: "component", target, at: opening.getStart(), nested, holds: held(node) };
  };
  return rootLeaves(fn).map(({ node }) => shape(node, false));
}
