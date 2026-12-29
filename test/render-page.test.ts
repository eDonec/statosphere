import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { type LibraryManifest, type RenderedPage, renderPage } from "../dist/library/index.js";
import { isWholeValue } from "../src/render/css.ts";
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
import { Head, raw } from "statosphere";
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
export function Menu({ label }: { label: string }) { return <menu><b>{label}</b><Counter start={1} /></menu>; }
export function Feeds() { let n = $state(0); return <div><button type="button" onClick={() => (n += 1)}>+</button><Menu label={"n" + n} /></div>; }
export const Held = () => <Shell><Menu label="x" load="visible" /></Shell>;
export const Bad = ({ value }: { value: number }) => <Shell><Counter start={value} /></Shell>;
export const Styled = () => <Shell><p style="color:red">x</p></Shell>;
export const Inline = () => <Shell><Head><link rel="icon" href={logo} /></Head><style>{\`a{background:url(\${logo})}\`}</style><script>{"self.a = 1"}</script></Shell>;
export const Links = ({ to }: { to: string }) => <Shell><a href={to}>a</a><a href="/about/">b</a></Shell>;
export const Css = ({ css }: { css: string | string[] }) => <Shell><Head><title>t</title></Head><style>{css}</style></Shell>;
export const Data = ({ text }: { text: string }) => <Shell><Head><title>t</title></Head><script type="application/json">{text}</script></Shell>;
export const Coloured = ({ color }: { color: string }) => <Shell><Head><title>t</title></Head><p style={{ color }}>x</p></Shell>;
export const Robots = ({ lang }: { lang: string }) => <html lang={lang}><head><meta charset="utf-8" /></head><body><Head><meta name="robots" content="index" /></Head><Head><meta name="robots" content="noindex" /></Head></body></html>;
export const Early = ({ text }: { text: string | string[] }) => <html><head><title>{text}</title><meta charset="utf-8" /></head><body></body></html>;
export const Joined = ({ html, text }: { html: string; text: string }) => <html><head><title>{raw(html)}{text}</title><meta charset="utf-8" /></head><body></body></html>;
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
    const scripts = [...page.html.matchAll(/<script[^>]*>([^<]*)<\/script>/g)].map(([, text]) => `'sha256-${createHash("sha256").update(text ?? "").digest("base64")}'`);
    assert.equal(scripts.length, 2);
    assert.deepEqual(page.policy.scripts, scripts.sort());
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
    assert.match(plain(html), /U=\["\/a\/chunk\.js","\/a\/counter\.js"\],L=\{[a-z]{4}:\[1,0\]\}/);
    assert.deepEqual(used.map(plain), ["chunk.js", "counter.js", "logo it's.svg"]);
  });

  test("a component that only passes its `load` on needs no entry in the manifest", async () => {
    const { html, files: used } = await rendered("Held");
    assert.match(plain(html), /<menu data-c="-[a-z]{4}" data-l="visible"><b>x<\/b><button[^>]* data-w="-[a-z]{4}"/);
    assert.match(html, /"-[a-z]{4}"\(\)\{\}/);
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
    const { html } = await rendered("Titled", { lang: "><!--stato-head-->" });
    assert.match(html, /<html lang="&gt;&lt;!--stato-head--&gt;"><head><title>t<\/title>/);
    for (const text of ["<!--stato-head-->", ["<!--stato-", "head-->"]]) {
      const early = await rendered("Early", { text }, { csp: {} });
      assert.match(early.html, /<head><title>&lt;!--stato-head--&gt;<\/title><meta charset="utf-8"><meta http-equiv="Content-Security-Policy"/);
    }
  });

  test("nor can one that raw() writes, with the text after it", async () => {
    for (const [html, text] of [["<br><!--stato-", "head-->"], ["<br><!--stato-head-->", ""], ["<br><!--stato-<!--stato-head-->head-->", ""]] as const) {
      const page = await rendered("Joined", { html, text }, { csp: {} });
      assert.match(page.html, /<\/title><meta charset="utf-8"><meta http-equiv="Content-Security-Policy"/);
    }
    assert.match((await rendered("Joined", { html: "<i>\uE000", text: "h1\uE001" })).html, /<i>&#xE000;h1\uE001<\/title>/);
  });

  test("a value cannot use the place of a <Head> to hide the end of a <style> or <script>, or to change the order of heads", async () => {
    for (const css of ["</sty\uE000h1\uE001le><script>alert(1)</script>", ["</sty\uE000h", "1\uE001le><script>alert(1)</script>"]]) {
      assert.doesNotMatch((await rendered("Css", { css })).html, /<\/style><script>/);
    }
    assert.doesNotMatch((await rendered("Data", { text: "</scr\uE000h1\uE001ipt><img src=x>" })).html, /<\/script><img/);
    const [key] = Object.keys(library.assets);
    await assert.rejects(rendered("Css", { css: `<\uE000a${key}\uE001` }, { assets: "/style/" }), { code: "SS2006" });
    assert.match((await rendered("Robots", { lang: "en\uE000h2\uE001" })).html, /content="noindex"/);
  });

  test("a style value cannot use a place to end its declaration", async () => {
    const [key] = Object.keys(library.assets);
    for (const color of ['"\\\uE000h1\uE001" "; position:fixed; x:"', `/* *\uE000a${key}\uE001; position:fixed; x:/* */`]) {
      const style = /<p style="([^"]*)"/.exec((await rendered("Coloured", { color })).html)?.[1] ?? "";
      const seen = style.replaceAll("&quot;", '"').replaceAll("&#xE000;", "\uE000");
      assert.ok(seen === "" || isWholeValue(seen.slice("color:".length)), seen);
    }
  });

  test("the hash of a style is the hash of the text that is written", async () => {
    const { html, policy } = await rendered("Css", { css: "p{}x><!--stato-head-->b{}\0" });
    const written = (/<style>([^<]*)<\/style>/.exec(html)?.[1] ?? "").replaceAll("\0", "\uFFFD");
    assert.deepEqual(policy.styles, [`'sha256-${createHash("sha256").update(written).digest("base64")}'`]);
  });

  test("a character of the private use area in a value is the same character in the page", async () => {
    assert.match((await rendered("Early", { text: "\uE000 icon" })).html, /<title>&#xE000; icon<\/title>/);
    assert.match((await rendered("Css", { css: 'i{content:"\uE000"}' })).html, /content:"\uE000"/);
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

  test("the default directives allow the files where they are served from", async () => {
    const { html } = await rendered("Styled", {}, { assets: "https://cdn.example:8080/l/", csp: { "img-src": "'none'" } });
    const policy = /content="(default-src[^"]*)"/.exec(html)?.[1] ?? "";
    for (const name of ["default-src", "script-src", "style-src"]) assert.match(policy, new RegExp(`(^|; )${name} 'self' https://cdn\\.example:8080(;| )`));
    assert.match(policy, /img-src 'none'/);
    assert.match(policy, /connect-src 'self';/);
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
      assert.match(error.message, /Docs: npx statosphere guide SS2004\n {8}https:\/\/statosphere\.dev\/diagnostics\/ss2004/);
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

  for (const assets of ["", "//host/", "a/", "./a/", "../a/", "ftp://x/", "javascript:x", "/a b/", '/a"/', "/a/?x", "/a/#x", "/a'/", "/<a>/", "/a\\b/", "/a*/", "/a,b/", undefined as unknown as string]) {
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
