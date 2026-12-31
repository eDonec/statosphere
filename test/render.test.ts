import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { SiteInfo } from "../src/build/protocol.ts";
import { safeUrl } from "../src/client/safe-url.ts";
import type { Route } from "../src/router/routes.ts";
import {
  $a,
  $b,
  $c,
  $d,
  $e,
  $h,
  $head,
  $island,
  $k,
  $l,
  $lost,
  $list,
  $n,
  $nl,
  $pick,
  $r,
  $row,
  $rows,
  $select,
  $t,
  $textarea,
  $u,
  $url,
  $v,
  createContext,
  finish,
  Html,
  type Part,
  type RenderContext,
  serialise,
  write,
} from "../src/render/index.ts";
import { stateOf } from "../src/render/context.ts";
import type { Row } from "../src/render/list.ts";
import { raw } from "../src/render/raw.ts";
import { scan } from "../src/render/scan.ts";

const pages: readonly Route[] = [
  { kind: "page", pattern: "/", file: "src/pages/index.tsx", layouts: [], params: [] },
  { kind: "page", pattern: "/about/", file: "src/pages/about.tsx", layouts: [], params: [] },
  { kind: "page", pattern: "/blog/", file: "src/pages/blog/index.tsx", layouts: [], params: [] },
  { kind: "page", pattern: "/blog/[slug]/", file: "src/pages/blog/[slug].tsx", layouts: [], params: ["slug"] },
];

const site: SiteInfo = { site: "https://example.com", base: "/", urls: "directory", assetsDir: "_stato", routes: pages };

function later<T>(value: T, ms: number, order?: string[]): Promise<T> {
  return new Promise((resolve) =>
    setTimeout(() => {
      order?.push(String(value));
      resolve(value);
    }, ms),
  );
}

async function part(value: Part, ctx: RenderContext = createContext(site)): Promise<string> {
  return write(value, ctx);
}

const html = (value: Html, ctx?: RenderContext): Promise<string> => part(value.html, ctx);

describe("escaping", () => {
  test("text escapes &, < and >", async () => {
    assert.equal(await part($t(`a & <b> "q" 'r'`)), `a &amp; &lt;b&gt; "q" 'r'`);
    assert.equal(await part($t(42)), "42");
  });

  test("attribute values also escape the double quote", () => {
    assert.equal($a("title", `a & <b> "q"`), ` title="a &amp; &lt;b&gt; &quot;q&quot;"`);
  });
});

describe("children", () => {
  test("true, false, null and undefined render nothing", async () => {
    for (const value of [true, false, null, undefined]) assert.equal(await part($t(value)), "");
  });

  test("arrays render each item in order, nested arrays flattened", async () => {
    assert.equal(await part($t(["a", 1, ["b", null, ["c"]], false, raw("<i>")])), "a1bc<i>");
  });

  test("two promise children that resolve in reverse order are written in source order", async () => {
    const order: string[] = [];
    const out = $h("<ul>", $t(later("first", 30, order)), $t(later("second", 5, order)), "</ul>");
    assert.equal(await html(out), "<ul>firstsecond</ul>");
    assert.deepEqual(order, ["second", "first"]);
  });

  test("$h with no promise part holds its text at once", () => {
    const out = $h("<p>", $t("x"), "</p>");
    assert.equal(out.html, "<p>x</p>");
  });

  test("raw() output is not escaped", async () => {
    assert.equal(await part($t(raw("<b>&amp;</b>"))), "<b>&amp;</b>");
    assert.equal(await html($h("<p>", $t(raw("<i>a & b</i>")), "</p>")), "<p><i>a & b</i></p>");
  });
});

describe("attribute table of SPEC.md 7.3", () => {
  const cells: readonly (readonly [string, unknown, string])[] = [
    ["hidden", true, " hidden"],
    ["hidden", false, ""],
    ["hidden", null, ""],
    ["hidden", undefined, ""],
    ["hidden", "yes", " hidden"],
    ["disabled", 0, ""],
    ["open", "", ""],
    ["aria-pressed", true, ` aria-pressed="true"`],
    ["aria-pressed", false, ` aria-pressed="false"`],
    ["aria-pressed", null, ""],
    ["aria-pressed", undefined, ""],
    ["aria-checked", "mixed", ` aria-checked="mixed"`],
    ["aria-level", 2, ` aria-level="2"`],
    ["draggable", true, ` draggable="true"`],
    ["draggable", false, ` draggable="false"`],
    ["draggable", undefined, ""],
    ["contenteditable", "plaintext-only", ` contenteditable="plaintext-only"`],
    ["contenteditable", false, ` contenteditable="false"`],
    ["spellCheck", false, ` spellCheck="false"`],
    ["writingsuggestions", false, ` writingsuggestions="false"`],
    ["data-note", true, ` data-note=""`],
    ["data-note", false, ""],
    ["data-note", null, ""],
    ["data-note", undefined, ""],
    ["data-note", "a\"b", ` data-note="a&quot;b"`],
    ["data-count", 0, ` data-count="0"`],
    ["title", true, ` title=""`],
    ["title", false, ""],
    ["title", null, ""],
    ["title", undefined, ""],
    ["title", "Hello", ` title="Hello"`],
    ["tabindex", 0, ` tabindex="0"`],
  ];
  for (const [name, value, expected] of cells) {
    test(`${name} = ${JSON.stringify(value) ?? "undefined"}`, () => {
      assert.equal($a(name, value), expected);
    });
  }
});

describe("class and style", () => {
  test("class as a string", () => {
    assert.equal($a("class", "a b"), ` class="a b"`);
  });

  test("class as a nested array with falsy entries", () => {
    assert.equal($a("class", ["a", false, null, undefined, "", 0, ["b", ["c", false]]]), ` class="a b c"`);
  });

  test("class as an object", () => {
    assert.equal($a("class", { a: true, b: false, "c-d": true }), ` class="a c-d"`);
  });

  test("style as a string", () => {
    assert.equal($a("style", "color: red"), ` style="color: red"`);
  });

  test("a style object leaves out a value that would end its declaration or swallow the next one", () => {
    const kept = [
      "red", "10px !important", "calc(1px + (2px * 3))", 'url("a;b.png")', "url(data:image/png;base64,AAAA)", "url( //a/*b;c )", '"a;b"', "'it\\'s;'", "a\\;b",
      "/* ; */ red", "{ a: b; c: d }", "[x;y]", "", "0", "url(a\\)b;c)", "var(--url)",
    ];
    for (const value of kept) assert.equal($a("style", { a: value, b: 1 }), $a("style", `a:${value};b:1`), value);
    const left = [
      "1px;color:red", "1px;", '"', "'a", "url(", "url(a", "calc(1px", ")", "a)", "}", "{", "(]", "/*", "/* *", "\\", "a\\\n", '"a\nb;c:d"', 'url(a";x)y;color:red;(")',
      "url(a b;c)", 'u\\72l(a";x)y;color:red;(")', "\\75rl(a';x)y;color:red;(')", '\\75 rl(a";x)y;color:red;(")',
    ];
    for (const value of left) assert.equal($a("style", { a: value, b: 1 }), ' style="b:1"', value);
    assert.equal($a("style", { "x:y;color": "red", "a b": 1, "--ok": 2 }), ' style="--ok:2"');
  });

  test("a long hostile style value is read in time that grows with its length", () => {
    const start = performance.now();
    for (const value of [`${"\\a".repeat(20_000)}!${"( ".repeat(20_000)}`, `url(${" ".repeat(80_000)}x(`]) $a("style", { a: value });
    assert.ok(performance.now() - start < 2000);
  });

  test("style as an object with a custom property", () => {
    assert.equal($a("style", { color: "red", "--progress": 0.5 }), ` style="color:red;--progress:0.5"`);
  });
});

