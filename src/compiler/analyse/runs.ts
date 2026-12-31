import {
  callsAtLoad,
  type Identifier,
  isArrowFunction,
  isAwaitExpression,
  isBinaryExpression,
  isBlock,
  isBreakStatement,
  isCallExpression,
  isCaseBlock,
  isCaseClause,
  isCatchClause,
  isConditionalExpression,
  isContinueStatement,
  isDefaultClause,
  isEmptyStatement,
  isExpressionStatement,
  isForInStatement,
  isForOfStatement,
  isForStatement,
  isFunctionDeclaration,
  isFunctionLikeDeclaration,
  isIdentifier,
  isIfStatement,
  isLabeledStatement,
  isNewExpression,
  isPostfixUnaryExpression,
  isPrefixUnaryExpression,
  isPropertyDeclaration,
  isLiteralInitialiser,
  isReturnStatement,
  isShorthandRead,
  isTryStatement,
  isVariableDeclaration,
  isVariableDeclarationList,
  isVariableStatement,
  isVoidExpression,
  isWrapper,
  type Node,
  NodeFlags,
  readsThis,
  SyntaxKind,
  unwrap,
  unwrapAll,
  walk,
} from "../ts/nodes.ts";
import type { Names } from "./captures.ts";
import { assignmentOf, assignsIn, callsMask, functionsOf, isCallee, isClientCode, maskOf, regionOf } from "./classify.ts";
import { ownNodes } from "./components.ts";
import { attempt, type BodyFunction, type ComponentWork, contains, liveComponents, rangeOf, refuse, type Work } from "./index.ts";
import type { Assignment, Range, Run, StateVariable, Wait } from "./model.ts";
import { loadingMask, stateOf } from "./resource.ts";
import { findWrites } from "./shared.ts";
import { accessOf } from "./state.ts";

// Globals of the browser whose callback has the return type `undefined` in the HTML, DOM and observer standards.
const discardingGlobals: ReadonlySet<string> = new Set([
  "setTimeout",
  "setInterval",
  "requestAnimationFrame",
  "requestIdleCallback",
  "queueMicrotask",
  "IntersectionObserver",
  "ResizeObserver",
  "MutationObserver",
  "PerformanceObserver",
]);

export const logical: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.AmpersandAmpersandToken,
  SyntaxKind.BarBarToken,
  SyntaxKind.QuestionQuestionToken,
]);

export function ownLevel(fn: Node, visit: (node: Node) => void): void {
  walk(fn, (node) => {
    if (node !== fn && isFunctionLikeDeclaration(node)) return false;
    visit(node);
    return undefined;
  });
}

export function hasAwait(root: Node): boolean {
  let found = false;
  ownLevel(root, (node) => {
    if (isAwaitExpression(node)) found = true;
  });
  return found;
}

export function isAsync(fn: Node): boolean {
  return "modifiers" in fn && ((fn.modifiers as readonly Node[] | undefined)?.some((m) => m.kind === SyntaxKind.AsyncKeyword) ?? false);
}

export function isGenerator(fn: Node): boolean {
  return "asteriskToken" in fn && fn.asteriskToken !== undefined;
}

export function settles(fn: Node): boolean {
  return isAsync(fn) && hasAwait(fn);
}

function bodyOf(fn: Node): Node | undefined {
  return isFunctionLikeDeclaration(fn) ? fn.body : undefined;
}

interface Site {
  node: Node;
  mask: number;
  called: BodyFunction | undefined;
}

export function callOf(id: Node): Node {
  let node = id;
  while (!isCallExpression(node)) node = node.parent;
  return node;
}

function sitesOf(names: Names, fn: Node): Site[] {
  const found: Site[] = [];
  ownLevel(fn, (node) => {
    const own = names.get(node)?.own;
    if (own?.kind === "state") {
      const assignment = assignmentOf(accessOf(node, own.state));
      if (assignment !== undefined) found.push({ node: assignment, mask: 1 << own.state.bit, called: undefined });
    } else if (own?.kind === "refresh" && isCallee(node.parent)) {
      found.push({ node: callOf(node), mask: loadingMask(own.resource), called: undefined });
    } else if (own?.kind === "function" && isCallee(node) && !own.fn.settles && own.fn.run !== 0) {
      found.push({ node: callOf(node), mask: own.fn.run, called: own.fn });
    }
  });
  return found;
}

