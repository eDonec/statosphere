#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import { relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import { ask, Cancelled, choose, type Option } from "./prompt.ts";
import { type Choices, type Manager, managers, nameOf, runs, type Starter, type Style, starters, styles, writeSite } from "./site.ts";

const help = `Usage: create-stato-site [folder] [flags]

  --starter <name>    ${starters.join(", ")}
  --style <name>      ${styles.join(", ")}
  --tests, --no-tests set up tests, or do not
  --pm <name>         ${managers.join(", ")}
  --no-install        write the files and install nothing
  --yes               ask nothing and take the first answer to each question`;

const starterOptions: Option<Starter>[] = [
  { value: "static", label: "Static", hint: "One page of plain HTML, no script" },
  { value: "interactive", label: "Interactive", hint: "The same page with a counter, a converter and a search" },
  { value: "routes", label: "Routes", hint: "Several pages, and one page for each note" },
  { value: "store", label: "Store", hint: "Routes, and notes the visitor can save" },
];

const styleOptions: Option<Style>[] = [
  { value: "css", label: "CSS", hint: "Plain CSS files" },
  { value: "tailwind", label: "Tailwind CSS", hint: "Version 4, already set up" },
];

const testOptions: Option<boolean>[] = [
  { value: true, label: "Yes", hint: "Every component and every page" },
  { value: false, label: "No" },
];

class Refused extends Error {}

function folderProblem(folder: string): string | undefined {
  if (folder.trim() === "") return "Give the folder a name.";
  const path = resolve(folder);
  if (!existsSync(path)) return undefined;
  if (!statSync(path).isDirectory()) return `${folder} is a file. Choose another folder.`;
  return readdirSync(path).some((name) => name !== ".git") ? `The folder ${folder} is not empty. Choose another.` : undefined;
}

function oneOf<T extends string>(flag: string, value: string | undefined, allowed: readonly T[]): T | undefined {
  if (value === undefined) return undefined;
  const found = allowed.find((name) => name === value);
  if (found === undefined) throw new Refused(`--${flag} takes ${allowed.join(", ")}, got "${value}".`);
  return found;
}

const startedWith = (): Manager => managers.find((name) => process.env.npm_config_user_agent?.startsWith(`${name}/`)) ?? "npm";

function read(argv: readonly string[]) {
  try {
    return parseArgs({
      args: [...argv],
      allowPositionals: true,
      allowNegative: true,
      options: {
        starter: { type: "string" },
        style: { type: "string" },
        tests: { type: "boolean" },
        pm: { type: "string" },
        install: { type: "boolean", default: true },
        yes: { type: "boolean", short: "y", default: false },
        help: { type: "boolean", short: "h", default: false },
      },
    });
  } catch (error) {
    throw new Refused((error as Error).message);
  }
}

async function run(argv: readonly string[]): Promise<number> {
  const [major = 0, minor = 0] = process.versions.node.split(".").map(Number);
  if (major < 22 || (major === 22 && minor < 18)) throw new Refused(`StatoSphere needs Node 22.18 or later, and this is ${process.versions.node}.`);
  const { values, positionals } = read(argv);
  if (values.help) {
    console.log(help);
    return 0;
  }
  if (positionals.length > 1) throw new Refused(`Give one folder, got ${positionals.length}.`);
  const starter = oneOf("starter", values.starter, starters);
  const style = oneOf("style", values.style, styles);
  const manager = oneOf("pm", values.pm, managers);
  const wrong = positionals[0] === undefined ? undefined : folderProblem(positionals[0]);
  if (wrong !== undefined) throw new Refused(wrong);
  const asks = !values.yes;
  if (asks && !(process.stdin.isTTY && process.stdout.isTTY) && [positionals[0], starter, style, values.tests, manager].includes(undefined)) {
    throw new Refused("There is no terminal to ask in. Add --yes, or give the folder and every choice as flags. --help lists them.");
  }

  const pickOne = <T>(given: T | undefined, question: string, options: readonly Option<T>[], initial: T): T | Promise<T> => given ?? (asks ? choose(process, question, options, initial) : initial);
  const folder = positionals[0] ?? (asks ? await ask(process, "Where should the site go?", "my-site", folderProblem) : "my-site");
  const taken = folderProblem(folder);
  if (taken !== undefined) throw new Refused(taken);
  const root = resolve(folder);
  const choices: Choices = {
    name: nameOf(root),
    starter: await pickOne(starter, "Where do you want to start?", starterOptions, "static"),
    style: await pickOne(style, "How do you want to style it?", styleOptions, "css"),
    tests: await pickOne(values.tests, "Do you want tests set up?", testOptions, true),
    manager: await pickOne(manager, "Which package manager?", managers.map((name) => ({ value: name, label: name })), startedWith()),
  };

  try {
    writeSite(root, choices);
  } catch (error) {
    throw new Refused(`The site could not be written to ${root}: ${(error as Error).message}`);
  }
  console.log(`\nThe site is in ${root}`);
  const install = `${choices.manager} install`;
  let installed = false;
  if (values.install) {
    console.log(`Running ${install}\n`);
    installed = spawnSync(install, { cwd: root, stdio: "inherit", shell: true }).status === 0;
    if (!installed) console.error(`\n${install} failed. The files are in place, so you can run it again yourself.`);
  }
  const path = relative(process.cwd(), root);
  const steps = [...(path === "" ? [] : [`cd ${/\s/.test(path) ? `"${path}"` : path}`]), ...(installed ? [] : [install]), runs(choices.manager, "dev")];
  console.log(`\nNext:\n${steps.map((step) => `  ${step}`).join("\n")}\n`);
  return values.install && !installed ? 1 : 0;
}

try {
  process.exitCode = await run(process.argv.slice(2));
} catch (error) {
  if (error instanceof Cancelled) console.log("\nStopped. Nothing was written.");
  else if (error instanceof Refused) console.error(error.message);
  else throw error;
  process.exitCode = 1;
}
