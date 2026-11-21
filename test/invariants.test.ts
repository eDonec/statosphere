import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "../src/build/index.ts";
import { listFiles } from "../src/build/write.ts";
import { copySite, removeSite, repoRoot } from "./helpers/site.ts";

type Tree = ReadonlyMap<string, Buffer>;

const exampleSite = join(repoRoot, "examples", "site");

const reservedNames: readonly string[] = [
  "data-c",
  "data-p",
  "data-l",
  "data-x",
  "data-o",
  "data-r",
  "data-i",
  "data-v",
  "data-k",
  "data-d",
  "data-t",
  "data-enhanced",
];

function scriptElements(html: string): number {
  return html.match(/<script[\s/>]/gi)?.length ?? 0;
}

function rawTextProblems(html: string): string[] {
  const problems: string[] = [];
  const lower = html.toLowerCase();
  const closing = (tag: string, from: number): number => {
    const found = new RegExp(`</${tag}[\\s/>]`, "g");
    found.lastIndex = from;
    return found.exec(lower)?.index ?? -1;
  };
  const opening = /<(script|style)[\s/>]/g;
  let at = 0;
  const closed = new Set<number>();
  const contents: [number, number][] = [];
  for (let open = opening.exec(lower); open !== null; open = opening.exec(lower)) {
    if (open.index < at) continue;
    const tag = open[1] as string;
    const start = lower.indexOf(">", open.index);
    const end = start === -1 ? -1 : closing(tag, start + 1);
    if (end === -1) {
      problems.push(`<${tag}> at ${open.index} is never closed`);
      break;
    }
    if (tag === "script" && lower.slice(start + 1, end).includes("<!--")) problems.push(`<!-- inside the <script> at ${open.index}`);
    closed.add(end);
    contents.push([start + 1, end]);
    at = end;
    opening.lastIndex = end;
  }
  for (const stray of lower.matchAll(/<\/(script|style)[\s/>]/g)) {
    const inside = contents.some(([from, to]) => stray.index >= from && stray.index < to);
    if (!closed.has(stray.index) && !inside) problems.push(`</${stray[1]}> at ${stray.index} closes no element`);
  }
  return problems;
}

function fixturePages(): [string, string][] {
  const folder = join(repoRoot, "fixtures");
  return readdirSync(folder)
    .filter((name) => existsSync(join(folder, name, "page.html")))
    .sort()
    .map((name) => [`fixtures/${name}/page.html`, readFileSync(join(folder, name, "page.html"), "utf8")]);
}

function innerHtmlUses(contents: Buffer): number {
  return contents.toString("latin1").split("innerHTML").length - 1;
}

