import { relative, resolve, sep } from "node:path";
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
  isJsxExpression,
  isJsxOpeningElement,
  isJsxSelfClosingElement,
  isJsxSpreadAttribute,
  isLiteralInitialiser,
  isLiveSyntax,
  findJsxAttribute,
  jsxTagName,
  isReturnStatement,
  type JsxTagged,
  type Node,
  type ReturnStatement,
  rootTagOf,
  providedContext,
  headImportNames,
  significant,
  unwrap,
  walk,
} from "../ts/nodes.ts";
import { foreignElements, rawTextElements, voidElements } from "../html-tables.ts";
import type { Type } from "../ts/queries.ts";
import { holdsJsx } from "./classify.ts";
import { type ComponentSyntax, type ComponentWork, type HostElement, liveComponents, rangeOf, refuse, reportAt, type Work } from "./index.ts";
import { factOf, mayGive } from "./load.ts";
import { givenTo } from "./live-props.ts";
import type { Place } from "./places.ts";
import { reflectedBy, usesShared } from "./shared.ts";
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

export const placeOf = (work: Work, fn: ComponentFunction): Place | undefined => work.input.places?.get(functionNameOf(fn) ?? "default");

function isLive(work: Work, fn: ComponentFunction): boolean {
  let live = (givenTo(work, fn)?.size ?? 0) > 0 || usesShared(work, fn) || placeOf(work, fn)?.linked === true;
  ownNodes(fn, (node) => {
    if (live) return false;
    if (isLiveSyntax(node, (opening) => isHostElement(work.tags, opening))) live = true;
    return undefined;
  });
  return live;
}

export function hostElementOf(work: Work, node: Node): HostElement | undefined {
  if (isJsxElement(node) && isHostElement(work.tags, node.openingElement)) return node;
  if (isJsxSelfClosingElement(node) && isHostElement(work.tags, node)) return node;
  return undefined;
}

export function returnsOf(fn: ComponentFunction): ReturnStatement[] {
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
    initials: new Map(),
    derivedCalls: new Map(),
    own: new Map(),
    bodyFunctions: [],
    handlers: [],
    gives: [],
    givenFor: new Map(),
    lifecycle: [],
    bindings: [],
    passes: [],
    handlerFor: new Map(),
    bindingFor: new Map(),
    captureNodes: new Map(),
    captureElements: new Map(),
    captureFields: new Map(),
    unbounded: false,
    loopIndex: new Map(),
    marked: new Map(),
    direct: new Set(),
    consumers: new Map(),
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
    component.rootHtml = !foreignElements.has(tag ?? "");
    return;
  }
  const opening = work.input.part === undefined ? rootTagOf(fn) : undefined;
  if (opening !== undefined && providedContext(opening) === undefined && !headImportNames(work.input.tree).has(jsxTagName(opening))) {
    checkCore(work, component, opening);
    return;
  }
  const at = syntax.returned ?? (isFunctionDeclaration(fn) && fn.name !== undefined ? fn.name : fn);
  reportAt(work, ss1001, at, component.name);
}

// The component keeps the element of the one it returns as its root, which holds for the rules on what stands inside it.
function checkCore(work: Work, component: ComponentWork, opening: JsxTagged): void {
  const fact = factOf(work, opening);
  const tag = jsxTagName(opening);
  if (fact === undefined || fact.liveness === "unknown") {
    reportAt(work, ss1001, opening, component.name, tag);
    return;
  }
  const load = findJsxAttribute(opening, "load");
  if (load !== undefined) refuse(work, load, `The \`load\` attribute on \`<${tag}>\`, which starts with the live component that returns it,`);
  component.syntax.rootElement = (isJsxSelfClosingElement(opening) ? opening : opening.parent) as HostElement;
  component.root = rangeOf(component.syntax.rootElement);
  component.core = { tag, file: relative(work.input.root, resolve(work.input.root, fact.file)).split(sep).join("/"), name: fact.name, live: fact.liveness === "live" };
}

