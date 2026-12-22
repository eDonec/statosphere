import ss1300 from "../diagnostics/ss1300.ts";
import ss1301 from "../diagnostics/ss1301.ts";
import { voidElements } from "../html-tables.ts";
import {
  type ArrowFunction,
  type CallExpression,
  findJsxAttribute,
  type FunctionExpression,
  type Identifier,
  identifiersIn,
  isArrowFunction,
  isBlock,
  isCallExpression,
  isFunctionExpression,
  isIdentifier,
  isJsxElement,
  isJsxElementLike,
  isJsxFragment,
  isJsxSelfClosingElement,
  isObjectBindingPattern,
  isPropertyAccessExpression,
  isReturnStatement,
  isWrapper,
  type JsxExpression,
  type JsxTagged,
  jsxTagName,
  mapCallbackOf,
  type Node,
  type ObjectBindingPattern,
  unwrapAll,
  walk,
} from "../ts/nodes.ts";
import type { SideElement } from "./branches.ts";
import { accessedFrom, chainOf, type FieldRead, type Names, reportCaptureAssigned } from "./captures.ts";
import { assignmentOf, readMask } from "./classify.ts";
import { isFunctionLike } from "./components.ts";
import { type ComponentWork, type HostElement, liveComponents, rangeOf, refuse, reportAt, type Work } from "./index.ts";
import { innerLoop, isHtml, placeOf } from "./markers.ts";
import type { DerivedConstant } from "./model.ts";
import { reportMutating } from "./state.ts";
import { hostNames, isHostElement } from "./tags.ts";

const links: ReadonlySet<string> = new Set(["filter", "toSorted", "toReversed", "slice"]);
const mutating: ReadonlySet<string> = new Set(["sort", "reverse"]);

export interface ListForm {
  site: CallExpression;
  list: Node;
  source: Node;
  row: SideElement;
}

type Root = { kind: "source"; node: Node } | { kind: "state" | "reported" } | undefined;

function readsState(component: ComponentWork, names: Names, node: Node): boolean {
  return readMask(component, names, node) !== 0;
}

function chainRoot(component: ComponentWork, names: Names, node: Node, work?: Work): Root {
  let base = node;
  while (isPropertyAccessExpression(base)) base = unwrapAll(base.expression);
  if (!isIdentifier(base)) return undefined;
  const name = names.get(base);
  if (name?.own?.kind === "state") return { kind: "state" };
  if (name?.own?.kind === "derived") {
    const { derived } = name.own;
    if (derived.mask === 0) return { kind: "source", node };
    const argument = component.syntax.derivedCalls.get(derived)?.arguments[0];
    const root = argument === undefined ? undefined : rootOf(component, names, argument, work);
    return (base === node && derived.accessors[0] === "") || root?.kind !== "source" ? root : undefined;
  }
  return name?.class === "instance" || name?.class === "bundled" ? { kind: "source", node } : undefined;
}

function rootOf(component: ComponentWork, names: Names, node: Node, work?: Work): Root {
  const inner = unwrapAll(node);
  if (!isCallExpression(inner)) return chainRoot(component, names, inner, work);
  const callee = inner.expression;
  if (!isPropertyAccessExpression(callee)) return undefined;
  const root = rootOf(component, names, callee.expression, work);
  if (root?.kind !== "source") return root;
  if (work !== undefined && mutating.has(callee.name.text)) {
    reportMutating(work, inner, callee);
    return { kind: "reported" };
  }
  if (!links.has(callee.name.text)) return undefined;
  return root.node === unwrapAll(callee.expression) && !readsState(component, names, inner) ? { kind: "source", node: inner } : root;
}

// The names a source starts from, through the derived constants the build evaluates.
export function namesOfSource(component: ComponentWork, names: Names, source: Node): Identifier[] {
  let base = unwrapAll(source);
  while (isCallExpression(base) || isPropertyAccessExpression(base)) base = unwrapAll(base.expression);
  if (!isIdentifier(base)) return [];
  const own = names.get(base)?.own;
  const argument = own?.kind === "derived" ? component.syntax.derivedCalls.get(own.derived)?.arguments[0] : undefined;
  return argument === undefined ? [base] : [base, ...namesOfSource(component, names, argument)];
}

