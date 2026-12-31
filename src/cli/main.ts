#!/usr/bin/env node
import { readFileSync, realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { type Flags, parseCommandLine } from "./args.ts";
import type { Terminal } from "./build-output.ts";

export interface Io {
  out(line: string): void;
  err(line: string): void;
  terminal?: Terminal | undefined;
}

const processIo: Io = {
  out: (line) => process.stdout.write(`${line}\n`),
  err: (line) => process.stderr.write(`${line}\n`),
  terminal: process.stderr.isTTY && process.env.TERM !== "dumb" ? process.stderr : undefined,
};

interface Command {
  does: string;
  flags: readonly (keyof Flags)[];
  takes?: string;
}

const commands = {
  dev: { does: "serve the site for development and apply each edit", flags: ["config", "port", "host"] },
  build: { does: "write the site or the library to its output folder", flags: ["config", "report", "sourcemap", "emit", "watch", "verbose"] },
  preview: { does: "serve the output folder", flags: ["config", "port", "host", "level"] },
  look: { does: "open built pages in a browser and report what goes wrong, or run a file of visits that click and type", flags: ["config", "report", "width"], takes: " [path|file]" },
  check: { does: "report type errors and compiler errors, and write nothing", flags: ["config", "report"] },
  guide: { does: "print the documentation of this version, or of an error code", flags: [], takes: " [topic]" },
  explain: { does: "print what one component compiles to", flags: ["config"], takes: " <name>" },
} as const satisfies Record<string, Command>;

const names = Object.keys(commands).join(", ");

const isCommand = (name: string): name is keyof typeof commands => Object.hasOwn(commands, name);

const flagList = (flags: readonly string[]): string => {
  const shown = flags.map((flag) => `--${flag}`);
  return shown.length === 1 ? `${shown[0]}` : `${shown.slice(0, -1).join(", ")} and ${shown.at(-1)}`;
};

function help(): string {
  const lines = Object.entries<Command>(commands).map(([name, { does, flags, takes = "" }]) => `  ${`stato ${name}${takes}`.padEnd(23)}${does}${flags.length === 0 ? "" : ` (${flagList(flags)})`}`);
  return ["Usage: stato <command> [flags]", "", ...lines, "", "Run `stato guide` before you write a site: it prints how StatoSphere works, with no network."].join("\n");
}

function version(): string {
  return (JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as { version: string }).version;
}

function refusal(command: keyof typeof commands, positionals: readonly string[], flags: Flags): string | undefined {
  const allowed: readonly string[] = commands[command].flags;
  const extra = Object.keys(flags).find((flag) => !allowed.includes(flag));
  if (extra !== undefined) return `stato ${command} takes ${allowed.length === 0 ? "no flags" : `${flagList(allowed)} and no other flag`}, got --${extra}.`;
  if (!("takes" in commands[command]) && positionals.length > 0) return `stato ${command} takes flags only, got "${positionals[0]}".`;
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
    if (command === "guide") return await (await import("./commands/guide.ts")).guide(positionals, io);
    if (command === "dev") return await (await import("./commands/dev.ts")).dev(process.cwd(), flags, io);
    if (command === "build") return await (await import("./commands/build.ts")).build(process.cwd(), flags, io);
    if (command === "check") return await (await import("./commands/check.ts")).check(process.cwd(), flags, io);
    if (command === "preview") return await (await import("./commands/preview.ts")).preview(process.cwd(), flags, io);
    if (command === "look") return await (await import("./commands/look.ts")).look(process.cwd(), positionals, flags, io);
    return await (await import("./commands/explain.ts")).explain(process.cwd(), positionals, flags, io);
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