describe("safeUrl", () => {
  test("each allowed scheme passes", () => {
    for (const url of [
      "http://example.com/",
      "https://example.com/a?b#c",
      "HTTPS://example.com/",
      "mailto:someone@example.com",
      "tel:+441234567",
      "/about/",
      "about/",
      "../up",
      "?q=1",
      "#top",
      "",
    ]) {
      assert.equal(safeUrl(url, false), url, url);
    }
  });

  test("javascript: and other schemes become #", () => {
    for (const url of [
      "javascript:alert(1)",
      "JavaScript:alert(1)",
      " javascript:alert(1)",
      "java\tscript:alert(1)",
      "java\nscript:alert(1)",
      "vbscript:x",
      "data:text/html,<b>",
      "file:///etc/passwd",
    ]) {
      assert.equal(safeUrl(url, false), "#", url);
    }
  });

  test("data:image/ and blob: pass only on a media src", () => {
    assert.equal(safeUrl("data:image/png;base64,AAAA", true), "data:image/png;base64,AAAA");
    assert.equal(safeUrl("blob:https://example.com/1", true), "blob:https://example.com/1");
    assert.equal(safeUrl("data:image/png;base64,AAAA", false), "#");
    assert.equal(safeUrl("blob:https://example.com/1", false), "#");
    assert.equal(safeUrl("data:text/html,<b>", true), "#");
    assert.equal(safeUrl("javascript:alert(1)", true), "#");
  });

  test("a first path segment that holds a colon is read as a scheme, and a colon further on is not", () => {
    for (const url of ["a_b:c", "1:2", "foo:bar"]) assert.equal(safeUrl(url, false), "#", url);
    for (const url of ["/a:b", "a/b:c", "?a:b", "#a:b", "//host:80/x"]) assert.equal(safeUrl(url, false), url, url);
  });

  test("leading control characters and spaces are skipped, and an allowed URL comes back unchanged", () => {
    for (const url of ["\x01javascript:alert(1)", "\x00 \tjavascript:x"]) assert.equal(safeUrl(url, false), "#", JSON.stringify(url));
    assert.equal(safeUrl("  https://example.com/", false), "  https://example.com/");
  });
});

describe("$url", () => {
  test("writes what safeUrl allows, escaped, and # for the rest", () => {
    assert.equal($url("href", "/a?x=1&y=2", "a"), ` href="/a?x=1&amp;y=2"`);
    assert.equal($url("href", "javascript:alert(1)", "a"), ` href="#"`);
    assert.equal($url("data", "javascript:alert(1)", "object"), ` data="#"`);
    assert.equal($url("href", 5, "a"), ` href="5"`);
  });

  test("follows the attribute table for a value that is no URL", () => {
    for (const value of [null, undefined, false]) assert.equal($url("href", value, "a"), "");
    assert.equal($url("href", true, "a"), ` href=""`);
  });

  test("data:image/ and blob: pass only on the src of a media element", () => {
    assert.equal($url("src", "blob:https://example.com/1", "video"), ` src="blob:https://example.com/1"`);
    assert.equal($url("src", "data:image/png,x", "img"), ` src="data:image/png,x"`);
    assert.equal($url("src", "data:image/png,x", "iframe"), ` src="#"`);
    assert.equal($url("poster", "data:image/png,x", "video"), ` poster="#"`);
  });
});

describe("$u", () => {
  test("prepends base to an internal URL", () => {
    const ctx = createContext({ ...site, base: "/docs/" });
    assert.equal($u("href", "/about/", ctx, "a.tsx", 1, "a"), ` href="/docs/about/"`);
    assert.equal($u("href", "/", ctx, "a.tsx", 2, "a"), ` href="/docs/"`);
    const root = createContext(site);
    assert.equal($u("href", "/about/", root, "a.tsx", 1, "a"), ` href="/about/"`);
  });

  test("leaves an external URL alone and does not record it", () => {
    const ctx = createContext({ ...site, base: "/docs/" });
    assert.equal($u("href", "https://other.example/x", ctx, "a.tsx", 1, "a"), ` href="https://other.example/x"`);
    assert.equal($u("href", "mailto:a@b.c", ctx, "a.tsx", 2, "a"), ` href="mailto:a@b.c"`);
    assert.equal($u("href", "#top", ctx, "a.tsx", 3, "a"), ` href="#top"`);
    assert.deepEqual(finish(ctx, "").usage.links, []);
  });

  test("data on <object> gets safeUrl and base but records no link", () => {
    const ctx = createContext({ ...site, base: "/docs/" });
    assert.equal($u("data", "javascript:alert(1)", ctx, "a.tsx", 1, "object"), ` data="#"`);
    assert.equal($u("data", "/guide.pdf", ctx, "a.tsx", 2, "object"), ` data="/docs/guide.pdf"`);
    assert.deepEqual(finish(ctx, "").usage.links, []);
  });

  test("applies safeUrl and the attribute table", () => {
    const ctx = createContext(site);
    assert.equal($u("href", "javascript:alert(1)", ctx, "a.tsx", 1, "a"), ` href="#"`);
    assert.equal($u("href", null, ctx, "a.tsx", 2, "a"), "");
    assert.equal($u("href", false, ctx, "a.tsx", 3, "a"), "");
    assert.equal($u("href", "/a?x=1&y=2", ctx, "a.tsx", 4, "a"), ` href="/a?x=1&amp;y=2"`);
  });

  test("rewrites an internal page link to its .html form under urls: \"file\", keeping query and fragment", () => {
    const ctx = createContext({ ...site, urls: "file" });
    assert.equal($u("href", "/", ctx, "a.tsx", 1, "a"), ` href="/index.html"`);
    assert.equal($u("href", "/about/?x=1#team", ctx, "a.tsx", 2, "a"), ` href="/about.html?x=1#team"`);
    assert.equal($u("href", "/blog/", ctx, "a.tsx", 3, "a"), ` href="/blog/index.html"`);
    assert.equal($u("href", "/blog/hello/#c", ctx, "a.tsx", 4, "a"), ` href="/blog/hello.html#c"`);
    assert.equal($u("href", "/blog/caf%C3%A9/", ctx, "a.tsx", 5, "a"), ` href="/blog/caf%C3%A9.html"`);
    assert.equal($u("href", "/missing/", ctx, "a.tsx", 6, "a"), ` href="/missing/"`);
    assert.equal($u("href", "/about/", createContext(site), "a.tsx", 7, "a"), ` href="/about/"`);
    const based = createContext({ ...site, urls: "file", base: "/docs/" });
    assert.equal($u("href", "/about/?x=1", based, "a.tsx", 8, "a"), ` href="/docs/about.html?x=1"`);
    assert.deepEqual(
      finish(ctx, "").usage.links.map((link) => link.href),
      ["/", "/about/?x=1#team", "/blog/", "/blog/hello/#c", "/blog/caf%C3%A9/", "/missing/"],
    );
  });

  test("leaves an asset URL alone: no rewrite and no second base", () => {
    const ctx = createContext({ ...site, urls: "file", base: "/docs/" });
    assert.equal($u("src", "/docs/_stato/logo-AB12CD34.svg", ctx, "a.tsx", 1, "img"), ` src="/docs/_stato/logo-AB12CD34.svg"`);
    const root = createContext({ ...site, urls: "file" });
    assert.equal($u("href", "/_stato/site-AB12CD34.css", root, "a.tsx", 2, "link"), ` href="/_stato/site-AB12CD34.css"`);
    assert.deepEqual(
      finish(ctx, "").usage.links,
      [{ href: "/docs/_stato/logo-AB12CD34.svg", attribute: "src", file: "a.tsx", start: 1 }],
    );
  });

  test("data:image/ and blob: pass only on the src of a media element", () => {
    const ctx = createContext(site);
    const data = "data:image/png;base64,AAAA";
    assert.equal($u("src", data, ctx, "a.tsx", 1, "img"), ` src="${data}"`);
    assert.equal($u("src", "blob:https://example.com/1", ctx, "a.tsx", 2, "video"), ` src="blob:https://example.com/1"`);
    assert.equal($u("href", data, ctx, "a.tsx", 3, "a"), ` href="#"`);
    assert.equal($u("src", data, ctx, "a.tsx", 4, "script"), ` src="#"`);
    assert.equal($u("poster", data, ctx, "a.tsx", 5, "video"), ` poster="#"`);
  });

  test("action, formaction, poster and xlink:href get safeUrl and base but are neither recorded nor rewritten to .html", () => {
    const ctx = createContext({ ...site, urls: "file", base: "/docs/" });
    assert.equal($u("action", "/about/", ctx, "a.tsx", 1, "form"), ` action="/docs/about/"`);
    assert.equal($u("formaction", "/about/", ctx, "a.tsx", 2, "button"), ` formaction="/docs/about/"`);
    assert.equal($u("poster", "/about/", ctx, "a.tsx", 3, "video"), ` poster="/docs/about/"`);
    assert.equal($u("xlink:href", "/about/", ctx, "a.tsx", 4, "use"), ` xlink:href="/docs/about/"`);
    assert.equal($u("action", "javascript:alert(1)", ctx, "a.tsx", 5, "form"), ` action="#"`);
    assert.equal($u("xlink:href", "javascript:alert(1)", ctx, "a.tsx", 6, "use"), ` xlink:href="#"`);
    assert.equal($u("src", "/about/", ctx, "a.tsx", 7, "img"), ` src="/docs/about/"`);
    assert.equal($u("href", "/about/", ctx, "a.tsx", 8, "a"), ` href="/docs/about.html"`);
    assert.deepEqual(
      finish(ctx, "").usage.links.map((link) => link.attribute),
      ["src", "href"],
    );
  });

  test("records each internal link with its attribute name, file and offset", () => {
    const ctx = createContext({ ...site, base: "/docs/" });
    $u("src", "/logo.png", ctx, "src/pages/index.tsx", 40, "img");
    $u("href", "/about/#team", ctx, "src/pages/index.tsx", 12, "a");
    $u("href", "https://other.example/", ctx, "src/pages/index.tsx", 60, "a");
    assert.deepEqual(finish(ctx, "").usage.links, [
      { href: "/about/#team", attribute: "href", file: "src/pages/index.tsx", start: 12 },
      { href: "/logo.png", attribute: "src", file: "src/pages/index.tsx", start: 40 },
    ]);
  });
});

