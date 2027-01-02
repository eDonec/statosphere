import ss1100 from "../diagnostics/ss1100.ts";
import ss1101 from "../diagnostics/ss1101.ts";
import ss1102 from "../diagnostics/ss1102.ts";
import ss1103 from "../diagnostics/ss1103.ts";
import ss1104 from "../diagnostics/ss1104.ts";
import ss1105 from "../diagnostics/ss1105.ts";
import {
  type CallExpression,
  type Identifier,
  identifiersIn,
  isArrayBindingPattern,
  isBinaryExpression,
  isBindingElement,
  isBlock,
  isCallExpression,
  isConditionalExpression,
  isDeleteExpression,
  isElementAccessExpression,
  isIdentifier,
  isIfStatement,
  isObjectBindingPattern,
  isParenthesizedExpression,
  isPropertyAccessExpression,
  isReturnStatement,
  isVariableDeclaration,
  isVariableDeclarationList,
  isVariableStatement,
  isWrapper,
  type Node,
  NodeFlags,
  type PropertyAccessExpression,
  runeOf,
  unwrap,
  SyntaxKind,
  type VariableDeclaration,
  walk,
  isHandlerProp,
  wrapped,
} from "../ts/nodes.ts";
import type { NameInfo, Names } from "./captures.ts";
import { followsState } from "./passes.ts";
import { assignmentOf, holdsJsx, isCallee, isClientCode, isPureWrite, type Region, regionOf } from "./classify.ts";
import { isFunctionLike, ownNodes } from "./components.ts";
import { givenTo, isKept, passedTo } from "./live-props.ts";
import { isFirstValue, isStill, readsFollowed } from "./first.ts";
import { failNames, isInFailedCall } from "./failed.ts";
import { attempt, type ComponentWork, contains, guarded, liveComponents, rangeOf, refuse, reportAt, type Work } from "./index.ts";
import type { DerivedConstant, Range, StateVariable } from "./model.ts";
import { readResource } from "./resource.ts";
import { readOnlyFix } from "./shared.ts";
import { bitsOf } from "./unarrived.ts";

export const accessOf = (id: Node, { local, origin, name }: StateVariable): Node =>
  local === undefined || (origin === "context" && !name.startsWith(`${(id as { text?: string }).text}.`)) ? id : wrapped(id).parent;

export function declarationOf(call: CallExpression): VariableDeclaration | undefined {
  let node: Node = call;
  while (isParenthesizedExpression(node.parent)) node = node.parent;
  const parent = node.parent;
  return isVariableDeclaration(parent) && parent.initializer === node ? parent : undefined;
}

export function atTopLevel(component: ComponentWork, declaration: VariableDeclaration): boolean {
  const body = component.fn.body;
  const list = declaration.parent;
  return (
    body !== undefined &&
    isBlock(body) &&
    isVariableDeclarationList(list) &&
    isVariableStatement(list.parent) &&
    list.parent.parent === body
  );
}

export function keyword(declaration: VariableDeclaration): "let" | "const" | "other" {
  const flags = declaration.parent.flags;
  if ((flags & NodeFlags.Const) !== 0 && (flags & NodeFlags.Using) === 0) return "const";
  if ((flags & NodeFlags.Let) !== 0 && (flags & NodeFlags.Using) === 0) return "let";
  return "other";
}

export function derivedNames(work: Work, declaration: VariableDeclaration): { names: string[]; accessors: string[]; at: Node[] } {
  const pattern = declaration.name;
  if (isIdentifier(pattern)) return { names: [pattern.text], accessors: [""], at: [declaration] };
  const names: string[] = [];
  const accessors: string[] = [];
  const at: Node[] = [];
  const outside = (): never =>
    refuse(
      work,
      pattern,
      "A derived constant with a pattern that has defaults, nesting, renaming or a rest element",
      "Each name of the pattern is written where it is read as one property of the value.",
      `Name the whole value, \`const value = ${shortSource(declaration.initializer as Node)};\`, and read its properties from it, \`value.name\`; or use plain names alone: \`const { a, b } = …\`.`,
    );
  if (isObjectBindingPattern(pattern)) {
    for (const element of pattern.elements) {
      if (element.dotDotDotToken !== undefined || element.initializer !== undefined || element.propertyName !== undefined) {
        outside();
      }
      if (element.name === undefined || !isIdentifier(element.name)) outside();
      names.push((element.name as Identifier).text);
      accessors.push(`.${(element.name as Identifier).text}`);
      at.push(element);
    }
  } else if (isArrayBindingPattern(pattern)) {
    pattern.elements.forEach((element, index) => {
      if (!isBindingElement(element)) return;
      if (element.dotDotDotToken !== undefined || element.initializer !== undefined || element.name === undefined || !isIdentifier(element.name)) {
        outside();
      }
      names.push((element.name as Identifier).text);
      accessors.push(`[${index}]`);
      at.push(element);
    });
  }
  return { names, accessors, at };
}

