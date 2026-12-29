import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { runInNewContext } from "node:vm";
import { gzipSync } from "node:zlib";
import { type BuildOptions, type BuildResult, build } from "../src/build/index.ts";
import { checkBudgets } from "../src/build/budgets.ts";
import type { Manifest } from "../src/build/manifest.ts";
import { textReport } from "../src/build/report.ts";
import { devPolicy, pagePolicy } from "../src/build/csp.ts";
import { speculationRules } from "../src/build/speculation.ts";
import { type StaticServer, startStaticServer } from "../src/dev/static.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const tsconfig = JSON.stringify({
  compilerOptions: {
    jsx: "preserve",
    jsxImportSource: "statosphere",
    types: ["statosphere"],
    noEmit: true,
    module: "nodenext",
    moduleResolution: "nodenext",
    allowImportingTsExtensions: true,
    strict: true,
  },
  include: ["src"],
});

const pages: Readonly<Record<string, string>> = {
  "tsconfig.json": tsconfig,
  "public/robots.txt": "User-agent: *\n",
  "public/legacy.html": "<script>1</script>",
  "src/pages/_layout.tsx": [
    'import "./site.css";',
    'import { raw } from "statosphere";',
    "",
    "export default function Layout({ children }: { children: unknown }) {",
    '  return <html><head><meta charset="utf-8" /><script>{raw("window.early = 1\\r\\n")}</script></head><body>{children}</body></html>;',
    "}",
    "",
  ].join("\n"),
  "src/pages/site.css": "body { margin: 0; }\n",
  "src/pages/404.tsx": "export default function Missing() {\n  return <h1>Missing</h1>;\n}\n",
  "src/pages/about.tsx": 'export default function About() {\n  return <a href="/">Home</a>;\n}\n',
  "src/pages/index.tsx": [
    'import { Counter } from "../components/counter.tsx";',
    'import { Later } from "../components/later.tsx";',
    "",
    "export default function Index() {",
    '  return <main><Counter start={3} /><Later load="visible" /><a href="/about/">About</a></main>;',
    "}",
    "",
  ].join("\n"),
  "src/lib/twice.ts": 'export const twice = (n: number): number => (String(n) === "</script><!--" ? 0 : n * 2);\n',
  "src/components/counter.tsx": [
    'import { twice } from "../lib/twice.ts";',
    "",
    "export function Counter({ start }: { start: number }) {",
    "  let count = $state(1);",
    "  return <button onClick={() => (count = twice(count) + start)}>{count}</button>;",
    "}",
    "",
  ].join("\n"),
  "src/components/later.tsx": [
    'import { twice } from "../lib/twice.ts";',
    "",
    "export function Later() {",
    "  let count = $state(1);",
    "  return <button onClick={() => (count = twice(count))}>{count}</button>;",
    "}",
    "",
  ].join("\n"),
};

const names = new Set<string>();

function site(name: string, config: string, extra: Readonly<Record<string, string>> = {}): string {
  names.add(name);
  return writeSite(name, { ...pages, "stato.config.ts": `export default { site: "https://example.com", ${config} };\n`, ...extra });
}

async function built(name: string, config: string, options: Partial<BuildOptions> = {}, extra: Readonly<Record<string, string>> = {}) {
  const root = site(name, config, extra);
  const result = await build({ root, workers: 2, ...options });
  assert.deepEqual(result.diagnostics, []);
  return { root, result, read: (file: string): string => readFileSync(join(root, "dist", file), "utf8") };
}

type Built = Awaited<ReturnType<typeof built>>;

after(() => {
  for (const name of names) removeSite(name);
});

