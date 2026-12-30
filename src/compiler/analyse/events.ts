import ss1200 from "../diagnostics/ss1200.ts";
import { bubblingEvents, firedEvents, passiveEvents } from "../html-tables.ts";
import {
  slotUses,
  runeOf,
  sourceName,
  type ArrowFunction,
  attributeValue,
  declarationAround,
  type Expression,
  type FunctionExpression,
  functionIn,
  entryOf,
  providedContext,
  isObjectLiteralExpression,
  findJsxAttribute,
  mayBeFunction,
  mayBeUntold,
  propsBase,
  handlerAt,
  type Identifier,
  identifiersIn,
  isArrowFunction,
  isBlock,
  isCallExpression,
  isExpressionStatement,
  isFunctionDeclaration,
  isFunctionExpression,
  isFunctionLikeDeclaration,
  isIdentifier,
  isJsxAttribute,
  isJsxSelfClosingElement,
  isJsxSpreadAttribute,
  isLiteralInitialiser,
  isHandlerName,
  isStringLiteral,
  isParameterDeclaration,
  isImportDeclaration,
  isPropertyAccessExpression,
  isReturnStatement,
  isVariableDeclaration,
  isVariableStatement,
  jsxOpenings,
  unwrapAll,
  type JsxAttribute,
  type JsxTagged,
  jsxAttributeName,
  jsxTagName,
  holdsFunctions,
  membersNamed,
  propAt,
  moduleConstants,
  type Node,
  NodeFlags,
  readsThis,
  SyntaxKind,
  unwrap,
  walk,
} from "../ts/nodes.ts";
import type { Type } from "../ts/queries.ts";
import ss1131 from "../diagnostics/ss1131.ts";
import { identifiersBound, type Names } from "./captures.ts";
import { assignmentOf, changesState, pushedName, readMask } from "./classify.ts";
import { isFunctionLike, ownNodes } from "./components.ts";
import { attempt, type ComponentWork, contains, type HandlerOrigin, type HostElement, isWithin, liveComponents, rangeOf, refuse, reportAt, reportForm, type TakenWork, type Work } from "./index.ts";
import { readsFailed } from "./failed.ts";
import { checkBefore, givenIn, givenTo, heldBy, isGeneric, isGiven, isGotIn, isWrittenIn, ownOf, refuseUnknownTag } from "./live-props.ts";
import { factOf } from "./load.ts";
import type { Given, GivenMember, Handler, HandlerMember, Range } from "./model.ts";
import { loadingMask, refreshOf } from "./resource.ts";
import { namedRun, ownRun } from "./runs.ts";
import { isHostElement, oneAnswer } from "./tags.ts";

const stopping: ReadonlySet<string> = new Set(["stopPropagation", "stopImmediatePropagation"]);
const pointerCaptureEvents: ReadonlySet<string> = new Set(["gotpointercapture", "lostpointercapture"]);

function firedTest(event: string, tag: string): readonly string[] | false {
  const fired = firedEvents.get(event);
  return fired?.elements.has(tag) === true && fired.test;
}

export function spliceable(fn: ArrowFunction | FunctionExpression, except?: Node): boolean {
  if (!isArrowFunction(fn)) return false;
  if (fn.modifiers?.some((modifier) => modifier.kind === SyntaxKind.AsyncKeyword)) return false;
  const body = fn.body;
  if (!isBlock(body)) return true;
  let found = false;
  walk(body, (node) => {
    if (found || node === except) return false;
    if (isReturnStatement(node) || isFunctionDeclaration(node)) found = true;
    else if (isVariableStatement(node) && (node.declarationList.flags & (NodeFlags.Let | NodeFlags.Const)) === 0) found = true;
    if (node !== body && isFunctionLike(node)) return false;
    return undefined;
  });
  return !found;
}

function eventOf(attribute: string): { event: string; capture: boolean } {
  const lower = attribute.slice(2).toLowerCase();
  if (lower.endsWith("capture") && !pointerCaptureEvents.has(lower)) return { event: lower.slice(0, -"capture".length), capture: true };
  return { event: lower, capture: false };
}

function eventUse(fn: ArrowFunction | FunctionExpression, parameter: string): { escapes: boolean; currentTargets: Range[] } {
  let escapes = false;
  const currentTargets: Range[] = [];
  for (const id of identifiersIn(fn.body)) {
    if (id.text !== parameter) continue;
    const member = id.parent;
    if (!isPropertyAccessExpression(member) || member.expression !== id || stopping.has(member.name.text)) escapes = true;
    else if (member.name.text === "currentTarget") currentTargets.push(rangeOf(member));
  }
  return { escapes, currentTargets };
}

