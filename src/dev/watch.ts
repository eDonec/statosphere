import { type FSWatcher, type Dirent, readdirSync, type Stats, statSync, watch } from "node:fs";
import { readdir, stat } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "node:path";

export interface FileChanges {
  added: readonly string[];
  changed: readonly string[];
  removed: readonly string[];
}

export interface WatchOptions {
  root: string;
  outDir(): string;
  onChange(changes: FileChanges): void;
  onError(error: Error): void;
}

export interface Watcher {
  // Compares every file with what was seen last, and reports what differs before it resolves.
  look(): Promise<void>;
  close(): void;
}

const quietMs = 10;
const collectMs = 50;
const readsAtOnce = 32;
const recursive = process.platform !== "linux";

const missing = (error: unknown): boolean =>
  error instanceof Error && "code" in error && ["ENOENT", "ENOTDIR", "EPERM", "EACCES", "EBUSY"].includes(String(error.code));

function entriesOf(dir: string): Dirent[] {
  try {
    return readdirSync(dir, { withFileTypes: true });
  } catch (error) {
    if (missing(error)) return [];
    throw error;
  }
}

const stampFrom = (found: Stats): string => (found.isDirectory() ? "folder" : `${found.mtimeMs}:${found.ctimeMs}:${found.size}:${found.ino}`);

async function ifThere<T>(read: Promise<T>): Promise<T | undefined> {
  try {
    return await read;
  } catch (error) {
    if (missing(error)) return undefined;
    throw error;
  }
}

export function ignored(root: string, outDir: string, path: string): boolean {
  const out = resolve(root, outDir);
  if ([out, `${out}.stato-new`, `${out}.stato-old`].some((dir) => path === dir || path.startsWith(dir + sep))) return true;
  const inside = relative(root, path);
  if (isAbsolute(inside)) return true;
  const parts = inside.split(sep);
  return parts.some((part, index) => {
    if (part === "node_modules") return true;
    return part.startsWith(".") && !(index === parts.length - 1 && /^\.env(\.|$)/.test(part));
  });
}

export interface FolderWatcher extends Watcher {
  // Watches these folders too, and none but them of those it watched beside the root.
  beside(folders: readonly string[]): void;
}

export function watchFolders(options: WatchOptions): FolderWatcher {
  const root = resolve(options.root);
  const open = (folder: string): Watcher =>
    watchProject({
      ...options,
      root: folder,
      onChange(all) {
        const own = (files: readonly string[]): readonly string[] => (root.startsWith(folder + sep) ? files.filter((file) => !file.startsWith(root + sep)) : files);
        const changes = { added: own(all.added), changed: own(all.changed), removed: own(all.removed) };
        if (changes.added.length + changes.changed.length + changes.removed.length > 0) options.onChange(changes);
      },
    });
  const watchers = new Map([[root, open(root)]]);
  let closed = false;
  return {
    beside(folders) {
      if (closed) return;
      const wanted = new Set([root, ...folders]);
      for (const folder of wanted) if (!watchers.has(folder)) watchers.set(folder, open(folder));
      for (const [folder, watcher] of watchers) {
        if (wanted.has(folder)) continue;
        watcher.close();
        watchers.delete(folder);
      }
    },
    async look() {
      for (const watcher of [...watchers.values()]) await watcher.look();
    },
    close() {
      closed = true;
      for (const watcher of watchers.values()) watcher.close();
    },
  };
}

export function watchedName(root: string, { added, changed, removed }: FileChanges): string {
  const files = [...added, ...changed, ...removed].map((file) => relative(root, file).split(sep).join("/"));
  return `${files[0] ?? "a change"}${files.length > 1 ? ` and ${files.length - 1} more` : ""}`;
}

