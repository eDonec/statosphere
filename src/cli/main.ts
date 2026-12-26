#!/usr/bin/env node
import { readFileSync, realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { type Flags, parseCommandLine } from "./args.ts";
import { build } from "./commands/build.ts";
import { check } from "./commands/check.ts";
import { dev } from "./commands/dev.ts";
import { explain } from "./commands/explain.ts";
import { preview } from "./commands/preview.ts";

export interface Io {
  out(line: string): void;
  err(line: string): void;
}

const processIo: Io = {
  out: (line) => process.stdout.write(`${line}\n`),
  err: (line) => process.stderr.write(`${line}\n`),
};

interface Command {
  does: string;
  flags: readonly (keyof Flags)[];
}

const commands = {
  dev: { does: "serve the site for development and apply each edit", flags: ["config", "port", "host"] },
  build: { does: "write the site or the library to its output folder", flags: ["config", "report", "sourcemap", "emit", "watch"] },
  preview: { does: "serve the output folder", flags: ["config", "port", "host", "level"] },
  check: { does: "report type errors and compiler errors, and write nothing", flags: ["config"] },
  explain: { does: "print what one component compiles to", flags: ["config"] },
} as const satisfies Record<string, Command>;

const names = Object.keys(commands).join(", ");

const isCommand = (name: string): name is keyof typeof commands => Object.hasOwn(commands, name);

const flagList = (flags: readonly string[]): string => {
  const shown = flags.map((flag) => `--${flag}`);
  return shown.length === 1 ? `${shown[0]}` : `${shown.slice(0, -1).join(", ")} and ${shown.at(-1)}`;
};

function help(): string {
  const lines = Object.entries(commands).map(([name, { does, flags }]) => `  ${`stato ${name}${name === "explain" ? " <name>" : ""}`.padEnd(22)}${does} (${flagList(flags)})`);
  return ["Usage: stato <command> [flags]", "", ...lines].join("\n");
}

function version(): string {
  return (JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as { version: string }).version;
}

function refusal(command: keyof typeof commands, positionals: readonly string[], flags: Flags): string | undefined {
  const allowed: readonly string[] = commands[command].flags;
  const extra = Object.keys(flags).find((flag) => !allowed.includes(flag));
  if (extra !== undefined) return `stato ${command} takes ${flagList(allowed)} and no other flag, got --${extra}.`;
  if (command !== "explain" && positionals.length > 0) return `stato ${command} takes flags only, got "${positionals[0]}".`;
  return undefined;
}

export async function main(argv: readonly string[], io: Io = processIo): Promise<number> {
  try {
    if (argv.includes("--help") || argv[0] === "--version") {
      io.out(argv.includes("--help") ? help() : version());
      return 0;
    }
    const { command, positionals, flags } = parseCommandLine(argv);
    if (command === undefined) {
      io.err(`Usage: stato <command> [flags]. Commands: ${names}.`);
      return 1;
    }
    if (!isCommand(command)) {
      io.err(`Unknown command "${command}". Commands: ${names}.`);
      return 1;
    }
    const refused = refusal(command, positionals, flags);
    if (refused !== undefined) {
      io.err(refused);
      return 1;
    }
    if (command === "dev") return await dev(process.cwd(), flags, io);
    if (command === "build") return await build(process.cwd(), flags, io);
    if (command === "check") return await check(process.cwd(), flags, io);
    if (command === "preview") return await preview(process.cwd(), flags, io);
    return await explain(process.cwd(), positionals, flags, io);
  } catch (error) {
    io.err(error instanceof Error ? error.message : String(error));
    return 1;
  }
}

function isEntry(): boolean {
  const script = process.argv[1];
  if (script === undefined) return false;
  try {
    return pathToFileURL(realpathSync(script)).href === import.meta.url;
  } catch {
    return false;
  }
}

if (isEntry()) process.exitCode = await main(process.argv.slice(2));
