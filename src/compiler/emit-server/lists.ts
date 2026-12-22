import type { Projection } from "../analyse/model.ts";
import { type CallExpression, type Node, type PropertyAccessExpression, unwrapAll } from "../ts/nodes.ts";
import type { ServerEmit } from "./jsx.ts";

export function writeList(e: ServerEmit, expression: Node, { source }: Projection, slot: number): void {
  const site = unwrapAll(expression) as CallExpression;
  e.helpers.add("$list");
  e.out.insert(`$list($ctx, $file, ${site.getStart()}, ${site.end}, $data, ${slot}, `);
  e.out.copy(source.start, source.end);
  e.out.insert(", ");
  if (e.side === "off") e.out.insert("null");
  else {
    if (e.side === "either") e.out.insert("$on ? ");
    e.emitNode((site.expression as PropertyAccessExpression).expression);
    if (e.side === "either") e.out.insert(" : null");
  }
  e.out.insert(", ");
  e.emitNode(site.arguments[0] as Node);
  e.out.insert(")");
}
