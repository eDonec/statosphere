import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { freeNames } from "./free-names.ts";

export const repoRoot = fileURLToPath(new URL("../../", import.meta.url));

const tmpRoot = join(repoRoot, ".tmp");

function freshSite(name: string): string {
  const root = join(tmpRoot, name);
  rmSync(root, { recursive: true, force: true });
  mkdirSync(join(root, "node_modules"), { recursive: true });
  symlinkSync(repoRoot, join(root, "node_modules", "statosphere"), "junction");
  return root;
}

export function writeSite(name: string, files: Readonly<Record<string, string>>): string {
  const root = freshSite(name);
  for (const [path, text] of Object.entries(files)) {
    const file = join(root, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
  }
  return root;
}

export function copySite(name: string, from: string, skip: readonly string[] = []): string {
  const root = freshSite(name);
  const left = new Set(skip.map((entry) => join(from, entry)));
  cpSync(from, root, { recursive: true, filter: (source) => !left.has(source) });
  const manifest = join(from, "package.json");
  const { dependencies = {} } = JSON.parse(existsSync(manifest) ? readFileSync(manifest, "utf8") : "{}") as { dependencies?: Record<string, string> };
  for (const [dependency, at] of Object.entries(dependencies)) {
    if (dependency === "statosphere" || !at.startsWith("file:")) continue;
    const kit = join(from, at.slice("file:".length));
    cpSync(kit, join(root, "node_modules", dependency), { recursive: true, filter: (source) => source !== join(kit, "node_modules") });
  }
  return root;
}

function scriptsOf(root: string): Map<string, string> {
  const folders = existsSync(root) ? readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory() && entry.name !== "node_modules") : [];
  const chunks = folders.map(({ name }) => join(root, name, "_stato")).filter((folder) => existsSync(folder));
  return new Map(chunks.flatMap((folder) => readdirSync(folder).filter((file) => file.endsWith(".js")).map((file) => [join(folder, file), readFileSync(join(folder, file), "utf8")] as const)));
}

// The scripts that a build left there are read for names that nothing declares, so each site that a test builds is a test of that too.
export function removeSite(name: string): void {
  const root = join(tmpRoot, name);
  const scripts = scriptsOf(root);
  rmSync(root, { recursive: true, force: true });
  assert.deepEqual(freeNames(scripts), []);
}
