import ss1142 from "../diagnostics/ss1142.ts";
import { findJsxAttribute, isHostTag, isIdentifier, isJsxAttribute, isJsxElement, isJsxSpreadAttribute, isStringLiteral, type JsxTagged, jsxAttributeName, jsxOpenings, jsxTagName, type Node, optionalPropAt, unwrap } from "../ts/nodes.ts";
import type { Type } from "../ts/queries.ts";
import { sideOf } from "./branches.ts";
import type { Names } from "./captures.ts";
import { type ComponentWork, liveComponents, reportAt, type Work } from "./index.ts";
import { factOf } from "./load.ts";
import type { Binding, ControlRead, Handler, Meeting, Range } from "./model.ts";
import { listsIn } from "./rows.ts";
import { emptyStart, rowsAround } from "./starts.ts";
import { isHostElement } from "./tags.ts";
import { ownBitOf, writesUnarrived } from "./unarrived.ts";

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

// Gives the first values of the states whose control is refused, since their type is what is wrong.
export function checkControls(work: Work, types: ReadonlyMap<Node, Type>): ReadonlySet<Node> {
  const refused = new Set<Node>();
  for (const component of liveComponents(work)) {
    for (const [{ target, held }, { value, control }] of component.syntax.bindingFor) {
      const type = value === undefined ? undefined : types.get(value);
      if (type === undefined || held !== undefined) continue;
      const { queries } = work.input;
      if (control !== true || target.kind !== "property") continue;
      const shape = target.optional === true ? queries.givenShape(type) : queries.shape(type);
      if (target.name === "checked" ? shape === "boolean" : shape === "string" || shape === "number") continue;
      const read = component.states.filter(({ name }) => name === unwrap(value as Node).getText());
      const prop = component.receives.find(({ state }) => state !== undefined && read.includes(state))?.prop;
      reportAt(work, ss1142, value as Node, target.name, work.input.session.typeToString(type), ...(prop === undefined ? [] : [prop]));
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

const openingOf = (element: Node): JsxTagged => (isJsxElement(element) ? element.openingElement : element) as JsxTagged;

// What a visitor can do to it, as far as the tag says it.
export function editsOf(opening: JsxTagged): { radio: boolean; typed: boolean } {
  const type = inputType(opening);
  const isSelect = isHostTag(opening) && jsxTagName(opening) === "select";
  return { radio: !isSelect && (type ?? "radio") === "radio", typed: !isSelect && !pickedValues.test(type ?? "text") && !fixedValues.has(type ?? "text") };
}

const mayBeRadio = (element: Node, { target }: Binding): boolean => target.kind === "property" && target.name === "checked" && (inputType(openingOf(element)) ?? "radio") === "radio";

const pickedValues = /^(?:range|color|date|time|month|week)/;

function mayBeTyped(element: Node, { target }: Binding, handlers: readonly Handler[]): boolean {
  if (target.kind !== "property" || target.name !== "value" || handlers.some(({ event }) => event !== "change")) return false;
  return editsOf(openingOf(element)).typed;
}

// A visitor, or a browser that restores the page, can change what this control holds.
function isEditable(component: ComponentWork, binding: Binding): boolean {
  if (binding.target.kind !== "property" || binding.target.name === "checked") return true;
  const element = component.syntax.bindingFor.get(binding)?.element as Node;
  const type = inputType(openingOf(element));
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

// Each written control with the handlers on it that take what a visitor did.
function meetingsOf(component: ComponentWork, bindings: readonly Binding[]): Meeting[] {
  const { bindingFor, handlerFor, direct } = component.syntax;
  return bindings.flatMap((binding) => {
    const element = bindingFor.get(binding)?.element;
    const handlers = component.handlers.filter((handler) => (handler.event === "input" || handler.event === "change") && handlerFor.get(handler)?.element === element);
    if (handlers.length === 0) return [];
    for (const handler of handlers) {
      if (handler.list !== undefined || component.row) continue;
      direct.add(handler);
      handler.delegated = false;
    }
    const radio = mayBeRadio(element as Node, binding);
    return [{ binding, radio, waits: radio || mayBeTyped(element as Node, binding, handlers), handlers: handlers.sort((one, other) => Number(one.event === "change") - Number(other.event === "change")) }];
  });
}

// Nothing can have reached a control in a row that the build did not render.
export function isRendered(work: Work, component: Pick<ComponentWork, "fn" | "filled">, element: Node): boolean {
  if (work.input.part !== undefined) return component.filled;
  const startOf = emptyStart(work.input.tree, component.fn);
  return !rowsAround(component.fn, element).some((source) => {
    const start = startOf(source);
    if (typeof start === "boolean") return start;
    const fact = work.input.facts?.get(start.specifier)?.get(start.name);
    return fact?.kind === "store" && fact.empty.includes(start.field);
  });
}

function wakesOf(work: Work, component: ComponentWork): { marker: number; shown: boolean }[] {
  const given = new Set([...component.gives.map(({ element }) => element), ...component.bindings.filter(({ target }) => target.kind === "pass").map(({ element }) => element), ...listsIn(component).flatMap(({ bindings }) => bindings).filter(({ target }) => target.kind === "pass").map(({ element }) => element)]);
  if (given.size === 0) return [];
  const { marked } = component.syntax;
  const { rootElement } = component.syntax;
  const root = rootElement && openingOf(rootElement);
  return jsxOpenings(component.fn).flatMap((opening) => {
    const heard = isHostElement(work.tags, opening) ? [] : (factOf(work, opening)?.heard ?? []);
    const isGiven = heard.includes("") || (heard.length > 0 && opening.attributes.properties.some((property) => isJsxSpreadAttribute(property) || (isJsxAttribute(property) && heard.includes(jsxAttributeName(property)))));
    if (!isGiven) return [];
    const { parent } = opening;
    const marker = marked.get(isJsxElement(parent) && parent.openingElement === opening ? parent : opening) ?? (opening === root ? -1 : undefined);
    return marker !== undefined && given.has(marker) ? [{ marker, shown: isRendered(work, component, opening) }] : [];
  });
}

export function findControls(work: Work, names: Names): void {
  for (const component of liveComponents(work)) {
    const reads: ControlRead[] = [];
    const others: Binding[] = [];
    const own = work.input.part === undefined ? component.bindings : component.lists.flatMap(({ bindings }) => bindings);
    const inLists = work.input.part === undefined ? listsIn(component).flatMap(({ bindings }) => bindings).filter((binding) => component.syntax.bindingFor.get(binding)?.control === true && isEditable(component, binding)) : [];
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
    const meets = !component.heard.met ? [] : meetingsOf(component, [...others, ...inLists]).filter(({ binding }) => isRendered(work, component, component.syntax.bindingFor.get(binding)?.element as Node));
    const ownBit = ownBitOf(component);
    if (written !== 0 && ownBit !== 0 && (component.effects.some(({ mask }) => mask !== 0) || writesUnarrived(component, written, others))) {
      for (const binding of others) binding.mask |= ownBit;
      written = ownBit;
    }
    const wakes = wakesOf(work, component);
    const markersOf = (found: typeof wakes): number[] => [...new Set(found.map(({ marker }) => marker))].sort((a, b) => a - b);
    component.controls = { reads, written, meets, wakes: markersOf(wakes), shown: markersOf(wakes.filter(({ shown }) => shown)) };
  }
}
