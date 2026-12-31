import { branchForm } from "../analyse/branches.ts";
import { resultOf } from "../analyse/lists.ts";
import type { ClientList, Projection } from "../analyse/model.ts";
import { type ArrowFunction, type CallExpression, type FunctionExpression, isHostTag, isJsxAttribute, isJsxElement, type JsxTagged, jsxAttributeName, jsxOpenings, jsxTagName, type Node, type PropertyAccessExpression, unwrapAll, walk } from "../ts/nodes.ts";
import { emitJsx, guardOf, literal, positionOf, type JsxNode, type ServerEmit, type SideState } from "./jsx.ts";

function writeShown(e: ServerEmit, site: CallExpression): void {
  if (e.side === "off") e.out.insert("null");
  else {
    const guard = guardOf(e, site);
    if (guard !== undefined) e.out.insert(`${guard} ? `);
    e.emitNode((site.expression as PropertyAccessExpression).expression);
    if (guard !== undefined) e.out.insert(" : null");
  }
}

function orNothing(e: ServerEmit, site: Node): string {
  const bare = e.live?.bare(site);
  return bare === undefined ? "" : `${bare} ? undefined : `;
}

export function writeList(e: ServerEmit, expression: Node, { source }: Projection, slot: number): void {
  const site = unwrapAll(expression) as CallExpression;
  e.helpers.add("$list");
  e.out.insert(`$list($ctx, $file, ${site.getStart()}, ${site.end}, ${orNothing(e, site)}$data, ${slot}, `);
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

// The components a node of the row stands in, the nearest first, each with the prop that holds it, after its place in the file.
function takersOf(site: Node, start: number): string {
  let node: Node = site;
  walk(site, (inner) => {
    if (inner.getStart() === start) node = inner;
    return start < inner.pos || inner.end <= start ? false : undefined;
  });
  const found: string[] = [];
  for (let inner = node; inner !== site; inner = inner.parent) {
    const { parent } = inner;
    if (isJsxElement(parent) && inner !== parent.openingElement && !isHostTag(parent.openingElement)) found.push(`\`children\` of \`<${jsxTagName(parent.openingElement)}>\``);
    else if (isJsxAttribute(parent) && !isHostTag(parent.parent.parent as JsxTagged)) found.push(`\`${jsxAttributeName(parent)}\` of \`<${jsxTagName(parent.parent.parent as JsxTagged)}>\``);
  }
  return `${JSON.parse(positionOf(node))}\n${found.join(", in ")}`;
}

export function writeRows(e: ServerEmit, expression: Node, list: ClientList): void {
  const site = unwrapAll(expression) as CallExpression;
  e.helpers.add("$rows");
  e.out.insert(`$rows($ctx, $file, ${site.getStart()}, ${site.end}, ${literal(e.live?.markerOf(list.marker, site) ?? "")}, `);
  const callback = unwrapAll(site.arguments[0] as Node) as ArrowFunction | FunctionExpression;
  const guard = guardOf(e, site);
  if (e.side !== "on" && e.itemless === undefined && jsxOpenings(callback).some((opening) => !isHostTag(opening))) {
    const { expression: source } = site.expression as PropertyAccessExpression;
    if (e.side === "either" && guard !== undefined) {
      e.out.insert(`${guard} ? `);
      e.emitNode(source);
      e.out.insert(" : ");
    }
    e.out.insert("() => ");
    inSide(e, "on", () => e.emitNode(source));
  } else writeShown(e, site);
  e.out.insert(", ");
  inSide(e, "on", () => e.emitNode(callback));
  e.out.insert(", ");
  if (e.side !== "off" && e.live?.borrows(list, site) === true) {
    e.helpers.add("$h");
    e.out.insert("$h())");
    return;
  }
  const outer = { skeleton: e.skeleton, itemless: e.itemless };
  e.skeleton = true;
  e.itemless = [...(e.itemless ?? []), callback];
  const result = resultOf(callback) as Node;
  const rows = list.shapes.length === 0 ? [unwrapAll(result) as JsxNode] : (branchForm(result)?.sides ?? []);
  e.out.insert(orNothing(e, site));
  if (rows.length > 1) e.out.insert("[");
  rows.forEach((row, at) => {
    if (at > 0) e.out.insert(", ");
    inSide(e, "off", () => emitJsx(e, row));
  });
  if (rows.length > 1) e.out.insert("]");
  Object.assign(e, outer);
  const forms = [list, ...list.shapes];
  const once = forms.filter(({ places }) => places).flatMap(({ elements, conditionals, lists, root }) => {
    const sides = conditionals.flatMap((conditional) => conditional.sides.map(({ marker }) => ({ marker, start: conditional.site.start, outdone: conditional.outdone })));
    const given = [...elements.filter(({ marker }) => marker !== root && !sides.some((side) => side.marker === marker) && e.live?.isMarked(marker, site)).map(({ marker, opening, outdone }) => ({ marker, start: opening.start, outdone })), ...sides, ...lists.map((inner) => ({ marker: inner.marker, start: inner.site.start, outdone: inner.outdone }))];
    return given.sort((one, other) => one.marker - other.marker);
  });
  const ids = forms.some((form) => form.ids);
  const holds = rows.some((row) => jsxOpenings(row).some((opening) => !isHostTag(opening)));
  if (once.length > 0 || ids || holds) e.out.insert(`, [${once.map(({ marker, start, outdone }) => `[${literal(e.live?.markerOf(marker, site) ?? "")}, ${literal(takersOf(site, start))}${outdone === true ? ", true" : ""}]`).join(", ")}], ${ids}, ${positionOf(site)}`);
  e.out.insert(")");
}