function eventName(fn: { readonly parameters: readonly { readonly name: Node }[] }): Node | undefined {
  return fn.parameters.map(({ name }) => name).find((name) => !isIdentifier(name) || name.text !== "this");
}

function mayPreventDefault(fn: Node): boolean {
  if (!isFunctionLikeDeclaration(fn) || fn.body === undefined) return true;
  const event = eventName(fn);
  if (event !== undefined && !isIdentifier(event)) return true;
  return [...identifiersIn(fn.body)].some((id) => {
    if (id.text === "arguments") return true;
    if (id.text !== event?.text) return false;
    const member = id.parent;
    if (!isPropertyAccessExpression(member) || member.expression !== id) return true;
    return member.name.text === "preventDefault" || (member.name.text === "returnValue" && assignmentOf(member) !== undefined);
  });
}

// A function under another name could be one the build calls, so only an `on*` prop takes a handler.
function refuseOtherNames(work: Work, component: ComponentWork, names: Names): void {
  ownNodes(component.fn, (node) => {
    if (!isJsxAttribute(node) || isHostElement(work.tags, node.parent.parent as JsxTagged) || isGiven(work, component, node)) return undefined;
    const given = attributeValue(node);
    const value = given === undefined ? undefined : unwrap(given);
    const own = value !== undefined && isIdentifier(value) ? names.get(value)?.own : undefined;
    if (own?.kind === "function" && own.fn.client) {
      const name = jsxAttributeName(node);
      if (pushedName(work, component, names, node) !== undefined) return undefined;
      const opening = node.parent.parent as JsxTagged;
      if (factOf(work, opening)?.calls.includes(name) === true && changesState(component, names, own.fn.fn)) {
        attempt(() => refuseChanges(work, given as Node, name, jsxTagName(opening)));
        return undefined;
      }
      reportForm(
        work,
        node,
        `A client function passed as \`${name}\`, a prop whose name does not start with \`on\`,`,
        "The build may call a function under any other name, and this one runs in the browser only.",
        `Rename the prop to \`on${name[0]?.toUpperCase()}${name.slice(1)}\`, here and in \`${jsxTagName(node.parent.parent as JsxTagged)}\`.`,
      );
    }
    return undefined;
  });
}

const isConst = (declaration: Node): boolean => (declaration.parent.flags & NodeFlags.Const) !== 0;

// Whether the build knows what the conditions around a handler give: they read props and constants alone, and call no handler.
function isSettled(work: Work, names: Names, attribute: JsxAttribute, value: Node): boolean {
  const { functions } = givenIn(work, attribute);
  const isKnown = (id: Identifier): boolean => {
    if (id.text === "undefined") return true;
    if (names.get(id)?.class === "row" || ![undefined, "given"].includes(names.get(id)?.own?.kind)) return false;
    const found = declarationAround(id);
    if (found !== undefined) return isParameterDeclaration(found) || (isVariableDeclaration(found) && isConst(found));
    const constant = moduleConstants(work.input.tree).find(({ name }) => name === id.text);
    return constant !== undefined && isConst(constant.declaration) && isLiteralInitialiser(constant.value);
  };
  let settled = identifiersIn(value).every((id) => functions.some((found) => contains(found, id)) || isKnown(id));
  walk(value, (node) => {
    if (functions.includes(node)) return false;
    if (!isCallExpression(node)) return undefined;
    const callee = node.expression;
    if (handlerAt(callee) !== undefined || (isPropertyAccessExpression(callee) && handlerAt(callee.expression) !== undefined)) settled = false;
    return undefined;
  });
  return settled;
}

function refuseChanges(work: Work, value: Node, prop: string, tag: string): never {
  refuse(
    work,
    value,
    `A function that changes state, given as \`${prop}\` to \`<${tag}>\`,`,
    `The build calls \`${prop}\` too, to write the first HTML, and has no state to change.`,
    `Give it under a name for an event, \`on${prop.charAt(0).toUpperCase()}${prop.slice(1)}\`, which only the browser calls.`,
  );
}

