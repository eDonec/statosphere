import type { Diagnostic } from "../diagnostics/index.ts";
import ss1002 from "../diagnostics/ss1002.ts";
import ss1003 from "../diagnostics/ss1003.ts";
import ss1130 from "../diagnostics/ss1130.ts";
import ss1131 from "../diagnostics/ss1131.ts";
import ss1132 from "../diagnostics/ss1132.ts";
import ss1133 from "../diagnostics/ss1133.ts";
import { isChanged } from "./state.ts";
import ss1134 from "../diagnostics/ss1134.ts";
import {
  genericProps,
  propAt,
  isShorthandRead,
  type ArrowFunction,
  type ComponentFunction,
  callsAtLoad,
  type FunctionExpression,
  type Identifier,
  identifiersIn,
  isAwaitExpression,
  isBinaryExpression,
  isElementAccessExpression,
  isExportSpecifier,
  isEnumDeclaration,
  exportsOf,
  declarationIn,
  keeping,
  namespaceExports,
  namespaceImports,
  ranExports,
  isCallExpression,
  isIdentifier,
  isBindingElement,
  isConditionalExpression,
  isIfStatement,
  type ParameterDeclaration,
  isImportDeclaration,
  optionalPropAt,
  isObjectBindingPattern,
  isLiteralInitialiser,
  handlerIn,
  isPlacedFunction,
  isPropertyAccessExpression,
  isJsxExpression,
  isJsxElementLike,
  isJsxSpreadAttribute,
  isStringLiteral,
  isVariableDeclaration,
  isMapCallback,
  attributeValue,
  isHandlerName,
  isJsxAttribute,
  jsxAttributeName,
  jsxOpenings,
  type JsxTagged,
  jsxTagName,
  moduleConstants,
  moduleExports,
  type Node,
  type PropertyAccessExpression,
  SyntaxKind,
  type Statement,
  topLevelNames,
  unwrap,
  unwrapAll,
  type VariableDeclaration,
  walk,
  declarationAround,
  runeOf,
  isHandlerProp,
  wrapped,
} from "../ts/nodes.ts";
import type { Type } from "../ts/queries.ts";
import type { DeclarationSite } from "../ts/session.ts";
import { bindingAt, assignmentOf, holdsJsx, isCallee, isClientRegion, readMask, regionOf } from "./classify.ts";
import { isFunctionLike, ownNodes, placeOf } from "./components.ts";
import { type Change, changedAtLoad, changeOf, type Changes, changeWithin } from "./changed.ts";
import { givenTo, isCalledBy } from "./live-props.ts";
import { isTested } from "./facts.ts";
import { failedIn, readsFailed } from "./failed.ts";
import {
  attempt,
  type ComponentWork,
  contains,
  type HostElement,
  liveComponents,
  type Own,
  rangeOf,
  reportAt,
  reportForm,
  rootedComponents,
  type Work,
  type TakenWork,
  isRefusedIn,
} from "./index.ts";
import { fieldsOfItems, holdsIsland, namesOfSource } from "./lists.ts";
import type { ChannelWork } from "./shared.ts";
import { declaresStore } from "./stores.ts";
import { innerLoop } from "./markers.ts";
import { isHostElement } from "./tags.ts";
import type { Capture, ComponentModel, LeftOut, Range, Shape, StateVariable } from "./model.ts";

export function iterationCaptures(component: ComponentModel, marker: number): Capture[] {
  return component.captures.filter((c) => c.scope === "iteration" && c.element === marker).sort((a, b) => a.slot - b.slot);
}

export function dataVForm(shapes: readonly Shape[]): "s" | "n" | "j" {
  if (shapes.length === 1 && shapes[0] === "string") return "s";
  if (shapes.length === 1 && shapes[0] === "number") return "n";
  return "j";
}

export type NameClass = "own" | "local" | "bundled" | "global" | "instance" | "iteration" | "row" | "node";

export interface NameInfo {
  class: NameClass;
  declaration: DeclarationSite | undefined;
  own: Own | undefined;
}

export type Names = ReadonlyMap<Node, NameInfo>;

const importKinds: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.ImportSpecifier,
  SyntaxKind.ImportClause,
  SyntaxKind.NamespaceImport,
]);

export function isNodeModule(specifier: string): boolean {
  return specifier.startsWith("node:");
}

function topStatementAt(work: Work, offset: number): Statement | undefined {
  return work.input.tree.statements.find((statement) => statement.getStart() <= offset && offset < statement.end);
}

function functionAncestors(node: Node, stop: Node | undefined): Node[] {
  const found: Node[] = [];
  for (let current = node.parent; current !== undefined && current !== stop; current = current.parent) {
    if (isFunctionLike(current)) found.push(current);
    if (current.kind === SyntaxKind.SourceFile) break;
  }
  return found;
}

function isLoopCallback(component: ComponentWork, fn: Node): boolean {
  return isMapCallback(fn) && regionOf(component, fn).kind === "jsx" && holdsJsx(fn);
}

function readsGlobalProcess(node: Node): boolean {
  const parent = node.parent;
  if (!isIdentifier(node) || node.text !== "globalThis") return false;
  if (isPropertyAccessExpression(parent)) return parent.expression === node && parent.name.text === "process";
  return (
    isElementAccessExpression(parent) &&
    parent.expression === node &&
    isStringLiteral(parent.argumentExpression) &&
    parent.argumentExpression.text === "process"
  );
}

function classOf(work: Work, node: Node, site: DeclarationSite | undefined): { class: NameClass; own: Own | undefined } {
  if (site?.start === undefined && (readsGlobalProcess(node) || (isIdentifier(node) && node.text === "process"))) {
    return { class: "node", own: undefined };
  }
  if (site === undefined) return { class: "global", own: undefined };
  if (site.start === undefined) {
    return { class: site.file.toLowerCase().includes("/@types/node/") ? "node" : "global", own: undefined };
  }
  const start = site.start;
  const component = liveComponents(work).findLast((c) => c.fn.getStart() <= start && start < c.fn.end);
  const within = (fn: Node): boolean => fn.getStart() <= start && start < fn.end;
  if (component !== undefined && contains(component.fn, node)) {
    const own = component.syntax.own.get(start);
    if (own !== undefined) return { class: "own", own };
    const owner = functionAncestors(node, component.fn).find(within);
    if (owner === undefined) return { class: "instance", own: undefined };
    return { class: isLoopCallback(component, owner) ? "iteration" : "local", own: undefined };
  }
  const inner = liveComponents(work).findLast(({ fn }) => contains(fn, node));
  // What the component around a function given to a tag holds is a value of the build for it.
  if (inner !== undefined && isPlacedFunction(inner.fn) && functionAncestors(inner.fn, undefined).some(within) && !within(inner.fn)) return { class: "instance", own: undefined };
  if (functionAncestors(node, undefined).some(within)) return { class: "local", own: undefined };
  if (importKinds.has(site.kind)) {
    const statement = topStatementAt(work, start);
    if (statement !== undefined && isImportDeclaration(statement) && isStringLiteral(statement.moduleSpecifier)) {
      if (isNodeModule(statement.moduleSpecifier.text)) return { class: "node", own: undefined };
    }
  }
  return { class: "bundled", own: undefined };
}

export function resolveNames(
  work: Work,
  nodes: readonly Node[],
  sites: readonly (readonly DeclarationSite[])[],
): Names {
  const names = new Map<Node, NameInfo>();
  nodes.forEach((node, index) => {
    const site = sites[index]?.[0];
    names.set(node, { ...classOf(work, node, site), declaration: site });
  });
  return names;
}

// What stands between the tags has no attributes to spread, so the call names the value. A function with a name may be given to several props.
function handedOn(fn: Node, name: string): string {
  const { parent: given } = wrapped(fn);
  if (!isJsxExpression(given)) return " that it calls the function with";
  return isJsxAttribute(given.parent) ? `: \`${given.parent.name.getText()}({ …, ...rest })\`` : `: \`children({ …, ${name} })\``;
}

