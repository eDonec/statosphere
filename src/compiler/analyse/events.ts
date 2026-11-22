import ss1200 from "../diagnostics/ss1200.ts";
import { nonBubblingEvents } from "../html-tables.ts";
import {
  isArrowFunction,
  isBlock,
  isFunctionDeclaration,
  isIdentifier,
  isReturnStatement,
  isVariableStatement,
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
import { isFunctionLike } from "./components.ts";
import { contains, type HandlerSyntax, liveComponents, rangeOf, refuse, refuseLater, report, type Work } from "./index.ts";
import type { Handler } from "./model.ts";

const passiveEvents: ReadonlySet<string> = new Set(["scroll", "wheel", "touchstart", "touchmove"]);

function alreadyFired(event: string, tag: string): boolean {
  if (tag === "img") return event === "load" || event === "error";
  if (tag === "video" || tag === "audio") return event === "loadedmetadata" || event === "loadeddata" || event === "canplay";
  return false;
}

function spliceable(body: Node): boolean {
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

export function findHandlers(work: Work, names: Names): void {
  for (const component of liveComponents(work)) {
    const { syntax } = component;
    for (const found of syntax.handlers) {
      const attribute = jsxAttributeName(found.attribute);
      if (/Capture$/.test(attribute)) refuseLater(work, found.attribute, "The `Capture` suffix on a handler");
      const event = attribute.slice(2).toLowerCase();
      const tag = jsxTagName(found.attribute.parent.parent as JsxTagged);
      if (alreadyFired(event, tag)) refuse(work, found.attribute, `A handler for \`${event}\` on \`<${tag}>\``, 3);
      if (passiveEvents.has(event)) refuse(work, found.attribute, `A handler for \`${event}\``, 3);
      if (nonBubblingEvents.has(event)) refuseLater(work, found.attribute, "A handler for an event that does not bubble");
      const value = found.value === undefined ? undefined : unwrap(found.value);
      let handler: Handler | undefined;
      if (value !== undefined && isArrowFunction(value)) {
        if (value.parameters.length > 0) refuseLater(work, value, "A handler that takes the event as a parameter");
        if (value.modifiers?.some((modifier) => modifier.kind === SyntaxKind.AsyncKeyword)) {
          refuseLater(work, value, "An `async` handler");
        }
        if (!spliceable(value.body)) {
          refuseLater(work, value, "A handler whose body has a `return`, `var` or function declaration");
        }
        const called = maskOf(component, names, value.body).calls;
        handler = {
          element: -1,
          event,
          capture: false,
          delegated: false,
          source: { kind: "inline", fn: rangeOf(value), body: rangeOf(value.body), parameter: undefined, spliced: true },
          currentTargets: [],
          assignsMask: assignsIn(names, value.body) | callsMask(called, "assigns"),
        };
      } else if (value !== undefined && isIdentifier(value)) {
        const own = names.get(value)?.own;
        if (own?.kind === "function") {
          handler = {
            element: -1,
            event,
            capture: false,
            delegated: false,
            source: { kind: "named", name: value.text },
            currentTargets: [],
            assignsMask: own.fn.assigns,
          };
        }
      } else if (value !== undefined && isFunctionLike(value)) {
        refuseLater(work, value, "A handler written as a function expression");
      }
      if (handler === undefined) {
        unsupported(work, found);
        continue;
      }
      component.handlers.push(handler);
      syntax.handlerFor.set(handler, found);
    }
    for (const handler of component.handlers) {
      if (handler.source.kind === "named") continue;
      const mine = syntax.handlerFor.get(handler) as HandlerSyntax;
      const others = component.handlers.filter((other) => other !== handler && other.event === handler.event);
      for (const other of others) {
        const theirs = syntax.handlerFor.get(other) as HandlerSyntax;
        if (contains(mine.element, theirs.element) || contains(theirs.element, mine.element)) {
          refuseLater(work, mine.attribute, "Nested elements that handle the same event");
        }
      }
      handler.delegated = others.length > 0;
    }
  }
}

export function delegateLoops(work: Work): void {
  for (const component of liveComponents(work)) {
    for (const handler of component.handlers) {
      if (handler.source.kind === "named") continue;
      const element = component.elements.find((e) => e.marker === handler.element);
      if (element?.count === "many") handler.delegated = true;
    }
  }
}