describe("$ctx.id()", () => {
  test("numbers ids in order of first appearance, an unwritten id last", async () => {
    const ctx = createContext(site);
    const unwritten = ctx.id();
    async function Late($ctx: RenderContext) {
      await later(null, 20);
      const id = $ctx.id();
      return $h("<label", $a("for", id), "></label><input", $a("id", id), ">");
    }
    function Early($ctx: RenderContext) {
      const id = $ctx.id();
      return $h("<p", $a("id", id), "></p>");
    }
    const page = await html($h("<main>", $t(Late(ctx)), $t(Early(ctx)), "</main>"), ctx);
    assert.ok(unwritten.length > 0);
    const done = finish(ctx, page);
    assert.equal(done.html, `<main><label for="s1"></label><input id="s1"><p id="s2"></p></main>`);
    const again = createContext(site);
    const a = again.id();
    const b = again.id();
    const c = again.id();
    assert.equal(finish(again, `${c}|${a}`).html, "s1|s2");
    assert.notEqual(b, a);
  });
});

describe("$head", () => {
  test("a later title, meta by name or property and canonical link replace earlier ones; the rest is appended", async () => {
    const ctx = createContext(site);
    const first = await part($head(ctx, [
      ["title", $h("<title>Site</title>")],
      ["meta:description", $h(`<meta name="description" content="site">`)],
      ["meta:og:title", $h(`<meta property="og:title" content="Site">`)],
      [null, $h(`<link rel="icon" href="/icon.svg">`)],
      ["link:canonical", $h(`<link rel="canonical" href="https://example.com/">`)],
    ]));
    const second = await part($head(ctx, [
      ["title", $h("<title>", $t(later("Post", 10)), "</title>")],
      ["meta:description", $h(`<meta name="description" content="post">`)],
      ["meta:og:title", $h(`<meta property="og:title" content="Post">`)],
      [null, $h(`<meta name="robots" content="noindex">`)],
      ["link:canonical", $h(`<link rel="canonical" href="https://example.com/post/">`)],
    ]));
    const done = finish(ctx, `<html><head>${first}</head><body>${second}</body></html>`);
    assert.equal(done.html, "<html><head></head><body></body></html>");
    assert.equal(
      done.usage.head,
      [
        "<title>Post</title>",
        `<meta name="description" content="post">`,
        `<meta property="og:title" content="Post">`,
        `<link rel="icon" href="/icon.svg">`,
        `<link rel="canonical" href="https://example.com/post/">`,
        `<meta name="robots" content="noindex">`,
      ].join(""),
    );
  });

  test("later follows the order of the head tokens in the page, not the order of the calls", async () => {
    const ctx = createContext(site);
    const called1 = await part($head(ctx, [["title", $h("<title>One</title>")]]));
    const called2 = await part($head(ctx, [["title", $h("<title>Two</title>")], [null, $h("<style>a{}</style>")]]));
    const done = finish(ctx, `${called2}<p>${called1}</p>`);
    assert.equal(done.html, "<p></p>");
    assert.equal(done.usage.head, "<title>One</title><style>a{}</style>");
  });

  test("id tokens inside head content get the page's numbers", async () => {
    const ctx = createContext(site);
    const id = ctx.id();
    const token = await part($head(ctx, [[null, $h("<meta", $a("content", id), ">")]]));
    const done = finish(ctx, `${token}<p${$a("id", id)}></p>`);
    assert.equal(done.html, `<p id="s1"></p>`);
    assert.equal(done.usage.head, `<meta content="s1">`);
  });
});

describe("finish", () => {
  test("leaves a private-use character it did not issue as it is", () => {
    const ctx = createContext(site);
    const id = ctx.id();
    const foreign = "i7 h3 head   ";
    const done = finish(ctx, `<p${$a("id", id)}>${foreign}</p>`);
    assert.equal(done.html, `<p id="s1">${foreign}</p>`);
  });

  test("$ctx.used fills Usage.stylesheets, sorted and without duplicates", () => {
    const ctx = createContext(site);
    ctx.used("src/b.tsx");
    ctx.used("src/a.tsx");
    ctx.used("src/b.tsx");
    const usage = finish(ctx, "").usage;
    assert.deepEqual(usage.stylesheets, ["src/a.tsx", "src/b.tsx"]);
    assert.deepEqual(usage.components, []);
    assert.deepEqual(usage.captures, []);
    assert.deepEqual(usage.diagnostics, []);
  });
});

