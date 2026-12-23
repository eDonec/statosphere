import ss1200 from "../diagnostics/ss1200.ts";
import ss1201 from "../diagnostics/ss1201.ts";
import { firedEvents, nonBubblingEvents, passiveEvents } from "../html-tables.ts";
import {
  type ArrowFunction,
  type FunctionExpression,
  identifiersIn,
  isArrowFunction,
  isBlock,
  isFunctionDeclaration,
  isFunctionExpression,
  isFunctionLikeDeclaration,
  isIdentifier,
  isJsxAttribute,
  isJsxExpression,
  isPropertyAccessExpression,
  isReturnStatement,
  isVariableStatement,
  type JsxAttribute,
  type JsxTagged,
  jsxAttributeName,
  jsxTagName,
  type Node,
  NodeFlags,
  readsThis,
  SyntaxKind,
  unwrap,
  walk,
} from "../ts/nodes.ts";
import type { Names } from "./captures.ts";
import { assignmentOf } from "./classify.ts";
import { isFunctionLike, ownNodes } from "./components.ts";
import { type ComponentWork, contains, type HandlerSyntax, liveComponents, rangeOf, refuse, reportAt, type Work } from "./index.ts";
import type { Handler, Range } from "./model.ts";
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

function passedHandler(work: Work, attribute: JsxAttribute): void {
  reportAt(work, ss1201, attribute, jsxTagName(attribute.parent.parent as JsxTagged), jsxAttributeName(attribute));
}

function componentAttributes(work: Work, component: ComponentWork): { attribute: JsxAttribute; value: Node }[] {
  const found: { attribute: JsxAttribute; value: Node }[] = [];
  ownNodes(component.fn, (node) => {
    if (!isJsxAttribute(node) || isHostElement(work.tags, node.parent.parent as JsxTagged)) return undefined;
    const initialiser = node.initializer;
    if (initialiser === undefined || !isJsxExpression(initialiser) || initialiser.expression === undefined) return undefined;
    found.push({ attribute: node, value: unwrap(initialiser.expression) });
    return undefined;
  });
  return found;
}

export function handlerProps(work: Work): void {
  for (const component of work.components) {
    for (const { attribute, value } of componentAttributes(work, component)) {
      if (/^on/i.test(jsxAttributeName(attribute)) && (isArrowFunction(value) || isFunctionExpression(value))) {
        passedHandler(work, attribute);
      }
    }
  }
}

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
    element: -1,
    list: undefined,
    event: event.event,
    capture: event.capture,
    delegated: false,
    source: { kind: "inline", fn: rangeOf(fn), body: rangeOf(fn.body), parameter, spliced: spliceable(fn), functionExpression: isFunctionExpression(fn), takesEvent },
    currentTargets: use.currentTargets,
    assignsMask: run.flushes ? run.assigns : 0,
    guarded: run.guarded,
    passive: passiveEvents.has(event.event) && !mayPreventDefault(fn),
    fired: undefined,
  };
  if (use.escapes) direct.add(handler);
  return handler;
}

export function findHandlers(work: Work, names: Names): void {
  for (const component of liveComponents(work)) {
    const { syntax } = component;
    for (const { attribute, value } of componentAttributes(work, component)) {
      const own = isIdentifier(value) ? names.get(value)?.own : undefined;
      if ((own?.kind === "function" && own.fn.client) || refreshOf(names, value) !== undefined) passedHandler(work, attribute);
    }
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
      } else if (value !== undefined && isIdentifier(value)) {
        const own = names.get(value)?.own;
        if (own?.kind === "function") {
          const run = namedRun(own.fn);
          handler = {
            element: -1,
            list: undefined,
            event: event.event,
            capture: event.capture,
            delegated: false,
            source: { kind: "named", name: value.text, readsThis: readsThis(own.fn.fn) },
            currentTargets: [],
            assignsMask: run.flushes ? run.assigns : 0,
            guarded: run.guarded,
            passive: passiveEvents.has(event.event) && !mayPreventDefault(own.fn.fn),
            fired: undefined,
          };
          syntax.direct.add(handler);
        }
      }
      const resource = value === undefined ? undefined : refreshOf(names, value);
      if (resource !== undefined) {
        handler = {
          element: -1,
          list: undefined,
          event: event.event,
          capture: event.capture,
          delegated: false,
          source: { kind: "refresh", resource: resource.name },
          currentTargets: [],
          assignsMask: loadingMask(resource),
          guarded: false,
          passive: passiveEvents.has(event.event),
          fired: undefined,
        };
        syntax.direct.add(handler);
      }
      if (handler === undefined) {
        reportAt(work, ss1200, found.value ?? found.attribute, attribute);
        continue;
      }
      if (fired !== false) handler.fired = fired;
      if (handler.capture || nonBubblingEvents.has(handler.event)) syntax.direct.add(handler);
      component.handlers.push(handler);
      syntax.handlerFor.set(handler, found);
    }
    for (const handler of component.handlers) {
      const mine = syntax.handlerFor.get(handler) as HandlerSyntax;
      const others = component.handlers.filter((other) => other !== handler && other.event === handler.event);
      for (const other of others) {
        const theirs = syntax.handlerFor.get(other) as HandlerSyntax;
        if (contains(mine.element, theirs.element) || contains(theirs.element, mine.element)) syntax.direct.add(handler);
      }
      const inRow = syntax.bindings.some(({ clientList }) => clientList !== undefined && contains(clientList.row, mine.element));
      if (inRow && syntax.direct.has(handler)) {
        refuse(work, mine.attribute, `An \`${jsxAttributeName(mine.attribute)}\` handler in a client-list row that is attached to its element and not delegated on the root`, "none");
      }
      handler.delegated = inRow || (!syntax.direct.has(handler) && others.length > 0);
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
