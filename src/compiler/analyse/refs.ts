import ss1110 from "../diagnostics/ss1110.ts";
import ss1111 from "../diagnostics/ss1111.ts";
import ss1112 from "../diagnostics/ss1112.ts";
import {
  partsOf,
  type CallExpression,
  type Identifier,
  identifiersIn,
  isIdentifier,
  isJsxAttribute,
  isJsxExpression,
  isJsxSelfClosingElement,
  isMapCallback,
  isPropertyAccessExpression,
  isShorthandRead,
  type JsxAttribute,
  type JsxTagged,
  jsxAttributeName,
  jsxTagName,
  type Node,
  runeOf,
  slotUses,
  unwrap,
  walk,
} from "../ts/nodes.ts";
import type { DeclarationSite } from "../ts/session.ts";
import { isCallee, isClientCode, regionOf } from "./classify.ts";
import { ownNodes } from "./components.ts";
import { attempt, type BodyFunction, type ComponentWork, contains, guarded, rangeOf, refuse, reportAt, reportForm, type RefWork, type Work } from "./index.ts";
import { failedIn, failNames, isFailedTag } from "./failed.ts";
import { atTopLevel, declarationOf, keyword } from "./state.ts";
import { isHostElement } from "./tags.ts";
import { sideAround } from "./markers.ts";

function refuseRef(work: Work, attribute: JsxAttribute): never {
  const { initializer } = attribute;
  const name = namedRef(attribute)?.text ?? "field";
  for (const id of initializer === undefined ? [] : identifiersIn(initializer)) work.failed.refs.add(id.text);
  return refuse(
    work,
    attribute,
    "A `ref` attribute whose value is not the name of a ref of the same component",
    "The compiler follows the name to the `$ref` it belongs to, so it is no function, no object and no prop.",
    `Declare \`const ${name} = $ref<HTMLElement>();\` in the body of the component that writes this element, and write \`ref={${name}}\`. To do something with the element, use \`${name}\` in \`$client\`, \`$effect\` or a handler.`,
  );
}

