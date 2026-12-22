import ss1110 from "../diagnostics/ss1110.ts";
import ss1111 from "../diagnostics/ss1111.ts";
import ss1112 from "../diagnostics/ss1112.ts";
import {
  type CallExpression,
  type Identifier,
  identifiersIn,
  isIdentifier,
  isJsxAttribute,
  isJsxExpression,
  isJsxSelfClosingElement,
  isMapCallback,
  isPropertyAccessExpression,
  isShorthandPropertyAssignment,
  type JsxAttribute,
  type JsxTagged,
  jsxAttributeName,
  type Node,
  runeOf,
  unwrap,
  walk,
} from "../ts/nodes.ts";
import type { DeclarationSite } from "../ts/session.ts";
import { isCallee, isClientCode, regionOf } from "./classify.ts";
import { ownNodes } from "./components.ts";
import { type BodyFunction, type ComponentWork, contains, rangeOf, refuse, reportAt, type RefWork, type Work } from "./index.ts";
import { atTopLevel, declarationOf, keyword } from "./state.ts";
import { isHostElement } from "./tags.ts";
import { sideAround } from "./markers.ts";

const notARef = "A `ref` attribute whose value is not the name of a ref of the same component";

function readCall(work: Work, call: CallExpression): void {
  const declaration = declarationOf(call);
  const component = work.components.find((c) => declaration !== undefined && atTopLevel(c, declaration));
  const callee = call.expression;
  const all = isPropertyAccessExpression(callee) && callee.name.text === "all";
  if (declaration === undefined || component === undefined || !isIdentifier(declaration.name) || keyword(declaration) !== "const" || (!all && !isIdentifier(callee))) {
    refuse(work, call, "A call of `$ref` that is not the whole initialiser of a `const` at the top level of a component body", "none");
  }
  const ref: RefWork = { name: declaration.name.text, all, elements: [], reads: [], declaration, placed: [] };
  component.refs.push(ref);
  if (component.live) component.syntax.own.set(declaration.getStart(), { kind: "ref", ref });
}

function namedRef(attribute: JsxAttribute): Identifier | undefined {
  const value = attribute.initializer;
  const inner = value !== undefined && isJsxExpression(value) && value.expression !== undefined ? unwrap(value.expression) : undefined;
  return inner !== undefined && isIdentifier(inner) ? inner : undefined;
}

export function readRefs(work: Work): void {
  walk(work.input.tree, (node) => {
    if (runeOf(node) === "$ref") readCall(work, node as CallExpression);
    return undefined;
  });
  walk(work.input.tree, (node) => {
    if (!isJsxAttribute(node) || jsxAttributeName(node) !== "ref") return undefined;
    if (!isHostElement(work.tags, node.parent.parent as JsxTagged)) refuse(work, node, "A `ref` attribute on a component", "none");
    const value = namedRef(node);
    if (value === undefined) return refuse(work, node, notARef, "none");
    work.refAttributes.push({ attribute: node, value });
    return undefined;
  });
}

function inLoop(component: ComponentWork, node: Node): boolean {
  for (let current = node.parent; current !== component.fn; current = current.parent) if (isMapCallback(current)) return true;
  return false;
}

function place(work: Work, refAt: (id: Node) => RefWork | undefined): void {
  for (const { attribute, value } of work.refAttributes) {
    const ref = refAt(value);
    const component = work.components.findLast(({ fn }) => contains(fn, attribute));
    if (ref === undefined || component === undefined || !component.refs.includes(ref)) refuse(work, attribute, notARef, "none");
    const opening = attribute.parent.parent as JsxTagged;
    if (!ref.all && inLoop(component, attribute)) reportAt(work, ss1110, attribute, ref.name, "loop");
    else if (!ref.all && ref.placed.length > 0) reportAt(work, ss1110, attribute, ref.name, "second");
    const element = isJsxSelfClosingElement(opening) ? opening : opening.parent;
    if (ref.all && sideAround(component, element) !== undefined) refuse(work, attribute, "A `$ref.all` on an element inside a branch", "none");
    ref.placed.push({ attribute, element });
  }
  for (const component of work.components) {
    for (const ref of component.refs) if (ref.placed.length === 0) reportAt(work, ss1112, ref.declaration.name, ref.name);
  }
}

function readers(component: ComponentWork, refAt: (id: Node) => RefWork | undefined): Map<BodyFunction, RefWork> {
  const found = new Map<BodyFunction, RefWork>();
  const functions = component.syntax.bodyFunctions;
  for (const fn of functions) {
    const ref = identifiersIn(fn.fn).map(refAt).find((r) => r !== undefined);
    if (ref !== undefined) found.set(fn, ref);
  }
  for (let changed = true; changed; ) {
    changed = false;
    for (const fn of functions) {
      const ref = found.has(fn) ? undefined : [...fn.calls].map((called) => found.get(called)).find((r) => r !== undefined);
      if (ref === undefined) continue;
      found.set(fn, ref);
      changed = true;
    }
  }
  return found;
}

export function placeRefs(work: Work, siteOf: (id: Node) => DeclarationSite | undefined): void {
  const refs = new Map(work.components.flatMap((component) => component.refs.map((ref) => [ref.declaration.getStart(), ref] as const)));
  const refAt = (id: Node): RefWork | undefined => refs.get(siteOf(id)?.start ?? -1);
  place(work, refAt);
  if (refs.size === 0) return;
  const attributes = new Set<Node>(work.refAttributes.map(({ value }) => value));
  for (const id of identifiersIn(work.input.tree)) {
    const ref = attributes.has(id) ? undefined : refAt(id);
    if (ref === undefined) continue;
    const component = work.components.findLast(({ fn }) => contains(fn, id)) as ComponentWork;
    if (component.live && component.refs.includes(ref) && isClientCode(regionOf(component, id))) {
      ref.reads.push({ range: rangeOf(id), shorthand: isShorthandPropertyAssignment(id.parent) });
    } else reportAt(work, ss1111, id, ref.name);
  }
  for (const component of work.components) {
    if (!component.live) continue;
    const reading = readers(component, refAt);
    ownNodes(component.fn, (node) => {
      const own = component.syntax.own.get(siteOf(node)?.start ?? -1);
      const ref = own?.kind === "function" && own.fn.client ? reading.get(own.fn) : undefined;
      if (ref !== undefined && isIdentifier(node) && isCallee(node) && !isClientCode(regionOf(component, node))) reportAt(work, ss1111, node.parent, ref.name);
      return undefined;
    });
    const { returned } = component.syntax;
    for (const { reads, placed } of component.refs) {
      const outside = reads.length === 0 || returned === undefined ? undefined : placed.find(({ attribute }) => !contains(returned, attribute));
      if (outside !== undefined) refuse(work, outside.attribute, "A `ref` on JSX outside the `return` of a live component", "none");
    }
  }
}

export function placeStaticRefs(work: Work): void {
  const names = new Set(work.components.flatMap((component) => component.refs.map((ref) => ref.name)));
  if (names.size === 0 && work.refAttributes.length === 0) return;
  const values = new Set<Node>(work.refAttributes.map(({ value }) => value));
  const nodes = identifiersIn(work.input.tree).filter((id) => names.has(id.text) || values.has(id));
  const sites = work.input.session.declarations(nodes, work.input.tree.fileName);
  const found = new Map<Node, DeclarationSite | undefined>(nodes.map((node, index) => [node, sites[index]?.[0]]));
  placeRefs(work, (id) => found.get(id));
}
