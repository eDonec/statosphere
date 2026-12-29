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
  core: () => undefined,
  anchor: () => undefined,
  skipsHandlers: () => true,
  island: () => false,
  isSettled: () => false,
  own: () => undefined,
  inRow: () => undefined,
  isIdle: () => false,
  rowMark: () => undefined,
  stillTest: () => undefined,
  provided: () => [],
  projection: () => undefined,
  clientList: () => undefined,
  isRow: () => false,
  wrapper: () => undefined,
  branch: () => undefined,
  isInRow: () => false,
  urlsOf: () => [],
  isBinding: (expression) => isFilled(expression) && !isStyle(expression),
  mark: () => undefined,
  late: () => false,
  holds: () => false,
  fed: () => undefined,
  last: () => -1,
  markerOf: () => "",
};

export function writeSkeleton(e: ServerEmit, part: RowPart, tree: SourceFile): void {
  const out = createSplice(tree.text);
  const element = partElement(tree, part.name);
  if ("what" in element) throw new Error(`The row part ${part.name} of ${part.file} is not one element.`);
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
    treeOf: e.treeOf, emitNode, givenFor: new Set(), stillOf: () => undefined, functions: new Set() }, element);
  e.out.insert(`(($file: string) => ($ctx.used($file), ${out.finish().text}))(${literal(part.file)})`);
}
