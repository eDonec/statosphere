import { statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, isAbsolute, resolve } from "node:path";

export interface ConfigStamps {
  stamps: readonly (readonly [file: string, stamp: string])[];
  // Whether every `extends` was followed.
  whole: boolean;
}

export function stampOf(file: string): string {
  const found = statSync(file, { throwIfNoEntry: false });
  return found?.isFile() === true ? `${found.mtimeMs} ${found.size}` : "";
}

function extendedBy(from: string, name: string): readonly string[] | undefined {
  if (isAbsolute(name) || /^\.\.?(?:[/\\]|$)/.test(name)) {
    const path = resolve(dirname(from), name);
    return path.endsWith(".json") ? [path] : [path, `${path}.json`];
  }
  const { resolve: find } = createRequire(from);
  for (const candidate of [name, `${name}.json`, `${name}/tsconfig.json`]) {
    try {
      const path = find(candidate);
      if (path.endsWith(".json")) return [path];
    } catch {}
  }
  return undefined;
}

// The configs that `start` extends, itself included, with a mark that changes when one of them is written, added or removed.
export function stampsOf(start: string, read: (file: string) => unknown): ConfigStamps {
  const stamps = new Map<string, string>();
  let whole = true;
  const waiting = [start];
  for (let file = waiting.pop(); file !== undefined; file = waiting.pop()) {
    if (stamps.has(file)) continue;
    const stamp = stampOf(file);
    stamps.set(file, stamp);
    if (stamp === "") continue;
    const { extends: extended } = (read(file) ?? {}) as { extends?: unknown };
    for (const name of [extended].flat()) {
      if (typeof name !== "string") continue;
      const found = extendedBy(file, name);
      if (found === undefined) whole = false;
      else waiting.push(...found);
    }
  }
  return { stamps: [...stamps], whole };
}
