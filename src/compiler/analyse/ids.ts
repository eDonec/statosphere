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
