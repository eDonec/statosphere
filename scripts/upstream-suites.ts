import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { join, resolve } from "node:path";
import { chromium } from "@playwright/test";
import { context } from "esbuild";
import { copySite, repoRoot } from "../test/helpers/site.ts";
import { drivePuck } from "../test/puck/drive.ts";

interface Upstream {
  url: string;
  commit: string;
  folders: readonly string[];
}

const upstreams = {
  todomvc: {
    url: "https://github.com/tastejs/todomvc.git",
    commit: "ff43b02e59dfa604386bb382034b2cd07c2bcd8a",
    folders: ["/*", "!/examples/"],
  },
  "js-framework-benchmark": {
    url: "https://github.com/krausest/js-framework-benchmark.git",
    commit: "b1b9f732a174c03f5bc9ecc8b1aeec89ff04b144",
    folders: ["/*", "!/frameworks/", "!/broken-frameworks/", "!/retired/", "/frameworks/keyed/vanillajs/"],
  },
} as const satisfies Record<string, Upstream>;

type Suite = keyof typeof upstreams;

const cli = join(repoRoot, "dist", "cli", "main.js");
const cache = join(repoRoot, ".tmp", "upstream");

interface Run {
  cwd: string;
  env?: Readonly<Record<string, string>>;
}

function run(program: string, args: readonly string[], { cwd, env = {} }: Run): string {
  const shell = program === "npm" && process.platform === "win32";
  const result = spawnSync(program, args, { cwd, env: { ...process.env, ...env }, encoding: "utf8", shell, stdio: ["ignore", "pipe", "inherit"], maxBuffer: 1 << 28 });
  process.stdout.write(result.stdout ?? "");
  if (result.error !== undefined) throw result.error;
  if (result.status !== 0) throw new Error(`${program} ${args.join(" ")} failed in ${cwd} with exit code ${result.status}.`);
  return result.stdout;
}

function checkout(suite: Suite): string {
  const { url, commit, folders } = upstreams[suite];
  const root = join(cache, suite);
  const stamp = join(root, ".git", "stato-ready");
  if (existsSync(stamp) && readFileSync(join(root, ".git", "HEAD"), "utf8").trim() === commit) return root;
  rmSync(root, { recursive: true, force: true });
  mkdirSync(root, { recursive: true });
  run("git", ["init", "--quiet"], { cwd: root });
  run("git", ["remote", "add", "origin", url], { cwd: root });
  run("git", ["sparse-checkout", "set", "--no-cone", ...folders], { cwd: root });
  run("git", ["fetch", "--quiet", "--depth", "1", "--filter=blob:none", "origin", commit], { cwd: root });
  run("git", ["checkout", "--quiet", "--detach", commit], { cwd: root });
  return root;
}

function installOnce(root: string, install: () => void): void {
  const stamp = join(root, ".git", "stato-ready");
  if (existsSync(stamp)) return;
  install();
  cpSync(join(root, ".git", "HEAD"), stamp);
}

function buildExample(example: Suite | "block-kit", base: string): string {
  const root = copySite(`upstream-${example}`, join(repoRoot, "examples", example), ["dist", "node_modules"]);
  run(process.execPath, [cli, "build"], { cwd: root, env: { EXAMPLE_BASE: base } });
  return root;
}

function freePort(): Promise<number> {
  return new Promise((done, fail) => {
    const server = createServer();
    server.once("error", fail);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() => done(typeof address === "object" && address !== null ? address.port : 0));
    });
  });
}

async function serving(url: string, args: readonly string[], { cwd, env = {} }: Run, work: () => void): Promise<void> {
  const server: ChildProcess = spawn(process.execPath, args, { cwd, env: { ...process.env, ...env }, stdio: ["ignore", "ignore", "inherit"] });
  try {
    const deadline = Date.now() + 30_000;
    while (!(await fetch(url).then(() => true, () => false))) {
      if (server.exitCode !== null || Date.now() > deadline) throw new Error(`The upstream server did not answer at ${url}.`);
      await new Promise((done) => setTimeout(done, 100));
    }
    work();
  } finally {
    server.kill();
  }
}

const todomvcRepairs: readonly (readonly [string, string])[] = [
  [".invoke('reset')", ".invoke('resetHistory')"],
  [
    "cy.reload().then(testState)",
    "cy.reload(); cy.get(selectors.todoItems).eq(0).as('firstTodo'); cy.get(selectors.todoItems).eq(1).as('secondTodo').then(testState)",
  ],
];

function repairTodomvc(root: string): void {
  const file = join("cypress", "e2e", "spec.cy.js");
  run("git", ["checkout", "--quiet", "--", file], { cwd: root });
  let spec = readFileSync(join(root, file), "utf8");
  for (const [from, to] of todomvcRepairs) {
    if (spec.split(from).length !== 2) throw new Error(`The TodoMVC suite does not hold ${from} once. Look at its repairs again.`);
    spec = spec.replace(from, () => to);
  }
  writeFileSync(join(root, file), spec);
}

