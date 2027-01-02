import { isFilled, partElement } from "../analyse/parts.ts";
import type { RowPart } from "../analyse/model.ts";
import { createSplice } from "../splice.ts";
import { entryOf, isJsxAttribute, isJsxExpression, isLiteralInitialiser, isObjectLiteralExpression, jsxAttributeName, type Node, type SourceFile, unwrap } from "../ts/nodes.ts";
import { emitJsx, type LiveParts, literal, type ServerEmit } from "./jsx.ts";

function isStyle(node: Node): boolean {
  const attribute = isJsxExpression(node.parent) ? node.parent.parent : undefined;
  return attribute !== undefined && isJsxAttribute(attribute) && jsxAttributeName(attribute).toLowerCase() === "style" && isObjectLiteralExpression(unwrap(node));
}

const nothing: LiveParts = {
  after: () => [],
  mayBePlace: () => false,
  core: () => undefined,
  anchor: () => undefined,
  skipsHandlers: () => true,
  rootOf: () => undefined,
  island: () => false,
  isShared: () => undefined,
  isSettled: () => false,
  own: () => undefined,
  inRow: () => undefined,
  isIdle: () => false,
  rowMark: () => undefined,
  bare: () => undefined,
  borrows: () => false,
  sent: () => 0,
  provided: () => [],
  projection: () => undefined,
  clientList: () => undefined,
  isRow: () => false,
  shapeOf: () => undefined,
  wrapper: () => undefined,
  branch: () => undefined,
  isInRow: () => false,
  urlsOf: () => [],
  unmixed: () => [],
  withheld: () => [],
  isBinding: (expression) => isFilled(expression) && !isStyle(expression),
  calledAt: () => undefined,
  behaviourAt: () => undefined,
  mark: () => undefined,
  late: () => undefined,
  isField: () => false,
  unfilled: () => undefined,
  moves: () => undefined,
  holds: () => false,
  fed: () => undefined,
  last: () => -1,
  markerOf: () => "",
  isMarked: () => false,
};

export function writeSkeleton(e: ServerEmit, part: RowPart, tree: SourceFile): void {
  const out = createSplice(tree.text);
  const element = partElement(tree, part.name);
  const emitNode = (node: Node): void => {
    const inner = unwrap(node);
    if (!isObjectLiteralExpression(inner)) {
      out.copy(node.getStart(), node.end);
      return;
    }
    out.insert("{");
    for (const entry of inner.properties) {
      const found = entryOf(entry);
      if (found === undefined) continue;
      const { name, value } = found;
      out.copy(name.getStart(), name.end);
      out.insert(": ");
      if (isLiteralInitialiser(unwrap(value))) out.copy(value.getStart(), value.end);
      else out.insert("null");
      out.insert(", ");
    }
    out.insert("}");
  };
  emitJsx({ file: part.file, out, helpers: e.helpers, diagnostics: [], headNames: new Set(), tags: [], headTargets: [], live: nothing, side: "off", skeleton: true,
    treeOf: e.treeOf, emitNode, givenFor: new Set(), stillOf: () => undefined, functions: new Set(), untold: [] }, element);
  e.out.insert(`(($file: string) => ($ctx.used($file), ${out.finish().text}))(${literal(part.file)})`);
}
