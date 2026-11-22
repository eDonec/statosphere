import {
  type ComponentFunction,
  type Identifier,
  identifiersIn,
  isArrayLiteralExpression,
  isArrowFunction,
  isAssignmentOperator,
  isAwaitExpression,
  isBinaryExpression,
  isBlock,
  isCallExpression,
  isForInStatement,
  isForOfStatement,
  isFunctionDeclaration,
  isFunctionExpression,
  isHostTag,
  isIdentifier,
  isJsxAttribute,
  isJsxElementLike,
  isJsxExpression,
  isJsxSelfClosingElement,
  isObjectLiteralExpression,
  isParenthesizedExpression,
  isPostfixUnaryExpression,
  isPrefixUnaryExpression,
  isPropertyAssignment,
  isShorthandPropertyAssignment,
  isSpreadAssignment,
  isSpreadElement,
  isVariableStatement,
  type JsxExpression,
  type JsxTagged,
  jsxAttributeName,
  mapCallbackOf,
  type Node,
  type Statement,
  SyntaxKind,
  walk,
} from "../ts/nodes.ts";
import type { Names } from "./captures.ts";
import { isFunctionLike, ownNodes } from "./components.ts";
import {
  type BodyFunction,
  type ComponentWork,
  contains,
  type HandlerSyntax,
  type HostElement,
  liveComponents,
  rangeOf,
  refuse,
  refuseLater,
  type Work,
} from "./index.ts";
import type { DerivedConstant, StateVariable } from "./model.ts";

export type Region =
  | { kind: "handler"; handler: HandlerSyntax; node: Node; nested: boolean }
  | { kind: "handler-value"; handler: HandlerSyntax }
  | { kind: "function"; fn: BodyFunction; nested: boolean }
  | { kind: "jsx"; expression: JsxExpression; nested: boolean }
  | { kind: "derived"; derived: DerivedConstant; nested: boolean }
  | { kind: "state"; state: StateVariable }
  | { kind: "body"; statement: Statement | undefined; nested: boolean };

export function unwrap(node: Node): Node {
  let inner = node;
  while (isParenthesizedExpression(inner)) inner = inner.expression;
  return inner;
}

function destructuringTarget(node: Node): Node | undefined {
  let current = node;
  let parent = current.parent;
  while (
    isParenthesizedExpression(parent) ||
    isArrayLiteralExpression(parent) ||
    isObjectLiteralExpression(parent) ||
    isShorthandPropertyAssignment(parent) ||
    isSpreadElement(parent) ||
    isSpreadAssignment(parent) ||
    (isPropertyAssignment(parent) && parent.initializer === current)
  ) {
    current = parent;
    parent = current.parent;
  }
  if (current === node) return undefined;
  if (isBinaryExpression(parent) && parent.left === current && parent.operatorToken.kind === SyntaxKind.EqualsToken) {
    return parent;
  }
  if ((isForOfStatement(parent) || isForInStatement(parent)) && parent.initializer === current) return parent;
  return undefined;
}

export function assignmentOf(target: Node): Node | undefined {
  let node = target;
  let parent = node.parent;
  while (isParenthesizedExpression(parent)) {
    node = parent;
    parent = parent.parent;
  }
  if (isBinaryExpression(parent) && parent.left === node && isAssignmentOperator(parent.operatorToken.kind)) return parent;
  if (
    (isPrefixUnaryExpression(parent) || isPostfixUnaryExpression(parent)) &&
    (parent.operator === SyntaxKind.PlusPlusToken || parent.operator === SyntaxKind.MinusMinusToken)
  ) {
    return parent;
  }
  if ((isForOfStatement(parent) || isForInStatement(parent)) && parent.initializer === node) return parent;
  return destructuringTarget(node);
}

export function isPureWrite(target: Node): boolean {
  const assignment = assignmentOf(target);
  if (assignment === undefined) return false;
  if (isBinaryExpression(assignment)) return assignment.operatorToken.kind === SyntaxKind.EqualsToken;
  return isForOfStatement(assignment) || isForInStatement(assignment);
}

