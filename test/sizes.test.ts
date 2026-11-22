import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, posix } from "node:path";
import { after, before, describe, test } from "node:test";
import { pageEntry } from "../src/build/entry.ts";
import { build } from "../src/build/index.ts";
import { copySite, removeSite, repoRoot } from "./helpers/site.ts";

const ceilings = { counter: 300, entry: 200 };

function staticImports(source: string): string[] {
  return [...source.matchAll(/(?:\bfrom|\bimport)\s*"([^"]+)"/g)].map((match) => match[1] as string);
}

function componentBytes(dist: string, chunk: string): { bytes: number; imports: string[] } {
  const seen = new Set<string>();
  const queue = [chunk];
  let bytes = 0;
  for (let next = queue.pop(); next !== undefined; next = queue.pop()) {
    if (seen.has(next)) continue;
    seen.add(next);
    const contents = readFileSync(join(dist, next));
    bytes += contents.byteLength;
    for (const specifier of staticImports(contents.toString("utf8"))) queue.push(posix.join(posix.dirname(next), specifier));
  }
  seen.delete(chunk);
  return { bytes, imports: [...seen].sort() };
}

describe("the ceilings of SPEC 25.1 on examples/site", () => {
  const name = "sizes-site";
  let dist = "";
  let index = "";

  before(async () => {
    const root = copySite(name, join(repoRoot, "examples", "site"), ["node_modules", "dist", "package-lock.json"]);
    const result = await build({ root });
    assert.deepEqual(result.diagnostics, []);
    dist = join(root, "dist");
    index = readFileSync(join(dist, "index.html"), "utf8");
  });

  after(() => removeSite(name));

  const counter = (): { id: string; url: string } => {
    const id = /<div class="counter" data-c="([a-z]+)"/.exec(index)?.[1];
    const url = /import a from"([^"]+)"/.exec(index)?.[1];
    assert.ok(id !== undefined && url !== undefined, "index.html hosts the counter and imports its chunk");
    return { id, url };
  };

  test(`Counter: its entry file plus its static imports is at most ${ceilings.counter} bytes, and it imports nothing`, () => {
    const { url } = counter();
    assert.match(url, /^\/_stato\/counter-[A-Z0-9]{8}\.js$/);
    const { bytes, imports } = componentBytes(dist, url.slice(1));
    assert.deepEqual(imports, []);
    assert.ok(bytes <= ceilings.counter, `Counter is ${bytes} bytes`);
  });

  test(`the page entry for one eager component is at most ${ceilings.entry} bytes`, () => {
    const { id, url } = counter();
    const entry = pageEntry([{ id, load: "eager" }], new Map([[id, url]]));
    assert.ok(entry !== undefined);
    assert.ok(index.includes(`<script type="module">${entry}</script>`), "index.html holds that entry");
    assert.ok(Buffer.byteLength(entry) <= ceilings.entry, `the entry is ${Buffer.byteLength(entry)} bytes`);
  });

  test("a page with no live component has no compiler-added script: about.html holds no <script>", () => {
    const about = readFileSync(join(dist, "about", "index.html"), "utf8");
    assert.doesNotMatch(about, /<script[\s/>]/i);
    assert.doesNotMatch(about, /modulepreload/);
  });

  test("the import scan follows from and bare imports between chunks", () => {
    assert.deepEqual(staticImports('import{a as b}from"./chunk-A.js";import"./side-B.js";x=import("./lazy-C.js")'), [
      "./chunk-A.js",
      "./side-B.js",
    ]);
  });
});
