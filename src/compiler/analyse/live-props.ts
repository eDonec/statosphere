import { readsBuiltContext } from "./shared.ts";
import type { Diagnostic } from "../diagnostics/index.ts";
import ss1141 from "../diagnostics/ss1141.ts";
import {
  type ComponentFunction,
  functionNameOf,
  isBindingElement,
  isIdentifier,
  isJsxAttribute,
  isJsxExpression,
  isJsxSpreadAttribute,
  isLiteralInitialiser,
  isObjectBindingPattern,
  isPropertyAccessExpression,
  isStringLiteral,
  type JsxAttribute,
  type JsxTagged,
  jsxAttributeName,
  jsxTagName,
  type Node,
  walk,
} from "../ts/nodes.ts";
import { assignmentOf, bindingAt, isClientCode, regionOf } from "./classify.ts";
import type { NameInfo, Names } from "./captures.ts";
import { ownNodes } from "./components.ts";
import { type ComponentWork, liveComponents, rangeOf, refuse, reportAt, type Work } from "./index.ts";
import { factOf } from "./load.ts";
import type { StateVariable } from "./model.ts";
import { isStarted, keepsInstance, rowRoot } from "./parts.ts";
import { accessOf } from "./state.ts";

export function livePropsOf(work: Work, fn: ComponentFunction): readonly string[] {
  return [...(givenTo(work, fn)?.keys() ?? [])];
}

const givenTo = (work: Work, fn: ComponentFunction): ReadonlyMap<string, string> | undefined => work.input.followed?.get(functionNameOf(fn) ?? "default");

export function passedTo(work: Work, fn: ComponentFunction, name?: string): string {
  const given = givenTo(work, fn);
  const place = name === undefined ? given?.values().next().value : given?.get(name);
  return place === undefined ? "" : `, to which ${place} passes state,`;
}

// An error in a component that only a parent makes live names that parent, which is often in another file.
export function explainFollowed(work: Work): Diagnostic[] {
  return work.diagnostics.map((diagnostic) => {
    const component = work.components.find(({ fn }) => fn.getStart() <= diagnostic.start && diagnostic.start < fn.end);
    const given = component === undefined || diagnostic.severity !== "error" ? undefined : givenTo(work, component.fn);
    if (component === undefined || given === undefined) return diagnostic;
    const named = component.receives.find(({ state }) => state !== undefined && diagnostic.message.includes(`\`${state.name}\``))?.prop;
    const prop = named ?? (diagnostic.code === "SS1001" ? [...given.keys()][0] : undefined);
    const place = prop === undefined ? undefined : given.get(prop);
    return place === undefined ? diagnostic : { ...diagnostic, message: `${diagnostic.message} The prop \`${prop}\` follows state, because ${place} passes it.` };
  });
}

const isLive = ({ origin }: StateVariable): boolean => origin === "live";

function propsRead(work: Work, fn: ComponentFunction): string[] {
  const pattern = fn.parameters[0]?.name;
  if (pattern === undefined) return [];
  const found = new Set<string>();
  if (isObjectBindingPattern(pattern)) {
    for (const element of pattern.elements) {
      const key = element.propertyName ?? element.name;
      if (element.dotDotDotToken !== undefined || key === undefined || !(isIdentifier(key) || isStringLiteral(key))) refuse(work, element, "A rest element or a computed name in the props of a component that a client-list row starts", "none");
      else found.add(key.text);
    }
  } else if (isIdentifier(pattern)) {
    walk(fn, (node) => {
      if (isPropertyAccessExpression(node) && isIdentifier(node.expression) && node.expression.text === pattern.text) found.add(node.name.text);
      return undefined;
    });
  }
  return [...found];
}

