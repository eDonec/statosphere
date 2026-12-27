import { isMediaUrl, isUrlAttribute, scriptUrls, spreadProblem } from "../html-tables.ts";
import { isJsxAttribute, isJsxExpression, isJsxSelfClosingElement, isJsxSpreadAttribute, type JsxAttribute, type JsxSpreadAttribute, type JsxTagged, jsxAttributeName, jsxOpenings, jsxTagName, type Node, walk } from "../ts/nodes.ts";
import type { Names } from "./captures.ts";
import { readMask } from "./classify.ts";
import { inputType, isControl } from "./controls.ts";
import { type ComponentWork, contains, liveComponents, rangeOf, refuse, type Work } from "./index.ts";
import { checkBefore, heldBy, type HeldProps, isState, passedTo } from "./live-props.ts";
import type { Binding, BindingTarget, StateVariable } from "./model.ts";
import { literalText } from "./parts.ts";
import { hostNames, insideHead, isHostElement, oneAnswer } from "./tags.ts";

export function refuseHeadSpreads(work: Work): void {
  walk(work.input.tree, (node) => {
    if (!isJsxSpreadAttribute(node)) return undefined;
    const opening = node.parent.parent as JsxTagged;
    if (isHostElement(work.tags, opening) && insideHead(work, opening)) refuse(work, node, "A spread attribute on an entry of `<Head>`, whose name decides what it replaces,");
    return undefined;
  });
}

function targetOf(work: Work, component: ComponentWork, opening: JsxTagged, spread: JsxSpreadAttribute, prop: string): BindingTarget | undefined {
  const lower = prop.toLowerCase();
  const why = passedTo(work, component.fn, prop);
  const problem = (hostNames(work.tags, opening) ?? []).map((tag) => spreadProblem(tag, prop)).find((found) => found !== undefined);
  if (problem !== undefined) refuse(work, spread, `A spread that holds the live prop \`${prop}\` (${problem})${why}`);
  const control = oneAnswer(work, opening, (tag) => isControl(tag, lower), `\`${lower}\` bound to state`);
  if (control === undefined) return undefined;
  const tags = hostNames(work.tags, opening) ?? [];
  if (control && !tags.every((tag) => tag === "input")) refuse(work, spread, `A spread that gives \`<${jsxTagName(opening)}>\` a \`${lower}\` that follows state, which has to be written on the element${why || ","}`);
  if (lower === "value" && inputType(opening) === "file") refuse(work, spread, "`value` bound to state on a file input, which a page may not set,");
  if (control) return { kind: "property", name: lower, optional: true };
  if (scriptUrls.has(lower) && tags.includes("script")) refuse(work, spread, `A spread that gives a \`<script>\` element the live prop \`${prop}\`${why}`);
  if (lower === "srcdoc" || lower === "children") refuse(work, spread, `A spread that holds the live prop \`${prop}\`${why}`);
  if (tags.some((tag) => isUrlAttribute(lower, tag))) return { kind: "url", name: lower, media: tags.every((tag) => isMediaUrl(lower, tag)) };
  return { kind: "attribute", name: prop };
}

function hold(component: ComponentWork, held: HeldProps, element: Node, target: BindingTarget, state: StateVariable, prop: string, reads: number): void {
  const { spread, base } = held;
  const text = /^[A-Za-z_$][\w$]*$/.test(prop) ? `${base}.${prop}` : `${base}[${JSON.stringify(prop)}]`;
  const binding: Binding = { element: -1, target, expression: rangeOf(spread.expression), shape: "general", mask: reads, held: { prop, text, local: state.local as string } };
  component.bindings.push(binding);
  component.syntax.bindingFor.set(binding, { expression: spread, element, reads, value: spread.expression, control: target.kind === "property" });
}

// A spread of the props is one binding for each live prop it holds. Returns the nodes whose types tell the shapes.
export function holdBindings(work: Work, component: ComponentWork): Node[] {
  const { syntax } = component;
  const nodes: Node[] = [];
  for (const { element, reads, pass, held } of syntax.passes) {
    const isExpression = (entry: JsxAttribute): boolean => entry.initializer !== undefined && isJsxExpression(entry.initializer);
    const isAlone = !pass.attributes.some((entry) => entry !== undefined && !isState(entry) && isExpression(entry));
    pass.attributes.forEach((entry, slot) => {
      if (isState(entry)) hold(component, held, element, { kind: "pass", slot, text: undefined }, entry, component.receives.find(({ state }) => state === entry)?.prop ?? "", reads);
      else if (entry !== undefined && isAlone) {
        const binding: Binding = { element: -1, target: { kind: "pass", slot, text: literalText(entry) }, expression: rangeOf(entry), shape: "general", mask: reads };
        component.bindings.push(binding);
        syntax.bindingFor.set(binding, { expression: held.spread, element, reads, value: entry });
      }
    });
  }
  for (const opening of jsxOpenings(component.fn)) {
    if (!isHostElement(work.tags, opening)) continue;
    const { properties } = opening.attributes;
    const element = isJsxSelfClosingElement(opening) ? opening : opening.parent;
    for (const spread of properties) {
      const held = heldBy(component, spread);
      if (held === undefined || held.states.size === 0) continue;
      if (syntax.returned === undefined || !contains(syntax.returned, spread)) refuse(work, spread, "A handler or binding on JSX outside the `return` of a live component");
      if (syntax.bindings.some(({ clientList }) => clientList !== undefined && contains(clientList.row, spread))) refuse(work, spread, `A spread that holds a live prop in a client-list row${passedTo(work, component.fn)}`);
      const later = properties.find((other) => isJsxSpreadAttribute(other) && other.getStart() > spread.getStart());
      if (later !== undefined) refuse(work, later, `A spread after one that holds a live prop, which it could replace${passedTo(work, component.fn) || ","}`);
      for (const [prop, state] of held.states) {
        const same = properties.filter(isJsxAttribute).find((attribute) => jsxAttributeName(attribute).toLowerCase() === prop.toLowerCase());
        if (same !== undefined) checkBefore(work, component, same, [held.spread]);
        const target = same === undefined ? targetOf(work, component, opening, held.spread, prop) : undefined;
        if (target !== undefined) hold(component, held, element, target, state, prop, 1 << state.bit);
      }
      nodes.push(held.spread.expression);
    }
  }
  return nodes;
}

export function checkSpreads(work: Work, names: Names): void {
  for (const component of liveComponents(work)) {
    walk(component.fn, (node) => {
      if (!isJsxSpreadAttribute(node) || !isHostElement(work.tags, node.parent.parent as JsxTagged)) return undefined;
      if (readMask(component, names, node.expression) !== 0) refuse(work, node, "A spread attribute that reads state");
      for (const attribute of (node.parent.parent as JsxTagged).attributes.properties) {
        if (attribute.getStart() > node.getStart()) break;
        const bound = component.syntax.bindings.some(({ expression }) => (expression.parent as Node) === attribute);
        if (isJsxAttribute(attribute) && bound) refuse(work, attribute, "An attribute bound to state before a spread, which could replace it,");
      }
      return undefined;
    });
  }
}
