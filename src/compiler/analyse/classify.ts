import ss1031 from "../diagnostics/ss1031.ts";
import {
  calledProp,
  sidesOf,
  runeOf,
  isJsxElement,
  isConditionalExpression,
  absenceTest,
  attributeValue,
  type ComponentFunction,
  type Identifier,
  identifiersIn,
  entryOf,
  isArrayLiteralExpression,
  isArrowFunction,
  isAssignmentOperator,
  isBinaryExpression,
  isBlock,
  isCallExpression,
  isForInStatement,
  isForOfStatement,
  isFunctionDeclaration,
  isFunctionExpression,
  isHandlerName,
  isIdentifier,
  isJsxAttribute,
  isJsxElementLike,
  isJsxExpression,
  isJsxSelfClosingElement,
  openingOf,
  isMapCallback,
  isObjectLiteralExpression,
  isPostfixUnaryExpression,
  isPrefixUnaryExpression,
  isPropertyAccessExpression,
  isPropertyAssignment,
  isShorthandPropertyAssignment,
  isShorthandRead,
  isSpreadAssignment,
  isSpreadElement,
  isVariableDeclaration,
  isVariableStatement,
  isWrapper,
  isComponentFunction,
  type JsxAttribute,
  type JsxExpression,
  type JsxTagged,
  jsxOpenings,
  findJsxAttribute,
  jsxAttributeName,
  jsxTagName,
  slotUses,
  importedName,
  type Node,
  NodeFlags,
  type Statement,
  SyntaxKind,
  statosphereImports,
  unwrap,
  walk,
} from "../ts/nodes.ts";
import type { DeclarationSite } from "../ts/session.ts";
import { type BranchForm, branchForms, conditionsOf } from "./branches.ts";
import { awaitIn, type NameInfo, type Names } from "./captures.ts";
import { styleGroups } from "./bindings.ts";
import { isFunctionLike, ownNodes } from "./components.ts";
import type { LifecycleSyntax } from "./effects.ts";
import {
  attempt,
  type BindingSyntax,
  type BodyFunction,
  type ComponentWork,
  type Own,
  contains,
  guarded,
  type GivenSyntax,
  type HandlerSyntax,
  type HostElement,
  isWithin,
  leave,
  liveComponents,
  rangeOf,
  refuse,
  reportAt,
  reportForm,
  type Work } from "./index.ts";
import { failedIn } from "./failed.ts";
import { isSettledSide } from "./forms.ts";
import type { DerivedConstant, DerivedRead, Range, StateVariable } from "./model.ts";
import { type ClientListForm, clientListForm, isChain, listForm } from "./lists.ts";
import { partForm } from "./parts.ts";
import { isReached } from "./passes.ts";
import { givenTo, ownOf, heldBy, isCalled, isGiven, isState, isWrittenIn, passOf } from "./live-props.ts";
import { factOf } from "./load.ts";
import { loadingMask } from "./resource.ts";
import { listsIn } from "./rows.ts";
import { checkBuiltProvider, holdsFunction, isProviderValue, settleProvided, unreadFunctions } from "./shared.ts";
import { accessOf, derivedNames, keyword } from "./state.ts";
import { isHostElement } from "./tags.ts";

export type Region =
  | { kind: "handler"; handler: HandlerSyntax; node: Node; nested: boolean }
  | { kind: "handler-value"; handler: HandlerSyntax }
  | { kind: "given"; given: GivenSyntax; nested: boolean }
  | { kind: "provided"; nested: boolean }
  | { kind: "lifecycle"; entry: LifecycleSyntax; nested: boolean }
  | { kind: "function"; fn: BodyFunction; nested: boolean }
  | { kind: "jsx"; expression: JsxExpression; nested: boolean }
  | { kind: "derived"; derived: DerivedConstant; nested: boolean }
  | { kind: "state"; state: StateVariable }
  | { kind: "failed" }
  | { kind: "unread" }
  | { kind: "body"; statement: Statement | undefined; nested: boolean };

