import { isJsxElement, isJsxExpression, isJsxSelfClosingElement, isMapCallback, type Node } from "../ts/nodes.ts";
import { hostElementOf, isFunctionLike } from "./components.ts";
import { type ComponentWork, type HostElement, liveComponents, rangeOf, refuse, type Work } from "./index.ts";
import type { MarkedElement } from "./model.ts";
import { hostNames } from "./tags.ts";

function openingOf(element: Node): Node {
  return isJsxElement(element) ? element.openingElement : element;
}

export function isHtml(work: Work, element: Node, root: HostElement): boolean {
  for (let current: Node = element; ; current = current.parent) {
    const host = hostElementOf(work, current);
    if (host !== undefined) {
      const [tag] = hostNames(work.tags, isJsxSelfClosingElement(host) ? host : host.openingElement) ?? [];
      if (tag === "svg" || tag === "math") return false;
    }
    if (current === root) return true;
  }
}

export function innerLoop(element: Node, root: HostElement): Node | undefined {
  for (let current = element.parent; current !== root; current = current.parent) {
    if (isMapCallback(current)) return current;
  }
  return undefined;
}

function countOf(work: Work, component: ComponentWork, element: Node): "one" | "many" {
  const root = component.syntax.rootElement as HostElement;
  let count: "one" | "many" = "one";
  for (let current = element.parent; current !== root; current = current.parent) {
    if (isFunctionLike(current) && !isMapCallback(current)) {
      refuse(work, element, "A marked element inside a nested function that is not the inline callback of a `.map()` call", "none");
    }
    if (hostElementOf(work, current) === undefined) count = "many";
  }
  return count;
}

export function numberMarkers(work: Work): void {
  for (const component of liveComponents(work)) {
    const { syntax } = component;
    const root = syntax.rootElement as HostElement;
    const elements = new Set<Node>();
    for (const found of syntax.bindingFor.values()) if (found.element !== root) elements.add(found.element);
    for (const found of syntax.handlerFor.values()) if (found.element !== root) elements.add(found.element);
    for (const ref of component.refs) {
      if (ref.reads.length > 0) for (const { element } of ref.placed) if (element !== root) elements.add(element);
    }
    const sorted = [...elements].sort((a, b) => a.getStart() - b.getStart());
    sorted.forEach((element, marker) => {
      const count = countOf(work, component, element);
      const index = syntax.loopIndex.get(element);
      const marked: MarkedElement = {
        marker,
        opening: rangeOf(openingOf(element)),
        count,
        index: index?.name,
        indexReads: index?.reads ?? [],
        wrapper: isJsxExpression(element),
        html: isHtml(work, element, root),
      };
      component.elements.push(marked);
      syntax.marked.set(element, marker);
    });
    for (const [binding, found] of syntax.bindingFor) binding.element = syntax.marked.get(found.element) ?? -1;
    for (const [handler, found] of syntax.handlerFor) handler.element = syntax.marked.get(found.element) ?? -1;
    for (const ref of component.refs) {
      if (ref.reads.length > 0) ref.elements = ref.placed.map(({ element }) => syntax.marked.get(element) ?? -1);
    }
    for (const [capture, element] of syntax.captureElements) capture.element = syntax.marked.get(element);
  }
}
