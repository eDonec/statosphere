import ss1001 from "../diagnostics/ss1001.ts";
import {
  type ComponentFunction,
  exportNameOf,
  functionNameOf,
  isBlock,
  isClassLikeDeclaration,
  isComponentFunction,
  isFunctionDeclaration,
  isFunctionLikeDeclaration,
  isHostTag,
  isJsxAttribute,
  isJsxElement,
  isJsxOpeningElement,
  isJsxSelfClosingElement,
  isParenthesizedExpression,
  isReturnStatement,
  type JsxTagged,
  jsxAttributeName,
  jsxTagName,
  type Node,
  type ReturnStatement,
  runeOf,
  walk,
} from "../ts/nodes.ts";
import type { Type } from "../ts/queries.ts";
import { type ComponentSyntax, type ComponentWork, type HostElement, report, type Work } from "./index.ts";

export function isFunctionLike(node: Node): boolean {
  return isFunctionLikeDeclaration(node) || isClassLikeDeclaration(node);
}

export function ownNodes(fn: ComponentFunction, visit: (node: Node) => boolean | undefined): void {
  walk(fn, (node) => {
    if (node !== fn && isComponentFunction(node)) return false;
    return visit(node);
  });
}

function isLive(fn: ComponentFunction): boolean {
  let live = false;
  ownNodes(fn, (node) => {
    if (live) return false;
    if (runeOf(node) === "$state") live = true;
    else if (isJsxAttribute(node) && isHostTag(node.parent.parent as JsxTagged) && /^on/i.test(jsxAttributeName(node))) {
      live = true;
    }
    return undefined;
  });
  return live;
}

function unwrap(node: Node): Node {
  let inner = node;
  while (isParenthesizedExpression(inner)) inner = inner.expression;
  return inner;
}

export function hostElementOf(node: Node): HostElement | undefined {
  if (isJsxElement(node) && isHostTag(node.openingElement)) return node;
  if (isJsxSelfClosingElement(node) && isHostTag(node)) return node;
  return undefined;
}

function returnsOf(fn: ComponentFunction): ReturnStatement[] {
  const found: ReturnStatement[] = [];
  const body = fn.body;
  if (body === undefined || !isBlock(body)) return found;
  walk(body, (node) => {
    if (isFunctionLike(node)) return false;
    if (isReturnStatement(node)) found.push(node);
    return undefined;
  });
  return found;
}

function emptySyntax(): ComponentSyntax {
  return {
    returns: [],
    returned: undefined,
    rootElement: undefined,
    stateCalls: new Map(),
    derivedCalls: new Map(),
    own: new Map(),
    bodyFunctions: [],
    handlers: [],
    bindings: [],
    handlerFor: new Map(),
    bindingFor: new Map(),
    captureNodes: new Map(),
    captureElements: new Map(),
    loopIndex: new Map(),
    marked: new Map(),
    direct: new Set(),
  };
}

function checkRoot(work: Work, component: ComponentWork): void {
  const { fn, syntax } = component;
  syntax.returns = returnsOf(fn);
  if (syntax.returns.length > 1) return;
  const body = fn.body;
  const returned = body !== undefined && !isBlock(body) ? body : syntax.returns[0]?.expression;
  syntax.returned = returned === undefined ? undefined : unwrap(returned);
  syntax.rootElement = syntax.returned === undefined ? undefined : hostElementOf(syntax.returned);
  if (syntax.rootElement !== undefined) {
    const root = syntax.rootElement;
    const tag = jsxTagName(isJsxElement(root) ? root.openingElement : root);
    component.root = { start: root.getStart(), end: root.end };
    component.rootHtml = tag !== "svg" && tag !== "math";
    return;
  }
  const at = syntax.returned ?? (isFunctionDeclaration(fn) && fn.name !== undefined ? fn.name : fn);
  report(work, {
    code: ss1001.code,
    severity: ss1001.severity,
    start: at.getStart(),
    end: at.end,
    message: ss1001.message(component.name),
    fix: ss1001.fix(component.name),
  });
}

export function findComponents(work: Work): void {
  const { tree, pageModule } = work.input;
  walk(tree, (node) => {
    if (!isComponentFunction(node, { pageModule })) return undefined;
    const component: ComponentWork = {
      name: functionNameOf(node) ?? "default",
      exportName: exportNameOf(node),
      fn: node,
      live: isLive(node),
      id: "",
      nested: false,
      root: { start: 0, end: 0 },
      rootHtml: true,
      states: [],
      derived: [],
      clientFunctions: [],
      elements: [],
      bindings: [],
      handlers: [],
      captures: [],
      assignments: [],
      flush: { blocks: [] },
      syntax: emptySyntax(),
    };
    work.components.push(component);
    if (component.live) checkRoot(work, component);
    return undefined;
  });
}

export function setNested(work: Work, props: ReadonlyMap<ComponentWork, Type>): void {
  for (const component of work.components) {
    if (!component.live) continue;
    let other: Node | undefined;
    ownNodes(component.fn, (node) => {
      if (other !== undefined) return false;
      if ((isJsxOpeningElement(node) || isJsxSelfClosingElement(node)) && !isHostTag(node)) other = node;
      return undefined;
    });
    const type = props.get(component);
    component.nested = other !== undefined || (type !== undefined && work.input.queries.holdsHtml(type));
  }
}
