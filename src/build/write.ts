import { existsSync, readdirSync } from "node:fs";
import { cp, mkdir, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { setTimeout } from "node:timers/promises";
import type { Diagnostic } from "../compiler/diagnostics/index.ts";
import ss2005 from "../compiler/diagnostics/ss2005.ts";

export interface OutputFile {
  path: string;
  contents: string | Uint8Array;
}

export const newSuffix = ".stato-new";
export const oldSuffix = ".stato-old";
const writtenAtOnce = 64;

export async function removeLeftovers(outDir: string): Promise<void> {
  await rm(outDir + newSuffix, { recursive: true, force: true });
  if (!existsSync(outDir) && existsSync(outDir + oldSuffix)) await move(outDir + oldSuffix, outDir);
  await rm(outDir + oldSuffix, { recursive: true, force: true });
}

export function listFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const walk = (current: string, prefix: string): string[] =>
    readdirSync(current, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? walk(join(current, entry.name), `${prefix}${entry.name}/`) : [`${prefix}${entry.name}`],
    );
  return walk(dir, "").sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

export function publicClashes(
  publicName: string,
  publicFiles: readonly string[],
  builtBy: ReadonlyMap<string, string>,
): Diagnostic[] {
  return publicFiles.flatMap((path) => {
    const by = builtBy.get(path);
    if (by === undefined) return [];
    const file = `${publicName}/${path}`;
    return [
      {
        code: ss2005.code,
        severity: ss2005.severity,
        file,
        start: 0,
        end: 0,
        message: ss2005.message(file, path, by),
        fix: ss2005.fix(file, path, by),
      },
    ];
  });
}

async function fill(target: string, publicDir: string | undefined, files: readonly OutputFile[]): Promise<void> {
  await mkdir(target, { recursive: true });
  if (publicDir !== undefined && existsSync(publicDir)) await cp(publicDir, target, { recursive: true });
  for (const dir of new Set(files.map((file) => dirname(join(target, file.path))))) await mkdir(dir, { recursive: true });
  for (let at = 0; at < files.length; at += writtenAtOnce) {
    const settled = await Promise.allSettled(files.slice(at, at + writtenAtOnce).map((file) => writeFile(join(target, file.path), file.contents)));
    for (const result of settled) if (result.status === "rejected") throw result.reason;
  }
}

async function move(from: string, to: string): Promise<void> {
  for (let wait = 10; ; wait *= 2) {
    try {
      return await rename(from, to);
    } catch (error) {
      const held = error instanceof Error && "code" in error && ["EPERM", "EACCES", "EBUSY"].includes(String(error.code));
      if (!held || process.platform !== "win32" || wait > 1000) throw error;
      await setTimeout(wait);
    }
  }
}

async function swap(outDir: string): Promise<void> {
  const old = outDir + oldSuffix;
  const moved = existsSync(outDir);
  if (moved) await move(outDir, old);
  try {
    await move(outDir + newSuffix, outDir);
  } catch (error) {
    if (moved) await move(old, outDir);
    throw error;
  }
  await rm(old, { recursive: true, force: true });
}

export async function writeOutput(outDir: string, publicDir: string | undefined, files: readonly OutputFile[]): Promise<void> {
  const fresh = outDir + newSuffix;
  try {
    await fill(fresh, publicDir, files);
    await swap(outDir);
  } catch (error) {
    await rm(fresh, { recursive: true, force: true });
    throw error;
  }
}
