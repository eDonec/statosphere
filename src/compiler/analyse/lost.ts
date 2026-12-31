import { attributeValue, elementTags, findJsxAttribute, isJsxElement, type JsxTagged, jsxOpenings, jsxTagName, type Node, significant, unwrapAll } from "../ts/nodes.ts";
import ss1331 from "../diagnostics/ss1331.ts";
import ss1332 from "../diagnostics/ss1332.ts";
import { liveComponents, reportAt, type Work } from "./index.ts";
import type { Range } from "./model.ts";
import type { Lost } from "./passes.ts";
import { listsIn } from "./rows.ts";

// What `<Slot>` adds in the browser to a component that puts it nowhere.
export function refuseLost(work: Work): void {
  const { tree, lost = [] } = work.input;
  const found = lost.filter(({ kind, prop }) => kind !== "fixed" && prop !== "children");
  if (found.length === 0) return;
  const openings = new Map(jsxOpenings(tree).map((opening) => [opening.getStart(), opening]));
  for (const { at, given, prop, component, by, kind } of found) {
    const opening = openings.get(at);
    if (opening === undefined) continue;
    const own = findJsxAttribute(opening, prop);
    const tag = jsxTagName(opening);
    const name = component.includes("$") ? undefined : component;
    const use = { prop, tag, given: own === undefined ? given : undefined, by, component: name, isHandler: kind === "handler" };
    reportAt(work, ss1331, own ?? (given === undefined ? undefined : findJsxAttribute(opening, given)) ?? opening, use);
  }
}

const childrenOf = (opening: JsxTagged): readonly Node[] => (isJsxElement(opening.parent) && opening.parent.openingElement === opening ? opening.parent.children : []);

// An element that is given has its own children, which stand in place of those of `<Slot>`.
function hasOwnChildren(opening: JsxTagged, given: string | undefined): boolean {
  const attribute = findJsxAttribute(opening, given ?? "of");
  const value = attribute === undefined ? undefined : attributeValue(attribute);
  const held = value === undefined ? undefined : unwrapAll(value);
  const element = held === undefined ? undefined : (elementTags.get(held)?.whole ?? held);
  return element !== undefined && isJsxElement(element) && significant(element.children).length > 0;
}

// Marks what stands between the tags of a component where an element given to it has children in its place.
export function markOutdone(work: Work): void {
  const at = (work.input.lost ?? []).filter(({ kind }) => kind === "slot");
  if (at.length === 0) return;
  const openings = new Map(jsxOpenings(work.input.tree).map((opening) => [opening.getStart(), opening]));
  const places = at.flatMap((one) => {
    const opening = openings.get(one.at);
    return opening !== undefined && hasOwnChildren(opening, one.given) && isJsxElement(opening.parent) ? [{ from: opening.end, to: opening.parent.closingElement.getStart() }] : [];
  });
  const isOutdone = ({ start }: Range): boolean => places.some(({ from, to }) => from <= start && start < to);
  for (const component of liveComponents(work)) {
    for (const { elements, conditionals, lists } of [component, ...listsIn(component)]) {
      for (const element of elements) if (isOutdone(element.opening)) element.outdone = true;
      for (const one of [...conditionals, ...lists]) if (isOutdone(one.site)) one.outdone = true;
    }
  }
}

// What can change between the tags of a component that writes no children: nothing of it is in the page.
export function refuseLostChildren(work: Work): void {
  const found = (work.input.lost ?? []).filter(({ prop, kind }) => prop === "children" && kind !== "fixed" && kind !== "slot");
  if (found.length === 0) return;
  const openings = new Map(jsxOpenings(work.input.tree).map((opening) => [opening.getStart(), opening]));
  const changing = liveComponents(work).flatMap((component) => {
    const all = [component, ...listsIn(component)];
    return [
      ...component.bindings.filter(({ mask }) => mask !== 0).map(({ expression }) => expression.start),
      ...listsIn(component).flatMap(({ bindings }) => bindings.map(({ expression }) => expression.start)),
      ...all.flatMap(({ conditionals, lists }) => [...conditionals, ...lists].map(({ site }) => site.start)),
      ...component.syntax.handlers.map(({ attribute }) => attribute.getStart()),
    ];
  });
  const rows = liveComponents(work).flatMap((component) => listsIn(component).map(({ row }) => row));
  const refused: Node[] = [];
  const isInside = (at: number, node: Node): boolean => node.getStart() <= at && at < node.end;
  for (const { opening, lost } of found.flatMap((lost) => (openings.has(lost.at) ? [{ lost, opening: openings.get(lost.at) as JsxTagged }] : [])).sort((one, other) => one.lost.at - other.lost.at)) {
    // A component that stands there itself may leave a prop unread. A row has to find the place of what changes in it.
    if (hasOwnChildren(opening, lost.given) || (lost.by === undefined && !rows.some(({ start, end }) => start <= opening.getStart() && opening.end <= end))) continue;
    const inside = childrenOf(opening);
    const node = inside.find((child) => changing.some((at) => isInside(at, child)));
    if ((node === undefined && lost.kind === "children") || refused.some((one) => isInside(opening.getStart(), one))) continue;
    refused.push(opening.parent);
    report(work, opening, node, lost);
  }
}

function report(work: Work, opening: JsxTagged, node: Node | undefined, { given, component, by }: Lost): void {
  const use = { tag: jsxTagName(opening), by, component: component.includes("$") ? undefined : component, isBetween: node !== undefined };
  reportAt(work, ss1332, node ?? (given === undefined ? undefined : findJsxAttribute(opening, given)) ?? opening, use);
}
