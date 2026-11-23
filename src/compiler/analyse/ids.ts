import { createHash } from "node:crypto";
import { relative, resolve, sep } from "node:path";
import type { AnalyseInput, Work } from "./index.ts";

export function idKey(
  input: Pick<AnalyseInput, "file" | "root" | "srcDir">,
  component: { name: string; exportName: string | undefined },
): string {
  const path = relative(input.srcDir, resolve(input.root, input.file)).split(sep).join("/");
  return `${path}#${component.exportName ?? component.name}`;
}

export function idOf(key: string, letters: number): string {
  const hash = createHash("sha256").update(key).digest();
  return String.fromCharCode(...hash.subarray(0, letters).map((byte) => 97 + (byte % 26)));
}

export function setIds(work: Work): void {
  for (const component of work.components) {
    if (!component.live) continue;
    const key = idKey(work.input, component);
    component.id = work.input.ids?.get(key) ?? idOf(key, 4);
  }
}

export interface Registered {
  key: string;
  id: string;
  name: string;
  file: string;
}

export function fiveLetterIds(components: readonly Registered[]): Map<string, string> {
  const byId = new Map<string, Registered[]>();
  for (const component of components) byId.set(component.id, [...(byId.get(component.id) ?? []), component]);
  const ids = new Map<string, string>();
  const byFive = new Map<string, Registered[]>();
  for (const group of byId.values()) {
    if (group.length < 2) continue;
    for (const component of group) {
      const id = idOf(component.key, 5);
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
