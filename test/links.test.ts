import assert from "node:assert/strict";
import { test } from "node:test";
import { checkLinks, type LinkTargets } from "../src/build/links.ts";
import { redirectProblem } from "../src/router/redirects.ts";
import type { Route } from "../src/router/routes.ts";

const route = (pattern: string, file: string, params: readonly string[] = []): Route => ({ kind: "page", pattern, file, layouts: [], params });

const targets: LinkTargets = {
  routes: [route("/", "src/pages/index.tsx"), route("/about/", "src/pages/about.tsx"), route("/films/[slug]/", "src/pages/films/[slug].tsx", ["slug"])],
  urls: "directory",
  base: "/",
  assetsDir: "_stato",
  written: new Set(["index.html", "about/index.html", "films/am\u00e9lie/index.html", "films/a b/index.html", "_stato/a b.js", "logo.svg"]),
  redirects: ["/old/", "/caf%C3%A9/", "/old.html", "/deep/a%20b"],
};

const linkTo = (href: string, start = 0) => ({ href, attribute: "href", file: "src/pages/index.tsx", start });

const brokenOf = (hrefs: readonly string[]): string[] => {
  const pages = [{ url: "/", links: hrefs.map(linkTo) }];
  return checkLinks(pages, targets, "error").map(({ start }) => hrefs[start] ?? "");
};

test("a link leads to a page, a file or the old path of a redirect, however it is spelled", () => {
  const right = ["/", "/about", "/about/", "/about/?a=1", "/about#top", "/about/?a=/x#/y", "/films/am%C3%A9lie/", "/films/am\u00e9lie", "/films/a%20b/?q", "/old", "/old/", "/old/?a#b", "/old.html", "/caf\u00e9", "/caf%C3%A9/#x", "/deep/a b/", "/logo.svg?v=1", "/_stato/a%20b.js"];
  const wrong = ["/abou", "/about//x", "/films/", "/films/none/", "/films/none/?a=1", "/older/", "/old/x", "/caf%C3/", "/logo.svgz", "/_stato/none.js", "/%E0%A4%A"];
  assert.deepEqual(brokenOf([...right, ...wrong]), wrong);
});

test("each place that holds a broken link is named once, in the order of the files, with the pages that show it", () => {
  const at = (file: string, start: number, href: string) => ({ ...linkTo(href, start), file });
  const pages = [
    { url: "/b/", links: [at("src/b.tsx", 9, "/none/"), at("src/a.tsx", 5, "/gone/#x"), at("src/a.tsx", 5, "/gone/")] },
    { url: "/a/", links: [at("src/b.tsx", 9, "/none/"), at("src/a.tsx", 2, "/none/?q"), at("src/b.tsx", 9, "/none/")] },
  ];
  const found = checkLinks(pages, targets, "warning");
  assert.deepEqual(found.map(({ file, start, severity }) => `${file} ${start} ${severity}`), ["src/a.tsx 2 warning", "src/a.tsx 5 warning", "src/a.tsx 5 warning", "src/b.tsx 9 warning"]);
  assert.deepEqual(found.map(({ message }) => /\/(?:gone|none)\/[#?]?\w?/.exec(message)?.[0]), ["/none/?q", "/gone/", "/gone/#x", "/none/"]);
  assert.match(found[3]?.message ?? "", /\/b\/.*1 other page/s);
});

test("a path is decoded once for each address and each redirect, not for each link", (context) => {
  const decoded = context.mock.method(globalThis, "decodeURIComponent");
  const redirects = Array.from({ length: 100 }, (_, index) => `/old/${index}/`);
  const pages = Array.from({ length: 200 }, (_, page) => ({ url: `/${page}/`, links: Array.from({ length: 40 }, (_, index) => linkTo(`/about/?from=${page}-${index}`)) }));
  assert.deepEqual(checkLinks(pages, { ...targets, redirects }, "error"), []);
  assert.ok(decoded.mock.callCount() < 1000, `${decoded.mock.callCount()} segments for 8000 links to one address, with 100 redirects`);

  decoded.mock.resetCalls();
  const site = { site: "https://example.com", base: "/", urls: "directory" } as const;
  assert.equal(redirectProblem(Object.fromEntries(redirects.map((from) => [from, "/about/"])), site), undefined);
  assert.ok(decoded.mock.callCount() < 3000, `${decoded.mock.callCount()} segments for 100 redirects`);
});