const shortSource = (node: Node): string => {
  const text = node.getText();
  return text.includes("\n") ? `${text.slice(0, text.indexOf("\n")).trimEnd()} …` : text;
};

function isRuneCall(node: Node): node is CallExpression {
  const rune = runeOf(node);
  return rune === "$resource" || ((rune === "$state" || rune === "$derived") && isCallExpression(node) && isIdentifier(node.expression));
}

export function runeCalls(component: ComponentWork): CallExpression[] {
  const calls: CallExpression[] = [];
  ownNodes(component.fn, (node) => {
    if (isRuneCall(node)) calls.push(node);
    return undefined;
  });
  return calls;
}

function reportMisplaced(work: Work, call: CallExpression): void {
  if (isInFailedCall(work, call)) return;
  const rune = (call.expression as Identifier).text as "$state" | "$derived";
  const declaration = declarationOf(call);
  if (declaration !== undefined) failNames(work.components, declaration);
  const argument = call.arguments[0];
  const name = declaration !== undefined && isIdentifier(declaration.name) ? declaration.name.text : "value";
  const value = argument === undefined ? "" : work.input.tree.text.slice(argument.getStart(), argument.end);
  reportAt(work, ss1100, call, rune, name, value);
}

export function readState(work: Work): void {
  walk(work.input.tree, (node) => {
    if (isRuneCall(node) && !work.components.some((component) => contains(component.fn, node))) {
      if (runeOf(node) === "$resource") attempt(() => readResource(work, undefined, node));
      else reportMisplaced(work, node);
    }
    return undefined;
  });
  for (const component of work.components) {
    if (component.live) readPlain(work, component);
    for (const call of runeCalls(component)) {
      if (runeOf(call) === "$resource") {
        attempt(() => readResource(work, component, call));
        continue;
      }
      const rune = (call.expression as Identifier).text as "$state" | "$derived";
      const declaration = declarationOf(call);
      const argument = call.arguments[0];
      const wanted = rune === "$state" ? "let" : "const";
      const named = declaration !== undefined && (rune === "$derived" || isIdentifier(declaration.name));
      if (declaration === undefined || !named || keyword(declaration) !== wanted || !atTopLevel(component, declaration)) {
        reportMisplaced(work, call);
        continue;
      }
      if (!component.live || (work.input.part === undefined && isStill(call) && !(argument !== undefined && isWaiting(work, component, argument)))) continue;
      const initialiser = argument === undefined ? { start: call.end - 1, end: call.end - 1 } : rangeOf(argument);
      if (rune === "$state") {
        const state = {
          name: (declaration.name as Identifier).text,
          bit: bitsOf(component),
          declaration: rangeOf(declaration),
          initialiser,
          capture: undefined,
        };
        component.states.push(state);
        if (argument !== undefined) component.syntax.initials.set(state, argument);
        if (argument !== undefined && isWaiting(work, component, argument)) component.syntax.waiting.add(state);
        component.syntax.own.set(declaration.getStart(), { kind: "state", state });
        continue;
      }
      addDerived(work, component, declaration, argument, initialiser, call);
    }
  }
}

function addDerived(work: Work, component: ComponentWork, declaration: VariableDeclaration, argument: Node | undefined, expression: Range, initialiser: Node): void {
  const pattern = attempt(() => derivedNames(work, declaration));
  if (pattern === undefined) {
    failNames([component], declaration);
    return;
  }
  const { names, accessors, at } = pattern;
  const derived: DerivedConstant = { names, accessors, declaration: rangeOf(declaration), expression, mask: 0, inlined: false, shared: [], kept: false, keyed: false, outside: [], mixed: [], reads: [] };
  component.derived.push(derived);
  component.syntax.derivedCalls.set(derived, { arguments: argument === undefined ? [] : [argument] });
  for (const node of at) component.syntax.own.set(node.getStart(), { kind: "derived", derived, initialiser });
}