// The build calls a function under another name than `on*` as well, to write the first HTML.
function checkFunction(work: Work, component: ComponentWork, names: Names, attribute: JsxAttribute, value: Node): void {
  const opening = attribute.parent.parent as JsxTagged;
  const [tag, prop] = [jsxTagName(opening), jsxAttributeName(attribute)];
  const inner = unwrap(value);
  const own = isIdentifier(inner) ? names.get(inner)?.own : undefined;
  const body = own?.kind === "function" ? own.fn.fn : value;
  if (changesState(component, names, body)) refuseChanges(work, value, prop, tag);
  const load = findJsxAttribute(opening, "load");
  const strategy = load === undefined ? undefined : attributeValue(load);
  if (strategy !== undefined && isStringLiteral(strategy) && strategy.text === "eager") {
    refuse(
      work,
      load as Node,
      `\`load="eager"\` on \`<${tag}>\`, which is given the function \`${prop}\`,`,
      "It would start before the component that gives the function, and have nothing to call.",
      `Leave \`load\` out: \`${tag}\` then starts right after the component around it.`,
    );
  }
}

export interface Unfollowed {
  node: Node;
  opening: JsxTagged;
  // The prop that it is given as, or those that client code may read of what is spread.
  props: readonly string[];
  spread: boolean;
}

// What a component whose client code may call it is given, and the compiler does not know for a function or for something else.
export function unfollowedIn(work: Work): Unfollowed[] {
  if (work.input.part !== undefined) return [];
  return jsxOpenings(work.input.tree).flatMap((opening) => {
    const context = providedContext(opening);
    if (context !== undefined) return unfollowedFields(work, opening, context);
    const asked = isHostElement(work.tags, opening) ? [] : (factOf(work, opening)?.asked ?? []).filter((prop) => isGotIn(work, opening, prop));
    if (asked.length === 0 || isWrittenIn(work, opening)) return [];
    const { properties } = opening.attributes;
    return properties.flatMap((attribute, index): Unfollowed[] => {
      if (isJsxSpreadAttribute(attribute)) {
        const later = properties.slice(index).filter(isJsxAttribute).map(jsxAttributeName);
        return propsBase(attribute.expression) !== undefined ? [] : [{ node: attribute.expression, opening, props: asked.filter((prop) => !later.includes(prop)), spread: true }];
      }
      const prop = isJsxAttribute(attribute) ? jsxAttributeName(attribute) : "";
      if (!isJsxAttribute(attribute) || !asked.includes(prop)) return [];
      return functionIn(attributeValue(attribute), work.functions).rest.filter((node) => mayBeFunction(node) && !work.callable.has(node.getStart())).map((node) => ({ node, opening, props: [prop], spread: false }));
    });
  });
}

// The values given to a prop that client code may read, where their form does not say that JSON can hold them.
export function toldBy(work: Work): Node[] {
  if (work.input.part !== undefined) return [];
  return jsxOpenings(work.input.tree).flatMap((opening) => {
    const asked = isHostElement(work.tags, opening) ? [] : (factOf(work, opening)?.asked ?? []);
    return opening.attributes.properties.filter(isJsxAttribute).flatMap((attribute) => {
      const value = attributeValue(attribute);
      return value === undefined || !asked.includes(jsxAttributeName(attribute)) || !mayBeUntold(value) ? [] : [value];
    });
  });
}

export function noteUntold(work: Work, types: ReadonlyMap<Node, Type>, values: readonly Node[]): void {
  const { queries, session } = work.input;
  const found = values.filter((value) => {
    const type = types.get(value);
    return type !== undefined && queries.serialisable(type, true) !== "yes" && !queries.mayCall(type);
  });
  const declared = session.declared(found as Expression[]);
  queries.prime(declared.filter((one) => one !== undefined));
  work.untold = found.filter((value, index) => {
    const place = declared[index];
    return isGeneric(work, value) || (place !== undefined && queries.open(place));
  }).map((value) => value.getStart());
}

export const givenInRows = (work: Work): number[] =>
  jsxOpenings(work.input.tree).filter((opening) => isWrittenIn(work, opening)).flatMap(({ attributes }) => attributes.properties.filter(isJsxAttribute)
    .filter((attribute) => !isHandlerName(jsxAttributeName(attribute)) && functionIn(attributeValue(attribute), work.functions).written)
    .map((attribute) => attribute.getStart()));

// Functions that the build gives beside state which does not make the browser call them.
export const keptByBuild = (work: Work): number[] =>
  jsxOpenings(work.input.tree).filter((opening) => (factOf(work, opening)?.asked.length ?? 0) > 0 && !isWrittenIn(work, opening)).flatMap((opening) => opening.attributes.properties.filter(isJsxAttribute)
    .filter((attribute) => {
      const [name, { written, rest }] = [jsxAttributeName(attribute), functionIn(attributeValue(attribute), work.functions)];
      return factOf(work, opening)?.asked.includes(name) === true && !isGotIn(work, opening, name) && (written || rest.some(mayBeFunction));
    })
    .map((attribute) => attribute.getStart()));

