import { isBuiltin } from "node:module";
import ss1131 from "../diagnostics/ss1131.ts";
import ss1133 from "../diagnostics/ss1133.ts";
import {
  type Identifier,
  identifiersIn,
  isAwaitExpression,
  isCallExpression,
  isElementAccessExpression,
  isIdentifier,
  isImportDeclaration,
  isLiteralInitialiser,
  isPropertyAccessExpression,
  isShorthandPropertyAssignment,
  isStringLiteral,
  isVariableDeclaration,
  mapCallbackOf,
  type Node,
  type PropertyAccessExpression,
  SyntaxKind,
  type Statement,
  walk,
} from "../ts/nodes.ts";
import type { Type } from "../ts/queries.ts";
import type { DeclarationSite } from "../ts/session.ts";
import { assignmentOf, isCallee, isClientRegion, regionOf } from "./classify.ts";
import { isFunctionLike, ownNodes } from "./components.ts";
import {
  type ComponentWork,
  contains,
  liveComponents,
  type Own,
  rangeOf,
  refuse,
  refuseLater,
  report,
  type Work,
} from "./index.ts";
import type { Capture, Range } from "./model.ts";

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

function isNodeModule(specifier: string): boolean {
  return specifier.startsWith("node:") || isBuiltin(specifier);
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

function isMapCallback(fn: Node): boolean {
  const parent = fn.parent;
  return isCallExpression(parent) && mapCallbackOf(parent)?.callback === fn;
}

function classOf(work: Work, node: Node, site: DeclarationSite | undefined): { class: NameClass; own: Own | undefined } {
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
    return { class: isMapCallback(owner) ? "iteration" : "local", own: undefined };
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

function followsEnv(work: Work, component: ComponentWork, names: Names, start: number, seen: Set<number>): boolean {
  if (seen.has(start)) return false;
  seen.add(start);
  let declaration: Node | undefined;
  ownNodes(component.fn, (node) => {
    if (declaration !== undefined) return false;
    if (isVariableDeclaration(node) && node.name.getStart() <= start && start < node.name.end) declaration = node;
    return undefined;
  });
  if (declaration === undefined || !isVariableDeclaration(declaration) || declaration.initializer === undefined) return false;
  for (const id of identifiersIn(declaration.initializer)) {
    if (id.text === "process") return true;
    const name = names.get(id);
    const next = name?.declaration?.start;
    if (name?.class === "instance" && next !== undefined && followsEnv(work, component, names, next, seen)) return true;
  }
  return false;
}

function clientIdentifiers(work: Work, component: ComponentWork): Identifier[] {
  const found: Identifier[] = [];
  ownNodes(component.fn, (node) => {
    if (!isIdentifier(node)) return undefined;
    if (isClientRegion(component, regionOf(component, node))) {
      if (isShorthandPropertyAssignment(node.parent)) refuseLater(work, node, "A shorthand property in client code");
      found.push(node);
    }
    return undefined;
  });
  return found;
}

function reportAssignment(work: Work, id: Identifier, at: Node): void {
  report(work, {
    code: ss1133.code,
    severity: ss1133.severity,
    start: at.getStart(),
    end: at.end,
    message: ss1133.message(id.text),
    fix: ss1133.fix(id.text),
  });
}

function instanceCaptures(work: Work, component: ComponentWork, names: Names, bundled: Identifier[]): void {
  const groups = new Map<number, Read[]>();
  for (const id of clientIdentifiers(work, component)) {
    const name = names.get(id);
    if (name === undefined) continue;
    if (name.class === "iteration") refuseLater(work, id, "Client code that reads a name of a `.map()` callback");
    if (name.class === "node") refuseLater(work, id, "Client code that reaches `process` or a Node module");
    if (name.class === "bundled") bundled.push(id);
    if (name.class !== "instance") continue;
    if (assignmentOf(id) !== undefined) {
      reportAssignment(work, id, id);
      continue;
    }
    const { chain, path } = chainOf(work, id);
    if (chain !== id && assignmentOf(chain) !== undefined) {
      reportAssignment(work, id, chain);
      continue;
    }
    const key = name.declaration?.start ?? id.getStart();
    if (followsEnv(work, component, names, key, new Set())) {
      refuseLater(work, id, "A capture whose value may come from `process.env`");
    }
    const list = groups.get(key) ?? [];
    list.push({ id, chain, path });
    groups.set(key, list);
  }

  const found: { first: number; capture: Omit<Capture, "slot">; node: Node }[] = [];
  for (const reads of groups.values()) {
    const first = reads[0] as Read;
    if (reads.some((read) => read.path.length === 0)) {
      found.push({
        first: first.id.getStart(),
        capture: {
          scope: "instance",
          element: undefined,
          expression: rangeOf(first.id),
          reads: reads.map((read) => rangeOf(read.id)),
          offset: first.id.getStart(),
        },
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
        capture: {
          scope: "instance",
          element: undefined,
          expression: rangeOf(kept.chain),
          reads: mine.map(prefix),
          offset: firstRead.id.getStart(),
        },
        node: kept.chain,
      });
    }
  }
  for (const [state, call] of component.syntax.stateCalls) {
    const argument = call.arguments[0];
    if (argument === undefined || isLiteralInitialiser(argument)) continue;
    found.push({
      first: argument.getStart(),
      capture: { scope: "instance", element: undefined, expression: state.initialiser, reads: [], offset: argument.getStart() },
      node: argument,
    });
  }
  found.sort((a, b) => a.first - b.first);
  found.forEach((entry, slot) => {
    const capture: Capture = { ...entry.capture, slot };
    component.captures.push(capture);
    component.syntax.captureNodes.set(capture, entry.node);
    const state = component.states.find((s) => s.initialiser.start === capture.expression.start && capture.reads.length === 0);
    if (state !== undefined) state.capture = slot;
  });
}

function holdsAwait(statement: Node): boolean {
  let found = false;
  walk(statement, (node) => {
    if (found || (node !== statement && isFunctionLike(node))) return false;
    if (isAwaitExpression(node)) found = true;
    return undefined;
  });
  return found;
}

function reach(work: Work, names: Names, start: readonly Identifier[]): void {
  const marked = new Set<Statement>();
  const queue = [...start];
  for (let id = queue.pop(); id !== undefined; id = queue.pop()) {
    const at = names.get(id)?.declaration?.start;
    if (at === undefined) continue;
    const statement = topStatementAt(work, at);
    if (statement === undefined || marked.has(statement)) continue;
    marked.add(statement);
    if (isImportDeclaration(statement)) {
      const specifier = isStringLiteral(statement.moduleSpecifier) ? statement.moduleSpecifier.text : "";
      if (specifier === "statosphere" || specifier.startsWith("statosphere/")) {
        refuseLater(work, id, "Client code that calls into `statosphere`");
      }
      continue;
    }
    if (holdsAwait(statement)) refuseLater(work, id, "Client code that reaches a module-scope value computed with `await`");
    for (const inner of identifiersIn(statement)) {
      const name = names.get(inner);
      const site = name?.declaration?.start;
      if (name?.class === "node") refuseLater(work, id, "Client code that reaches `process` or a Node module");
      if (name?.class !== "bundled" || site === undefined) continue;
      if (statement.getStart() <= site && site < statement.end) continue;
      queue.push(inner);
    }
  }
  const sorted = [...marked].sort((a, b) => a.getStart() - b.getStart());
  work.module.clientImports = sorted.filter(isImportDeclaration).map(rangeOf);
  work.module.clientScope = sorted.filter((statement) => !isImportDeclaration(statement)).map(rangeOf);
}

function clientOnlyImports(work: Work): void {
  const handlers = liveComponents(work).flatMap((component) => component.syntax.handlers.map((h) => h.attribute));
  const inHandler = (node: Node): boolean => handlers.some((attribute) => contains(attribute, node));
  const uses = new Map<string, { inside: number; outside: number }>();
  walk(work.input.tree, (node) => {
    if (isImportDeclaration(node)) return false;
    if (!isIdentifier(node)) return undefined;
    const count = uses.get(node.text) ?? { inside: 0, outside: 0 };
    if (inHandler(node)) count.inside += 1;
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
  for (const component of liveComponents(work)) instanceCaptures(work, component, names, bundled);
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
      if (verdict === "yes") continue;
      if (verdict === "html") refuseLater(work, node, "Client code that reads a value holding rendered JSX");
      if (verdict === "promise") refuseLater(work, node, "Client code that reads a promise");
      const chain = tree.text.slice(capture.expression.start, capture.expression.end);
      const shown = session.typeToString(type);
      report(work, {
        code: ss1131.code,
        severity: ss1131.severity,
        start: node.getStart(),
        end: node.end,
        message: ss1131.message(chain, shown),
        fix: ss1131.fix(chain, shown),
      });
    }
  }
}
