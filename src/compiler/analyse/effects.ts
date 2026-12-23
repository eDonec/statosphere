import {
  type ArrowFunction,
  callsAtLoad,
  type CallExpression,
  type FunctionExpression,
  isArrowFunction,
  isBinaryExpression,
  isBlock,
  isCaseClause,
  isDefaultClause,
  isExpressionStatement,
  isFunctionExpression,
  isIdentifier,
  isLiteralInitialiser,
  isPostfixUnaryExpression,
  isPrefixUnaryExpression,
  isReturnStatement,
  isVoidExpression,
  type Node,
  type ReturnStatement,
  runeOf,
  type Statement,
  SyntaxKind,
  unwrap,
  unwrapAll,
  walk,
} from "../ts/nodes.ts";
import ss1150 from "../diagnostics/ss1150.ts";
import type { Names } from "./captures.ts";
import { callsMask, maskOf } from "./classify.ts";
import { spliceable } from "./events.ts";
import { liveComponents, rangeOf, refuse, reportAt, type Work } from "./index.ts";
import type { Effect, Lifecycle } from "./model.ts";
import { loadingMask, type ResourceWork } from "./resource.ts";
import { isAsync, isGenerator, ownLevel, ownRun } from "./runs.ts";

export interface LifecycleSyntax {
  rune: "$effect" | "$client";
  statement: Statement;
  fn: ArrowFunction | FunctionExpression;
}

const isFunctionLiteral = (node: Node): node is ArrowFunction | FunctionExpression => isArrowFunction(node) || isFunctionExpression(node);

export function readLifecycle(work: Work): void {
  walk(work.input.tree, (node) => {
    const rune = runeOf(node);
    if (rune !== "$effect" && rune !== "$client") return undefined;
    const call = node as CallExpression;
    const statement = call.parent;
    const component = work.components.find(({ fn }) => fn.body !== undefined && fn.body === statement.parent);
    if (component === undefined || !isIdentifier(call.expression) || !isExpressionStatement(statement)) {
      return refuse(work, call, `A call of \`${rune}\` that is not a statement at the top level of a component body`, "none");
    }
    const [argument] = call.arguments;
    const fn = argument === undefined ? undefined : unwrap(argument);
    if (fn === undefined || call.arguments.length !== 1 || !isFunctionLiteral(fn)) {
      return refuse(work, argument ?? call, `A call of \`${rune}\` whose argument is not one inline function`, "none");
    }
    if (rune === "$effect" && isAsync(fn)) refuse(work, fn, "An `async` function given to `$effect`", "none");
    if (rune === "$effect" && isGenerator(fn)) refuse(work, fn, "A generator function given to `$effect`", "none");
    if (rune === "$client") checkReturns(work, fn);
    component.syntax.lifecycle.push({ rune, statement, fn });
    return undefined;
  });
}

function shortText(node: Node): string {
  const lines = node.getText().split("\n").map((line) => line.trim());
  return lines.length === 1 ? (lines[0] as string) : `${lines[0]} … ${lines.at(-1)}`;
}

const comparing: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.AmpersandAmpersandToken,
  SyntaxKind.BarBarToken,
  SyntaxKind.QuestionQuestionToken,
  SyntaxKind.AmpersandAmpersandEqualsToken,
  SyntaxKind.BarBarEqualsToken,
  SyntaxKind.QuestionQuestionEqualsToken,
]);

function cleanupOf(value: Node): Effect["cleanup"] {
  const inner = unwrap(value);
  if (isFunctionLiteral(inner)) return "function";
  if (isLiteralInitialiser(inner) || isPrefixUnaryExpression(inner) || isPostfixUnaryExpression(inner) || isVoidExpression(inner)) return "none";
  if (isIdentifier(inner) && inner.text === "undefined") return "none";
  if (!isBinaryExpression(inner)) return "maybe";
  const { kind } = inner.operatorToken;
  if (kind === SyntaxKind.EqualsToken || kind === SyntaxKind.CommaToken) return cleanupOf(inner.right);
  return comparing.has(kind) ? "maybe" : "none";
}

