import { foreignElements } from "../html-tables.ts";
import { isJsxElement, isJsxElementLike, isJsxExpression, isJsxSelfClosingElement, isHostTag, isMapCallback, type JsxTagged, type Node, providedContext, unwrapAll } from "../ts/nodes.ts";
import { hostElementOf, isFunctionLike } from "./components.ts";
import { attempt, type ComponentWork, contains, type HostElement, rangeOf, refuse, rootedComponents, type Work } from "./index.ts";
import { isSettledSide } from "./forms.ts";
import { failedIn } from "./failed.ts";
import type { ClientListForm } from "./lists.ts";
import type { MarkedElement } from "./model.ts";
import { numberPart } from "./parts.ts";
import { hostNames } from "./tags.ts";

function openingOf(element: Node): Node {
  return isJsxElement(element) ? element.openingElement : element;
}

export function isHtml(work: Work, element: Node, root: HostElement): boolean {
  for (let current: Node = element; ; current = current.parent) {
    const host = hostElementOf(work, current);
    if (host !== undefined) {
      const [tag] = hostNames(work.tags, isJsxSelfClosingElement(host) ? host : host.openingElement) ?? [];
      if (foreignElements.has(tag ?? "")) return false;
    }
    if (current === root) return true;
  }
}

export function innerLoop(element: Node, root: HostElement): Node | undefined {
  if (element === root) return undefined;
  for (let current = element.parent; current !== root; current = current.parent) {
    if (isMapCallback(current)) return current;
  }
  return undefined;
}

function branchSites(component: ComponentWork): Map<Node, Node> {
  return new Map(
    component.syntax.bindings.flatMap(({ expression, branch }) =>
      (branch?.sides ?? []).map((side): [Node, Node] => [side, branch?.site === expression.expression ? expression : (branch?.site as Node)]),
    ),
  );
}

export function sideAround(component: ComponentWork, element: Node): Node | undefined {
  const sites = branchSites(component);
  for (let current = element; current !== component.syntax.rootElement && current !== component.fn; current = current.parent) if (sites.has(current)) return current;
  return undefined;
}

interface Place {
  count: "one" | "many";
  scope: Node | undefined;
  each: "one" | "many";
}

export function placeOf(work: Work, component: ComponentWork, element: Node): Place {
  const root = component.syntax.rootElement as HostElement;
  if (element === root) return { count: "one", scope: undefined, each: "one" };
  const own = isJsxElement(element) || isJsxSelfClosingElement(element) ? (openingOf(element) as JsxTagged) : undefined;
  const isSettled = (node: Node): boolean => own !== undefined && !isHostTag(own) && isSettledSide(own, node);
  // The provider that is the root writes its children once.
  const isOnce = (node: Node): boolean => hostElementOf(work, node) !== undefined || isSettled(node) || (isJsxExpression(node) && node.expression !== undefined && (isJsxElementLike(node.expression) || isSettled(unwrapAll(node.expression)))) || (component.rootless && isJsxElement(node) && providedContext(node.openingElement) !== undefined);
  const sites = branchSites(component);
  const above = (node: Node): Node => (sites.get(node) ?? node).parent;
  let count: "one" | "many" = "one";
  let inner: Pick<Place, "scope" | "each"> | undefined;
  for (let current = above(element); current !== root; current = above(current)) {
    if (isFunctionLike(current) && !isMapCallback(current)) {
      refuse(
        work,
        element,
        "A marked element inside a nested function that is not the inline callback of a `.map()` call",
        "The compiler has to know how often the build writes this element, and in which order.",
        "Write the elements in an inline `.map()`: `{items.map((item) => <li key={item.id}>…</li>)}`, or make them a component of their own.",
      );
    }
    if (sites.has(current)) inner ??= { scope: current, each: hostElementOf(work, current) === undefined ? "many" : count };
    if (!isOnce(current)) count = "many";
  }
  if (!isOnce(root)) count = "many";
  return { count, scope: inner?.scope, each: inner?.each ?? count };
}

