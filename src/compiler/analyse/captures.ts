import type { Diagnostic } from "../diagnostics/index.ts";
import ss1002 from "../diagnostics/ss1002.ts";
import ss1003 from "../diagnostics/ss1003.ts";
import ss1131 from "../diagnostics/ss1131.ts";
import ss1132 from "../diagnostics/ss1132.ts";
import ss1133 from "../diagnostics/ss1133.ts";
import ss1134 from "../diagnostics/ss1134.ts";
import {
  type ArrowFunction,
  callsAtLoad,
  type FunctionExpression,
  type Identifier,
  identifiersIn,
  isAwaitExpression,
  isElementAccessExpression,
  isIdentifier,
  isImportDeclaration,
  isObjectBindingPattern,
  isLiteralInitialiser,
  isPropertyAccessExpression,
  isStringLiteral,
  isVariableDeclaration,
  isMapCallback,
  moduleExports,
  type Node,
  type PropertyAccessExpression,
  SyntaxKind,
  type Statement,
  topLevelNames,
  unwrap,
  type VariableDeclaration,
  walk,
} from "../ts/nodes.ts";
import type { Type } from "../ts/queries.ts";
import type { DeclarationSite } from "../ts/session.ts";
import { assignmentOf, holdsJsx, isCallee, isClientRegion, regionOf } from "./classify.ts";
import { isFunctionLike, ownNodes } from "./components.ts";
import {
  type ComponentWork,
  contains,
  type HostElement,
  liveComponents,
  type Own,
  rangeOf,
  refuse,
  reportAt,
  type Work,
} from "./index.ts";
import { innerLoop } from "./markers.ts";
import type { Capture, ComponentModel, Range, Shape } from "./model.ts";

export function iterationCaptures(component: ComponentModel, marker: number): Capture[] {
  return component.captures.filter((c) => c.scope === "iteration" && c.element === marker).sort((a, b) => a.slot - b.slot);
}

export function dataVForm(shapes: readonly Shape[]): "s" | "n" | "j" {
  if (shapes.length === 1 && shapes[0] === "string") return "s";
  if (shapes.length === 1 && shapes[0] === "number") return "n";
  return "j";
}

export type NameClass = "own" | "local" | "bundled" | "global" | "instance" | "iteration" | "node";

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
  const component = liveComponents(work).find((c) => c.fn.getStart() <= start && start < c.fn.end);
  const within = (fn: Node): boolean => fn.getStart() <= start && start < fn.end;
  if (component !== undefined && contains(component.fn, node)) {
    const own = component.syntax.own.get(start);
    if (own !== undefined) return { class: "own", own };
    const owner = functionAncestors(node, component.fn).find(within);
    if (owner === undefined) return { class: "instance", own: undefined };
    return { class: isLoopCallback(component, owner) ? "iteration" : "local", own: undefined };
  }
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

interface Read {
  id: Identifier;
  chain: Node;
  path: readonly string[];
}