function refuseAround(work: Work, node: Node, name: string, owner: string, fn: Node, called: boolean): void {
  reportForm(
    work,
    node,
    `\`${node.getText()}\` of \`${owner}\`, read in a function that another component calls,`,
    called
      ? `The function is a component of its own with its own script. The browser has to call \`${name}\` there, and a function reaches it only in the object that it is called with.`
      : "The function is a component of its own with its own script, which sees what the build knows there and nothing that changes in the browser.",
    `Give \`${name}\` to the component that calls the function, as an attribute, and let that component pass it on in the object${handedOn(fn, name)}.${called ? "" : " Or make a component of the part that needs it, with the state in it."}`,
  );
}

// The function that the browser would call: with a value that changes there, or in a handler. `checkCalledAround` finds the first of a prop.
function calledLater(names: Names, id: Node, inside: Node, props: Node | undefined): Node | undefined {
  const member = wrapped(id).parent;
  const called = props?.getText() === id.getText() && isPropertyAccessExpression(member) ? member : id;
  const call = wrapped(called).parent;
  if (!isCallExpression(call) || unwrap(call.expression) !== called) return undefined;
  const follows = called === id && [...identifiersIn(call)].some((one) => names.get(one)?.own?.kind === "state" || names.get(one)?.own?.kind === "derived");
  const later = follows || functionAncestors(id, inside).some((fn) => {
    const given = wrapped(fn).parent.parent;
    return given !== undefined && isJsxAttribute(given) && isHandlerProp(jsxAttributeName(given));
  });
  return later ? called : undefined;
}

// A function that a tag is given has a script of its own, so nothing that changes in the component around it reaches it.
export function checkPlaced(work: Work, names: Names): void {
  const placed = work.components.filter(({ fn }) => isPlacedFunction(fn));
  if (placed.length === 0) return;
  const owners = liveComponents(work);
  const refused = new Set<string>();
  for (const [node, { declaration }] of names) {
    const start = declaration?.start;
    const inner = start === undefined ? undefined : placed.findLast(({ fn }) => contains(fn, node));
    if (start === undefined || inner === undefined || (inner.fn.getStart() <= start && start < inner.fn.end)) continue;
    const owner = owners.findLast(({ fn }) => contains(fn, inner.fn) && fn.getStart() <= start && start < fn.end);
    const own = owner?.syntax.own.get(start);
    const key = `${inner.name}\n${start}`;
    const around = owner ?? work.components.findLast(({ fn }) => contains(fn, inner.fn) && fn !== inner.fn && fn.getStart() <= start && start < fn.end);
    if (around === undefined || own?.kind === "failed" || refused.has(key)) continue;
    const read = own === undefined ? calledLater(names, node, inner.fn, around.fn.parameters[0]?.name) : node;
    if (read === undefined) continue;
    refused.add(key);
    refuseAround(work, read, isPropertyAccessExpression(read) ? read.name.text : read.getText(), around.name, inner.fn, own === undefined || own.kind === "given");
  }
}

// What the browser computes as one value: an expression in the JSX, or what a constant is made from.
function computedWith(node: Node, fn: Node): Node | undefined {
  for (let inner = node; inner !== fn; inner = inner.parent) {
    const { parent } = inner;
    if (isFunctionLike(inner)) return undefined;
    if (isJsxExpression(parent) || isJsxSpreadAttribute(parent) || (isVariableDeclaration(parent) && parent.initializer === inner)) return inner;
  }
  return undefined;
}

function isCalledIn(read: Node, value: Node): boolean {
  let at = read;
  while (at !== value && !isCallExpression(at.parent) && (isBinaryExpression(at.parent) || isConditionalExpression(at.parent) || wrapped(at) !== at)) at = at.parent;
  return at !== value && isCallExpression(at.parent) && at.parent.expression === at;
}

function holdsProps(parameter: ParameterDeclaration, start: number): boolean {
  let found = isIdentifier(parameter.name);
  walk(parameter, (node) => {
    if (isBindingElement(node) && node.dotDotDotToken !== undefined && node.getStart() === start) found = true;
    return undefined;
  });
  return found;
}

// A function prop of the component around it reaches such a function only in the build, and what follows state is computed in the browser.
export function checkCalledAround(work: Work, names: Names): void {
  const around = work.components.map(({ fn, name }) => ({ fn, name, props: fn.parameters[0] }));
  for (const inner of liveComponents(work).filter(({ fn }) => isPlacedFunction(fn))) {
    const refused = new Set<string>();
    for (const id of identifiersIn(inner.fn)) {
      const start = names.get(id)?.declaration?.start;
      const owner = start === undefined ? undefined : around.findLast(({ fn, props }) => fn !== inner.fn && contains(fn, inner.fn) && props !== undefined && props.getStart() <= start && start < props.end);
      if (owner === undefined || work.components.findLast(({ fn }) => contains(fn, id))?.fn !== inner.fn) continue;
      const isWhole = holdsProps(owner.props as ParameterDeclaration, start as number);
      const read = isWhole ? id.parent : id;
      if (isWhole && !(isPropertyAccessExpression(read) && read.expression === id)) continue;
      const name = isPropertyAccessExpression(read) ? read.name.text : id.text;
      const value = computedWith(read, inner.fn);
      const attribute = value?.parent.parent;
      const isPassed = value !== undefined && unwrap(value) === read && attribute !== undefined && isJsxAttribute(attribute) && isCalledBy(work, attribute);
      const isMoving = value !== undefined && isCalledIn(read, value) && readMask(inner, names, value) !== 0;
      if ((!isPassed && !isMoving) || refused.has(name)) continue;
      refused.add(name);
      refuseAround(work, read, name, owner.name, inner.fn, true);
    }
  }
}

// A read of one field, by its path. A computed key ends the path, and its type names the fields.
export interface FieldRead {
  path: readonly string[];
  key: Node | undefined;
  base?: Node | undefined;
  node: Node;
}

export interface CapturedFields {
  each: boolean;
  reads: readonly FieldRead[];
}

interface Read {
  id: Identifier;
  chain: Node;
  path: readonly string[];
  key?: Node | undefined;
  // The array a projection starts from, with the fields read of its items, or undefined for the whole of each.
  source?: { items: readonly FieldRead[] | undefined };
}

export function accessedFrom(id: Node): Node {
  let node = id;
  while ((isPropertyAccessExpression(node.parent) || isElementAccessExpression(node.parent)) && node.parent.expression === node) node = node.parent;
  return node;
}

export function chainOf(work: Work, id: Identifier): { chain: Node; path: string[]; key: Node | undefined } {
  const text = work.input.tree.text;
  let chain: Node = id;
  const path: string[] = [];
  for (;;) {
    const parent = chain.parent;
    if (isElementAccessExpression(parent) && parent.expression === chain) {
      return { chain, path, key: parent.argumentExpression };
    }
    if (!isPropertyAccessExpression(parent) || parent.expression !== chain) break;
    const between = text.slice(chain.end, parent.name.getStart());
    if (between !== "." && between !== "?.") break;
    chain = parent;
    path.push(parent.name.text);
  }
  if (chain !== id && isCallee(chain)) {
    chain = (chain as PropertyAccessExpression).expression;
    path.pop();
  }
  return { chain, path, key: undefined };
}

function isProcessEnv(node: Node): boolean {
  const inner = unwrap(node);
  return (
    isPropertyAccessExpression(inner) &&
    inner.name.text === "env" &&
    isIdentifier(inner.expression) &&
    inner.expression.text === "process"
  );
}

interface Declared {
  declaration: VariableDeclaration;
  initialiser: Node;
  key: string | undefined;
}

const ownVariables = keeping((fn: ComponentFunction): readonly VariableDeclaration[] => {
  const found: VariableDeclaration[] = [];
  ownNodes(fn, (node) => {
    if (isVariableDeclaration(node)) found.push(node);
    return undefined;
  });
  return found;
});

