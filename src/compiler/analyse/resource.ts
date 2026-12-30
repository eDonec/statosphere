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
import { attempt, type BodyFunction, type ComponentWork, type Own, rangeOf, refuse, type Work } from "./index.ts";
import { failName, failNames } from "./failed.ts";
import type { Range, Resource, StateVariable } from "./model.ts";
import { callOf, isGenerator } from "./runs.ts";
import { atTopLevel, declarationOf, keyword } from "./state.ts";
import { bitsOf } from "./unarrived.ts";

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

const why = "The build reads the first value and when to start, and the browser gets the fetcher, so each has to be written in the call.";

function refuseOptions(work: Work, node: Node): never {
  return refuse(work, node, outside, why, 'Write the options in place, with these two names alone: `{ initial: [], when: "manual" }`, where `when` is `"attach"` or `"manual"`.');
}

function optionsOf(work: Work, options: Node | undefined): { initial: Node | undefined; when: ResourceWork["when"] } {
  let initial: Node | undefined;
  let when: ResourceWork["when"] | undefined;
  if (options === undefined) return { initial, when: "attach" };
  if (!isObjectLiteralExpression(options)) return refuseOptions(work, options);
  for (const entry of options.properties) {
    const option = optionOf(entry);
    const value = option === undefined ? undefined : unwrap(option.value);
    if (initial === undefined && option?.name === "initial") initial = option.value;
    else if (when === undefined && option?.name === "when" && value !== undefined && isStringLiteral(value) && (value.text === "attach" || value.text === "manual")) when = value.text;
    else return refuseOptions(work, entry);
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
    if (declaration !== undefined) failNames(work.components, declaration);
    const name = declaration !== undefined && isIdentifier(declaration.name) ? declaration.name.text : "data";
    refuse(work, call, outside, why, `Write \`const ${name} = $resource(async ({ signal }) => …, { initial: … });\` as a statement of the component body, and read \`${name}.value\`, \`${name}.loading\` and \`${name}.error\`.`);
  }
  const [first, options, extra] = call.arguments;
  const fetcher = first === undefined ? undefined : unwrap(first);
  if (fetcher === undefined || extra !== undefined || !(isArrowFunction(fetcher) || isFunctionExpression(fetcher)) || isGenerator(fetcher)) {
    failNames(work.components, declaration);
    const fetching = fetcher !== undefined && isIdentifier(fetcher) ? `${fetcher.text}(signal)` : 'fetch("/api/items", { signal }).then((r) => r.json())';
    refuse(
      work,
      extra ?? first ?? call,
      outside,
      why,
      extra !== undefined ? "Remove the third argument; both options go in the second: `{ initial, when }`." : `Write the fetcher in the call: \`$resource(async ({ signal }) => ${fetching})\`.`,
    );
  }
  const given = attempt(() => optionsOf(work, options === undefined ? undefined : unwrap(options)));
  if (given === undefined) {
    failNames(work.components, declaration);
    return;
  }
  const { initial, when } = given;
  const name = declaration.name.text;
  const statement = declaration.parent.parent as Statement;
  const bit = bitsOf(component);
  const none = { start: call.end, end: call.end };
  const state = (member: string, local: string, start: Node | undefined): StateVariable => {
    const added = { name: `${name}.${member}`, local, bit: bitsOf(component), declaration: rangeOf(declaration), initialiser: start === undefined ? none : rangeOf(start), capture: undefined };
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
  if (!isCallee(access) && !isHandlerValue(access)) {
    refuse(
      work,
      access,
      "The `refresh` of a resource named as a value that is not the whole of an `on*` attribute",
      "A refresh is code of this component, not a function that can be kept or passed on.",
      `Call it in a function: \`() => ${resource.name}.refresh()\`.`,
    );
  }
  return { kind: "refresh", resource };
}

export function resolveMembers(work: Work, names: Names): Map<Node, NameInfo> {
  const resolved = new Map<Node, NameInfo>(names);
  for (const [id, info] of names) attempt(() => {
    if (info.own?.kind !== "resource") return;
    const { resource } = info.own;
    resolved.set(id, failName(info));
    const component = work.components.find(({ resources }) => resources.includes(resource)) as ComponentWork;
    if (id.parent === resource.fn.declaration) {
      resolved.set(id, info);
      return;
    }
    const access = id.parent;
    const own = isPropertyAccessExpression(access) && access.expression === id ? memberOwn(work, component, resource, access) : undefined;
    if (own === undefined) {
      const { name } = resource;
      refuse(
        work,
        id,
        "A use of a resource other than `.value`, `.loading`, `.error` and `.refresh`",
        "A resource is not an object in the browser: each of the four is a variable of its own.",
        `Name the part you need: \`${name}.value\` for the data, or pass several as props, \`value={${name}.value} loading={${name}.loading}\`.`,
      );
    }
    const changed = isDeleteExpression(access.parent) ? access.parent : assignmentOf(access);
    if (changed !== undefined) {
      const member = (access as PropertyAccessExpression).name.text;
      refuse(
        work,
        changed,
        "An assignment to a member of a resource",
        "A resource changes when its fetcher answers, and the next answer would replace the value.",
        `Call \`${resource.name}.refresh()\` for new data, or keep the change in a \`$state\`: \`let edited = $state<…>(undefined);\`, read as \`edited ?? ${resource.name}.${member}\`.`,
      );
    }
    resource.reads.push({ range: rangeOf(access), member: (access as PropertyAccessExpression).name.text as ResourceWork["reads"][number]["member"] });
    if (own.kind === "refresh" && isCallee(access)) resource.calls.push(rangeOf(callOf(access)));
    resolved.set(id, { ...info, own });
  });
  return resolved;
}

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

export function memberOf({ resources }: { resources: readonly Resource[] }, { bit }: StateVariable): { resource: Resource; member: (typeof members)[number] } | undefined {
  const resource = resources.find((found) => found.bit <= bit && bit < found.bit + members.length);
  const member = members[bit - (resource?.bit ?? bit + 1)];
  return resource && member && { resource, member };
}

export const loadingMask = ({ bit }: Resource): number => 1 << (bit + 1);