async function todomvc(): Promise<void> {
  const root = checkout("todomvc");
  installOnce(root, () => {
    run("npm", ["ci", "--ignore-scripts"], { cwd: root });
    run(process.execPath, [join("node_modules", "cypress", "bin", "cypress"), "install"], { cwd: root });
  });
  repairTodomvc(root);
  const target = join(root, "examples", "stato");
  rmSync(target, { recursive: true, force: true });
  cpSync(join(buildExample("todomvc", "/examples/stato/"), "dist"), target, { recursive: true });
  const port = String(await freePort());
  await serving(`http://localhost:${port}/examples/stato/`, [join("tests", "server.js")], { cwd: root, env: { PORT: port } }, () => {
    const output = run(
      process.execPath,
      [join("node_modules", "cypress", "bin", "cypress"), "run", "--env", "framework=stato", "--config", `baseUrl=http://localhost:${port}/examples/`],
      { cwd: root, env: { NO_COLOR: "1" } },
    );
    const count = (name: string): number => Number(new RegExp(`${name}:\\s+(\\d+)`).exec(output)?.[1] ?? Number.NaN);
    if (!(count("Passing") > 0 && count("Pending") === 0 && count("Skipped") === 0)) throw new Error("The TodoMVC suite did not run every test.");
  });
}

async function withBenchmark(work: (driver: string, upstream: (script: string, framework: string, ...args: readonly string[]) => string) => void): Promise<void> {
  const root = checkout("js-framework-benchmark");
  const driver = join(root, "webdriver-ts");
  const host = join(root, "server");
  installOnce(root, () => {
    run("npm", ["ci", "--ignore-scripts"], { cwd: host });
    run("npm", ["ci", "--ignore-scripts"], { cwd: driver });
    run("npm", ["run", "compile"], { cwd: driver });
  });
  const target = join(root, "frameworks", "keyed", "stato");
  rmSync(target, { recursive: true, force: true });
  const built = buildExample("js-framework-benchmark", "/frameworks/keyed/stato/dist/");
  for (const entry of ["dist", "package.json", "package-lock.json"]) cpSync(join(built, entry), join(target, entry), { recursive: true });
  const port = String(await freePort());
  await serving(`http://localhost:${port}/ls`, [join("node_modules", "tsx", "dist", "cli.mjs"), "index.ts"], { cwd: host, env: { PORT: port } }, () => {
    work(driver, (script, framework, ...args) =>
      run(process.execPath, [join("dist", script), "--headless", "--chromeBinary", chromium.executablePath(), ...args, "--framework", framework], {
        cwd: driver,
        env: { PORT: port, LANG: "en_US.UTF-8" },
      }));
  });
}

const benchmark = (): Promise<void> =>
  withBenchmark((_, upstream) => {
    const keyed = upstream("isKeyed.js", "keyed/stato");
    if (!/stato\S* is keyed for 'run benchmark' and keyed for 'remove row benchmark' and keyed for 'swap rows benchmark'/.test(keyed)) {
      throw new Error("The keyed check did not run on stato.");
    }
    if (!upstream("isCSPCompliant.js", "keyed/stato", "keyed/stato").includes("checking keyed/stato")) throw new Error("The CSP check did not run on stato.");
    if (!upstream("benchmarkRunner.js", "keyed/stato", "--smoketest").includes("successful run")) throw new Error("The benchmark operations did not all succeed.");
  });

const median = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const half = sorted.length >> 1;
  return sorted.length % 2 === 1 ? (sorted[half] as number) : ((sorted[half - 1] as number) + (sorted[half] as number)) / 2;
};

function ratioInterval(ours: readonly number[], theirs: readonly number[]): [low: number, high: number] {
  const drawn = (values: readonly number[]): number[] => values.map(() => values[Math.floor(Math.random() * values.length)] as number);
  const ratios = Array.from({ length: 2000 }, () => median(drawn(ours)) / median(drawn(theirs))).sort((a, b) => a - b);
  return [ratios[50] as number, ratios[1949] as number];
}

const timedOperations = ["01_", "02_", "03_", "04_", "05_", "06_", "07_", "08_", "09_"];
const samplesInARound = 3;

const entries = ["stato", "vanillajs"] as const;
type Entry = (typeof entries)[number];

interface ResultFile {
  benchmark: string;
  values: { total: { values: number[] }; script: { values: number[] } };
}

