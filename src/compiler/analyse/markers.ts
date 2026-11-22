import { isCallExpression, isJsxElement, isJsxSelfClosingElement, jsxTagName, mapCallbackOf, type Node } from "../ts/nodes.ts";
import { hostElementOf, isFunctionLike } from "./components.ts";
import { type ComponentWork, type HostElement, liveComponents, refuse, type Work } from "./index.ts";
import type { MarkedElement } from "./model.ts";

function openingOf(element: HostElement): Node {
  return isJsxElement(element) ? element.openingElement : element;
}

export function isHtml(element: HostElement, root: HostElement): boolean {
  for (let current: Node = element; ; current = current.parent) {
    const host = hostElementOf(current);
    if (host !== undefined) {
      const tag = jsxTagName(isJsxSelfClosingElement(host) ? host : host.openingElement);
      if (tag === "svg" || tag === "math") return false;
    }
    if (current === root) return true;
  }
}

export function innerLoop(element: HostElement, root: HostElement): Node | undefined {
  for (let current = element.parent; current !== root; current = current.parent) {
    if (isFunctionLike(current) && isCallExpression(current.parent) && mapCallbackOf(current.parent)?.callback === current) {
      return current;
    }
  }
  return undefined;
}

function countOf(work: Work, component: ComponentWork, element: HostElement): "one" | "many" {
  const root = component.syntax.rootElement as HostElement;
  let count: "one" | "many" = "one";
  for (let current = element.parent; current !== root; current = current.parent) {
    if (isFunctionLike(current)) {
      const call = current.parent;
      if (!isCallExpression(call) || mapCallbackOf(call)?.callback !== current) {
        refuse(work, element, "A marked element inside a nested function that is not the inline callback of a `.map()` call", "none");
      }
    }
    if (hostElementOf(current) === undefined) count = "many";
  }
  return count;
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
      const count = countOf(work, component, element);
      const opening = openingOf(element);
      const index = syntax.loopIndex.get(element);
      const marked: MarkedElement = {
        marker,
        opening: { start: opening.getStart(), end: opening.end },
        count,
        index: index?.name,
        indexReads: index?.reads ?? [],
        wrapper: false,
        html: isHtml(element, root),
      };
      component.elements.push(marked);
      syntax.marked.set(element, marker);
    });
    for (const [binding, found] of syntax.bindingFor) binding.element = syntax.marked.get(found.element) ?? -1;
    for (const [handler, found] of syntax.handlerFor) handler.element = syntax.marked.get(found.element) ?? -1;
    for (const [capture, element] of syntax.captureElements) capture.element = syntax.marked.get(element);
  }
}