const hashOf = (text: string): string => `'sha256-${createHash("sha256").update(text.replace(/\r\n?/g, "\n")).digest("base64")}'`;
const policyIn = (html: string): string => /<meta http-equiv="Content-Security-Policy" content="([^"]+)">/.exec(html)?.[1]?.replaceAll("&#39;", "'").replaceAll("&amp;", "&") ?? "";
const inlineScripts = (html: string): string[] => [...html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((match) => match[1] ?? "");

function hashed(html: string): void {
  const scripts = /script-src [^;]*/.exec(policyIn(html))?.[0] ?? "";
  const wanted = inlineScripts(html).map(hashOf);
  assert.deepEqual(new Set(scripts.match(/'sha256-[^']+'/g) ?? []), new Set(wanted));
}

describe("the policy", () => {
  const defaults = { "default-src": "'self'", "script-src": "'self'", "style-src": "'self'" };
  const none = { scripts: [], styles: [] };

  test("hashes join the directive a browser reads, and replace 'none'", () => {
    const one = hashOf("one");
    assert.equal(pagePolicy(defaults, none, ["one"])?.meta, `default-src 'self'; script-src 'self' ${one}; style-src 'self'`);
    assert.equal(pagePolicy({ "default-src": "'none'" }, none, ["one"])?.meta, `default-src 'none'; script-src ${one}`);
    assert.equal(pagePolicy({ "script-src": "'self'", "script-src-elem": "'none'" }, none, ["one"])?.meta, `script-src 'self'; script-src-elem ${one}`);
    assert.equal(pagePolicy({ "style-src": "'unsafe-inline'" }, { scripts: [], styles: ["'sha256-x'"] }, [])?.meta, "style-src 'unsafe-inline'");
    assert.equal(pagePolicy({ "img-src": "'self'" }, none, ["one"])?.meta, "img-src 'self'");
    assert.equal(pagePolicy(false, none, ["one"]), undefined);
  });

  test("a directive a meta element cannot carry is in the header alone", () => {
    const policy = pagePolicy({ "img-src": "'self'", "frame-ancestors": "'none'", "upgrade-insecure-requests": "" }, none, []);
    assert.equal(policy?.meta, "img-src 'self'; upgrade-insecure-requests");
    assert.equal(policy?.header, "img-src 'self'; frame-ancestors 'none'; upgrade-insecure-requests");
  });

  test("dev allows inline scripts and styles and keeps the origins of the site", () => {
    const policy = devPolicy({ ...defaults, "script-src": "'strict-dynamic' https://cdn.example.com", "connect-src": "https://api.example.com", "report-uri": "/r" }) ?? "";
    assert.match(policy, /script-src https:\/\/cdn\.example\.com 'self' 'unsafe-inline'/);
    assert.match(policy, /style-src 'self' 'unsafe-inline';/);
    assert.match(policy, /connect-src https:\/\/api\.example\.com 'self'/);
    assert.match(devPolicy({ "default-src": "'none'" }) ?? "", /connect-src 'self'/);
    assert.doesNotMatch(policy, /report-uri|strict-dynamic/);
    assert.equal(devPolicy(false), undefined);
  });
});

describe("a built site", () => {
  let one: Built;

  before(async () => {
    one = await built("hosting-one", 'base: "/docs/", speculation: true, redirects: { "/old/": "/about/", "/away": "https://other.example/?a=1&b=2" }');
  });

  test("every inline script of a page is allowed by its hash and nothing else is", () => {
    for (const file of ["index.html", "about/index.html", "404.html"]) hashed(one.read(file));
    assert.equal(inlineScripts(one.read("index.html")).length, 3);
  });

  test("a page with no live component has the speculation rules alone, for links under base", () => {
    const html = one.read("about/index.html");
    assert.doesNotMatch(html, /type="module"/);
    assert.match(html, /<script type="speculationrules">\{"prefetch":\[\{"where":\{"href_matches":"\/docs\/\*"\},"eagerness":"moderate"\}\]\}<\/script>/);
  });

  test("a redirect writes a complete page that goes to the new address", () => {
    const html = one.read("old/index.html");
    assert.match(html, /^<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy"/);
    assert.match(html, /<meta http-equiv="refresh" content="0;url=\/docs\/about\/">/);
    assert.match(html, /<link rel="canonical" href="https:\/\/example\.com\/docs\/about\/">/);
    assert.match(html, /<a href="\/docs\/about\/">\/docs\/about\/<\/a>/);
    assert.match(one.read("away/index.html"), /content="0;url=https:\/\/other\.example\/\?a=1&amp;b=2"/);
  });

  test("the manifest lists every other file with its type, cache and policy", () => {
    const manifest = JSON.parse(one.read("stato-manifest.json")) as Manifest;
    const written = (readdirSync(join(one.root, "dist"), { recursive: true, withFileTypes: true }))
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name).slice(join(one.root, "dist").length + 1).replaceAll("\\", "/"))
      .filter((file) => file !== "stato-manifest.json");
    assert.deepEqual(Object.keys(manifest.files), written.sort());
    for (const [file, { cache, csp, type }] of Object.entries(manifest.files)) {
      const asset = file.startsWith("_stato/");
      const open = file === "robots.txt" || file === "legacy.html";
      assert.equal(cache, asset ? "public, max-age=31536000, immutable" : open ? "public, max-age=3600" : "no-cache", file);
      assert.equal(csp, file.endsWith(".html") && !open ? policyIn(one.read(file)) : undefined, file);
      if (file.endsWith(".js")) assert.equal(type, "text/javascript; charset=utf-8");
    }
    assert.equal(manifest.notFound, "404.html");
    assert.deepEqual(manifest.redirects, [
      { from: "/docs/old/", to: "/docs/about/", status: 301 },
      { from: "/docs/away", to: "https://other.example/?a=1&b=2", status: 301 },
    ]);
  });

  test("the report names the chunks and what each component captures", () => {
    const page = one.result.report.pages.find(({ url }) => url === "/docs/" || url === "/");
    assert.deepEqual(page?.captures, [{ component: "Counter", file: "src/components/counter.tsx", fields: ["start"], bytes: 3 }]);
    const text = textReport(one.result.report);
    assert.match(text, /\(\d+ B gzip\)\n {2}chunks {4}_stato\/.+\n {2}captures {2}Counter 3 B: start\n/);
  });

  test("a second build is the same to the byte", async () => {
    const before = readFileSync(join(one.root, "dist", "stato-manifest.json"));
    await build({ root: one.root, workers: 1 });
    assert.deepEqual(readFileSync(join(one.root, "dist", "stato-manifest.json")), before);
  });
});

describe("level 2 of the preview", () => {
  let server: StaticServer;
  const ask = (path: string) => fetch(new URL(path, server.url), { redirect: "manual" });
  let html = "";

  before(async () => {
    const { root, read } = await built("hosting-preview", 'csp: { "frame-ancestors": "\'none\'" }, redirects: { "/old/": "/about/", "/away": "https://other.example/", "/jp": "https://other.example/日本" }');
    html = read("index.html");
    server = await startStaticServer({ root: join(root, "dist"), level: 2, port: 0 });
  });

  after(() => server.close());

  test("sends the cache and the policy of the manifest", async () => {
    const page = await ask("/");
    assert.equal(page.headers.get("cache-control"), "no-cache");
    assert.match(page.headers.get("content-security-policy") ?? "", /frame-ancestors 'none'/);
    assert.doesNotMatch(html, /frame-ancestors/);
    const chunk = /\/_stato\/counter-[A-Z0-9]+\.js/.exec(html)?.[0] ?? "";
    assert.equal((await ask(chunk)).headers.get("cache-control"), "public, max-age=31536000, immutable");
    assert.equal((await ask("/nowhere")).headers.get("cache-control"), "no-cache");
  });

  test("sends a 301 for a redirect, with or without the slash, and keeps the query", async () => {
    for (const path of ["/old/?a=1", "/old?a=1"]) {
      const reply = await ask(path);
      assert.equal(reply.status, 301);
      assert.equal(reply.headers.get("location"), "/about/?a=1");
    }
    assert.equal((await ask("/away")).headers.get("location"), "https://other.example/");
    assert.equal((await ask("/jp")).headers.get("location"), "https://other.example/%E6%97%A5%E6%9C%AC");
  });

  test("never serves the manifest", async () => {
    for (const path of ["/stato-manifest.json", "/STATO-MANIFEST.JSON", "/stato-manifest%2Ejson", "/STATO-~1.JSO"]) assert.equal((await ask(path)).status, 404, path);
  });
});

test("--emit writes the two host files and no stub", async () => {
  const { root, read } = await built("hosting-emit", 'redirects: { "/old/": "/about/" }', { emit: ["headers", "redirects"] });
  assert.equal(read("_redirects"), "/old/ /about/ 301\n");
  assert.equal(existsSync(join(root, "dist", "old")), false);
  const headers = read("_headers");
  assert.match(headers, /^\/_stato\/\*\n {2}Cache-Control: public, max-age=31536000, immutable\n/);
  assert.match(headers, /\n\/about\/\n {2}Cache-Control: no-cache\n {2}Content-Security-Policy: default-src 'self'/);
  assert.match(headers, /\n\/robots\.txt\n {2}Cache-Control: public, max-age=3600\n/);
  const manifest = JSON.parse(read("stato-manifest.json")) as Manifest;
  assert.equal(Object.keys(manifest.files).some((file) => file.startsWith("_headers") || file.startsWith("_redirects")), false);
});

test('urls: "file" writes a stub beside its target and links to the files', async () => {
  const { read } = await built("hosting-file", 'urls: "file", redirects: { "/old": "/about?x=1" }', {}, { "src/pages/about.tsx": 'export default function About() {\n  return <a href="/old#top">Old</a>;\n}\n' });
  assert.match(read("old.html"), /content="0;url=\/about\.html\?x=1"/);
  assert.match(read("about.html"), /<a href="\/old\.html#top">/);
});

test('--emit redirects with urls: "file" leaves a link to an old path as the host knows it', async () => {
  const { read } = await built("hosting-emit-file", 'urls: "file", redirects: { "/old": "/about/", "/older": "/old" }', { emit: ["redirects"] }, { "src/pages/about.tsx": 'export default function About() {\n  return <a href="/old">Old</a>;\n}\n' });
  assert.match(read("about.html"), /<a href="\/old">/);
  assert.equal(read("_redirects"), "/old /about.html 301\n/older /old 301\n");
});

test("a public file in the folder of hashed files keeps the short cache, and no two rules match one file", async () => {
  const { read } = await built("hosting-public-asset", "", { emit: ["headers"] }, { "public/_stato/a.txt": "x" });
  assert.match(read("_headers"), /\n\/_stato\/a\.txt\n {2}Cache-Control: public, max-age=3600\n/);
  assert.match(read("_headers"), /\/_stato\/counter-[A-Z0-9]+\.js\n {2}Cache-Control: public, max-age=31536000, immutable\n/);
  assert.doesNotMatch(read("_headers"), /\/_stato\/\*/);
});

test("a script or a style inside raw() gets no hash", async () => {
  const { read } = await built("hosting-raw", "", {}, {
    "src/pages/about.tsx": 'import { raw } from "statosphere";\n\nexport default function About() {\n  return <main>{raw("<script>window.x = 1</script><style>p{}</style>")}</main>;\n}\n',
    "src/pages/_layout.tsx": 'export default function Layout({ children }: { children: unknown }) {\n  return <html><head><meta charset="utf-8" /></head><body>{children}</body></html>;\n}\n',
  });
  assert.match(read("about/index.html"), /<script>window\.x = 1<\/script>/);
  assert.doesNotMatch(policyIn(read("about/index.html")), /sha256/);
});

test("the manifest names a 404 page only where there is one, and no level serves it", async () => {
  const root = site("hosting-no-404", "");
  rmSync(join(root, "src/pages/404.tsx"));
  assert.deepEqual((await build({ root, workers: 1 })).diagnostics, []);
  assert.equal("notFound" in JSON.parse(readFileSync(join(root, "dist", "stato-manifest.json"), "utf8")), false);
  for (const level of [0, 1] as const) {
    const server = await startStaticServer({ root: join(root, "dist"), level, port: 0 });
    assert.equal((await fetch(new URL("/stato-manifest.json", server.url))).status, 404);
    await server.close();
  }
});

test("a value at its budget is inside it", () => {
  const limits = { component: 10, pageJs: 10, pageHtml: 10, captures: 10 };
  const measured = (bytes: number) => [{ budget: "component" as const, at: "A", file: "a.tsx", bytes }];
  assert.deepEqual(checkBudgets(limits, measured(10)), []);
  assert.deepEqual(checkBudgets(limits, measured(11)).map(({ code }) => code), ["SS2060"]);
});

describe("redirects that cannot be written", () => {
  const failing = async (name: string, redirects: string, extra: Readonly<Record<string, string>> = {}): Promise<BuildResult> => build({ root: site(name, `redirects: ${redirects}`, extra), workers: 1 });

  test("one from the path of a page is refused by name", async () => {
    await assert.rejects(failing("hosting-clash", '{ "/about/": "/" }', { "src/pages/about.tsx": "export default function About() {\n  return <p>x</p>;\n}\n" }), /redirects.*"\/about\/".*about\/index\.html/s);
  });

  test("one from the path of a page is refused where its stub has another name, and one below a file is too", async () => {
    await assert.rejects(build({ root: site("hosting-clash", 'urls: "file", redirects: { "/blog": "/about/" }', { "src/pages/blog/index.tsx": "export default function Blog() {\n  return <p>x</p>;\n}\n" }), workers: 1 }), /"\/blog", which is the path of a page of .*blog\/index\.tsx/);
    await assert.rejects(failing("hosting-clash", '{ "/robots.txt": "/about/" }'), /the public folder writes robots\.txt/);
  });

  test("one to a missing page is a broken link of the config", async () => {
    const { diagnostics } = await failing("hosting-lost", '{ "/old/": "/gone/" }');
    assert.deepEqual(diagnostics.map(({ code, file }) => [code, file]), [["SS2010", "stato.config.ts"]]);
  });

  test("one with the path of a public file is SS2005, as is a public manifest", async () => {
    const { diagnostics } = await failing("hosting-public", '{ "/old/": "/about/" }', { "public/old/index.html": "x", "public/stato-manifest.json": "{}" });
    assert.deepEqual(diagnostics.map(({ code }) => code), ["SS2005", "SS2005"]);
  });
});

describe("speculation that draws pages ahead", () => {
  test("a star in `base` is a plain character of the pattern, in every form", () => {
    assert.equal(speculationRules(true, "/a*b/"), JSON.stringify({ prefetch: [{ where: { href_matches: "/a\\*b/*" }, eagerness: "moderate" }] }));
    assert.match(speculationRules({ mode: "prefetch", except: ["/go/*"] }, "/a*b/"), /"\/a\\\\\*b\/go\/\*"/);
  });

  const rulesIn = (html: string): { prefetch?: unknown; prerender?: unknown } => JSON.parse(/<script type="speculationrules">([^<]*)<\/script>/.exec(html)?.[1] ?? "{}");
  const where = (...except: string[]) => ({
    and: [
      { href_matches: "/docs/*" },
      { not: { selector_matches: '[download],[rel~="nofollow"],[href^="#"]' } },
      ...(except.length === 0 ? [] : [{ not: { href_matches: except } }]),
    ],
  });

  test("writes both rules for the same links, and their hash", async () => {
    const { read } = await built("hosting-prerender", 'base: "/docs/", speculation: "prerender"');
    const rule = [{ where: where(), eagerness: "moderate" }];
    for (const file of ["index.html", "about/index.html"]) {
      assert.deepEqual(rulesIn(read(file)), { prefetch: rule, prerender: rule });
      hashed(read(file));
    }
  });

  test("leaves out the paths of `except`, with and without the last slash, under base", async () => {
    const { read } = await built("hosting-except", 'base: "/docs/", speculation: { mode: "prefetch", except: ["/logout/", "/go/*", "/a+(b)", "/"] }');
    assert.deepEqual(rulesIn(read("index.html")), { prefetch: [{ where: where("/docs/logout{/}?", "/docs/go/*", "/docs/a\\+\\(b\\){/}?", "/docs{/}?"), eagerness: "moderate" }] });
  });

  test("a persisted store and the `reflect` script read the storage again when the page is shown, and only with this mode", async () => {
    const store = {
      "tsconfig.json": devFiles["tsconfig.json"] ?? "",
      "src/lib/look.ts": 'export const look = $store({ mode: "light" }, { persist: "session", key: "look", reflect: { mode: "data-look" } });\n',
      "src/components/look.tsx": 'import { look } from "../lib/look";\nexport function Look() { return <button type="button" onClick={() => (look.mode = "dark")}>{look.mode}</button>; }\n',
      "src/pages/look.tsx": 'import { Look } from "../components/look";\nexport default () => <main><Look /></main>;\n',
    };
    const waits = async (name: string, options: string): Promise<[number, number]> => {
      const { read, result } = await built(name, options, {}, store);
      const chunks = result.report.pages.find(({ url }) => url === "/look/")?.chunks ?? [];
      return [inlineScripts(read("look/index.html")).filter((script) => script.includes("prerenderingchange")).length, chunks.filter((chunk) => read(chunk).includes("prerenderingchange")).length];
    };
    assert.deepEqual(await waits("hosting-look", 'speculation: "prerender"'), [1, 1]);
    assert.deepEqual(await waits("hosting-look-fetch", 'speculation: { mode: "prefetch" }'), [0, 0]);
    assert.deepEqual(await waits("hosting-look-true", "speculation: true"), [0, 0]);
  });
});

describe('entry: "file"', () => {
  test("the entry is a file, its chunks are preloaded, and no script hash is needed", async () => {
    const { read, result } = await built("hosting-entry", 'entry: "file"', {}, { "src/pages/_layout.tsx": pages["src/pages/_layout.tsx"]?.replace(/<script>.*<\/script>/, "") ?? "" });
    const html = read("index.html");
    const src = /<script type="module" src="\/(_stato\/entry-[a-f0-9]{12}\.js)"><\/script>/.exec(html)?.[1] ?? "";
    const entry = read(src);
    assert.equal(inlineScripts(html).length, 0);
    assert.doesNotMatch(policyIn(html), /sha256/);
    for (const [, chunk] of entry.matchAll(/^import a from"([^"]+)"/g)) assert.ok(html.includes(`<link rel="modulepreload" href="${chunk}">`));
    const page = result.report.pages.find(({ url }) => url === "/");
    assert.ok((page?.scriptBytes ?? 0) > entry.length);
  });
});

describe('scripts: "inline"', () => {
  let one: Built;
  before(async () => {
    one = await built("hosting-inline", 'scripts: "inline"', { sourceMaps: true });
  });

  test("no script file is written or named, and each page is allowed its own script", () => {
    assert.deepEqual(readdirSync(join(one.root, "dist", "_stato")).filter((file) => !file.endsWith(".css")), []);
    const html = one.read("index.html");
    assert.doesNotMatch(html, /modulepreload|type="module"|\ssrc=/);
    hashed(html);
    assert.equal(html.match(/<\/script>/g)?.length, 2);
    assert.doesNotMatch(inlineScripts(html)[0] ?? "", /<!--/);
    assert.equal(inlineScripts(one.read("about/index.html")).length, 1);
  });

  test("stylesheets are found from the page, and from the root on the 404 page", () => {
    assert.match(one.read("index.html"), /<link rel="stylesheet" href="_stato\/site-/);
    assert.match(one.read("about/index.html"), /<link rel="stylesheet" href="\.\.\/_stato\/site-/);
    assert.match(one.read("404.html"), /<link rel="stylesheet" href="\/_stato\/site-/);
  });

  test("a licence comment at the end of the bundle does not take the end of the script", async () => {
    const { read } = await built("hosting-licence", 'scripts: "inline"', {}, { "src/lib/twice.ts": `//! MIT licence\n${pages["src/lib/twice.ts"]}` });
    const script = inlineScripts(read("index.html"))[0] ?? "";
    assert.match(script, /MIT licence/);
    assert.doesNotThrow(() => new Function(script));
  });

  test("the script is a classic one that waits for the document", () => {
    let waiting: string | undefined;
    runInNewContext(inlineScripts(one.read("index.html"))[0] ?? "", { document: { addEventListener: (name: string) => (waiting = name) } });
    assert.equal(waiting, "readystatechange");
  });

  test("the report counts the script and lists no chunk", () => {
    const page = one.result.report.pages.find(({ url }) => url === "/");
    const script = inlineScripts(one.read("index.html"))[0] ?? "";
    assert.equal(page?.scriptBytes, Buffer.byteLength(script));
    assert.equal(page?.scriptGzipBytes, gzipSync(script, { level: 9 }).byteLength);
    assert.deepEqual(page?.chunks, []);
  });
});

test("each budget is a warning, reported once for a page file, for its largest page", async () => {
  const root = site("hosting-budgets", "budgets: { component: 10, pageJs: 10, pageHtml: 10, captures: 10 }", {
    "src/pages/items/[id].tsx": 'export const paths = () => ["a", "b", "c"].map((id) => ({ params: { id } }));\n\nexport default function Item({ params }: { params: { id: string } }) {\n  return <p>{params.id.repeat(3)}</p>;\n}\n',
  });
  writeFileSync(join(root, "src/pages/index.tsx"), (pages["src/pages/index.tsx"] ?? "").replace("start={3}", "start={123456789012345}"));
  const { diagnostics, ok } = await build({ root, workers: 2 });
  assert.equal(ok, true);
  assert.ok(existsSync(join(root, "dist", "index.html")));
  assert.ok(diagnostics.every(({ code, severity }) => code === "SS2060" && severity === "warning"));
  const found = diagnostics.map(({ message, file }) => `${/`(component|pageJs|pageHtml|captures)` of/.exec(message)?.[1]} ${file}`);
  assert.deepEqual(found.sort(), [
    "captures src/pages/index.tsx",
    "component src/components/counter.tsx",
    "component src/components/later.tsx",
    "pageHtml src/pages/404.tsx",
    "pageHtml src/pages/about.tsx",
    "pageHtml src/pages/index.tsx",
    "pageHtml src/pages/items/[id].tsx",
    "pageJs src/pages/index.tsx",
  ]);
  assert.match(diagnostics.find(({ file }) => file.includes("[id]"))?.message ?? "", /2 other pages/);
});