export function findComponents(work: Work): void {
  const { tree, pageModule, part } = work.input;
  walk(tree, (node) => {
    if (!isComponentFunction(node, { pageModule })) return undefined;
    const component: ComponentWork = {
      name: functionNameOf(node) ?? "default",
      exportName: exportNameOf(node),
      fn: node,
      live: part === undefined ? isLive(work, node) : (functionNameOf(node) ?? "default") === part,
      id: "",
      island: "never",
      dev: part === undefined && (work.input.dev ?? false),
      removable: part === undefined && (work.input.dev ?? false),
      nested: false,
      hosts: false,
      root: { start: 0, end: 0 },
      rootHtml: true,
      states: [],
      derived: [],
      clientFunctions: [],
      elements: [],
      conditionals: [],
      projections: [],
      lists: [],
      bindings: [],
      handlers: [],
      captures: [],
      assignments: [],
      runs: [],
      waits: [],
      refs: [],
      resources: [],
      effects: [],
      clients: [],
      controls: { reads: [], written: 0 },
      flush: { blocks: [], reentrant: false },
      receives: [],
      takes: [],
      gives: [],
      passive: false,
      core: undefined,
      inner: part === undefined && placeOf(work, node)?.inner === true,
      late: part === undefined && placeOf(work, node)?.late === true,
      deep: part === undefined && placeOf(work, node)?.deep === true,
      holds: part === undefined && placeOf(work, node)?.holds === true,
      hideable: part === undefined ? placeOf(work, node)?.hideable === true : work.input.hideable === true,
      starts: [],
      fed: [],
      mixed: false,
      inRows: false,
      row: part !== undefined,
      reflects: reflectedBy(work, node),
      channels: [],
      syntax: emptySyntax(),
    };
    work.components.push(component);
    return undefined;
  });
  for (const component of liveComponents(work)) checkRoot(work, component);
}

export function renderedNodes(work: Work, component: ComponentWork): Node[] {
  const found: Node[] = [];
  ownNodes(component.fn, (node) => {
    if (!isJsxExpression(node) || node.expression === undefined || isLiteralInitialiser(unwrap(node.expression)) || holdsJsx(node.expression)) return undefined;
    const { parent } = node;
    if (!isJsxAttribute(parent) || !isHostElement(work.tags, parent.parent.parent as JsxTagged)) found.push(node.expression);
    return undefined;
  });
  return found;
}

// The type of the object does not tell: one with more entries than it names is assignable to it.
function mayGiveChildren(work: Work, opening: JsxTagged): boolean {
  const names = hostNames(work.tags, opening) ?? [];
  const { parent } = opening;
  const isEmpty = !isJsxElement(parent) || parent.openingElement !== opening || significant(parent.children).length === 0;
  return isEmpty && names.some((name) => !voidElements.has(name) && !rawTextElements.has(name));
}

export function setNested(work: Work, props: ReadonlyMap<ComponentWork, Type>, rendered: ReadonlyMap<ComponentWork, readonly Type[]>): void {
  for (const component of work.components) {
    if (!component.live) continue;
    const others: JsxTagged[] = [];
    let takesChildren = false;
    ownNodes(component.fn, (node) => {
      if (isJsxSpreadAttribute(node)) takesChildren ||= mayGiveChildren(work, node.parent.parent as JsxTagged);
      if ((isJsxOpeningElement(node) || isJsxSelfClosingElement(node)) && !isHostElement(work.tags, node)) others.push(node);
      return undefined;
    });
    const type = props.get(component);
    const given = takesChildren || (type !== undefined && work.input.queries.holdsHtml(type)) || rendered.get(component)?.some((found) => work.input.queries.rendersHtml(found)) === true;
    component.hosts = given || others.length > 0;
    component.nested = component.deep || given || others.some((opening) => factOf(work, opening)?.leaf !== true) || (others.length > 0 && mayGive(work, component.fn));
  }
}