export function watchProject(options: WatchOptions): Watcher {
  const root = resolve(options.root);
  const stamps = new Map<string, string>();
  const watchers = new Map<string, FSWatcher>();
  const touched = new Set<string>();
  let timer: NodeJS.Timeout | undefined;
  let latest = 0;
  let closed = false;
  const skip = (path: string): boolean => ignored(root, options.outDir(), path);

  const stampOf = (path: string): string | undefined => {
    try {
      return stampFrom(statSync(path));
    } catch (error) {
      if (missing(error)) return undefined;
      throw error;
    }
  };

  const touch = (path: string): void => {
    if (closed || (path !== root && skip(path))) return;
    touched.add(path);
    if (timer === undefined) latest = performance.now() + collectMs;
    clearTimeout(timer);
    timer = setTimeout(flush, Math.max(0, Math.min(quietMs, latest - performance.now())));
  };

  const listen = (dir: string, deep: boolean): void => {
    if (watchers.has(dir)) return;
    try {
      const watcher = watch(dir, { recursive: deep }, (_event, name) => touch(name === null ? dir : join(dir, String(name))));
      watcher.on("error", (error) => {
        watcher.close();
        watchers.delete(dir);
        if (!missing(error)) options.onError(error);
        touch(dir);
      });
      watchers.set(dir, watcher);
    } catch (error) {
      if (!missing(error)) throw error;
    }
  };

  const listenIn = (dir: string): void => {
    if (dir === root) listen(root, false);
    else if (!recursive) listen(dir, false);
    else if (join(dir, "..") === root) listen(dir, true);
  };

  const scan = (dir: string, found: (file: string, stamp: string) => void): void => {
    listenIn(dir);
    for (const entry of entriesOf(dir)) {
      const path = join(dir, entry.name);
      if (skip(path)) continue;
      const stamp = entry.isDirectory() ? "folder" : stampOf(path);
      if (stamp === "folder") {
        if (!entry.isSymbolicLink()) scan(path, found);
      } else if (stamp !== undefined) found(path, stamp);
    }
  };

  const inSteps = async <T, R>(items: readonly T[], each: (item: T) => Promise<R>): Promise<R[]> => {
    const out: R[] = [];
    for (let at = 0; at < items.length && !closed; at += readsAtOnce) out.push(...(await Promise.all(items.slice(at, at + readsAtOnce).map(each))));
    return out;
  };

  // `scan` in steps of a few files, so that the process answers requests between them.
  const read = async (): Promise<ReadonlyMap<string, string>> => {
    const found = new Map<string, string>();
    for (let folders = [root]; folders.length > 0 && !closed; ) {
      const entries = await inSteps(folders, async (dir) => {
        listenIn(dir);
        const inside = (await ifThere(readdir(dir, { withFileTypes: true }))) ?? [];
        return inside.map((entry) => ({ entry, path: join(dir, entry.name) })).filter(({ path }) => !skip(path));
      });
      const stamps = await inSteps(entries.flat(), async ({ entry, path }) => {
        if (entry.isDirectory()) return path;
        const stats = await ifThere(stat(path));
        if (stats === undefined || closed) return undefined;
        const stamp = stampFrom(stats);
        if (stamp === "folder") return entry.isSymbolicLink() ? undefined : path;
        found.set(path, stamp);
        return undefined;
      });
      folders = stamps.filter((path) => path !== undefined);
    }
    return found;
  };

  const flush = (): void => {
    timer = undefined;
    const paths = [...touched];
    touched.clear();
    const files = new Set<string>();
    for (const path of paths) {
      const stamp = stampOf(path);
      if (stamp !== undefined && stamp !== "folder") files.add(path);
      if (stamp === undefined || stamp === "folder") {
        for (const file of stamps.keys()) if (file === path || file.startsWith(path + sep)) files.add(file);
      }
      if (stamp === undefined || (stamp === "folder" && !recursive)) {
        for (const [dir, watcher] of watchers) {
          if (dir !== path && !dir.startsWith(path + sep)) continue;
          watcher.close();
          watchers.delete(dir);
        }
      }
      if (stamp === "folder") scan(path, (file) => files.add(file));
    }
    const added: string[] = [];
    const changed: string[] = [];
    const removed: string[] = [];
    for (const file of [...files].sort()) {
      const before = stamps.get(file);
      const after = stampOf(file);
      if (after === before) continue;
      if (after === undefined || after === "folder") {
        stamps.delete(file);
        removed.push(file);
        continue;
      }
      stamps.set(file, after);
      (before === undefined ? added : changed).push(file);
    }
    if (added.length + changed.length + removed.length > 0) options.onChange({ added, changed, removed });
  };

  scan(root, (file, stamp) => stamps.set(file, stamp));

  return {
    async look() {
      const found = await read();
      if (closed) return;
      for (const [file, stamp] of found) if (stamps.get(file) !== stamp) touched.add(file);
      for (const file of stamps.keys()) if (!found.has(file)) touched.add(file);
      clearTimeout(timer);
      flush();
    },
    close() {
      closed = true;
      clearTimeout(timer);
      for (const watcher of watchers.values()) watcher.close();
      watchers.clear();
    },
  };
}