export function readLiveProps(work: Work): void {
  const inRow = work.input.part !== undefined;
  for (const component of inRow ? liveComponents(work).filter(({ fn }) => isStarted(work, fn)) : work.components) {
    const [what, whole] = inRow ? ["prop", "a component that a client-list row starts"] : ["live prop", "a component with a live prop"];
    const props = inRow ? propsRead(work, component.fn) : livePropsOf(work, component.fn);
    if (props.length === 0) continue;
    const parameter = component.fn.parameters[0];
    const pattern = parameter?.name;
    if (parameter === undefined || pattern === undefined) continue;
    if (parameter.initializer !== undefined) refuse(work, parameter.initializer, `A default for the whole props of ${whole}${passedTo(work, component.fn)}`, "none");
    for (const name of props) {
      const given = passedTo(work, component.fn, name);
      const state: StateVariable = {
        name: isIdentifier(pattern) ? `${pattern.text}.${name}` : name,
        origin: "live",
        bit: component.states.length,
        declaration: rangeOf(parameter),
        initialiser: { start: parameter.end, end: parameter.end },
        capture: undefined,
      };
      if (isIdentifier(pattern)) {
        state.local = `$l_${name.replace(/[^\w$]/g, "_")}`;
        component.receives.push({ state, prop: name, fallback: undefined, reads: [] });
        component.states.push(state);
        continue;
      }
      if (!isObjectBindingPattern(pattern)) continue;
      const rest = pattern.elements.find(({ dotDotDotToken }) => dotDotDotToken !== undefined);
      const element = pattern.elements.find((entry) => {
        const key = entry.propertyName ?? entry.name;
        return entry !== rest && key !== undefined && (isIdentifier(key) || isStringLiteral(key)) && key.text === name;
      });
      if (element === undefined) {
        if (rest !== undefined) refuse(work, rest, `A rest element that holds the ${what} \`${name}\`${given}`, "none");
        component.receives.push({ state: undefined, fallback: undefined, reads: [] });
        continue;
      }
      if (element.name === undefined || !isIdentifier(element.name)) refuse(work, element, `A pattern in place of the name of the ${what} \`${name}\`${given}`, "none");
      if (element.initializer !== undefined && !isLiteralInitialiser(element.initializer)) refuse(work, element.initializer, `A default of the ${what} \`${name}\` that is not a literal${given}`, "none");
      state.name = (element.name as { text: string }).text;
      state.declaration = rangeOf(element);
      component.states.push(state);
      component.receives.push({ state, prop: name, fallback: element.initializer === undefined ? undefined : rangeOf(element.initializer), reads: [] });
      component.syntax.own.set(element.getStart(), { kind: "state", state });
    }
  }
}

export function resolveProps(work: Work, names: Map<Node, NameInfo>): void {
  for (const component of liveComponents(work)) {
    const parameter = component.fn.parameters[0];
    if (component.receives.length === 0 || parameter === undefined || !isIdentifier(parameter.name)) continue;
    const base = parameter.name.text;
    ownNodes(component.fn, (node) => {
      const info = names.get(node);
      if (info?.declaration?.start !== parameter.getStart() || node === parameter.name) return undefined;
      const { parent } = node;
      if (!isPropertyAccessExpression(parent) || parent.expression !== node) refuse(work, node, `A use of \`${base}\` other than \`${base}.name\` in ${work.input.part === undefined ? "a component with a live prop" : "a component that a client-list row starts"}${passedTo(work, component.fn)}`, "none");
      const state = component.states.find((found) => isLive(found) && found.name === `${base}.${parent.name.text}`);
      if (state === undefined) return undefined;
      names.set(node, { ...info, class: "own", own: { kind: "state", state } });
      component.receives.find((entry) => entry.state === state)?.reads.push(rangeOf(parent));
      return undefined;
    });
  }
}

export function checkLiveProps(work: Work, names: Names): void {
  for (const component of liveComponents(work)) {
    ownNodes(component.fn, (node) => {
      const own = names.get(node)?.own;
      if (own?.kind !== "state" || !isLive(own.state)) return undefined;
      const assignment = assignmentOf(accessOf(node, own.state));
      if (assignment !== undefined) reportAt(work, ss1141, assignment, own.state.name);
      return undefined;
    });
  }
}

export interface PassSyntax {
  attributes: readonly (JsxAttribute | undefined)[];
}

