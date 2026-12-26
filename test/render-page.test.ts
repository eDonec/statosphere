import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { type LibraryManifest, type RenderedPage, renderPage } from "../dist/library/index.js";
import { blocks, buildOk, libraryFiles, loadLibrary } from "./helpers/library.ts";
import { removeSite, repoRoot, writeSite } from "./helpers/site.ts";

interface Node {
  type: string;
  props?: Record<string, unknown>;
  children?: Node[];
}
type Component = (props: Record<string, unknown>) => unknown;
interface Blocks {
  Page: (props: { title: string; nodes: Node[] }) => unknown;
  [name: string]: Component | unknown;
}

const files: Readonly<Record<string, string>> = {
  ...blocks,
  "src/index.ts": `export { Page } from "./page";\nexport * from "./cases";\n`,
  "src/cases.tsx": `
import { Head } from "statosphere";
import logo from "./logo it's.svg";
import { Counter } from "./counter";
const Theme = $context<string>();
const Reads = () => { const theme = $use(Theme); return <p>{theme}</p>; };
export const Bare = () => <p>no document</p>;
export const NoHead = () => <html><body></body></html>;
export const NoBody = () => <html><head></head></html>;
export const Shell = ({ children }: { children?: JSX.Element }) => <html><head><meta charset="utf-8" /></head><body>{children}</body></html>;
export const Nested = () => <Shell><p>in a shell</p></Shell>;
export const NoProvider = () => <Shell><Reads /></Shell>;
export const Throws = (): JSX.Element => { throw new TypeError("from the author"); };
export const Late = async ({ ms }: { ms: number }) => {
  await new Promise((done) => setTimeout(done, ms));
  return <Shell><p id={$id()}>{ms}</p><Counter start={ms} /></Shell>;
};
export const Lazy = () => <Shell><Counter start={1} load="visible" /></Shell>;
export const Bad = ({ value }: { value: number }) => <Shell><Counter start={value} /></Shell>;
export const Styled = () => <Shell><p style="color:red">x</p></Shell>;
export const Inline = () => <Shell><Head><link rel="icon" href={logo} /></Head><style>{\`a{background:url(\${logo})}\`}</style><script>{"self.a = 1"}</script></Shell>;
export const Links = ({ to }: { to: string }) => <Shell><a href={to}>a</a><a href="/about/">b</a></Shell>;
export const Titled = ({ lang }: { lang: string }) => <html lang={lang}><head><title>t</title></head><body></body></html>;
`,
};

const node = (type: string, props?: Record<string, unknown>, children?: Node[]): Node => ({ type, ...(props === undefined ? {} : { props }), ...(children === undefined ? {} : { children }) });
const plain = (text: string): string => text.replace(/-[A-Z0-9]{8}/g, "");

let library: LibraryManifest;
let module: Blocks;
let root: string;
before(async () => {
  root = writeSite("render-page", libraryFiles(files));
  await buildOk(root);
  ({ library, module } = await loadLibrary<Blocks>(root));
});
after(() => removeSite("render-page"));

const rendered = (name: string, props: Record<string, unknown> = {}, options: Partial<Parameters<typeof renderPage>[3]> = {}): Promise<RenderedPage> =>
  renderPage(library, module[name] as Component, props, { assets: "/a/", ...options });

const failure = async (page: Promise<unknown>): Promise<Error & { code?: string }> => {
  try {
    await page;
  } catch (error) {
    return error as Error & { code?: string };
  }
  throw new Error("The page was rendered.");
};