function reservedAttributes(html: string): string[] {
  const found: string[] = [];
  for (const tag of html.matchAll(/<([a-zA-Z][^\s/>]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g)) {
    for (const attribute of (tag[2] ?? "").matchAll(/([^\s"'>/=]+)(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?/g)) {
      const name = (attribute[1] ?? "").toLowerCase();
      if (reservedNames.includes(name)) found.push(`<${tag[1]} ${name}>`);
    }
  }
  return found;
}

function treeDifferences(a: Tree, b: Tree): string[] {
  const paths = [...new Set([...a.keys(), ...b.keys()])].sort();
  return paths.flatMap((path) => {
    const left = a.get(path);
    const right = b.get(path);
    if (left === undefined) return [`${path}: only in the second build`];
    if (right === undefined) return [`${path}: only in the first build`];
    return left.equals(right) ? [] : [`${path}: bytes differ`];
  });
}

function dependencyProblems(manifest: { dependencies?: Readonly<Record<string, string>> }): string[] {
  const names = Object.keys(manifest.dependencies ?? {});
  const allowed = ["esbuild", "typescript"];
  return [
    ...allowed.filter((name) => !names.includes(name)).map((name) => `missing ${name}`),
    ...names.filter((name) => !allowed.includes(name)).map((name) => `not allowed: ${name}`),
  ];
}

function treeOf(dir: string): Tree {
  return new Map(listFiles(dir).map((path) => [path, readFileSync(join(dir, path))]));
}

const htmlFiles = (tree: Tree): [string, string][] =>
  [...tree].filter(([path]) => path.endsWith(".html")).map(([path, bytes]) => [path, bytes.toString("utf8")]);

describe("the output of examples/site", () => {
  const names = ["invariants-a", "invariants-b"];
  let first: Tree = new Map();
  let second: Tree = new Map();

  before(async () => {
    const trees: Tree[] = [];
    for (const name of names) {
      const root = copySite(name, exampleSite, ["node_modules", "dist", "package-lock.json"]);
      const result = await build({ root });
      assert.deepEqual(result.diagnostics, []);
      assert.equal(result.ok, true);
      trees.push(treeOf(join(root, "dist")));
    }
    [first = new Map(), second = new Map()] = trees;
  });

  after(() => {
    for (const name of names) removeSite(name);
  });

  test("the build writes the five pages, 404.html, sitemap.xml, robots.txt and one stylesheet", () => {
    const paths = [...first.keys()];
    assert.deepEqual(
      paths.filter((path) => !path.startsWith("_stato/")),
      [
        "404.html",
        "about/index.html",
        "blog/first-post/index.html",
        "blog/second-post/index.html",
        "blog/third-post/index.html",
        "index.html",
        "robots.txt",
        "sitemap.xml",
      ],
    );
    assert.equal(paths.filter((path) => /^_stato\/site-[A-Z0-9]{8}\.css$/.test(path)).length, 1);
  });

  test("no HTML file has a <script> element", () => {
    const pages = htmlFiles(first);
    assert.ok(pages.length > 0);
    for (const [path, html] of pages) assert.equal(scriptElements(html), 0, path);
  });

  test("the script scan finds a <script> element in any case and form", () => {
    assert.equal(scriptElements('<p>a</p><script type="module">x</script><SCRIPT>y</SCRIPT><script/>'), 3);
    assert.equal(scriptElements("<p>&lt;script&gt; is text</p><noscript>z</noscript><scripts>"), 0);
  });

  test("every <script> and <style> in every HTML file, and in every reviewed fixture page, is closed exactly once", () => {
    const pages = [...htmlFiles(first), ...fixturePages()];
    assert.ok(pages.some(([path]) => path === "fixtures/raw-text/page.html"));
    for (const [path, html] of pages) assert.deepEqual(rawTextProblems(html), [], path);
  });

  test("the raw-text scan finds an extra closing tag, a missing one and <!-- in a script, and passes text that only mentions them", () => {
    assert.deepEqual(rawTextProblems('<style>a > b {}</style><script type="module">import "./a.js";</script><SCRIPT>x</Script >'), []);
    assert.deepEqual(rawTextProblems("<p>&lt;/script&gt; and &lt;!-- are text</p><scripts></scripts><styles>"), []);
    assert.deepEqual(rawTextProblems("<style>/* </script> <!-- */</style><script>\"</style>\"</script>"), []);
    assert.deepEqual(rawTextProblems('<script type="application/ld+json">{"t":"</script>"}</script>'), [
      "</script> at 52 closes no element",
    ]);
    assert.deepEqual(rawTextProblems("<style>a{}</STYLE>b</style>"), ["</style> at 19 closes no element"]);
    assert.deepEqual(rawTextProblems("<main><script>let a = 1;</main>"), ["<script> at 6 is never closed"]);
    assert.deepEqual(rawTextProblems("<script><!-- x</script>"), ["<!-- inside the <script> at 0"]);
  });

  test("no output file contains innerHTML", () => {
    assert.ok(first.size > 0);
    for (const [path, bytes] of first) assert.equal(innerHtmlUses(bytes), 0, path);
  });

  test("the innerHTML scan finds it in text and in binary bytes", () => {
    assert.equal(innerHtmlUses(Buffer.from("root.innerHTML = html; el.innerHTML += x;")), 2);
    assert.equal(innerHtmlUses(Buffer.from([0, 255, ...Buffer.from("innerHTML"), 1])), 1);
    assert.equal(innerHtmlUses(Buffer.from("root.textContent = text; innerText")), 0);
  });

  test("two builds in two folders are byte-identical", () => {
    assert.deepEqual(treeDifferences(first, second), []);
  });

  test("the comparison reports a changed byte, a missing file and an extra file", () => {
    const a: Tree = new Map([
      ["index.html", Buffer.from("<p>a</p>")],
      ["gone.html", Buffer.from("")],
    ]);
    const b: Tree = new Map([
      ["index.html", Buffer.from("<p>b</p>")],
      ["new.html", Buffer.from("")],
    ]);
    assert.deepEqual(treeDifferences(a, b), [
      "gone.html: only in the first build",
      "index.html: bytes differ",
      "new.html: only in the second build",
    ]);
    assert.deepEqual(treeDifferences(a, new Map(a)), []);
  });

  test("no HTML file has a reserved attribute on an element", () => {
    for (const [path, html] of htmlFiles(first)) assert.deepEqual(reservedAttributes(html), [], path);
  });

  test("the reserved attribute scan finds every name of SPEC 7.5 on an element, and not in text or values", () => {
    for (const name of reservedNames) {
      assert.deepEqual(reservedAttributes(`<div class="a" ${name}="1">x</div>`), [`<div ${name}>`]);
      assert.deepEqual(reservedAttributes(`<p ${name.toUpperCase()}>x</p>`), [`<p ${name}>`]);
      assert.deepEqual(reservedAttributes(`<p title="${name}=1">${name}="2"</p>`), []);
    }
    assert.deepEqual(reservedAttributes('<a data-cc="1" data-count href="/">x</a>'), []);
    assert.deepEqual(reservedAttributes("<input data-k disabled>"), ["<input data-k>"]);
  });
});

describe("the package's dependencies", () => {
  test("dependencies in package.json holds esbuild and typescript only", () => {
    const manifest = JSON.parse(readFileSync(join(repoRoot, "package.json"), "utf8"));
    assert.deepEqual(dependencyProblems(manifest), []);
  });

  test("the dependency check reports an extra package and a missing one", () => {
    assert.deepEqual(dependencyProblems({ dependencies: { esbuild: "1", typescript: "7", lodash: "4" } }), [
      "not allowed: lodash",
    ]);
    assert.deepEqual(dependencyProblems({ dependencies: { esbuild: "1" } }), ["missing typescript"]);
    assert.deepEqual(dependencyProblems({}), ["missing esbuild", "missing typescript"]);
  });
});

const biome = fileURLToPath(new URL("../node_modules/@biomejs/biome/bin/biome", import.meta.url));
const biomeConfig = fileURLToPath(new URL("../biome.json", import.meta.url));

describe("only src/compiler/ts/ imports typescript", () => {
  let site = "";

  before(() => {
    site = mkdtempSync(join(tmpdir(), "statosphere-lint-"));
    copyFileSync(biomeConfig, join(site, "biome.json"));
  });

  after(() => {
    rmSync(site, { recursive: true, force: true });
  });

  function lint(filePath: string, source: string) {
    const absolute = join(site, filePath);
    mkdirSync(dirname(absolute), { recursive: true });
    writeFileSync(absolute, source);
    const result = spawnSync(process.execPath, [biome, "lint", "--colors=off", filePath], {
      cwd: site,
      encoding: "utf8",
    });
    return { status: result.status, output: `${result.stdout}${result.stderr}` };
  }

  const imports = [
    'import ts from "typescript";\nexport const k = ts;\n',
    'import { SyntaxKind } from "typescript/lib/typescript";\nexport const k = SyntaxKind;\n',
    'import type { Node } from "typescript";\nexport type N = Node;\n',
    'export { createProgram } from "typescript";\n',
  ];

  for (const [index, source] of imports.entries()) {
    const first = source.split("\n")[0];

    test(`refused outside src/compiler/ts/: ${first}`, () => {
      for (const folder of ["src/compiler/analyse", "src/compiler", "src", "test", "scripts"]) {
        const { status, output } = lint(`${folder}/probe${index}.ts`, source);
        assert.notEqual(status, 0, `${folder} accepted it:\n${output}`);
        assert.match(output, /lint\/style\/noRestrictedImports/, output);
      }
    });

    test(`accepted inside src/compiler/ts/: ${first}`, () => {
      const { status, output } = lint(`src/compiler/ts/probe${index}.ts`, source);
      assert.equal(status, 0, output);
      assert.doesNotMatch(output, /noRestrictedImports/, output);
    });
  }
});