// The two entries take turns, so that what slows the machine for a while slows both.
const timings = (rounds: number, operations: readonly string[]): Promise<void> =>
  withBenchmark((driver, upstream) => {
    const results = join(driver, "results");
    const taken = new Map<string, Record<Entry, { total: number[]; script: number[] }>>();
    let failed = 0;
    for (let round = 0; round < rounds; ) {
      const files: [Entry, ResultFile][] = [];
      try {
        for (const entry of round % 2 === 0 ? entries : entries.toReversed()) {
          rmSync(results, { recursive: true, force: true });
          upstream("benchmarkRunner.js", `keyed/${entry}`, "--count", String(samplesInARound), "--benchmark", ...operations);
          for (const file of readdirSync(results)) files.push([entry, JSON.parse(readFileSync(join(results, file), "utf8")) as ResultFile]);
        }
      } catch (error) {
        // The runner fails when Chrome leaves an event out of a trace. The round is dropped for both entries, which favours neither.
        failed += 1;
        if (failed > rounds) throw error;
        continue;
      }
      round += 1;
      for (const [entry, { benchmark: name, values }] of files) {
        const found = taken.get(name) ?? { stato: { total: [], script: [] }, vanillajs: { total: [], script: [] } };
        taken.set(name, found);
        found[entry].total.push(...values.total.values);
        found[entry].script.push(...values.script.values);
      }
    }
    const lines = [...taken].sort(([a], [b]) => (a < b ? -1 : 1)).map(([name, { stato, vanillajs }]) => {
      const [low, high] = ratioInterval(stato.total, vanillajs.total);
      const [ours, theirs] = [median(stato.total), median(vanillajs.total)];
      const figures = [theirs.toFixed(1), ours.toFixed(1), (ours / theirs).toFixed(2), `${low.toFixed(2)} to ${high.toFixed(2)}${high - low > 0.05 ? ", too wide to judge 5%" : ""}`, `${median(vanillajs.script).toFixed(1)}, ${median(stato.script).toFixed(1)}`, String(stato.total.length)];
      return `| \`${name}\` | ${figures.join(" | ")} |\n`;
    });
    process.stdout.write(`\n| Operation | vanillajs, ms | stato, ms | Ratio | 95% interval | Script alone, vanillajs and stato | Samples |\n| --- | --- | --- | --- | --- | --- | --- |\n${lines.join("")}\nRounds dropped because the runner failed: ${failed}\n`);
  });

async function vitest(): Promise<void> {
  const root = join(cache, "vitest");
  const fixture = join(repoRoot, "test", "vitest");
  rmSync(root, { recursive: true, force: true });
  cpSync(fixture, root, { recursive: true });
  run("npm", ["ci", "--ignore-scripts", "--no-audit", "--no-fund"], { cwd: root });
  const files = readdirSync(join(fixture, "src")).filter((file) => file.endsWith(".test.tsx")).length;
  for (const pool of ["forks", "threads"]) {
    const output = run(process.execPath, [join("node_modules", "vitest", "vitest.mjs"), "run", "--pool", pool], { cwd: root, env: { NO_COLOR: "1", CI: "1" } });
    if (!new RegExp(`Test Files\\s+${files} passed \\(${files}\\)`).test(output)) throw new Error(`Vitest did not run every test file with the pool ${pool}.`);
  }
}

async function puck(): Promise<void> {
  const root = join(cache, "puck");
  rmSync(root, { recursive: true, force: true });
  cpSync(join(repoRoot, "test", "puck"), root, { recursive: true });
  run("npm", ["ci", "--ignore-scripts", "--no-audit", "--no-fund"], { cwd: root });
  const kit = buildExample("block-kit", "/");
  symlinkSync(repoRoot, join(root, "node_modules", "statosphere"), "junction");
  symlinkSync(kit, join(root, "node_modules", "statosphere-example-block-kit"), "junction");
  const out = join(root, "out");
  cpSync(join(root, "src", "index.html"), join(out, "index.html"));
  cpSync(join(kit, "dist", "_stato"), join(out, "_blocks"), { recursive: true });
  const bundle = await context({
    entryPoints: [join(root, "src", "main.jsx")],
    bundle: true,
    format: "esm",
    outdir: out,
    tsconfigRaw: { compilerOptions: { jsx: "react-jsx", jsxImportSource: "react" } },
    define: { "process.env.NODE_ENV": '"development"' },
    logLevel: "warning",
  });
  const browser = await chromium.launch();
  try {
    await bundle.rebuild();
    const { port } = await bundle.serve({ host: "127.0.0.1", port: await freePort(), servedir: out });
    await drivePuck(await browser.newPage({ viewport: { width: 1500, height: 900 } }), `http://127.0.0.1:${port}/`);
  } finally {
    await browser.close();
    await bundle.dispose();
  }
}

const suites = { todomvc, "js-framework-benchmark": benchmark, vitest, puck } as const;
const isSuite = (name: string): name is keyof typeof suites => Object.hasOwn(suites, name);

const [mode, rounds, ...operations] = process.argv.slice(2);
if (mode === "time") {
  if (!(Number(rounds ?? 5) >= 1)) throw new Error(`\`time\` takes the number of rounds first, then the operations, such as \`time 5 01_ 04_\`; found \`${rounds}\`.`);
  await timings(Number(rounds ?? 5), operations.length > 0 ? operations : timedOperations);
  process.exit();
}
const asked = process.argv.slice(2);
const unknown = asked.filter((name) => !isSuite(name));
if (unknown.length > 0) throw new Error(`No suite named ${unknown.join(", ")}. The suites are ${Object.keys(suites).join(", ")}.`);
if (!existsSync(resolve(cli))) throw new Error(`${cli} is missing. Run npm run build first.`);
for (const name of asked.length > 0 ? asked.filter(isSuite) : (Object.keys(suites) as (keyof typeof suites)[])) {
  await suites[name]();
  process.stdout.write(`\n${name}: every upstream check passed.\n`);
}