// With `module`, module-scope declarations are followed too.
export function declaredAt(component: ComponentWork, start: number, module?: Work): Declared | undefined {
  const names = ({ name }: VariableDeclaration): boolean => name.getStart() <= start && start < name.end;
  let found = ownVariables(component.fn).find(names);
  if (found === undefined && isPlacedFunction(component.fn)) {
    for (const outer of functionAncestors(component.fn, undefined)) {
      walk(outer, (node) => {
        if (found !== undefined) return false;
        if (isVariableDeclaration(node) && names(node)) found = node;
        return undefined;
      });
    }
  }
  const statement = found === undefined && module !== undefined ? topStatementAt(module, start) : undefined;
  if (statement !== undefined) walk(statement, (node) => {
    if (found !== undefined || isFunctionLike(node)) return false;
    if (isVariableDeclaration(node) && names(node)) found = node;
    return undefined;
  });
  if (found?.initializer === undefined) return undefined;
  const pattern = found.name;
  if (!isObjectBindingPattern(pattern)) return { declaration: found, initialiser: found.initializer, key: undefined };
  const element = pattern.elements.find((e) => e.getStart() <= start && start < e.end);
  const key = element?.propertyName ?? element?.name;
  return { declaration: found, initialiser: found.initializer, key: key !== undefined && isIdentifier(key) ? key.text : undefined };
}

function isEnvObject(component: ComponentWork, names: Names, node: Node, module?: Work): boolean {
  const inner = unwrap(node);
  if (isProcessEnv(inner)) return true;
  const name = isIdentifier(inner) ? names.get(inner) : undefined;
  const start = name?.declaration?.start;
  if ((name?.class !== "instance" && (name?.class !== "bundled" || module === undefined)) || start === undefined) return false;
  const declared = declaredAt(component, start, module);
  if (declared === undefined) return false;
  const value = unwrap(declared.initialiser);
  if (isIdentifier(declared.declaration.name)) return isProcessEnv(value);
  return declared.key === "env" && isIdentifier(value) && value.text === "process";
}

function publicOr(variable: string): string | undefined {
  return variable.startsWith("PUBLIC_") ? undefined : variable;
}

function envIn(component: ComponentWork, names: Names, root: Node, seen: Set<number>, module?: Work): string | undefined {
  let found: string | undefined;
  walk(root, (node) => {
    if (found !== undefined) return false;
    if (isEnvObject(component, names, node, module)) {
      const parent = node.parent;
      if (isPropertyAccessExpression(parent) && parent.expression === node) found = publicOr(parent.name.text);
      else if (isElementAccessExpression(parent) && parent.expression === node && isStringLiteral(parent.argumentExpression)) {
        found = publicOr(parent.argumentExpression.text);
      } else found = "";
      return false;
    }
    const name = isIdentifier(node) ? names.get(node) : undefined;
    const next = name?.declaration?.start;
    if (next === undefined) return undefined;
    const followed = name?.class === "instance" || name?.own?.kind === "derived" || (name?.class === "bundled" && module !== undefined);
    if (followed) found = envVariable(component, names, next, seen, [], module);
    return undefined;
  });
  return found;
}

function envVariable(
  component: ComponentWork,
  names: Names,
  start: number,
  seen: Set<number>,
  path: readonly string[] = [],
  module?: Work,
): string | undefined {
  if (seen.has(start)) return undefined;
  seen.add(start);
  const declared = declaredAt(component, start, module);
  if (declared === undefined) return undefined;
  const { declaration, initialiser, key } = declared;
  const value = unwrap(initialiser);
  const objectPattern = isObjectBindingPattern(declaration.name);
  if (objectPattern && key !== undefined && isEnvObject(component, names, initialiser, module)) return publicOr(key);
  const alias = objectPattern ? key === "env" && isIdentifier(value) && value.text === "process" : isEnvObject(component, names, initialiser, module);
  if (alias) return publicOr(path[0] ?? "");
  return envIn(component, names, initialiser, seen, module);
}

function nodeName(work: Work, id: Identifier, name: NameInfo): string {
  if (readsGlobalProcess(id)) return "`globalThis.process`";
  const start = name.declaration?.start;
  const statement = start === undefined ? undefined : topStatementAt(work, start);
  if (statement !== undefined && isImportDeclaration(statement) && isStringLiteral(statement.moduleSpecifier)) {
    return `\`${id.text}\` from \`${statement.moduleSpecifier.text}\``;
  }
  return `\`${id.text}\``;
}

export function nodeImport(file: string, start: number, end: number, specifier: string): Diagnostic {
  const what = `\`${specifier}\``;
  return { code: ss1134.code, severity: ss1134.severity, file, start, end, message: ss1134.message(what), fix: ss1134.fix(what, isNodeModule(specifier) ? undefined : specifier) };
}

function reportJsx(work: Work, component: ComponentWork, root: Node): void {
  walk(root, (node) => {
    if (!isJsxElementLike(node)) return undefined;
    if (failedIn(component, node)) return false;
    component.syntax.failed.add(node);
    const [tag] = jsxOpenings(node);
    reportAt(work, ss1134, node, tag === undefined ? "`<>…</>`" : `\`<${jsxTagName(tag)}>\``, undefined, true, work.input.part);
    return false;
  });
}

// JSX that a handler, an effect or a fetcher would make in the browser. That of a client function is found once the function is known to be one.
export function findClientJsx(work: Work): void {
  for (const component of liveComponents(work)) {
    const { handlers, gives, provided, lifecycle } = component.syntax;
    const roots = [...handlers.map(({ value }) => value), ...[...gives, ...provided].map(({ value }) => value), ...lifecycle.map(({ fn }) => fn), ...component.resources.map(({ fn }) => fn.fn)];
    for (const root of roots) if (root !== undefined) reportJsx(work, component, root);
  }
}

function clientIdentifiers(component: ComponentWork): Identifier[] {
  const found: Identifier[] = [];
  ownNodes(component.fn, (node) => {
    if (!isIdentifier(node)) return undefined;
    if (isClientRegion(component, regionOf(component, node), node)) found.push(node);
    return undefined;
  });
  return found;
}

export function reportCaptureAssigned(work: Work, at: Node, name: string, initial?: string): void {
  reportAt(work, ss1133, at, name, initial);
}

function initialOf(component: ComponentWork, start: number | undefined): string | undefined {
  const declared = start === undefined ? undefined : declaredAt(component, start);
  if (declared === undefined || !isIdentifier(declared.declaration.name)) return undefined;
  const text = declared.initialiser.getText();
  return text.includes("\n") ? undefined : text;
}

interface Found {
  first: number;
  capture: Omit<Capture, "slot">;
  node: Node | undefined;
  fields?: CapturedFields | undefined;
  // Where a condition may narrow its type: every read, with the name where it is declared.
  narrowed?: readonly Node[];
  state?: StateVariable;
  channel?: ChannelWork;
  taken?: TakenWork;
}

function fieldsRead(reads: readonly Read[], depth: number): CapturedFields | undefined {
  const deeper = reads.filter(({ path }) => path.length > depth);
  const here = reads.filter(({ path }) => path.length === depth);
  if (here.some(({ key, source }) => key === undefined && source === undefined)) return undefined;
  const sources = here.filter(({ source }) => source !== undefined);
  if (sources.length === 0) {
    if (here.every(({ key }) => key === undefined)) return undefined;
    return { each: false, reads: reads.map(({ chain, path, key }) => ({ path: path.slice(depth), key, base: key && chain, node: key === undefined ? chain : chain.parent })) };
  }
  const lengths = deeper.every(({ path }) => path.length === depth + 1 && path[depth] === "length");
  if (sources.length < here.length || !lengths || sources.some(({ source }) => source?.items === undefined)) return undefined;
  return { each: true, reads: sources.flatMap(({ source }) => source?.items ?? []) };
}

// More than one for a read in a constant of the callback, which each element computes where it reads that constant.
function elementsOfRead(component: ComponentWork, names: Names, node: Node): Node[] {
  const region = regionOf(component, node);
  if (region.kind === "handler") return [region.handler.element];
  if (region.kind === "given") return [region.given.element];
  if (region.kind === "jsx") return [bindingAt(component, region.expression, node)?.element].filter((element) => element !== undefined);
  if (region.kind !== "derived" || !component.loopConstants.includes(region.derived)) return [];
  const users = identifiersIn(component.fn).filter((id) => {
    const own = names.get(id)?.own;
    return own?.kind === "derived" && own.derived === region.derived;
  });
  return [...new Set(users.flatMap((id) => elementsOfRead(component, names, id)))];
}

