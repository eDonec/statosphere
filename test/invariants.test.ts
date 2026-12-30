import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { type BuildOptions, build as esbuild } from "esbuild";
import { build } from "../src/build/index.ts";
import { compileSite } from "../src/cli/commands/check.ts";
import { listFiles } from "../src/build/write.ts";
import { bindingStatement, rowUrlLines } from "../src/compiler/emit-client/bindings.ts";
import { compilerAttributes, voidElements } from "../src/compiler/html-tables.ts";
import { runes } from "../src/compiler/ts/nodes.ts";
import { openEmitter } from "./helpers/emit.ts";
import { freeNames, pageNames } from "./helpers/free-names.ts";
import { copySite, removeSite, repoRoot } from "./helpers/site.ts";
import { strayValues } from "./helpers/slots.ts";

type Tree = ReadonlyMap<string, Buffer>;

const exampleSite = join(repoRoot, "examples", "site");

function scriptElements(html: string): number {
  return html.match(/<script[\s/>]/gi)?.length ?? 0;
}

function compilerScripts(html: string): number {
  return (html.match(/<script type="module">|<link rel="modulepreload"|<script>document\.currentScript\.remove\(\)<\/script>/g) ?? []).length;
}

function staticPageScripts(html: string): number {
  return /\sdata-c=/.test(html) ? 0 : compilerScripts(html);
}

interface Element {
  tag: string;
  attributes: ReadonlyMap<string, string>;
  ancestors: readonly Element[];
}