function chainOf(work: Work, id: Identifier): { chain: Node; path: string[] } {
  const text = work.input.tree.text;
  let chain: Node = id;
  const path: string[] = [];
  for (;;) {
    const parent = chain.parent;
    if (isElementAccessExpression(parent) && parent.expression === chain) {
      refuse(work, parent, "A computed key on a captured value", 4);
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
  return { chain, path };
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

function declaredAt(component: ComponentWork, start: number): Declared | undefined {
  let found: VariableDeclaration | undefined;
  ownNodes(component.fn, (node) => {
    if (found !== undefined) return false;
    if (isVariableDeclaration(node) && node.name.getStart() <= start && start < node.name.end) found = node;
    return undefined;
  });
  if (found?.initializer === undefined) return undefined;
  const pattern = found.name;
  if (!isObjectBindingPattern(pattern)) return { declaration: found, initialiser: found.initializer, key: undefined };
  const element = pattern.elements.find((e) => e.getStart() <= start && start < e.end);
  const key = element?.propertyName ?? element?.name;
  return { declaration: found, initialiser: found.initializer, key: key !== undefined && isIdentifier(key) ? key.text : undefined };
}

function isEnvObject(component: ComponentWork, names: Names, node: Node): boolean {
  const inner = unwrap(node);
  if (isProcessEnv(inner)) return true;
  const name = isIdentifier(inner) ? names.get(inner) : undefined;
  const start = name?.declaration?.start;
  if (name?.class !== "instance" || start === undefined) return false;
  const declared = declaredAt(component, start);
  if (declared === undefined) return false;
  const value = unwrap(declared.initialiser);
  if (isIdentifier(declared.declaration.name)) return isProcessEnv(value);
  return declared.key === "env" && isIdentifier(value) && value.text === "process";
}

function publicOr(variable: string): string | undefined {
  return variable.startsWith("PUBLIC_") ? undefined : variable;
}

function envIn(component: ComponentWork, names: Names, root: Node, seen: Set<number>): string | undefined {
  let found: string | undefined;
  walk(root, (node) => {
    if (found !== undefined) return false;
    if (isEnvObject(component, names, node)) {
      const parent = node.parent;
      if (isPropertyAccessExpression(parent) && parent.expression === node) found = publicOr(parent.name.text);
      else if (isElementAccessExpression(parent) && parent.expression === node && isStringLiteral(parent.argumentExpression)) {
        found = publicOr(parent.argumentExpression.text);
      } else found = "";
      return false;
    }
    const name = isIdentifier(node) ? names.get(node) : undefined;
    const next = name?.declaration?.start;
    if (name?.class === "instance" && next !== undefined) found = envVariable(component, names, next, seen);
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
): string | undefined {
  if (seen.has(start)) return undefined;
  seen.add(start);
  const declared = declaredAt(component, start);
  if (declared === undefined) return undefined;
  const { declaration, initialiser, key } = declared;
  const value = unwrap(initialiser);
  const objectPattern = isObjectBindingPattern(declaration.name);
  if (objectPattern && key !== undefined && isEnvObject(component, names, initialiser)) return publicOr(key);
  const alias = objectPattern ? key === "env" && isIdentifier(value) && value.text === "process" : isEnvObject(component, names, initialiser);
  if (alias) return publicOr(path[0] ?? "");
  return envIn(component, names, initialiser, seen);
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

function clientIdentifiers(component: ComponentWork): Identifier[] {
  const found: Identifier[] = [];
  ownNodes(component.fn, (node) => {
    if (!isIdentifier(node)) return undefined;
    if (isClientRegion(component, regionOf(component, node), node)) found.push(node);
    return undefined;
  });
  return found;
}

interface Found {
  first: number;
  capture: Omit<Capture, "slot">;
  node: Node;
}

function elementOfRead(component: ComponentWork, node: Node): Node | undefined {
  const region = regionOf(component, node);
  if (region.kind === "handler") return region.handler.element;
  if (region.kind === "jsx") return component.syntax.bindings.find((b) => b.expression === region.expression)?.element;
  return undefined;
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

function chainCaptures(groups: Iterable<Read[]>, scope: Capture["scope"]): Found[] {
  const found: Found[] = [];
  const base = { scope, element: undefined, shape: "general" as const };
  for (const reads of groups) {
    const first = reads[0] as Read;
    if (reads.some((read) => read.path.length === 0)) {
      found.push({
        first: first.id.getStart(),
        capture: { ...base, expression: rangeOf(first.id), reads: reads.map((read) => rangeOf(read.id)), offset: first.id.getStart() },
        node: first.id,
      });
      continue;
    }
    const chains: Read[] = [];
    for (const read of [...reads].sort((a, b) => a.path.length - b.path.length)) {
      if (!chains.some((kept) => kept.path.every((part, index) => read.path[index] === part))) chains.push(read);
    }
    for (const kept of chains) {
      const mine = reads.filter((read) => kept.path.every((part, index) => read.path[index] === part));
      const firstRead = mine.reduce((a, b) => (a.id.getStart() <= b.id.getStart() ? a : b));
      const prefix = (read: Read): Range => {
        let node: Node = read.chain;
        for (let extra = read.path.length - kept.path.length; extra > 0; extra -= 1) {
          node = (node as PropertyAccessExpression).expression;
        }
        return { start: read.id.getStart(), end: node.end };
      };
      found.push({
        first: firstRead.id.getStart(),
        capture: { ...base, expression: rangeOf(kept.chain), reads: mine.map(prefix), offset: firstRead.id.getStart() },
        node: kept.chain,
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

function componentCaptures(work: Work, component: ComponentWork, names: Names, bundled: Identifier[]): void {
  const { syntax } = component;
  const root = syntax.rootElement as HostElement;
  const instance = new Map<number, Read[]>();
  const iteration = new Map<Node, Map<number, Read[]>>();
  const secrets = new Set<number>();
  for (const id of clientIdentifiers(component)) {
    const name = names.get(id);
    if (name === undefined) continue;
    if (name.class === "node") {
      reportAt(work, ss1134, id, nodeName(work, id, name));
      continue;
    }
    if (name.class === "bundled") bundled.push(id);
    if (name.class !== "instance" && name.class !== "iteration") continue;
    if (assignmentOf(id) !== undefined) {
      reportAt(work, ss1133, id, id.text);
      continue;
    }
    const { chain, path } = chainOf(work, id);
    if (chain !== id && assignmentOf(chain) !== undefined) {
      reportAt(work, ss1133, chain, id.text);
      continue;
    }
    const key = name.declaration?.start ?? id.getStart();
    const variable = envVariable(component, names, key, new Set(), path);
    if (variable !== undefined) {
      if (!secrets.has(key)) {
        secrets.add(key);
        reportAt(work, ss1132, id, id.text, variable);
      }
      continue;
    }
    if (name.class === "instance") {
      addGrouped(instance, key, { id, chain, path });
      continue;
    }
    const element = elementOfRead(component, id);
    const loop = declaringLoop(id, key);
    if (element === undefined || loop === undefined || innerLoop(element, root) !== loop) {
      refuse(work, id, "Client code that reads a name of an outer loop's callback", "none");
    }
    if (isIndexOf(loop, key)) {
      const index = syntax.loopIndex.get(element) ?? { name: id.text, reads: [] };
      index.reads.push(rangeOf(id));
      syntax.loopIndex.set(element, index);
      continue;
    }
    const groups = iteration.get(element) ?? new Map<number, Read[]>();
    addGrouped(groups, key, { id, chain, path });
    iteration.set(element, groups);
  }

  const found = chainCaptures(instance.values(), "instance");
  for (const [state, call] of syntax.stateCalls) {
    const argument = call.arguments[0];
    if (argument === undefined || isLiteralInitialiser(argument)) continue;
    const variable = envIn(component, names, argument, new Set());
    if (variable !== undefined) {
      reportAt(work, ss1132, argument, state.name, variable);
      continue;
    }
    found.push({
      first: argument.getStart(),
      capture: { scope: "instance", element: undefined, expression: state.initialiser, reads: [], offset: argument.getStart(), shape: "general" },
      node: argument,
    });
  }
  const keep = (entries: Found[], element: Node | undefined): void => {
    entries.sort((a, b) => a.first - b.first);
    entries.forEach((entry, slot) => {
      const capture: Capture = { ...entry.capture, slot };
      component.captures.push(capture);
      syntax.captureNodes.set(capture, entry.node);
      if (element !== undefined) syntax.captureElements.set(capture, element);
      if (element !== undefined) return;
      const state = component.states.find((s) => s.initialiser.start === capture.expression.start && capture.reads.length === 0);
      if (state !== undefined) state.capture = slot;
    });
  };
  keep(found, undefined);
  const elements = [...iteration.keys()].sort((a, b) => a.getStart() - b.getStart());
  for (const element of elements) keep(chainCaptures((iteration.get(element) as Map<number, Read[]>).values(), "iteration"), element);
}

export function holdsAwait(statement: Node): boolean {
  let found = false;
  walk(statement, (node) => {
    if (found || (node !== statement && isFunctionLike(node))) return false;
    if (isAwaitExpression(node)) found = true;
    return undefined;
  });
  return found;
}

interface Step {
  statement: Statement;
  read: { id: Identifier; origin: Identifier } | undefined;
}

function isStatosphere(specifier: string): boolean {
  return specifier === "statosphere" || specifier.startsWith("statosphere/");
}

function mark(work: Work, names: Names, marked: Set<Statement>, queue: Step[]): boolean {
  for (let next = queue.pop(); next !== undefined; next = queue.pop()) {
    const { statement, read } = next;
    if (marked.has(statement)) continue;
    marked.add(statement);
    if (isImportDeclaration(statement)) {
      if (read === undefined) return false;
      const specifier = isStringLiteral(statement.moduleSpecifier) ? statement.moduleSpecifier.text : "";
      if (isStatosphere(specifier)) refuse(work, read.origin, "Client code that reads a name imported from `statosphere`", "none");
      continue;
    }
    if (holdsAwait(statement)) {
      if (read === undefined) return false;
      reportAt(work, ss1134, read.origin, `\`${read.id.text}\`, a module-scope value computed with \`await\`,`);
      continue;
    }
    if (holdsJsx(statement)) {
      if (read === undefined) return false;
      reportAt(work, ss1134, read.origin, `\`${read.id.text}\`, a module-scope declaration that holds JSX`, undefined, true);
      continue;
    }
    if (read === undefined && callsAtLoad(statement)) return false;
    for (const inner of identifiersIn(statement)) {
      const name = names.get(inner);
      const site = name?.declaration?.start;
      if (name?.class === "node") {
        if (read === undefined) return false;
        reportAt(work, ss1134, read.origin, `\`${read.id.text}\`, a module-scope value that reads ${nodeName(work, inner, name)},`);
        break;
      }
      if (name?.class !== "bundled" || site === undefined) continue;
      if (statement.getStart() <= site && site < statement.end) continue;
      const target = topStatementAt(work, site);
      if (target !== undefined) queue.push({ statement: target, read: read && { id: inner, origin: read.origin } });
    }
  }
  return true;
}

function markExport(work: Work, names: Names, marked: Set<Statement>, statement: Statement): boolean {
  if (marked.has(statement)) return true;
  const trial = new Set<Statement>();
  if (!mark(work, names, trial, [{ statement, read: undefined }])) return false;
  for (const kept of trial) marked.add(kept);
  return true;
}

function reachExports(work: Work, names: Names, marked: Set<Statement>): void {
  const { tree } = work.input;
  const exports = moduleExports(tree);
  for (const statement of exports.declarations) markExport(work, names, marked, statement);
  for (const { statement, specifiers } of exports.lists) {
    const kept = specifiers.filter(({ local }) => {
      const declaration = tree.statements.find((s) => topLevelNames(s).includes(local));
      return declaration !== undefined && markExport(work, names, marked, declaration);
    });
    if (kept.length === specifiers.length) marked.add(statement);
    else if (kept.length > 0) work.module.clientExports.push(kept.map(({ node }) => rangeOf(node)));
  }
}

function reach(work: Work, names: Names, start: readonly Identifier[]): void {
  const marked = new Set<Statement>();
  const queue: Step[] = [];
  for (const id of start) {
    const at = names.get(id)?.declaration?.start;
    const statement = at === undefined ? undefined : topStatementAt(work, at);
    if (statement !== undefined) queue.push({ statement, read: { id, origin: id } });
  }
  mark(work, names, marked, queue);
  reachExports(work, names, marked);
  const sorted = [...marked].sort((a, b) => a.getStart() - b.getStart());
  work.module.clientImports = sorted.filter(isImportDeclaration).map(rangeOf);
  work.module.clientScope = sorted.filter((statement) => !isImportDeclaration(statement)).map(rangeOf);
}

function clientOnlyImports(work: Work): void {
  const handlers = liveComponents(work).flatMap((component) => component.syntax.handlers.map((h) => h.attribute));
  const bodies = liveComponents(work).flatMap((component) => component.syntax.lifecycle.map((entry) => entry.statement));
  const removed: readonly Node[] = [...handlers, ...bodies];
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
    if (bound.length === 0) continue;
    const used = bound.map((name) => uses.get(name) ?? { inside: 0, outside: 0 });
    if (used.every((count) => count.outside === 0) && used.some((count) => count.inside > 0)) {
      work.module.clientOnlyImports.push(rangeOf(statement));
    }
  }
}

function identifiersBound(statement: Node): string[] {
  const found: string[] = [];
  walk(statement, (node) => {
    if (isIdentifier(node) && importKinds.has(node.parent.kind)) found.push(node.text);
    return undefined;
  });
  return found;
}

export function buildCaptures(work: Work, names: Names): readonly Node[] {
  const bundled: Identifier[] = [];
  for (const component of liveComponents(work)) componentCaptures(work, component, names, bundled);
  reach(work, names, bundled);
  clientOnlyImports(work);
  return liveComponents(work).flatMap((component) => [...component.syntax.captureNodes.values()]);
}

export function checkCaptureTypes(work: Work, types: ReadonlyMap<Node, Type>): void {
  const { queries, session, tree } = work.input;
  for (const component of liveComponents(work)) {
    for (const [capture, node] of component.syntax.captureNodes) {
      const type = types.get(node);
      if (type === undefined) continue;
      const verdict = queries.serialisable(type);
      capture.shape = queries.shape(type);
      if (verdict === "yes") continue;
      const chain = tree.text.slice(capture.expression.start, capture.expression.end);
      if (verdict === "promise") reportAt(work, ss1002, node, chain);
      else if (verdict === "html") reportAt(work, ss1003, node, chain);
      else reportAt(work, ss1131, node, chain, session.typeToString(type));
    }
  }
}
