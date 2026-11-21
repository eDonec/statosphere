#!/usr/bin/env node
import { realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { parseCommandLine } from "./args.ts";

export interface Io {
  out(line: string): void;
  err(line: string): void;
}

const processIo: Io = {
  out: (line) => process.stdout.write(`${line}\n`),
  err: (line) => process.stderr.write(`${line}\n`),
};

const commands: Readonly<Record<string, string>> = {
  dev: "M2",
  build: "M0 task 11",
  preview: "M0 task 11",
  check: "M1",
  explain: "M3",
};

export async function main(argv: readonly string[], io: Io = processIo): Promise<number> {
  try {
    const { command } = parseCommandLine(argv);
    if (command === undefined) {
      io.err(`Usage: stato <command> [flags]. Commands: ${Object.keys(commands).join(", ")}.`);
      return 1;
    }
    const milestone = Object.hasOwn(commands, command) ? commands[command] : undefined;
    if (milestone === undefined) {
      io.err(`Unknown command "${command}". Commands: ${Object.keys(commands).join(", ")}.`);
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