function readPlain(work: Work, component: ComponentWork): void {
  if (work.derive.size === 0) return;
  ownNodes(component.fn, (node) => {
    if (isVariableDeclaration(node) && node.initializer !== undefined && work.derive.has(node.getStart())) addDerived(work, component, node, node.initializer, rangeOf(node.initializer), node.initializer);
    return undefined;
  });
}

// A component cannot know that a page gives it state, so a plain constant made from its live props alone follows them as a `$derived` does.
function followsProps(work: Work, component: ComponentWork, declaration: VariableDeclaration, names: Names): boolean {
  const { initializer: value, name } = declaration;
  if (value === undefined || keyword(declaration) !== "const" || !atTopLevel(component, declaration) || holdsJsx(value)) return false;
  if (!isIdentifier(name) && (!isObjectBindingPattern(name) || name.elements.some(({ propertyName, initializer, dotDotDotToken, name: inner }) => propertyName !== undefined || initializer !== undefined || dotDotDotToken !== undefined || inner === undefined || !isIdentifier(inner)))) return false;
  return identifiersIn(value).every((id) => {
    const own = names.get(id)?.own;
    if (own?.kind === "derived") return work.derive.has(own.derived.declaration.start);
    if (own?.kind === "resource" || own?.kind === "refresh") return false;
    return own?.kind !== "state" || own.state.origin === "live" || isFollowedField(component, own);
  });
}

const isFollowedField = (component: ComponentWork, own: NameInfo["own"]): boolean =>
  own?.kind === "state" && own.state.origin === "context" && component.channels.some((channel) => channel.followed !== undefined && channel.fields.some(({ state }) => state === own.state));

const isWaiting = (work: Work, component: ComponentWork, value: Node): boolean =>
  component.late && readsFollowed(value, (prop) => followsState(givenTo(work, component.fn)?.get(prop)));

export function isFirst(component: ComponentWork, state: StateVariable): boolean {
  const initial = component.syntax.initials.get(state);
  if (initial === undefined || component.syntax.waiting.has(state) || state.origin !== undefined) return false;
  const declaration = declarationOf(initial.parent as CallExpression);
  return declaration !== undefined && isFirstValue(declaration);
}

export function checkStateCount(work: Work): void {
  for (const component of liveComponents(work)) {
    const { fn, name, receives, states } = component;
    const over = states.find(({ bit }) => bit > 30);
    if (over === undefined) continue;
    if (!work.crowded.has(fn.getStart()) && receives.filter(({ kept }) => kept === true).length > 1) work.crowded.add(fn.getStart());
    else reportAt(work, ss1103, over.declaration, name, bitsOf(component));
  }
}

const mutatingMethods: ReadonlySet<string> = new Set([
  "push",
  "pop",
  "shift",
  "unshift",
  "splice",
  "sort",
  "reverse",
  "fill",
  "copyWithin",
]);

const changingMethods: ReadonlySet<string> = new Set([...mutatingMethods, "set", "add", "delete", "clear"]);

export function isChanged(id: Node): boolean {
  let node = id;
  for (;;) {
    const { parent } = node;
    if (assignmentOf(node) !== undefined || isDeleteExpression(parent)) return true;
    if (isPropertyAccessExpression(node) && isCallExpression(parent) && parent.expression === node) return changingMethods.has(node.name.text);
    if (!isWrapper(parent) && !((isPropertyAccessExpression(parent) || isElementAccessExpression(parent)) && parent.expression === node)) return false;
    node = parent;
  }
}

function source(work: Work, node: Node | undefined): string {
  return node === undefined ? "" : work.input.tree.text.slice(node.getStart(), node.end);
}

function argumentsText(work: Work, call: CallExpression): string {
  return call.arguments.map((argument) => source(work, argument)).join(", ");
}