describe("renderPage", () => {
  test("writes a static page with its stylesheets and no script", async () => {
    const page = await renderPage(library, module.Page, { title: "One & two", nodes: [node("Card", { id: "c" }, [node("Card")])] }, { assets: "/a/" });
    assert.equal(
      plain(page.html),
      '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>One &amp; two</title><link rel="stylesheet" href="/a/card.css"><link rel="stylesheet" href="/a/page.css"></head><body><section id="c" class="card"><section class="card"></section></section></body></html>',
    );
    assert.deepEqual(page.files.map(plain), ["card.css", "dot & 1.svg", "page.css"]);
    assert.deepEqual([page.warnings, page.policy], [[], { scripts: [], styles: [] }]);
  });

  test("starts what a page holds and names nothing else", async () => {
    const page = await renderPage(library, module.Page, { title: "t", nodes: [node("Counter", { start: 2 })] }, { assets: "https://cdn.example/x" });
    assert.match(plain(page.html), /<link rel="modulepreload" href="https:\/\/cdn\.example\/x\/chunk\.js"><script type="module">import a from"https:\/\/cdn\.example\/x\/counter\.js";/);
    assert.deepEqual(page.files.map(plain), ["chunk.js", "counter.js", "logo it's.svg", "page.css"]);
    assert.deepEqual(page.files, [...page.files].sort());
  });

  test("a behaviour and an asset of the markup are among the files", async () => {
    const page = await renderPage(library, module.Page, { title: "t", nodes: [node("Hero", { link: "/x" })] }, { assets: "/a/" });
    assert.match(plain(page.html), /<img src="\/a\/logo%20it%27s\.svg" alt="">/);
    assert.deepEqual(page.files.map(plain), ["chunk.js", "grow_client.js", "logo it's.svg", "page.css"]);
  });

  test("every file it lists is in the folder of the library", async () => {
    const page = await renderPage(library, module.Page, { title: "t", nodes: ["Card", "Counter", "Hero"].map((type) => node(type, { start: 1, link: "/" })) }, { assets: "/a/" });
    for (const file of page.files) assert.ok(existsSync(join(root, "dist", library.assetsDir, file)), file);
  });

  test("a component that loads late is fetched from the same address", async () => {
    const { html, files: used } = await rendered("Lazy");
    assert.match(plain(html), /L=\{[a-z]{4}:"\/a\/counter\.js"\}/);
    assert.deepEqual(used.map(plain), ["chunk.js", "counter.js", "logo it's.svg"]);
  });

  test("an asset has its address in <Head> and in inline text too, and the hash is of the text as written", async () => {
    const { html, policy } = await rendered("Inline");
    assert.match(plain(html), /<link rel="icon" href="\/a\/logo%20it%27s\.svg">/);
    const style = /<style>([^<]*)<\/style>/.exec(html)?.[1] ?? "";
    assert.match(plain(style), /url\(\/a\/logo%20it%27s\.svg\)/);
    const hash = (text: string): string => `'sha256-${createHash("sha256").update(text).digest("base64")}'`;
    assert.deepEqual(policy, { scripts: [hash("self.a = 1")], styles: [hash(style)] });
  });

  test("the document may be written by a component the page uses", async () => {
    assert.match((await rendered("Nested")).html, /^<!doctype html><html><head><meta charset="utf-8"><\/head><body><p>in a shell<\/p>/);
  });

  test("links are left as they are, and safeUrl applies", async () => {
    const { html } = await rendered("Links", { to: "javascript:alert(1)" });
    assert.match(html, /<body><a href="[^"]*">a<\/a><a href="\/about\/">b<\/a>/);
    assert.doesNotMatch(html, /javascript:/);
  });

  test("a value cannot take the place of the head", async () => {
    const { html } = await rendered("Titled", { lang: ">\uE000head\uE001" });
    assert.match(html, /<html lang="&gt;\uE000head\uE001"><head><title>t<\/title>/);
  });

  test("pages rendered at the same time do not meet, and one page is the same bytes twice", async () => {
    const times = [30, 5, 15, 0];
    const together = await Promise.all(times.map((ms) => rendered("Late", { ms })));
    for (const [index, ms] of times.entries()) {
      const alone = await rendered("Late", { ms });
      assert.deepEqual(together[index], alone);
      assert.match(alone.html, new RegExp(`<p id="s1">${ms}</p>`));
    }
  });
});

describe("csp in renderPage", () => {
  test("writes no policy unless it is asked for", async () => {
    assert.doesNotMatch((await rendered("Lazy")).html, /Content-Security-Policy/);
    assert.doesNotMatch((await rendered("Lazy", {}, { csp: false })).html, /Content-Security-Policy/);
  });

  test("writes the default directives with the given ones over them, and the hashes of the page", async () => {
    const { html, policy } = await rendered("Lazy", {}, { csp: { "img-src": "*", "form-action": false } });
    const written = /<meta http-equiv="Content-Security-Policy" content="([^"]*)">/.exec(html)?.[1] ?? "";
    assert.match(written, /img-src \*/);
    assert.doesNotMatch(written, /form-action/);
    assert.equal(policy.scripts.length, 1);
    assert.ok(written.includes(policy.scripts[0] ?? "-"));
  });

  test("warns about a style attribute the policy blocks, and gives the warning its code", async () => {
    const { warnings } = await rendered("Styled", {}, { csp: { "style-src-attr": false } });
    assert.deepEqual(warnings.map(({ code }) => code), ["SS3010"]);
    assert.match(warnings[0]?.message ?? "", /^SS3010 {2}src\/cases\.tsx:1:1\n\n {2}The page `Styled` has a `style` attribute on `<p>`/);
  });

  test("refuses directives no policy can hold, as the config does", async () => {
    assert.match((await failure(rendered("Lazy", {}, { csp: { "img-src": "a; b" } }))).message, /^The option `csp` of renderPage has a "img-src" with a character/);
  });
});