function isTransparent(node: Node): boolean {
  return isWrapper(node) || isExpressionStatement(node) || isVoidExpression(node) || isCatchClause(node) || isVariableStatement(node) || isLabeledStatement(node) || isCaseBlock(node);
}

const comparing: ReadonlySet<SyntaxKind> = new Set([...logical, SyntaxKind.EqualsEqualsEqualsToken, SyntaxKind.ExclamationEqualsEqualsToken]);

function isInert(names: Names, value: Node): boolean {
  const node = unwrap(value);
  if (stateOf(names, node) !== undefined) return true;
  if (isIdentifier(node)) {
    const name = names.get(node);
    return name?.own?.kind === "state" || (name?.own === undefined && (name?.class === "instance" || name?.class === "iteration"));
  }
  if (isPrefixUnaryExpression(node)) return node.operator === SyntaxKind.ExclamationToken && isInert(names, node.operand);
  if (isBinaryExpression(node)) return comparing.has(node.operatorToken.kind) && isInert(names, node.left) && isInert(names, node.right);
  if (isConditionalExpression(node)) return [node.condition, node.whenTrue, node.whenFalse].every((part) => isInert(names, part));
  return isLiteralInitialiser(node);
}

function cannotThrow(names: Names, statement: Node): boolean {
  if (!isExpressionStatement(statement)) return false;
  const node = unwrap(statement.expression);
  if (!isBinaryExpression(node) || node.operatorToken.kind !== SyntaxKind.EqualsToken || !isInert(names, node.right)) return false;
  return stateOf(names, unwrap(node.left)) !== undefined;
}

// Whether anything is evaluated in `fn` once `node` is, or, with `inside`, whether the end of its body is not reached.
function evaluatesAfter(names: Names, node: Node, fn: Node, inside: boolean): boolean {
  let left = false;
  const later = (statements: readonly Node[], current: Node): "nothing" | "something" | "returns" | "breaks" => {
    for (const statement of statements.slice(statements.indexOf(current) + 1)) {
      if (isReturnStatement(statement)) return inside || statement.expression !== undefined ? "something" : "returns";
      if (isBreakStatement(statement) || isContinueStatement(statement)) return "breaks";
      if (!isFunctionDeclaration(statement) && !isEmptyStatement(statement) && !cannotThrow(names, statement)) return "something";
    }
    return "nothing";
  };
  for (let current = node, parent = node.parent; current !== fn; current = parent, parent = parent.parent) {
    if (parent === fn) return current !== bodyOf(fn);
    if (isTryStatement(parent)) {
      if (parent.finallyBlock !== undefined) return true;
    } else if (isReturnStatement(parent)) {
      if (inside) return true;
      left = true;
    } else if (left || isTransparent(parent)) {
      // Nothing is evaluated here.
    } else if (isBlock(parent)) {
      const next = later(parent.statements, current);
      if (next === "something") return true;
      left = next === "returns";
    } else if (isCaseClause(parent) || isDefaultClause(parent)) {
      const next = later(parent.statements, current);
      const clauses: readonly Node[] = isCaseBlock(parent.parent) ? parent.parent.clauses : [];
      if (next === "something" || parent.statements.every((s) => s !== current)) return true;
      if (next === "nothing" && clauses.at(-1) !== parent) return true;
      left = next === "returns";
    } else if (isIfStatement(parent)) {
      if (current === parent.expression) return true;
    } else if (isConditionalExpression(parent)) {
      if (current === parent.condition) return true;
    } else if (isBinaryExpression(parent)) {
      const { kind } = parent.operatorToken;
      if (current === parent.left) return true;
      const plain = kind === SyntaxKind.EqualsToken && (isIdentifier(unwrap(parent.left)) || stateOf(names, unwrap(parent.left)) !== undefined);
      if (kind !== SyntaxKind.CommaToken && !logical.has(kind) && !plain) return true;
    } else if (isVariableDeclaration(parent)) {
      if (!isIdentifier(parent.name)) return true;
    } else if (isVariableDeclarationList(parent)) {
      if (parent.declarations.at(-1) !== current) return true;
    } else if (!isCaseBlock(current)) {
      return true;
    }
  }
  return false;
}