export function isCallee(node: Node): boolean {
  let current = node;
  while (isParenthesizedExpression(current.parent)) current = current.parent;
  return isCallExpression(current.parent) && current.parent.expression === current;
}

export function holdsJsx(node: Node): boolean {
  let found = false;
  walk(node, (inner) => {
    if (found) return false;
    if (isJsxElementLike(inner)) found = true;
    return undefined;
  });
  return found;
}

export function afterAwait(fn: Node, node: Node): boolean {
  let found = false;
  walk(fn, (inner) => {
    if (found) return false;
    if (inner !== fn && isFunctionLike(inner)) return false;
    if (isAwaitExpression(inner) && inner.end <= node.getStart()) found = true;
    return undefined;
  });
  return found;
}

function bodyFunctions(fn: ComponentFunction): BodyFunction[] {
  const body = fn.body;
  if (body === undefined || !isBlock(body)) return [];
  const found: BodyFunction[] = [];
  const add = (name: string, statement: Statement, node: Node, declaration: Node): void => {
    found.push({ name, statement, fn: node, declaration, client: false, reads: 0, assigns: 0, calls: new Set() });
  };
  for (const statement of body.statements) {
    if (isFunctionDeclaration(statement) && statement.name !== undefined) {
      add(statement.name.text, statement, statement, statement);
    } else if (isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        const value = declaration.initializer === undefined ? undefined : unwrap(declaration.initializer);
        if (!isIdentifier(declaration.name) || value === undefined) continue;
        if (isArrowFunction(value) || isFunctionExpression(value)) {
          add(declaration.name.text, statement, value, declaration);
        }
      }
    }
  }
  return found;
}

function findHandlerSyntax(work: Work, component: ComponentWork): HandlerSyntax[] {
  const found: HandlerSyntax[] = [];
  const returned = component.syntax.returned;
  ownNodes(component.fn, (node) => {
    if (!isJsxAttribute(node) || !/^on/i.test(jsxAttributeName(node))) return undefined;
    const opening = node.parent.parent as JsxTagged;
    if (!isHostTag(opening)) {
      const value = node.initializer !== undefined && isJsxExpression(node.initializer) ? node.initializer.expression : undefined;
      if (value !== undefined && (isArrowFunction(unwrap(value)) || isFunctionExpression(unwrap(value)))) {
        refuseLater(work, node, "A handler passed as a prop to a component");
      }
      return undefined;
    }
    if (returned === undefined || !contains(returned, node)) {
      refuse(work, node, "A handler or binding on JSX outside the `return` of a live component", "none");
    }
    const element = (isJsxSelfClosingElement(opening) ? opening : opening.parent) as HostElement;
    const value = node.initializer !== undefined && isJsxExpression(node.initializer) ? node.initializer.expression : undefined;
    found.push({ attribute: node, element, value });
    return undefined;
  });
  return found;
}

export function candidates(work: Work): readonly Node[] {
  for (const component of liveComponents(work)) {
    const syntax = component.syntax;
    syntax.bodyFunctions = bodyFunctions(component.fn);
    for (const fn of syntax.bodyFunctions) syntax.own.set(fn.declaration.getStart(), { kind: "function", fn });
    syntax.handlers = findHandlerSyntax(work, component);
  }
  return identifiersIn(work.input.tree);
}

export function regionOf(component: ComponentWork, node: Node): Region {
  const { syntax, fn } = component;
  let nested = false;
  for (let current = node.parent; current !== fn; current = current.parent) {
    const handler = syntax.handlers.find((h) => h.value !== undefined && unwrap(h.value) === current);
    if (handler !== undefined && isFunctionLike(current)) return { kind: "handler", handler, node: current, nested };
    const own = syntax.bodyFunctions.find((f) => f.fn === current);
    if (own !== undefined) return { kind: "function", fn: own, nested };
    if (isJsxExpression(current)) {
      const named = syntax.handlers.find((h) => h.attribute.initializer === current);
      if (named !== undefined) return { kind: "handler-value", handler: named };
      return { kind: "jsx", expression: current, nested };
    }
    for (const [derived, call] of syntax.derivedCalls) {
      if (call.arguments[0] === current) return { kind: "derived", derived, nested };
    }
    for (const [state, call] of syntax.stateCalls) {
      if (call.arguments[0] === current) return { kind: "state", state };
    }
    if (fn.body !== undefined && isBlock(fn.body) && current.parent === fn.body) return { kind: "body", statement: current as Statement, nested };
    if (isFunctionLike(current)) nested = true;
  }
  return { kind: "body", statement: undefined, nested };
}

