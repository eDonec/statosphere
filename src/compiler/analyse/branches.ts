import {
  type ArrowFunction,
  type FunctionExpression,
  isBinaryExpression,
  isBlock,
  isConditionalExpression,
  isIdentifier,
  isJsxElement,
  isJsxAttribute,
  isJsxElementLike,
  isJsxExpression,
  isJsxOpeningElement,
  isJsxSelfClosingElement,
  isLiteralInitialiser,
  isMapCallback,
  isPrefixUnaryExpression,
  isReturnStatement,
  type JsxElement,
  type JsxExpression,
  type JsxSelfClosingElement,
  jsxTagName,
  type Node,
  SyntaxKind,
  unwrapAll,
  walk,
} from "../ts/nodes.ts";
import type { Names } from "./captures.ts";
import { holdsJsx } from "./classify.ts";
import { type ComponentWork, type HostElement, liveComponents, rangeOf, refuse, type Work } from "./index.ts";
import { isHtml, placeOf, rowPlaceOf } from "./markers.ts";
import type { ComponentModel, Conditional, ConditionalTest, Range } from "./model.ts";
import { memberOf, stateOf } from "./resource.ts";
import { hostNames, isHostElement } from "./tags.ts";

export type SideElement = JsxElement | JsxSelfClosingElement;

// The position in `sides` of the element to show, -1 for nothing, or the next condition to ask.
export type Case = number | Test;

export interface Test {
  condition: Node;
  yes: Case;
  no: Case;
}

export interface BranchForm {
  // The expression that is the branch: what a `{…}` holds, or the body of a `.map()` callback.
  site: Node;
  test: Test;
  conditions: Node[];
  sides: SideElement[];
}

function isNothing(node: Node): boolean {
  return node.kind === SyntaxKind.NullKeyword || node.kind === SyntaxKind.FalseKeyword || (isIdentifier(node) && node.text === "undefined");
}

// The forms of SPEC 8.7, or undefined for any other expression.
export function branchForm(expression: Node): BranchForm | undefined {
  const conditions: Node[] = [];
  const sides: SideElement[] = [];
  let other = false;
  const element = (node: Node): number | undefined => {
    const found = unwrapAll(node);
    return isJsxElement(found) || isJsxSelfClosingElement(found) ? sides.push(found) - 1 : undefined;
  };
  const conditional = (node: Node): Test | undefined => {
    const found = unwrapAll(node);
    const and = isBinaryExpression(found) && found.operatorToken.kind === SyntaxKind.AmpersandAmpersandToken;
    if (!and && !isConditionalExpression(found)) return undefined;
    const condition = and ? found.left : (found as { condition: Node }).condition;
    if (holdsJsx(condition)) return undefined;
    conditions.push(condition);
    if (and) return { condition, yes: side(found.right), no: -1 };
    const { whenTrue, whenFalse } = found as { whenTrue: Node; whenFalse: Node };
    return { condition, yes: side(whenTrue), no: side(whenFalse) };
  };
  const side = (node: Node): Case => {
    if (isNothing(unwrapAll(node))) return -1;
    const found = element(node) ?? conditional(node);
    if (found === undefined) other = true;
    return found ?? -1;
  };
  const test = conditional(expression);
  return test === undefined || other || sides.length === 0 ? undefined : { site: expression, test, conditions, sides };
}

function resultOf(fn: ArrowFunction | FunctionExpression): Node | undefined {
  if (!isBlock(fn.body)) return fn.body;
  const [statement, ...others] = fn.body.statements;
  return statement !== undefined && others.length === 0 && isReturnStatement(statement) ? statement.expression : undefined;
}

// The branches of one `{…}`: the whole of it, or the body of each `.map()` callback in it.
export function branchForms(expression: Node): BranchForm[] {
  const whole = branchForm(expression);
  if (whole !== undefined) return [whole];
  const found: BranchForm[] = [];
  walk(expression, (node) => {
    if (isJsxElementLike(node)) return false;
    const result = isMapCallback(node) ? resultOf(node) : undefined;
    const form = result === undefined ? undefined : branchForm(result);
    if (form === undefined) return undefined;
    found.push(form);
    return false;
  });
  return found;
}

