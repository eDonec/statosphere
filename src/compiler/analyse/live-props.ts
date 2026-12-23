import { readsBuiltContext } from "./shared.ts";
import ss1140 from "../diagnostics/ss1140.ts";
import ss1141 from "../diagnostics/ss1141.ts";
import {
  type ComponentFunction,
  isBindingElement,
  isIdentifier,
  isInterfaceDeclaration,
  isIntersectionTypeNode,
  isJsxAttribute,
  isJsxExpression,
  isJsxSpreadAttribute,
  isLiteralInitialiser,
  isObjectBindingPattern,
  isParenthesizedTypeNode,
  isPropertyAccessExpression,
  isPropertySignatureDeclaration,
  isStringLiteral,
  isTypeAliasDeclaration,
  isTypeLiteralNode,
  isTypeReferenceNode,
  type JsxAttribute,
  type JsxTagged,
  jsxAttributeName,
  jsxTagName,
  type Node,
  type SourceFile,
  typeImports,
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

export interface LiveProp {
  name: string;
  whole: boolean;
  node: Node;
}

function membersOf(tree: SourceFile, type: Node, seen: Set<Node>): Node[] {
  if (seen.has(type)) return [];
  seen.add(type);
  if (isTypeLiteralNode(type)) return [...type.members];
  if (isParenthesizedTypeNode(type)) return membersOf(tree, type.type, seen);
  if (isIntersectionTypeNode(type)) return type.types.flatMap((part) => membersOf(tree, part, seen));
  if (!isTypeReferenceNode(type) || !isIdentifier(type.typeName)) return [];
  const name = type.typeName.text;
  return tree.statements.flatMap((statement) => {
    if (isTypeAliasDeclaration(statement) && statement.name.text === name) return membersOf(tree, statement.type, seen);
    return isInterfaceDeclaration(statement) && statement.name.text === name ? [...statement.members] : [];
  });
}

function propsIn(tree: SourceFile, fn: ComponentFunction): LiveProp[] {
  const names = typeImports(tree, "Live");
  const type = fn.parameters[0]?.type;
  if (names.size === 0 || type === undefined) return [];
  const isLive = (node: Node): boolean => isTypeReferenceNode(node) && isIdentifier(node.typeName) && names.has(node.typeName.text);
  return membersOf(tree, type, new Set()).flatMap((member): LiveProp[] => {
    if (!isPropertySignatureDeclaration(member) || member.type === undefined) return [];
    if (!isIdentifier(member.name) && !isStringLiteral(member.name)) return [];
    let found: Node | undefined;
    walk(member.type, (node) => {
      if (found === undefined && isLive(node)) found = node;
      return found === undefined ? undefined : false;
    });
    return found === undefined ? [] : [{ name: member.name.text, whole: found === member.type, node: found }];
  });
}

export function livePropsOf(tree: SourceFile, fn: ComponentFunction): LiveProp[] {
  return propsIn(tree, fn).filter(({ whole }) => whole);
}

const isLive = ({ origin }: StateVariable): boolean => origin === "live";

function propsRead(work: Work, fn: ComponentFunction): LiveProp[] {
  const pattern = fn.parameters[0]?.name;
  if (pattern === undefined) return [];
  const found = new Map<string, Node>();
  if (isObjectBindingPattern(pattern)) {
    for (const element of pattern.elements) {
      const key = element.propertyName ?? element.name;
      if (element.dotDotDotToken !== undefined || key === undefined || !(isIdentifier(key) || isStringLiteral(key))) refuse(work, element, "A rest element or a computed name in the props of a component that a client-list row starts", "none");
      else found.set(key.text, element);
    }
  } else if (isIdentifier(pattern)) {
    walk(fn, (node) => {
      if (isPropertyAccessExpression(node) && isIdentifier(node.expression) && node.expression.text === pattern.text) found.set(node.name.text, node);
      return undefined;
    });
  }
  return [...found].map(([name, node]) => ({ name, whole: true, node }));
}

export function readLiveProps(work: Work): void {
  const inRow = work.input.part !== undefined;
  for (const component of inRow ? liveComponents(work).filter(({ fn }) => isStarted(work, fn)) : work.components) {
    const [what, whole] = inRow ? ["prop", "a component that a client-list row starts"] : ["live prop", "a component with a live prop"];
    const props = inRow ? propsRead(work, component.fn) : propsIn(work.input.tree, component.fn);
    for (const { whole, node } of props) if (!whole) refuse(work, node, "`Live` inside a larger type of a prop, where it must be the whole type of the prop,", "none");
    if (props.length === 0) continue;
    const parameter = component.fn.parameters[0];
    const pattern = parameter?.name;
    if (parameter === undefined || pattern === undefined) continue;
    if (parameter.initializer !== undefined) refuse(work, parameter.initializer, `A default for the whole props of ${whole}`, "none");
    for (const { name } of props) {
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
        if (rest !== undefined) refuse(work, rest, `A rest element that holds the ${what} \`${name}\``, "none");
        component.receives.push({ state: undefined, fallback: undefined, reads: [] });
        continue;
      }
      if (element.name === undefined || !isIdentifier(element.name)) refuse(work, element, `A pattern in place of the name of the ${what} \`${name}\``, "none");
      if (element.initializer !== undefined && !isLiteralInitialiser(element.initializer)) refuse(work, element.initializer, `A default of the ${what} \`${name}\` that is not a literal`, "none");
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
      if (!isPropertyAccessExpression(parent) || parent.expression !== node) refuse(work, node, `A use of \`${base}\` other than \`${base}.name\` in ${work.input.part === undefined ? "a component with a live prop" : "a component that a client-list row starts"}`, "none");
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
    if (!fact.live.includes(name)) reportAt(work, ss1140, attribute, name, tag);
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
    const { receives, states, handlers, effects, clients, projections, lists, refs, bindings, resources, channels } = component;
    component.passive = receives.length > 0 && states.every(isLive) && [handlers, effects, clients, projections, lists, resources, channels].every(({ length }) => length === 0) && refs.every(({ reads }) => reads.length === 0) && bindings.every(({ target }) => target.kind !== "pass");
  }
}