function declaringLoop(id: Identifier, start: number): ArrowFunction | FunctionExpression | undefined {
  for (let current = id.parent; current.kind !== SyntaxKind.SourceFile; current = current.parent) {
    if (isMapCallback(current) && current.getStart() <= start && start < current.end) return current;
  }
  return undefined;
}

function isIndexOf(loop: ArrowFunction | FunctionExpression, start: number): boolean {
  const index = loop.parameters[1]?.name;
  return index !== undefined && isIdentifier(index) && index.getStart() === start;
}

const joining: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.AmpersandAmpersandToken, SyntaxKind.BarBarToken, SyntaxKind.QuestionQuestionToken]);

function testedNames(fn: Node): ReadonlySet<string> {
  const found = new Set<string>();
  walk(fn, (node) => {
    const test = isConditionalExpression(node) ? node.condition : isIfStatement(node) ? node.expression : isBinaryExpression(node) && joining.has(node.operatorToken.kind) ? node.left : undefined;
    if (test !== undefined) for (const { text } of identifiersIn(test)) found.add(text);
    return undefined;
  });
  return found;
}

function chainCaptures(component: ComponentWork, names: Names, groups: Iterable<Read[]>, scope: Capture["scope"]): Found[] {
  const found: Found[] = [];
  const tested = testedNames(component.fn);
  const declared = (id: Identifier): Node[] => {
    const start = names.get(id)?.declaration?.start;
    const found: Node[] = [];
    if (start !== undefined) walk(component.fn, (node) => {
      if (isIdentifier(node) && node.text === id.text && node.getStart() >= start && found.length === 0) found.push(node);
      return found.length > 0 || node.end <= start ? false : undefined;
    });
    return found;
  };
  const base = { scope, element: undefined, shape: "general" as const, pick: undefined, optional: false, built: false };
  for (const reads of groups) {
    const chains: Read[] = [];
    for (const read of [...reads].sort((a, b) => a.path.length - b.path.length)) {
      if (!chains.some((kept) => kept.path.every((part, index) => read.path[index] === part))) chains.push(read);
    }
    for (const kept of chains) {
      const mine = reads.filter((read) => kept.path.every((part, index) => read.path[index] === part));
      const firstRead = mine.reduce((a, b) => (a.id.getStart() <= b.id.getStart() ? a : b));
      const prefix = (read: Read): Node => {
        let node: Node = read.chain;
        for (let extra = read.path.length - kept.path.length; extra > 0; extra -= 1) {
          node = (node as PropertyAccessExpression).expression;
        }
        return node;
      };
      const fields = fieldsRead(mine, kept.path.length);
      found.push({
        first: firstRead.id.getStart(),
        capture: { ...base, expression: rangeOf(kept.chain), reads: mine.map((read) => ({ start: read.id.getStart(), end: prefix(read).end })), offset: firstRead.id.getStart() },
        node: kept.chain,
        ...(scope === "instance" && fields === undefined && tested.has(kept.id.text) && { narrowed: [...mine.map(prefix), ...declared(kept.id)] }),
        fields,
      });
    }
  }
  return found;
}

function addGrouped<K>(groups: Map<K, Read[]>, key: K, read: Read): void {
  const list = groups.get(key) ?? [];
  list.push(read);
  groups.set(key, list);
}

function builtSources(work: Work, component: ComponentWork, names: Names, sources: readonly Node[]): Found[] {
  const text = (node: Node): string => work.input.tree.text.slice(node.getStart(), node.end);
  const groups = new Map<string, Node[]>();
  for (const source of sources) groups.set(text(source), [...(groups.get(text(source)) ?? []), source]);
  return [...groups.values()].flatMap((group): Found[] => {
    const node = group[0] as Node;
    const variable = envIn(component, names, node, new Set(), work);
    if (variable !== undefined) {
      reportAt(work, ss1132, node, text(node), variable);
      return [];
    }
    const items = group.map((source) => fieldsOfItems(work, component, names, source));
    const whole = items.some((fields) => fields === undefined);
    const reads = group.map(rangeOf);
    const capture = { scope: "instance" as const, element: undefined, expression: rangeOf(node), reads, offset: node.getStart(), shape: "general" as const, pick: undefined, optional: false, built: true };
    return [{ first: node.getStart(), capture, node, fields: whole ? undefined : { each: true, reads: items.flatMap((fields) => fields ?? []) } }];
  });
}

// `const own = id ?? $id()` runs again in the browser, which has no ids to give.
function idsIn(work: Work, component: ComponentWork): Found[] {
  return component.derived.filter(({ declaration, reads }) => work.derive.has(declaration.start) && reads.length > 0).flatMap((derived) => {
    const calls: Node[] = [];
    walk(component.syntax.derivedCalls.get(derived)?.arguments[0] as Node, (node) => {
      if (isFunctionLike(node)) return false;
      if (runeOf(node) === "$id") calls.push(node);
      return undefined;
    });
    return calls.map((node): Found => {
      const range = rangeOf(node);
      return { first: range.start, node, capture: { scope: "instance", element: undefined, expression: range, reads: [range], offset: range.start, shape: "general", pick: undefined, optional: false, built: true, id: true } };
    });
  });
}

// Whether the build called the function that a use gives, or the browser writes the text.
function writtenIn(component: ComponentWork): Found[] {
  return component.syntax.bindings.flatMap(({ written }): Found[] => {
    if (written === undefined) return [];
    const range = rangeOf(written.test);
    return [{ first: range.start, node: undefined, capture: { scope: "instance", element: undefined, expression: range, reads: [], offset: range.start, shape: "general", pick: undefined, optional: false, built: true, written: written.side } }];
  });
}

// A context that is followed has its provider in its name, so what else the browser asks of it is written by the build: whether it is there at all, and a field that nothing follows.
function askedOf(asked: readonly Identifier[]): Found[] {
  const groups = new Map<string, Node[]>();
  for (const id of asked) {
    const text = isTested(id) ? `${id.text} && 1` : `${id.text} ? ${id.text}.${(wrapped(id).parent as PropertyAccessExpression).name.text} : null`;
    groups.set(text, [...(groups.get(text) ?? []), isTested(id) ? id : wrapped(id).parent]);
  }
  return [...groups].map(([text, nodes]): Found => {
    const [node] = nodes as [Node];
    const range = rangeOf(node);
    const isField = isPropertyAccessExpression(node);
    const isExact = nodes.some((read) => {
      const { parent } = wrapped(read);
      return isBinaryExpression(parent) && [SyntaxKind.EqualsEqualsEqualsToken, SyntaxKind.ExclamationEqualsEqualsToken].includes(parent.operatorToken.kind);
    });
    return { first: range.start, node: isField ? node : undefined, capture: { scope: "instance", element: undefined, expression: range, reads: nodes.map(rangeOf), offset: range.start, shape: "general", pick: undefined, optional: !isField && isExact, built: true, text } };
  });
}

// Client code that reads the array behind a source the build cuts would get a second copy of it, with the rows left out.
function checkPartialRead(work: Work, names: Names, partial: readonly Identifier[], id: Identifier): void {
  const name = names.get(id);
  const start = name?.declaration?.start;
  const base = start === undefined ? undefined : partial.find((other) => names.get(other)?.declaration?.start === start);
  if (base === undefined || start === id.getStart()) return;
  if (name?.own?.kind === "derived") {
    const { reads } = name.own.derived;
    if (reads.some(({ range }) => range.start === id.getStart())) {
      reportForm(
        work,
        id,
        `A client read of \`${id.text}\`, a \`$derived\` that reads no state and starts a projection, where a plain \`const\` is compiled,`,
        "The browser would get a second copy of the list, with the rows left out.",
        `Declare it without the rune, since it never changes: \`const ${id.text} = …;\`.`,
      );
    }
    return;
  }
  const { path, key } = chainOf(work, id);
  const whole = chainOf(work, base).path;
  if ((key === undefined ? path.length <= whole.length : path.length === whole.length) && path.every((part, at) => whole[at] === part)) {
    reportForm(
      work,
      id,
      `A client read of the whole of \`${id.text}\`, which the build cuts before a projection starts from it,`,
      "The page holds only the part of the list that the projection shows, so the whole of it is not in the browser.",
      `Take what the client code needs into a value of its own, such as \`const total = ${id.text}.length;\`, or start the projection from \`${id.text}\` itself and cut it with \`.slice()\` there.`,
    );
  }
}

