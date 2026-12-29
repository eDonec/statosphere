import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import { PassThrough } from "node:stream";
import { after, before, describe, test } from "node:test";
import { ask, Cancelled, choose, type Terminal } from "../create-stato-site/src/prompt.ts";
import { type Choices, managers, packageName, runs, siteFiles, starters, styles } from "../create-stato-site/src/site.ts";
import { listFiles } from "../src/build/write.ts";
import { removeSite, repoRoot, writeSite } from "./helpers/site.ts";

const versionIn = (path: string): string => (JSON.parse(readFileSync(join(repoRoot, path), "utf8")) as { version: string }).version;

const choices = (given: Partial<Choices>): Choices => ({ name: "fern-lane", starter: "store", style: "css", tests: true, manager: "npm", ...given });

const every = starters.flatMap((starter) => styles.flatMap((style) => [true, false].map((tests) => choices({ starter, style, tests }))));

const manifestOf = (files: ReadonlyMap<string, string>) => JSON.parse(files.get("package.json") ?? "") as { scripts: Record<string, string>; dependencies: Record<string, string>; devDependencies?: Record<string, string> };

describe("the files of a new site", () => {
  for (const choice of every) {
    const { starter, style, tests } = choice;
    test(`${starter} with ${style} ${tests ? "and" : "without"} tests has what it names and nothing else`, () => {
      const files = siteFiles(choice);
      const paths = [...files.keys()];
      const { scripts, devDependencies = {} } = manifestOf(files);
      for (const [path, text] of files) {
        assert.doesNotMatch(text, /__[A-Z]+__/, path);
        for (const [, sheet = ""] of text.matchAll(/^import "\.\/([\w-]+\.css)";$/gm)) assert.ok(files.has(`${path.slice(0, path.lastIndexOf("/"))}/${sheet}`), `${path} imports ${sheet}`);
      }
      assert.deepEqual(JSON.parse(files.get("tsconfig.json") ?? "").compilerOptions.paths, { "@/*": ["./src/*"] });
      assert.equal("test" in scripts, tests);
      assert.equal(paths.some((path) => /test/.test(path)), tests);
      assert.equal("tailwindcss" in devDependencies, style === "tailwind");
      if (style === "tailwind") assert.deepEqual(paths.filter((path) => path.endsWith(".css")), ["src/styles.css"]);
    });
  }

  test("each starter holds every page and component of the one before it", () => {
    const sources = starters.map((starter) => [...siteFiles(choices({ starter })).keys()].filter((path) => path !== "src/guides.ts" && !path.startsWith("src/components/card.")));
    for (const [index, paths] of sources.entries()) assert.deepEqual((sources[index - 1] ?? []).filter((path) => !paths.includes(path)), []);
  });

  test("plain CSS and Tailwind CSS have the same colours", () => {
    const [plain, tailwind] = styles.map((style) => [...(siteFiles(choices({ style })).get("src/styles.css") ?? "").matchAll(/^ +--(?:color-)?([\w-]+): (#\w+);$/gm)].map(([, name, value]) => `${name} ${value}`));
    assert.ok(plain?.includes("live #ffd21f"));
    assert.deepEqual(tailwind, plain);
  });

  test("every component has a test that renders it", () => {
    const files = siteFiles(choices({}));
    const tests = [...files].filter(([path]) => path.endsWith(".test.tsx")).map(([, text]) => text).join("\n");
    const names = [...files].filter(([path]) => /^src\/components\/[\w-]+(?<!\.test)\.tsx$/.test(path)).flatMap(([, text]) => [...text.matchAll(/^export function (\w+)/gm)].map(([, name = ""]) => name));
    assert.ok(names.length >= 7);
    assert.deepEqual(names.filter((name) => !tests.includes(`render(<${name} `)), []);
  });

  test("the commands in the readme are those of the package manager", () => {
    const dev = managers.map((manager) => /`([^`]+ dev)`/.exec(siteFiles(choices({ manager })).get("README.md") ?? "")?.[1]);
    assert.deepEqual(dev, ["npm run dev", "pnpm dev", "yarn dev", "bun run dev"]);
  });

  test("AGENTS.md is three lines whose commands exist in the site, and CLAUDE.md includes it", () => {
    const exec = { npm: "npx", pnpm: "pnpm exec", yarn: "yarn", bun: "bunx" };
    for (const manager of managers) {
      for (const tests of [true, false]) {
        const files = siteFiles(choices({ manager, tests }));
        const text = files.get("AGENTS.md") ?? "";
        const { scripts } = manifestOf(files);
        const named = [...text.matchAll(/`([^`]+)`/g)].map(([, command]) => command);
        assert.equal(text.trimEnd().split("\n").length, 3);
        assert.match(text, /not React/);
        assert.deepEqual(named, [
          `${exec[manager]} statosphere guide`,
          `${exec[manager]} statosphere guide <topic or code>`,
          runs(manager, "check"),
          ...(tests ? [runs(manager, "test")] : []),
        ]);
        assert.ok("check" in scripts);
        assert.equal(files.get("CLAUDE.md"), "@AGENTS.md\n");
      }
    }
  });

  test("a folder name becomes a name npm accepts", () => {
    assert.deepEqual(["My Site", "a_b.c", "...", "../x", "Été"].map(packageName), ["my-site", "a-b-c", "stato-site", "x", "ete"]);
  });

  test("the command and the sites it makes have the version of the package", () => {
    const version = versionIn("package.json");
    assert.equal(versionIn("create-stato-site/package.json"), version);
    assert.equal(manifestOf(siteFiles(choices({}))).dependencies.statosphere, `^${version}`);
  });
});

for (const starter of starters) {
  test(`the starter ${starter} passes stato check and builds, with an import from "@/"`, () => {
    const name = `create-${starter}`;
    const alias = { "src/lib/word.css": ".found { color: red; }\n", "src/lib/word.ts": 'export const word: "found" = "found";\n', "src/pages/alias.tsx": 'import { word } from "@/lib/word";\nimport "@/lib/word.css";\nexport default function Alias() {\n  const found: "found" = word;\n  return <p>{found}</p>;\n}\n' };
    const root = writeSite(name, { ...Object.fromEntries(siteFiles(choices({ starter, tests: false }))), ...alias });
    try {
      for (const command of ["check", "build"]) {
        const run = spawnSync(process.execPath, [join(repoRoot, "dist", "cli", "main.js"), command], { cwd: root, encoding: "utf8" });
        assert.equal(run.status, 0, run.stdout + run.stderr);
        assert.doesNotMatch(run.stderr, /SS\d{4}/);
      }
      assert.equal(/<script/.test(readFileSync(join(root, "dist", "index.html"), "utf8")), starter !== "static");
      assert.match(readFileSync(join(root, "dist", "alias", "index.html"), "utf8"), /<p>found<\/p>/);
      const styles = [...readFileSync(join(root, "dist", "alias", "index.html"), "utf8").matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map(([, path = ""]) => readFileSync(join(root, "dist", path), "utf8"));
      assert.match(styles.join(), /\.found\b/);
    } finally {
      removeSite(name);
    }
  });
}

describe("the command", () => {
  const work = join(repoRoot, ".tmp", "create-command");
  const run = (...args: string[]) => spawnSync(process.execPath, [join(repoRoot, "create-stato-site", "dist", "main.js"), ...args], { cwd: work, encoding: "utf8", input: "", env: { ...process.env, npm_config_user_agent: "pnpm/12.0.0 node/v24" } });

  before(() => mkdirSync(work, { recursive: true }));
  after(() => rmSync(work, { recursive: true, force: true }));

  test("--yes takes the first answers and the package manager that started it", () => {
    const { status, stdout } = run("plain", "--yes", "--no-install");
    assert.equal(status, 0);
    assert.match(stdout, /cd plain\n {2}pnpm install\n {2}pnpm dev/);
    assert.deepEqual(listFiles(join(work, "plain")).map((path) => path.replaceAll("\\", "/")).sort(), [...siteFiles(choices({ name: "plain", starter: "static", manager: "pnpm" })).keys()].sort());
  });

  test("flags answer the questions, and --no-tests leaves the tests out", () => {
    assert.equal(run("flags", "--starter", "store", "--style", "tailwind", "--no-tests", "--pm", "bun", "--no-install").status, 0);
    assert.equal(JSON.parse(readFileSync(join(work, "flags", "package.json"), "utf8")).scripts.test, undefined);
  });

  for (const status of [0, 1]) {
    test(`an install that exits with ${status} ${status === 0 ? "leaves only dev to run" : "is told, and the files stay"}`, () => {
      const bin = join(work, `bin-${status}`);
      mkdirSync(bin);
      writeFileSync(join(bin, "bun"), `#!/bin/sh\necho "bun got $1"\nexit ${status}\n`, { mode: 0o755 });
      writeFileSync(join(bin, "bun.cmd"), `@echo bun got %1\r\n@exit /b ${status}\r\n`);
      const path = Object.keys(process.env).find((name) => name.toUpperCase() === "PATH") ?? "PATH";
      const name = `install-${status}`;
      const made = spawnSync(process.execPath, [join(repoRoot, "create-stato-site", "dist", "main.js"), name, "--yes", "--pm", "bun"], { cwd: work, encoding: "utf8", env: { ...process.env, [path]: `${bin}${delimiter}${process.env[path]}` } });
      assert.equal(made.status, status);
      assert.match(made.stdout, /bun got install/);
      assert.match(made.stdout, status === 0 ? /Next:\n {2}cd install-0\n {2}bun run dev/ : /Next:\n {2}cd install-1\n {2}bun install\n {2}bun run dev/);
      assert.equal(/bun install failed/.test(made.stderr), status === 1);
      assert.ok(readdirSync(join(work, name)).includes("package.json"));
    });
  }

  test("a folder that holds something is left alone", () => {
    mkdirSync(join(work, "full"));
    writeFileSync(join(work, "full", "mine.txt"), "mine");
    const { status, stderr } = run("full", "--yes", "--no-install");
    assert.equal(status, 1);
    assert.match(stderr, /The folder full is not empty/);
    assert.deepEqual(readdirSync(join(work, "full")), ["mine.txt"]);
  });

  for (const [args, message] of [
    [["x", "--starter", "blog"], /--starter takes static, interactive, routes, store, got "blog"/],
    [["x", "--colour"], /Unknown option '--colour'/],
    [["x", "y", "--yes"], /Give one folder, got 2/],
    [["", "--yes"], /Give the folder a name/],
    [["x"], /There is no terminal to ask in/],
  ] as const) {
    test(`create-stato-site ${args.join(" ")} is refused and writes nothing`, () => {
      const { status, stderr } = run(...args);
      assert.equal(status, 1);
      assert.match(stderr, message);
      assert.equal(readdirSync(work).includes("x"), false);
    });
  }
});

describe("the questions", () => {
  function terminal(): { io: Terminal; type(text: string): void; shown(): string; raw: boolean[] } {
    const raw: boolean[] = [];
    const stdin = Object.assign(new PassThrough(), { setRawMode: (on: boolean) => raw.push(on) });
    const stdout = new PassThrough();
    let text = "";
    stdout.on("data", (chunk) => (text += String(chunk)));
    return { io: { stdin, stdout }, type: (keys) => void stdin.write(keys), shown: () => text, raw };
  }
  const options = ["one", "two", "three"].map((value) => ({ value, label: value }));

  test("Enter takes the marked option, and the arrows move the mark and go round", async () => {
    for (const [keys, answer] of [["\r", "two"], ["\x1b[B\r", "three"], ["\x1b[B\x1b[B\r", "one"], ["\x1b[A\x1b[A\r", "three"]] as const) {
      const { io, type, raw } = terminal();
      const chosen = choose(io, "Which?", options, "two");
      type(keys);
      assert.equal(await chosen, answer);
      assert.deepEqual(raw, [true, false]);
    }
  });

  test("a hint that does not fit on the line is left out, so that no row wraps", async () => {
    const { io, type, shown } = terminal();
    const chosen = choose(Object.assign(io, { stdout: Object.assign(io.stdout, { columns: 30 }) }), "Which?", [{ value: 1, label: "one", hint: "short" }, { value: 2, label: "two", hint: "far too long for this line" }], 1);
    type("\r");
    assert.equal(await chosen, 1);
    assert.match(shown(), /short/);
    assert.doesNotMatch(shown(), /far too long/);
  });

  test("Ctrl+C stops, and gives the terminal back", async () => {
    const { io, type, raw } = terminal();
    const chosen = choose(io, "Which?", options, "one");
    type("\x03");
    await assert.rejects(chosen, Cancelled);
    assert.deepEqual(raw, [true, false]);
  });

  test("an empty answer is the one in brackets, and a wrong one is asked again", async () => {
    const first = terminal();
    const plain = ask(first.io, "Where?", "my-site", () => undefined);
    first.type("\n");
    assert.equal(await plain, "my-site");

    const second = terminal();
    const again = ask(second.io, "Where?", "my-site", (answer) => (answer === "bad" ? "Not there." : undefined));
    second.type("bad\n");
    while (!second.shown().includes("Not there.")) await new Promise((resolve) => setTimeout(resolve, 5));
    second.type("good\n");
    assert.equal(await again, "good");
  });

  const noPty = process.platform === "win32" || spawnSync("python3", ["-c", "import pty"]).status !== 0;

  test("the whole conversation in a terminal makes the site that was asked for", { skip: noPty && "python3 with pty is not here" }, () => {
    const work = join(repoRoot, ".tmp", "create-terminal");
    rmSync(work, { recursive: true, force: true });
    mkdirSync(work, { recursive: true });
    try {
      const answers = [["Where should", "talk\r"], ["start?", "\x1b[B\x1b[B\r"], ["style it?", "\x1b[B\r"], ["tests set up?", "\x1b[B\r"], ["package manager?", "\x1b[B\r"]];
      const run = spawnSync("python3", [join(repoRoot, "test", "helpers", "terminal.py"), JSON.stringify(answers), process.execPath, join(repoRoot, "create-stato-site", "dist", "main.js"), "--no-install"], { cwd: work, encoding: "utf8", timeout: 30_000, env: { ...process.env, npm_config_user_agent: "npm/11" } });
      assert.equal(run.status, 0, run.stdout + run.stderr);
      const made = listFiles(join(work, "talk")).sort();
      assert.deepEqual(made, [...siteFiles(choices({ name: "talk", starter: "routes", style: "tailwind", tests: false, manager: "pnpm" })).keys()].sort());
    } finally {
      rmSync(work, { recursive: true, force: true });
    }
  });
});
