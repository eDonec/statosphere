import ss1100 from "../diagnostics/ss1100.ts";
import ss1101 from "../diagnostics/ss1101.ts";
import ss1102 from "../diagnostics/ss1102.ts";
import ss1103 from "../diagnostics/ss1103.ts";
import ss1104 from "../diagnostics/ss1104.ts";
import ss1105 from "../diagnostics/ss1105.ts";
import {
  type CallExpression,
  type Identifier,
  isArrayBindingPattern,
  isBinaryExpression,
  isBindingElement,
  isBlock,
  isCallExpression,
  isDeleteExpression,
  isElementAccessExpression,
  isIdentifier,
  isObjectBindingPattern,
  isParenthesizedExpression,
  isPropertyAccessExpression,
  isVariableDeclaration,
  isVariableDeclarationList,
  isVariableStatement,
  isWrapper,
  type Node,
  NodeFlags,
  type PropertyAccessExpression,
  runeOf,
  SyntaxKind,
  type VariableDeclaration,
  walk,
} from "../ts/nodes.ts";
import type { Names } from "./captures.ts";
import { assignmentOf, isCallee, isClientCode, isPureWrite, type Region, regionOf } from "./classify.ts";
import { ownNodes } from "./components.ts";
import { type ComponentWork, contains, liveComponents, rangeOf, refuse, reportAt, type Work } from "./index.ts";
import type { DerivedConstant, StateVariable } from "./model.ts";
import { readResource } from "./resource.ts";

export const accessOf = (id: Node, state: StateVariable): Node => (state.local === undefined ? id : id.parent);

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

function derivedNames(work: Work, declaration: VariableDeclaration): { names: string[]; accessors: string[]; at: Node[] } {
  const pattern = declaration.name;
  if (isIdentifier(pattern)) return { names: [pattern.text], accessors: [""], at: [declaration] };
  const names: string[] = [];
  const accessors: string[] = [];
  const at: Node[] = [];
  const outside = (): never =>
    refuse(work, pattern, "A derived constant with a pattern that has defaults, nesting, renaming or a rest element");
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

function isRuneCall(node: Node): node is CallExpression {
  const rune = runeOf(node);
  return rune === "$resource" || ((rune === "$state" || rune === "$derived") && isCallExpression(node) && isIdentifier(node.expression));
}

function runeCalls(component: ComponentWork): CallExpression[] {
  const calls: CallExpression[] = [];
  ownNodes(component.fn, (node) => {
    if (isRuneCall(node)) calls.push(node);
    return undefined;
  });
  return calls;
}

function reportMisplaced(work: Work, call: CallExpression): void {
  const rune = (call.expression as Identifier).text as "$state" | "$derived";
  const declaration = declarationOf(call);
  const argument = call.arguments[0];
  const name = declaration !== undefined && isIdentifier(declaration.name) ? declaration.name.text : "value";
  const value = argument === undefined ? "" : work.input.tree.text.slice(argument.getStart(), argument.end);
  reportAt(work, ss1100, call, rune, name, value);
}

export function readState(work: Work): void {
  walk(work.input.tree, (node) => {
    if (isRuneCall(node) && !work.components.some((component) => contains(component.fn, node))) {
      if (runeOf(node) === "$resource") readResource(work, undefined, node);
      reportMisplaced(work, node);
    }
    return undefined;
  });
  for (const component of work.components) {
    for (const call of runeCalls(component)) {
      if (runeOf(call) === "$resource") {
        readResource(work, component, call);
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
      if (!component.live) continue;
      const initialiser = argument === undefined ? { start: call.end - 1, end: call.end - 1 } : rangeOf(argument);
      if (rune === "$state") {
        const state = {
          name: (declaration.name as Identifier).text,
          bit: component.states.length,
          declaration: rangeOf(declaration),
          initialiser,
          capture: undefined,
        };
        component.states.push(state);
        if (argument !== undefined) component.syntax.initials.set(state, argument);
        component.syntax.own.set(declaration.getStart(), { kind: "state", state });
        continue;
      }
      const { names, accessors, at } = derivedNames(work, declaration);
      const derived: DerivedConstant = {
        names,
        accessors,
        declaration: rangeOf(declaration),
        expression: initialiser,
        mask: 0,
        inlined: false,
        shared: [],
        reads: [],
      };
      component.derived.push(derived);
      component.syntax.derivedCalls.set(derived, call);
      for (const node of at) component.syntax.own.set(node.getStart(), { kind: "derived", derived, initialiser: call });
    }
  }
}

export function checkStateCount(work: Work): void {
  for (const { name, states } of liveComponents(work)) {
    const over = states[31];
    if (over !== undefined) reportAt(work, ss1103, over.declaration, name, states.length);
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

function mutation(work: Work, id: Node, name: string): { range: Node; method: string; fix: string } | undefined {
  let node = id;
  let depth = 0;
  for (let parent = node.parent; ; parent = node.parent) {
    if ((isPropertyAccessExpression(parent) || isElementAccessExpression(parent)) && parent.expression === node) depth += 1;
    else if (!isWrapper(parent)) break;
    node = parent;
  }
  if (depth === 0) return undefined;
  const call = node.parent;
  if (isPropertyAccessExpression(node) && isCallExpression(call) && call.expression === node) {
    const method = node.name.text;
    if (!mutatingMethods.has(method)) return undefined;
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

function isInCall(read: Node): boolean {
  return isCallExpression(read.parent) && (read.parent.expression === read || read.parent.arguments.some((argument) => argument === read));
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

export function checkState(work: Work, names: Names): void {
  for (const component of liveComponents(work)) {
    const reported = new Set<Node>();
    ownNodes(component.fn, (node) => {
      if (!isIdentifier(node)) return undefined;
      const own = names.get(node)?.own;
      if (own === undefined || own.kind === "ref") return undefined;
      const region = regionOf(component, node);
      if (own.kind === "given") {
        const read = isPropertyAccessExpression(node.parent) && node.parent.expression === node ? node.parent : node;
        if (isServer(region) && isInCall(read)) refuse(work, read, `A use of the handler \`${own.taken.prop}\` in a call that the build makes`);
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
        const { origin, local } = own.state;
        const changed = mutation(work, access, name);
        if (changed !== undefined) {
          reportAt(work, ss1102, changed.range, name, changed.method, origin === "live" ? memberFix(work, changed.range, undefined) : origin === undefined && local !== undefined ? memberFix(work, changed.range, node.text) : changed.fix);
          return undefined;
        }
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
        if (!reported.has(declaration)) {
          reported.add(declaration);
          const declared = source(work, declaration.name);
          const initialiser = source(work, declaration.initializer);
          reportAt(work, ss1105, declaration, declared, name, initialiser);
        }
        return undefined;
      }
      const statement = region.kind === "body" && !region.nested ? region.statement : undefined;
      if (statement !== undefined && !isVariableStatement(statement)) {
        if (!reported.has(statement)) {
          reported.add(statement);
          reportAt(work, ss1104, statement, name);
        }
        return undefined;
      }
      refuse(work, node, `A read of \`${node.text}\` in this position`);
    });
  }
}