function methodFix(work: Work, name: string, method: string, call: CallExpression): string {
  const args = argumentsText(work, call);
  switch (method) {
    case "push":
      return `${name} = [...${name}, ${args}];`;
    case "unshift":
      return `${name} = [${args}, ...${name}];`;
    case "pop":
      return `${name} = ${name}.slice(0, -1);`;
    case "shift":
      return `${name} = ${name}.slice(1);`;
    case "splice":
      return `${name} = ${name}.toSpliced(${args});`;
    case "sort":
      return `${name} = ${name}.toSorted(${args});`;
    case "reverse":
      return `${name} = ${name}.toReversed();`;
    default:
      return `${name} = <a new array>;`;
  }
}

export function reportMutating(work: Work, call: CallExpression, callee: PropertyAccessExpression): void {
  const method = callee.name.text;
  const fix = `${source(work, callee.expression)}.${method === "sort" ? `toSorted(${argumentsText(work, call)})` : "toReversed()"}`;
  reportAt(work, ss1102, call, undefined, `\`${method}\``, fix);
}

// The member that `rows.push(x)`, `delete box.n` or `box.n += 1` changes in place, with how deep it stands.
function changedIn(id: Node): { node: Node; depth: number } | undefined {
  let node = id;
  let depth = 0;
  for (let parent = node.parent; ; parent = node.parent) {
    if ((isPropertyAccessExpression(parent) || isElementAccessExpression(parent)) && parent.expression === node) depth += 1;
    else if (!isWrapper(parent)) break;
    node = parent;
  }
  if (depth === 0) return undefined;
  const call = node.parent;
  const isCalled = isPropertyAccessExpression(node) && isCallExpression(call) && call.expression === node && mutatingMethods.has(node.name.text);
  return isCalled || isDeleteExpression(call) || assignmentOf(node) !== undefined ? { node, depth } : undefined;
}

export const isChangedInPlace = (id: Node): boolean => changedIn(id) !== undefined;

function mutation(work: Work, id: Node, name: string): { range: Node; method: string; fix: string } | undefined {
  const changed = changedIn(id);
  if (changed === undefined) return undefined;
  const { node, depth } = changed;
  const call = node.parent;
  if (isPropertyAccessExpression(node) && isCallExpression(call) && call.expression === node) {
    const method = node.name.text;
    const fix = depth === 1 ? methodFix(work, name, method, call) : `${name} = <a new value>;`;
    return { range: call, method: `\`${method}\``, fix };
  }
  if (isDeleteExpression(node.parent)) {
    return { range: node.parent, method: `\`delete ${source(work, node)}\``, fix: `${name} = <a new value>;` };
  }
  const assignment = assignmentOf(node);
  if (assignment === undefined) return undefined;
  let fix = `${name} = <a new value>;`;
  if (isBinaryExpression(assignment) && assignment.operatorToken.kind === SyntaxKind.EqualsToken) {
    const value = source(work, assignment.right);
    if (isPropertyAccessExpression(node) && node.expression === id) fix = `${name} = { ...${name}, ${node.name.text}: ${value} };`;
    if (isElementAccessExpression(node) && node.expression === id) {
      fix = `${name} = ${name}.with(${source(work, node.argumentExpression)}, ${value});`;
    }
  }
  return { range: assignment, method: `an assignment to \`${source(work, node)}\``, fix };
}

function memberFix(work: Work, changed: Node, resource: string | undefined): string {
  const callee = isCallExpression(changed) && isPropertyAccessExpression(changed.expression) ? changed.expression : undefined;
  const method = callee?.name.text;
  const copied = method === "sort" ? `toSorted(${argumentsText(work, changed as CallExpression)})` : method === "reverse" ? "toReversed()" : undefined;
  if (callee !== undefined && copied !== undefined) return `${source(work, callee.expression)}.${copied}`;
  return `Keep what the component changes in a \`$state\` of its own${resource === undefined ? "" : `, or call \`${resource}.refresh()\` for new data`}.`;
}

function replacingFix(work: Work, component: ComponentWork, node: Node, state: StateVariable, { range, fix }: { range: Node; fix: string }, inBody: boolean): string {
  const { origin, local, name } = state;
  if (origin === "live") return memberFix(work, range, undefined);
  if (origin === undefined && local !== undefined) return memberFix(work, range, (node as Identifier).text);
  const readOnly = origin === "context" ? readOnlyFix(work, component, state, name, inBody) : undefined;
  if (readOnly !== undefined || !inBody) return readOnly ?? fix;
  return `${origin === undefined ? "Make it part of the first value, `$state(…)`, or do" : "Do"} it in a handler: \`${fix}\``;
}

