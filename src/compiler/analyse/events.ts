import ss1200 from "../diagnostics/ss1200.ts";
import ss1201 from "../diagnostics/ss1201.ts";
import { nonBubblingEvents } from "../html-tables.ts";
import {
  type ArrowFunction,
  type FunctionExpression,
  isArrowFunction,
  isBlock,
  isCallExpression,
  isFunctionDeclaration,
  isFunctionExpression,
  isHostTag,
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
  SyntaxKind,
  walk,
} from "../ts/nodes.ts";
import type { Names } from "./captures.ts";
import { assignsIn, callsMask, maskOf, unwrap } from "./classify.ts";
import { isFunctionLike, ownNodes } from "./components.ts";
import { type ComponentWork, contains, type HandlerSyntax, liveComponents, rangeOf, refuse, report, type Work } from "./index.ts";
import type { Handler, Range } from "./model.ts";

const passiveEvents: ReadonlySet<string> = new Set(["scroll", "wheel", "touchstart", "touchmove"]);
const pointerCaptureEvents: ReadonlySet<string> = new Set(["gotpointercapture", "lostpointercapture"]);

function alreadyFired(event: string, tag: string): boolean {
  if (tag === "img") return event === "load" || event === "error";
  if (tag === "video" || tag === "audio") return event === "loadedmetadata" || event === "loadeddata" || event === "canplay";
  return false;
}

function spliceable(fn: ArrowFunction | FunctionExpression): boolean {
  if (!isArrowFunction(fn)) return false;
  if (fn.modifiers?.some((modifier) => modifier.kind === SyntaxKind.AsyncKeyword)) return false;
  const body = fn.body;
  if (!isBlock(body)) return true;
  let found = false;
  walk(body, (node) => {
    if (found) return false;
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
  walk(fn.body, (node) => {
    if (isCallExpression(node)) {
      const callee = node.expression;
      if (isPropertyAccessExpression(callee) && isIdentifier(callee.expression) && callee.expression.text === parameter) {
        const method = callee.name.text;
        if (method === "stopPropagation" || method === "stopImmediatePropagation") escapes = true;
      }
      if (node.arguments.some((argument) => {
        const inner = unwrap(argument);
        return isIdentifier(inner) && inner.text === parameter;
      })) {
        escapes = true;
      }
    }
    if (isPropertyAccessExpression(node) && isIdentifier(node.expression) && node.expression.text === parameter && node.name.text === "currentTarget") {
      currentTargets.push(rangeOf(node));
    }
    return undefined;
  });
  return { escapes, currentTargets };
}

function unsupported(work: Work, found: HandlerSyntax): void {
  const at = found.value ?? found.attribute;
  const name = jsxAttributeName(found.attribute);
  report(work, {
    code: ss1200.code,
    severity: ss1200.severity,
    start: at.getStart(),
    end: at.end,
    message: ss1200.message(name),
    fix: ss1200.fix(name),
  });
}

function passedHandler(work: Work, attribute: JsxAttribute): void {
  const opening = attribute.parent.parent as JsxTagged;
  const prop = jsxAttributeName(attribute);
  const name = jsxTagName(opening);
  report(work, {
    code: ss1201.code,
    severity: ss1201.severity,
    start: attribute.getStart(),
    end: attribute.end,
    message: ss1201.message(name, prop),
    fix: ss1201.fix(name, prop),
  });
}

function componentAttributes(component: ComponentWork): { attribute: JsxAttribute; value: Node }[] {
  const found: { attribute: JsxAttribute; value: Node }[] = [];
  ownNodes(component.fn, (node) => {
    if (!isJsxAttribute(node) || isHostTag(node.parent.parent as JsxTagged)) return undefined;
    const initialiser = node.initializer;
    if (initialiser === undefined || !isJsxExpression(initialiser) || initialiser.expression === undefined) return undefined;
    found.push({ attribute: node, value: unwrap(initialiser.expression) });
    return undefined;
  });
  return found;
}

export function handlerProps(work: Work): void {
  for (const component of liveComponents(work)) {
    for (const { attribute, value } of componentAttributes(component)) {
      if (/^on/i.test(jsxAttributeName(attribute)) && (isArrowFunction(value) || isFunctionExpression(value))) {
        passedHandler(work, attribute);
      }
    }
  }
}

function inlineHandler(
  component: ComponentWork,
  names: Names,
  fn: ArrowFunction | FunctionExpression,
  event: { event: string; capture: boolean },
  direct: Set<Handler>,
): Handler {
  const first = fn.parameters[0]?.name;
  const parameter = first?.getText();
  const use = first !== undefined && isIdentifier(first) ? eventUse(fn, first.text) : { escapes: first !== undefined, currentTargets: [] };
  const called = maskOf(component, names, fn.body).calls;
  const handler: Handler = {
    element: -1,
    event: event.event,
    capture: event.capture,
    delegated: false,
    source: { kind: "inline", fn: rangeOf(fn), body: rangeOf(fn.body), parameter, spliced: spliceable(fn) },
    currentTargets: use.currentTargets,
    assignsMask: assignsIn(names, fn.body) | callsMask(called, "assigns"),
  };
  if (use.escapes) direct.add(handler);
  return handler;
}

export function findHandlers(work: Work, names: Names): void {
  for (const component of liveComponents(work)) {
    const { syntax } = component;
    for (const { attribute, value } of componentAttributes(component)) {
      const own = isIdentifier(value) ? names.get(value)?.own : undefined;
      if (own?.kind === "function" && own.fn.client) passedHandler(work, attribute);
    }
    for (const found of syntax.handlers) {
      const attribute = jsxAttributeName(found.attribute);
      const event = eventOf(attribute);
      const tag = jsxTagName(found.attribute.parent.parent as JsxTagged);
      if (alreadyFired(event.event, tag)) refuse(work, found.attribute, `A handler for \`${event.event}\` on \`<${tag}>\``, 3);
      if (passiveEvents.has(event.event)) refuse(work, found.attribute, `A handler for \`${event.event}\``, 3);
      const value = found.value === undefined ? undefined : unwrap(found.value);
      let handler: Handler | undefined;
      if (value !== undefined && (isArrowFunction(value) || isFunctionExpression(value))) {
        handler = inlineHandler(component, names, value, event, syntax.direct);
      } else if (value !== undefined && isIdentifier(value)) {
        const own = names.get(value)?.own;
        if (own?.kind === "function") {
          handler = {
            element: -1,
            event: event.event,
            capture: event.capture,
            delegated: false,
            source: { kind: "named", name: value.text },
            currentTargets: [],
            assignsMask: own.fn.assigns,
          };
          syntax.direct.add(handler);
        }
      }
      if (handler === undefined) {
        unsupported(work, found);
        continue;
      }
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
      handler.delegated = !syntax.direct.has(handler) && others.length > 0;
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