// Whether it is an object that the component is given in a prop, or a member of one.
function ownObject(node: Node, spread: boolean): boolean {
  const inner = unwrapAll(node);
  return spread ? propAt(inner) !== undefined : isPropertyAccessExpression(inner) && propAt(inner.expression) !== undefined;
}

// Where a use gives a component an object that holds a function, which the render can then name.
export const objectsGiven = (work: Work): number[] =>
  jsxOpenings(work.input.tree).filter((opening) => !isHostElement(work.tags, opening) && providedContext(opening) === undefined)
    .flatMap(({ attributes }) => attributes.properties.filter(isJsxAttribute).map(attributeValue))
    .flatMap((value) => (value !== undefined && holdsFunctions(value) ? [value.getStart()] : []));

function membersOf(work: Work, value: Node | undefined, opening: JsxTagged, prop: string): GivenMember[] {
  return functionIn(value, work.functions).functions.flatMap((node) => {
    const named = membersNamed(node);
    if (named.length === 0) return [];
    const outer = topLevelAround(node);
    const names = named.filter(({ base }) => !identifiersIn(outer).some((id) => id.text === base && declarationAround(id) !== undefined));
    return names.length === 0 ? [] : [{ range: rangeOf(node), prop, tag: jsxTagName(opening), names }];
  });
}

export function membersInHandlers(work: Work): HandlerMember[] {
  const { tree } = work.input;
  const handlers = jsxOpenings(tree).flatMap((opening) => opening.attributes.properties.filter(isJsxAttribute).filter((attribute) => isHandlerName(jsxAttributeName(attribute))).map((attribute) => ({ opening, attribute, value: attributeValue(attribute) })));
  const found = handlers.flatMap(({ opening, attribute, value }) =>
    (value === undefined ? [] : identifiersIn(value)).flatMap((id) => {
      let node: Node = id;
      while (isPropertyAccessExpression(node.parent) && node.parent.expression === node) node = node.parent;
      return membersOf(work, node, opening, jsxAttributeName(attribute)).map((member) => ({ ...member, text: node.getText(), isGiven: functionIn(value, work.functions).functions.some((one) => one.getStart() === node.getStart() && one.end === node.end) }));
    }));
  if (found.length === 0) return found;
  // The build loads an import only for what it reads itself, and a module that only a handler needs may not run there.
  const inHandler = (id: Node): boolean => handlers.some(({ value }) => value !== undefined && contains(value, id));
  const read = new Set(identifiersIn(tree).filter((id) => !inHandler(id)).map(({ text }) => text));
  const loaded = new Set(tree.statements.filter(isImportDeclaration).filter((statement) => !work.module.clientOnlyImports.some(({ start }) => start === statement.getStart()))
    .map(identifiersBound).filter((names) => names.some((name) => read.has(name))).flat());
  const imported = new Set(tree.statements.filter(isImportDeclaration).flatMap(identifiersBound));
  // A module that asks where it runs may have a function for the build alone.
  const asks = /\btypeof\s+(window|document)\b/.test(tree.text);
  return found.filter(({ names }) => names.every(({ base }) => (imported.has(base) ? loaded.has(base) : !asks)));
}

export function membersGiven(work: Work): GivenMember[] {
  return jsxOpenings(work.input.tree).flatMap((opening) => {
    if (isHostElement(work.tags, opening)) return [];
    const context = providedContext(opening);
    if (context === undefined) {
      return opening.attributes.properties.filter(isJsxAttribute).filter((attribute) => !isHandlerName(jsxAttributeName(attribute)) && isGotIn(work, opening, jsxAttributeName(attribute)))
        .flatMap((attribute) => membersOf(work, attributeValue(attribute), opening, jsxAttributeName(attribute)));
    }
    const attribute = findJsxAttribute(opening, "value");
    const given = attribute === undefined ? undefined : attributeValue(attribute);
    const value = given === undefined ? undefined : unwrapAll(given);
    if (value === undefined || !isObjectLiteralExpression(value)) return [];
    return value.properties.map(entryOf).flatMap((entry) => (entry === undefined || !isIdentifier(entry.name) || !isGotIn(work, opening, entry.name.text) ? [] : membersOf(work, entry.value, opening, entry.name.text)));
  });
}