export function rowPlaceOf(work: Work, component: ComponentWork, row: Node, element: Node): Place {
  const scope = element === row ? undefined : placeOf(work, component, element).scope;
  return { count: "one", scope: scope !== undefined && contains(row, scope) ? scope : undefined, each: "one" };
}

// The innermost row that holds an element.
export const rowAround = (forms: readonly ClientListForm[], element: Node): ClientListForm | undefined =>
  forms.filter(({ row }) => contains(row, element)).reduce<ClientListForm | undefined>((inner, form) => (inner === undefined || contains(inner.row, form.row) ? form : inner), undefined);

export function numberMarkers(work: Work): void {
  for (const component of rootedComponents(work)) attempt(() => {
    const { syntax } = component;
    if (work.input.part !== undefined) {
      numberPart(work, component);
      return;
    }
    const root = syntax.rootElement as HostElement;
    const isMarked = (element: Node): boolean => element !== root || component.rootless;
    const elements = new Set<Node>();
    for (const side of branchSites(component).keys()) elements.add(side);
    for (const { list } of syntax.bindings) if (list !== undefined) elements.add(list.row);
    const lists = syntax.bindings.flatMap(({ clientList }) => clientList ?? []);
    for (const { site } of lists) if (site !== undefined) elements.add(site);
    for (const found of syntax.bindingFor.values()) if (isMarked(found.element)) elements.add(found.element);
    for (const found of syntax.handlerFor.values()) if (isMarked(found.element)) elements.add(found.element);
    for (const element of syntax.givenFor.values()) if (isMarked(element)) elements.add(element);
    for (const ref of component.refs) {
      if (ref.reads.length > 0) for (const { element } of ref.placed) if (isMarked(element)) elements.add(element);
    }
    const sorted = [...elements].filter((element) => !failedIn(component, element)).sort((a, b) => a.getStart() - b.getStart());
    sorted.forEach((element, marker) => {
      syntax.marked.set(element, marker);
      const row = rowAround(lists, element);
      const forms = lists.filter(({ site }) => site === element);
      if (forms.length > 0) {
        let braces = element;
        while (!isJsxExpression(braces) && braces !== root) braces = braces.parent;
        const { scope, each } = row === undefined ? placeOf(work, component, braces) : rowPlaceOf(work, component, row.row, element);
        for (const { model } of forms) {
          model.marker = marker;
          model.each = each;
          model.scope = scope === undefined ? undefined : syntax.marked.get(scope);
        }
        return;
      }
      const { count, scope, each } = row === undefined ? placeOf(work, component, element) : rowPlaceOf(work, component, row.row, element);
      const index = row === undefined ? syntax.loopIndex.get(element) : undefined;
      const marked: MarkedElement = {
        marker,
        opening: rangeOf(openingOf(element)),
        count,
        index: index?.name,
        indexReads: index?.reads ?? [],
        wrapper: isJsxExpression(element),
        html: isHtml(work, element, root),
        scope: scope === undefined ? undefined : syntax.marked.get(scope),
        each,
      };
      (row?.model ?? component).elements.push(marked);
      if (row !== undefined && element === row.row) row.model.root = marker;
    });
    for (const { part, element } of syntax.bindings) if (part !== undefined) part.marker = syntax.marked.get(element) ?? -1;
    for (const [binding, found] of syntax.bindingFor) binding.element = syntax.marked.get(found.element) ?? -1;
    for (const [given, element] of syntax.givenFor) {
      given.element = syntax.marked.get(element) ?? -1;
      given.list = rowAround(lists, element)?.model.marker;
    }
    for (const [handler, found] of syntax.handlerFor) {
      handler.element = syntax.marked.get(found.element) ?? -1;
      handler.list = rowAround(lists, found.element)?.model.marker;
    }
    for (const ref of component.refs) {
      if (ref.reads.length > 0) ref.elements = ref.placed.map(({ element }) => syntax.marked.get(element) ?? -1);
    }
    for (const [capture, element] of syntax.captureElements) capture.element = syntax.marked.get(element);
  });
}
