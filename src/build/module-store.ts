import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { OutputAsset } from "../compiler/plugin.ts";

export interface ModuleStore {
  readonly dir: string;
  write(files: readonly OutputAsset[]): Promise<readonly string[]>;
  pin(): void;
  remove(): Promise<void>;
}

const versionsKept = 3;

export function createModuleStore(dir: string): ModuleStore {
  const present = new Set<string>();
  const versions: ReadonlySet<string>[] = [];
  let pinned: ReadonlySet<string> = new Set();

  return {
    dir,
    async write(files) {
      const fresh = files.filter((file) => !present.has(file.path));
      for (const file of fresh) {
        const target = join(dir, file.path);
        await mkdir(dirname(target), { recursive: true });
        await writeFile(target, file.contents);
        present.add(file.path);
      }
      versions.push(new Set(files.map((file) => file.path)));
      if (versions.length > versionsKept) versions.shift();
      const kept = new Set([pinned, ...versions].flatMap((version) => [...version]));
      for (const path of [...present]) {
        if (kept.has(path)) continue;
        await rm(join(dir, path), { force: true });
        present.delete(path);
      }
      return fresh.map((file) => file.path).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    },
    pin() {
      pinned = versions.at(-1) ?? pinned;
    },
    async remove() {
      pinned = new Set();
      present.clear();
      versions.length = 0;
      await rm(dir, { recursive: true, force: true });
    },
  };
}