function givesValueOf(parent: Node, node: Node): boolean {
  if (isWrapper(parent)) return true;
  if (isConditionalExpression(parent)) return parent.condition !== node;
  if (!isBinaryExpression(parent)) return false;
  const { kind } = parent.operatorToken;
  return kind === SyntaxKind.QuestionQuestionToken || kind === SyntaxKind.BarBarToken || (kind === SyntaxKind.AmpersandAmpersandToken && parent.right === node);
}

function isInCall(read: Node): boolean {
  let node = read;
  while (givesValueOf(node.parent, node)) node = node.parent;
  return isCallExpression(node.parent) && (node.parent.expression === node || node.parent.arguments.some((argument) => argument === node));
}

function isServer(region: Region): boolean {
  return !isClientCode(region);
}

function plainDeclaration(region: Region, id: Identifier): VariableDeclaration | undefined {
  if (region.kind !== "body" || region.nested || region.statement === undefined) return undefined;
  if (!isVariableStatement(region.statement)) return undefined;
  return region.statement.declarationList.declarations.find(
    (declaration) => declaration.initializer !== undefined && declaration.initializer.getStart() <= id.getStart() && id.end <= declaration.initializer.end,
  );
}

// What the author can do about a read of state that is in none of the places state is read from.
const holdsReturn = (statement: Node): boolean => {
  let found = false;
  walk(statement, (node) => {
    if (isFunctionLike(node)) return false;
    found ||= isReturnStatement(node);
    return !found;
  });
  return found;
};

// Whether a name is read by what chooses between the things a component may return.
function choosesRoot({ fn, chosen }: ComponentWork, id: Node): boolean {
  if (!chosen) return false;
  for (let inner = id; inner !== fn && !isFunctionLike(inner); inner = inner.parent) {
    const { parent } = inner;
    if (isIfStatement(parent) && parent.expression === inner) return holdsReturn(parent);
    if (isConditionalExpression(parent) ? parent.condition !== inner : !isBinaryExpression(parent) || parent.left !== inner) continue;
    let outer: Node = parent;
    while (isConditionalExpression(outer.parent) || isBinaryExpression(outer.parent) || isParenthesizedExpression(outer.parent)) outer = outer.parent;
    if (outer.parent === fn || isReturnStatement(outer.parent)) return true;
  }
  return false;
}

function refuseRoot(work: Work, component: ComponentWork, node: Identifier): never {
  return refuse(
    work,
    node,
    `A root that \`${component.name}\` chooses by \`${node.text}\`${passedTo(work, component.fn, node.text) || ", which follows state,"}`,
    "The root is where the instance lives, so the browser cannot change it. Only a condition that the build knows can choose it.",
    `Return one element in every case, and choose inside it or hide it: \`<div hidden={…}>\`, or \`<div>{… ? <p>…</p> : <p>…</p>}</div>\`.`,
  );
}

function refuseRead(work: Work, component: ComponentWork, node: Identifier, region: Region): never {
  const { failed } = component.syntax;
  const what = `A read of \`${node.text}\` in this position`;
  if (region.kind === "state") {
    const { name } = region.state;
    failed.add(component.syntax.initials.get(region.state) as Node);
    return refuse(
      work,
      node,
      what,
      `The first value of \`${name}\` is computed once, by the build, so it cannot follow \`${node.text}\`.`,
      `If \`${name}\` always follows \`${node.text}\`, write \`const ${name} = $derived(…);\`. If it only starts from the same value, keep that in a \`const\` and give it to both.`,
    );
  }
  if (region.kind === "function") {
    failed.add(region.fn.fn);
    return refuse(
      work,
      node,
      what,
      `\`${region.fn.name}\` is called by the build alone, which knows only the first value of \`${node.text}\`.`,
      `Call \`${region.fn.name}()\` in the JSX, in a \`$derived\` or in a handler, where the browser runs it again, or remove it if nothing calls it.`,
    );
  }
  if (region.kind === "body" && region.statement !== undefined) failed.add(region.statement);
  return refuse(
    work,
    node,
    what,
    "The body of a component runs once, in the build, so this would never see a new value.",
    `Read \`${node.text}\` in the JSX, in a \`$derived\`, in an \`$effect\` or in a handler: \`const value = $derived(…);\`.`,
  );
}