describe("the design's worked example", () => {
  test("renders the page fragment and the usage record of the contract", async () => {
    const $file = "input.tsx";

    function Field({ label }: { label: string }, $ctx: RenderContext) {
      const id = $ctx.id();
      return $h("<p><label", $a("for", id), ">", $t(label), "</label><input", $a("id", id), "></p>");
    }

    function Page(_props: { url: URL }, $ctx: RenderContext) {
      return $h(
        '<main class="page">',
        $head($ctx, [["title", $h("<title>Contact</title>")]]),
        "<a",
        $u("href", "/about/", $ctx, $file, 377, "a"),
        ">About</a>",
        $k(Field, { label: "Name & surname" }),
        "</main>",
      );
    }

    const ctx = createContext({ ...site, base: "" });
    const page = await html(Page({ url: new URL("https://example.com/contact/") }, ctx), ctx);
    const done = finish(ctx, page);
    assert.equal(
      done.html,
      `<main class="page"><a href="/about/">About</a><p><label for="s1">Name &amp; surname</label><input id="s1"></p></main>`,
    );
    assert.equal(done.usage.head, "<title>Contact</title>");
    assert.deepEqual(done.usage.links, [{ href: "/about/", attribute: "href", file: "input.tsx", start: 377 }]);
  });
});

describe("$r, the children of <style> and <script>", () => {
  const site: SiteInfo = { site: "https://example.com", base: "/", urls: "directory", assetsDir: "_stato", routes: pages };
  const codes = (ctx: RenderContext): string[] => finish(ctx, "").usage.diagnostics.map((d) => d.code);

  test("writes text, numbers, arrays and Html as they are, and drops true, false, null and undefined", () => {
    const ctx = createContext(site);
    assert.equal($r(ctx, "style", "a.tsx", 0, 1, "p > a & b", 1, ["<x>", null], new Html("<i>"), true, undefined), "p > a & b1<x><i>");
    assert.deepEqual(codes(ctx), []);
  });

  test("awaits promises", async () => {
    const ctx = createContext(site);
    assert.equal(await part($r(ctx, "script", "a.tsx", 0, 1, Promise.resolve("let a = 1 < 2;"))), "let a = 1 < 2;");
    assert.deepEqual(codes(ctx), []);
  });

  test("reports SS2006 for </style in a style, and </script or <!-- in a script, in any case", async () => {
    for (const [tag, text] of [
      ["style", "a{}</style><b>"],
      ["style", "a{}</STYLE"],
      ["script", '{"t":"</script>"}'],
      ["script", "x </Script "],
      ["script", "<!-- x"],
    ] as const) {
      const ctx = createContext(site);
      await part($r(ctx, tag, "src/pages/index.tsx", 10, 20, Promise.resolve(text)));
      const [diagnostic] = finish(ctx, "").usage.diagnostics;
      assert.equal(diagnostic?.code, "SS2006", text);
      assert.deepEqual([diagnostic?.file, diagnostic?.start, diagnostic?.end], ["src/pages/index.tsx", 10, 20]);
    }
  });

  test("a closing sequence split over two children is still found", () => {
    const ctx = createContext(site);
    $r(ctx, "script", "a.tsx", 0, 1, "<", "/script>");
    assert.deepEqual(codes(ctx), ["SS2006"]);
  });

  test("the other element's closing tag and <!-- in a style are not refused", () => {
    const ctx = createContext(site);
    $r(ctx, "style", "a.tsx", 0, 1, "/* </script> <!-- */");
    $r(ctx, "script", "a.tsx", 0, 1, '"</style>"');
    assert.deepEqual(codes(ctx), []);
  });
});

describe("serialise, $c and $v", () => {
  test("serialise writes strings, finite numbers, booleans, null, arrays and plain objects, dropping undefined in an object", () => {
    assert.deepEqual(serialise("a\"<b"), { json: '"a\\"<b"' });
    assert.deepEqual(serialise(1.5), { json: "1.5" });
    assert.deepEqual(serialise(false), { json: "false" });
    assert.deepEqual(serialise(null), { json: "null" });
    assert.deepEqual(serialise([1, "x", [true]]), { json: '[1,"x",[true]]' });
    assert.deepEqual(serialise({ a: 1, gone: undefined, b: { c: null } }), { json: '{"a":1,"b":{"c":null}}' });
    assert.deepEqual(serialise(Object.assign(Object.create(null), { n: 2 })), { json: '{"n":2}' });
  });

  test("serialise refuses NaN, the infinities, -0 and undefined outside an object, and every value JSON cannot hold, with its path", () => {
    assert.deepEqual(serialise(Number.NaN), { bad: "", found: "NaN" });
    assert.deepEqual(serialise([1, Number.POSITIVE_INFINITY]), { bad: "[1]", found: "Infinity" });
    assert.deepEqual(serialise({ a: { b: Number.NEGATIVE_INFINITY } }), { bad: ".a.b", found: "-Infinity" });
    assert.deepEqual(serialise({ zero: -0 }), { bad: ".zero", found: "-0" });
    assert.deepEqual(serialise([undefined]), { bad: "[0]", found: "undefined" });
    assert.deepEqual(serialise(undefined), { bad: "", found: "undefined" });
    assert.deepEqual(serialise({ when: new Date(0) }), { bad: ".when", found: "a Date" });
    assert.deepEqual(serialise({ "a b": new Map() }), { bad: '["a b"]', found: "a Map" });
    assert.deepEqual(serialise([() => 1]), { bad: "[0]", found: "a function" });
    assert.deepEqual(serialise(1n), { bad: "", found: "1n" });
  });

  test("$c writes data-c alone with no values, and data-p as attribute-escaped JSON with values", () => {
    const ctx = createContext(site);
    assert.equal($c(ctx, "abcd", "src/a.tsx", [], []), ' data-c="abcd"');
    assert.equal($c(ctx, "wxyz", "src/b.tsx", [5, 'say "hi" & <go>'], [10, 20]), ' data-c="wxyz" data-p="[5,&quot;say \\&quot;hi\\&quot; &amp; &lt;go&gt;&quot;]"');
  });

  test("$c reports SS2020 into the page for a value serialise refuses, at its offset, and writes no data-p", () => {
    const ctx = createContext(site);
    assert.equal($c(ctx, "abcd", "src/a.tsx", [1, { when: new Date(0) }], [10, 42]), ' data-c="abcd"');
    const { usage } = finish(ctx, "");
    assert.deepEqual(usage.diagnostics, [
      {
        code: "SS2020",
        severity: "error",
        file: "src/a.tsx",
        start: 42,
        end: 42,
        message:
          "The value captured here is not JSON: found a Date at `.when`.\nIts type allowed it, but the value at build time cannot be written into the page.",
        fix: "Convert it in the component body before client code reads it.",
      },
    ]);
  });

  test("$v writes the raw text for one string, the decimal form for one number, and a JSON array otherwise", () => {
    const ctx = createContext(site);
    assert.equal($v(ctx, "s", "src/a.tsx", ['a "b"'], [1]), ' data-v="a &quot;b&quot;"');
    assert.equal($v(ctx, "n", "src/a.tsx", [12.5], [1]), ' data-v="12.5"');
    assert.equal($v(ctx, "j", "src/a.tsx", ["x", 2, true], [1, 2, 3]), ' data-v="[&quot;x&quot;,2,true]"');
  });

  test("a carriage return in data-v is a character reference, so the parser does not turn it into a line feed", () => {
    const ctx = createContext(site);
    assert.equal($v(ctx, "s", "src/a.tsx", ["a\r\nb\rc"], [1]), ' data-v="a&#13;\nb&#13;c"');
    assert.equal($v(ctx, "j", "src/a.tsx", ["a\r", 1], [1, 2]), ' data-v="[&quot;a\\r&quot;,1]"');
    assert.equal($c(ctx, "abcd", "src/a.tsx", ["a\r"], [1]), ' data-c="abcd" data-p="[&quot;a\\r&quot;]"');
  });

  test("$v reports SS2020 for NaN and for undefined outside an object, each at its own offset, and writes no data-v", () => {
    const ctx = createContext(site);
    assert.equal($v(ctx, "n", "src/a.tsx", [Number.NaN], [7]), "");
    assert.equal($v(ctx, "j", "src/a.tsx", ["x", undefined], [8, 9]), "");
    const { usage } = finish(ctx, "");
    assert.deepEqual(
      usage.diagnostics.map((d) => [d.code, d.start, d.message.split("\n")[0]]),
      [
        ["SS2020", 7, "The value captured here is not JSON: found NaN."],
        ["SS2020", 9, "The value captured here is not JSON: found undefined."],
      ],
    );
  });

  test("$l gives the text of data-l, passes eager on, and refuses any other value, naming the usage", () => {
    const l = (value: unknown): string | undefined => $l(value, "src/a.tsx", "3:7");
    assert.equal(l(undefined), undefined);
    for (const name of ["eager", "visible", "idle", "interact"]) assert.equal(l(name), name);
    assert.equal(l({ media: "(width > 40rem)" }), "media:(width > 40rem)");
    assert.equal(l({ interact: "s1" }), "interact:s1");
    for (const [value, given] of [
      ["lazy", '"lazy"'],
      ["media:(width > 1px)", '"media:(width > 1px)"'],
      [null, "null"],
      [true, "true"],
      [{ media: " " }, "an object with no media query and no id"],
      [{ media: 1 }, "an object with no media query and no id"],
      [{ interact: "" }, "an object with no media query and no id"],
      [["visible"], "an object with no media query and no id"],
    ] as const) {
      assert.throws(() => l(value), (error: Error) => error.message.startsWith(`src/a.tsx:3:7: The value of \`load\` is ${given}, `), given);
    }
  });

  test("$c writes data-l after data-c and data-p, and finish lists one entry per component and strategy", () => {
    const ctx = createContext(site);
    assert.equal($c(ctx, "wxyz", "src/b.tsx", [1], [0], "media:(width > 1px)"), ' data-c="wxyz" data-p="[1]" data-l="media:(width &gt; 1px)"');
    assert.equal($c(ctx, "wxyz", "src/b.tsx", [], [], "media:print"), ' data-c="wxyz" data-l="media:print"');
    $c(ctx, "wxyz", "src/b.tsx", [2], [0]);
    $c(ctx, "abcd", "src/a.tsx", [], [], "visible");
    const { usage } = finish(ctx, "");
    assert.deepEqual(usage.components, [
      { id: "abcd", load: "visible" },
      { id: "wxyz", load: "eager" },
      { id: "wxyz", load: "media" },
    ]);
    assert.deepEqual(usage.captures.map(({ component, bytes }) => [component, bytes]), [["abcd", 0], ["wxyz", 6]]);
  });

  test("finish lists each component once, eager, sorted by id, with the bytes of data-p its instances wrote", () => {
    const ctx = createContext(site);
    $c(ctx, "wxyz", "src/b.tsx", [1, 2], [0, 1]);
    $c(ctx, "abcd", "src/a.tsx", [], []);
    $c(ctx, "wxyz", "src/b.tsx", ["é"], [0]);
    const { usage } = finish(ctx, "");
    assert.deepEqual(usage.components, [
      { id: "abcd", load: "eager" },
      { id: "wxyz", load: "eager" },
    ]);
    assert.deepEqual(usage.captures, [
      { component: "abcd", bytes: 0 },
      { component: "wxyz", bytes: "[1,2]".length + Buffer.byteLength('["é"]') },
    ]);
  });
});

