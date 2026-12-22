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
  isJsxAttribute,
  isJsxElement,
  isJsxOpeningElement,
  isJsxSelfClosingElement,
  isReturnStatement,
  type JsxTagged,
  jsxAttributeName,
  type Node,
  type ReturnStatement,
  runeOf,
  unwrap,
  walk,
} from "../ts/nodes.ts";
import type { Type } from "../ts/queries.ts";
import { type ComponentSyntax, type ComponentWork, type HostElement, rangeOf, reportAt, type Work } from "./index.ts";
import { hostNames, isHostElement } from "./tags.ts";

export function isFunctionLike(node: Node): boolean {
  return isFunctionLikeDeclaration(node) || isClassLikeDeclaration(node);
}

export function ownNodes(fn: ComponentFunction, visit: (node: Node) => boolean | undefined): void {
  walk(fn, (node) => {
    if (node !== fn && isComponentFunction(node)) return false;
    return visit(node);
  });
}

function isLive(work: Work, fn: ComponentFunction): boolean {
  let live = false;
  ownNodes(fn, (node) => {
    if (live) return false;
    const rune = runeOf(node);
    if (rune === "$state" || rune === "$effect" || rune === "$client") live = true;
    else if (isJsxAttribute(node) && isHostElement(work.tags, node.parent.parent as JsxTagged) && /^on/i.test(jsxAttributeName(node))) {
      live = true;
    }
    return undefined;
  });
  return live;
}

export function hostElementOf(work: Work, node: Node): HostElement | undefined {
  if (isJsxElement(node) && isHostElement(work.tags, node.openingElement)) return node;
  if (isJsxSelfClosingElement(node) && isHostElement(work.tags, node)) return node;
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
    lifecycle: [],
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
  syntax.rootElement = syntax.returned === undefined ? undefined : hostElementOf(work, syntax.returned);
  if (syntax.rootElement !== undefined) {
    const root = syntax.rootElement;
    const [tag] = hostNames(work.tags, isJsxElement(root) ? root.openingElement : root) ?? [];
    component.root = rangeOf(root);
    component.rootHtml = tag !== "svg" && tag !== "math";
    return;
  }
  const at = syntax.returned ?? (isFunctionDeclaration(fn) && fn.name !== undefined ? fn.name : fn);
  reportAt(work, ss1001, at, component.name);
}

export function findComponents(work: Work): void {
  const { tree, pageModule } = work.input;
  walk(tree, (node) => {
    if (!isComponentFunction(node, { pageModule })) return undefined;
    const component: ComponentWork = {
      name: functionNameOf(node) ?? "default",
      exportName: exportNameOf(node),
      fn: node,
      live: isLive(work, node),
      id: "",
      dev: work.input.dev ?? false,
      nested: false,
      root: { start: 0, end: 0 },
      rootHtml: true,
      states: [],
      derived: [],
      clientFunctions: [],
      elements: [],
      conditionals: [],
      bindings: [],
      handlers: [],
      captures: [],
      assignments: [],
      runs: [],
      refs: [],
      effects: [],
      clients: [],
      flush: { blocks: [], reentrant: false },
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
      if ((isJsxOpeningElement(node) || isJsxSelfClosingElement(node)) && !isHostElement(work.tags, node)) other = node;
      return undefined;
    });
    const type = props.get(component);
    component.nested = other !== undefined || (type !== undefined && work.input.queries.holdsHtml(type));
  }
}