export function checkState(work: Work, names: Map<Node, NameInfo>): void {
  for (const component of liveComponents(work)) {
    const reported = new Set<Node>();
    ownNodes(component.fn, guarded((node) => {
      if (!isIdentifier(node)) return undefined;
      const own = names.get(node)?.own;
      if (own === undefined || own.kind === "ref" || own.kind === "failed") return undefined;
      const region = regionOf(component, node);
      if (region.kind === "failed" && own.kind !== "state") return undefined;
      if (region.kind === "unread" && own.kind !== "state") return undefined;
      if (own.kind === "given") {
        const read = isPropertyAccessExpression(node.parent) && node.parent.expression === node ? node.parent : node;
        if (isHandlerProp(own.taken.prop) && isServer(region) && isInCall(read)) {
          refuse(
            work,
            read,
            `A use of the handler \`${own.taken.prop}\` in a call that the build makes`,
            "A handler is a function of the browser, which the build does not have.",
            `Call it from a handler, \`onClick={() => ${own.taken.prop}()}\`, or in \`$client\` or \`$effect\`. A function for the build needs a name that does not start with \`on\`.`,
          );
        }
        return undefined;
      }
      if (own.kind === "function") {
        if (isCallee(node) && isServer(region) && own.fn.assigns !== 0) {
          const state = component.states.find((s) => (own.fn.assigns & (1 << s.bit)) !== 0);
          reportAt(work, ss1101, node.parent, state?.name ?? node.text);
        }
        return undefined;
      }
      if (own.kind === "resource") return undefined;
      if (own.kind === "refresh") {
        if (isCallee(node.parent) && isServer(region)) reportAt(work, ss1101, node.parent.parent, `${own.resource.name}.loading`);
        return undefined;
      }
      const name = own.kind === "state" ? own.state.name : node.text;
      if (own.kind === "state") {
        const access = accessOf(node, own.state);
        const changed = mutation(work, access, name);
        if (changed !== undefined) {
          reportAt(work, ss1102, changed.range, name, changed.method, replacingFix(work, component, node, own.state, changed, isServer(region)));
          return undefined;
        }
        if (region.kind === "failed" || region.kind === "unread") return undefined;
        const assignment = assignmentOf(access);
        if (assignment !== undefined && isServer(region)) {
          reportAt(work, ss1101, assignment, name);
          return undefined;
        }
        if (assignment !== undefined && isPureWrite(access)) return undefined;
      }
      if (!isServer(region) || region.kind === "jsx" || region.kind === "derived") return undefined;
      if (own.kind === "state" && own.state.origin !== undefined && [...component.syntax.initials.values()].some((initial) => contains(initial, node))) return undefined;
      const declaration = plainDeclaration(region, node);
      if (declaration !== undefined) {
        if (declaration.initializer !== undefined && isStill(unwrap(declaration.initializer))) return undefined;
        if (own.kind === "state" && isFirst(component, own.state)) return undefined;
        if (!reported.has(declaration)) {
          reported.add(declaration);
          if (followsProps(work, component, declaration, names)) work.derive.add(declaration.getStart());
          const declared = source(work, declaration.name);
          const initialiser = source(work, declaration.initializer);
          reportAt(work, ss1105, declaration, declared, name, initialiser);
          failNames([component], declaration, names);
        }
        return undefined;
      }
      if (choosesRoot(component, node)) return own.kind === "state" && isKept(component, own.state) ? undefined : refuseRoot(work, component, node);
      const statement = region.kind === "body" && !region.nested ? region.statement : undefined;
      if (statement !== undefined && own.kind === "state" && isFirst(component, own.state)) return undefined;
      if (statement !== undefined && !isVariableStatement(statement)) {
        if (!reported.has(statement)) {
          reported.add(statement);
          reportAt(work, ss1104, statement, name);
        }
        return undefined;
      }
      return refuseRead(work, component, node, region);
    }));
  }
}