function isGuarded(names: Names, sites: readonly Site[], fn: Node, inside: boolean): boolean {
  return sites.some(({ node, called }) => {
    if (called?.follows === true || isForOfStatement(node) || isForInStatement(node)) return true;
    const target = isBinaryExpression(node) ? unwrap(node.left) : undefined;
    if (target !== undefined && !isIdentifier(target) && !isWrapper(target) && stateOf(names, target) === undefined) return true;
    return evaluatesAfter(names, node, fn, inside);
  });
}

function settleRuns(component: ComponentWork, names: Names): void {
  const functions = functionsOf(component);
  for (const fn of functions) fn.settles = settles(fn.fn);
  for (let changed = true; changed; ) {
    changed = false;
    for (const fn of functions) {
      const mask = sitesOf(names, fn.fn).reduce((all, site) => all | site.mask, 0);
      if (mask === fn.run) continue;
      fn.run = mask;
      changed = true;
    }
  }
  for (let changed = true; changed; ) {
    changed = false;
    for (const fn of functions) {
      if (fn.follows || !isGuarded(names, sitesOf(names, fn.fn), fn.fn, false)) continue;
      fn.follows = true;
      changed = true;
    }
  }
}

export interface OwnRun {
  assigns: number;
  flushes: boolean;
  guarded: boolean;
}

export function ownRun(names: Names, fn: Node): OwnRun {
  const sites = sitesOf(names, fn);
  const assigns = sites.reduce((all, site) => all | site.mask, 0);
  const flushes = assigns !== 0 && !settles(fn);
  return { assigns, flushes, guarded: flushes && isGuarded(names, sites, fn, false) };
}

export function namedRun(fn: BodyFunction): OwnRun {
  const flushes = fn.run !== 0 && !fn.settles;
  return { assigns: fn.run, flushes, guarded: flushes && fn.follows };
}

function isDiscarded(names: Names, value: Node): boolean {
  let node = value;
  while (isWrapper(node.parent)) node = node.parent;
  const call = node.parent;
  if (!isCallExpression(call) && !isNewExpression(call)) return false;
  const callee = call.expression;
  return callee !== node && isIdentifier(callee) && discardingGlobals.has(callee.text) && names.get(callee)?.class === "global";
}

function clientRoots(component: ComponentWork): Node[] {
  const { syntax } = component;
  return [
    ...syntax.handlers.flatMap((handler) => (handler.value === undefined ? [] : [unwrap(handler.value)])),
    ...[...syntax.gives, ...syntax.provided].map(({ value }) => value.parent),
    ...syntax.lifecycle.map((entry) => entry.fn),
    ...functionsOf(component).filter((fn) => fn.client).map((fn) => fn.fn),
  ];
}

function resultUsed(component: ComponentWork, names: Names, fn: Node): boolean {
  const { syntax } = component;
  if (syntax.handlers.some((handler) => handler.value !== undefined && unwrap(handler.value) === fn)) return false;
  if (syntax.lifecycle.some((entry) => entry.fn === fn)) return false;
  return !isDiscarded(names, fn);
}

function valueUsed(component: ComponentWork, names: Names, assignment: Node): boolean {
  for (let node = assignment, parent = node.parent; ; node = parent, parent = parent.parent) {
    if (isWrapper(parent)) continue;
    if (isExpressionStatement(parent) || isVoidExpression(parent)) return false;
    if (isForStatement(parent)) return node === parent.condition;
    if (isArrowFunction(parent)) return resultUsed(component, names, parent);
    if (isConditionalExpression(parent) && node !== parent.condition) continue;
    if (!isBinaryExpression(parent)) return true;
    const { kind } = parent.operatorToken;
    if (kind === SyntaxKind.CommaToken && node === parent.left) return false;
    if ((kind === SyntaxKind.CommaToken || logical.has(kind)) && node === parent.right) continue;
    return true;
  }
}

