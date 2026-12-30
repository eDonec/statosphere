import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { listFiles } from "../src/build/write.ts";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const npmCli = process.env.npm_execpath;
if (npmCli === undefined) throw new Error("Run this with `npm run smoke`, which says where npm is.");

function npm(cwd: string, ...args: string[]): string {
  const run = spawnSync(process.execPath, [npmCli as string, ...args], { cwd, encoding: "utf8" });
  if (run.status !== 0) throw new Error(`npm ${args.join(" ")} failed with exit code ${run.status}:\n${run.stdout}${run.stderr}`);
  return run.stdout;
}

const root = mkdtempSync(join(tmpdir(), "stato-smoke-"));
try {
  const site = join(root, "fern-lane");
  const guide = join(repoRoot, "examples", "guides", "tutorial");
  cpSync(join(guide, "site"), site, { recursive: true });
  const packed = (): string => join(root, (JSON.parse(npm(repoRoot, "pack", "--json", "--pack-destination", root)) as [{ filename: string }])[0].filename);
  const spec = process.argv[2] ?? packed();
  npm(site, "install", spec);
  npm(site, "run", "check");
  npm(site, "run", "build");
  const shown = new Set([...readFileSync(join(guide, "report.txt"), "utf8").matchAll(/^(\S+\.html) +\d+ B HTML/gm)].map(([, path]) => `dist/${path}`));
  const written = listFiles(join(site, "dist")).map((path) => `dist/${path.replaceAll("\\", "/")}`);
  assert.ok(shown.size > 0, "the report of the tutorial names no page");
  assert.deepEqual([...shown].filter((path) => !written.includes(path)), []);
  assert.match(readFileSync(join(site, "dist", "index.html"), "utf8"), /<script type="module">/);
  const installed = JSON.parse(npm(site, "ls", "--all", "--json", "statosphere", "typescript")) as { dependencies: { statosphere: { version: string; dependencies: { typescript: { version: string } } } } };
  const { version, dependencies } = installed.dependencies.statosphere;
  console.log(`statosphere ${version} with typescript ${dependencies.typescript.version} on ${process.platform}: the tutorial site builds, ${written.length} files.`);
} finally {
  rmSync(root, { recursive: true, force: true, maxRetries: 5 });
}
