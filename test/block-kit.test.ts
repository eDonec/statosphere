import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { listFiles } from "../src/build/write.ts";
import { copySite, removeSite, repoRoot } from "./helpers/site.ts";

describe("examples/block-kit", () => {
  let root: string;
  const run = (...args: string[]): string => {
    const { status, stdout, stderr } = spawnSync(process.execPath, args, { cwd: root, encoding: "utf8" });
    assert.equal(status, 0, stdout + stderr);
    return stdout + stderr;
  };
  const cli = join(repoRoot, "dist", "cli", "main.js");
  const bytes = (): Record<string, string> => Object.fromEntries(["dist", "published"].flatMap((folder) => listFiles(join(root, folder)).map((path) => [`${folder}/${path}`, readFileSync(join(root, folder, path)).toString("base64")])));

  before(() => {
    root = copySite("block-kit", join(repoRoot, "examples", "block-kit"), ["dist", "published", "node_modules", "package-lock.json"]);
  });
  after(() => removeSite("block-kit"));

  test("has no type error and no compiler error", () => {
    assert.equal(run(cli, "check"), "");
  });

  test("publishes the same bytes twice, with every file its pages name", () => {
    run(cli, "build");
    assert.equal(run("publish.ts"), "");
    const first = bytes();
    run(cli, "build");
    run("publish.ts");
    assert.deepEqual(bytes(), first);
    const published = new Set(listFiles(join(root, "published")));
    for (const page of ["index.html", "about/index.html"]) {
      const html = readFileSync(join(root, "published", page), "utf8");
      const named = [...html.matchAll(/["(]\/(_blocks\/[^")]+)/g)].map(([, path]) => path as string);
      assert.ok(named.length > 0);
      for (const path of named) assert.ok(published.has(path), `${page} names ${path}`);
    }
  });
});
