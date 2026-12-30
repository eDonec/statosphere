import { createHash } from "node:crypto";
import { basename, resolve } from "node:path";
import { modulePath } from "../source-packages.ts";
import { formName } from "./forms.ts";
import type { AnalyseInput, Work } from "./index.ts";
import type { BindingTarget, ComponentModel } from "./model.ts";
import { listsIn } from "./rows.ts";

export function idKey(
  input: Pick<AnalyseInput, "file" | "root" | "srcDir">,
  component: { name: string; exportName: string | undefined },
): string {
  const path = modulePath(input.srcDir, resolve(input.root, input.file));
  return `${path}#${component.exportName ?? component.name}`;
}

export function idOf(key: string, letters: number): string {
  const hash = createHash("sha256").update(key).digest();
  return String.fromCharCode(...hash.subarray(0, letters).map((byte) => 97 + (byte % 26)));
}

export function componentId(key: string, name: string, letters: number, dev: boolean): string {
  const id = idOf(key, letters);
  return dev ? `${name.replaceAll("$", "_")}_${id}` : id;
}

export function contextId(input: Pick<AnalyseInput, "root" | "srcDir" | "dev">, context: { file: string; name: string }): string {
  return componentId(idKey({ ...input, file: context.file }, { name: context.name, exportName: context.name }), context.name, 6, input.dev ?? false);
}

export function markerOf(component: { id: string; dev: boolean }, marker: number): string {
  return component.dev ? `${component.id}.${marker}` : `${component.id}${marker}`;
}

export function setIds(work: Work): void {
  for (const component of work.components) {
    if (!component.live) continue;
    const name = formName(component.name, component.form);
    const key = idKey(work.input, { name, exportName: component.exportName && formName(component.exportName, component.form) });
    component.id = work.input.ids?.get(key) ?? componentId(key, name, 4, component.dev);
  }
}

export function behaviourOf(
  input: Pick<AnalyseInput, "file" | "root" | "srcDir" | "dev" | "ids">,
): { key: string; id: string; name: string } {
  const name = basename(input.file).replace(/\..*$/, "");
  const key = idKey(input, { name, exportName: "default" });
  return { key, name, id: input.ids?.get(key) ?? componentId(key, name, 4, input.dev ?? false) };
}

export interface Registered {
  key: string;
  id: string;
  name: string;
  file: string;
}

// A form is named by the compiler, so nobody can rename it: its id grows until no other has it. Six letters are left to contexts.
const lengths = [5, 7, 8, 9, 10, 11, 12] as const;

export function longerIds(components: readonly Registered[], dev = false): Map<string, string> {
  const groupsOf = (found: readonly Registered[], idIn: (component: Registered) => string): Registered[][] => {
    const byId = new Map<string, Registered[]>();
    for (const component of found) byId.set(idIn(component), [...(byId.get(idIn(component)) ?? []), component]);
    return [...byId.values()].filter((group) => group.length > 1);
  };
  const ids = new Map<string, string>();
  let groups = groupsOf(components, ({ id }) => id);
  for (const letters of lengths) {
    for (const { key, name } of groups.flat()) ids.set(key, componentId(key, name, letters, dev));
    groups = groupsOf(groups.flat(), ({ key, id }) => ids.get(key) ?? id);
    const [named] = groups.map((group) => group.filter(({ key }) => !/\$\$\d+$/.test(key))).filter((group) => group.length > 1);
    if (named === undefined) continue;
    const names = named.map((component) => `${component.name} in ${component.file}`).join(" and ");
    throw new Error(`The components ${names} have the same id, ${ids.get(named[0]?.key ?? "")}, even at five letters. Rename one of them.`);
  }
  return ids;
}

// A side that is a component has the marker of a side, also where it is passed something.
export const isSideComponent = (component: ComponentModel, marker: number): boolean =>
  component.conditionals.some(({ sides }) => sides.some((side) => side.marker === marker && side.component !== undefined));

const targetsAt = (component: ComponentModel, marker: number): readonly BindingTarget[] =>
  [component, ...listsIn(component)].flatMap(({ bindings }) => bindings).flatMap(({ element, target }) => (element === marker ? [target] : []));

export const isHanded = (component: ComponentModel, marker: number): boolean =>
  component.gives.some(({ element }) => element === marker) || targetsAt(component, marker).some(({ kind }) => kind === "pass");

// Whether a component writes the element.
export const isPassed = (component: ComponentModel, marker: number): boolean =>
  isHanded(component, marker) || targetsAt(component, marker).some((target) => target.kind === "behaviour" && target.given);
