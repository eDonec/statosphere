import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { listFiles } from "../src/build/write.ts";
import { copySite, removeSite, repoRoot } from "./helpers/site.ts";

const guide = (name: string): string => join(repoRoot, "examples", "guides", name);

const read = (path: string): string => readFileSync(path, "utf8").replaceAll("\r\n", "\n");

// The gzip sizes and the budgets, which count them, depend on the zlib of the Node that runs.
const comparable = (report: string): string => report.replace(/^budgets.*$/m, "").replace(/\(\d+ B gzip\)/g, "").trim();

const stato = (root: string, ...command: readonly string[]) => spawnSync(process.execPath, [join(repoRoot, "dist", "cli", "main.js"), ...command], { cwd: root, encoding: "utf8" });

const written = (root: string): string[] => listFiles(join(root, "dist")).map((path) => `dist/${path.replaceAll("\\", "/")}`);

function buildGuide(name: string): { root: string; report: string } {
  const root = copySite(`guide-${name}`, join(guide(name), "site"));
  const checked = stato(root, "check");
  assert.equal(checked.status, 0, checked.stderr);
  assert.equal(checked.stderr + checked.stdout, "");
  const built = stato(root, "build", "--verbose");
  assert.equal(built.status, 0, built.stderr);
  return { root, report: built.stderr };
}

for (const name of ["getting-started", "tutorial"]) {
  test(`the site of the guide ${name} builds and gives the report the guide shows`, () => {
    try {
      const { root, report } = buildGuide(name);
      assert.equal(comparable(report), comparable(read(join(guide(name), "report.txt"))));
      const listed = join(guide(name), "files.txt");
      if (existsSync(listed)) assert.deepEqual(written(root).sort(), read(listed).trim().split("\n").sort());
    } finally {
      removeSite(`guide-${name}`);
    }
  });
}

test("the library and the program of the guide libraries write the page they describe", () => {
  try {
    const { root } = buildGuide("libraries");
    assert.deepEqual(written(root).map((path) => path.replace(/-[A-Z0-9]{8}\./, "-HASH.")).sort(), read(join(guide("libraries"), "files.txt")).trim().split("\n"));
    const run = spawnSync(process.execPath, ["publish.js"], { cwd: root, encoding: "utf8" });
    assert.equal(run.status, 0, run.stderr);
    assert.match(readFileSync(join(root, "out", "index.html"), "utf8"), /<p>Written by a program\.<\/p><button type="button"/);
    assert.equal(listFiles(join(root, "out", "blocks")).length, 2);
  } finally {
    removeSite("guide-libraries");
  }
});

test("the first example of the guide testing passes on the component of getting started", () => {
  const root = copySite("guide-testing", join(guide("getting-started"), "site"));
  try {
    cpSync(join(guide("testing"), "site"), root, { recursive: true });
    const { NODE_TEST_CONTEXT: _context, ...env } = process.env;
    const run = spawnSync(process.execPath, ["--import", "statosphere/register", "--test", "src/components/counter.test.tsx"], { cwd: root, env, encoding: "utf8" });
    assert.equal(run.status, 0, run.stdout + run.stderr);
    assert.match(run.stdout, /pass 1/);
  } finally {
    removeSite("guide-testing");
  }
});

test("every link to a file from the readme, the changelog and the release guide names one that exists", () => {
  for (const page of ["README.md", "CONTRIBUTING.md", "CHANGELOG.md", "docs/releasing.md"]) {
    for (const [, link = ""] of read(join(repoRoot, page)).matchAll(/\]\((?!https?:)([^)\s#]+)[^)]*\)/g)) assert.ok(existsSync(join(repoRoot, page, "..", link)), `${page} links to ${link}`);
  }
});