export function isClientRegion(component: ComponentWork, region: Region): boolean {
  if (region.kind === "handler" || region.kind === "handler-value") return true;
  if (region.kind === "function") return region.fn.client;
  return region.kind === "jsx" && component.syntax.bindings.some((binding) => binding.expression === region.expression);
}

interface Read {
  id: Identifier;
  region: Region;
}

function ownReads(component: ComponentWork, names: Names): Read[] {
  const reads: Read[] = [];
  ownNodes(component.fn, (node) => {
    if (!isIdentifier(node)) return undefined;
    const name = names.get(node);
    if (name?.own === undefined) return undefined;
    reads.push({ id: node, region: regionOf(component, node) });
    return undefined;
  });
  return reads;
}

export function maskOf(component: ComponentWork, names: Names, root: Node): { reads: number; calls: Set<BodyFunction> } {
  let reads = 0;
  const calls = new Set<BodyFunction>();
  for (const id of identifiersIn(root)) {
    const own = names.get(id)?.own;
    if (own === undefined || !contains(component.fn, id)) continue;
    if (own.kind === "state" && !isPureWrite(id)) reads |= 1 << own.state.bit;
    else if (own.kind === "derived") reads |= own.derived.mask;
    else if (own.kind === "function" && isCallee(id)) calls.add(own.fn);
  }
  return { reads, calls };
}

export function assignsIn(names: Names, root: Node): number {
  let assigns = 0;
  for (const id of identifiersIn(root)) {
    const own = names.get(id)?.own;
    if (own?.kind === "state" && assignmentOf(id) !== undefined) assigns |= 1 << own.state.bit;
  }
  return assigns;
}

function closeFunctions(functions: readonly BodyFunction[]): void {
  for (let changed = true; changed; ) {
    changed = false;
    for (const fn of functions) {
      for (const called of fn.calls) {
        const reads = fn.reads | called.reads;
        const assigns = fn.assigns | called.assigns;
        if (reads !== fn.reads || assigns !== fn.assigns) {
          fn.reads = reads;
          fn.assigns = assigns;
          changed = true;
        }
      }
    }
  }
}

export function callsMask(calls: ReadonlySet<BodyFunction>, field: "reads" | "assigns"): number {
  let mask = 0;
  for (const fn of calls) mask |= fn[field];
  return mask;
}

function markClient(fn: BodyFunction): void {
  if (fn.client) return;
  fn.client = true;
  for (const called of fn.calls) markClient(called);
}

function jsxPlace(expression: JsxExpression): "child" | "host-attribute" | "component-attribute" {
  const parent = expression.parent;
  if (!isJsxAttribute(parent)) return "child";
  return isHostTag(parent.parent.parent as JsxTagged) ? "host-attribute" : "component-attribute";
}

function mapSourceReads(expression: JsxExpression, id: Identifier): boolean {
  const inner = expression.expression === undefined ? undefined : unwrap(expression.expression);
  if (inner === undefined || !isCallExpression(inner) || mapCallbackOf(inner) === undefined) return false;
  const callee = inner.expression;
  return contains(callee, id) && !contains(inner.arguments[0] as Node, id);
}

function hostOf(expression: JsxExpression): HostElement {
  const parent = expression.parent;
  if (isJsxAttribute(parent)) {
    const opening = parent.parent.parent as JsxTagged;
    return (isJsxSelfClosingElement(opening) ? opening : opening.parent) as HostElement;
  }
  return parent as HostElement;
}

