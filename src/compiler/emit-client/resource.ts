import type { Assignment, ComponentModel, Resource, StateVariable } from "../analyse/model.ts";
import { memberOf } from "../analyse/resource.ts";
import type { Splice } from "../splice.ts";
import { copyCode, indent } from "./attach.ts";
import { keepsSends } from "./shared.ts";
import { hasDirty, needsFlush, writeAssignment } from "./flush.ts";

type Member = Resource["reads"][number]["member"];

const members = { value: "$rv_", loading: "$rl_", error: "$re_", refresh: "$rf_" } as const;
const states: readonly Member[] = ["value", "loading", "error"];

export function memberLocal({ name }: Resource, member: Member): string {
  return members[member] + name;
}

const isRead = ({ reads }: Resource, member: Member): boolean => reads.some((read) => read.member === member);

export function keptStates(component: ComponentModel): StateVariable[] {
  return component.states.filter((state) => {
    if (state.origin !== undefined) return false;
    const found = memberOf(component, state);
    return found === undefined || found.member === "value" || isRead(found.resource, found.member);
  });
}

function writeMember(out: Splice, component: ComponentModel, resource: Resource, member: Member, value: string, depth: string): void {
  const name = memberLocal(resource, member);
  const at = { start: resource.site.start, end: resource.site.start };
  const mask = 1 << (resource.bit + states.indexOf(member));
  const assignment: Assignment = { range: at, mask, form: "set", name, target: at, operator: "", value: undefined, used: false, late: false, toggles: false, interrupted: false };
  const write = (): void => out.insert(`${name} = ${value}`, at.start);
  out.insert(depth);
  if (hasDirty(component) || keepsSends(component)) writeAssignment(out, component, assignment, write);
  else write();
  out.insert(";\n");
}

export function writeResources(out: Splice, component: ComponentModel, source: string): void {
  const [one, two, three] = [1, 2, 3].map((times) => indent.repeat(times)) as [string, string, string];
  component.resources.forEach((resource, index) => {
    const controller = `$rc_${resource.name}`;
    const set = (member: Member, value: string, depth: string): void => {
      if (isRead(resource, member)) writeMember(out, component, resource, member, value, depth);
    };
    const fails = isRead(resource, "error");
    out.insert(`${one}let ${controller};\n${one}const ${memberLocal(resource, "refresh")} = async () => {\n`);
    if (component.row) out.insert(`${two}if ($busy > 1) return;\n`);
    out.insert(`${two}${controller}?.abort();\n${two}const $c = (${controller} = new AbortController());\n`);
    set("loading", "true", two);
    if (fails) out.insert(`${two}let $error;\n`);
    out.insert(`${two}try {\n${three}const $x = await (`);
    copyCode(out, component, source, resource.fetcher);
    out.insert(component.dev ? `)($signal(${JSON.stringify(component.id)}, ${index}, $c.signal));\n` : ")({ signal: $c.signal });\n");
    out.insert(`${three}if ($c === ${controller}) `);
    writeMember(out, component, resource, "value", "$x", "");
    out.insert(fails ? `${two}} catch ($x) {\n${three}await 0;\n${three}$error = $x;\n${two}}\n` : `${two}} catch {\n${three}await 0;\n${two}}\n`);
    out.insert(`${two}if ($c === ${controller}) {\n`);
    set("error", "$error", three);
    out.insert(`${three}${controller} = undefined;\n`);
    set("loading", "false", three);
    if (needsFlush(component)) out.insert(`${three}$flush();\n`);
    out.insert(`${two}}\n${one}};\n`);
  });
}