function returnsOf(fn: ArrowFunction | FunctionExpression): ReturnStatement[] {
  const found: ReturnStatement[] = [];
  ownLevel(fn, (node) => {
    if (isReturnStatement(node)) found.push(node);
  });
  return found;
}

function asStatement(statement: ReturnStatement, value: Node): string {
  const text = shortText(value);
  const kept = `${/^(\{|function\b|class\b)/.test(text) ? `(${text})` : text}; return;`;
  const { parent } = statement;
  return isBlock(parent) || isCaseClause(parent) || isDefaultClause(parent) ? kept : `{ ${kept} }`;
}

function checkReturns(work: Work, fn: ArrowFunction | FunctionExpression): void {
  const { body } = fn;
  if (!isBlock(body)) {
    const inner = unwrapAll(body);
    if (isFunctionLiteral(inner)) reportAt(work, ss1150, inner, shortText(inner), "body");
    return;
  }
  for (const statement of returnsOf(fn)) {
    if (statement.expression === undefined) continue;
    const returned = unwrapAll(statement.expression);
    const value = isVoidExpression(returned) ? unwrapAll(returned.expression) : returned;
    if (isFunctionLiteral(returned)) reportAt(work, ss1150, statement, shortText(statement), "cleanup");
    else if (isLiteralInitialiser(value) || isIdentifier(value)) reportAt(work, ss1150, statement, shortText(statement), "value");
    else reportAt(work, ss1150, statement, asStatement(statement, value), "expression");
  }
}

function lifecycleOf(names: Names, { statement, fn }: LifecycleSyntax, trailing?: Node): Lifecycle {
  const { body } = fn;
  return {
    statement: rangeOf(statement),
    fn: rangeOf(fn),
    body: rangeOf(body),
    form: !spliceable(fn, trailing) ? "function" : isBlock(body) ? "block" : "expression",
    calls: callsAtLoad(body),
    ...ownRun(names, fn),
  };
}

function effectOf(names: Names, entry: LifecycleSyntax): Omit<Effect, "mask"> {
  const { fn } = entry;
  const { body } = fn;
  const last = isBlock(body) ? body.statements.at(-1) : undefined;
  const value = last !== undefined && isReturnStatement(last) ? last.expression : undefined;
  const trailing = last !== undefined && value !== undefined && isFunctionLiteral(unwrap(value)) ? last : undefined;
  const values = isBlock(body) ? returnsOf(fn).flatMap((r) => (r.expression === undefined ? [] : [r.expression])) : [body];
  const kinds = values.map(cleanupOf);
  return {
    ...lifecycleOf(names, entry, trailing),
    trailing: trailing === undefined ? undefined : { statement: rangeOf(trailing), value: rangeOf(value as Node) },
    cleanup: kinds.includes("maybe") ? "maybe" : kinds.includes("function") ? "function" : "none",
  };
}

function refreshEffect(resource: ResourceWork, index: number): Effect {
  const { statement, fn, fetcher, bit } = resource;
  const own = (1 << bit) | loadingMask(resource) | (1 << (bit + 2));
  return {
    resource: index,
    statement: rangeOf(statement),
    fn: fetcher,
    body: fetcher,
    form: "expression",
    calls: true,
    assigns: loadingMask(resource),
    flushes: true,
    guarded: false,
    trailing: undefined,
    cleanup: "none",
    mask: fn.reads & ~own,
  };
}

export function findLifecycle(work: Work, names: Names): void {
  for (const component of liveComponents(work)) {
    for (const entry of component.syntax.lifecycle) {
      if (entry.rune === "$client") {
        component.clients.push(lifecycleOf(names, entry));
        continue;
      }
      const { reads, calls } = maskOf(component, names, entry.fn);
      component.effects.push({ ...effectOf(names, entry), mask: reads | callsMask(calls, "reads") });
    }
    component.resources.forEach((resource, index) => {
      if (resource.when === "attach") component.effects.push(refreshEffect(resource, index));
    });
    component.effects.sort((a, b) => a.statement.start - b.statement.start);
  }
}
