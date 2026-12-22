import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, posix } from "node:path";
import { after, before, describe, test } from "node:test";
import { build as esbuild } from "esbuild";
import { pageEntry } from "../src/build/entry.ts";
import { defaults } from "../src/config/defaults.ts";
import { build } from "../src/build/index.ts";
import { copySite, removeSite, repoRoot } from "./helpers/site.ts";

const ceilings = { counter: 300, tabs: 450, ambientVideo: 400, signup: 450, table: 1200, entry: 200, lazyEntry: 900, reconcile: 450, safeUrl: 150 };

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
  let media = "";
  let people = "";

  before(async () => {
    const root = copySite(name, join(repoRoot, "examples", "site"), ["node_modules", "dist", "package-lock.json"]);
    const result = await build({ root });
    assert.deepEqual(result.diagnostics, []);
    dist = join(root, "dist");
    index = readFileSync(join(dist, "index.html"), "utf8");
    media = readFileSync(join(dist, "media", "index.html"), "utf8");
    people = readFileSync(join(dist, "people", "index.html"), "utf8");
  });

  after(() => removeSite(name));

  const hosted = (page: string, tag: string): { id: string; url: string } => {
    const id = new RegExp(`<${tag} data-c="([a-z]+)"`).exec(page)?.[1];
    const local = id === undefined ? undefined : new RegExp(`[{,]${id}:([\\w$]+)[,}]`).exec(page)?.[1];
    const url = local === undefined ? undefined : new RegExp(`import ${local} from"([^"]+)"`).exec(page)?.[1];
    assert.ok(id !== undefined && url !== undefined, `the page hosts <${tag}> and its entry imports the chunk`);
    return { id, url };
  };

  test(`Counter: its entry file plus its static imports is at most ${ceilings.counter} bytes, and it imports nothing`, () => {
    const { url } = hosted(index, 'div class="counter"');
    assert.match(url, /^\/_stato\/counter-[A-Z0-9]{8}\.js$/);
    const { bytes, imports } = componentBytes(dist, url.slice(1));
    assert.deepEqual(imports, []);
    assert.ok(bytes <= ceilings.counter, `Counter is ${bytes} bytes`);
  });

  test(`Tabs: its entry file plus its static imports is at most ${ceilings.tabs} bytes`, () => {
    const { url } = hosted(index, 'div class="tabs"');
    assert.match(url, /^\/_stato\/tabs-[A-Z0-9]{8}\.js$/);
    const { bytes } = componentBytes(dist, url.slice(1));
    assert.ok(bytes <= ceilings.tabs, `Tabs is ${bytes} bytes`);
  });

  test(`AmbientVideo: its entry file plus its static imports is at most ${ceilings.ambientVideo} bytes, and it imports nothing`, () => {
    const { url } = hosted(media, "figure");
    assert.match(url, /^\/_stato\/ambient_video-[A-Z0-9]{8}\.js$/);
    const { bytes, imports } = componentBytes(dist, url.slice(1));
    assert.deepEqual(imports, []);
    assert.ok(bytes <= ceilings.ambientVideo, `AmbientVideo is ${bytes} bytes`);
  });

  test(`Signup: its entry file plus its static imports is at most ${ceilings.signup} bytes, and it imports nothing`, () => {
    const { url } = hosted(media, "form");
    assert.match(url, /^\/_stato\/signup-[A-Z0-9]{8}\.js$/);
    const { bytes, imports } = componentBytes(dist, url.slice(1));
    assert.deepEqual(imports, []);
    assert.ok(bytes <= ceilings.signup, `Signup is ${bytes} bytes`);
  });

  test(`PeopleTable: its entry file plus its static imports is at most ${ceilings.table} bytes, and it imports nothing`, () => {
    const { url } = hosted(people, 'div class="people"');
    assert.match(url, /^\/_stato\/people_table-[A-Z0-9]{8}\.js$/);
    const { bytes, imports } = componentBytes(dist, url.slice(1));
    assert.deepEqual(imports, []);
    assert.ok(bytes <= ceilings.table, `PeopleTable is ${bytes} bytes`);
  });

  test(`the page entry for one eager component is at most ${ceilings.entry} bytes`, () => {
    const { id, url } = hosted(index, 'div class="counter"');
    const entry = pageEntry([{ id, load: "eager" }], new Map([[id, url]]), defaults().load);
    assert.ok(entry !== undefined);
    assert.ok(Buffer.byteLength(entry) <= ceilings.entry, `the entry is ${Buffer.byteLength(entry)} bytes`);
  });

  test(`the page entry for five components, one for each load strategy, is at most ${ceilings.lazyEntry} bytes`, () => {
    const uses = ["eager", "visible", "idle", "interact", "media"].map((load, index) => ({ id: `aaa${index}`, load }));
    const chunks = ["counter", "ambient_video", "tabs", "carousel_client", "tooltip"].map((name) => `/_stato/${name}-4F1A2B3C.js`);
    const entry = pageEntry(uses, new Map(uses.map(({ id }, index) => [id, chunks[index] as string])), defaults().load) ?? "";
    for (const chunk of chunks) assert.ok(entry.includes(chunk));
    assert.ok(Buffer.byteLength(entry) <= ceilings.lazyEntry, `the entry is ${Buffer.byteLength(entry)} bytes`);
  });

  test(`the entry of the media page, three components under all five strategies, is at most ${ceilings.lazyEntry} bytes`, () => {
    const loads = [...media.matchAll(/ data-l="(\w+)/g)].map((match) => match[1]);
    assert.deepEqual([...new Set(loads)].sort(), ["idle", "interact", "media", "visible"]);
    const entry = /<script type="module">(.*?)<\/script>/s.exec(media)?.[1] ?? "";
    assert.ok(entry.includes("[data-c]:not([data-l])"), "the entry attaches the eager roots");
    assert.equal(staticImports(entry).length, 3);
    assert.ok(Buffer.byteLength(entry) <= ceilings.lazyEntry, `the entry is ${Buffer.byteLength(entry)} bytes`);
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

describe("the ceilings of SPEC 25.1 on the browser helpers", () => {
  const helpers = [
    ["reconcile", "reconcile", ceilings.reconcile],
    ["safeUrl", "safe-url", ceilings.safeUrl],
  ] as const;

  for (const [name, file, ceiling] of helpers) {
    test(`${name}: its module, bundled alone and minified, is at most ${ceiling} bytes`, async () => {
      const { outputFiles } = await esbuild({
        entryPoints: [join(repoRoot, "src", "client", `${file}.ts`)],
        bundle: true,
        format: "esm",
        minify: true,
        platform: "browser",
        target: defaults().target,
        write: false,
      });
      const bytes = outputFiles[0]?.contents.byteLength ?? 0;
      assert.ok(bytes > 0 && bytes <= ceiling, `${name} is ${bytes} bytes`);
    });
  }
});