function topLevelAround(node: Node): Node {
  let outer = node;
  while (outer.parent.kind !== SyntaxKind.SourceFile) outer = outer.parent;
  return outer;
}

function unfollowedFields(work: Work, opening: JsxTagged, context: Node): Unfollowed[] {
  const fact = work.shared.get(context.getText());
  const asked = fact?.kind === "context" ? fact.moves?.asked : undefined;
  const attribute = findJsxAttribute(opening, "value");
  const given = attribute === undefined ? undefined : attributeValue(attribute);
  const value = given === undefined ? undefined : unwrapAll(given);
  if (asked === undefined || value === undefined || !isObjectLiteralExpression(value)) return [];
  return value.properties.map(entryOf).flatMap((entry) => {
    if (entry === undefined || !isIdentifier(entry.name) || !asked.has(entry.name.text) || !isGotIn(work, opening, entry.name.text)) return [];
    const { text } = entry.name;
    return functionIn(entry.value, work.functions).rest.filter(mayBeFunction).map((node) => ({ node, opening, props: [text], spread: false }));
  });
}

// Whether the browser may work the function out itself: the component has nothing to call before a push, and the value is no constant of a component.
function isFindable(work: Work, { node, opening, props }: Unfollowed): boolean {
  if (providedContext(opening) !== undefined) return false;
  const local = localOf(node);
  if (props.some((prop) => factOf(work, opening)?.runs.some(([name]) => name === prop) !== false)) return false;
  return local === undefined;
}

// The browser reads the field of a context where the function is called.
function isOfContext({ node, opening }: Unfollowed): boolean {
  const local = providedContext(opening) === undefined ? localOf(node) : undefined;
  return local !== undefined && isVariableDeclaration(local) && local.initializer !== undefined && runeOf(unwrapAll(local.initializer)) === "$use";
}

// The declaration in a function that the value takes its name from.
function localOf(node: Node): Node | undefined {
  let base = unwrapAll(node);
  while (isPropertyAccessExpression(base)) base = unwrapAll(base.expression);
  return isIdentifier(base) ? declarationAround(base) : undefined;
}

export function refuseUnfollowed(work: Work, types: ReadonlyMap<Node, Type>, found: readonly Unfollowed[]): void {
  const { queries, session, tree } = work.input;
  const isLoose = ({ node, spread }: Unfollowed): boolean => {
    const type = types.get(node);
    return !spread && type !== undefined && queries.loose(type);
  };
  work.loose = [];
  const loose = found.filter(isLoose).map(({ node }) => node);
  const declared = session.declared(loose as Expression[]);
  queries.prime(declared.filter((one) => one !== undefined));
  for (const use of found) {
    const { node, opening, props, spread } = use;
    const type = isLoose(use) ? declared[loose.indexOf(node)] : types.get(node);
    const prop = type === undefined ? undefined : spread ? props.find((name) => queries.mayCall(type, name)) : queries.mayCall(type) ? props[0] : undefined;
    if (prop === undefined) continue;
    if (type !== undefined && !spread && ((queries.mustCall(type) && isFindable(work, use)) || (queries.callable(type) && isOfContext(use)))) {
      work.callable.add(node.getStart());
      continue;
    }
    const text = tree.text.slice(node.getStart(), node.end);
    const own = ownObject(node, spread);
    const may = props.filter((name) => type !== undefined && (!spread || queries.mayCall(type, name)));
    if (type !== undefined && (spread || own) && !may.some((name) => queries.mustCall(type, spread ? name : undefined))) {
      const base = unwrapAll(spread ? node : (node as Node & { expression: Node }).expression);
      work.loose = [...work.loose, { range: rangeOf(node), props: may, tag: jsxTagName(opening), spread, base: tree.text.slice(base.getStart(), base.end), own }];
      continue;
    }
    // What changes the value as the module loads says more than that it is not found.
    if (work.diagnostics.some((one) => one.code === "SS1134" && one.file === work.input.file && isWithin(rangeOf(node), one))) continue;
    reportAt(work, ss1131, node, spread ? `...${text}` : text, "", prop, undefined, undefined, jsxTagName(opening), "function");
  }
}