function elements(html: string): Element[] {
  const found: Element[] = [];
  const open: Element[] = [];
  const tags = /<(\/?)([a-zA-Z][^\s/>]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
  for (let match = tags.exec(html); match !== null; match = tags.exec(html)) {
    const tag = (match[2] ?? "").toLowerCase();
    if (match[1] === "/") {
      const at = open.map((element) => element.tag).lastIndexOf(tag);
      if (at !== -1) open.length = at;
      continue;
    }
    const attributes = new Map<string, string>();
    for (const attribute of (match[3] ?? "").matchAll(/([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)) {
      attributes.set((attribute[1] ?? "").toLowerCase(), attribute[2] ?? attribute[3] ?? attribute[4] ?? "");
    }
    const element = { tag, attributes, ancestors: [...open] };
    found.push(element);
    if (tag === "script" || tag === "style") {
      const end = html.toLowerCase().indexOf(`</${tag}`, tags.lastIndex);
      tags.lastIndex = end === -1 ? html.length : end;
    }
    if (!voidElements.has(tag) && !(match[3] ?? "").trimEnd().endsWith("/")) open.push(element);
  }
  return found;
}

// The rows of a client list are the run of elements that ends at the row template of the same parent.
function isListRow(all: readonly Element[], row: Element): boolean {
  const parent = row.ancestors.at(-1);
  const next = all.slice(all.indexOf(row) + 1).find((other) => other.ancestors.at(-1) === parent && !other.attributes.has("data-k"));
  return next?.tag === "template" && next.attributes.has("data-t");
}

// The client reads a side that is shown as the node right before its template, so no text may stand between them.
function standsAfterItsSide(html: string, all: readonly Element[], template: Element): boolean {
  const parent = template.ancestors.at(-1);
  const marker = template.attributes.get("data-t");
  const earlier = all.slice(0, all.indexOf(template)).filter((other) => parent !== undefined && other.ancestors.includes(parent));
  const before = earlier.findLast((other) => other.ancestors.at(-1) === parent);
  const marked = earlier.filter((other) => other.attributes.get("data-r") === marker);
  const isSide = before !== undefined && (marked.includes(before) || (marked.length === 0 && !before.attributes.has("data-r")));
  return isSide && !new RegExp(`[^>]<template data-t="${marker}"></template>`).test(html);
}

function markerProblems(html: string): string[] {
  const problems: string[] = [];
  const all = elements(html);
  for (const element of all) {
    const has = (name: string): boolean => element.attributes.has(name);
    for (const name of ["data-b", "data-p", "data-l", "data-w", "data-u", "data-enhanced"]) {
      if (has(name) && !has("data-c")) problems.push(`<${element.tag} ${name}> without data-c`);
    }
    const inner = [...(element.attributes.get("data-b") ?? "").split(" "), element.attributes.get("data-u") ?? ""];
    for (const name of element.attributes.keys()) {
      if (name.startsWith("data-p-") && !inner.some((id) => id.toLowerCase() === name.slice(7))) problems.push(`<${element.tag} ${name}> names no component of its data-b and no behaviour of its data-u`);
      if (name.startsWith("data-l-") && element.attributes.get("data-u")?.toLowerCase() !== name.slice(7)) problems.push(`<${element.tag} ${name}> names no behaviour of its data-u`);
    }
    for (const name of ["data-i", "data-v"]) {
      if (has(name) && !has("data-r") && !has("data-o")) problems.push(`<${element.tag} ${name}> without data-r`);
    }
    if (has("data-d")) {
      const root = element.ancestors.at(-1)?.attributes;
      if (element.tag !== "script" || element.attributes.get("type") !== "application/json") problems.push(`<${element.tag} data-d> is not a JSON script`);
      if (root?.has("data-c") !== true || root.has("data-p")) problems.push(`<${element.tag} data-d> is not the only data of the root it is a child of`);
    }
    const load = element.attributes.get("data-l");
    if (load !== undefined && !/^(visible|idle|interact|interact:.+|media:.*\S.*)$/s.test(load)) problems.push(`<${element.tag} data-l="${load}"> is no load strategy`);
    if (has("data-h")) problems.push(`<${element.tag} data-h> is a hole, which only a mount has`);
    if (has("data-k") && !isListRow(all, element)) problems.push(`<${element.tag} data-k> is not a row before its template`);
    if (has("data-t") && element.tag !== "template") problems.push(`<${element.tag} data-t> is not a template`);
    if (has("data-t") && !all.some((other) => other.ancestors.includes(element)) && !standsAfterItsSide(html, all, element)) {
      problems.push(`<${element.tag} data-t="${element.attributes.get("data-t")}"> is empty and not right after its side`);
    }
    for (const name of ["data-r", "data-t"]) {
      const marker = element.attributes.get(name);
      if (marker === undefined) continue;
      const parents = new Set([undefined, ...element.ancestors]);
      const before = all.slice(0, all.indexOf(element)).filter((other) => other.tag === "template" && other.attributes.has("data-c") && parents.has(other.ancestors.at(-1)));
      const roots = [...before, ...element.ancestors].flatMap((ancestor) => [ancestor.attributes.get("data-c") ?? [], (ancestor.attributes.get("data-b") ?? "").split(" ").filter(Boolean)].flat()).reverse();
      const id = roots[0];
      if (!roots.some((root) => new RegExp(`^${root}[0-9]+$`).test(marker))) {
        const of = id === undefined ? "any root" : `"${id}"`;
        problems.push(`<${element.tag} ${name}="${marker}"> is not a marker of ${of}`);
      }
    }
  }
  return problems;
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

function runeCalls(code: string): string[] {
  return [...code.matchAll(/(?<![\w$.])(\$\w+)(?:\.\w+)?\(/g)].map(([, name]) => name as string).filter((name) => (runes as readonly string[]).includes(name));
}

function callEnd(code: string, open: number): number {
  const token = /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`|[()]/g;
  token.lastIndex = open;
  let depth = 0;
  for (let match = token.exec(code); match !== null; match = token.exec(code)) {
    if (match[0] === "(") depth += 1;
    if (match[0] === ")") depth -= 1;
    if (depth === 0) return token.lastIndex;
  }
  return code.length;
}

// Takes out each address that is loaded, `{ const $u = $safeUrl(…); … }`, where the call is all that `$u` is given.
function withoutLoaded(code: string): string {
  const start = "{ const $u = $safeUrl(";
  const rest = /^; \$u === (\$\w+)\.getAttribute\(("[^"]+")\) \|\| \1\.setAttribute\(\2, \$u\); \}/;
  const [before = "", ...blocks] = code.split(start);
  return before + blocks.map((block) => {
    const after = block.slice(callEnd(`(${block}`, 0) - 1);
    return rest.test(after) ? after.replace(rest, "") : start + block;
  }).join("");
}

function uncheckedUrls(code: string): string[] {
  const compared = /if \(\((\$u\d*) = \$safeUrl\(\1 === true \? "" : `\$\{\1\}`, (?:[01]|\$media)\)\) !== (\$\w+)\.getAttribute\(("[^"]+"|\$name)\)\) \2\.setAttribute\(\3, \1\);/g;
  return [...withoutLoaded(code.replace(compared, "")).matchAll(/\.setAttribute\((?:"(href|src|data|action|formaction|poster|xlink:href)"|(\$name)),(?!\s*\$safeUrl\()/gi)].map((match) => (match[1] ?? match[2]) as string);
}

// `data-x` stands on a root alone. A `data-o` may stand where a component has nothing live, and names a root the page opened before it.
function misplacedShared(html: string): string[] {
  const found: string[] = [];
  const opened = new Set<string>();
  for (const tag of html.matchAll(/<([a-zA-Z][^\s/>]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g)) {
    const attributes = new Map([...(tag[2] ?? "").matchAll(/([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'[^']*'|[^\s"'=<>`]+))?/g)].map((attribute) => [(attribute[1] ?? "").toLowerCase(), attribute[2] ?? ""]));
    const root = attributes.get("data-c");
    const owner = attributes.get("data-o");
    const ends = tag[1] === "template" && attributes.get("data-x")?.split(" ").every((id) => id.startsWith("/") && opened.has(id.slice(1)));
    const isGiven = owner !== undefined && opened.has(owner.replace(/\.?[0-9]+$/, ""));
    for (const name of ["data-x", "data-o"]) if (attributes.has(name) && root === undefined && !ends && !(name === "data-o" && isGiven)) found.push(`<${tag[1]} ${name}>`);
    if (owner !== undefined && !isGiven) found.push(`<${tag[1]} data-o> names no root around it`);
    for (const id of [root ?? [], (attributes.get("data-x") ?? "").split(" ")].flat()) opened.add(id);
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

  test("the build writes the ten pages, 404.html, a redirect, sitemap.xml, the files of public/, the manifest and one stylesheet", () => {
    const paths = [...first.keys()];
    assert.deepEqual(
      paths.filter((path) => !path.startsWith("_stato/")),
      [
        "404.html",
        "about-us/index.html",
        "about/index.html",
        "api/products.json",
        "blog/first-post/index.html",
        "blog/second-post/index.html",
        "blog/third-post/index.html",
        "cart/index.html",
        "configure/index.html",
        "index.html",
        "media/index.html",
        "people/index.html",
        "products/built.png",
        "products/fresh.png",
        "robots.txt",
        "shop/index.html",
        "sitemap.xml",
        "stato-manifest.json",
      ],
    );
    assert.equal(paths.filter((path) => /^_stato\/site-[A-Z0-9]{8}\.css$/.test(path)).length, 1);
    assert.equal(paths.filter((path) => /^_stato\/clip-[A-Z0-9]{8}\.mp4$/.test(path)).length, 1);
  });

  test("no page with no live component has a script or preload the compiler adds, and a page with one has one entry", () => {
    const pages = htmlFiles(first);
    assert.ok(pages.some(([, html]) => /\sdata-c=/.test(html)), "the site has a page with a live component");
    for (const [path, html] of pages) {
      assert.equal(staticPageScripts(html), 0, path);
      if (/\sdata-c=/.test(html)) assert.equal(html.match(/<script type="module">/g)?.length, 1, path);
    }
    const about = first.get("about/index.html")?.toString("utf8") ?? "";
    assert.match(about, /<h1>About this site<\/h1>.*<h2>Where to go next<\/h2>/s);
    assert.equal(scriptElements(first.get("about/index.html")?.toString("utf8") ?? "<script>"), 0);
  });

  test("the static-page scan finds the compiler's entry and preloads, and passes an author script and a live page", () => {
    assert.equal(staticPageScripts('<head><link rel="modulepreload" href="/_stato/a.js"><script type="module">x</script></head>'), 2);
    assert.equal(staticPageScripts("<body><p>x</p><script>document.currentScript.remove()</script></body>"), 1);
    assert.equal(staticPageScripts('<script type="application/ld+json">{}</script><p>&lt;script type="module"&gt;</p>'), 0);
    assert.equal(staticPageScripts('<script type="module">x</script><div data-c="abcd"></div>'), 0);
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

  test("no script of the output calls a rune", () => {
    const scripts = [...first].filter(([path]) => path.endsWith(".js"));
    assert.ok(scripts.length > 0);
    for (const [path, bytes] of scripts) assert.deepEqual(runeCalls(bytes.toString("utf8")), [], path);
  });

  test("the rune scan finds a call, and not a member or a longer name", () => {
    assert.deepEqual(runeCalls("export const a=$store({n:1});let c=$context.live();x=y+$state(1)"), ["$store", "$context", "$state"]);
    assert.deepEqual(runeCalls("a.$store(1);$stores(2);x$store(3);$store;"), []);
  });

  test("no script of the output, and no client code of a fixture, reads a name that nothing declares", () => {
    const folder = join(repoRoot, "fixtures");
    const reviewed = listFiles(folder).filter((path) => /[\\/]client\.ts$/.test(path));
    const scripts = [...first].filter(([path]) => path.endsWith(".js"));
    assert.ok(reviewed.length > 50 && scripts.length > 0);
    assert.deepEqual(freeNames(new Map([...scripts.map(([path, bytes]) => [path, bytes.toString("utf8")] as const), ...reviewed.map((path) => [path, readFileSync(join(folder, path), "utf8")] as const)])), []);
  });

  test("the scan of names finds one that is read, written, or given as a field, and passes what is declared, imported or of the browser", () => {
    const lost = `import { $consume } from "stato:helper/context";
const read = (k: number): boolean => Object.is(k, k = data.value);
const set = ($v: number): void => { $out |= $v; };
{ const inner = 1; read(inner); }
export const all = { read, set, open, was: typeof gone, inner, again: $consume };
`;
    assert.deepEqual(freeNames(new Map([["a.ts", lost]])), ["a.ts: $out", "a.ts: data", "a.ts: gone", "a.ts: inner", "a.ts: open"]);
    const sound = `import type { Kind } from "./kind.ts";
import { $on } from "stato:helper/events";
var late = 1;
export function f(this: Kind, { a = late, ...rest }: Kind) { try { $on(a, rest, arguments, g); } catch (error) { console.error(error); } }
function g(): Promise<Missing> { return new Promise((done) => setTimeout(done, 1, document.title, location.href)); }
`;
    assert.deepEqual(freeNames(new Map([["a.ts", sound], ["b.ts", "export const n = a;"]])), ["b.ts: a"]);
    assert.deepEqual(freeNames(new Map([["page.ts", `export default [${pageNames.join(", ")}];`]])), []);
    assert.throws(() => freeNames(new Map([["c.ts", "a?\n.b"]])), /c\.ts/);
    assert.deepEqual(freeNames(new Map([["c.ts", "const a = 1; export { a, lost as b, type Kind }; export { c } from \"./c.ts\";"], ["d.ts", "Object.is(k, 1); let k = 0;"], ["e.js", "const a = 1, c = 2; export default a<lost>(c);"]])), ["c.ts: lost", "d.ts: k", "e.js: lost"]);
    const named = new Map([["f.ts", "export const n = history.value + location.href;"], ["g.ts", "history.back();"]]);
    assert.deepEqual(freeNames(named), []);
    assert.deepEqual(freeNames(named, new Map([["f.ts", new Set(["history"])]])), ["f.ts: history"]);
  });

  test("every first value that a script of an example reads has the number under which the server writes it", async () => {
    let count = 0;
    for (const [name, skip] of [["site", []], ["todomvc", []], ["block-kit", ["editor"]], ["edge-cases", []]] as const) {
      const root = copySite(`stray-${name}`, join(repoRoot, "examples", name), ["node_modules", "dist", "package-lock.json", ...skip]);
      const { server } = await compileSite(root, undefined, { types: false });
      removeSite(`stray-${name}`);
      assert.ok(server !== undefined, name);
      for (const { model } of server.models.values()) {
        assert.deepEqual(strayValues(model), [], `${name}/${model.file}`);
        count += model.components.flatMap(({ states }) => states.filter(({ capture }) => capture !== undefined)).length;
      }
    }
    assert.ok(count > 0);
  });

  test("the check of numbers finds a value that was dropped, one that has the number of another, and a gap", () => {
    const emitter = openEmitter("stray-values", { "a.tsx": 'export function Two({ first, second, third }: { first: string; second: number; third: string }) {\n  let one = $state(first);\n  let two = $state(second);\n  return <button type="button" onClick={() => { one += third; two += 1; }}>{one}{two}</button>;\n}\n' });
    const { model } = emitter.emit("a.tsx");
    emitter.close();
    const [two] = model?.components ?? [];
    assert.ok(two !== undefined);
    const [first, second, third] = two.captures;
    assert.ok(first !== undefined && second !== undefined && third !== undefined);
    const found = (captures: typeof two.captures, states = two.states) => strayValues({ components: [{ ...two, captures, states }] });
    assert.deepEqual(found(two.captures), []);
    // `one` keeps the number of a capture that is gone, and `second` moved up to it.
    assert.deepEqual(found([{ ...second, slot: 0 }, { ...third, slot: 1 }], two.states.map((state) => (state.capture === 1 ? { ...state, capture: 0 } : state))), ["Two: one", "Two: two"]);
    assert.deepEqual(found([first]), ["Two: two"]);
    assert.deepEqual(found([first, second, { ...third, slot: 3 }]), ["Two: a number is left out"]);
  });

  test("every URL attribute a fixture's client code sets goes through safeUrl", () => {
    const folder = join(repoRoot, "fixtures");
    const files = readdirSync(folder)
      .map((name) => join(folder, name, "client.ts"))
      .filter((file) => existsSync(file));
    assert.ok(files.some((file) => readFileSync(file, "utf8").includes('.setAttribute("href", $safeUrl(')));
    for (const file of files) assert.deepEqual(uncheckedUrls(readFileSync(file, "utf8")), [], file);
  });

  test("the URL scan finds an attribute set without safeUrl, and passes a checked one and other names", () => {
    assert.deepEqual(uncheckedUrls('$e0.setAttribute("href", to);\n$e1.setAttribute("SRC",(a, $safeUrl(b, 1)));'), ["href", "SRC"]);
    assert.deepEqual(uncheckedUrls('$e0.setAttribute("href", $safeUrl(to, 0)); $e1.setAttribute("srcset", a); $e2.setAttribute("title", b);'), []);
  });

  test("the URL scan reads the form of an address that is loaded, and finds one that is not checked", () => {
    const code = bindingStatement({ kind: "url", name: "src", media: true }, "string", true, "$e0", "to");
    assert.ok(code.includes("$safeUrl(to, 1)"));
    assert.deepEqual(uncheckedUrls(code), []);
    assert.deepEqual(uncheckedUrls(code.replace("$safeUrl(to, 1)", "to")), ["src"]);
    assert.deepEqual(uncheckedUrls(code.replace('"src", $u)', '"src", to)')), ["src"]);
    for (const joined of ["$safeUrl(a, 1) + raw(to, 1)", "$safeUrl(a, 1) && pick(to, 0)"]) assert.deepEqual(uncheckedUrls(code.replace("$safeUrl(to, 1)", joined)), ["src"], joined);
    for (const value of ['on ? "/a;x=1" : "/b)"', "(a, b)(`)`)"]) assert.deepEqual(uncheckedUrls(code.replace("(to, 1)", `(${value}, 1)`)), [], value);
    assert.deepEqual(uncheckedUrls(`${code} $e0.setAttribute("src", to); $e1.setAttribute("data", to);`), ["src", "data"]);
  });

  test("the URL scan reads the form that compares and the function a row's attributes share", () => {
    const [removed, set] = rowUrlLines("$row", '"href"', "$u0", "0");
    const inPlace = `let $u0 = p.url;\n${removed}\n${set}`;
    const shared = `const $url = ($el, $name, $u, $media) => {\n${rowUrlLines("$el", "$name", "$u", "$media").join("\n")}\n};\n$url($row, "href", p.url, 0);`;
    for (const code of [inPlace, shared]) {
      assert.ok(code.includes("$safeUrl("));
      assert.deepEqual(uncheckedUrls(code), []);
    }
    const unchecked = (code: string): string => code.replace(/\$safeUrl\((.*?`), [^)]+\)/, "($1)");
    assert.deepEqual(uncheckedUrls(unchecked(inPlace)), ["href"]);
    assert.deepEqual(uncheckedUrls(unchecked(shared)), ["$name"]);
    assert.deepEqual(uncheckedUrls(`${shared}\n$e2.setAttribute("src", p.image);`), ["src"]);
    assert.deepEqual(uncheckedUrls(inPlace.replace("setAttribute(\"href\", $u0)", 'setAttribute("src", $u1)')), ["src"]);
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

  test("every reserved attribute sits where its owner puts it, and the names of later milestones appear nowhere", () => {
    const pages = [...htmlFiles(first), ...fixturePages()];
    for (const form of ['data-r="', 'data-t="', "data-d>"]) assert.ok(pages.some(([, html]) => html.includes(` ${form}`)), `a page has ${form}`);
    for (const form of ["visible", "idle", "interact", "media:"]) assert.ok(pages.some(([, html]) => html.includes(` data-l="${form}`)), `the site has data-l="${form}"`);
    const templates = elements(first.get("media/index.html")?.toString("utf8") ?? "").filter(({ attributes }) => attributes.has("data-t"));
    assert.deepEqual(templates.map(({ tag }) => tag), Array(5).fill("template"));
    for (const [path, html] of pages) {
      assert.deepEqual(markerProblems(html), [], path);
      assert.deepEqual(misplacedShared(html), [], path);
    }
  });

  test("the marker scan finds data-p, data-l, data-enhanced, data-i and data-v without their owner, a data-r or data-t of no root it sits in, and a data-d out of place", () => {
    const island = '<script type="application/json" data-d>[1]</script>';
    const misplaced = "<script data-d> is not the only data of the root it is a child of";
    assert.deepEqual(markerProblems(`<div data-c="abcd"><b>b</b>${island}</div>`), []);
    assert.deepEqual(markerProblems(`<div data-c="abcd" data-p="[1]">${island}</div>`), [misplaced]);
    assert.deepEqual(markerProblems(`<div data-c="abcd"><p>${island}</p></div>${island}`), [misplaced, misplaced]);
    assert.deepEqual(markerProblems('<div data-c="abcd"><p data-d></p><script data-d></script></div>'), ["<p data-d> is not a JSON script", "<script data-d> is not a JSON script"]);
    assert.deepEqual(markerProblems('<div data-c="abcd" data-p="[1]" data-enhanced><b data-r="abcd0" data-i="0" data-v="x">b</b></div>'), []);
    assert.deepEqual(markerProblems('<div data-c="abcd"><div data-c="wxyz"><i data-r="wxyz12">i</i></div><br><b data-r="abcd1">b</b></div>'), []);
    assert.deepEqual(markerProblems('<div data-c="abcd"><div data-c="wxyz"><i data-r="abcd2">i</i></div></div>'), []);
    assert.deepEqual(markerProblems('<p data-p="[]" data-enhanced>p</p>'), ["<p data-p> without data-c", "<p data-enhanced> without data-c"]);
    assert.deepEqual(markerProblems('<div data-c="abcd"><b data-i="0" data-v="x">b</b></div>'), [
      "<b data-i> without data-r",
      "<b data-v> without data-r",
    ]);
    for (const value of ["visible", "idle", "interact", "media:(width &gt; 40rem)"]) assert.deepEqual(markerProblems(`<p data-c="abcd" data-l="${value}">p</p>`), []);
    assert.deepEqual(markerProblems('<p data-l="idle">p</p>'), ["<p data-l> without data-c"]);
    assert.deepEqual(markerProblems('<p data-w="abcd">p</p>'), ["<p data-w> without data-c"]);
    assert.deepEqual(markerProblems('<p data-c="abcd" data-l="interact:id">p</p>'), []);
    for (const value of ["", "eager", "media:", "media: ", "visible idle", "Idle"]) {
      assert.deepEqual(markerProblems(`<p data-c="abcd" data-l="${value}">p</p>`), [`<p data-l="${value}"> is no load strategy`]);
    }
    assert.deepEqual(markerProblems('<p data-h="title">p</p>'), ["<p data-h> is a hole, which only a mount has"]);
    assert.deepEqual(markerProblems('<b data-r="abcd0">b</b>'), ['<b data-r="abcd0"> is not a marker of any root']);
    assert.deepEqual(markerProblems('<div data-c="abcd"><div data-c="wxyz"></div><b data-r="wxyz0">b</b><i data-r="abcd0x">i</i></div>'), [
      '<b data-r="wxyz0"> is not a marker of "abcd"',
      '<i data-r="abcd0x"> is not a marker of "abcd"',
    ]);
    const branch = (tag: string, side: string): string => `<div data-c="abcd"><${tag} data-t="${side}"><p data-r="${side}">x</p></${tag}></div>`;
    assert.deepEqual(markerProblems(branch("template", "abcd0")), []);
    assert.deepEqual(markerProblems(branch("div", "abcd0")), ["<div data-t> is not a template"]);
    assert.deepEqual(markerProblems(branch("template", "wxyz0")), [
      '<template data-t="wxyz0"> is not a marker of "abcd"',
      '<p data-r="wxyz0"> is not a marker of "abcd"',
    ]);
    assert.deepEqual(markerProblems('<template data-t="abcd0"><p>x</p></template>'), ['<template data-t="abcd0"> is not a marker of any root']);
    assert.deepEqual(markerProblems('<div data-c="abcd"><script>"<b data-r=x>"</script><b data-r="abcd0">b</b></div>'), []);
  });

  test("the marker scan finds a data-k that no row template of the same parent follows", () => {
    const template = '<template data-t="abcd0"><li></li></template>';
    const list = (inner: string): string => `<ul data-c="abcd">${inner}</ul>`;
    assert.deepEqual(markerProblems(list(`<li>x</li><li data-k="a &amp; b"><b>x</b></li><li data-k="">y</li>${template}<li>z</li>`)), []);
    const problem = "<li data-k> is not a row before its template";
    assert.deepEqual(markerProblems(list('<li data-k="a">x</li>')), [problem]);
    assert.deepEqual(markerProblems(list(`<li data-k="a">x</li><li>y</li>${template}`)), [problem]);
    assert.deepEqual(markerProblems(list(`${template}<li data-k="a">x</li>`)), [problem]);
    assert.deepEqual(markerProblems(list(`<li><p data-k="a">x</p></li>${template}`)), ["<p data-k> is not a row before its template"]);
    assert.ok(fixturePages().some(([, html]) => html.includes(' data-k="')), "a fixture page has rows of a client list");
  });

  test("the marker scan finds an empty template that is not right after the side it stands for", () => {
    const row = (inner: string): string => `<ul data-c="abcd"><li>${inner}</li></ul>`;
    const empty = '<template data-t="abcd1"></template>';
    const problem = '<template data-t="abcd1"> is empty and not right after its side';
    assert.deepEqual(markerProblems(row(`<b data-r="abcd1">x</b>${empty}`)), []);
    assert.deepEqual(markerProblems(row(`<img data-r="abcd1">${empty}`)), []);
    assert.deepEqual(markerProblems(row(`<b>x</b>${empty}`)), []);
    for (const before of ["", "x", "<b>x</b> ", '<b data-r="abcd1">x</b> ', '<b data-r="abcd2">x</b>', '<b data-r="abcd1">x</b><i>y</i>', '<p><b data-r="abcd1">x</b></p>']) {
      assert.deepEqual(markerProblems(row(before + empty)), [problem]);
    }
    assert.ok(fixturePages().some(([, html]) => /<template data-t="[^"]*"><\/template>/.test(html)), "a fixture page has a side that is shown in a row");
  });

  test("the scan of data-x and data-o finds one off a root and a data-o with no owner, and not in text or values", () => {
    for (const name of ["data-x", "data-o"]) {
      assert.equal(misplacedShared(`<div class="a" ${name}="p1">x</div>`)[0], `<div ${name}>`);
      assert.equal(misplacedShared(`<p ${name.toUpperCase()}>x</p>`)[0], `<p ${name}>`);
      assert.deepEqual(misplacedShared(`<p title="${name}=1">${name}="2"</p>`), []);
    }
    assert.deepEqual(misplacedShared('<i data-c="p" data-x="k l"><b data-c="q" data-o="p1">x</b></i>'), []);
    assert.deepEqual(misplacedShared('<template data-c="p" data-x="k"></template><template data-x="/p /k"></template>'), []);
    assert.deepEqual(misplacedShared('<template data-x="/p"></template>'), ["<template data-x>"]);
    assert.deepEqual(misplacedShared('<i data-c="p"><a data-o="p1">x</a><template data-o="p2"></template></i>'), []);
    assert.deepEqual(misplacedShared('<b data-c="q" data-o="p1">x</b>'), ["<b data-o> names no root around it"]);
    assert.deepEqual(["data-x", "data-o", "data-c", "data-b", "data-d", "data-p", "data-l", "data-w", "data-u", "data-r", "data-t", "data-i", "data-v", "data-k", "data-h", "data-enhanced"].sort(), [...compilerAttributes].sort());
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
    cpSync(join(repoRoot, "lint-rules"), join(site, "lint-rules"), { recursive: true });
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

describe("what statosphere/library imports", () => {
  const outside = async (entry: Pick<BuildOptions, "entryPoints" | "stdin">): Promise<string[]> => {
    const { metafile } = await esbuild({ ...entry, bundle: true, write: false, format: "esm", platform: "node", packages: "external", metafile: true, logLevel: "silent" });
    const found = Object.values(metafile.inputs).flatMap(({ imports }) => imports.filter(({ external }) => external).map(({ path }) => path));
    return [...new Set(found)].filter((path) => path !== "node:crypto").sort();
  };

  test("is its own code and node:crypto: no compiler, bundler, file, process or worker", async () => {
    assert.deepEqual(await outside({ entryPoints: [join(repoRoot, "src", "library", "index.ts")] }), []);
  });

  test("the check finds a package, a Node module and a dynamic import, also through another file", async () => {
    const contents = 'export * from "./src/config/library.ts"; import "typescript"; import { createHash } from "node:crypto"; export const later = () => [import("esbuild"), createHash("sha256")];';
    assert.deepEqual(await outside({ stdin: { contents, resolveDir: repoRoot, loader: "ts" } }), ["esbuild", "node:fs", "node:path", "typescript"]);
  });
});

describe("the render code, which also runs in an editor", () => {
  const inBrowser = async (entry: Pick<BuildOptions, "entryPoints" | "stdin">): Promise<string[]> => {
    const { metafile, outputFiles } = await esbuild({ ...entry, bundle: true, write: false, outdir: repoRoot, format: "esm", platform: "neutral", packages: "external", metafile: true, logLevel: "silent" });
    const modules = Object.values(metafile.inputs).flatMap(({ imports }) => imports.filter(({ external }) => external).map(({ path }) => path));
    const globals = [...(outputFiles ?? []).map(({ text }) => text).join("").matchAll(/\b(?:Buffer|process|setImmediate|__dirname)\b/g)].map(([name]) => name);
    return [...new Set([...modules, ...globals])].sort();
  };

  for (const entry of ["render", "mount"]) {
    test(`statosphere/${entry} uses nothing of Node`, async () => {
      assert.deepEqual(await inBrowser({ entryPoints: [join(repoRoot, "src", entry, "index.ts")] }), []);
    });
  }

  test("the check finds a module and a global of Node", async () => {
    const contents = 'import { createHash } from "node:crypto"; console.log(createHash("sha256"), Buffer.from("a"));';
    assert.deepEqual(await inBrowser({ stdin: { contents, resolveDir: repoRoot, loader: "ts" } }), ["Buffer", "node:crypto"]);
  });
});
