import { existsSync, readdirSync } from "node:fs";
import { cp, mkdir, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

export interface OutputFile {
  path: string;
  contents: string | Uint8Array;
}

export const newSuffix = ".stato-new";
export const oldSuffix = ".stato-old";

export async function removeLeftovers(outDir: string): Promise<void> {
  await rm(outDir + newSuffix, { recursive: true, force: true });
  if (!existsSync(outDir) && existsSync(outDir + oldSuffix)) await rename(outDir + oldSuffix, outDir);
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

async function fill(target: string, publicDir: string, files: readonly OutputFile[]): Promise<void> {
  await mkdir(target, { recursive: true });
  if (existsSync(publicDir)) await cp(publicDir, target, { recursive: true });
  for (const file of files) {
    const path = join(target, file.path);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, file.contents);
  }
}

async function swap(outDir: string): Promise<void> {
  const old = outDir + oldSuffix;
  const moved = existsSync(outDir);
  if (moved) await rename(outDir, old);
  try {
    await rename(outDir + newSuffix, outDir);
  } catch (error) {
    if (moved) await rename(old, outDir);
    throw error;
  }
  await rm(old, { recursive: true, force: true });
}

export async function writeOutput(outDir: string, publicDir: string, files: readonly OutputFile[]): Promise<void> {
  const fresh = outDir + newSuffix;
  try {
    await fill(fresh, publicDir, files);
    await swap(outDir);
  } catch (error) {
    await rm(fresh, { recursive: true, force: true });
    throw error;
  }
}