export function findGiven(work: Work, names: Names): void {
  for (const component of liveComponents(work)) {
    const { gives, syntax } = component;
    const followed = givenTo(work, component.fn);
    const isFollowed = (prop: string): boolean => followed?.get(prop)?.handler === true;
    const add = (opening: JsxTagged, given: Given): void => {
      const element = isJsxSelfClosingElement(opening) ? opening : opening.parent;
      gives.push(given);
      syntax.givenFor.set(given, element);
    };
    refuseOtherNames(work, component, names);
    for (const { attribute, value } of syntax.gives) attempt(() => {
      const opening = attribute.parent.parent as JsxTagged;
      const prop = jsxAttributeName(attribute);
      const fact = factOf(work, opening);
      if (fact?.handlers.includes(prop) !== true) {
        if (!givenIn(work, attribute).written && (fact !== undefined || !givenIn(work, attribute).props.some(isFollowed))) return;
        const tag = jsxTagName(opening);
        if (fact === undefined) refuseUnknownTag(work, attribute, opening, "A handler passed to");
        if (fact?.picks?.includes(prop) === false) return;
        const slot = slotUses.get(opening);
        if (slot !== undefined) {
          refuse(
            work,
            attribute,
            `\`${prop}\` on \`<${tag}>\`, which is given a component that does not take it,`,
            "The handler is put on the element by the component that writes it.",
            `Let the component that is given as \`${slot.prop ?? "of"}\` take the rest of its props and put them on its element: \`({ children, ...rest }) => <button type="button" {...rest}>{children}</button>\`.`,
          );
        }
        refuse(
          work,
          attribute,
          `A handler passed as \`${prop}\` to \`<${tag}>\`, whose use of it the compiler cannot follow,`,
          "A handler is attached to an element or passed on by the component that takes it, under a name the compiler can read.",
          `In \`${tag}\`, take the prop by its name, \`({ ${prop} })\`, and write it on an element, \`<button ${/^on/i.test(prop) ? prop : "onClick"}={${prop}}>\`, or call it in a handler, \`onClick={() => ${prop}()}\`.`,
        );
      }
      checkBefore(work, component, attribute, opening.attributes.properties.filter(isJsxSpreadAttribute).filter((spread) => heldBy(component, spread)?.handlers.includes(prop) === true && spread !== ownOf(component, opening)?.spread));
      const inner = unwrap(value);
      const resource = refreshOf(names, inner);
      const isFunction = isArrowFunction(inner) || isFunctionExpression(inner) || (isIdentifier(inner) && names.get(inner)?.own?.kind !== "state" && givenIn(work, attribute).functions.includes(inner));
      const source: Given["source"] = resource !== undefined ? { kind: "refresh", resource: resource.name } : isFunction ? { kind: "function", reads: readMask(component, names, value) } : { kind: "expression", settled: isSettled(work, names, attribute, value) };
      if (!isHandlerName(prop)) checkFunction(work, component, names, attribute, value);
      const before = beforeAt(component, opening, prop);
      add(opening, { element: -1, list: undefined, prop, value: rangeOf(value), source, ...(before !== undefined && { before, ...(!isHandlerName(prop) && { wins: true }) }) });
    });
    if (component.takes.length === 0) continue;
    for (const opening of jsxOpenings(component.fn)) {
      if (isHostElement(work.tags, opening)) continue;
      const written = opening.attributes.properties.filter(isJsxAttribute).map(jsxAttributeName);
      for (const spread of opening.attributes.properties) attempt(() => {
        const fact = factOf(work, opening);
        const found = heldBy(component, spread);
        const besides = found?.rename?.from === undefined ? [] : opening.attributes.properties.flatMap((other) => (other === spread ? [] : (heldBy(component, other)?.handlers ?? [])));
        const held = found?.handlers.filter((prop) => !written.includes(prop) && !besides.includes(prop)) ?? [];
        if (fact === undefined && held.some(isFollowed)) refuseUnknownTag(work, spread, opening, "A handler passed to");
        const taken = held.filter((prop) => fact?.handlers.includes(prop) === true);
        for (const prop of taken) {
          const before = found?.rename?.from === undefined ? beforeAt(component, opening, prop) : undefined;
          add(opening, { element: -1, list: undefined, prop, value: rangeOf(spread), source: { kind: "given", prop: sourceName(prop, found?.rename) ?? prop }, ...(before !== undefined && { before, ...(!isHandlerName(prop) && { wins: true }) }) });
        }
      });
    }
  }
}

const givenHandler = (attribute: string, prop: string): Handler => ({ ...handlerOf(eventOf(attribute)), source: { kind: "given", prop }, assignsMask: 0, guarded: false, passive: false });

