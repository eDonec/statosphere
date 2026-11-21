import {
  findJsxAttribute,
  isHostTag,
  isImportDeclaration,
  isJsxElement,
  isJsxSelfClosingElement,
  isNamedImports,
  isStringLiteral,
  type JsxAttribute,
  type JsxChild,
  type JsxElement,
  type JsxSelfClosingElement,
  jsxTagName,
  type SourceFile,
  walk,
} from "../ts/nodes.ts";

export const headToken = "\uE000head\uE001";

export interface HeadTarget {
  element: JsxElement | JsxSelfClosingElement;
  after: JsxChild | undefined;
}

export type HeadKey = string | null | { prefix: string; attribute: JsxAttribute };

export function headImportNames(tree: SourceFile): ReadonlySet<string> {
  const names = new Set<string>();
  for (const statement of tree.statements) {
    if (!isImportDeclaration(statement) || !isStringLiteral(statement.moduleSpecifier)) continue;
    if (statement.moduleSpecifier.text !== "statosphere") continue;
    const bindings = statement.importClause?.namedBindings;
    if (bindings === undefined || !isNamedImports(bindings)) continue;
    for (const element of bindings.elements) {
      if (element.isTypeOnly) continue;
      if ((element.propertyName ?? element.name).getText() === "Head") names.add(element.name.text);
    }
  }
  return names;
}

function constantText(attribute: JsxAttribute | undefined): string | undefined {
  const value = attribute?.initializer;
  return value !== undefined && isStringLiteral(value) ? value.text : undefined;
}

function isHeadStart(child: JsxChild): boolean {
  if (!isJsxSelfClosingElement(child) && !isJsxElement(child)) return false;
  const opening = isJsxElement(child) ? child.openingElement : child;
  if (!isHostTag(opening) || jsxTagName(opening) !== "meta") return false;
  if (findJsxAttribute(opening, "charset") !== undefined) return true;
  return constantText(findJsxAttribute(opening, "name"))?.toLowerCase() === "viewport";
}

export function findHeadTarget(tree: SourceFile): HeadTarget | undefined {
  let target: HeadTarget | undefined;
  walk(tree, (node) => {
    if (target !== undefined) return false;
    if (!isJsxElement(node) && !isJsxSelfClosingElement(node)) return undefined;
    const opening = isJsxElement(node) ? node.openingElement : node;
    if (!isHostTag(opening) || jsxTagName(opening) !== "head") return undefined;
    const children = isJsxElement(node) ? node.children : [];
    target = { element: node, after: children.filter(isHeadStart).at(-1) };
    return false;
  });
  return target;
}

export function headKey(child: JsxChild): HeadKey {
  if (!isJsxSelfClosingElement(child) && !isJsxElement(child)) return null;
  const opening = isJsxElement(child) ? child.openingElement : child;
  if (!isHostTag(opening)) return null;
  const tag = jsxTagName(opening);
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
