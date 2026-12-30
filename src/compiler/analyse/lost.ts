import { attributeValue, elementTags, findJsxAttribute, isJsxElement, type JsxTagged, jsxOpenings, jsxTagName, type Node, significant, unwrapAll } from "../ts/nodes.ts";
import { liveComponents, reportForm, type Work } from "./index.ts";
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
    reportForm(
      work,
      own ?? (given === undefined ? undefined : findJsxAttribute(opening, given)) ?? opening,
      own === undefined && given !== undefined ? `${name === undefined ? "The function" : `\`<${name}>\``} in \`${given}\` of \`<${tag}>\`, to which \`<Slot>\` in \`${by}\` adds \`${prop}\`,` : `\`${prop}\` on \`<${tag}>\`, which is given a component that does not take it,`,
      kind === "handler" ? "The handler is put on the element by the component that writes it." : `It follows state, and the component that writes the element has to put it there. ${name === undefined ? "The function" : `\`${name}\``} neither names \`${prop}\` nor takes the rest of its props, so it would be lost.`,
      `Let ${name === undefined ? "the function" : `\`${name}\``} take the rest of its props and put them on its element: \`({ children, ...rest }) => <button type="button" {...rest}>{children}</button>\`.`,
    );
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
  const name = component.includes("$") ? "the function" : `\`${component}\``;
  const tag = `\`<${jsxTagName(opening)}>\``;
  const what = node !== undefined ? `State between the tags of ${tag}, which ${by === undefined ? "does" : "is given a component that does"} not write them,` : `A component given to ${tag}, for which \`<Slot>\` in \`${by}\` has state between its tags,`;
  reportForm(
    work,
    node ?? (given === undefined ? undefined : findJsxAttribute(opening, given)) ?? opening,
    what,
    `${name.replace(/^the/, "The")} writes no \`children\`, so what stands there would be lost.`,
    `Let ${name} write its \`children\`: \`({ children, ...rest }) => <span {...rest}>{children}</span>\`.`,
  );
}
