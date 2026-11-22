import { isCallExpression, isJsxElement, isJsxSelfClosingElement, jsxTagName, mapCallbackOf, type Node } from "../ts/nodes.ts";
import { hostElementOf, isFunctionLike } from "./components.ts";
import { type ComponentWork, type HostElement, liveComponents, refuse, refuseLater, type Work } from "./index.ts";
import type { MarkedElement } from "./model.ts";

function openingOf(element: HostElement): Node {
  return isJsxElement(element) ? element.openingElement : element;
}

function isHtml(element: HostElement, root: HostElement): boolean {
  for (let current: Node = element; ; current = current.parent) {
    const host = hostElementOf(current);
    if (host !== undefined) {
      const tag = jsxTagName(isJsxSelfClosingElement(host) ? host : host.openingElement);
      if (tag === "svg" || tag === "math") return false;
    }
    if (current === root) return true;
  }
}

function checkPath(work: Work, component: ComponentWork, element: HostElement): void {
  const root = component.syntax.rootElement as HostElement;
  for (let current = element.parent; current !== root; current = current.parent) {
    if (isFunctionLike(current)) {
      const call = current.parent;
      if (isCallExpression(call) && mapCallbackOf(call)?.callback === current) {
        refuseLater(work, element, "A marked element inside a `.map()` callback");
      }
      refuse(work, element, "A marked element inside a nested function that is not the inline callback of a `.map()` call", "none");
    }
    if (hostElementOf(current) === undefined) {
      refuseLater(work, element, "A marked element that the build may render zero or several times");
    }
  }
}

export function numberMarkers(work: Work): void {
  for (const component of liveComponents(work)) {
    const { syntax } = component;
    const root = syntax.rootElement as HostElement;
    const elements = new Set<HostElement>();
    for (const found of syntax.bindingFor.values()) if (found.element !== root) elements.add(found.element);
    for (const found of syntax.handlerFor.values()) if (found.element !== root) elements.add(found.element);
    const sorted = [...elements].sort((a, b) => a.getStart() - b.getStart());
    sorted.forEach((element, marker) => {
      checkPath(work, component, element);
      const opening = openingOf(element);
      const marked: MarkedElement = {
        marker,
        opening: { start: opening.getStart(), end: opening.end },
        count: "one",
        index: undefined,
        wrapper: false,
        html: isHtml(element, root),
      };
      component.elements.push(marked);
      syntax.marked.set(element, marker);
    });
    for (const [binding, found] of syntax.bindingFor) binding.element = syntax.marked.get(found.element) ?? -1;
    for (const [handler, found] of syntax.handlerFor) handler.element = syntax.marked.get(found.element) ?? -1;
  }
}
