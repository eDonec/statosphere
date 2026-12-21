#!/usr/bin/env node
import { realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { parseCommandLine } from "./args.ts";
import { build } from "./commands/build.ts";
import { check } from "./commands/check.ts";
import { dev } from "./commands/dev.ts";
import { preview } from "./commands/preview.ts";

export interface Io {
  out(line: string): void;
  err(line: string): void;
}

const processIo: Io = {
  out: (line) => process.stdout.write(`${line}\n`),
  err: (line) => process.stderr.write(`${line}\n`),
};

const later: Readonly<Record<string, string>> = {
  explain: "M3",
};

const names = ["dev", "build", "preview", "check", "explain"].join(", ");

export async function main(argv: readonly string[], io: Io = processIo): Promise<number> {
  try {
    const { command, flags } = parseCommandLine(argv);
    if (command === undefined) {
      io.err(`Usage: stato <command> [flags]. Commands: ${names}.`);
      return 1;
    }
    if (command === "dev") return await dev(process.cwd(), flags, io);
    if (command === "build") return await build(process.cwd(), flags, io);
    if (command === "check") return await check(process.cwd(), flags, io);
    if (command === "preview") return await preview(process.cwd(), flags, io);
    const milestone = Object.hasOwn(later, command) ? later[command] : undefined;
    if (milestone === undefined) {
      io.err(`Unknown command "${command}". Commands: ${names}.`);
      return 1;
    }
    io.err(`stato ${command} arrives in ${milestone}.`);
    return 1;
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
