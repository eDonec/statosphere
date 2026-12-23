import {
  type CallExpression,
  isArrowFunction,
  isDeleteExpression,
  isFunctionExpression,
  isIdentifier,
  isJsxAttribute,
  isJsxExpression,
  isObjectLiteralExpression,
  isPropertyAccessExpression,
  isPropertyAssignment,
  isShorthandPropertyAssignment,
  isStringLiteral,
  isWrapper,
  jsxAttributeName,
  type Node,
  type PropertyAccessExpression,
  type Statement,
  unwrap,
} from "../ts/nodes.ts";
import type { NameInfo, Names } from "./captures.ts";
import { assignmentOf, isCallee } from "./classify.ts";
import { type BodyFunction, type ComponentWork, type Own, rangeOf, refuse, type Work } from "./index.ts";
import type { Range, Resource, StateVariable } from "./model.ts";
import { callOf, isGenerator } from "./runs.ts";
import { atTopLevel, declarationOf, keyword } from "./state.ts";

export interface ResourceWork extends Resource {
  reads: { range: Resource["fetcher"]; member: Resource["reads"][number]["member"] }[];
  calls: Range[];
  when: "attach" | "manual";
  statement: Statement;
  fn: BodyFunction;
}

const outside =
  "A `$resource` that is not `const name = $resource(fetcher, { initial, when })` at the top level of a component body, with an inline fetcher and literal options,";

function optionOf(entry: Node): { name: string; value: Node } | undefined {
  if (!isPropertyAssignment(entry) && !isShorthandPropertyAssignment(entry)) return undefined;
  const { name } = entry;
  if (!isIdentifier(name) && !isStringLiteral(name)) return undefined;
  return { name: name.text, value: isPropertyAssignment(entry) ? entry.initializer : name };
}

function optionsOf(work: Work, options: Node | undefined): { initial: Node | undefined; when: ResourceWork["when"] } {
  let initial: Node | undefined;
  let when: ResourceWork["when"] | undefined;
  if (options === undefined) return { initial, when: "attach" };
  if (!isObjectLiteralExpression(options)) return refuse(work, options, outside, "none");
  for (const entry of options.properties) {
    const option = optionOf(entry);
    const value = option === undefined ? undefined : unwrap(option.value);
    if (initial === undefined && option?.name === "initial") initial = option.value;
    else if (when === undefined && option?.name === "when" && value !== undefined && isStringLiteral(value) && (value.text === "attach" || value.text === "manual")) when = value.text;
    else refuse(work, entry, outside, "none");
  }
  return { initial, when: when ?? "attach" };
}

// The value the build renders with, in a call that `readResource` accepts.
export function initialOf(call: CallExpression): Node | undefined {
  const options = call.arguments[1] === undefined ? undefined : unwrap(call.arguments[1]);
  if (options === undefined || !isObjectLiteralExpression(options)) return undefined;
  return options.properties.map(optionOf).find((option) => option?.name === "initial")?.value;
}

export function readResource(work: Work, component: ComponentWork | undefined, call: CallExpression): void {
  const declaration = declarationOf(call);
  if (component === undefined || declaration === undefined || !isIdentifier(call.expression) || !isIdentifier(declaration.name) || keyword(declaration) !== "const" || !atTopLevel(component, declaration)) {
    refuse(work, call, outside, "none");
  }
  const [first, options, extra] = call.arguments;
  const fetcher = first === undefined ? undefined : unwrap(first);
  if (fetcher === undefined || extra !== undefined || !(isArrowFunction(fetcher) || isFunctionExpression(fetcher)) || isGenerator(fetcher)) {
    refuse(work, extra ?? first ?? call, outside, "none");
  }
  const { initial, when } = optionsOf(work, options === undefined ? undefined : unwrap(options));
  const name = declaration.name.text;
  const statement = declaration.parent.parent as Statement;
  const bit = component.states.length;
  const none = { start: call.end, end: call.end };
  const state = (member: string, local: string, start: Node | undefined): StateVariable => {
    const added = { name: `${name}.${member}`, local, bit: component.states.length, declaration: rangeOf(declaration), initialiser: start === undefined ? none : rangeOf(start), capture: undefined };
    component.states.push(added);
    if (start !== undefined) component.syntax.initials.set(added, start);
    return added;
  };
  state("value", `$rv_${name}`, initial);
  state("loading", `$rl_${name}`, undefined);
  state("error", `$re_${name}`, undefined);
  const fn: BodyFunction = { name, statement, fn: fetcher, declaration, client: true, reads: 0, assigns: 0, run: 0, settles: false, follows: false, calls: new Set() };
  const resource: ResourceWork = { name, bit, site: rangeOf(call), fetcher: rangeOf(fetcher), reads: [], calls: [], when, statement, fn };
  component.resources.push(resource);
  component.syntax.own.set(declaration.getStart(), { kind: "resource", resource });
}

