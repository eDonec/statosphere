import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type Manager, managers, starters, styles } from "../create-stato-site/src/site.ts";
import { repoRoot } from "../test/helpers/site.ts";

function run(cwd: string, command: string): string {
  const { status, stdout, stderr } = spawnSync(command, { cwd, encoding: "utf8", shell: true });
  if (status !== 0) throw new Error(`${command} failed in ${cwd} with exit code ${status}:\n${stdout}${stderr}`);
  return stdout;
}

const args = process.argv.slice(2);
const asked = args.filter((name) => !styles.some((style) => style === name));
const chosen = styles.filter((style) => asked.length === args.length || args.includes(style));
const unknown = asked.find((name) => !managers.some((manager) => manager === name));
if (unknown !== undefined) throw new Error(`Give package managers out of ${managers.join(", ")}, or styles out of ${styles.join(", ")}, got ${unknown}.`);

const root = mkdtempSync(join(tmpdir(), "stato-starters-"));
const pack = (folder: string): string => join(root, (JSON.parse(run(folder, `npm pack --json --pack-destination "${root}"`)) as [{ filename: string }])[0].filename).replaceAll("\\", "/");

try {
  const statosphere = pack(repoRoot);
  writeFileSync(join(root, "package.json"), "{}");
  run(root, `npm install "${pack(join(repoRoot, "create-stato-site"))}"`);

  for (const manager of asked.length === 0 ? (["npm"] as const) : (asked as Manager[])) {
    const sites = manager === "npm" ? starters.flatMap((starter) => chosen.map((style) => ({ starter, style }))) : [{ starter: "store", style: "tailwind" }];
    for (const { starter, style } of sites) {
      const name = `${manager}-${starter}-${style}`;
      const site = join(root, name);
      run(root, `npx --no-install create-stato-site ${name} --starter ${starter} --style ${style} --tests --pm ${manager} --no-install`);
      const file = join(site, "package.json");
      const manifest = JSON.parse(readFileSync(file, "utf8")) as { dependencies: Record<string, string> };
      manifest.dependencies.statosphere = `file:${statosphere}`;
      writeFileSync(file, JSON.stringify(manifest));
      run(site, `${manager} install`);
      run(site, `${manager} run check`);
      const passed = /^(?:ℹ|#) pass (\d+)$/m.exec(run(site, `${manager} run test`))?.[1];
      assert.ok(Number(passed) > 0, `${name} ran no test`);
      console.log(`${name}: ${passed} tests pass.`);
    }
  }
} finally {
  rmSync(root, { recursive: true, force: true, maxRetries: 5 });
}