// The build gives out the ids, so a call in code of the browser has nothing to answer it.
function reportClientIds(work: Work, component: ComponentWork): void {
  const { bindings, initials } = component.syntax;
  const starts = work.input.part === undefined ? [] : [...initials.values()];
  ownNodes(component.fn, (node) => {
    if (runeOf(node) !== "$id" || failedIn(component, node)) return undefined;
    if (idsIn(work, component).some((found) => found.node === node)) return undefined;
    if (!isClientRegion(component, regionOf(component, node), node) && !starts.some((start) => contains(start, node))) return undefined;
    const inRow = bindings.some(({ clientList }) => clientList?.site !== undefined && contains(clientList.site, node));
    reportForm(
      work,
      node,
      inRow ? "`$id()` in a row of a client list" : "`$id()` in code that runs in the browser",
      "The ids are given out by the build, and the browser has no `$id`.",
      inRow
        ? "Make the row, or the element that needs the id, a component of its own with `const id = $id();` in its body. Each new row then gets its own id."
        : "Write `const id = $id();` in the body of the component and use `id` here.",
      work.input.part,
    );
    return undefined;
  });
}

function componentCaptures(work: Work, component: ComponentWork, names: Names, bundled: Identifier[]): void {
  const { syntax } = component;
  for (const { fn, client } of syntax.bodyFunctions) if (client) reportJsx(work, component, fn);
  reportClientIds(work, component);
  const root = syntax.rootElement as HostElement;
  const instance = new Map<number, Read[]>();
  const iteration = new Map<Node, Map<number, Read[]>>();
  const secrets = new Set<number>();
  const asked: Identifier[] = [];
  const sources = [...new Set(syntax.bindings.flatMap(({ list }) => (list === undefined ? [] : [list.source])))];
  const plain = sources.flatMap((source) => {
    let base = source;
    while (isPropertyAccessExpression(base)) base = base.expression;
    const name = isIdentifier(base) ? names.get(base) : undefined;
    if (!isIdentifier(base) || (name?.class !== "instance" && name?.class !== "bundled")) return [];
    return [{ source, start: name.declaration?.start, path: chainOf(work, base).path }];
  });
  const built = sources.filter((source) => !plain.some((entry) => entry.source === source));
  const isCapturedModule = (name: NameInfo, path: readonly string[]): boolean =>
    name.class === "bundled" && plain.some((entry) => entry.start === name.declaration?.start && entry.path.every((part, at) => path[at] === part));
  const partial = built.flatMap((source) => namesOfSource(component, names, source));
  const started = work.input.part === undefined ? [] : [...syntax.initials.values()].flatMap((initial) => identifiersIn(initial));
  const read = [...clientIdentifiers(component), ...started].filter((id) => !built.some((source) => contains(source, id)));
  for (const kind of ["derived", undefined]) {
    for (const id of read) if (names.get(id)?.own?.kind === kind) checkPartialRead(work, names, partial, id);
  }
  for (const id of read) {
    const name = names.get(id);
    if (name === undefined) continue;
    if (name.class === "node") {
      reportAt(work, ss1134, id, nodeName(work, id, name), undefined, false, work.input.part);
      continue;
    }
    const captured = isCapturedModule(name, chainOf(work, id).path);
    if (name.class === "bundled" && !captured) bundled.push(id);
    if (name.class !== "instance" && name.class !== "iteration" && !captured) continue;
    if (assignmentOf(id) !== undefined) {
      reportCaptureAssigned(work, id, id.text, name.class === "instance" ? initialOf(component, name.declaration?.start) : undefined);
      continue;
    }
    const { chain, path, key: computed } = chainOf(work, id);
    if (assignmentOf(accessedFrom(id)) !== undefined) {
      reportCaptureAssigned(work, accessedFrom(id), id.text);
      continue;
    }
    const key = name.declaration?.start ?? id.getStart();
    const variable = envVariable(component, names, key, new Set(), path, captured ? work : undefined);
    if (variable !== undefined) {
      if (!secrets.has(key)) {
        secrets.add(key);
        reportAt(work, ss1132, id, id.text, variable);
      }
      continue;
    }
    if (name.class === "instance" && syntax.consumers.has(key) && component.channels.some(({ kind, name: read }) => kind === "context" && read === id.text)) {
      const around = wrapped(id).parent;
      if (isTested(id) || (isPropertyAccessExpression(around) && (around.expression !== id || isCallee(around)))) {
        asked.push(id);
        continue;
      }
    }
    if (name.class !== "iteration") {
      const source = sources.includes(chain) ? { items: fieldsOfItems(work, component, names, chain) } : undefined;
      addGrouped(instance, key, { id, chain, path, key: computed, ...(source && { source }) });
      continue;
    }
    const elements = elementsOfRead(component, names, id);
    const loop = declaringLoop(id, key);
    if (elements.length === 0 || loop === undefined || elements.some((element) => innerLoop(element, root) !== loop)) {
      let holder: Node = id;
      while (holder.parent !== root && !isJsxExpression(holder)) holder = holder.parent;
      if (isRefusedIn(work, holder)) continue;
      reportForm(
        work,
        id,
        "Client code that reads a name of an outer loop's callback",
        "The page keeps what each element of the innermost loop needs, and nothing of the loops around it.",
        `Put \`${id.text}\` in the items of the inner loop, \`inner.map((item) => ({ ...item, ${id.text} }))\`, or make the inner loop a component that takes \`${id.text}\` as a prop.`,
      );
      continue;
    }
    for (const element of elements) {
      if (isIndexOf(loop, key)) {
        const index = syntax.loopIndex.get(element) ?? { name: id.text, reads: [] };
        index.reads.push(rangeOf(id));
        syntax.loopIndex.set(element, index);
        continue;
      }
      const groups = iteration.get(element) ?? new Map<number, Read[]>();
      addGrouped(groups, key, { id, chain, path, key: computed });
      iteration.set(element, groups);
    }
  }

  const found = [...chainCaptures(component, names, instance.values(), "instance"), ...builtSources(work, component, names, built), ...idsIn(work, component), ...writtenIn(component), ...askedOf(asked)];
  for (const [state, argument] of syntax.initials) {
    if (isLiteralInitialiser(argument) || isUndefined(names, argument) || readsFailed(names, argument) || failedIn(component, argument)) continue;
    const variable = envIn(component, names, argument, new Set());
    if (variable !== undefined) {
      reportAt(work, ss1132, argument, state.name, variable);
      continue;
    }
    if (work.input.part !== undefined) continue;
    const isHeld = isJsxSpreadAttribute(argument.parent);
    found.push({
      first: argument.getStart(),
      capture: { scope: "instance", element: undefined, expression: state.initialiser, reads: [], offset: argument.getStart(), shape: "general", pick: undefined, optional: false, built: false, ...(state.absent && { absent: true }) },
      node: isHeld ? undefined : argument,
      state,
    });
    if (isHeld) syntax.unbounded = true;
  }
  for (const taken of work.input.part === undefined ? component.takes : []) {
    const [first] = taken.reads;
    if (isHandlerName(taken.prop) || first === undefined) continue;
    const read = identifiersIn(component.fn).find((id) => id.getStart() === first.range.start);
    if (read === undefined) continue;
    const node = read.end === first.range.end ? read : read.parent;
    const capture = { scope: "instance" as const, element: undefined, expression: first.range, reads: [], offset: first.range.start, shape: "general" as const, pick: undefined, optional: true, called: true as const, built: true };
    found.push({ first: first.range.start, capture, node, taken });
  }
  for (const channel of component.channels) {
    if (channel.kind !== "context" || channel.followed === undefined) continue;
    const at = { start: channel.fields[0]?.state?.declaration.start ?? 0, end: channel.fields[0]?.state?.declaration.start ?? 0 };
    const capture = { scope: "instance" as const, element: undefined, expression: at, reads: [], offset: at.start, shape: "general" as const, pick: undefined, optional: false, built: true };
    found.push({ first: Number.POSITIVE_INFINITY, capture, node: undefined, channel });
  }
  const keep = (entries: Found[], element: Node | undefined): void => {
    entries.sort((a, b) => a.first - b.first);
    entries.forEach((entry, slot) => {
      const capture: Capture = { ...entry.capture, slot };
      component.captures.push(capture);
      if (entry.node !== undefined) syntax.captureNodes.set(capture, entry.node);
      if (entry.fields !== undefined) syntax.captureFields.set(capture, entry.fields);
      if (entry.narrowed !== undefined) syntax.captureNarrowed.set(capture, entry.narrowed);
      if (element !== undefined) syntax.captureElements.set(capture, element);
      if (element !== undefined) return;
      if (entry.state !== undefined) entry.state.capture = slot;
      if (entry.channel !== undefined) entry.channel.capture = slot;
      if (entry.taken !== undefined) entry.taken.capture = slot;
    });
  };
  keep(found, undefined);
  const elements = [...iteration.keys()].sort((a, b) => a.getStart() - b.getStart());
  for (const element of elements) keep(chainCaptures(component, names, (iteration.get(element) as Map<number, Read[]>).values(), "iteration"), element);
}

