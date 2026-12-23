import type { Assignment, ComponentModel, Resource } from "../analyse/model.ts";
import type { Splice } from "../splice.ts";
import { copyCode, indent } from "./attach.ts";
import { hasDirty, needsFlush, writeAssignment } from "./flush.ts";

type Member = Resource["reads"][number]["member"];

const members = { value: "$rv_", loading: "$rl_", error: "$re_", refresh: "$rf_" } as const;
const states: readonly Member[] = ["value", "loading", "error"];

export function memberLocal({ name }: Resource, member: Member): string {
  return members[member] + name;
}

function writeMember(out: Splice, component: ComponentModel, resource: Resource, member: Member, value: string, depth: string): void {
  const name = memberLocal(resource, member);
  const at = { start: resource.site.start, end: resource.site.start };
  const mask = 1 << (resource.bit + states.indexOf(member));
  const assignment: Assignment = { range: at, mask, form: "set", name, target: at, operator: "", value: undefined, used: false, late: false, toggles: false, interrupted: false };
  const write = (): void => out.insert(`${name} = ${value}`, at.start);
  out.insert(depth);
  if (hasDirty(component)) writeAssignment(out, component, assignment, write);
  else write();
  out.insert(";\n");
}

export function writeResources(out: Splice, component: ComponentModel, source: string): void {
  const [one, two, three] = [1, 2, 3].map((times) => indent.repeat(times)) as [string, string, string];
  component.resources.forEach((resource, index) => {
    const controller = `$rc_${resource.name}`;
    const set = (member: Member, value: string, depth: string): void => writeMember(out, component, resource, member, value, depth);
    const leave = `${three}if ($c !== ${controller}) return;\n`;
    out.insert(`${one}let ${controller};\n${one}const ${memberLocal(resource, "refresh")} = async () => {\n`);
    out.insert(`${two}${controller}?.abort();\n${two}const $c = (${controller} = new AbortController());\n`);
    set("loading", "true", two);
    out.insert(`${two}try {\n${three}const $x = await (`);
    copyCode(out, component, source, resource.fetcher);
    out.insert(component.dev ? `)($signal(${JSON.stringify(component.id)}, ${index}, $c.signal));\n` : ")({ signal: $c.signal });\n");
    out.insert(leave);
    set("value", "$x", three);
    set("error", "undefined", three);
    out.insert(`${two}} catch ($x) {\n${three}await 0;\n${leave}`);
    set("error", "$x", three);
    out.insert(`${two}}\n`);
    out.insert(`${two}${controller} = undefined;\n`);
    set("loading", "false", two);
    if (needsFlush(component)) out.insert(`${two}$flush();\n`);
    out.insert(`${one}};\n`);
  });
}