export function isChain(component: ComponentWork, names: Names, derived: DerivedConstant): boolean {
  const argument = component.syntax.derivedCalls.get(derived)?.arguments[0];
  if (argument === undefined || derived.mask === 0 || derived.accessors[0] !== "") return false;
  return rootOf(component, names, argument)?.kind === "source";
}

function resultOf(fn: ArrowFunction | FunctionExpression): Node | undefined {
  if (!isBlock(fn.body)) return fn.body;
  const returned: Node[] = [];
  walk(fn.body, (node) => {
    if (isFunctionLike(node)) return false;
    if (isReturnStatement(node) && node.expression !== undefined) returned.push(node.expression);
    return undefined;
  });
  return returned.length === 1 ? returned[0] : undefined;
}

function nameOfResult(result: Node | undefined): string {
  if (result === undefined) return "one of several results";
  if (isJsxFragment(result)) return "a fragment";
  if (isJsxElementLike(result)) return `the component \`<${jsxTagName(openingOf(result as SideElement))}>\``;
  return "an expression";
}

const openingOf = (element: SideElement): JsxTagged => (isJsxElement(element) ? element.openingElement : element);

function rowOf(work: Work, callback: ArrowFunction | FunctionExpression): SideElement | undefined {
  const returned = resultOf(callback);
  const result = returned === undefined ? undefined : unwrapAll(returned);
  if (result === undefined || !(isJsxElement(result) || isJsxSelfClosingElement(result)) || !isHostElement(work.tags, openingOf(result))) {
    reportAt(work, ss1300, result ?? callback, nameOfResult(result));
    return undefined;
  }
  const opening = openingOf(result);
  const hidden = findJsxAttribute(opening, "hidden");
  if (hidden !== undefined) refuse(work, hidden, "A `hidden` attribute on the row of a projection, which sets it,", "none");
  if (findJsxAttribute(opening, "key") !== undefined) return result;
  reportAt(work, ss1301, opening.tagName, jsxTagName(opening));
  return undefined;
}

// The list of a `{…}` whose `.map()` reads state in what it is called on. `reported` stands for one that has an error.
export function listForm(work: Work, component: ComponentWork, names: Names, expression: JsxExpression): ListForm | "reported" | undefined {
  const site = expression.expression === undefined ? undefined : unwrapAll(expression.expression);
  if (site === undefined || !isCallExpression(site)) return undefined;
  const callback = mapCallbackOf(site);
  const callee = site.expression;
  if (callback === undefined || !isPropertyAccessExpression(callee) || !readsState(component, names, callee.expression)) return undefined;
  const list = callee.expression;
  const root = rootOf(component, names, list, work);
  if (root?.kind === "state") refuse(work, list, "A `.map()` over an array held in state", 5);
  if (root === undefined) {
    refuse(work, list, "A `.map()` over a value that is not a chain of `.filter()`, `.toSorted()`, `.toReversed()` and `.slice()` on a build-time array", "none");
  }
  if (root.kind !== "source") return "reported";
  if (callback.parameters.length > 2) refuse(work, callback, "The callback of a projection with a third parameter", "none");
  const row = rowOf(work, callback);
  return row === undefined ? "reported" : { site, list, source: root.node, row };
}

const noScript: ReadonlySet<string> = new Set(["textarea", "title", "option", "colgroup", "style", "script", "iframe", "noscript"]);

export function holdsIsland(work: Work, component: ComponentWork): boolean {
  const root = component.syntax.rootElement as SideElement;
  if (isJsxSelfClosingElement(root) || !component.rootHtml) return false;
  const names = hostNames(work.tags, openingOf(root)) ?? [];
  return !names.some((name) => noScript.has(name) || voidElements.has(name)) && !component.bindings.some(({ element, target }) => element === -1 && target.kind === "text");
}

export function checkListPosition(work: Work, component: ComponentWork, expression: JsxExpression): void {
  const root = component.syntax.rootElement as HostElement;
  const where = (place: string): never => refuse(work, expression, `A projection ${place}`, "none");
  if (!isHtml(work, expression, root)) where("inside `<svg>` or `<math>`");
  if (innerLoop(expression, root) !== undefined) where("inside a loop");
  if (placeOf(work, component, expression).count !== "one") where("that is not reached through host elements");
  if (!isJsxElement(expression.parent)) where("that is not a child of a host element");
}