function isHandlerValue(node: Node): boolean {
  let current = node.parent;
  while (isWrapper(current)) current = current.parent;
  return isJsxExpression(current) && current.expression !== undefined && unwrap(current.expression) === node && isJsxAttribute(current.parent) && /^on/i.test(jsxAttributeName(current.parent));
}

function memberOwn(work: Work, component: ComponentWork, resource: ResourceWork, access: PropertyAccessExpression): Own | undefined {
  const member = access.name.text;
  if (member !== "refresh") {
    const state = component.states.find((found) => found.name === `${resource.name}.${member}`);
    return state && { kind: "state", state };
  }
  if (!isCallee(access) && !isHandlerValue(access)) refuse(work, access, "The `refresh` of a resource named as a value outside an `on*` attribute", "none");
  return { kind: "refresh", resource };
}

// The name of a resource stands for the state variable or the function its member names, so what reads names needs no case for it.
export function resolveMembers(work: Work, names: Names): Names {
  const resolved = new Map<Node, NameInfo>(names);
  for (const [id, info] of names) {
    if (info.own?.kind !== "resource") continue;
    const { resource } = info.own;
    const component = work.components.find(({ resources }) => resources.includes(resource)) as ComponentWork;
    if (id.parent === resource.fn.declaration) continue;
    const access = id.parent;
    const own = isPropertyAccessExpression(access) && access.expression === id ? memberOwn(work, component, resource, access) : undefined;
    if (own === undefined) return refuse(work, id, "A use of a resource other than `.value`, `.loading`, `.error` and `.refresh`", "none");
    const changed = isDeleteExpression(access.parent) ? access.parent : assignmentOf(access);
    if (changed !== undefined) refuse(work, changed, "An assignment to a member of a resource", "none");
    resource.reads.push({ range: rangeOf(access), member: (access as PropertyAccessExpression).name.text as ResourceWork["reads"][number]["member"] });
    if (own.kind === "refresh" && isCallee(access)) resource.calls.push(rangeOf(callOf(access)));
    resolved.set(id, { ...info, own });
  }
  return resolved;
}

// The state variable an expression is and nothing more: its name, or a member of a resource.
export function stateOf(names: Names, node: Node): StateVariable | undefined {
  const own = names.get(isPropertyAccessExpression(node) ? node.expression : node)?.own;
  if (own?.kind !== "state") return undefined;
  return isPropertyAccessExpression(node) === (own.state.local !== undefined) ? own.state : undefined;
}

export function refreshOf(names: Names, node: Node): ResourceWork | undefined {
  const own = isPropertyAccessExpression(node) ? names.get(node.expression)?.own : undefined;
  return own?.kind === "refresh" ? own.resource : undefined;
}

const members = ["value", "loading", "error"] as const;

// The member of a resource that a state variable is.
export function memberOf({ resources }: { resources: readonly Resource[] }, { bit }: StateVariable): { resource: Resource; member: (typeof members)[number] } | undefined {
  const resource = resources.find((found) => found.bit <= bit && bit < found.bit + members.length);
  const member = members[bit - (resource?.bit ?? bit + 1)];
  return resource && member && { resource, member };
}

export const loadingMask = ({ bit }: Resource): number => 1 << (bit + 1);
