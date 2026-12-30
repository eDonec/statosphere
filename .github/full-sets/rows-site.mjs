import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

const work = process.env.WORK ?? join(tmpdir(), "full-sets");
export const engineIn = (repo) => createRequire(join(repo, "package.json"))("@playwright/test");
const layout = 'import type { LayoutProps } from "statosphere";\nexport default function Layout({ children }: LayoutProps) {\n  return <html lang="en"><head><meta charset="utf-8" /><title>t</title></head><body>{children}</body></html>;\n}\n';
export const baseFiles = {
  "package.json": '{ "name": "web", "type": "module" }',
  "stato.config.ts": 'export default { site: "https://example.com" };\n',
  "tsconfig.json": JSON.stringify({ compilerOptions: { jsx: "preserve", jsxImportSource: "statosphere", types: ["statosphere"], module: "esnext", moduleResolution: "bundler", strict: true, skipLibCheck: true } }),
  "src/pages/_layout.tsx": layout,
};
export function writeInto(folder, files) {
  for (const [path, text] of Object.entries(files)) { mkdirSync(dirname(join(folder, path)), { recursive: true }); writeFileSync(join(folder, path), text); }
}
export function site(name, repo, files) {
  const root = join(work, "sites", name);
  rmSync(root, { recursive: true, force: true });
  writeInto(root, { ...baseFiles, ...files });
  mkdirSync(join(root, "node_modules"), { recursive: true });
  symlinkSync(repo, join(root, "node_modules", "statosphere"), "junction");
  return root;
}
export function cli(root, repo, command) {
  const { status, stdout, stderr } = spawnSync(process.execPath, [join(repo, "dist/cli/main.js"), ...command.split(" ")], { cwd: root, encoding: "utf8", maxBuffer: 1e9 });
  return { code: status, text: (stdout + stderr).trim() };
}
export const dist = (repo, path) => import(pathToFileURL(join(repo, "dist", path)).href);
export async function serve(root, repo) {
  const { startStaticServer } = await dist(repo, "dev/static.js");
  return startStaticServer({ root: join(root, "dist"), level: 1, port: 0 });
}