function destructuringTarget(node: Node): Node | undefined {
  let current = node;
  let parent = current.parent;
  while (
    isWrapper(parent) ||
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
  while (isWrapper(parent)) {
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
  while (isWrapper(current.parent)) current = current.parent;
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

function bodyFunctions(fn: ComponentFunction): BodyFunction[] {
  const body = fn.body;
  if (body === undefined || !isBlock(body)) return [];
  const found: BodyFunction[] = [];
  const add = (name: string, statement: Statement, node: Node, declaration: Node): void => {
    found.push({ name, statement, fn: node, declaration, client: false, reads: 0, assigns: 0, run: 0, settles: false, follows: false, calls: new Set() });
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

// Reports JSX that is not in the `return` once, whatever is in it. A component with no one `return` has an error already.
export function outsideReturn(work: Work, component: ComponentWork, node: Node): void {
  const { returned, failed } = component.syntax;
  if (returned === undefined || contains(returned, node)) return;
  let outer = node;
  for (let current = node; current !== component.fn; current = current.parent) if (isJsxElementLike(current)) outer = current;
  if (failed.has(outer)) leave();
  failed.add(outer);
  const name = isVariableDeclaration(outer.parent) && isIdentifier(outer.parent.name) ? outer.parent.name.text : undefined;
  refuse(
    work,
    node,
    "A handler or binding on JSX outside the `return` of a live component",
    "The compiler finds what is live by its place in the returned element.",
    name === undefined
      ? "Write this element inside the element that the component returns, or make it a component of its own that takes what it reads as props."
      : `Write the element where \`{${name}}\` stands in the \`return\`, or make it a component of its own and use that there.`,
  );
}

function findHandlerSyntax(work: Work, component: ComponentWork): HandlerSyntax[] {
  const found: HandlerSyntax[] = [];
  const returned = component.syntax.returned;
  ownNodes(component.fn, guarded((node) => {
    if (!isJsxAttribute(node) || !/^on/i.test(jsxAttributeName(node))) return undefined;
    const opening = node.parent.parent as JsxTagged;
    if (!isHostElement(work.tags, opening)) return undefined;
    outsideReturn(work, component, node);
    if (returned === undefined) return undefined;
    const element = (isJsxSelfClosingElement(opening) ? opening : opening.parent) as HostElement;
    const value = node.initializer !== undefined && isJsxExpression(node.initializer) ? node.initializer.expression : undefined;
    found.push({ attribute: node, element, value });
    return undefined;
  }));
  return found;
}

function findGivenSyntax(work: Work, component: ComponentWork): GivenSyntax[] {
  if (work.input.part !== undefined) return [];
  const found: GivenSyntax[] = [];
  const { returned } = component.syntax;
  ownNodes(component.fn, guarded((node) => {
    if (!isJsxAttribute(node) || !isGiven(work, component, node)) return undefined;
    outsideReturn(work, component, node);
    if (returned === undefined) return undefined;
    const opening = node.parent.parent as JsxTagged;
    found.push({ attribute: node, element: isJsxSelfClosingElement(opening) ? opening : opening.parent, value: attributeValue(node) as Node });
    return undefined;
  }));
  return found;
}

export function candidates(work: Work): readonly Node[] {
  for (const component of liveComponents(work)) {
    const syntax = component.syntax;
    syntax.bodyFunctions = bodyFunctions(component.fn);
    for (const fn of syntax.bodyFunctions) syntax.own.set(fn.declaration.getStart(), { kind: "function", fn });
    syntax.handlers = findHandlerSyntax(work, component);
    syntax.gives = findGivenSyntax(work, component);
  }
  return identifiersIn(work.input.tree);
}

export function functionsOf(component: ComponentWork): BodyFunction[] {
  return [...component.syntax.bodyFunctions, ...component.resources.map(({ fn }) => fn)];
}

export function regionOf(component: ComponentWork, node: Node): Region {
  const { syntax, fn } = component;
  let nested = false;
  for (let current: Node = node; current !== fn; current = current.parent) {
    if (syntax.failed.has(current)) return { kind: "failed" };
    if (syntax.unread.has(current)) return { kind: "unread" };
    const handler = syntax.handlers.find((h) => h.value !== undefined && unwrap(h.value) === current);
    if (handler !== undefined && isFunctionLike(current)) return { kind: "handler", handler, node: current, nested };
    const given = syntax.gives.find(({ value }) => value === current);
    if (given !== undefined) return { kind: "given", given, nested };
    if (syntax.provided.some(({ value }) => value === current)) return { kind: "provided", nested };
    const entry = syntax.lifecycle.find((l) => l.fn === current);
    if (entry !== undefined) return { kind: "lifecycle", entry, nested };
    const own = functionsOf(component).find((f) => f.fn === current);
    if (own !== undefined) return { kind: "function", fn: own, nested };
    if (isJsxExpression(current)) {
      const named = syntax.handlers.find((h) => h.attribute.initializer === current);
      if (named !== undefined) return { kind: "handler-value", handler: named };
      if (failedIn(component, current)) return { kind: "failed" };
      return { kind: "jsx", expression: current, nested };
    }
    for (const [derived, call] of syntax.derivedCalls) {
      if (call.arguments[0] === current) return { kind: "derived", derived, nested };
    }
    for (const [state, initial] of syntax.initials) {
      if (initial === current) return { kind: "state", state };
    }
    if (fn.body !== undefined && isBlock(fn.body) && current.parent === fn.body) return { kind: "body", statement: current as Statement, nested };
    if (isFunctionLike(current)) nested = true;
  }
  return { kind: "body", statement: undefined, nested };
}

// Code that runs in the browser only: a binding and a derived constant also run in the build.
export function isClientCode(region: Region): boolean {
  if (region.kind === "function") return region.fn.client;
  return region.kind === "handler" || region.kind === "handler-value" || region.kind === "given" || region.kind === "provided" || region.kind === "lifecycle";
}

// The binding or branch of a JSX expression whose client code holds this node.
export function bindingAt(component: ComponentWork, expression: JsxExpression, node: Node): BindingSyntax | undefined {
  return component.syntax.bindings.find((b) => b.expression === expression && (b.parts?.some((part) => contains(part, node)) ?? true));
}

export function isClientRegion(component: ComponentWork, region: Region, node: Node): boolean {
  if (isClientCode(region)) return true;
  if (region.kind === "state") return component.starts.includes(region.state);
  if (region.kind === "derived") return region.derived.reads.length > 0;
  if (region.kind !== "jsx") return false;
  return bindingAt(component, region.expression, node) !== undefined;
}

interface Read {
  id: Identifier;
  region: Region;
}

const isFixedTest = (own: Own, id: Identifier): boolean => own.kind === "state" && own.state.settled === true && absenceTest(id) !== undefined;

function ownReads(component: ComponentWork, names: Names): Read[] {
  const reads: Read[] = [];
  ownNodes(component.fn, (node) => {
    if (!isIdentifier(node)) return undefined;
    const name = names.get(node);
    if (name?.own === undefined) return undefined;
    const region = regionOf(component, node);
    if (!isFixedTest(name.own, node) || isClientCode(region)) reads.push({ id: node, region });
    return undefined;
  });
  return reads;
}

// A function given in an attribute may be a component of its own, whose props are no state of the one around it.
function isOfNested(component: ComponentWork, id: Node, state: StateVariable): boolean {
  let node: Node = id;
  while (node !== component.fn && !(isComponentFunction(node) && isWithin(rangeOf(node), state.declaration))) node = node.parent;
  return node !== component.fn;
}

export function maskOf(component: ComponentWork, names: Names, root: Node): { reads: number; calls: Set<BodyFunction> } {
  let reads = 0;
  const calls = new Set<BodyFunction>();
  for (const id of identifiersIn(root)) {
    const own = names.get(id)?.own;
    if (own === undefined || !contains(component.fn, id)) continue;
    if (isFixedTest(own, id)) continue;
    if (own.kind === "state" && isOfNested(component, id, own.state)) continue;
    if (own.kind === "state" && !isPureWrite(accessOf(id, own.state))) reads |= 1 << own.state.bit;
    else if (own.kind === "derived") reads |= own.derived.mask;
    else if (own.kind === "function") calls.add(own.fn);
  }
  return { reads, calls };
}

export function assignsIn(names: Names, root: Node): number {
  let assigns = 0;
  for (const id of identifiersIn(root)) {
    const own = names.get(id)?.own;
    if (own?.kind === "state" && assignmentOf(accessOf(id, own.state)) !== undefined) assigns |= 1 << own.state.bit;
    if (own?.kind === "refresh" && isCallee(id.parent)) assigns |= loadingMask(own.resource);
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

export function readMask(component: ComponentWork, names: Names, node: Node): number {
  const { reads, calls } = maskOf(component, names, node);
  return reads | callsMask(calls, "reads");
}

function settleMasks(component: ComponentWork, names: Names): void {
  const { syntax } = component;
  const functions = functionsOf(component);
  for (const fn of functions) fn.assigns = assignsIn(names, fn.fn);
  for (let changed = true; changed; ) {
    changed = false;
    for (const fn of functions) {
      const found = maskOf(component, names, fn.fn);
      fn.reads |= found.reads;
      fn.calls = found.calls;
    }
    closeFunctions(functions);
    for (const derived of component.derived) {
      const argument = syntax.derivedCalls.get(derived)?.arguments[0];
      if (argument === undefined) continue;
      const mask = readMask(component, names, argument);
      if (mask !== derived.mask) {
        derived.mask = mask;
        changed = true;
      }
    }
  }
}

function readLoopConstants(work: Work, component: ComponentWork, names: Map<Node, NameInfo>): void {
  const { syntax } = component;
  ownNodes(component.fn, guarded((node) => {
    if (!isMapCallback(node) || !isBlock(node.body) || !holdsJsx(node) || regionOf(component, node).kind !== "jsx") return undefined;
    for (const statement of node.body.statements) {
      if (!isVariableStatement(statement) || holdsJsx(statement)) continue;
      for (const declaration of statement.declarationList.declarations) {
        const { initializer } = declaration;
        if (keyword(declaration) !== "const" || initializer === undefined || isFunctionLike(unwrap(initializer))) continue;
        const mask = readMask(component, names, initializer);
        if (mask === 0) continue;
        const pattern = derivedNames(work, declaration);
        const constant: DerivedConstant = { names: pattern.names, accessors: pattern.accessors, declaration: rangeOf(declaration), expression: rangeOf(initializer), mask, inlined: false, shared: [], kept: false, keyed: false, outside: [], mixed: [], reads: [] };
        component.loopConstants.push(constant);
        syntax.derivedCalls.set(constant, { arguments: [initializer] });
        const own: Own = { kind: "derived", derived: constant, initialiser: initializer };
        const starts = new Set(pattern.at.map((at) => at.getStart()));
        for (const start of starts) syntax.own.set(start, own);
        for (const id of identifiersIn(node)) {
          const name = names.get(id);
          if (name?.declaration?.start !== undefined && starts.has(name.declaration.start)) names.set(id, { ...name, class: "own", own });
        }
      }
    }
    return undefined;
  }));
}

function jsxPlace(work: Work, expression: JsxExpression): "child" | "host-attribute" | "component-attribute" {
  const parent = expression.parent;
  if (!isJsxAttribute(parent)) return "child";
  return isHostElement(work.tags, parent.parent.parent as JsxTagged) ? "host-attribute" : "component-attribute";
}

// `children ? children(value) : value`, where only the build can call what a use gives, so the browser has the other side alone.
function builtText(work: Work, component: ComponentWork, names: Names, expression: JsxExpression): { rest: Node | undefined; written: BindingSyntax["written"] } | undefined {
  const parent = expression.parent;
  if (expression.expression === undefined || !isJsxElement(parent) || !isHostElement(work.tags, parent.openingElement)) return undefined;
  const value = unwrap(expression.expression);
  const sides = isConditionalExpression(value) && readMask(component, names, value.condition) === 0 ? [value.whenTrue, value.whenFalse] : [value];
  const at = sides.findIndex((side) => calledProp(unwrap(side)) !== undefined);
  const call = sides[at] === undefined ? undefined : unwrap(sides[at]);
  const prop = calledProp(call);
  if (call === undefined || prop === undefined || !isCallExpression(call) || call.arguments.some((argument) => holdsFunction(work, argument))) return undefined;
  const mask = readMask(component, names, call);
  const read = component.states.filter(({ bit }) => (mask & (1 << bit)) !== 0);
  const sources = read.map((state) => {
    const received = component.receives.find((found) => found.state === state);
    const channel = component.channels.find(({ followed, fields }) => followed !== undefined && fields.some((field) => field.state === state));
    return received === undefined && channel === undefined ? undefined : { received, channel };
  });
  // A function that the page gives, or that follows state, is one that the browser calls itself.
  const isSent = givenTo(work, component.fn)?.get(prop)?.handler === true || component.receives.some((received) => received.prop === prop && read.some((state) => state === received.state));
  if (mask === 0 || isSent || sources.length === 0 || sources.includes(undefined)) return undefined;
  const given = givenTo(work, component.fn);
  const owned = sources.some((source) => {
    if (source?.received === undefined) return false;
    const follow = source.received.prop === undefined ? undefined : given?.get(source.received.prop);
    return follow === undefined || (follow.echo !== true && isReached(follow, [prop]));
  });
  const contexts = [...new Set(sources.flatMap((source) => (source?.channel === undefined ? [] : [source.channel.context ?? source.channel.name])))];
  component.built.push({ call: rangeOf(call), test: `typeof ${call.expression.getText()} === "function"`, mask, prop, given: call.arguments.map((argument) => argument.getText()), owned, contexts });
  return isConditionalExpression(value) && sides.length === 2 ? { rest: sides[1 - at], written: { test: value.condition, side: at === 0 ? "yes" : "no" } } : { rest: undefined, written: undefined };
}

// A form is made for a use that gives the function of a condition or for one that does not, so it has one side of it: `undefined` where that is the call.
function shownSide(work: Work, component: ComponentWork, value: Node): Node | undefined {
  const node = unwrap(value);
  if (!isConditionalExpression(node)) return value;
  const side = unwrap(node.whenTrue);
  if (!(isJsxElement(side) || isJsxSelfClosingElement(side)) || !isSettledSide(openingOf(side), node)) return value;
  if (work.hidden.has(side)) return shownSide(work, component, node.whenFalse);
  return component.picks.some(({ tag, key }) => tag === jsxTagName(openingOf(side)) && key.includes("#")) ? undefined : value;
}

function styleParts(work: Work, component: ComponentWork, names: Names, expression: JsxExpression): Node[] | undefined {
  const parent = expression.parent;
  const value = expression.expression === undefined ? undefined : unwrap(expression.expression);
  if (!isJsxAttribute(parent) || jsxAttributeName(parent).toLowerCase() !== "style" || value === undefined) return undefined;
  if (!isObjectLiteralExpression(value)) return undefined;
  const values = value.properties.map((entry) => entryOf(entry)?.value).filter((entry) => entry !== undefined);
  const moves = (entry: Node): boolean => readMask(component, names, entry) !== 0;
  return values.length === value.properties.length ? styleGroups(work, value, moves).flatMap(({ entries, ordered }) => entries.map((entry) => entry.value).filter((entry) => ordered || moves(entry))) : undefined;
}

function isBindingEntry(work: Work, entry: Node): boolean {
  let value = entry.parent;
  while (isWrapper(value.parent)) value = value.parent;
  const expression = value.parent;
  if (!isJsxExpression(expression) || !isJsxAttribute(expression.parent)) return false;
  return /^(class|style)$/i.test(jsxAttributeName(expression.parent)) && jsxPlace(work, expression) === "host-attribute";
}

export function hostOf(expression: JsxExpression): Node {
  const parent = expression.parent;
  if (isJsxAttribute(parent)) {
    const opening = parent.parent.parent as JsxTagged;
    return isJsxSelfClosingElement(opening) ? opening : opening.parent;
  }
  return parent;
}

function checkBindingRegion(work: Work, component: ComponentWork, expression: JsxExpression, id: Identifier): void {
  outsideReturn(work, component, id);
  if (component.syntax.returned === undefined) return;
  const parent = expression.parent;
  if (isJsxAttribute(parent) && jsxAttributeName(parent) === "key") {
    component.syntax.failed.add(expression);
    refuse(work, id, "State read in a `key`", "The build writes the key once, and it names the same row for as long as the row exists.", `Take the key from the item alone, such as \`key={item.id}\`, without \`${id.text}\`.`);
  }
  const found = bindingAt(component, expression, id);
  if (found?.branch === undefined && found?.list === undefined && found?.clientList === undefined && expression.expression !== undefined && holdsJsx(shownSide(work, component, expression.expression) ?? id)) {
    component.syntax.failed.add(expression);
    refuse(
      work,
      id,
      "A JSX expression that reads state and holds JSX",
      "Elements that follow state are a condition with an element on each side, or a `.map()` over a list.",
      `Write a condition as \`{test && <p>…</p>}\` or \`{test ? <p>…</p> : <b>…</b>}\`, and a list as \`{items.map((item) => <li key={item.id}>…</li>)}\`, where \`items\` is state or a \`$derived\` of it.`,
    );
  }
}

function branchesOf(work: Work, expression: JsxExpression): BranchForm[] {
  return expression.expression === undefined || jsxPlace(work, expression) !== "child" ? [] : branchForms(expression.expression);
}

function isComponentAttributeValue(work: Work, region: Region, id: Identifier): boolean {
  if (region.kind !== "jsx" || jsxPlace(work, region.expression) !== "component-attribute") return false;
  return region.expression.expression !== undefined && unwrap(region.expression.expression) === id;
}

function checkPositions(work: Work, component: ComponentWork, names: Names, reads: readonly Read[]): void {
  for (const { id, region } of reads) attempt(() => {
    const target = names.get(id)?.own;
    if (target === undefined || failedIn(component, id)) return;
    const client = isClientRegion(component, region, id);
    if (target.kind === "function") {
      if (region.kind === "handler-value" || isComponentAttributeValue(work, region, id)) return;
      if (!isCallee(id) && !isClientCode(region) && (client || region.kind === "derived" || target.fn.client)) {
        refuse(
          work,
          id,
          "A client function named as a value in code the build evaluates",
          `\`${id.text}\` runs in the browser only, so the build has nothing to pass on.`,
          `Call it, \`${id.text}()\`, or write the function in place: \`(value) => ${id.text}(value)\`. If the build needs it too, move it to module scope and pass it what it reads.`,
        );
      }
      if (region.kind === "jsx" && isCallee(id) && target.fn.reads !== 0) checkBindingRegion(work, component, region.expression, id);
      return;
    }
    if (target.kind === "derived") {
      if (region.kind === "jsx" && target.derived.mask !== 0) checkBindingRegion(work, component, region.expression, id);
      return;
    }
    if (target.kind !== "state") return;
    if (region.kind === "jsx" && assignmentOf(accessOf(id, target.state)) === undefined) checkBindingRegion(work, component, region.expression, id);
  });
}

function readsLive(component: ComponentWork, names: Names, node: Node, seen: Set<Node>): boolean {
  if (seen.has(node)) return false;
  seen.add(node);
  return identifiersIn(node).some((id) => {
    const own = names.get(id)?.own;
    if (own === undefined || !contains(component.fn, id)) return false;
    if (own.kind === "state") return own.state.origin === "live";
    if (own.kind === "function") return readsLive(component, names, own.fn.fn, seen);
    const argument = own.kind === "derived" ? component.syntax.derivedCalls.get(own.derived)?.arguments[0] : undefined;
    return argument !== undefined && readsLive(component, names, argument, seen);
  });
}

function findStarts(work: Work, component: ComponentWork, names: Names): void {
  for (const [state, initial] of component.syntax.initials) {
    if (state.origin !== undefined || !readsLive(component, names, initial, new Set())) continue;
    const wait = awaitIn(initial);
    if (wait !== undefined) {
      reportForm(
        work,
        wait,
        "An `await` in a first value that reads a live prop, in a component that may be shown before the prop has a value,",
        "The browser computes this first value from the prop, and it cannot wait to show the component.",
        `Load it with \`const data = $resource(({ signal }) => …);\` and read \`data.value\`, or give \`${state.name}\` a first value that does not wait.`,
      );
      continue;
    }
    component.starts.push(state);
  }
}

function markClientCode(work: Work, component: ComponentWork, names: Names, inRow: boolean): Node[] {
  const { syntax } = component;
  const queue: Node[] = [];
  const roots: Node[] = [];
  const markFunction = (fn: BodyFunction): void => {
    if (fn.client) return;
    fn.client = true;
    queue.push(fn.fn);
  };
  for (const handler of syntax.handlers) {
    if (handler.value === undefined) continue;
    const value = unwrap(handler.value);
    const own = isIdentifier(value) ? names.get(value)?.own : undefined;
    if (own?.kind === "function") markFunction(own.fn);
    else queue.push(value);
  }
  for (const { value } of [...syntax.gives, ...syntax.provided]) queue.push(value);
  for (const entry of syntax.lifecycle) queue.push(entry.fn);
  for (const { fn } of component.resources) queue.push(fn.fn);
  if (inRow) queue.push(...syntax.initials.values());
  for (const [state, initial] of syntax.initials) if (component.starts.includes(state)) queue.push(initial);
  for (const binding of syntax.bindings) queue.push(...(binding.parts ?? [binding.expression]));
  const sources = syntax.bindings.flatMap(({ list }) => (list === undefined ? [] : [list.source]));
  const seen = new Set<Node>();
  for (let node = queue.shift(); node !== undefined; node = queue.shift()) {
    if (seen.has(node)) continue;
    seen.add(node);
    roots.push(node);
    for (const id of identifiersIn(node)) {
      const own = names.get(id)?.own;
      if (own === undefined || !contains(component.fn, id) || sources.some((source) => contains(source, id))) continue;
      if (own.kind === "function") {
        markFunction(own.fn);
      } else if (own.kind === "derived" && !isPureWrite(id)) {
        const { derived } = own;
        const read = { range: rangeOf(id), name: derived.names.indexOf(id.text), shorthand: isShorthandRead(id) && !isBindingEntry(work, id.parent) };
        derived.reads = [...derived.reads, read];
        const argument = syntax.derivedCalls.get(derived)?.arguments[0];
        if (argument !== undefined) queue.push(argument);
      }
    }
  }
  return roots;
}

function sharedReads(component: ComponentWork, derived: DerivedConstant): DerivedRead[] {
  const inFlush = [
    ...component.bindings.map(({ expression }) => expression),
    ...component.conditionals.flatMap(({ test }) => conditionsOf(test)),
    ...component.projections.map(({ list }) => list),
  ];
  const flushed = ({ range }: DerivedRead): boolean =>
    inFlush.some((part) => isWithin(part, range)) || component.derived.some((outer) => isWithin(outer.expression, range) && outer.reads.every(flushed));
  return derived.reads.filter(flushed);
}

const computing: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.CallExpression, SyntaxKind.NewExpression, SyntaxKind.TaggedTemplateExpression, SyntaxKind.SpreadElement, SyntaxKind.SpreadAssignment]);

export function computes(node: Node): boolean {
  let found = false;
  walk(node, (inner) => {
    const rune = runeOf(inner);
    if (rune === "$id" || rune === "$use") return false;
    found ||= computing.has(inner.kind) || isFunctionLike(inner);
    return found ? false : undefined;
  });
  return found;
}

// `const own = id ?? next()`: a value of the author's, which stays until what it reads has changed. The first pass of a parent has to tell that too.
export function isComputedConstant(work: Work, component: ComponentWork, derived: DerivedConstant): boolean {
  const value = component.syntax.derivedCalls.get(derived)?.arguments[0];
  return value !== undefined && work.derive.has(derived.declaration.start) && computes(value);
}

// How often a flush runs a place, where `often` stands for three times or more and for each row, and whether other code runs it.
const often = 3;
interface Runs {
  flush: number;
  outside: boolean;
}

function runsOf(component: ComponentWork, names: Names): { of(derived: DerivedConstant): Runs; at(read: DerivedRead): Runs } {
  const sites = new Map<DerivedConstant | BodyFunction, Read[]>();
  const regions = new Map<number, Read>();
  for (const read of ownReads(component, names)) {
    const own = names.get(read.id)?.own;
    const target = own?.kind === "derived" ? own.derived : own?.kind === "function" ? own.fn : undefined;
    if (target === undefined || !isClientRegion(component, read.region, read.id)) continue;
    sites.set(target, [...(sites.get(target) ?? []), read]);
    regions.set(read.id.getStart(), read);
  }
  const isRepeated = (id: Node): boolean => {
    for (let outer = id.parent; outer !== component.fn; outer = outer.parent) if (isFunctionLike(outer)) return true;
    return false;
  };
  const entered = new Map<DerivedConstant | BodyFunction, number>();
  const known = new Map<DerivedConstant | BodyFunction, Runs>();
  // The outermost function a circle came back to: what is found inside such a circle holds for this way into it only.
  let circle = Number.POSITIVE_INFINITY;
  const all = (target: DerivedConstant | BodyFunction): Runs => {
    const done = known.get(target);
    if (done !== undefined) return done;
    const open = entered.get(target);
    if (open !== undefined) {
      circle = Math.min(circle, open);
      return { flush: 0, outside: false };
    }
    const depth = entered.size;
    const around = circle;
    circle = Number.POSITIVE_INFINITY;
    entered.set(target, depth);
    const found = (sites.get(target) ?? []).map(runs);
    entered.delete(target);
    const result = { flush: Math.min(often, found.reduce((sum, { flush }) => sum + flush, 0)), outside: found.some(({ outside }) => outside) };
    if (circle >= depth) known.set(target, result);
    circle = Math.min(around, circle >= depth ? Number.POSITIVE_INFINITY : circle);
    return result;
  };
  const runs = ({ id, region }: Read): Runs => {
    if (region.kind === "jsx") return { flush: isRepeated(id) ? often : 1, outside: false };
    if (region.kind !== "derived" && (region.kind !== "function" || !component.syntax.bodyFunctions.includes(region.fn))) return { flush: 0, outside: true };
    const { flush, outside } = all(region.kind === "derived" ? region.derived : region.fn);
    const times = region.kind === "derived" && region.derived.kept ? Math.min(1, flush) : flush;
    return { flush: region.nested && times > 0 ? often : times, outside };
  };
  // `setInlined` changes what is kept between two questions.
  const asked = (answer: () => Runs): Runs => {
    known.clear();
    return answer();
  };
  return { of: (derived) => asked(() => all(derived)), at: ({ range }) => asked(() => runs(regions.get(range.start) as Read)) };
}

function hasLoopLocals(component: ComponentWork, marker: number): boolean {
  const element = component.elements.find((e) => e.marker === marker);
  if (element?.count !== "many") return false;
  return component.loopConstants.length > 0 || element.index !== undefined || component.captures.some((c) => c.scope === "iteration" && c.element === marker);
}

export function setInlined(work: Work, names: Names): void {
  for (const component of liveComponents(work)) {
    const runs = runsOf(component, names);
    const enough = work.input.part === undefined ? often : 2;
    // Those that read another stand after it, and how often they are computed counts for it.
    for (const derived of [...component.derived].reverse()) {
      const [read] = derived.reads;
      const isRead = (part: Range): boolean => read !== undefined && isWithin(part, read.range);
      const element =
        component.bindings.find(({ expression }) => isRead(expression))?.element ??
        component.conditionals.find(({ test }) => conditionsOf(test).some(isRead))?.sides[0]?.marker;
      const once = element === undefined ? component.projections.some(({ list }) => isRead(list)) || listsIn(component).some(({ source }) => isRead(source)) : !hasLoopLocals(component, element);
      const argument = component.syntax.derivedCalls.get(derived)?.arguments[0];
      const { flush, outside: isOutside } = argument !== undefined && computes(argument) ? runs.of(derived) : { flush: 0, outside: false };
      // The author wrote a constant, so its readers may count on one value until what it is made from changes.
      const isPlain = work.derive.has(derived.declaration.start);
      const repeats = isPlain ? isOutside || flush > 1 : flush >= enough;
      if (isChain(component, names, derived) && !(isPlain && isOutside)) {
        const many = component.elements.find(({ marker }) => marker === element)?.count === "many";
        const shared = sharedReads(component, derived);
        if (derived.reads.every((one) => shared.includes(one) || runs.at(one).flush === 0)) {
          derived.inlined = derived.reads.length === 1 && once && !many;
          if (!derived.inlined && (shared.length > 1 || many)) derived.shared = shared;
          continue;
        }
      }
      derived.inlined = derived.reads.length === 1 && once && !repeats;
      if (derived.inlined || !repeats) continue;
      derived.kept = true;
      derived.keyed = isPlain;
      if (isPlain) continue;
      const outside = derived.reads.filter((one) => runs.at(one).outside);
      derived.mixed = outside.filter((one) => runs.at(one).flush > 0);
      derived.outside = outside.filter((one) => !derived.mixed.includes(one));
    }
  }
}

function statosphereImport(work: Work, site: DeclarationSite | undefined): string | undefined {
  const start = site?.start;
  if (start === undefined || site?.kind !== SyntaxKind.ImportSpecifier) return undefined;
  const element = statosphereImports(work.input.tree).find((e) => e.getStart() <= start && start < e.end);
  return element === undefined ? undefined : importedName(element);
}

function reportRaw(work: Work, names: Names, roots: readonly Node[]): void {
  for (const root of roots) {
    for (const id of identifiersIn(root)) {
      if (!isCallee(id) || statosphereImport(work, names.get(id)?.declaration) !== "raw") continue;
      let call: Node = id;
      while (!isCallExpression(call)) call = call.parent;
      reportAt(work, ss1031, call);
    }
  }
}

function keywordOf(statement: Statement): string | undefined {
  if (!isVariableStatement(statement) || statement.declarationList.declarations.length === 1) return undefined;
  const flags = statement.declarationList.flags;
  if ((flags & NodeFlags.Const) !== 0) return "const";
  return (flags & NodeFlags.Let) !== 0 ? "let" : "var";
}

// Client code that only a part with an error calls has no other caller to make it client code.
export function failFunctions(component: ComponentWork, names: Names): void {
  const { failed } = component.syntax;
  for (const node of failed) {
    for (const id of identifiersIn(node)) {
      const own = names.get(id)?.own;
      if (own?.kind === "function" && !own.fn.client) failed.add(own.fn.fn);
    }
  }
}

// A list with an error is no list any more, and what stands in it is not reported again.
function formOf<T>(component: ComponentWork, expression: JsxExpression, read: () => T): T | "reported" {
  const form = attempt(() => ({ value: read() }));
  if (form !== undefined && form.value !== "reported") return form.value;
  component.syntax.failed.add(expression);
  return "reported";
}

// An attribute of `<Slot>` follows what the given element has under the same name.
function mixOnSlots(work: Work, component: ComponentWork, names: Map<Node, NameInfo>): void {
  const { syntax } = component;
  for (const opening of jsxOpenings(component.fn)) {
    const own = isHostElement(work.tags, opening) ? ownOf(component, opening) : undefined;
    if (own === undefined) continue;
    for (const attribute of opening.attributes.properties) {
      const state = isJsxAttribute(attribute) ? own.states.get(jsxAttributeName(attribute)) : undefined;
      if (state === undefined || !isJsxAttribute(attribute) || attribute.initializer === undefined || !isJsxExpression(attribute.initializer)) continue;
      const expression = attribute.initializer;
      if (syntax.bindings.some((found) => found.expression === expression) || expression.expression === undefined) continue;
      syntax.bindings.push({ expression, element: hostOf(expression), reads: 1 << state.bit, parts: styleParts(work, component, names, expression) });
    }
  }
}

export const readsRow = (names: Names, node: Node): boolean => identifiersIn(node).some((id) => names.get(id)?.class === "row");

export const changesState = (component: ComponentWork, names: Names, body: Node): boolean =>
  identifiersIn(body).some((id) => names.get(id)?.own?.kind === "state" && assignmentOf(id) !== undefined) || callsMask(maskOf(component, names, body).calls, "assigns") !== 0;

// Whether a push brings the function that is given here, or the row that its component is written into.
function isPushed(work: Work, attribute: JsxAttribute): boolean {
  const [name, opening] = [jsxAttributeName(attribute), attribute.parent.parent as JsxTagged];
  return !isHandlerName(name) && (factOf(work, opening)?.live.includes(name) === true || isWrittenIn(work, opening));
}

// The function of the component that is given by its name where a push brings it, and what it reads.
export function pushedName(work: Work, component: ComponentWork, names: Names, attribute: JsxAttribute): { name: string; reads: number } | undefined {
  const value = attributeValue(attribute);
  const inner = value === undefined ? undefined : unwrap(value);
  const own = inner !== undefined && isIdentifier(inner) ? names.get(inner)?.own : undefined;
  if (inner === undefined || own?.kind !== "function" || !isPushed(work, attribute) || changesState(component, names, own.fn.fn)) return undefined;
  const { reads, calls } = maskOf(component, names, own.fn.fn);
  return { name: inner.getText(), reads: reads | callsMask(calls, "reads") };
}

// Whether the value may be a function that this component is given and finds on its root.
export function isHeldFunction(names: Names, value: Node): boolean {
  const inner = unwrap(value);
  const sides = isBinaryExpression(inner) && inner.operatorToken.kind === SyntaxKind.AmpersandAmpersandToken ? [inner.right] : sidesOf(inner);
  if (sides.length > 0) return sides.some((side) => side !== inner && isHeldFunction(names, side));
  const own = names.get(isPropertyAccessExpression(inner) ? inner.expression : inner)?.own;
  return own?.kind === "state" && own.state.called === true;
}

export function givenMask(work: Work, component: ComponentWork, names: Names, attribute: JsxAttribute): number {
  const value = attributeValue(attribute);
  return value === undefined ? 0 : (pushedName(work, component, names, attribute)?.reads ?? readMask(component, names, value));
}

export function classify(work: Work, names: Map<Node, NameInfo>): void {
  for (const component of liveComponents(work)) attempt(() => {
    const { syntax } = component;
    settleMasks(component, names);
    settleProvided(work, component, names);
    syntax.unread = unreadFunctions(work, component, names);
    if (work.input.part === undefined) readLoopConstants(work, component, names);
    const reads = ownReads(component, names);
    if (work.input.part !== undefined) {
      partForm(work, component, names);
    }
    const expressions = new Set<JsxExpression>();
    // Whether a handler prop is given is fixed for each use, so a test of one binds nothing, and neither does a derived constant that follows no state.
    const isFixed = (id: Node, expression: JsxExpression): boolean => {
      const own = names.get(id)?.own;
      return (own?.kind === "derived" && own.derived.mask === 0) || (own?.kind === "given" && jsxPlace(work, expression) !== "component-attribute");
    };
    for (const { id, region } of work.input.part === undefined ? reads : []) if (region.kind === "jsx" && !isFixed(id, region.expression)) expressions.add(region.expression);
    const rows: ClientListForm[] = [];
    const passes = new Set<JsxTagged>();
    for (const expression of expressions) attempt(() => {
      if (rows.some(({ row }) => contains(row, expression)) || failedIn(component, expression)) return;
      const clientList = jsxPlace(work, expression) === "child" ? formOf(component, expression, () => clientListForm(work, component, names, expression)) : undefined;
      if (clientList === "reported") return;
      if (clientList !== undefined) {
        rows.push(...clientList.bindings.flatMap(({ clientList: form }) => form ?? []));
        component.lists.push(clientList.form.model);
        syntax.bindings.push(...clientList.bindings);
        return;
      }
      if (expression.expression === undefined) return;
      if (jsxPlace(work, expression) === "component-attribute") {
        if (isProviderValue(work, expression.parent as JsxAttribute)) checkBuiltProvider(work, component, names, expression.parent as JsxAttribute);
        else passes.add((expression.parent as JsxAttribute).parent.parent as JsxTagged);
        return;
      }
      const readsOf = (nodes: readonly Node[]): number =>
        nodes.reduce((mask, node) => mask | readMask(component, names, node), 0);
      const branches = branchesOf(work, expression).map((branch) => ({ branch, reads: readsOf(branch.conditions) })).filter(({ reads }) => reads !== 0);
      for (const { branch, reads } of branches) syntax.bindings.push({ expression, element: branch.sides[0] as Node, reads, parts: branch.conditions, branch });
      const mask = readsOf([expression.expression]);
      if (branches.length > 0 || mask === 0) return;
      const list = jsxPlace(work, expression) === "child" ? formOf(component, expression, () => listForm(work, component, names, expression)) : undefined;
      if (list === "reported") return;
      if (list !== undefined) {
        syntax.bindings.push({ expression, element: list.row, reads: readsOf([list.list]), parts: [list.list], list });
        return;
      }
      const built = work.input.part === undefined ? builtText(work, component, names, expression) : undefined;
      if (built !== undefined) {
        const { rest, written } = built;
        const reads = rest === undefined ? 0 : readsOf([rest]);
        if (rest !== undefined && reads !== 0) syntax.bindings.push({ expression, element: hostOf(expression), reads, parts: [rest], rest, ...(written !== undefined && { written }) });
        return;
      }
      const rest = shownSide(work, component, expression.expression);
      if (rest !== expression.expression) {
        const reads = rest === undefined ? 0 : readsOf([rest]);
        if (rest !== undefined && reads !== 0) syntax.bindings.push({ expression, element: hostOf(expression), reads, parts: [rest], rest });
        return;
      }
      syntax.bindings.push({ expression, element: hostOf(expression), reads: mask, parts: styleParts(work, component, names, expression) });
    });
    if (work.input.part === undefined) {
      for (const opening of jsxOpenings(component.fn)) {
        if (isHostElement(work.tags, opening) || rows.some(({ row }) => contains(row, opening))) continue;
        if (opening.attributes.properties.some((spread) => (heldBy(component, spread)?.states.size ?? 0) > 0)) passes.add(opening);
      }
    }
    for (const { attribute } of syntax.gives) {
      const opening = attribute.parent.parent as JsxTagged;
      if (isCalled(work, attribute) && !rows.some(({ row }) => contains(row, opening))) passes.add(opening);
    }
    for (const opening of passes) attempt(() => {
      const element = isJsxSelfClosingElement(opening) ? opening : opening.parent;
      const use = slotUses.has(opening) ? findJsxAttribute(opening, "use") : undefined;
      const started = use === undefined ? undefined : attributeValue(use);
      if (use !== undefined && started !== undefined && readMask(component, names, started) !== 0) syntax.bindings.push({ expression: use.initializer as JsxExpression, element, reads: readMask(component, names, started) });
      const maskIn = (attribute: JsxAttribute): number => {
        const value = attributeValue(attribute);
        if (isCalled(work, attribute)) return value === undefined || changesState(component, names, value) ? 0 : readMask(component, names, value);
        const isFunction = value !== undefined && names.get(unwrap(value))?.own?.kind === "function";
        const isPlain = !isFunction || pushedName(work, component, names, attribute) !== undefined;
        return isGiven(work, component, attribute) || !isPlain ? 0 : givenMask(work, component, names, attribute);
      };
      const pass = passOf(work, component, opening, (attribute) => maskIn(attribute) !== 0);
      if (pass === undefined) return;
      const given = pass.attributes.filter((entry) => entry !== undefined);
      const reads = given.reduce((mask, entry) => mask | (isState(entry) ? 1 << entry.bit : maskIn(entry)), pass.reads ?? 0);
      const held = opening.attributes.properties.map((spread) => heldBy(component, spread)).find((found) => found !== undefined);
      if (held !== undefined) syntax.passes.push({ element, reads, pass, held, inRow: undefined });
      for (const attribute of given) {
        if (isState(attribute)) continue;
        const expression = attribute.initializer;
        if (expression === undefined || !isJsxExpression(expression)) continue;
        syntax.bindings.push({ expression, element, reads, pass });
      }
    });
    if (work.input.part === undefined) mixOnSlots(work, component, names);
    if (component.late) findStarts(work, component, names);
    const roots = markClientCode(work, component, names, work.input.part !== undefined);
    failFunctions(component, names);
    checkPositions(work, component, names, reads);
    reportRaw(work, names, roots);
    for (const fn of syntax.bodyFunctions) {
      if (!fn.client) continue;
      const keyword = keywordOf(fn.statement);
      component.clientFunctions.push({
        name: fn.name,
        reads: fn.reads,
        declaration: rangeOf(keyword === undefined ? fn.statement : fn.declaration),
        keyword,
        values: [],
        wrapper: undefined,
      });
    }
  });
}