const handlerOf = ({ event, capture }: { event: string; capture: boolean }): Omit<Handler, "source" | "assignsMask" | "guarded" | "passive"> => ({
  element: -1,
  list: undefined,
  event,
  capture,
  delegated: false,
  currentTargets: [],
  fired: undefined,
});

function inlineHandler(
  names: Names,
  fn: ArrowFunction | FunctionExpression,
  event: { event: string; capture: boolean },
  direct: Set<Handler>,
): Handler {
  const first = eventName(fn);
  const parameter = first?.getText();
  const use = first !== undefined && isIdentifier(first) ? eventUse(fn, first.text) : { escapes: first !== undefined, currentTargets: [] };
  const run = ownRun(names, fn);
  const takesEvent = first !== undefined || identifiersIn(fn.body).some((id) => id.text === "arguments");
  const handler: Handler = {
    ...handlerOf(event),
    source: { kind: "inline", fn: rangeOf(fn), body: rangeOf(fn.body), parameter, spliced: spliceable(fn), functionExpression: isFunctionExpression(fn), takesEvent },
    currentTargets: use.currentTargets,
    assignsMask: run.flushes ? run.assigns : 0,
    guarded: run.guarded,
    passive: passiveEvents.has(event.event) && !mayPreventDefault(fn),
  };
  if (use.escapes) direct.add(handler);
  return handler;
}

function takenAt(names: Names, value: Node): TakenWork | undefined {
  const inner = unwrapAll(value);
  const own = names.get(isPropertyAccessExpression(inner) ? inner.expression : inner)?.own;
  return own?.kind === "given" ? own.taken : undefined;
}

// `(event) => onPick?.(…)`: an optional call does not evaluate its arguments either where there is nothing to call.
function onlyCallsGiven(names: Names, fn: ArrowFunction | FunctionExpression): boolean {
  if (fn.parameters.some(({ name, initializer }) => !isIdentifier(name) || initializer !== undefined)) return false;
  const statement = isBlock(fn.body) ? fn.body.statements[0] : undefined;
  if (isBlock(fn.body) && fn.body.statements.length !== 1) return false;
  const body = statement === undefined ? fn.body : isExpressionStatement(statement) || isReturnStatement(statement) ? statement.expression : undefined;
  const call = body === undefined ? undefined : unwrap(body);
  return call !== undefined && isCallExpression(call) && call.questionDotToken !== undefined && takenAt(names, call.expression) !== undefined;
}

// The prop that holds the handler which a given element has of its own for this event.
function beforeAt(component: ComponentWork, opening: JsxTagged, name: string): string | undefined {
  const own = ownOf(component, opening);
  return own?.handlers.includes(name) === true ? sourceName(name, own.rename) : undefined;
}

function spreadHandlers(work: Work, component: ComponentWork): void {
  if (component.takes.length === 0) return;
  const { handlers, syntax } = component;
  for (const opening of jsxOpenings(component.fn)) {
    if (!isHostElement(work.tags, opening)) continue;
    const written = opening.attributes.properties.filter(isJsxAttribute);
    for (const spread of opening.attributes.properties) {
      const held = heldBy(component, spread);
      if (held === undefined) continue;
      const isOwn = held.rename?.from !== undefined;
      const besides = isOwn ? opening.attributes.properties.flatMap((other) => (other === spread ? [] : (heldBy(component, other)?.handlers ?? []))) : [];
      for (const prop of held.handlers) {
        if (besides.includes(prop) || (held.rename !== undefined && !isHandlerName(prop))) continue;
        const same = written.find((attribute) => jsxAttributeName(attribute).toLowerCase() === prop.toLowerCase());
        if (same !== undefined) {
          if (!isOwn) attempt(() => checkBefore(work, component, same, [held.spread]));
          continue;
        }
        const handler = givenHandler(prop, sourceName(prop, held.rename) ?? prop);
        const before = isOwn ? undefined : beforeAt(component, opening, prop);
        if (before !== undefined) handler.before = before;
        const fired = oneAnswer(work, opening, (tag) => firedTest(handler.event, tag), `a \`${handler.event}\` handler`);
        if (fired !== undefined && fired !== false) handler.fired = fired;
        handlers.push(handler);
        syntax.direct.add(handler);
        syntax.handlerFor.set(handler, { attribute: held.spread, element: (isJsxSelfClosingElement(opening) ? opening : opening.parent) as HostElement });
      }
    }
  }
}

