import { isFilled, partElement } from "../analyse/parts.ts";
import type { RowPart } from "../analyse/model.ts";
import { createSplice } from "../splice.ts";
import { isJsxAttribute, isJsxExpression, isLiteralInitialiser, isObjectLiteralExpression, isPropertyAssignment, jsxAttributeName, type Node, type SourceFile, unwrap } from "../ts/nodes.ts";
import { emitJsx, type LiveParts, literal, type ServerEmit } from "./jsx.ts";

function isStyle(node: Node): boolean {
  const attribute = isJsxExpression(node.parent) ? node.parent.parent : undefined;
  return attribute !== undefined && isJsxAttribute(attribute) && jsxAttributeName(attribute).toLowerCase() === "style" && isObjectLiteralExpression(unwrap(node));
}

const nothing: LiveParts = {
  after: () => [],
  skipsHandlers: () => false,
  island: () => false,
  own: () => [],
  inRow: () => undefined,
  passive: () => false,
  provided: () => [],
  projection: () => undefined,
  clientList: () => undefined,
  isRow: () => false,
  wrapper: () => undefined,
  branch: () => undefined,
  isInRow: () => false,
  isBinding: (expression) => isFilled(expression) && !isStyle(expression),
  mark: () => [],
  last: () => -1,
  markerOf: () => "",
};

// The component's element with only what does not vary, for the row's template.
export function writeSkeleton(e: ServerEmit, part: RowPart, tree: SourceFile): void {
  const out = createSplice(tree.text);
  const emitNode = (node: Node): void => {
    const inner = unwrap(node);
    if (!isObjectLiteralExpression(inner)) {
      out.copy(node.getStart(), node.end);
      return;
    }
    out.insert("{");
    for (const entry of inner.properties) {
      if (!isPropertyAssignment(entry)) continue;
      out.copy(entry.name.getStart(), entry.name.end);
      out.insert(": ");
      const { initializer }: { initializer: Node } = entry;
      if (isLiteralInitialiser(unwrap(initializer))) out.copy(initializer.getStart(), initializer.end);
      else out.insert("null");
      out.insert(", ");
    }
    out.insert("}");
  };
  emitJsx({ file: part.file, out, helpers: e.helpers, diagnostics: [], headNames: new Set(), tags: [], headTarget: undefined, live: nothing, side: "off", treeOf: e.treeOf, emitNode }, partElement(tree, part.file, part.name));
  e.out.insert(`(($file: string) => ($ctx.used($file), ${out.finish().text}))(${literal(part.file)})`);
}
