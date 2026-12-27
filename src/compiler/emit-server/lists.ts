import { resultOf } from "../analyse/lists.ts";
import type { ClientList, Projection } from "../analyse/model.ts";
import { type ArrowFunction, type CallExpression, type FunctionExpression, type Node, type PropertyAccessExpression, unwrapAll } from "../ts/nodes.ts";
import { emitJsx, guardOf, literal, type JsxNode, type ServerEmit, type SideState } from "./jsx.ts";

function writeShown(e: ServerEmit, site: CallExpression): void {
  if (e.side === "off") e.out.insert("null");
  else {
    const guard = guardOf(e, site);
    if (guard !== undefined) e.out.insert(`${guard} ? `);
    e.emitNode((site.expression as PropertyAccessExpression).expression);
    if (guard !== undefined) e.out.insert(" : null");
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

export function writeRows(e: ServerEmit, expression: Node, list: ClientList): void {
  const site = unwrapAll(expression) as CallExpression;
  e.helpers.add("$rows");
  e.out.insert(`$rows($ctx, $file, ${site.getStart()}, ${site.end}, ${literal(e.live?.markerOf(list.marker, site) ?? "")}, `);
  writeShown(e, site);
  e.out.insert(", ");
  const callback = unwrapAll(site.arguments[0] as Node) as ArrowFunction | FunctionExpression;
  inSide(e, "on", () => e.emitNode(callback));
  e.out.insert(", ");
  e.skeleton = true;
  inSide(e, "off", () => emitJsx(e, unwrapAll(resultOf(callback) as Node) as JsxNode));
  e.skeleton = false;
  e.out.insert(")");
}
