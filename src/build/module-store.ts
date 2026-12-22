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
const writtenAtOnce = 64;

export function createModuleStore(dir: string): ModuleStore {
  const present = new Set<string>();
  const versions: ReadonlySet<string>[] = [];
  let pinned: ReadonlySet<string> = new Set();
  let cleaning: Promise<unknown> = Promise.resolve();

  return {
    dir,
    async write(files) {
      await cleaning;
      const fresh = files.filter((file) => !present.has(file.path));
      for (const folder of new Set(fresh.map((file) => dirname(join(dir, file.path))))) await mkdir(folder, { recursive: true });
      for (let at = 0; at < fresh.length; at += writtenAtOnce) {
        const batch = fresh.slice(at, at + writtenAtOnce);
        await Promise.all(batch.map((file) => writeFile(join(dir, file.path), file.contents)));
        for (const file of batch) present.add(file.path);
      }
      versions.push(new Set(files.map((file) => file.path)));
      if (versions.length > versionsKept) versions.shift();
      const kept = new Set([pinned, ...versions].flatMap((version) => [...version]));
      const old = [...present].filter((path) => !kept.has(path));
      for (const path of old) present.delete(path);
      cleaning = Promise.allSettled(old.map((path) => rm(join(dir, path), { force: true })));
      return fresh.map((file) => file.path).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    },
    pin() {
      pinned = versions.at(-1) ?? pinned;
    },
    async remove() {
      await cleaning;
      pinned = new Set();
      present.clear();
      versions.length = 0;
      await rm(dir, { recursive: true, force: true });
    },
  };
}