export function awaitIn(root: Node): Node | undefined {
  let found: Node | undefined;
  walk(root, (node) => {
    if (found !== undefined || (node !== root && isFunctionLike(node))) return false;
    if (isAwaitExpression(node)) found = node;
    return undefined;
  });
  return found;
}

export const holdsAwait = (root: Node): boolean => awaitIn(root) !== undefined;

interface Step {
  statement: Statement;
  read: { id: Identifier; origin: Identifier } | undefined;
  // What an export that none reads leads here by.
  via?: string;
}

type Reason = Pick<LeftOut, "reason" | "movable" | "changed">;

function isStatosphere(specifier: string): boolean {
  return specifier === "statosphere" || (specifier.startsWith("statosphere/") && specifier !== "statosphere/mount");
}

function noteRead(work: Work, statement: Statement, { text }: Identifier): void {
  const { clientReads } = work.module;
  if (isImportDeclaration(statement) && !clientReads.includes(text)) clientReads.push(text);
}

// Marks what client code reads with what that reads in turn. Of an export that none reads it says why the client variant cannot have it.
function mark(work: Work, names: Names, marked: Set<Statement>, queue: Step[], changes: Changes): Reason | undefined {
  const reported = new Set<Change>();
  const refuseChanged = (change: Change, { text }: Identifier, origin: Identifier, statement: Statement): void => {
    if (!reported.has(change)) reportAt(work, ss1134, origin, "", undefined, false, work.input.part, { ...change, name: text, imported: isImportDeclaration(statement) });
    reported.add(change);
  };
  for (let next = queue.pop(); next !== undefined; next = queue.pop()) {
    const { statement, read, via } = next;
    const because = (reason: string, movable = true): Reason => ({ reason: via === undefined ? reason : `reads \`${via}\`, which ${reason}`, movable });
    const change = read && changeOf(changes, names, read.id);
    if (read !== undefined && change !== undefined) {
      refuseChanged(change, read.id, read.origin, statement);
      continue;
    }
    if (marked.has(statement)) continue;
    marked.add(statement);
    if (isImportDeclaration(statement)) {
      if (read === undefined) return because("is imported");
      const specifier = isStringLiteral(statement.moduleSpecifier) ? statement.moduleSpecifier.text : "";
      const isKnown = work.diagnostics.some(({ code, start }) => code === "SS1031" && start === read.origin.getStart());
      if (isStatosphere(specifier) && !isKnown) {
        const { text } = read.origin;
        reportForm(
          work,
          read.origin,
          "Client code that reads a name imported from `statosphere`",
          `\`${read.id.text}\` is a function of the build, and nothing of the package is in the browser.`,
          `Call \`${text}\` in the component body and read the result: \`const value = ${text}(…);\`.`,
        );
      }
      continue;
    }
    if (holdsAwait(statement)) {
      if (read === undefined) return because("is computed with `await`", false);
      reportAt(work, ss1134, read.origin, `\`${read.id.text}\`, a module-scope value computed with \`await\`,`, undefined, false, work.input.part);
      continue;
    }
    if (holdsJsx(statement)) {
      if (read === undefined) return because("holds JSX", false);
      reportAt(work, ss1134, read.origin, `\`${read.id.text}\`, a module-scope declaration that holds JSX`, undefined, true, work.input.part);
      continue;
    }
    if (read === undefined && callsAtLoad(statement) && !declaresStore(work, statement)) return because("is made by a call as the module loads");
    for (const inner of identifiersIn(statement)) {
      const name = names.get(inner);
      const site = name?.declaration?.start;
      if (name?.class === "node") {
        if (read === undefined) return because(`reads ${nodeName(work, inner, name)}`, false);
        reportAt(work, ss1134, read.origin, `\`${read.id.text}\`, a module-scope value that reads ${nodeName(work, inner, name)},`, undefined, false, work.input.part);
        break;
      }
      const seen = changeOf(changes, names, inner);
      if (read === undefined && seen !== undefined) return { ...because(`reads \`${inner.text}\`, which ${changedBy(seen)}`), changed: true };
      if (name?.class !== "bundled" || site === undefined || (statement.getStart() <= site && site < statement.end)) {
        // A function that reads its own property.
        if (read !== undefined && seen !== undefined) refuseChanged(seen, inner, read.origin, statement);
        continue;
      }
      const target = topStatementAt(work, site);
      if (target === undefined) continue;
      if (read !== undefined) noteRead(work, target, inner);
      queue.push({ statement: target, read: read && { id: inner, origin: read.origin }, via: via ?? inner.text });
    }
  }
  return undefined;
}

const changedBy = ({ text, line }: Change): string => (text.includes("`") ? `is changed in line ${line} as the module loads` : `is changed by \`${text}\` in line ${line} as the module loads`);

const wholeModule: Reason = { reason: "stands for a whole module", movable: true };

function markExport(work: Work, names: Names, marked: Set<Statement>, statement: Statement, changes: Changes): Reason | undefined {
  if (marked.has(statement)) return undefined;
  const trial = new Set<Statement>();
  const reason = mark(work, names, trial, [{ statement, read: undefined }], changes);
  if (reason === undefined) for (const kept of trial) marked.add(kept);
  return reason;
}

function reachExports(work: Work, names: Names, marked: Set<Statement>, changes: Changes): void {
  const { tree } = work.input;
  const { leftOut } = work.module;
  const exports = moduleExports(tree);
  const leave = (name: string, at: Node, reason: Reason): void => {
    leftOut.push({ name, line: tree.text.slice(0, at.getStart()).split("\n").length, ...reason });
  };
  const changeIn = (declaration: Statement, name: string): Reason | undefined => {
    const own = changeWithin(changes, declarationIn(declaration, name) ?? declaration);
    return own && { reason: changedBy(own), movable: true, changed: true };
  };
  const whole = new Set(namespaceImports(tree).map(({ local }) => local));
  for (const statement of exports.declarations) {
    const reason = markExport(work, names, marked, statement, changes);
    for (const { name, local } of exportsOf(statement)) {
      const found = changeIn(statement, local) ?? reason;
      if (found !== undefined) leave(name, statement, found);
    }
  }
  for (const { statement, specifiers } of exports.lists) {
    const kept = specifiers.filter(({ local, node }) => {
      const declaration = tree.statements.find((s) => topLevelNames(s).includes(local));
      if (declaration === undefined) return false;
      const reason = markExport(work, names, marked, declaration, changes);
      const found = changeIn(declaration, local) ?? reason;
      const exported = isExportSpecifier(node) ? node.name.text : local;
      if (found !== undefined && (!isImportDeclaration(declaration) || found.changed)) leave(exported, declaration, found);
      else if (whole.has(local)) leave(exported, declaration, wholeModule);
      return reason === undefined;
    });
    if (kept.length === specifiers.length) marked.add(statement);
    else if (kept.length > 0) work.module.clientExports.push(kept.map(({ node }) => rangeOf(node)));
  }
  for (const { name, node } of namespaceExports(tree)) leave(name, node, wholeModule);
  for (const { name, node } of ranExports(tree)) leave(name, node, { reason: isEnumDeclaration(node) ? "is an `enum`" : "is a `namespace`", movable: true });
}

