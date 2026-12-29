import ss1142 from "../diagnostics/ss1142.ts";
import { findJsxAttribute, isIdentifier, isJsxAttribute, isJsxElement, isJsxExpression, isStringLiteral, type JsxTagged, jsxAttributeName, type Node, optionalPropAt, unwrap } from "../ts/nodes.ts";
import type { Type } from "../ts/queries.ts";
import { sideOf } from "./branches.ts";
import type { Names } from "./captures.ts";
import { readMask } from "./classify.ts";
import { type BindingOrigin, type ComponentWork, liveComponents, reportAt, type Work } from "./index.ts";
import { factOf } from "./load.ts";
import type { Binding, ControlRead, Range } from "./model.ts";

const valueControls: ReadonlySet<string> = new Set(["input", "select", "textarea"]);
const fixedValues: ReadonlySet<string> = new Set(["checkbox", "radio", "button", "submit", "reset", "hidden", "image"]);

export function isControl(tag: string, attribute: string): boolean {
  return attribute === "checked" ? tag === "input" : attribute === "value" && valueControls.has(tag);
}

// The value of a control that some uses of the component do not give.
export function isOptional(work: Work, component: ComponentWork, value: Node): boolean {
  const prop = optionalPropAt(value);
  return prop !== undefined && (work.input.part !== undefined || component.place?.controls.has(prop) === true);
}

// The attribute of the control that the prop of another component ends at, where what it is given may change.
function controlledBy(work: Work, component: ComponentWork, names: Names, { target }: Binding, { value, inRow }: BindingOrigin): string | undefined {
  if ((target.kind !== "pass" && target.kind !== "part") || value === undefined || optionalPropAt(value) !== undefined || !isJsxExpression(value.parent)) return undefined;
  const attribute = value.parent.parent;
  if (!isJsxAttribute(attribute) || (inRow === undefined && readMask(component, names, value) === 0)) return undefined;
  return factOf(work, attribute.parent.parent as JsxTagged)?.controls.get(jsxAttributeName(attribute));
}

// Gives the first values of the states whose control is refused, since their type is what is wrong.
export function checkControls(work: Work, names: Names, types: ReadonlyMap<Node, Type>): ReadonlySet<Node> {
  const refused = new Set<Node>();
  for (const component of liveComponents(work)) {
    for (const [binding, found] of component.syntax.bindingFor) {
      const { target, held } = binding;
      const { value, control } = found;
      const type = value === undefined ? undefined : types.get(value);
      if (type === undefined || held !== undefined) continue;
      const { queries } = work.input;
      let name = controlledBy(work, component, names, binding, found);
      if (name !== undefined && !queries.absent(type)) continue;
      if (control === true && target.kind === "property") {
        const shape = target.optional === true ? queries.givenShape(type) : queries.shape(type);
        if (target.name === "checked" ? shape === "boolean" : shape === "string" || shape === "number") continue;
        name = target.name;
      }
      if (name === undefined) continue;
      reportAt(work, ss1142, value as Node, name, work.input.session.typeToString(type));
      const read = component.states.filter(({ name }) => name === unwrap(value as Node).getText());
      for (const state of read) {
        const initial = component.syntax.initials.get(state);
        if (initial !== undefined) refused.add(initial);
      }
    }
  }
  return refused;
}

export function inputType(opening: JsxTagged): string | undefined {
  const type = findJsxAttribute(opening, "type")?.initializer;
  return type !== undefined && isStringLiteral(type) ? type.text.toLowerCase() : undefined;
}

// A visitor, or a browser that restores the page, can change what this control holds.
function isEditable(component: ComponentWork, binding: Binding): boolean {
  if (binding.target.kind !== "property" || binding.target.name === "checked") return true;
  const element = component.syntax.bindingFor.get(binding)?.element as Node;
  const type = inputType((isJsxElement(element) ? element.openingElement : element) as JsxTagged);
  return type === undefined || !fixedValues.has(type);
}

function readOf(component: ComponentWork, names: Names, binding: Binding): ControlRead | undefined {
  const { element, target, shape } = binding;
  const single = element === -1 || component.elements.find((e) => e.marker === element)?.count === "one";
  if (!single || sideOf(component, element) !== undefined || target.kind !== "property") return undefined;
  const value = unwrap(component.syntax.bindingFor.get(binding)?.value as Node);
  const own = isIdentifier(value) ? names.get(value)?.own : undefined;
  if (own?.kind !== "state" || own.state.origin !== undefined) return undefined;
  return { state: own.state.name, mask: 1 << own.state.bit, element, property: target.name, number: shape === "number" };
}

// What changes inside a `<select>` can add the option its value names.
function contentsMask(component: ComponentWork, select: Range): number {
  const inside = [
    ...component.bindings.map(({ expression, mask }) => ({ ...expression, mask })),
    ...component.conditionals.map(({ site, mask }) => ({ ...site, mask })),
    ...component.projections.map(({ site, mask }) => ({ ...site, mask })),
    ...component.lists.map(({ site, mask }) => ({ ...site, mask })),
  ];
  return inside.filter(({ start, end }) => select.start < start && end < select.end).reduce((all, { mask }) => all | mask, 0);
}

export function findControls(work: Work, names: Names): void {
  for (const component of liveComponents(work)) {
    const reads: ControlRead[] = [];
    const others: Binding[] = [];
    const own = work.input.part === undefined ? component.bindings : component.lists.flatMap(({ bindings }) => bindings);
    for (const binding of own) {
      if (component.syntax.bindingFor.get(binding)?.control !== true || !isEditable(component, binding)) continue;
      const read = readOf(component, names, binding);
      if (read !== undefined && !reads.some(({ state }) => state === read.state)) reads.push(read);
      else others.push(binding);
    }
    let written = others.reduce((all, { mask }) => all | mask, 0);
    for (const [binding, { control, element }] of component.syntax.bindingFor) {
      if (control === true && isJsxElement(element)) binding.mask |= contentsMask(component, { start: element.openingElement.end, end: element.end });
    }
    const ownBit = 1 << (component.states.length + 1);
    if (written !== 0 && component.effects.some(({ mask }) => mask !== 0) && component.states.length < 30) {
      for (const binding of others) binding.mask |= ownBit;
      written = ownBit;
    }
    component.controls = { reads, written };
  }
}
