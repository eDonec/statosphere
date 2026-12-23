import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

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

export function removeSite(name: string): void {
  rmSync(join(tmpRoot, name), { recursive: true, force: true });
}