function storeSteps(work: Work): Step[] {
  return moduleConstants(work.input.tree).flatMap(({ declaration }): Step[] => {
    const statement = declaration.parent.parent as Statement;
    const id = declaration.name as Identifier;
    return declaresStore(work, declaration) ? [{ statement, read: { id, origin: id } }] : [];
  });
}

export function reachStores(work: Work, names: Names): void {
  if (holdsJsx(work.input.tree)) reach(work, names, []);
  else mark(work, names, new Set(), storeSteps(work), new Map());
}

function reach(work: Work, names: Names, start: readonly Identifier[]): void {
  const marked = new Set<Statement>();
  const queue: Step[] = [];
  for (const id of start) {
    const at = names.get(id)?.declaration?.start;
    const statement = at === undefined ? undefined : topStatementAt(work, at);
    if (statement === undefined) continue;
    noteRead(work, statement, id);
    queue.push({ statement, read: { id, origin: id } });
  }
  const { part } = work.input;
  if (part === undefined) queue.push(...storeSteps(work));
  const changes = changedAtLoad(work, names);
  mark(work, names, marked, queue, changes);
  if (part !== undefined) {
    const store = [...marked].find((statement) => declaresStore(work, statement));
    if (store !== undefined) {
      reportForm(
        work,
        store,
        `A store of its own module that the component \`${part}\`, which a client-list row uses, reaches`,
        "The code of the row is built apart from this module, and would make a second store.",
        `Move the \`$store\` to a module of its own and import it here, or move \`${part}\` to another module.`,
      );
    }
    const changed = identifiersIn(work.input.tree).find((id) => {
      const at = names.get(id)?.declaration?.start;
      return at !== undefined && !changes.has(at) && isChanged(id) && [...marked].some((statement) => !isImportDeclaration(statement) && statement.getStart() <= at && at < statement.end && topLevelNames(statement).includes(id.text));
    });
    if (changed !== undefined) reportForm(work, changed, `A change of \`${changed.text}\`, a module-scope value that the component \`${part}\`, which a client-list row uses, also reads and that has to move to a module of its own,`, "The code of the row is built apart from this module, so each of the two would have a copy that the other does not see.", `Write \`export const ${changed.text} = …;\` in a new module and import it here, or make it a \`$store\` there if the page follows it.`);
  } else reachExports(work, names, marked, changes);
  const sorted = [...marked].sort((a, b) => a.getStart() - b.getStart());
  work.module.clientImports = sorted.filter(isImportDeclaration).map(rangeOf);
  work.module.clientScope = sorted.filter((statement) => !isImportDeclaration(statement)).map(rangeOf);
}

function clientOnlyImports(work: Work): void {
  const handlers = liveComponents(work).flatMap((component) => component.syntax.handlers.map((h) => h.attribute));
  const bodies = liveComponents(work).flatMap((component) => component.syntax.lifecycle.map((entry) => entry.statement));
  const fetchers = liveComponents(work).flatMap((component) => component.resources.map(({ fn }) => fn.fn));
  const given = liveComponents(work).flatMap(({ syntax }) => syntax.gives.flatMap(({ attribute, value }) => (handlerIn(attribute, work.functions).written ? [value] : [])));
  const removed: readonly Node[] = [...given, ...handlers, ...bodies, ...fetchers];
  const inClientCode = (node: Node): boolean => removed.some((outer) => contains(outer, node));
  const uses = new Map<string, { inside: number; outside: number }>();
  walk(work.input.tree, (node) => {
    if (isImportDeclaration(node)) return false;
    if (!isIdentifier(node)) return undefined;
    const count = uses.get(node.text) ?? { inside: 0, outside: 0 };
    if (inClientCode(node)) count.inside += 1;
    else count.outside += 1;
    uses.set(node.text, count);
    return undefined;
  });
  for (const statement of work.input.tree.statements) {
    if (!isImportDeclaration(statement) || statement.importClause === undefined) continue;
    const bound = identifiersBound(statement);
    if (bound.length === 0 || bound.some((name) => work.components.some(({ reflects }) => reflects.includes(name)))) continue;
    const used = bound.map((name) => uses.get(name) ?? { inside: 0, outside: 0 });
    if (used.every((count) => count.outside === 0) && used.some((count) => count.inside > 0)) {
      work.module.clientOnlyImports.push(rangeOf(statement));
    }
  }
}

export function identifiersBound(statement: Node): string[] {
  const found: string[] = [];
  walk(statement, (node) => {
    if (isIdentifier(node) && importKinds.has(node.parent.kind)) found.push(node.text);
    return undefined;
  });
  return found;
}

export function buildCaptures(work: Work, names: Names): readonly Node[] {
  const bundled: Identifier[] = [];
  for (const component of rootedComponents(work)) attempt(() => componentCaptures(work, component, names, bundled));
  reach(work, names, bundled);
  clientOnlyImports(work);
  return liveComponents(work).flatMap(({ syntax }) => [
    ...syntax.captureNodes.values(),
    ...[...syntax.captureNarrowed.values()].flat(),
    ...[...syntax.captureFields.values()].flatMap(({ reads }) => reads.flatMap(({ node, key, base }) => [node, key, base].filter((asked) => asked !== undefined))),
  ]);
}

type Tree = { [name: string]: true | Tree };

function addField(tree: Tree, path: readonly string[]): void {
  const [name, ...rest] = path;
  if (name === undefined || tree[name] === true) return;
  if (rest.length === 0) tree[name] = true;
  else {
    const inner: Tree = tree[name] ?? Object.create(null);
    tree[name] = inner;
    addField(inner, rest);
  }
}

// The fields by name, or undefined once SS1130 is reported for a key.
function namedFields(work: Work, types: ReadonlyMap<Node, Type>, reads: readonly FieldRead[]): Tree | undefined {
  const fields: Tree = Object.create(null);
  let ok = true;
  for (const { path, key } of reads) {
    const type = key === undefined ? undefined : types.get(key);
    if (type === undefined) {
      addField(fields, path);
      continue;
    }
    const last = work.input.queries.literals(type);
    if (last === undefined) {
      const text = work.input.tree.text.slice(key?.getStart(), key?.end);
      reportAt(work, ss1130, key as Node, text, work.input.session.typeToString(type));
      ok = false;
    }
    for (const name of last ?? []) addField(fields, [...path, name]);
  }
  return ok ? fields : undefined;
}

export function setIslands(work: Work): void {
  for (const component of rootedComponents(work)) {
    const holds = holdsIsland(work, component);
    if (component.projections.length > 0) {
      const isLate = component.core !== undefined;
      if (!holds && !isLate) {
        reportForm(
          work,
          component.syntax.rootElement as HostElement,
          "A component with a projection whose root cannot hold a `<script>`",
          "The data of the list stands in a `<script>` of data inside the root, and this root is an element that takes none, a provider or a text.",
          `Put an element around what \`${component.name}\` returns: \`<div>…</div>\`.`,
        );
      }
      component.island = isLate ? "late" : "always";
    } else if (holds && component.syntax.unbounded) component.island = "auto";
  }
}

// An item read by its number is a read of the whole array, so the key falls away: one at the value itself leaves no fields.
function withoutIndexes(work: Work, types: ReadonlyMap<Node, Type>, read: CapturedFields | undefined): CapturedFields | undefined {
  const reads = read?.reads.map((field): FieldRead => {
    const [base, key] = [field.base, field.key].map((node) => (node === undefined ? undefined : types.get(node)));
    if (field.base === undefined || base === undefined || key === undefined || !work.input.queries.picksItem(base, key)) return field;
    return { path: field.path, key: undefined, node: field.base };
  });
  return read === undefined || reads === undefined || reads.some(({ path, key }) => path.length === 0 && key === undefined) ? undefined : { each: read.each, reads };
}