const textOnly: ReadonlySet<string> = new Set(["textarea", "title", "style", "script"]);

export function checkBranchPosition(work: Work, component: ComponentWork, expression: JsxExpression): void {
  const { parent } = expression;
  if (!isHtml(work, expression, component.syntax.rootElement as HostElement)) {
    refuse(
      work,
      expression,
      "A branch inside `<svg>` or `<math>`",
      "A branch hides its element with `hidden`, which only HTML elements have.",
      'Keep the element and bind an attribute of it: `<g visibility={open ? "visible" : "hidden"}>…</g>`, or put the condition around the whole `<svg>`.',
    );
  }
  if (!isJsxElement(parent)) return;
  const text = hostNames(work.tags, parent.openingElement)?.some((name) => textOnly.has(name));
  if (text === true) {
    const tag = jsxTagName(parent.openingElement);
    refuse(work, expression, `A branch as a child of \`<${tag}>\``, `\`<${tag}>\` holds text alone, so no element can stand in it.`, `Choose the text instead of an element: \`<${tag}>{open ? "one text" : "another"}</${tag}>\`.`);
  }
}

type Known = { value: unknown } | undefined;

const comparisons: ReadonlyMap<SyntaxKind, (a: never, b: never) => boolean> = new Map([
  [SyntaxKind.EqualsEqualsEqualsToken, (a, b) => a === b],
  [SyntaxKind.ExclamationEqualsEqualsToken, (a, b) => a !== b],
  // biome-ignore lint/suspicious/noDoubleEquals: the operator the author wrote
  [SyntaxKind.EqualsEqualsToken, (a, b) => a == b],
  // biome-ignore lint/suspicious/noDoubleEquals: the operator the author wrote
  [SyntaxKind.ExclamationEqualsToken, (a, b) => a != b],
  [SyntaxKind.LessThanToken, (a, b) => a < b],
  [SyntaxKind.LessThanEqualsToken, (a, b) => a <= b],
  [SyntaxKind.GreaterThanToken, (a, b) => a > b],
  [SyntaxKind.GreaterThanEqualsToken, (a, b) => a >= b],
]);

const isObject = (known: { value: unknown }): boolean => typeof known.value === "object" && known.value !== null;

// The value of an expression that is the same in every instance, as SPEC 8.7 lists them.
function constantOf(component: ComponentWork, names: Names, node: Node): Known {
  const found = unwrapAll(node);
  if (isLiteralInitialiser(found)) return literalValue(found);
  const state = stateOf(names, found);
  if (state?.origin !== undefined) return undefined;
  if (state !== undefined) {
    const initial = component.syntax.initials.get(state);
    if (initial === undefined) return { value: memberOf(component, state)?.member === "loading" ? false : undefined };
    return isLiteralInitialiser(initial) ? literalValue(initial) : undefined;
  }
  if (isIdentifier(found)) {
    const name = names.get(found);
    return found.text === "undefined" && name?.class === "global" ? { value: undefined } : undefined;
  }
  if (isPrefixUnaryExpression(found) && found.operator === SyntaxKind.ExclamationToken) {
    const operand = constantOf(component, names, found.operand);
    return operand && { value: !operand.value };
  }
  if (!isBinaryExpression(found)) return undefined;
  const { kind } = found.operatorToken;
  const left = constantOf(component, names, found.left);
  if (left === undefined) return undefined;
  const right = (): Known => constantOf(component, names, found.right);
  if (kind === SyntaxKind.AmpersandAmpersandToken) return left.value ? right() : left;
  if (kind === SyntaxKind.BarBarToken) return left.value ? left : right();
  if (kind === SyntaxKind.QuestionQuestionToken) return left.value === null || left.value === undefined ? right() : left;
  const compare = comparisons.get(kind);
  const other = compare === undefined ? undefined : right();
  if (compare === undefined || other === undefined || isObject(left) || isObject(other)) return undefined;
  return { value: compare(left.value as never, other.value as never) };
}

