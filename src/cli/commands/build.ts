import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, join, resolve } from "node:path";
import type { BuildFailure } from "esbuild";
import { build as runBuild } from "../../build/index.ts";
import { jsonReport, textReport } from "../../build/report.ts";
import { type Diagnostic, format } from "../../compiler/diagnostics/index.ts";
import { realPath } from "../../real-path.ts";
import { configErrorSource, locatedText, importErrorSource, syntaxErrorSource } from "../../compiler/plugin.ts";
import type { ResolvedConfig } from "../../config/define.ts";
import { configFileName, loadConfig } from "../../config/load.ts";
import { watchedName, watchFolders } from "../../dev/watch.ts";
import type { Flags } from "../args.ts";
import { isColoured, liveOutput, lookOf, shortWarnings, summary } from "../build-output.ts";
import { interrupted } from "../interrupted.ts";
import type { Io } from "../main.ts";

export function sourceOf(root: string, file: string): string {
  try {
    return readFileSync(join(root, file), "utf8");
  } catch {
    return "";
  }
}

export function printed(root: string, diagnostics: readonly Diagnostic[]): string {
  return diagnostics.map((diagnostic) => format(diagnostic, sourceOf(root, diagnostic.file))).join("\n");
}

export function isSyntaxError(error: unknown): boolean {
  const messages = (error as Partial<BuildFailure> | null)?.errors;
  return Array.isArray(messages) && messages.length > 0 && messages.every(({ pluginName }) => pluginName === syntaxErrorSource);
}

export function locatedErrorsOf(error: unknown): string[] {
  const messages = (error as Partial<BuildFailure> | null)?.errors;
  if (!Array.isArray(messages) || !messages.every(({ pluginName, location }) => location !== null && [syntaxErrorSource, configErrorSource, importErrorSource, ""].includes(pluginName))) return [];
  return [...new Set(messages.flatMap(({ text, location: at }) => (at === null ? [] : [locatedText(at, text)])))];
}

const packageFolder = join(import.meta.dirname, "..", "..");
const isToolFrame = (line: string): boolean =>
  !/:\d+:\d+\)?$/.test(line) || /\bnode:|\bnode_modules[\\/]esbuild[\\/]/.test(line) || line.replaceAll("\\", "/").includes(packageFolder.replaceAll("\\", "/"));

function describeError(error: unknown): string {
  const located = locatedErrorsOf(error);
  if (located.length > 0) return located.join("\n\n");
  if (!(error instanceof Error)) return String(error);
  const stack = error.stack ?? "";
  const isMessage = /^Error\b/.test(stack);
  const frames = stack.split("\n").filter((line) => /^\s+at /.test(line) && !(isMessage && isToolFrame(line)));
  return [error.message, ...frames].join("\n");
}

// TypeScript names the files of a package by their real path.
export function projectOf(cwd: string, config: string | undefined): { root: string; configPath?: string } {
  if (config === undefined) return { root: realPath(resolve(cwd)) };
  const configPath = resolve(cwd, config);
  const root = realPath(dirname(configPath));
  return { root, configPath: join(root, basename(configPath)) };
}

export function requireInstall(root: string, configPath = join(root, configFileName)): void {
  // With no config this is the wrong folder, which the config loader says.
  if (!existsSync(configPath)) return;
  try {
    createRequire(join(root, "package.json")).resolve("statosphere");
  } catch {
    throw new Error(`The package statosphere is not installed in ${root}. Run npm install there.`);
  }
}

function placeText(file: string, source: string, start: number): string {
  const before = source.slice(0, start).split("\n");
  return `${file}:${before.length}:${(before.at(-1) ?? "").length + 1}`;
}

interface Ran {
  ok: boolean;
  packages: readonly string[] | undefined;
}

