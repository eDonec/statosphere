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
  type Node,
  NodeFlags,
  runeOf,
  SyntaxKind,
  type VariableDeclaration,
} from "../ts/nodes.ts";
import type { Names } from "./captures.ts";
import { assignmentOf, isCallee, isPureWrite, type Region, regionOf } from "./classify.ts";
import { ownNodes } from "./components.ts";
import { type ComponentWork, liveComponents, rangeOf, refuse, report, type Work } from "./index.ts";
import type { DerivedConstant } from "./model.ts";

function declarationOf(call: CallExpression): VariableDeclaration | undefined {
  let node: Node = call;
  while (isParenthesizedExpression(node.parent)) node = node.parent;
  const parent = node.parent;
  return isVariableDeclaration(parent) && parent.initializer === node ? parent : undefined;
}

function atTopLevel(component: ComponentWork, declaration: VariableDeclaration): boolean {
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

function keyword(declaration: VariableDeclaration): "let" | "const" | "other" {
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
    refuse(work, pattern, "A derived constant with a pattern that has defaults, nesting, renaming or a rest element", "none");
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

function runeCalls(component: ComponentWork): CallExpression[] {
  const calls: CallExpression[] = [];
  ownNodes(component.fn, (node) => {
    const rune = runeOf(node);
    if ((rune === "$state" || rune === "$derived") && isCallExpression(node) && isIdentifier(node.expression)) {
      calls.push(node);
    }
    return undefined;
  });
  return calls;
}

export function readState(work: Work): void {
  const { text } = work.input.tree;
  for (const component of work.components) {
    for (const call of runeCalls(component)) {
      const rune = (call.expression as Identifier).text as "$state" | "$derived";
      const declaration = declarationOf(call);
      const argument = call.arguments[0];
      const wanted = rune === "$state" ? "let" : "const";
      const named = declaration !== undefined && (rune === "$derived" || isIdentifier(declaration.name));
      if (declaration === undefined || !named || keyword(declaration) !== wanted || !atTopLevel(component, declaration)) {
        const name = declaration !== undefined && isIdentifier(declaration.name) ? declaration.name.text : "value";
        const value = argument === undefined ? "" : text.slice(argument.getStart(), argument.end);
        report(work, {
          code: ss1100.code,
          severity: ss1100.severity,
          start: call.getStart(),
          end: call.end,
          message: ss1100.message(rune, name, value),
          fix: ss1100.fix(rune, name, value),
        });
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
        component.syntax.stateCalls.set(state, call);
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
        readCount: 0,
        inlined: false,
        reads: [],
      };
      component.derived.push(derived);
      component.syntax.derivedCalls.set(derived, call);
      for (const node of at) component.syntax.own.set(node.getStart(), { kind: "derived", derived, initialiser: call });
    }
    const over = component.states[31];
    if (over !== undefined) {
      report(work, {
        code: ss1103.code,
        severity: ss1103.severity,
        start: over.declaration.start,
        end: over.declaration.end,
        message: ss1103.message(component.name, component.states.length),
        fix: ss1103.fix(component.name, component.states.length),
      });
    }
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

function mutation(work: Work, id: Identifier): { range: Node; method: string; fix: string } | undefined {
  let node: Node = id;
  while (
    (isPropertyAccessExpression(node.parent) || isElementAccessExpression(node.parent)) &&
    node.parent.expression === node
  ) {
    node = node.parent;
  }
  if (node === id) return undefined;
  const name = id.text;
  const call = node.parent;
  if (isPropertyAccessExpression(node) && isCallExpression(call) && call.expression === node) {
    const method = node.name.text;
    if (node.expression !== id || !mutatingMethods.has(method)) return undefined;
    return { range: call, method: `\`${method}\``, fix: methodFix(work, name, method, call) };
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

function assigned(work: Work, at: Node, name: string): void {
  report(work, {
    code: ss1101.code,
    severity: ss1101.severity,
    start: at.getStart(),
    end: at.end,
    message: ss1101.message(name),
    fix: ss1101.fix(name),
  });
}

function isServer(region: Region): boolean {
  if (region.kind === "handler" || region.kind === "handler-value") return false;
  return !(region.kind === "function" && region.fn.client);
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
      if (own === undefined) return undefined;
      const region = regionOf(component, node);
      if (own.kind === "function") {
        if (isCallee(node) && isServer(region) && own.fn.assigns !== 0 && region.kind !== "derived") {
          const state = component.states.find((s) => (own.fn.assigns & (1 << s.bit)) !== 0);
          assigned(work, node.parent, state?.name ?? node.text);
        }
        return undefined;
      }
      const name = own.kind === "state" ? own.state.name : node.text;
      if (own.kind === "state") {
        const changed = mutation(work, node);
        if (changed !== undefined) {
          report(work, {
            code: ss1102.code,
            severity: ss1102.severity,
            start: changed.range.getStart(),
            end: changed.range.end,
            message: ss1102.message(name, changed.method, changed.fix),
            fix: ss1102.fix(name, changed.method, changed.fix),
          });
          return undefined;
        }
        const assignment = assignmentOf(node);
        if (assignment !== undefined && isServer(region)) {
          assigned(work, assignment, name);
          return undefined;
        }
        if (assignment !== undefined && isPureWrite(node)) return undefined;
      }
      if (!isServer(region) || region.kind === "jsx" || region.kind === "derived") return undefined;
      const declaration = plainDeclaration(region, node);
      if (declaration !== undefined) {
        if (!reported.has(declaration)) {
          reported.add(declaration);
          const declared = source(work, declaration.name);
          const initialiser = source(work, declaration.initializer);
          report(work, {
            code: ss1105.code,
            severity: ss1105.severity,
            start: declaration.getStart(),
            end: declaration.end,
            message: ss1105.message(declared, name, initialiser),
            fix: ss1105.fix(declared, name, initialiser),
          });
        }
        return undefined;
      }
      const statement = region.kind === "body" && !region.nested ? region.statement : undefined;
      if (statement !== undefined && !isVariableStatement(statement)) {
        if (!reported.has(statement)) {
          reported.add(statement);
          report(work, {
            code: ss1104.code,
            severity: ss1104.severity,
            start: statement.getStart(),
            end: statement.end,
            message: ss1104.message(name),
            fix: ss1104.fix(name),
          });
        }
        return undefined;
      }
      refuse(work, node, `A read of \`${node.text}\` in this position`, "none");
    });
  }
}