function mayChange(name: Identifier): boolean {
  return name.getSourceFile().statements.some(
    (statement) =>
      isVariableStatement(statement) &&
      (statement.declarationList.flags & NodeFlags.Const) === 0 &&
      statement.declarationList.declarations.some((declaration) => isIdentifier(declaration.name) && declaration.name.text === name.text),
  );
}

export function findHandlers(work: Work, names: Names): void {
  for (const component of liveComponents(work)) {
    const { syntax } = component;
    for (const found of syntax.handlers) {
      const attribute = jsxAttributeName(found.attribute);
      const event = eventOf(attribute);
      const opening = found.attribute.parent.parent as JsxTagged;
      const fired = oneAnswer(work, opening, (tag) => firedTest(event.event, tag), `a \`${event.event}\` handler`);
      if (fired === undefined) continue;
      const value = found.value === undefined ? undefined : unwrap(found.value);
      let handler: Handler | undefined;
      if (value !== undefined && (isArrowFunction(value) || isFunctionExpression(value))) {
        handler = inlineHandler(names, value, event, syntax.direct);
        if (onlyCallsGiven(names, value)) handler.idle = true;
      } else if (value !== undefined && isIdentifier(value)) {
        const { own, class: from } = names.get(value) ?? {};
        if (from === "bundled" && !mayChange(value)) {
          handler = { ...handlerOf(event), source: { kind: "named", name: value.text, readsThis: true }, assignsMask: 0, guarded: false, passive: false };
          syntax.direct.add(handler);
        } else if (own?.kind === "function") {
          const run = namedRun(own.fn);
          handler = {
            ...handlerOf(event),
            source: { kind: "named", name: value.text, readsThis: readsThis(own.fn.fn) },
            assignsMask: run.flushes ? run.assigns : 0,
            guarded: run.guarded,
            passive: passiveEvents.has(event.event) && !mayPreventDefault(own.fn.fn),
          };
          syntax.direct.add(handler);
        }
      }
      const resource = value === undefined ? undefined : refreshOf(names, value);
      if (resource !== undefined) {
        handler = {
          ...handlerOf(event),
          source: { kind: "refresh", resource: resource.name },
          assignsMask: loadingMask(resource),
          guarded: false,
          passive: passiveEvents.has(event.event),
        };
        syntax.direct.add(handler);
      }
      const taken = value === undefined ? undefined : takenAt(names, value);
      if (taken !== undefined) {
        handler = givenHandler(attribute, taken.prop);
        syntax.direct.add(handler);
      }
      // A row gives its components no handler, so this one is absent there.
      if (handler === undefined && work.input.part !== undefined && handlerAt(value) !== undefined) continue;
      if (handler === undefined && value !== undefined && readsFailed(names, value)) continue;
      if (handler === undefined) {
        reportAt(work, ss1200, found.value ?? found.attribute, attribute, value !== undefined && (isIdentifier(value) || isPropertyAccessExpression(value)) ? value.getText() : undefined);
        continue;
      }
      const before = beforeAt(component, opening, attribute);
      if (before !== undefined) {
        handler.before = before;
        handler.passive = false;
        if (handler.source.kind === "inline" && !/^[\w$]*$/.test(handler.source.parameter ?? "")) handler.source = { ...handler.source, spliced: false };
        syntax.direct.add(handler);
      }
      if (fired !== false) handler.fired = fired;
      if (handler.capture) syntax.direct.add(handler);
      component.handlers.push(handler);
      syntax.handlerFor.set(handler, found);
    }
    spreadHandlers(work, component);
    const rows = syntax.bindings.flatMap(({ clientList }) => clientList?.row ?? []);
    for (const handler of component.handlers) {
      if (!bubblingEvents.has(handler.event)) syntax.direct.add(handler);
      const { element } = syntax.handlerFor.get(handler) as HandlerOrigin;
      const others = component.handlers.filter((other) => other !== handler && other.event === handler.event);
      const isNested = others.map((other) => (syntax.handlerFor.get(other) as HandlerOrigin).element).some((other) => contains(element, other) || contains(other, element));
      const around = rows.filter((row) => contains(row, element)).length;
      if (isNested || around > 1) syntax.direct.add(handler);
      handler.delegated = !syntax.direct.has(handler) && (around > 0 || others.length > 0);
    }
  }
}

export function delegateLoops(work: Work): void {
  for (const component of liveComponents(work)) {
    for (const handler of component.handlers) {
      if (component.syntax.direct.has(handler)) continue;
      const element = component.elements.find((e) => e.marker === handler.element);
      if (element?.count === "many") handler.delegated = true;
    }
  }
}