async function runOnce(root: string, configPath: string | undefined, flags: Flags, io: Io): Promise<Ran> {
  let result: Awaited<ReturnType<typeof runBuild>>;
  const start = performance.now();
  const look = lookOf(io.terminal !== undefined && isColoured(io.terminal));
  const output = io.terminal !== undefined ? liveOutput(io.terminal, look) : undefined;
  try {
    result = await runBuild({
      root,
      ...(configPath === undefined ? {} : { configPath }),
      ...(flags.sourcemap === undefined ? {} : { sourceMaps: flags.sourcemap }),
      ...(flags.emit === undefined ? {} : { emit: flags.emit }),
      ...(output === undefined ? {} : { progress: output.progress }),
    });
    output?.end(result.ok);
  } catch (error) {
    output?.end(false);
    io.err(describeError(error));
    return { ok: false, packages: undefined };
  }
  const { ok, diagnostics, report, packages } = result;
  const warnings = diagnostics.filter(({ severity }) => severity !== "error");
  const short = flags.verbose === true || flags.report === "json" ? undefined : shortWarnings(warnings, ({ file, start, written }) => placeText(file, written?.source ?? sourceOf(root, file), start), look);
  if (short !== undefined) io.err(short);
  for (const diagnostic of short === undefined ? diagnostics : diagnostics.filter(({ severity }) => severity === "error")) io.err(format(diagnostic, sourceOf(root, diagnostic.file)));
  if (!ok) {
    const errors = diagnostics.filter((d) => d.severity === "error").length;
    io.err(`The build failed with ${errors} ${errors === 1 ? "error" : "errors"}; nothing was written.`);
  } else if (flags.report === "json") io.out(jsonReport(report));
  else if (flags.verbose === true) io.err(textReport(report));
  else io.err(summary(report, { ms: performance.now() - start, outDir: result.outDir ?? "", warnings: warnings.length }, look));
  return { ok, packages };
}

export function refuseLibrary(config: ResolvedConfig | undefined, command: string): void {
  if (config?.library !== undefined) throw new Error(`stato ${command} serves the pages of a site, and this config builds a library. Use stato build --watch, and look at its components in the program that renders them.`);
}

async function watchLibrary(root: string, configPath: string | undefined, flags: Flags, io: Io, stopped: () => Promise<void>): Promise<number> {
  const { library, outDir } = await loadConfig(root, configPath);
  if (library === undefined) throw new Error("--watch builds a library again after an edit, and this config builds a site. For a site there is stato dev.");
  let folder = outDir;
  let building: Promise<void> | undefined;
  let again: string | undefined;
  let beside: readonly string[] = [];
  const watcher = watchFolders({
    root,
    outDir: () => folder,
    onChange: (changes) => request(watchedName(root, changes)),
    onError: (error) => io.err(`Watching files failed: ${error.message}`),
  });
  const buildAll = async (): Promise<void> => {
    while (again !== undefined) {
      const what = again;
      again = undefined;
      const start = performance.now();
      folder = await loadConfig(root, configPath).then((config) => config.outDir, () => folder);
      const { ok, packages } = await runOnce(root, configPath, flags, io);
      beside = ok ? (packages ?? []) : [...new Set([...beside, ...(packages ?? [])])];
      watcher.beside(beside);
      if (ok) io.err(`${what === "" ? "Built" : `Built after ${what}`} in ${Math.round(performance.now() - start)} ms. Watching for edits; press Ctrl+C to stop.`);
      else io.err("Watching for edits; press Ctrl+C to stop.");
    }
    building = undefined;
  };
  const request = (what: string): void => {
    again = what;
    building ??= buildAll();
  };
  request("");
  await stopped();
  watcher.close();
  again = undefined;
  await building;
  return 0;
}

export async function build(cwd: string, flags: Flags, io: Io, stopped = interrupted): Promise<number> {
  const { root, configPath } = projectOf(cwd, flags.config);
  requireInstall(root, configPath);
  if (flags.watch === true) return watchLibrary(root, configPath, flags, io, stopped);
  return (await runOnce(root, configPath, flags, io)).ok ? 0 : 1;
}
