import type { ClientList, Projection } from "../analyse/model.ts";
import { type CallExpression, isJsxElementLike, type Node, type PropertyAccessExpression, unwrapAll, walk } from "../ts/nodes.ts";
import { emitJsx, literal, type JsxNode, type ServerEmit, type SideState } from "./jsx.ts";

// What the list shows, which is null in a side that is not shown.
function writeShown(e: ServerEmit, site: CallExpression): void {
  if (e.side === "off") e.out.insert("null");
  else {
    if (e.side === "either") e.out.insert("$on ? ");
    e.emitNode((site.expression as PropertyAccessExpression).expression);
    if (e.side === "either") e.out.insert(" : null");
  }
}

export function writeList(e: ServerEmit, expression: Node, { source }: Projection, slot: number): void {
  const site = unwrapAll(expression) as CallExpression;
  e.helpers.add("$list");
  e.out.insert(`$list($ctx, $file, ${site.getStart()}, ${site.end}, $data, ${slot}, `);
  e.out.copy(source.start, source.end);
  e.out.insert(", ");
  writeShown(e, site);
  e.out.insert(", ");
  e.emitNode(site.arguments[0] as Node);
  e.out.insert(")");
}

function inSide(e: ServerEmit, side: SideState, write: () => void): void {
  const outer = e.side;
  e.side = side;
  write();
  e.side = outer;
}

// The rows are written with the real items, and the template once with every binding of the row left out.
export function writeRows(e: ServerEmit, expression: Node, list: ClientList): void {
  const site = unwrapAll(expression) as CallExpression;
  e.helpers.add("$rows");
  e.out.insert(`$rows($ctx, $file, ${site.getStart()}, ${site.end}, ${literal(e.live?.markerOf(list.marker, site) ?? "")}, `);
  writeShown(e, site);
  e.out.insert(", ");
  const callback = unwrapAll(site.arguments[0] as Node);
  inSide(e, "on", () => e.emitNode(callback));
  e.out.insert(", ");
  inSide(e, "off", () => emitJsx(e, rowOf(callback, list)));
  e.out.insert(")");
}

function rowOf(callback: Node, { row }: ClientList): JsxNode {
  let found: Node | undefined;
  walk(callback, (node) => {
    if (found === undefined && isJsxElementLike(node) && node.getStart() === row.start && node.end === row.end) found = node;
    return found === undefined ? undefined : false;
  });
  return found as JsxNode;
}