function assignmentAt(work: Work, component: ComponentWork, names: Names, node: Node, states: readonly StateVariable[], mask: number): Assignment {
  const text = work.input.tree.text;
  const base = { range: rangeOf(node), mask, name: states[0]?.local ?? states[0]?.name ?? "", operator: "", late: false, toggles: false, interrupted: false };
  if (isForOfStatement(node) || isForInStatement(node)) {
    return { ...base, form: "loop", target: base.range, value: rangeOf(node.statement), used: false };
  }
  const used = valueUsed(component, names, node);
  if (isPrefixUnaryExpression(node) || isPostfixUnaryExpression(node)) {
    const target = rangeOf(node.operand);
    const operator = node.operator === SyntaxKind.PlusPlusToken ? "++" : "--";
    return { ...base, form: isPrefixUnaryExpression(node) ? "prefix" : "postfix", target, operator, value: undefined, used };
  }
  if (!isBinaryExpression(node)) throw new Error(`Unknown form of assignment at ${base.range.start}.`);
  const { left, right, operatorToken } = node;
  const pattern = !isIdentifier(unwrapAll(left)) && stateOf(names, unwrapAll(left)) === undefined;
  const waits = hasAwait(right);
  const inverse = unwrap(right);
  const operand = isPrefixUnaryExpression(inverse) && inverse.operator === SyntaxKind.ExclamationToken ? stateOf(names, unwrap(inverse.operand)) : undefined;
  const again = assignsIn(names, right) | callsMask(maskOf(component, names, right).calls, "assigns");
  return {
    ...base,
    form: pattern ? "pattern" : "set",
    target: rangeOf(left),
    operator: text.slice(operatorToken.getStart(), operatorToken.end - 1),
    value: rangeOf(right),
    used,
    toggles: operatorToken.kind === SyntaxKind.EqualsToken && !pattern && operand !== undefined && 1 << operand.bit === mask,
    late: callsAtLoad(pattern ? node : right) || waits,
    interrupted: waits || (again & mask) !== 0,
  };
}

function findAssignments(work: Work, component: ComponentWork, names: Names, roots: readonly Node[]): void {
  const found = new Map<Node, { states: StateVariable[]; mask: number }>();
  for (const root of roots) {
    walk(root, (node) => {
      const own = names.get(node)?.own;
      const assignment = own?.kind === "state" ? assignmentOf(accessOf(node, own.state)) : undefined;
      if (own?.kind !== "state" || assignment === undefined) return undefined;
      const entry = found.get(assignment) ?? { states: [], mask: 0 };
      if (!entry.states.includes(own.state)) entry.states.push(own.state);
      found.set(assignment, { states: entry.states, mask: entry.mask | (1 << own.state.bit) });
      return undefined;
    });
  }
  component.assignments = [...found]
    .map(([node, { states, mask }]) => assignmentAt(work, component, names, node, states, mask))
    .sort((a, b) => a.range.start - b.range.start || b.range.end - a.range.end);
}

function isLoop(node: Node): boolean {
  return (
    isForStatement(node) ||
    isForOfStatement(node) ||
    isForInStatement(node) ||
    node.kind === SyntaxKind.WhileStatement ||
    node.kind === SyntaxKind.DoStatement
  );
}

function flushedAwaits(fn: Node, sites: readonly Site[]): Range[] {
  const found: Range[] = [];
  ownLevel(fn, (node) => {
    if (!isAwaitExpression(node)) return;
    let needed = sites.some((site) => site.node.getStart() < node.end && !contains(site.node, node));
    for (let current = node.parent; !needed && current !== fn; current = current.parent) {
      if (isLoop(current)) needed = sites.some((site) => current.getStart() <= site.node.getStart() && site.node.end <= current.end);
    }
    if (needed) found.push(rangeOf(node.expression));
  });
  return found;
}

function refuseUnflushable(work: Work, fn: Node, sites: readonly Site[]): void {
  if (isGenerator(fn)) refuse(work, fn, "A generator function in client code that can assign state", "The page is updated when a function ends, and a generator ends only when its caller asks for no more.", "Let the generator give values, and assign the state in a plain function that reads them: `for (const value of steps()) count = value;`.");
  ownLevel(fn, (node) => {
    if (isForOfStatement(node) && node.awaitModifier !== undefined) {
      refuse(
        work,
        node,
        "A `for await` loop in client code that can assign state",
        "The page is updated at each `await` the compiler can see, and this loop hides its own.",
        "Step through it by hand: `const it = source[Symbol.asyncIterator](); for (let next = await it.next(); !next.done; next = await it.next()) { … }`.",
      );
    }
  });
  for (const { node } of sites) {
    for (let current = node.parent; current !== fn; current = current.parent) {
      if (isPropertyDeclaration(current)) refuse(work, node, "State assigned in a class field", "A field runs when an object is made, where the compiler cannot update the page after it.", "Assign the state in a method or in the constructor, or in the function that makes the object.");
    }
  }
}