function literalValue(node: Node): Known {
  if (node.kind === SyntaxKind.TrueKeyword) return { value: true };
  if (node.kind === SyntaxKind.FalseKeyword) return { value: false };
  if (node.kind === SyntaxKind.NullKeyword) return { value: null };
  if (isPrefixUnaryExpression(node)) return { value: -Number((node.operand as unknown as { text: string }).text) };
  const { text } = node as unknown as { text?: string };
  if (text === undefined) return { value: {} };
  return { value: node.kind === SyntaxKind.NumericLiteral ? Number(text) : text };
}

export function conditionsOf(test: ConditionalTest): Range[] {
  return [test.condition, ...[test.yes, test.no].flatMap((found) => (typeof found === "number" ? [] : conditionsOf(found)))];
}

export function conditionalOf(component: Pick<ComponentModel, "conditionals">, side: number): Conditional | undefined {
  return component.conditionals.find(({ sides }) => sides.some(({ marker }) => marker === side));
}

// The side an element belongs to, which for the element of a side is that side itself.
export function sideOf(component: Pick<ComponentModel, "conditionals" | "elements">, marker: number): number | undefined {
  return conditionalOf(component, marker) === undefined ? component.elements.find((e) => e.marker === marker)?.scope : marker;
}

export function sideIndex(conditional: Conditional, marker: number): number {
  return conditional.sides.findIndex((side) => side.marker === marker);
}

// The side the build put in the document, -1 for none, or undefined when it can differ between copies.
export function initialSide(component: Pick<ComponentModel, "conditionals">, conditional: Conditional): number | undefined {
  const { scope, constant } = conditional;
  const outer = scope === undefined ? undefined : conditionalOf(component, scope);
  if (scope === undefined || outer === undefined || constant === -1) return constant;
  const initial = initialSide(component, outer);
  if (initial === undefined) return undefined;
  return initial === sideIndex(outer, scope) ? constant : -1;
}

function holdsOthers(work: Work, component: ComponentWork, side: SideElement): boolean {
  let found = false;
  walk(side, (node) => {
    if (found) return false;
    if ((isJsxOpeningElement(node) || isJsxSelfClosingElement(node)) && !isHostElement(work.tags, node)) found = true;
    if (isJsxExpression(node) && !isJsxAttribute(node.parent) && !component.syntax.bindings.some(({ expression }) => expression === node)) found = true;
    return undefined;
  });
  return found;
}

export function setConditionals(work: Work, names: Names): void {
  for (const component of liveComponents(work)) {
    const { syntax } = component;
    for (const { branch, reads, inRow } of syntax.bindings) {
      if (branch === undefined || !syntax.marked.has(branch.sides[0] as Node)) continue;
      const model = ({ condition, yes, no }: Test): ConditionalTest => ({
        condition: rangeOf(condition),
        yes: typeof yes === "number" ? yes : model(yes),
        no: typeof no === "number" ? no : model(no),
      });
      const known = (found: Case): number | undefined => {
        if (typeof found === "number") return found;
        const value = constantOf(component, names, found.condition);
        return value && known(value.value ? found.yes : found.no);
      };
      const element = branch.sides[0] as SideElement;
      const { scope, each } = inRow === undefined ? placeOf(work, component, element) : rowPlaceOf(work, component, inRow.row, element);
      (inRow?.model.conditionals ?? component.conditionals).push({
        site: rangeOf(branch.site),
        test: model(branch.test),
        sides: branch.sides.map((element) => {
          const opening = isJsxElement(element) ? element.openingElement : element;
          return { marker: syntax.marked.get(element) as number, component: isHostElement(work.tags, opening) ? undefined : jsxTagName(opening) };
        }),
        mask: reads,
        scope: scope === undefined ? undefined : syntax.marked.get(scope),
        each,
        constant: known(branch.test),
      });
    }
    const sides = syntax.bindings.flatMap(({ branch, inRow }) => (inRow === undefined ? (branch?.sides ?? []) : []));
    component.mixed = component.deep || component.nested && sides.some((side) => holdsOthers(work, component, side));
    component.conditionals.sort((a, b) => a.site.start - b.site.start);
  }
}