const isUndefined = (names: Names, node: Node): boolean => isIdentifier(node) && node.text === "undefined" && names.get(node)?.class !== "local" && names.get(node)?.class !== "instance";

// A handler that no parent gives and only a condition reads. It is known by its type alone, since a value of the build may have such a name.
function takeAbsent(component: ComponentWork, capture: Capture, prop: string): void {
  const shorthands = new Set(identifiersIn(component.fn).flatMap((id) => (isShorthandRead(id) ? [id.getStart()] : [])));
  component.takes.push({ prop, reads: capture.reads.map((range) => ({ range, shorthand: shorthands.has(range.start) })) });
  component.takes.sort((one, other) => (one.prop < other.prop ? -1 : 1));
  dropCapture(component, capture);
}

function dropCapture(component: ComponentWork, capture: Capture): void {
  component.captures.splice(component.captures.indexOf(capture), 1);
  component.syntax.captureNodes.delete(capture);
  for (const taken of component.takes) if (taken.capture === capture.slot) taken.capture = undefined;
  for (const later of component.captures) if (later.scope === "instance" && later.slot > capture.slot) later.slot -= 1;
  for (const holder of [...component.states, ...component.channels, ...component.takes]) if (holder.capture !== undefined && holder.capture > capture.slot) holder.capture -= 1;
}

// No provider that a reader can have gives a function there, or the search over the site would have followed it.
function isContextField(node: Node): boolean {
  const given = valueBehind(node);
  return given !== undefined && runeOf(given) === "$use";
}

function valueBehind(node: Node): Node | undefined {
  const inner = unwrap(node);
  const id = isPropertyAccessExpression(inner) ? inner.expression : inner;
  const declaration = isIdentifier(id) ? declarationAround(id) : undefined;
  return declaration !== undefined && isVariableDeclaration(declaration) && declaration.initializer !== undefined ? unwrapAll(declaration.initializer) : undefined;
}

function contextBehind(node: Node): string | undefined {
  const given = valueBehind(node);
  if (given === undefined) return undefined;
  return runeOf(given) === "$use" && isCallExpression(given) ? given.arguments[0]?.getText() : isIdentifier(given) ? contextBehind(given) : undefined;
}

// The use of a component that is given exactly this value, under a name that is not an event's.
function givenAs(work: Work, node: Node): { prop: string; tag: string } | undefined {
  let attribute = node.parent;
  while (attribute !== undefined && attribute.kind !== SyntaxKind.JsxAttribute) attribute = attribute.parent;
  if (attribute === undefined || !isJsxAttribute(attribute)) return undefined;
  const [value, prop, opening] = [attributeValue(attribute), jsxAttributeName(attribute), attribute.parent.parent as JsxTagged];
  return value === undefined || unwrapAll(value) !== unwrapAll(node) || isHandlerName(prop) || isHostElement(work.tags, opening) ? undefined : { prop, tag: jsxTagName(opening) };
}

function reportJson(work: Work, node: Node, type: Type, context?: string, holdsState = false): void {
  const { queries, session, tree } = work.input;
  const chain = tree.text.slice(node.getStart(), node.end);
  const verdict = queries.serialisable(type, true);
  const { path = "", type: inner = undefined, kind = undefined } = queries.obstacle(type, true) ?? {};
  if (verdict === "promise") reportAt(work, ss1002, node, chain);
  else if (verdict === "html") reportAt(work, ss1003, node, chain, path);
  else reportAt(work, ss1131, node, chain, session.typeToString(type), path, inner === undefined ? undefined : session.typeToString(inner), kind, context, holdsState ? "state" : undefined);
}

export function checkJson(work: Work, node: Node, type: Type): void {
  if (work.input.queries.serialisable(type, true) !== "yes") reportJson(work, node, type);
}

const mayMiss = (queries: Work["input"]["queries"], type: Type | undefined): boolean => type !== undefined && queries.serialisable(type, true) === "yes" && queries.serialisable(type) !== "yes";

export function checkCaptureTypes(work: Work, types: ReadonlyMap<Node, Type>, except: ReadonlySet<Node>): void {
  const { queries, tree } = work.input;
  for (const component of liveComponents(work)) {
    for (const [capture, node] of component.syntax.captureNodes) {
      if (except.has(node)) continue;
      const type = types.get(node);
      const values = type === undefined ? undefined : queries.besidesFunctions(type);
      if (capture.called === true && values?.length === 0) {
        dropCapture(component, capture);
        continue;
      }
      const prop = work.input.part === undefined && capture.scope === "instance" ? optionalPropAt(node) : undefined;
      // The state of a prop reads its first value from the capture, so that one cannot be dropped.
      const holdsState = capture.scope === "instance" && component.states.some((state) => state.capture === capture.slot);
      if (prop !== undefined && type !== undefined && queries.callable(type) && !holdsState && capture.called !== true) {
        takeAbsent(component, capture, prop);
        continue;
      }
      if (capture.scope === "instance" && type !== undefined && (placeOf(work, component.fn)?.unused === true ? queries.callable(type) : queries.maybeCallable(type)) && isContextField(node)) {
        capture.optional = true;
        continue;
      }
      if (capture.scope === "instance" && type !== undefined && isContextField(node) && queries.open(type)) {
        capture.optional = true;
        component.syntax.unbounded = true;
        continue;
      }
      const received = component.receives.find(({ state }) => state !== undefined && component.syntax.initials.get(state) === node)?.prop;
      const named = received ?? (capture.scope === "instance" ? propAt(node) : undefined);
      const open = type !== undefined && named !== undefined && queries.open(type, genericProps(component.fn).includes(named)) ? named : undefined;
      if (open !== undefined) {
        capture.optional = true;
        capture.open = { prop: open, place: received === undefined ? undefined : givenTo(work, component.fn)?.get(open)?.place };
        component.syntax.unbounded = true;
        continue;
      }
      const read = withoutIndexes(work, types, component.syntax.captureFields.get(capture));
      // A use that gives a function is found in the source, and the build refuses one that was not.
      if (values !== undefined && values.length > 0 && read === undefined && (capture.called === true || (prop !== undefined && !isHandlerProp(prop))) && values.every((value) => queries.serialisable(value) === "yes")) {
        capture.optional = true;
        capture.shape = "general";
        continue;
      }
      const checked = read === undefined ? [node] : read.reads.map((field) => field.node);
      const fields = read === undefined ? undefined : namedFields(work, types, read.reads);
      if (read !== undefined && fields === undefined) continue;
      if (read !== undefined && fields !== undefined) capture.pick = { each: read.each, fields };
      for (const found of checked) {
        const type = types.get(found);
        if (type === undefined) continue;
        const isAbsent = capture.absent === true && queries.givenShape(type) !== "general";
        const verdict = isAbsent ? "yes" : queries.serialisable(type, true);
        if (read === undefined) capture.optional = !isAbsent && verdict === "yes" && queries.serialisable(type) !== "yes";
        if (read === undefined && !isAbsent && !capture.optional && verdict === "yes") {
          const missing = (component.syntax.captureNarrowed.get(capture) ?? []).filter((other) => mayMiss(queries, types.get(other)));
          capture.optional = missing.some((other) => capture.reads.some(({ start }) => start === other.getStart()));
          if (!capture.optional && missing.length > 0) capture.absent = true;
        }
        if (read === undefined) capture.shape = capture.optional ? "general" : queries.shape(type);
        if (verdict === "yes") {
          if (capture.scope === "instance" && !queries.bounded(type)) component.syntax.unbounded = true;
          continue;
        }
        const chain = tree.text.slice(found.getStart(), found.end);
        if (verdict !== "promise" && verdict !== "html") {
          const use = queries.callable(type) ? givenAs(work, found) : undefined;
          if (use !== undefined) {
            reportAt(work, ss1131, found, chain, "", use.prop, undefined, undefined, use.tag, "function");
            continue;
          }
        }
        reportJson(work, found, type, contextBehind(found), holdsState);
      }
    }
  }
}
