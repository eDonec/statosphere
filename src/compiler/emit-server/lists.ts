import { branchForm } from "../analyse/branches.ts";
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
  e.out.insert(`$list($ctx, $file, ${site.getStart()}, ${site.end}, ${e.live?.passive(site) === true ? "$own === undefined ? undefined : " : ""}$data, ${slot}, `);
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
  const outer = e.skeleton;
  e.skeleton = true;
  const result = resultOf(callback) as Node;
  const rows = list.shapes.length === 0 ? [unwrapAll(result) as JsxNode] : (branchForm(result)?.sides ?? []);
  if (e.live?.passive(site) === true) e.out.insert("$own === undefined ? undefined : ");
  if (rows.length > 1) e.out.insert("[");
  rows.forEach((row, at) => {
    if (at > 0) e.out.insert(", ");
    inSide(e, "off", () => emitJsx(e, row));
  });
  if (rows.length > 1) e.out.insert("]");
  e.skeleton = outer;
  const forms = [list, ...list.shapes];
  const once = forms.filter(({ places }) => places).flatMap(({ elements, conditionals, lists, root }) => {
    const sides = conditionals.flatMap((conditional) => conditional.sides.map(({ marker }) => marker));
    return [...elements.map(({ marker }) => marker).filter((marker) => marker !== root), ...lists.map(({ marker }) => marker)].filter((marker) => sides.includes(marker) || lists.some((inner) => inner.marker === marker) || e.live?.isMarked(marker, site));
  });
  const ids = forms.some((form) => form.ids);
  if (once.length > 0 || ids) e.out.insert(`, [${once.map((marker) => literal(e.live?.markerOf(marker, site) ?? "")).join(", ")}]${ids ? ", true" : ""}`);
  e.out.insert(")");
}
