import {
  type ComponentFunction,
  exportNameOf,
  functionNameOf,
  isComponentFunction,
  isHostTag,
  isJsxAttribute,
  type JsxTagged,
  jsxAttributeName,
  type Node,
  runeOf,
  walk,
} from "../ts/nodes.ts";
import type { Work } from "./index.ts";

function isLive(fn: ComponentFunction, pageModule: boolean): boolean {
  let live = false;
  walk(fn, (node: Node) => {
    if (live) return false;
    if (node !== fn && isComponentFunction(node, { pageModule })) return false;
    if (runeOf(node) === "$state") live = true;
    else if (isJsxAttribute(node) && isHostTag(node.parent.parent as JsxTagged) && /^on/i.test(jsxAttributeName(node))) {
      live = true;
    }
    return undefined;
  });
  return live;
}

export function findComponents(work: Work): void {
  const { tree, pageModule } = work.input;
  walk(tree, (node) => {
    if (!isComponentFunction(node, { pageModule })) return undefined;
    work.components.push({
      name: functionNameOf(node) ?? "default",
      exportName: exportNameOf(node),
      fn: node,
      live: isLive(node, pageModule),
      id: "",
      nested: false,
      root: { start: 0, end: 0 },
      states: [],
      derived: [],
      clientFunctions: [],
      elements: [],
      bindings: [],
      handlers: [],
      captures: [],
      flush: { blocks: [] },
    });
    return undefined;
  });
}