function runOf(component: ComponentWork, names: Names, fn: Node, sites: readonly Site[]): Run | undefined {
  const body = bodyOf(fn);
  if (body === undefined) return undefined;
  const block = isBlock(body);
  return {
    body: rangeOf(body),
    last: block ? (body.statements.at(-1)?.end ?? body.getStart() + 1) : undefined,
    guarded: isGuarded(names, sites, fn, block),
    assigns: sites.reduce((all, { mask }) => all | mask, 0),
    value: !block && resultUsed(component, names, fn),
    awaits: settles(fn) ? flushedAwaits(fn, sites) : [],
  };
}

function openingBrace(block: Node): Range {
  const start = block.getStart();
  return { start, end: start + 1 };
}

// Undefined for a function that also stops where nothing can be written: at a `for await`, an `await using` or a `yield`.
function waitOf(fn: Node): Wait | undefined {
  const body = bodyOf(fn);
  if (body === undefined || isGenerator(fn) || !settles(fn)) return undefined;
  const awaits: { range: Range; operand: Range }[] = [];
  const resumes: Range[] = [];
  let hidden = false;
  ownLevel(fn, (node) => {
    if (isAwaitExpression(node)) awaits.push({ range: rangeOf(node), operand: rangeOf(node.expression) });
    if (isForOfStatement(node) && node.awaitModifier !== undefined) hidden = true;
    if (isVariableDeclarationList(node) && (node.flags & NodeFlags.AwaitUsing) === NodeFlags.AwaitUsing) hidden = true;
    if (!isTryStatement(node)) return;
    const { tryBlock, catchClause, finallyBlock } = node;
    const tried = hasAwait(tryBlock);
    if (tried && catchClause !== undefined) resumes.push(openingBrace(catchClause.block));
    if (finallyBlock !== undefined && (tried || (catchClause !== undefined && hasAwait(catchClause)))) resumes.push(openingBrace(finallyBlock));
  });
  return hidden ? undefined : { body: rangeOf(body), block: isBlock(body), awaits, resumes };
}

function setWrappers(component: ComponentWork, names: Names): void {
  const uses = new Map<BodyFunction, Identifier[]>();
  ownNodes(component.fn, (node) => {
    const own = names.get(node)?.own;
    if (own?.kind !== "function" || isCallee(node)) return undefined;
    const region = regionOf(component, node);
    if (region.kind === "handler-value" || !isClientCode(region)) return undefined;
    uses.set(own.fn, [...(uses.get(own.fn) ?? []), node as Identifier]);
    return undefined;
  });
  for (const [fn, ids] of uses) {
    const entry = component.clientFunctions.find((client) => client.name === fn.name);
    if (entry === undefined || fn.run === 0 || fn.settles) continue;
    entry.values = ids.map((id) => ({ range: rangeOf(id), shorthand: isShorthandRead(id) }));
    let returns = isArrowFunction(fn.fn) && !isBlock(fn.fn.body);
    let parameters = isFunctionLikeDeclaration(fn.fn) && fn.fn.parameters.length > 0;
    ownLevel(fn.fn, (node) => {
      if (isIdentifier(node) && node.text === "arguments") parameters = true;
      if (isReturnStatement(node) && node.expression !== undefined) returns = true;
    });
    entry.wrapper = { parameters, callsThis: readsThis(fn.fn), value: returns && !ids.every((id) => isDiscarded(names, id)), guarded: fn.follows, assigns: fn.run };
  }
}

export function findRuns(work: Work, names: Names): void {
  for (const component of liveComponents(work)) {
    settleRuns(component, names);
    const roots = clientRoots(component);
    findAssignments(work, component, names, roots);
    findWrites(component, names, roots);
    const runs: Run[] = [];
    const waits: Wait[] = [];
    for (const root of roots) {
      walk(root, (fn) => {
        if (!isFunctionLikeDeclaration(fn)) return undefined;
        const wait = waitOf(fn);
        if (wait !== undefined) waits.push(wait);
        const sites = sitesOf(names, fn);
        if (sites.length === 0) return undefined;
        attempt(() => refuseUnflushable(work, fn, sites));
        const run = fn !== root || settles(fn) ? runOf(component, names, fn, sites) : undefined;
        if (run !== undefined) runs.push(run);
        return undefined;
      });
    }
    component.waits = waits;
    component.runs = runs.sort((a, b) => a.body.start - b.body.start);
    setWrappers(component, names);
  }
}
