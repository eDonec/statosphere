import { type FSWatcher, type Dirent, readdirSync, statSync, watch } from "node:fs";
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
  close(): void;
}

const quietMs = 10;
const collectMs = 50;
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

export function watchProject(options: WatchOptions): Watcher {
  const root = resolve(options.root);
  const stamps = new Map<string, string>();
  const watchers = new Map<string, FSWatcher>();
  const touched = new Set<string>();
  let timer: NodeJS.Timeout | undefined;
  let latest = 0;
  let closed = false;
  const skip = (path: string): boolean => ignored(root, options.outDir(), path);

  const stampOf = (path: string): string | "folder" | undefined => {
    try {
      const found = statSync(path);
      return found.isDirectory() ? "folder" : `${found.mtimeMs}:${found.ctimeMs}:${found.size}:${found.ino}`;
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

  const scan = (dir: string, found: (file: string) => void): void => {
    if (dir === root) listen(root, false);
    else if (!recursive) listen(dir, false);
    else if (join(dir, "..") === root) listen(dir, true);
    for (const entry of entriesOf(dir)) {
      const path = join(dir, entry.name);
      if (skip(path)) continue;
      const stamp = entry.isDirectory() ? "folder" : stampOf(path);
      if (stamp === "folder") {
        if (!entry.isSymbolicLink()) scan(path, found);
      } else if (stamp !== undefined) found(path);
    }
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

  scan(root, (file) => {
    const stamp = stampOf(file);
    if (stamp !== undefined) stamps.set(file, stamp);
  });

  return {
    close() {
      closed = true;
      clearTimeout(timer);
      for (const watcher of watchers.values()) watcher.close();
      watchers.clear();
    },
  };
}
