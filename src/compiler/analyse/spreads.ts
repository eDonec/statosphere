import { isJsxAttribute, isJsxSpreadAttribute, type JsxTagged, type Node, walk } from "../ts/nodes.ts";
import type { Names } from "./captures.ts";
import { readMask } from "./classify.ts";
import { liveComponents, refuse, type Work } from "./index.ts";
import { insideHead, isHostElement } from "./tags.ts";

export function refuseHeadSpreads(work: Work): void {
  walk(work.input.tree, (node) => {
    if (!isJsxSpreadAttribute(node)) return undefined;
    const opening = node.parent.parent as JsxTagged;
    if (isHostElement(work.tags, opening) && insideHead(work, opening)) refuse(work, node, "A spread attribute on an entry of `<Head>`, whose name decides what it replaces,");
    return undefined;
  });
}

export function checkSpreads(work: Work, names: Names): void {
  for (const component of liveComponents(work)) {
    walk(component.fn, (node) => {
      if (!isJsxSpreadAttribute(node) || !isHostElement(work.tags, node.parent.parent as JsxTagged)) return undefined;
      if (readMask(component, names, node.expression) !== 0) refuse(work, node, "A spread attribute that reads state");
      for (const attribute of (node.parent.parent as JsxTagged).attributes.properties) {
        if (attribute.getStart() > node.getStart()) break;
        const bound = component.syntax.bindings.some(({ expression }) => (expression.parent as Node) === attribute);
        if (isJsxAttribute(attribute) && bound) refuse(work, attribute, "An attribute bound to state before a spread, which could replace it,");
      }
      return undefined;
    });
  }
}