function checkBindingRegion(work: Work, component: ComponentWork, expression: JsxExpression, id: Identifier): void {
  const returned = component.syntax.returned;
  if (returned === undefined || !contains(returned, expression)) {
    refuse(work, id, "A handler or binding on JSX outside the `return` of a live component", "none");
  }
  if (mapSourceReads(expression, id)) refuse(work, id, "A `.map()` whose source reads state", 4);
  if (expression.expression !== undefined && holdsJsx(expression.expression)) {
    refuse(work, id, "A JSX expression that reads state and holds JSX", 3);
  }
  if (jsxPlace(expression) === "component-attribute") refuse(work, id, "State read in an attribute passed to a component", 6);
}

function checkPositions(work: Work, component: ComponentWork, names: Names, reads: readonly Read[]): void {
  for (const { id, region } of reads) {
    const target = names.get(id)?.own;
    if (target === undefined) continue;
    const client = isClientRegion(component, region);
    if (target.kind === "function") {
      if (region.kind === "handler-value") continue;
      if (!isCallee(id) && (client || region.kind === "derived")) {
        refuse(work, id, "A client function named anywhere but as a callee or as an `on*` value", 3);
      }
      continue;
    }
    if (target.kind === "derived" && client && !isPureWrite(id)) {
      refuseLater(work, id, "A read of a derived constant in client code");
    }
    if (target.kind !== "state") continue;
    const assignment = assignmentOf(id);
    if (region.kind === "handler" || (region.kind === "function" && region.fn.client)) {
      if (assignment === undefined) continue;
      const fn = region.kind === "handler" ? region.node : region.fn.fn;
      if (region.nested) refuse(work, id, "State assigned inside a function nested in client code", 3);
      if (afterAwait(fn, id)) refuse(work, id, "State assigned after an `await`", 3);
    } else if (region.kind === "jsx" && assignment === undefined) {
      checkBindingRegion(work, component, region.expression, id);
    }
  }
}

export function classify(work: Work, names: Names): void {
  for (const component of liveComponents(work)) {
    const { syntax } = component;
    const reads = ownReads(component, names);
    for (const derived of component.derived) {
      const call = syntax.derivedCalls.get(derived);
      const argument = call?.arguments[0];
      if (argument !== undefined) derived.mask = maskOf(component, names, argument).reads;
    }
    for (const fn of syntax.bodyFunctions) {
      const found = maskOf(component, names, fn.fn);
      fn.reads = found.reads;
      fn.calls = found.calls;
      fn.assigns = assignsIn(names, fn.fn);
    }
    closeFunctions(syntax.bodyFunctions);

    const roots = new Set<BodyFunction>();
    for (const handler of syntax.handlers) {
      if (handler.value === undefined) continue;
      const value = unwrap(handler.value);
      if (isIdentifier(value)) {
        const own = names.get(value)?.own;
        if (own?.kind === "function") roots.add(own.fn);
        continue;
      }
      for (const fn of maskOf(component, names, value).calls) roots.add(fn);
    }
    const expressions = new Set<JsxExpression>();
    for (const { region } of reads) if (region.kind === "jsx") expressions.add(region.expression);
    for (const expression of expressions) {
      if (expression.expression === undefined || jsxPlace(expression) === "component-attribute") continue;
      const found = maskOf(component, names, expression.expression);
      const mask = found.reads | callsMask(found.calls, "reads");
      if (mask === 0) continue;
      syntax.bindings.push({ expression, element: hostOf(expression), reads: mask });
      for (const fn of found.calls) roots.add(fn);
    }
    for (const fn of roots) markClient(fn);
    checkPositions(work, component, names, reads);
    for (const fn of syntax.bodyFunctions) {
      if (!fn.client) continue;
      if (isVariableStatement(fn.statement) && fn.statement.declarationList.declarations.length > 1) {
        refuseLater(work, fn.declaration, "A client function declared beside other names in one statement");
      }
      component.clientFunctions.push({
        name: fn.name,
        declaration: rangeOf(fn.statement),
        assignsMask: fn.assigns,
        readsMask: fn.reads,
      });
    }
  }
}

