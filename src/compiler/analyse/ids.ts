import { createHash } from "node:crypto";
import { basename, resolve } from "node:path";
import { modulePath } from "../source-packages.ts";
import { formName } from "./forms.ts";
import type { AnalyseInput, Work } from "./index.ts";
import type { ComponentModel } from "./model.ts";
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

export function fiveLetterIds(components: readonly Registered[], dev = false): Map<string, string> {
  const byId = new Map<string, Registered[]>();
  for (const component of components) byId.set(component.id, [...(byId.get(component.id) ?? []), component]);
  const ids = new Map<string, string>();
  const byFive = new Map<string, Registered[]>();
  for (const group of byId.values()) {
    if (group.length < 2) continue;
    for (const component of group) {
      const id = componentId(component.key, component.name, 5, dev);
      ids.set(component.key, id);
      byFive.set(id, [...(byFive.get(id) ?? []), component]);
    }
  }
  for (const [id, group] of byFive) {
    if (group.length < 2) continue;
    const names = group.map((component) => `${component.name} in ${component.file}`).join(" and ");
    throw new Error(`The components ${names} have the same id, ${id}, even at five letters. Rename one of them.`);
  }
  return ids;
}

// A side that is a component has the marker of a side, also where it is passed something.
export const isSideComponent = (component: ComponentModel, marker: number): boolean =>
  component.conditionals.some(({ sides }) => sides.some((side) => side.marker === marker && side.component !== undefined));

export const isPassed = (component: ComponentModel, marker: number): boolean =>
  component.gives.some(({ element }) => element === marker) || [component, ...listsIn(component)].flatMap(({ bindings }) => bindings).some(({ element, target }) => element === marker && target.kind === "pass");
