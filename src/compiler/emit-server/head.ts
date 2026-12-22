import type { TagUse } from "../analyse/model.ts";
import { hostNames } from "../analyse/tags.ts";
import {
  findJsxAttribute,
  isJsxElement,
  isJsxSelfClosingElement,
  isStringLiteral,
  type JsxAttribute,
  type JsxChild,
  type JsxElement,
  type JsxSelfClosingElement,
  type SourceFile,
  walk,
} from "../ts/nodes.ts";

export const headToken = "\uE000head\uE001";

export interface HeadTarget {
  element: JsxElement | JsxSelfClosingElement;
  after: JsxChild | undefined;
}

export type HeadKey = string | null | { prefix: string; attribute: JsxAttribute };

function constantText(attribute: JsxAttribute | undefined): string | undefined {
  const value = attribute?.initializer;
  return value !== undefined && isStringLiteral(value) ? value.text : undefined;
}

function isHeadStart(tags: readonly TagUse[], child: JsxChild): boolean {
  if (!isJsxSelfClosingElement(child) && !isJsxElement(child)) return false;
  const opening = isJsxElement(child) ? child.openingElement : child;
  if (hostNames(tags, opening)?.[0] !== "meta") return false;
  if (findJsxAttribute(opening, "charset") !== undefined) return true;
  return constantText(findJsxAttribute(opening, "name"))?.toLowerCase() === "viewport";
}

export function findHeadTarget(tree: SourceFile, tags: readonly TagUse[]): HeadTarget | undefined {
  let target: HeadTarget | undefined;
  walk(tree, (node) => {
    if (target !== undefined) return false;
    if (!isJsxElement(node) && !isJsxSelfClosingElement(node)) return undefined;
    const opening = isJsxElement(node) ? node.openingElement : node;
    if (hostNames(tags, opening)?.[0] !== "head") return undefined;
    const children = isJsxElement(node) ? node.children : [];
    target = { element: node, after: children.filter((child) => isHeadStart(tags, child)).at(-1) };
    return false;
  });
  return target;
}

export function layoutShell(tree: SourceFile, tags: readonly TagUse[]): string {
  const parts: string[] = [];
  walk(tree, (node) => {
    if (!isJsxElement(node) && !isJsxSelfClosingElement(node)) return undefined;
    const opening = isJsxElement(node) ? node.openingElement : node;
    const tag = hostNames(tags, opening)?.[0];
    if (tag === "html" || tag === "body") parts.push(opening.getText());
    else if (tag === "head") parts.push(node.getText());
    return undefined;
  });
  return parts.join("\n");
}

export function headKey(tags: readonly TagUse[], child: JsxChild): HeadKey {
  if (!isJsxSelfClosingElement(child) && !isJsxElement(child)) return null;
  const opening = isJsxElement(child) ? child.openingElement : child;
  const tag = hostNames(tags, opening)?.[0];
  if (tag === "title") return "title";
  if (tag === "meta") {
    const attribute = findJsxAttribute(opening, "name") ?? findJsxAttribute(opening, "property");
    return attribute?.initializer === undefined ? null : { prefix: "meta:", attribute };
  }
  if (tag === "link" && constantText(findJsxAttribute(opening, "rel"))?.toLowerCase() === "canonical") {
    return "link:canonical";
  }
  return null;
}