describe("what stops renderPage", () => {
  for (const [name, message] of [
    ["Bare", /The component `Bare` does not write `<html>` as the outermost element/],
    ["NoHead", /The component `NoHead` writes no `<head>`/],
    ["NoBody", /The component `NoBody` writes no `<body>`/],
  ] as const) {
    test(`SS2004: ${name}`, async () => {
      const error = await failure(rendered(name));
      assert.equal(error.code, "SS2004");
      assert.match(error.message, message);
      assert.match(error.message, /Docs: https:\/\/statosphere\.dev\/diagnostics\/ss2004/);
    });
  }

  test("a diagnostic names the line and column of the author's file", async () => {
    const missing = await failure(rendered("NoProvider"));
    assert.equal(missing.code, "SS2050");
    assert.match(missing.message, /^SS2050 {2}src\/cases\.tsx:6:37\n/);
    const bad = await failure(rendered("Bad", { value: Number.NaN }));
    assert.equal(bad.code, "SS2020");
    assert.match(bad.message, /^SS2020 {2}src\/counter\.tsx:5:\d+\n/);
  });

  test("an error of the author's code is that error", async () => {
    const error = await failure(rendered("Throws"));
    assert.ok(error instanceof TypeError);
    assert.equal(error.message, "from the author");
  });

  test("one page that fails does not touch another", async () => {
    const [failed, fine] = await Promise.allSettled([rendered("Bad", { value: Number.NaN }), rendered("Late", { ms: 5 })]);
    assert.equal(failed?.status, "rejected");
    assert.equal(fine?.status, "fulfilled");
  });

  for (const assets of ["", "a/", "./a/", "../a/", "ftp://x/", "javascript:x", "/a b/", '/a"/', "/a/?x", "/a/#x", "/a'/", "/<a>/", "/a\\b/", undefined as unknown as string]) {
    test(`assets ${JSON.stringify(assets)}`, async () => {
      assert.match((await failure(rendered("Nested", {}, { assets }))).message, /^The option `assets` of renderPage/);
    });
  }

  test("a component the manifest does not list, by its name", async () => {
    const [id] = Object.entries(library.components).find(([, { name }]) => name === "Counter") ?? [""];
    const { [id]: _gone, ...components } = library.components;
    const error = await failure(renderPage({ ...library, components }, module.Lazy as Component, {}, { assets: "/a/" }));
    assert.match(error.message, /The page holds the live component `Counter` of src\/counter\.tsx, which the library `@acme\/blocks` does not list/);
  });

  test("a component from a module the manifest does not list", async () => {
    const { "src/cases.tsx": _gone, ...modules } = library.modules;
    const error = await failure(renderPage({ ...library, modules }, module.Nested as Component, {}, { assets: "/a/" }));
    assert.match(error.message, /The page holds a component of src\/cases\.tsx, which the library `@acme\/blocks` does not list/);
  });

  test("something that is no manifest, or no component", async () => {
    assert.match((await failure(renderPage({} as LibraryManifest, module.Nested as Component, {}, { assets: "/a/" }))).message, /first argument of renderPage is not a stato-library\.json/);
    assert.match((await failure(renderPage({ ...library, format: 9 }, module.Nested as Component, {}, { assets: "/a/" }))).message, /written by another version of statosphere/);
    assert.match((await failure(rendered("nothing"))).message, /second argument of renderPage is undefined, not a component/);
  });
});

test("a program that renders pages loads no compiler and reads no file, starts no process and no worker", () => {
  const script = `
import { registerHooks } from "node:module";
const loaded = [];
registerHooks({ resolve(name, context, next) { const found = next(name, context); loaded.push(found.url); return found; } });
const { renderPage } = await import("statosphere/library");
const library = JSON.parse(process.argv[1]);
const { Lazy } = await import("./dist/index.js");
const { html } = await renderPage(library, Lazy, {}, { assets: "/a/" });
console.log(JSON.stringify({ loaded, html: html.length }));
`;
  const run = spawnSync(process.execPath, ["--input-type=module", "-e", script, JSON.stringify(library)], { cwd: root, encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
  const { loaded, html } = JSON.parse(run.stdout) as { loaded: string[]; html: number };
  assert.ok(html > 0);
  assert.deepEqual([...new Set(loaded.filter((url) => url.startsWith("node:")))], ["node:crypto"]);
  assert.deepEqual(loaded.filter((url) => /typescript|esbuild|\/dist\/(cli|dev|test)\/|\/compiler\/(ts|analyse|emit-)/.test(url)), []);
  assert.ok(loaded.every((url) => !url.includes(repoRoot.replaceAll("\\", "/")) || !url.includes("/src/")));
});
