import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import type { ResolvedConfig } from "./define.ts";
import { checkFolders, validateConfig } from "./validate.ts";

export const configFileName = "stato.config.ts";

let loads = 0;

async function bundle(file: string, root: string): Promise<string> {
  try {
    const result = await build({
      entryPoints: [file],
      absWorkingDir: root,
      bundle: true,
      packages: "external",
      platform: "node",
      format: "esm",
      target: "node22",
      write: false,
      logLevel: "silent",
    });
    const output = result.outputFiles[0];
    if (output === undefined) throw new Error("esbuild wrote no output");
    return output.text;
  } catch (error) {
    throw new Error(`${file} could not be bundled: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export async function loadConfig(root: string, configPath?: string): Promise<ResolvedConfig> {
  const file = resolve(root, configPath ?? configFileName);
  if (!existsSync(file)) throw new Error(`No config file at ${file}. Create ${configFileName} with a default export.`);
  const code = await bundle(file, root);
  const hash = createHash("sha256").update(code).digest("hex").slice(0, 16);
  loads += 1;
  const cache = join(resolve(root), "node_modules", ".cache", "statosphere");
  const bundled = join(cache, `config-${hash}-${process.pid}-${loads}.mjs`);
  await mkdir(cache, { recursive: true });
  await writeFile(bundled, code);
  let module: { default?: unknown };
  try {
    module = await import(pathToFileURL(bundled).href);
  } finally {
    await rm(bundled, { force: true });
  }
  if (module.default === undefined) throw new Error(`${file} has no default export. Write export default defineConfig({ ... }).`);
  try {
    const config = validateConfig(module.default);
    checkFolders(config, resolve(root), file);
    return config;
  } catch (error) {
    throw new Error(`${file}: ${error instanceof Error ? error.message : String(error)}`);
  }
}