export function setProjections(work: Work): void {
  for (const component of liveComponents(work)) {
    const { syntax } = component;
    for (const { list, reads } of syntax.bindings) {
      if (list === undefined) continue;
      const element = syntax.marked.get(list.row) as number;
      component.projections.push({
        element,
        site: rangeOf(list.site),
        list: rangeOf(list.list),
        row: rangeOf(list.row),
        source: rangeOf(list.source),
        optional: work.input.tree.text.slice(list.list.getStart(), list.site.arguments[0]?.getStart()).includes("?."),
        mask: reads,
        scope: component.elements.find(({ marker }) => marker === element)?.scope,
      });
    }
    component.projections.sort((a, b) => a.site.start - b.site.start);
  }
}

// The fields a pattern takes, or false for one that needs the whole value.
function readsOfPattern(pattern: ObjectBindingPattern, path: readonly string[], found: FieldRead[]): boolean {
  return pattern.elements.every((element) => {
    const { name } = element;
    const key = element.propertyName ?? name;
    if (element.dotDotDotToken !== undefined || key === undefined || !isIdentifier(key) || name === undefined) return false;
    const inner = [...path, key.text];
    if (isObjectBindingPattern(name)) return element.initializer === undefined && readsOfPattern(name, inner, found);
    if (!isIdentifier(name)) return false;
    found.push({ path: inner, key: undefined, node: name });
    return true;
  });
}

function readsOfItem(work: Work, names: Names, fn: ArrowFunction | FunctionExpression, indexed: boolean, found: FieldRead[]): boolean {
  if (fn.parameters.length > 2) return false;
  if (isFunctionExpression(fn) && identifiersIn(fn).some(({ text }) => text === "arguments")) return false;
  return fn.parameters.every((parameter, index) => {
    if (parameter.dotDotDotToken !== undefined) return false;
    const { name } = parameter;
    if (index === 1 && indexed) return true;
    if (isObjectBindingPattern(name)) return readsOfPattern(name, [], found);
    if (!isIdentifier(name)) return false;
    const start = name.getStart();
    return identifiersIn(fn).every((id) => id === name || names.get(id)?.declaration?.start !== start || readOfItem(work, id, found));
  });
}

function readOfItem(work: Work, id: Identifier, found: FieldRead[]): boolean {
  if (assignmentOf(accessedFrom(id)) !== undefined) {
    reportCaptureAssigned(work, accessedFrom(id), id.text);
    return true;
  }
  const { chain, path, key } = chainOf(work, id);
  if ((path.length === 0 && key === undefined) || path.includes("__proto__")) return false;
  found.push({ path, key, node: key === undefined ? chain : chain.parent });
  return true;
}

// Collects the fields read of each item in every use of an array, or answers false when a use needs the whole item.
function followUse(work: Work, component: ComponentWork, names: Names, from: Node, found: FieldRead[]): boolean {
  const { syntax } = component;
  let node = from;
  while (isWrapper(node.parent)) node = node.parent;
  const { parent } = node;
  if (isPropertyAccessExpression(parent) && parent.expression === node) {
    const method = parent.name.text;
    if (method === "length") return true;
    const call = parent.parent;
    if (!isCallExpression(call) || call.expression !== parent) return false;
    if (syntax.bindings.some(({ list }) => list?.site === call)) return true;
    if (!links.has(method)) return false;
    if (method === "filter" || method === "toSorted") {
      const callback = call.arguments[0];
      if (callback === undefined || !(isArrowFunction(callback) || isFunctionExpression(callback))) return false;
      if (!readsOfItem(work, names, callback, method === "filter", found)) return false;
    }
    return followUse(work, component, names, call, found);
  }
  for (const [derived, call] of syntax.derivedCalls) {
    if (call.arguments[0] !== node) continue;
    if (derived.accessors[0] !== "") return false;
    const start = derived.declaration.start;
    const uses = identifiersIn(component.fn).filter((id) => {
      const own = names.get(id)?.own;
      return own?.kind === "derived" && own.derived === derived && id.getStart() !== start;
    });
    return uses.every((id) => followUse(work, component, names, id, found));
  }
  return false;
}

export function fieldsOfItems(work: Work, component: ComponentWork, names: Names, source: Node): FieldRead[] | undefined {
  const found: FieldRead[] = [];
  return followUse(work, component, names, source, found) ? found : undefined;
}