function readCall(work: Work, call: CallExpression): void {
  const declaration = declarationOf(call);
  const component = work.components.find((c) => declaration !== undefined && atTopLevel(c, declaration));
  const callee = call.expression;
  const all = isPropertyAccessExpression(callee) && callee.name.text === "all";
  if (declaration === undefined || component === undefined || !isIdentifier(declaration.name) || keyword(declaration) !== "const" || (!all && !isIdentifier(callee))) {
    const name = declaration !== undefined && isIdentifier(declaration.name) ? declaration.name.text : "field";
    if (declaration !== undefined) failNames(work.components, declaration);
    work.failed.refs.add(name);
    refuse(
      work,
      call,
      "A call of `$ref` that is not the whole initialiser of a `const` at the top level of a component body",
      "A ref is a name for one element of the component, not a value that code makes.",
      `Write \`const ${name} = ${all ? "$ref.all" : "$ref"}<HTMLElement>();\` as a statement of the component body, and \`ref={${name}}\` on the element.`,
    );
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
  walk(work.input.tree, guarded((node) => {
    if (runeOf(node) === "$ref") readCall(work, node as CallExpression);
    return undefined;
  }));
  walk(work.input.tree, guarded((node) => {
    if (!isJsxAttribute(node)) return undefined;
    const opening = node.parent.parent as JsxTagged;
    const [name, ...props] = partsOf(jsxAttributeName(node));
    if (name !== "ref") return undefined;
    if (!isHostElement(work.tags, opening)) {
      if (isFailedTag(work, opening)) return undefined;
      const tag = jsxTagName(opening);
      const isSlot = slotUses.has(opening);
      const value = isSlot ? namedRef(node) : undefined;
      if (value !== undefined && work.components.some(({ fn, core, root }) => core !== undefined && contains(fn, node) && root.start === opening.getStart())) {
        work.refAttributes.push({ attribute: node, value });
        return undefined;
      }
      for (const id of identifiersIn(node)) work.failed.refs.add(id.text);
      if (isSlot || props.length > 0) {
        refuse(
          work,
          node,
          isSlot ? "A `ref` on a `<Slot>` that is not the root of its component" : `A \`ref\` on the element given as \`${props[0]}\` to \`<${tag}>\``,
          "A ref names an element that this component writes itself, and here another component may write it.",
          "Put the ref on an element around it, or do what needs the element in a behaviour in `use`, or in a handler with `event.currentTarget`.",
        );
      }
      refuse(
        work,
        node,
        "A `ref` attribute on a component",
        "A ref names an element, and a component may write any.",
        `Declare the ref in \`${tag}\` and put it on the element there; give \`${tag}\` a handler prop, such as \`onReady\`, for what the parent has to do.`,
      );
    }
    const value = namedRef(node);
    if (value === undefined) return refuseRef(work, node);
    work.refAttributes.push({ attribute: node, value });
    return undefined;
  }));
}

function inLoop(component: ComponentWork, node: Node): boolean {
  for (let current = node.parent; current !== component.fn; current = current.parent) if (isMapCallback(current)) return true;
  return false;
}

function place(work: Work, siteOf: (id: Node) => DeclarationSite | undefined, refAt: (id: Node) => RefWork | undefined): void {
  for (const { attribute, value } of work.refAttributes) attempt(() => {
    const ref = refAt(value);
    const component = work.components.findLast(({ fn }) => contains(fn, attribute));
    if (component?.syntax.own.get(siteOf(value)?.start ?? -1)?.kind === "failed") return;
    if (ref === undefined || component === undefined || !component.refs.includes(ref)) return refuseRef(work, attribute);
    const opening = attribute.parent.parent as JsxTagged;
    if (!ref.all && inLoop(component, attribute)) reportAt(work, ss1110, attribute, ref.name, "loop");
    else if (!ref.all && ref.placed.length > 0) reportAt(work, ss1110, attribute, ref.name, "second");
    const element = isJsxSelfClosingElement(opening) ? opening : opening.parent;
    if (ref.all && sideAround(component, element) !== undefined) {
      work.failed.refs.add(ref.name);
      refuse(
        work,
        attribute,
        "A `$ref.all` on an element inside a branch",
        "The elements of a branch come and go, and the list of a ref is read once.",
        `Put \`ref={${ref.name}}\` on an element that is always there, or take the element from the event in a handler: \`e.currentTarget\`.`,
      );
    }
    ref.placed.push({ attribute, element });
  });
  for (const component of work.components) {
    for (const ref of component.refs) if (ref.placed.length === 0 && !work.failed.refs.has(ref.name)) reportAt(work, ss1112, ref.declaration.name, ref.name);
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
  place(work, siteOf, refAt);
  if (refs.size === 0) return;
  const attributes = new Set<Node>(work.refAttributes.map(({ value }) => value));
  for (const id of identifiersIn(work.input.tree)) {
    const ref = attributes.has(id) ? undefined : refAt(id);
    if (ref === undefined) continue;
    const component = work.components.findLast(({ fn }) => contains(fn, id)) as ComponentWork;
    if (failedIn(component, id) || work.failed.refs.has(ref.name)) continue;
    if (component.live && component.refs.includes(ref) && isClientCode(regionOf(component, id))) {
      ref.reads.push({ range: rangeOf(id), shorthand: isShorthandRead(id) });
    } else reportAt(work, ss1111, id, ref.name);
  }
  for (const component of work.components) {
    if (!component.live) continue;
    const reading = readers(component, refAt);
    ownNodes(component.fn, (node) => {
      const own = component.syntax.own.get(siteOf(node)?.start ?? -1);
      const ref = own?.kind === "function" && own.fn.client ? reading.get(own.fn) : undefined;
      if (ref !== undefined && isIdentifier(node) && isCallee(node) && !failedIn(component, node) && !isClientCode(regionOf(component, node))) reportAt(work, ss1111, node.parent, ref.name);
      return undefined;
    });
    const { returned } = component.syntax;
    for (const { reads, placed } of component.refs) {
      const outside = reads.length === 0 || returned === undefined ? undefined : placed.find(({ attribute }) => !contains(returned, attribute));
      if (outside !== undefined && !failedIn(component, outside.attribute)) {
        component.syntax.failed.add(outside.element);
        reportForm(
          work,
          outside.attribute,
          "A `ref` on JSX outside the `return` of a live component",
          "The compiler finds what is live by its place in the returned element.",
          `Write the element that has \`${outside.attribute.getText()}\` in the JSX of the \`return\`.`,
        );
      }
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