export function passOf(work: Work, opening: JsxTagged, reads: (attribute: JsxAttribute) => boolean): PassSyntax | undefined {
  const attributes = opening.attributes.properties.filter(isJsxAttribute);
  const reading = attributes.filter(reads);
  const [first] = reading;
  if (first === undefined) return undefined;
  const tag = jsxTagName(opening);
  const held = reading.find((attribute) => ["key", "load"].includes(jsxAttributeName(attribute)));
  if (held !== undefined) refuse(work, held, `State read in the \`${jsxAttributeName(held)}\` attribute, which only the build evaluates,`, "none");
  const fact = factOf(work, opening);
  if (fact === undefined) refuse(work, first, `State passed to \`<${tag}>\`, a tag whose component the compiler cannot find,`, "none");
  const spread = opening.attributes.properties.find(isJsxSpreadAttribute);
  if (spread !== undefined) refuse(work, spread, "A spread beside a prop that follows state", "none");
  for (const attribute of reading) {
    const name = jsxAttributeName(attribute);
    if (!fact.live.includes(name)) refuse(work, attribute, `State that reaches the prop \`${name}\` of \`<${tag}>\` by a way the compiler does not follow`, "none");
  }
  return { attributes: fact.live.map((name) => attributes.find((attribute) => jsxAttributeName(attribute) === name)) };
}

export function valueOfAttribute(attribute: JsxAttribute): Node | undefined {
  const value = attribute.initializer;
  return value !== undefined && isJsxExpression(value) ? value.expression : value;
}

export function keepLiveProps(work: Work, names: Names): void {
  if (work.input.part !== undefined) return;
  for (const component of liveComponents(work)) {
    const live = component.states.filter(isLive);
    if (live.length === 0) continue;
    const others = ~live.reduce((all, { bit }) => all | (1 << bit), 0);
    const early = (id: Node): boolean => {
      const region = regionOf(component, id);
      if (region.kind !== "jsx") return isClientCode(region);
      for (let outer: Node = region.expression.parent; outer !== component.fn; outer = outer.parent) {
        if (component.syntax.bindings.some(({ expression, branch, reads }) => expression === outer && branch !== undefined && (reads & others) !== 0)) return true;
      }
      const found = bindingAt(component, region.expression, id);
      return found !== undefined && (found.list !== undefined || found.clientList !== undefined || found.inRow !== undefined || found.control === true || (found.reads & others) !== 0);
    };
    let kept = 0;
    ownNodes(component.fn, (node) => {
      const own = names.get(node)?.own;
      if (own === undefined || !early(node)) return undefined;
      if (own.kind === "state") kept |= 1 << own.state.bit;
      if (own.kind === "derived") kept |= own.derived.mask;
      if (own.kind === "function") kept |= own.fn.reads;
      return undefined;
    });
    for (const [binding, { control }] of component.syntax.bindingFor) if (control === true) kept |= binding.mask;
    for (const state of live) {
      if ((kept & (1 << state.bit)) === 0) continue;
      const at = nameOf(component, names, state);
      if (at === undefined) continue;
      state.initialiser = rangeOf(at);
      component.syntax.initials.set(state, at);
    }
  }
}

function nameOf(component: ComponentWork, names: Names, state: StateVariable): Node | undefined {
  let found: Node | undefined;
  if (state.local === undefined) {
    walk(component.fn.parameters[0] as Node, (node) => {
      if (isBindingElement(node) && node.getStart() === state.declaration.start) found = node.name;
      return undefined;
    });
    return found;
  }
  ownNodes(component.fn, (node) => {
    const own = names.get(node)?.own;
    if (found === undefined && own?.kind === "state" && own.state === state) found = node.parent;
    return undefined;
  });
  return found;
}

export function setPassive(work: Work): void {
  for (const component of liveComponents(work)) {
    component.inRows = (keepsInstance(component.fn) || component.channels.length > 0) && !("what" in rowRoot(component.fn)) && !readsBuiltContext(work, component.fn);
    const { receives, states, handlers, effects, clients, projections, lists, refs, resources, channels } = component;
    component.passive = receives.length > 0 && states.every(isLive) && [handlers, effects, clients, projections, lists, resources, channels].every(({ length }) => length === 0) && refs.every(({ reads }) => reads.length === 0);
  }
}
