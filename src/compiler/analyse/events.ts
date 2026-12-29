import ss1200 from "../diagnostics/ss1200.ts";
import { firedEvents, nonBubblingEvents, passiveEvents } from "../html-tables.ts";
import {
  type ArrowFunction,
  attributeValue,
  declarationAround,
  findJsxAttribute,
  type FunctionExpression,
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
  moduleConstants,
  type Node,
  NodeFlags,
  readsThis,
  SyntaxKind,
  unwrap,
  walk,
} from "../ts/nodes.ts";
import type { Names } from "./captures.ts";
import { assignmentOf, callsMask, maskOf } from "./classify.ts";
import { isFunctionLike, ownNodes } from "./components.ts";
import { attempt, type ComponentWork, contains, type HandlerOrigin, type HostElement, liveComponents, rangeOf, refuse, reportAt, reportForm, type TakenWork, type Work } from "./index.ts";
import { readsFailed } from "./failed.ts";
import { checkBefore, givenIn, givenTo, heldBy, isGiven, isWrittenIn, refuseUnknownTag } from "./live-props.ts";
import { factOf } from "./load.ts";
import type { Given, Handler, Range } from "./model.ts";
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

// Of a function under another name than `on*`: the build and the browser both call it, and what it makes is not worked out again when state changes.
function checkFunction(work: Work, component: ComponentWork, names: Names, attribute: JsxAttribute, value: Node): void {
  const opening = attribute.parent.parent as JsxTagged;
  const [tag, prop] = [jsxTagName(opening), jsxAttributeName(attribute)];
  const inner = unwrap(value);
  const own = isIdentifier(inner) ? names.get(inner)?.own : undefined;
  const body = own?.kind === "function" ? own.fn.fn : value;
  const { reads, calls } = maskOf(component, names, body);
  const mask = reads | callsMask(calls, "reads");
  const states = component.states.filter(({ bit }) => (mask & (1 << bit)) !== 0);
  const assigned = identifiersIn(body).find((id) => names.get(id)?.own?.kind === "state" && assignmentOf(id) !== undefined);
  if (assigned !== undefined || callsMask(calls, "assigns") !== 0) {
    refuse(
      work,
      value,
      `A function that changes state, given as \`${prop}\` to \`<${tag}>\`,`,
      `The build calls \`${prop}\` too, to write the first HTML, and has no state to change.`,
      `Give it under a name for an event, \`on${prop.charAt(0).toUpperCase()}${prop.slice(1)}\`, which only the browser calls.`,
    );
  }
  const row = identifiersIn(body).find((id) => names.get(id)?.class === "row");
  const read = states[0]?.name ?? row?.text;
  if (read !== undefined) {
    refuse(
      work,
      value,
      `A function that reads ${row === undefined || states.length > 0 ? "state" : "the item of a row"}, given as \`${prop}\` to \`<${tag}>\`,`,
      `\`${tag}\` writes a value that it makes with \`${prop}\`, and would not hear that \`${read}\` has changed.`,
      `Give the value beside it, \`${/^[\w$]+$/.test(read) ? read : "value"}={${read}}\`, and let \`${tag}\` hand it to the function as one more argument.`,
    );
  }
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

// A value that the build may find to be a function, and that the browser would then not have.
function refuseUnfollowed(work: Work, component: ComponentWork): void {
  for (const opening of jsxOpenings(component.fn)) {
    const functions = factOf(work, opening)?.handlers.filter((name) => !isHandlerName(name)) ?? [];
    if (functions.length === 0 || isWrittenIn(work, opening)) continue;
    for (const attribute of opening.attributes.properties.filter(isJsxAttribute)) attempt(() => {
      const prop = jsxAttributeName(attribute);
      const value = attributeValue(attribute);
      if (!functions.includes(prop) || value === undefined || !isCallExpression(unwrapAll(value))) return;
      refuse(
        work,
        value,
        `A call in the place of the function \`${prop}\` of \`<${jsxTagName(opening)}>\`,`,
        "The browser calls that function too, and the compiler does not look into what a call gives.",
        `Write the function in place and call it there: \`${prop}={(value) => …}\`.`,
      );
    });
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
        refuse(
          work,
          attribute,
          `A handler passed as \`${prop}\` to \`<${tag}>\`, whose use of it the compiler cannot follow,`,
          "A handler is attached to an element or passed on by the component that takes it, under a name the compiler can read.",
          `In \`${tag}\`, take the prop by its name, \`({ ${prop} })\`, and write it on an element, \`<button ${/^on/i.test(prop) ? prop : "onClick"}={${prop}}>\`, or call it in a handler, \`onClick={() => ${prop}()}\`.`,
        );
      }
      checkBefore(work, component, attribute, opening.attributes.properties.filter(isJsxSpreadAttribute).filter((spread) => heldBy(component, spread)?.handlers.includes(prop) === true));
      const inner = unwrap(value);
      const resource = refreshOf(names, inner);
      const isFunction = isArrowFunction(inner) || isFunctionExpression(inner) || (isIdentifier(inner) && givenIn(work, attribute).functions.includes(inner));
      const source: Given["source"] = resource !== undefined ? { kind: "refresh", resource: resource.name } : isFunction ? { kind: "function" } : { kind: "expression", settled: isSettled(work, names, attribute, value) };
      if (!isHandlerName(prop)) checkFunction(work, component, names, attribute, value);
      add(opening, { element: -1, list: undefined, prop, value: rangeOf(value), source });
    });
    refuseUnfollowed(work, component);
    if (component.takes.length === 0) continue;
    for (const opening of jsxOpenings(component.fn)) {
      if (isHostElement(work.tags, opening)) continue;
      const written = opening.attributes.properties.filter(isJsxAttribute).map(jsxAttributeName);
      for (const spread of opening.attributes.properties) attempt(() => {
        const fact = factOf(work, opening);
        const held = heldBy(component, spread)?.handlers.filter((prop) => !written.includes(prop)) ?? [];
        if (fact === undefined && held.some(isFollowed)) refuseUnknownTag(work, spread, opening, "A handler passed to");
        const taken = held.filter((prop) => fact?.handlers.includes(prop) === true);
        for (const prop of taken) add(opening, { element: -1, list: undefined, prop, value: rangeOf(spread), source: { kind: "given", prop } });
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

function spreadHandlers(work: Work, component: ComponentWork): void {
  if (component.takes.length === 0) return;
  const { handlers, syntax } = component;
  for (const opening of jsxOpenings(component.fn)) {
    if (!isHostElement(work.tags, opening)) continue;
    const written = opening.attributes.properties.filter(isJsxAttribute);
    for (const spread of opening.attributes.properties) {
      const held = heldBy(component, spread);
      if (held === undefined) continue;
      for (const prop of held.handlers) {
        const same = written.find((attribute) => jsxAttributeName(attribute).toLowerCase() === prop.toLowerCase());
        if (same !== undefined) {
          attempt(() => checkBefore(work, component, same, [held.spread]));
          continue;
        }
        const handler = givenHandler(prop, prop);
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
      if (fired !== false) handler.fired = fired;
      if (handler.capture || nonBubblingEvents.has(handler.event)) syntax.direct.add(handler);
      component.handlers.push(handler);
      syntax.handlerFor.set(handler, found);
    }
    spreadHandlers(work, component);
    const rows = syntax.bindings.flatMap(({ clientList }) => clientList?.row ?? []);
    for (const handler of component.handlers) {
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