describe("the name of a tag held in a variable", () => {
  test("$n returns a member of the type and refuses any other value, naming the usage", () => {
    assert.equal($n("h2", ["h1", "h2"], "src/a.tsx", "4:6"), "h2");
    assert.throws(() => $n("script", ["h1", "h2"], "src/a.tsx", "4:6"), {
      message: 'src/a.tsx:4:6: The value of this tag is "script", which its type does not allow. It can be "h1" or "h2".',
    });
    assert.throws(() => $n(undefined, ["h1"], "src/a.tsx", "4:6"), /is undefined, which its type does not allow\. It can be "h1"\.$/);
  });

  test("$lost stops a use that a parent has marked at a form which takes nothing from it", () => {
    for (const own of [undefined, "", " ", ' data-r="abcd0"']) $lost(own, "src/a.tsx", "4:6");
    assert.throws(() => $lost(' data-o="abcd0"', "src/a.tsx", "4:6"), /^Error: src\/a\.tsx:4:6: a component around this one passes it state or a handler/);
  });

  test("$e writes the name in both tags, around parts that may be promises", async () => {
    assert.equal(await html($h($e("h1", ' id="a">', "x"))), '<h1 id="a">x</h1>');
    assert.equal(await html($h($e("h1", ">", later("slow", 5), "x"))), "<h1>slowx</h1>");
  });
});

describe("the tag scanner", () => {
  const shape = (html: string) => {
    const { top, tags, loose, closed } = scan(html);
    return [top.map((tag) => tag.name), tags.length, loose, closed];
  };

  test("counts the outermost elements and says whether text or a comment sits beside them", () => {
    assert.deepEqual(shape("<p>a<b>c</b></p>"), [["p"], 2, false, true]);
    assert.deepEqual(shape("<p>a</p><p>b</p>"), [["p", "p"], 2, false, true]);
    assert.deepEqual(shape("text"), [[], 0, true, true]);
    assert.deepEqual(shape(""), [[], 0, false, true]);
    assert.deepEqual(shape("\n <p></p> \n"), [["p"], 1, false, true]);
    assert.deepEqual(shape("<p></p> tail"), [["p"], 1, true, true]);
    assert.deepEqual(shape("<!-- <b> --><p></p>"), [["p"], 1, true, true]);
    assert.deepEqual(shape("<p><!-- </p><b> --></p>"), [["p"], 1, false, true]);
  });

  test("closes void elements and self-closed foreign ones, and reports an element left open", () => {
    assert.deepEqual(shape("<img src=\"a.png\">"), [["img"], 1, false, true]);
    assert.deepEqual(shape("<input><br>"), [["input", "br"], 2, false, true]);
    assert.deepEqual(shape('<svg><path d="M0"/><path d="M1"/></svg>'), [["svg"], 3, false, true]);
    assert.deepEqual(shape("<ul><li>a<li>b</ul>"), [["ul"], 3, false, true]);
    assert.deepEqual(shape("<p>a<p>b"), [["p"], 2, false, false]);
    assert.deepEqual(shape("</b><p></p>"), [["p"], 1, true, true]);
  });

  test("reads no tag inside a raw-text element or an attribute value", () => {
    assert.deepEqual(shape("<div><style>a > b {} <p></style><script>'</div><i>'</script></div>"), [["div"], 3, false, true]);
    assert.deepEqual(shape("<textarea></p><b></textarea>"), [["textarea"], 1, false, true]);
    assert.deepEqual(shape("<textarea>\u0130stanbul</TEXTAREA>"), [["textarea"], 1, false, true]);
    assert.deepEqual(shape("<p title=\"a > b <i data-c='x'>\">1 < 2</p>"), [["p"], 1, false, true]);
    assert.deepEqual([...(scan("<A HREF='/x>' data-R=k1 hidden>").top[0]?.attributes ?? [])], [["href", "/x>"], ["data-r", "k1"], ["hidden", ""]]);
  });

  test("the place for a new attribute is before the end of the start tag", () => {
    const add = (html: string): string => {
      const end = scan(html).top[0]?.end ?? -1;
      return `${html.slice(0, end)} x${html.slice(end)}`;
    };
    assert.equal(add('<p class="a>b">c</p>'), '<p class="a>b" x>c</p>');
    assert.equal(add("<svg/>"), "<svg x/>");
    assert.equal(add("<a href=/b/>c</a>"), "<a href=/b/ x>c</a>");
  });
});

