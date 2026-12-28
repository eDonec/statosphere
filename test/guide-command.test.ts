import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { guide } from "../src/cli/commands/guide.ts";
import { main } from "../src/cli/main.ts";
import { repoRoot } from "./helpers/site.ts";

const files: Readonly<Record<string, string>> = {
  "overview.md": "# StatoSphere\n\nWhat it is.\n\nStart here.\n",
  "state.md": "# State\n\nValues that change in the browser.\n\nText about state.\n",
  "lists.md": "# Lists\n\nRows made from an array.\n\nText about lists.\n",
  "errors/ss1102.md": "# SS1102: State changed in place\n\nState is replaced.\n\nText about SS1102.\n",
  "errors/ss1010.md": "# React attribute name\n\nUse the HTML name.\n",
};

describe("stato guide", () => {
  const folder = mkdtempSync(join(tmpdir(), "stato-guide-"));
  before(() => {
    mkdirSync(join(folder, "errors"));
    for (const [path, text] of Object.entries(files)) writeFileSync(join(folder, path), text);
  });
  after(() => rmSync(folder, { recursive: true, force: true }));

  const run = async (...names: string[]): Promise<{ code: number; out: string; err: string }> => {
    const out: string[] = [];
    const err: string[] = [];
    const code = await guide(names, { out: (line) => out.push(line), err: (line) => err.push(line) }, folder);
    return { code, out: out.join("\n"), err: err.join("\n") };
  };

  test("prints the overview, each other topic with its summary, and how to read a code", async () => {
    const { code, out, err } = await run();
    assert.deepEqual([code, err], [0, ""]);
    assert.match(out, /^# StatoSphere\n\nWhat it is\.\n\nStart here\.\n\nTopics:\n\n {2}lists +Rows made from an array\.\n {2}state +Values that change in the browser\.\n/);
    assert.match(out, /npx statosphere guide <topic>/);
    assert.match(out, /npx statosphere guide SS1102/);
    assert.match(out, /npx statosphere guide errors/);
    assert.equal((await run("overview")).out, out);
  });

  test("prints a topic or a code as it is written, in upper or lower case", async () => {
    for (const [name, path] of [["state", "state.md"], ["STATE", "state.md"], ["SS1102", "errors/ss1102.md"], ["ss1102", "errors/ss1102.md"]] as const) {
      assert.deepEqual(await run(name), { code: 0, out: files[path]?.trimEnd(), err: "" });
    }
  });

  test("errors lists every code with its title", async () => {
    assert.deepEqual(await run("errors"), { code: 0, out: "SS1010  React attribute name\nSS1102  State changed in place", err: "" });
  });

  test("an unknown name is an error that lists the topics and a near name", async () => {
    const { code, out, err } = await run("list");
    assert.deepEqual([code, out], [1, ""]);
    assert.match(err, /^There is no topic or code "list"\. Did you mean lists\?\n/);
    assert.match(err, /Topics: overview, lists, state, errors/);
    assert.doesNotMatch((await run("../overview")).err, /undefined/);
    assert.equal((await run("../overview")).code, 1);
    assert.doesNotMatch((await run("zebra")).err, /Did you mean/);
  });

  test("takes one name", async () => {
    const { code, err } = await run("state", "lists");
    assert.equal(code, 1);
    assert.match(err, /takes one topic or code, got 2/);
  });
});

test("the package holds the guide, and the built command prints it with neither TypeScript nor esbuild loaded", () => {
  const packed = spawnSync("npm pack --dry-run --json --ignore-scripts", { cwd: repoRoot, encoding: "utf8", shell: true });
  const [{ files: listed }] = JSON.parse(packed.stdout) as [{ files: { path: string }[] }];
  for (const path of ["docs/guide/overview.md", "docs/guide/errors/ss1102.md"]) assert.ok(listed.some((file) => file.path === path), path);

  const refusing = `import { registerHooks } from "node:module"; registerHooks({ resolve(name, context, next) { if (/^(esbuild|typescript)\\b/.test(name)) throw new Error("loaded " + name); return next(name, context); } });`;
  for (const args of [["guide"], ["guide", "SS1102"], ["--help"], ["--version"]]) {
    const { status, stdout, stderr } = spawnSync(process.execPath, ["--import", `data:text/javascript,${encodeURIComponent(refusing)}`, join(repoRoot, "dist", "cli", "main.js"), ...args], { cwd: tmpdir(), encoding: "utf8" });
    assert.equal(status, 0, stderr);
    assert.notEqual(stdout, "");
  }
});

test("--help ends with where to read, and guide takes no flag", async () => {
  const lines: string[] = [];
  const io = { out: (line: string) => lines.push(line), err: (line: string) => lines.push(line) };
  assert.equal(await main(["--help"], io), 0);
  assert.match(lines.join("\n"), /\n {2}stato guide \[topic\] .*[^\n]*\n[\s\S]*Run `stato guide` [^\n]*$/);
  lines.length = 0;
  assert.equal(await main(["guide", "--port", "3"], io), 1);
  assert.deepEqual(lines, ["stato guide takes no flags, got --port."]);
});

test("stato explain with a code says to use stato guide", async () => {
  const lines: string[] = [];
  assert.equal(await main(["explain", "ss1102"], { out: assert.fail, err: (line) => lines.push(line) }), 1);
  assert.match(lines.join("\n"), /npx statosphere guide SS1102/);
});
