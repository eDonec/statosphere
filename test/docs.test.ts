import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { listFiles } from "../src/build/write.ts";
import { definitions } from "../src/compiler/diagnostics/index.ts";
import { removeSite, repoRoot, writeSite } from "./helpers/site.ts";

describe("docs/reference/diagnostics.md", () => {
  const page = readFileSync(join(repoRoot, "docs", "reference", "diagnostics.md"), "utf8");

  test("is what scripts/gen-diagnostics-doc.ts writes", () => {
    const out = join(repoRoot, ".tmp", "diagnostics.md");
    const run = spawnSync(process.execPath, [join(repoRoot, "scripts", "gen-diagnostics-doc.ts"), out], { encoding: "utf8" });
    assert.equal(run.status, 0, run.stderr);
    const fresh = readFileSync(out, "utf8");
    rmSync(out);
    assert.equal(page, fresh, "docs/reference/diagnostics.md differs from a fresh run of scripts/gen-diagnostics-doc.ts");
  });

  test("has a section, and so the anchor each printed link names, for every code", () => {
    assert.deepEqual([...page.matchAll(/^### (SS\d{4})$/gm)].map(([, code]) => code), [...definitions.keys()].sort());
  });
});

const pathLine = /^\*\*`([^`]+)`\*\*$/;

function filesOf(page: string): Record<string, string> {
  const files: Record<string, string> = {};
  for (const [, title = "", text = ""] of page.matchAll(/^(\*\*`.+`\*\*)\n\n```\w*\n([\s\S]*?)^```$/gm)) files[pathLine.exec(title)?.[1] ?? title] = text;
  return files;
}

const blocksOf = (page: string): string[] => [...page.matchAll(/^```text\n([\s\S]*?)^```$/gm)].map(([, text = ""]) => text);

// The gzip sizes and the budgets, which count them, depend on the zlib of the Node that runs.
const comparable = (report: string): string => report.replace(/^budgets.*$/m, "").replace(/\(\d+ B gzip\)/g, "").trim();

const stato = (root: string, command: string) => spawnSync(process.execPath, [join(repoRoot, "dist", "cli", "main.js"), command], { cwd: root, encoding: "utf8" });

for (const name of ["getting-started", "tutorial"]) {
  test(`the site of docs/${name}.md builds from its code blocks and gives the report the page shows`, () => {
    const page = readFileSync(join(repoRoot, "docs", `${name}.md`), "utf8");
    const site = `docs-${name}`;
    const root = writeSite(site, filesOf(page));
    try {
      const checked = stato(root, "check");
      assert.equal(checked.status, 0, checked.stderr);
      assert.equal(checked.stderr + checked.stdout, "");
      const built = stato(root, "build");
      assert.equal(built.status, 0, built.stderr);
      const shown = blocksOf(page).filter((text) => /^budgets, /m.test(text)).at(-1) ?? "";
      assert.equal(comparable(built.stderr), comparable(shown));
      const listed = blocksOf(page).find((text) => text.startsWith("dist/"));
      if (listed === undefined) return;
      const written = readdirSync(join(root, "dist"), { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
      assert.deepEqual(written.map((entry) => `dist${join(entry.parentPath, entry.name).slice(join(root, "dist").length).replaceAll("\\", "/")}`).sort(), listed.trim().split("\n").sort());
    } finally {
      removeSite(site);
    }
  });
}

test("the library and the program of docs/libraries.md write the page they describe", () => {
  const page = readFileSync(join(repoRoot, "docs", "libraries.md"), "utf8");
  const root = writeSite("docs-libraries", filesOf(page));
  try {
    const checked = stato(root, "check");
    assert.equal(checked.status, 0, checked.stderr);
    assert.equal(checked.stderr + checked.stdout, "");
    const built = stato(root, "build");
    assert.equal(built.status, 0, built.stderr);
    const listed = blocksOf(page).find((text) => text.startsWith("dist/")) ?? "";
    assert.deepEqual(listFiles(join(root, "dist")).map((path) => `dist/${path.replace(/-[A-Z0-9]{8}\./, "-HASH.")}`).sort(), listed.trim().split("\n"));
    const run = spawnSync(process.execPath, ["publish.js"], { cwd: root, encoding: "utf8" });
    assert.equal(run.status, 0, run.stderr);
    assert.match(readFileSync(join(root, "out", "index.html"), "utf8"), /<p>Written by a program\.<\/p><button type="button"/);
    assert.equal(listFiles(join(root, "out", "blocks")).length, 2);
  } finally {
    removeSite("docs-libraries");
  }
});

test("the first example of docs/testing.md passes on the component of docs/getting-started.md", () => {
  const read = (name: string): string => readFileSync(join(repoRoot, "docs", `${name}.md`), "utf8");
  const example = /^```tsx\n([\s\S]*?)^```$/m.exec(read("testing"))?.[1] ?? "";
  const root = writeSite("docs-testing", { ...filesOf(read("getting-started")), "src/components/counter.test.tsx": example });
  try {
    const { NODE_TEST_CONTEXT: _context, ...env } = process.env;
    const run = spawnSync(process.execPath, ["--import", "statosphere/register", "--test", "src/components/counter.test.tsx"], { cwd: root, env, encoding: "utf8" });
    assert.equal(run.status, 0, run.stdout + run.stderr);
    assert.match(run.stdout, /pass 1/);
  } finally {
    removeSite("docs-testing");
  }
});

test("every link between the docs names a page and a heading that exist", () => {
  const folder = join(repoRoot, "docs");
  const pages = ["getting-started.md", "tutorial.md", "concepts.md", "hosting.md", "testing.md", "libraries.md", "tailwind.md", ...["runes", "config", "cli", "diagnostics"].map((name) => `reference/${name}.md`)];
  const anchors = (file: string): Set<string> =>
    new Set([...readFileSync(file, "utf8").matchAll(/^#+ (.+)$/gm)].map(([, heading = ""]) => heading.toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, "").replaceAll(" ", "-")));
  for (const page of pages) {
    const text = readFileSync(join(folder, page), "utf8");
    for (const [, link = ""] of text.matchAll(/\]\((?!https?:)([^)\s]+)\)/g)) {
      const [path = "", anchor] = link.split("#");
      const target = path === "" ? join(folder, page) : join(folder, page, "..", path);
      assert.ok(existsSync(target), `${page} links to ${link}`);
      if (anchor !== undefined) assert.ok(anchors(target).has(anchor), `${page} links to ${link}`);
    }
  }
});
