import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import type { BuildFailure } from "esbuild";
import { build as runBuild } from "../../build/index.ts";
import { jsonReport, textReport } from "../../build/report.ts";
import { type Diagnostic, format } from "../../compiler/diagnostics/index.ts";
import { syntaxErrorSource } from "../../compiler/plugin.ts";
import type { Flags } from "../args.ts";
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
  if (!Array.isArray(messages) || !messages.every(({ pluginName, location }) => location !== null && (pluginName === syntaxErrorSource || pluginName === ""))) return [];
  return messages.flatMap(({ text, location: at }) => (at === null ? [] : [`${at.file}:${at.line}:${at.column + 1}\n\n  ${at.line} | ${at.lineText}\n\n${text}`]));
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

export function projectOf(cwd: string, config: string | undefined): { root: string; configPath?: string } {
  if (config === undefined) return { root: resolve(cwd) };
  const configPath = resolve(cwd, config);
  return { root: dirname(configPath), configPath };
}

export async function build(cwd: string, flags: Flags, io: Io): Promise<number> {
  const { root, configPath } = projectOf(cwd, flags.config);
  let result: Awaited<ReturnType<typeof runBuild>>;
  try {
    result = await runBuild({
      root,
      ...(configPath === undefined ? {} : { configPath }),
      ...(flags.sourcemap === undefined ? {} : { sourceMaps: flags.sourcemap }),
      ...(flags.emit === undefined ? {} : { emit: flags.emit }),
    });
  } catch (error) {
    io.err(describeError(error));
    return 1;
  }
  for (const diagnostic of result.diagnostics) io.err(format(diagnostic, sourceOf(root, diagnostic.file)));
  if (!result.ok) {
    const errors = result.diagnostics.filter((d) => d.severity === "error").length;
    io.err(`The build failed with ${errors} ${errors === 1 ? "error" : "errors"}; nothing was written.`);
    return 1;
  }
  if (flags.report === "json") io.out(jsonReport(result.report));
  else io.err(textReport(result.report));
  return 0;
}