describe("$b", () => {
  const side = (html: string, more: Partial<Parameters<typeof $b>[4][number]> = {}) => ({
    marker: "abcd1",
    last: 2,
    name: "Card",
    start: 10,
    end: 20,
    html: () => new Html(html),
    ...more,
  });
  const run = (active: number, ...sides: Parameters<typeof $b>[4]) => {
    const ctx = createContext(site);
    const html = $b(ctx, "box.tsx", "3:7", active, sides);
    assert.equal(typeof html, "string");
    return { html, found: finish(ctx, "").usage.diagnostics.map((d) => [d.code, d.file, d.start, d.end, d.message.split("\n")[0]]) };
  };

  test("writes the active side in place and every other one in its template, telling each which it is", () => {
    const told: boolean[] = [];
    const html = (on: boolean) => {
      told.push(on);
      return $h(`<p>${on}</p>`);
    };
    const sides = [side("", { html }), side("", { marker: "abcd3", last: 3, html })];
    assert.equal(run(1, ...sides).html, '<template data-t="abcd1"><p>false</p></template><p>true</p>');
    assert.equal(run(-1, ...sides).html, '<template data-t="abcd1"><p>false</p></template><template data-t="abcd3"><p>false</p></template>');
    assert.deepEqual(told, [false, true, false, false]);
  });

  test("in a row every side keeps its template, empty right after the side that is shown", async () => {
    const outer = (active: number, inner: number, ctx = createContext(site)) => {
      const nested = side("", { marker: "abcd2", html: () => new Html('<i data-r="abcd2">n</i>') });
      const first = side("", { html: () => $h("<p>", $b(ctx, "box.tsx", "3:9", inner, [nested], true), "</p>") });
      return $b(ctx, "box.tsx", "3:7", active, [first, side("<b>x</b>", { marker: "abcd3", last: 3 })], true);
    };
    const [closed, open] = ['<template data-t="abcd2"><i data-r="abcd2">n</i></template>', '<i data-r="abcd2">n</i><template data-t="abcd2"></template>'];
    assert.equal(outer(0, 0), `<p>${open}</p><template data-t="abcd1"></template><template data-t="abcd3"><b>x</b></template>`);
    assert.equal(outer(1, -1), `<template data-t="abcd1"><p>${closed}</p></template><b>x</b><template data-t="abcd3"></template>`);
    assert.equal(outer(-1, -1), `<template data-t="abcd1"><p>${closed}</p></template><template data-t="abcd3"><b>x</b></template>`);
    const ctx = createContext(site);
    assert.equal(await part($b(ctx, "box.tsx", "3:7", 0, [side("", { html: () => later(new Html("<p></p>"), 1) })], true)), '<p></p><template data-t="abcd1"></template>');
    assert.deepEqual(finish(ctx, "").usage.diagnostics, []);
  });

  test("marks the element of a component side after the author's attributes, and waits for an async one", async () => {
    const mark = [' data-r="abcd1"', ' data-i="0"'];
    assert.equal(run(0, side('<p class="a">x</p>', { mark })).html, '<p class="a" data-r="abcd1" data-i="0">x</p>');
    const ctx = createContext(site);
    const html = await part($b(ctx, "box.tsx", "3:7", -1, [side("", { mark, html: () => later(new Html("<img>"), 1) })]));
    assert.equal(html, '<template data-t="abcd1"><img data-r="abcd1" data-i="0"></template>');
  });

  test("a component side whose element this component already marks is an error", () => {
    assert.throws(() => run(0, side('<p data-r="abcd2">x</p>', { mark: [' data-r="abcd1"'] })), /^Error: box\.tsx:3:7: `<Card>` is a branch and returns an element that this component already binds/);
  });

  test("a side that throws while it is not shown says where the branch is and that every side is rendered", async () => {
    const thrown = new TypeError("Cannot read properties of null (reading 'name')");
    const fail = () => {
      throw thrown;
    };
    const message =
      "SS2080  box.tsx:3:7\n`<Card>` in this branch could not be rendered: Cannot read properties of null (reading 'name'). A side is rendered by the build whether or not it is shown, so everything it reads must have a value while it is hidden too, as in `user?.name`. See `npx statosphere guide SS2080`.";
    const check = (error: unknown): boolean => {
      assert.ok(error instanceof Error);
      assert.equal(error.message, message);
      assert.equal(error.cause, thrown);
      assert.ok(error.stack?.endsWith((thrown.stack as string).slice((thrown.stack as string).indexOf("\n    at"))));
      return true;
    };
    assert.throws(() => run(-1, side("", { html: fail })), check);
    const ctx = createContext(site);
    await assert.rejects(part($b(ctx, "box.tsx", "3:7", -1, [side("", { html: async () => fail() })])), check);
    await assert.rejects(part($b(ctx, "box.tsx", "3:7", -1, [side("", { html: () => $h($k(fail, {})) })])), check);
    const inner = side("", { html: fail });
    assert.throws(() => run(-1, side("", { name: "Outer", html: () => $h($b(ctx, "box.tsx", "3:7", -1, [inner])) })), check);
    assert.throws(() => run(0, side("", { html: fail })), (error) => error === thrown);
  });

  test("SS1120 says what a side's output is when it is not one element, once per place in the source", () => {
    const shapes: readonly (readonly [string, string | undefined])[] = [
      ["<p></p>", undefined],
      ["<br>", undefined],
      ["<textarea>\u0130stanbul</textarea>", undefined],
      ["<p></p><p></p>", "2 elements"],
      ["text", "no element, only text"],
      ["", "nothing"],
      ["<p></p>!", "one element with text or a comment beside it"],
      ["<!-- a --><p></p>", "one element with text or a comment beside it"],
      ["<p>a", "an element that is never closed"],
    ];
    for (const [html, found] of shapes) {
      const expected = found === undefined ? [] : [["SS1120", "box.tsx", 10, 20, `\`<Card>\` is a branch of a condition on state, and its output is not exactly one element: found ${found}.`]];
      assert.deepEqual(run(-1, side(html), side(html)).found, expected, html);
    }
  });

  test("a marker that neither this side nor a root inside it finds is an error, unless the compiler followed it there", () => {
    const codes = (html: string, more?: Parameters<typeof side>[1]) => run(-1, side(html, more)).found.map(([code]) => code);
    const foreign = /box\.tsx:[^`]+`<Card>` is a branch of a condition on state and holds an element that another component changes/;
    assert.deepEqual(codes('<p data-r="abcd1"><b data-r="abcd2">x</b></p>'), []);
    assert.deepEqual(codes('<p data-r="abcd1"><template data-t="abcd2"><b data-r="abcd2"></b></template></p>'), []);
    assert.deepEqual(codes('<div><p data-c="wxyz"></p></div>'), []);
    assert.deepEqual(codes('<div><p data-c="wxyz"><b data-r="wxyz1"></b><template data-t="wxyz2"><i data-r="wxyz2"></i></template></p></div>'), []);
    assert.deepEqual(codes('<div><p data-c="wxyz" data-b="mnop"><b data-r="mnop1"></b></p></div>'), []);
    assert.deepEqual(codes('<div data-c="wxyz"><p data-c="mnop" data-o="wxyz3"></p></div>'), []);
    assert.deepEqual(codes('<div><p data-c="Fold_wxyz"><b data-r="Fold_wxyz.4"></b></p></div>'), []);
    for (const html of [
      '<div><p data-c="mnop" data-o="wxyz3"></p></div>',
      '<div><p data-c="wxyz"></p><b data-r="wxyz1"></b></div>',
      '<div><p data-r="wxyz1"></p></div>',
      '<div><template data-t="wxyz1"></template></div>',
      '<div><p data-r="abcd3"></p></div>',
      `<div><textarea>${"\u0130".repeat(20)}</textarea><p data-r="wxyz1"></p></div>`,
    ]) {
      assert.throws(() => codes(html), foreign, html);
      const followed = createContext(site);
      assert.equal(write($b(followed, "box.tsx", "3:7", -1, [side(html)], false, false, true), followed), `<template data-t="abcd1">${html}</template>`);
    }
    assert.deepEqual(codes('<div title="data-c=1"><!-- <p data-c="x"> -->data-c</div>'), []);
    assert.deepEqual(codes('<p data-r="Box_abcd.1"><b data-r="Box_abcd.2"></b></p>', { marker: "Box_abcd.1" }), []);
  });

  test("a live root in a branch of a row of a client list starts when it is shown", () => {
    const row = createContext(site);
    assert.equal(write($b(row, "box.tsx", "3:7", -1, [side('<div><p data-c="wxyz"></p></div>')], true), row), '<template data-t="abcd1"><div><p data-c="wxyz"></p></div></template>');
    assert.equal(stateOf(row).branches, true);
  });
});

describe("rendering from the top down", () => {
  const order: string[] = [];
  const Leaf = ({ name }: { name: string }) => {
    order.push(name);
    return $h(`<i>${name}</i>`);
  };
  const Box = ({ children }: { children: Html }) => {
    order.push("Box");
    return $h("<div>", $t(children), "</div>");
  };

  test("a component is called when the HTML around it is written, after the one that receives it", async () => {
    order.length = 0;
    const page = $h($k(Box, { children: $h($k(Leaf, { name: "a" }), $k(Leaf, { name: "b" })) }));
    assert.deepEqual(order, []);
    assert.equal(await html(page), "<div><i>a</i><i>b</i></div>");
    assert.deepEqual(order, ["Box", "a", "b"]);
  });

  test("children written twice are rendered twice, each with ids of its own, and children never written are not rendered", async () => {
    const Field = (_: object, ctx: RenderContext) => $h("<b", $a("id", ctx.id()), "></b>");
    const Twice = ({ children }: { children: Html }) => $h($t(children), $t(children));
    const Never = (_: { children: Html }) => $h("<hr>");
    const ctx = createContext(site);
    order.length = 0;
    const text = await html($h($k(Twice, { children: $h($k(Field, {})) }), $k(Never, { children: $h($k(Leaf, { name: "x" })) })), ctx);
    assert.equal(finish(ctx, text).html, '<b id="s1"></b><b id="s2"></b><hr>');
    assert.deepEqual(order, []);
  });

  test("the props of a component are evaluated where they are written", async () => {
    let count = 0;
    const rows = ["a", "b"].map(() => {
      count += 1;
      return $h($k(Leaf, { name: String(count) }));
    });
    assert.equal(await html($h($k(Box, { children: $h($t(rows)) }))), "<div><i>1</i><i>2</i></div>");
  });

  test("a promise child that is never written does not stop the render, and one that is written fails it", async () => {
    const failed = async (): Promise<string> => {
      throw new Error("late");
    };
    const Never = (_: { children: Html }) => $h("<hr>");
    assert.equal(await html($h($k(Never, { children: $h($t(failed())) }))), "<hr>");
    await new Promise((done) => setTimeout(done, 5));
    await assert.rejects(html($h($k(Box, { children: $h($t(failed())) }))), /^Error: late$/);
  });

  test("$k gives a component its props, a context, the load strategy and the parent's marker, and refuses what is no component", async () => {
    const seen: unknown[] = [];
    const Seen = (...given: unknown[]) => {
      seen.push(given[0], given[2], given[3]);
      return null;
    };
    assert.equal(await part($k(Seen, { a: 1 }, "visible", "abcd1")), "");
    assert.deepEqual(seen, [{ a: 1 }, "visible", "abcd1"]);
    assert.throws(() => $k(undefined, {}), /^Error: A component in this markup is undefined, not a function\.$/);
  });

  test("a bare branch writes the active side alone and calls no other", async () => {
    const side = (name: string) => ({ marker: "", last: 0, name, start: 0, end: 0, html: () => $h($k(Leaf, { name })) });
    const bare = (active: number) => part($b(createContext(site), "box.tsx", "3:7", active, [side("a"), side("b")], false, true));
    order.length = 0;
    assert.equal(await bare(1), "<i>b</i>");
    assert.equal(await bare(-1), "");
    assert.deepEqual(order, ["b"]);
  });
});

describe("the value of a <select> and of a <textarea>", () => {
  test("marks the first option whose value or text is equal, and changes nothing when none is", () => {
    const options = '<option value="a">A</option><option value="b">B</option><option value="b">C</option>';
    assert.equal($select("b", options), options.replace('value="b"', 'value="b" selected'));
    assert.equal($select(2, "<option>1</option><option>\n  2 </option>"), "<option>1</option><option selected>\n  2 </option>");
    assert.equal($select("a & b", "<option>a &amp; b</option>"), "<option selected>a &amp; b</option>");
    assert.equal($select("x > y", '<option value="x &gt; y">z</option>'), '<option value="x &gt; y" selected>z</option>');
    for (const value of ["c", null, undefined, false]) assert.equal($select(value, options), options);
  });

  test("leaves an option inside a <template> alone, and waits for async children", async () => {
    const hidden = '<template data-t="abcd1"><option value="a">A</option></template>';
    assert.equal($select("a", hidden, '<option value="a">B</option>'), `${hidden}<option value="a" selected>B</option>`);
    assert.equal(await part($select("a", Promise.resolve("<option>a</option>"))), "<option selected>a</option>");
  });

  test("escapes the text of a <textarea> once and keeps its first newline", () => {
    assert.equal($textarea("</textarea><b>&"), "&lt;/textarea&gt;&lt;b&gt;&amp;");
    assert.equal($textarea("\nx"), "\n\nx");
    assert.equal($textarea("\r\nx"), "\n\r\nx");
    assert.equal($textarea(null), "");
    assert.equal($textarea(0), "0");
  });

  test("$nl keeps the first newline of what is written after a tag that drops one, whichever part brings it", async () => {
    const kept = (...parts: readonly Part[]): Promise<string> => part($nl(...parts));
    assert.equal(await kept($t("\nx")), "\n\nx");
    assert.equal(await kept($t("\n\nx")), "\n\n\nx");
    assert.equal(await kept($t(null), Promise.resolve("\ny")), "\n\ny");
    assert.equal(await kept($t("x"), "\ny"), "x\ny");
    assert.equal(await kept($t("")), "");
  });
});

describe("$rows", () => {
  test("a component that throws in the row template says where the list is and that the build renders a row without an item", async () => {
    const thrown = new TypeError("Cannot read properties of null (reading 'slice')");
    const broken = new Html(() => {
      throw thrown;
    });
    const ctx = createContext(site);
    const message =
      "SS2080  src/a.tsx:4:9\nA row without an item could not be rendered: Cannot read properties of null (reading 'slice'). The build renders one such row for each list, which the browser copies for a new item, so what a component or a context in it reads must allow `null`, as in `items ?? []` or `user?.name`. See `npx statosphere guide SS2080`.";
    await assert.rejects(async () => part($rows(ctx, "src/a.tsx", 1, 2, "x0", [], () => $row(1, new Html("<li></li>")), broken, [], false, "4:9")), { message, cause: thrown });
  });

  const skeleton = new Html("<li data-r=\"x1\"></li>");
  const li = (item: { id: unknown; name?: string }): ReturnType<typeof $row> => $row(item.id, new Html(`<li a=">" data-r="x1"><b>${item.name ?? ""}</b></li>`));
  const rendered = async (items: readonly { id: unknown }[] | null | undefined, row: (item: { id: unknown }) => Row | Promise<Row> = li) => {
    const ctx = createContext(site);
    const html = await part($rows(ctx, "src/a.tsx", 1, 2, "x0", items, row, skeleton));
    return { html, codes: finish(ctx, "").usage.diagnostics.map(({ code, start, end }) => `${code} ${start} ${end}`) };
  };
  const template = '<template data-t="x0"><li data-r="x1"></li></template>';

  test("writes each row with an escaped data-k as the last attribute of its root, then the template", async () => {
    const { html, codes } = await rendered([{ id: 'a"<&' }, { id: 2 }]);
    assert.equal(html, `<li a=">" data-r="x1" data-k="a&quot;&lt;&amp;"><b></b></li><li a=">" data-r="x1" data-k="2"><b></b></li>${template}`);
    assert.deepEqual(codes, []);
  });

  test("writes the template alone for no items, for a missing source and in a side that is not shown", async () => {
    for (const items of [[], null, undefined]) assert.equal((await rendered(items)).html, template);
  });

  test("waits for rows that are promises, and keeps their order", async () => {
    const later = async (item: { id: unknown }): Promise<Row> => {
      if (item.id === 1) await new Promise((done) => setTimeout(done, 5));
      return li(item);
    };
    assert.match((await rendered([{ id: 1 }, { id: 2 }], later)).html, /data-k="1".*data-k="2".*<template/);
  });

  test("reports SS2040 for a repeated key and a key of another type, and allows one item twice and any number of rows", async () => {
    assert.deepEqual((await rendered([{ id: 1 }, { id: "1" }])).codes, ["SS2040 1 2"]);
    assert.deepEqual((await rendered([{ id: undefined }])).codes, ["SS2040 1 2"]);
    const ctx = createContext(site);
    $rows(ctx, "src/a.tsx", 1, 2, "x0", ["a", "a"], (_, index) => $row(index, new Html("<li></li>")), skeleton);
    assert.deepEqual(finish(ctx, "").usage.diagnostics, []);
    assert.deepEqual((await rendered(Array.from({ length: 2001 }, (_, id) => ({ id })))).codes, []);
  });
});

describe("$list, $pick and the data island", () => {
  const text = (part: unknown): string => part as string;
  const li = (item: { id: unknown }): ReturnType<typeof $row> => $row(item.id, new Html(`<li a=">">${String(item.id)}</li>`));
  const render = (ids: readonly unknown[], shown: (rows: { id: unknown }[]) => { id: unknown }[] | null) => {
    const ctx = createContext(site);
    const rows = ids.map((id) => ({ id }));
    const data = $island("always");
    const html = text($list(ctx, "src/a.tsx", 1, 2, data, 0, rows, shown(rows), li));
    return { ctx, data, html, codes: () => finish(ctx, "").usage.diagnostics.map(({ code, severity }) => `${code} ${severity}`) };
  };

  test("writes the shown rows in their order, then the others hidden, and records the place of each", () => {
    const { html, data } = render([1, 2, 3], ([a, , c]) => [c, a] as { id: unknown }[]);
    assert.equal(html, '<li a=">">3</li><li a=">">1</li><li a=">" hidden>2</li>');
    assert.deepEqual(data.positions, [[1, 2, 0]]);
  });

  test("in a branch that is not shown, writes every row in the order of the source with none hidden", () => {
    const { html, data } = render([2, 1], () => null);
    assert.equal(html, '<li a=">">2</li><li a=">">1</li>');
    assert.deepEqual(data.positions, [[0, 1]]);
  });

  test("reports SS2040 for a repeated key, a key of another type and an item twice, and SS3030 over 2000 rows", () => {
    assert.deepEqual(render([1, "1"], (rows) => rows).codes(), ["SS2040 error"]);
    assert.deepEqual(render([null], (rows) => rows).codes(), ["SS2040 error"]);
    const ctx = createContext(site);
    text($list(ctx, "src/a.tsx", 1, 2, $island("always"), 0, ["a", "a"], ["a", "a"], (_, index) => $row(index, new Html("<li></li>"))));
    assert.deepEqual(finish(ctx, "").usage.diagnostics.map(({ code }) => code), ["SS2040"]);
    assert.deepEqual(render(Array.from({ length: 2000 }, (_, id) => id), (rows) => rows).codes(), []);
    assert.deepEqual(render(Array.from({ length: 2001 }, (_, id) => id), (rows) => rows).codes(), ["SS3030 warning"]);
  });

  test("$pick keeps the named fields to any depth and leaves out what is not there", () => {
    const item = { a: 1, b: { c: 2, d: 3 }, e: new Date(0) };
    assert.deepEqual($pick(item, { a: true, b: { c: true }, gone: true }), { a: 1, b: { c: 2 } });
    assert.deepEqual($pick([item, item], { a: true }, true), [{ a: 1 }, { a: 1 }]);
    assert.equal($pick(null, { a: true }), null);
    assert.deepEqual($pick({}, JSON.parse('{"constructor":true}')), {});
  });

  test("SS3020 warns once over 10240 bytes of captures, places of rows left out", () => {
    const codes = (value: string, mode?: "always"): string[] => {
      const ctx = createContext(site);
      const data = mode === undefined ? undefined : $island(mode);
      if (data !== undefined) data.positions[0] = Array.from({ length: 5000 }, (_, place) => place);
      for (let count = 0; count < 2; count += 1) $c(ctx, "abcd", "src/a.tsx", [value], [0], undefined, data);
      return finish(ctx, "").usage.diagnostics.map(({ code, severity }) => `${code} ${severity}`);
    };
    for (const mode of [undefined, "always"] as const) {
      assert.deepEqual(codes("x".repeat(10236), mode), []);
      assert.deepEqual(codes("x".repeat(10237), mode), ["SS3020 warning"]);
    }
  });

  test("an island is the last child of its root, cannot close its script, and is used over 2048 bytes or always", () => {
    const write = (mode: "auto" | "always", value: string): string => {
      const ctx = createContext(site);
      const data = $island(mode);
      return `<p${$c(ctx, "abcd", "src/a.tsx", [value], [0], undefined, data)}>${text($d(data, "<b>x</b>"))}</p>`;
    };
    assert.equal(write("auto", "x".repeat(2044)), `<p data-c="abcd" data-p="[&quot;${"x".repeat(2044)}&quot;]"><b>x</b></p>`);
    assert.equal(write("auto", "x".repeat(2045)), `<p data-c="abcd"><b>x</b><script type="application/json" data-d>["${"x".repeat(2045)}"]</script></p>`);
    assert.equal(write("always", "</script><!--"), '<p data-c="abcd"><b>x</b><script type="application/json" data-d>["\\u003c/script>\\u003c!--"]</script></p>');
  });
});
