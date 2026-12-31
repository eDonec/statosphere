import { existsSync } from "node:fs";
import { parseArgs } from "node:util";
import type { HostFile } from "../build/host-files.ts";

export interface Flags {
  config?: string;
  port?: number;
  host?: string;
  report?: "json";
  level?: 0 | 1 | 2;
  sourcemap?: boolean;
  emit?: readonly HostFile[];
  watch?: boolean;
  verbose?: boolean;
  width?: number;
}

const emits: Readonly<Record<HostFile, true>> = { headers: true, redirects: true };

export interface CommandLine {
  command: string | undefined;
  positionals: string[];
  flags: Flags;
}

function hasCode(error: unknown, code: string): boolean {
  return error instanceof Error && "code" in error && error.code === code;
}

function port(value: string): number {
  const n = Number(value);
  if (!/^\d+$/.test(value) || n > 65535) throw new Error(`--port must be a whole number from 0 to 65535, got "${value}".`);
  return n;
}

function width(value: string): number {
  const n = Number(value);
  if (!/^\d+$/.test(value) || n < 200 || n > 10_000) throw new Error(`--width must be a whole number of pixels from 200 to 10000, got "${value}".`);
  return n;
}

function level(value: string): 0 | 1 | 2 {
  if (value === "0" || value === "1" || value === "2") return Number(value) as 0 | 1 | 2;
  throw new Error(`--level must be 0, 1 or 2, got "${value}".`);
}

function emitted(value: string): HostFile[] {
  const names = value.split(",").map((name) => name.trim());
  const unknown = names.find((name) => !Object.hasOwn(emits, name));
  if (unknown !== undefined) throw new Error(`--emit takes headers, redirects or both separated by a comma, got "${unknown}".`);
  return names as HostFile[];
}

export const isVisitsFile = (name: string): boolean => /\.(?:ts|mts|js|mjs)$/.test(name) && (!name.startsWith("/") || existsSync(name));

export function parseCommandLine(argv: readonly string[]): CommandLine {
  let parsed: ReturnType<typeof parse>;
  try {
    parsed = parse(argv);
  } catch (error) {
    if (hasCode(error, "ERR_PARSE_ARGS_UNKNOWN_OPTION")) {
      const flag = error instanceof Error ? /'([^']+)'/.exec(error.message)?.[1] : undefined;
      throw new Error(`Unknown flag "${flag ?? "?"}". Flags: --config, --port, --host, --report json, --level, --sourcemap, --emit, --watch, --verbose, --width.`);
    }
    if (hasCode(error, "ERR_PARSE_ARGS_INVALID_OPTION_VALUE") && error instanceof Error) {
      const flag = /--[a-z]+/.exec(error.message)?.[0] ?? "A flag";
      throw new Error(`${flag} needs a value.`);
    }
    throw error;
  }
  const { values, positionals } = parsed;
  const flags: Flags = {};
  if (values.config !== undefined) flags.config = values.config;
  if (values.port !== undefined) flags.port = port(values.port);
  if (values.host !== undefined) flags.host = values.host;
  if (values.report !== undefined) {
    if (values.report !== "json") throw new Error(`--report accepts only json, got "${values.report}".`);
    flags.report = "json";
  }
  if (values.level !== undefined) flags.level = level(values.level);
  if (values.sourcemap !== undefined) flags.sourcemap = values.sourcemap;
  if (values.watch !== undefined) flags.watch = values.watch;
  if (values.verbose !== undefined) flags.verbose = values.verbose;
  if (values.width !== undefined) flags.width = width(values.width);
  if (values.emit !== undefined) flags.emit = emitted(values.emit);
  const [command, ...rest] = positionals;
  return { command, positionals: rest, flags };
}

function parse(argv: readonly string[]) {
  return parseArgs({
    args: [...argv],
    strict: true,
    allowPositionals: true,
    options: {
      config: { type: "string" },
      port: { type: "string" },
      host: { type: "string" },
      report: { type: "string" },
      level: { type: "string" },
      sourcemap: { type: "boolean" },
      emit: { type: "string" },
      watch: { type: "boolean" },
      verbose: { type: "boolean" },
      width: { type: "string" },
    },
  });
}
