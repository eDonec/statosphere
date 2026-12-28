import assert from "node:assert/strict";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { collectRoutes, discoverRoutes } from "../src/router/discover.ts";
import { fileForm, matchRoute, outputFile, pageUrl, paramProblem, type Route } from "../src/router/routes.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const page = "export default function Page() { return <main />; }\n";
const sites: string[] = [];

function site(name: string, files: readonly string[]): string {
  const full = `router-${name}`;
  sites.push(full);
  return writeSite(full, Object.fromEntries(files.map((file) => [`src/pages/${file}`, page])));
}

function discover(name: string, files: readonly string[]) {
  const root = site(name, files);
  return discoverRoutes(join(root, "src", "pages"), root);
}

function routeOf(routes: readonly Route[], file: string): Route {
  const route = routes.find((r) => r.file === `src/pages/${file}`);
  assert.ok(route, `${file} is a route`);
  return route;
}

after(() => {
  for (const name of sites) removeSite(name);
});

describe("the SPEC 6.1 table", () => {
  const rows: readonly {
    file: string;
    kind: Route["kind"];
    pattern: string;
    params: Record<string, string>;
    directory: [string, string];
    file_: [string, string];
  }[] = [
    {
      file: "index.tsx",
      kind: "page",
      pattern: "/",
      params: {},
      directory: ["/", "index.html"],
      file_: ["/index.html", "index.html"],
    },
    {
      file: "about.tsx",
      kind: "page",
      pattern: "/about/",
      params: {},
      directory: ["/about/", "about/index.html"],
      file_: ["/about.html", "about.html"],
    },
    {
      file: "blog/index.tsx",
      kind: "page",
      pattern: "/blog/",
      params: {},
      directory: ["/blog/", "blog/index.html"],
      file_: ["/blog/index.html", "blog/index.html"],
    },
    {
      file: "blog/[slug].tsx",
      kind: "page",
      pattern: "/blog/[slug]/",
      params: { slug: "hello" },
      directory: ["/blog/hello/", "blog/hello/index.html"],
      file_: ["/blog/hello.html", "blog/hello.html"],
    },
    {
      file: "docs/[...path].tsx",
      kind: "page",
      pattern: "/docs/[...path]/",
      params: { path: "a/b" },
      directory: ["/docs/a/b/", "docs/a/b/index.html"],
      file_: ["/docs/a/b.html", "docs/a/b.html"],
    },
    {
      file: "404.tsx",
      kind: "notFound",
      pattern: "/404.html",
      params: {},
      directory: ["/404.html", "404.html"],
      file_: ["/404.html", "404.html"],
    },
    {
      file: "sitemap.xml.ts",
      kind: "file",
      pattern: "/sitemap.xml",
      params: {},
      directory: ["/sitemap.xml", "sitemap.xml"],
      file_: ["/sitemap.xml", "sitemap.xml"],
    },
    {
      file: "feed.xml.ts",
      kind: "file",
      pattern: "/feed.xml",
      params: {},
      directory: ["/feed.xml", "feed.xml"],
      file_: ["/feed.xml", "feed.xml"],
    },
    {
      file: "r/[style]/[name].min.json.ts",
      kind: "file",
      pattern: "/r/[style]/[name].min.json",
      params: { style: "new york", name: "été" },
      directory: ["/r/new%20york/%C3%A9t%C3%A9.min.json", "r/new york/été.min.json"],
      file_: ["/r/new%20york/%C3%A9t%C3%A9.min.json", "r/new york/été.min.json"],
    },
    {
      file: "docs/[...path].md.ts",
      kind: "file",
      pattern: "/docs/[...path].md",
      params: { path: "forms/next" },
      directory: ["/docs/forms/next.md", "docs/forms/next.md"],
      file_: ["/docs/forms/next.md", "docs/forms/next.md"],
    },
  ];

  const { routes, diagnostics } = discover(
    "table",
    rows.map((row) => row.file),
  );

  test("reports nothing", () => {
    assert.deepEqual(diagnostics, []);
  });

  for (const row of rows) {
    test(`${row.file} has kind ${row.kind} and pattern ${row.pattern}`, () => {
      const route = routeOf(routes, row.file);
      assert.equal(route.kind, row.kind);
      assert.equal(route.pattern, row.pattern);
      assert.deepEqual(route.params, Object.keys(row.params));
    });

    test(`${row.file} with urls: "directory"`, () => {
      const route = routeOf(routes, row.file);
      assert.equal(pageUrl(route, row.params, "directory"), row.directory[0]);
      assert.equal(outputFile(route, row.params, "directory"), row.directory[1]);
    });

    test(`${row.file} with urls: "file"`, () => {
      const route = routeOf(routes, row.file);
      assert.equal(pageUrl(route, row.params, "file"), row.file_[0]);
      assert.equal(outputFile(route, row.params, "file"), row.file_[1]);
    });
  }
});

test("a behaviour file under src/pages is not a route", () => {
  const { routes, diagnostics } = discover("behaviour", ["index.tsx", "carousel.client.ts", "feed.xml.ts"]);
  assert.deepEqual(diagnostics, []);
  assert.deepEqual(
    routes.map((r) => r.file),
    ["src/pages/feed.xml.ts", "src/pages/index.tsx"],
  );
});

test("a .ts file with a param and no extension is not a route", () => {
  assert.deepEqual(collectRoutes(["src/pages/[slug].ts", "src/pages/[...path].ts", "src/pages/helper.ts"], "src/pages").routes, []);
});

test("a param stands for the whole name before the extension, and [x] is text in any other place", () => {
  const { routes } = collectRoutes(["src/pages/og-[slug].png.ts", "src/pages/[slug].md.tsx"], "src/pages");
  assert.deepEqual(
    routes.map(({ pattern, params }) => [pattern, params]),
    [["/[slug].md/", []], ["/og-[slug].png", []]],
  );
});

test("a file or folder whose name starts with _ is not a route", () => {
  const { routes, diagnostics } = discover("underscore", [
    "index.tsx",
    "_layout.tsx",
    "_draft.tsx",
    "_parts/card.tsx",
    "blog/_hidden.tsx",
    "blog/_drafts/post.tsx",
  ]);
  assert.deepEqual(diagnostics, []);
  assert.deepEqual(
    routes.map((r) => r.file),
    ["src/pages/index.tsx"],
  );
});

test("the layout chain of a nested page lists its layouts from the root down", () => {
  const { routes } = discover("layouts", [
    "_layout.tsx",
    "index.tsx",
    "docs/_layout.tsx",
    "docs/guide/_layout.tsx",
    "docs/guide/intro.tsx",
    "docs/api/index.tsx",
    "sitemap.xml.ts",
  ]);
  assert.deepEqual(routeOf(routes, "docs/guide/intro.tsx").layouts, [
    "src/pages/_layout.tsx",
    "src/pages/docs/_layout.tsx",
    "src/pages/docs/guide/_layout.tsx",
  ]);
  assert.deepEqual(routeOf(routes, "docs/api/index.tsx").layouts, [
    "src/pages/_layout.tsx",
    "src/pages/docs/_layout.tsx",
  ]);
  assert.deepEqual(routeOf(routes, "index.tsx").layouts, ["src/pages/_layout.tsx"]);
  assert.deepEqual(routeOf(routes, "sitemap.xml.ts").layouts, []);
});

test("a catch-all param holds / separators and keeps them in the URL and the file name", () => {
  const { routes } = discover("catch-all", ["docs/[...path].tsx"]);
  const route = routeOf(routes, "docs/[...path].tsx");
  const params = { path: "guide/getting started/install" };
  assert.equal(pageUrl(route, params, "directory"), "/docs/guide/getting%20started/install/");
  assert.equal(outputFile(route, params, "directory"), "docs/guide/getting started/install/index.html");
  assert.equal(pageUrl(route, params, "file"), "/docs/guide/getting%20started/install.html");
  assert.equal(outputFile(route, params, "file"), "docs/guide/getting started/install.html");
});

test("a param with a space and a non-ASCII letter is percent-encoded in the URL and written as it is in the file name", () => {
  const { routes } = discover("encoding", ["blog/[slug].tsx"]);
  const route = routeOf(routes, "blog/[slug].tsx");
  const params = { slug: "café menu" };
  assert.equal(pageUrl(route, params, "directory"), "/blog/caf%C3%A9%20menu/");
  assert.equal(outputFile(route, params, "directory"), "blog/café menu/index.html");
  assert.equal(pageUrl(route, params, "file"), "/blog/caf%C3%A9%20menu.html");
  assert.equal(outputFile(route, params, "file"), "blog/café menu.html");
});

describe("a param value must be a valid URL path segment (SPEC 6.2)", () => {
  const { routes } = discover("param-values", ["blog/[slug].tsx", "docs/[...path].tsx"]);
  const slug = routeOf(routes, "blog/[slug].tsx");
  const path = routeOf(routes, "docs/[...path].tsx");

  test("an empty value, . or .., or one holding /, \\ or NUL is refused for a [name] param", () => {
    for (const value of ["", ".", "..", "../../escaped", "a/b", "a\\b", "a\u0000b"]) {
      assert.ok(paramProblem(slug, "slug", value), JSON.stringify(value));
    }
  });

  test("each /-separated part of a catch-all is held to the same rule, and an empty catch-all is refused", () => {
    for (const value of ["", "/", "a//b", "a/", "/a", "a/./b", "a/../b", "..", "a\\b/c", "a/\u0000"]) {
      assert.ok(paramProblem(path, "path", value), JSON.stringify(value));
    }
  });

  test("a value with a dot, a space or a non-ASCII letter is accepted", () => {
    for (const value of ["hello", "v1.2", "...", ".hidden", "café menu", "a%2Fb"]) {
      assert.equal(paramProblem(slug, "slug", value), undefined, value);
    }
    for (const value of ["a", "a/b/c", "guide/getting started/install", "v1.2/..."]) {
      assert.equal(paramProblem(path, "path", value), undefined, value);
    }
  });
});

describe("SS2001", () => {
  test("about.tsx and about/index.tsx have the same route", () => {
    const { diagnostics } = discover("ss2001-index", ["about.tsx", "about/index.tsx"]);
    assert.equal(diagnostics.length, 1);
    const [diagnostic] = diagnostics;
    assert.equal(diagnostic?.code, "SS2001");
    assert.equal(diagnostic?.severity, "error");
    assert.equal(diagnostic?.file, "src/pages/about/index.tsx");
    assert.match(diagnostic?.message ?? "", /src\/pages\/about\.tsx/);
    assert.match(diagnostic?.message ?? "", /src\/pages\/about\/index\.tsx/);
    assert.match(diagnostic?.message ?? "", /\/about\//);
    assert.ok(diagnostic?.fix);
  });

  test("[slug].tsx and [id].tsx in one folder have the same route", () => {
    const { diagnostics } = discover("ss2001-params", ["blog/[slug].tsx", "blog/[id].tsx"]);
    assert.deepEqual(
      diagnostics.map((d) => d.code),
      ["SS2001"],
    );
    assert.match(diagnostics[0]?.message ?? "", /src\/pages\/blog\/\[id\]\.tsx/);
    assert.match(diagnostics[0]?.message ?? "", /src\/pages\/blog\/\[slug\]\.tsx/);
  });

  test("[slug].json.ts and [id].json.ts in one folder have the same route, and [id].md.ts and [id].tsx another", () => {
    const codes = (...files: string[]) => collectRoutes(files.map((file) => `src/pages/${file}`), "src/pages").diagnostics.map((d) => [d.code, d.message]);
    const found = codes("[slug].json.ts", "[id].json.ts");
    assert.deepEqual(found.map(([code]) => code), ["SS2001"]);
    assert.match(found[0]?.[1] ?? "", /build the same file/);
    assert.deepEqual(codes("[slug].json.ts", "[id].md.ts", "[id].tsx", "[...id].json.ts"), []);
  });

  test("about.tsx and blog/about.tsx do not", () => {
    const { routes, diagnostics } = discover("ss2001-near-miss", ["about.tsx", "blog/about.tsx"]);
    assert.deepEqual(diagnostics, []);
    assert.equal(routes.length, 2);
  });
});

describe("route order", () => {
  const files = [
    "src/pages/index.tsx",
    "src/pages/Zebra.tsx",
    "src/pages/about.tsx",
    "src/pages/blog/[slug].tsx",
    "src/pages/blog/index.tsx",
    "src/pages/blog-archive.tsx",
    "src/pages/sitemap.xml.ts",
    "src/pages/é.tsx",
    "src/pages/𝒳.tsx",
    "src/pages/ﬀ.tsx",
  ];
  const expected = [...files].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

  test("routes are sorted by file, compared by UTF-16 code unit, whatever order the files come in", () => {
    const shuffled = [5, 9, 2, 0, 7, 3, 8, 1, 6, 4].map((i) => files[i] ?? "");
    assert.deepEqual(
      collectRoutes(shuffled, "src/pages").routes.map((r) => r.file),
      expected,
    );
    assert.deepEqual(
      collectRoutes([...files].reverse(), "src/pages").routes.map((r) => r.file),
      expected,
    );
    assert.ok(expected.indexOf("src/pages/𝒳.tsx") < expected.indexOf("src/pages/ﬀ.tsx"));
  });

  test("two runs over one folder give the same routes", () => {
    const names = files.map((file) => file.slice("src/pages/".length));
    const root = site("order", names);
    const first = discoverRoutes(join(root, "src", "pages"), root);
    const again = discoverRoutes(join(root, "src", "pages"), root);
    assert.deepEqual(
      first.routes.map((r) => r.file),
      expected,
    );
    assert.deepEqual(again.routes, first.routes);
  });
});

describe("matchRoute", () => {
  const route = (file: string, pattern: string, kind: Route["kind"] = "page"): Route => ({
    kind,
    pattern,
    file: `src/pages/${file}`,
    layouts: [],
    params: [...pattern.matchAll(/\[(?:\.\.\.)?([^\]]+)\]/g)].map((m) => m[1] as string),
  });
  const routes: readonly Route[] = [
    route("index.tsx", "/"),
    route("about.tsx", "/about/"),
    route("blog/index.tsx", "/blog/"),
    route("blog/new.tsx", "/blog/new/"),
    route("blog/[slug].tsx", "/blog/[slug]/"),
    route("blog/[slug]/[...rest].tsx", "/blog/[slug]/[...rest]/"),
    route("docs/[...path].tsx", "/docs/[...path]/"),
    route("docs/api/[name].tsx", "/docs/api/[name]/"),
    route("404.tsx", "/404/", "notFound"),
    route("sitemap.xml.ts", "/sitemap.xml", "file"),
  ];
  const match = (path: string) => {
    const found = matchRoute(routes, path);
    return found === undefined ? undefined : { file: found.route.file, params: found.params };
  };

  test("static segments match exactly", () => {
    assert.deepEqual(match("/"), { file: "src/pages/index.tsx", params: {} });
    assert.deepEqual(match("/about/"), { file: "src/pages/about.tsx", params: {} });
    assert.deepEqual(match("/blog/"), { file: "src/pages/blog/index.tsx", params: {} });
    assert.equal(match("/contact/"), undefined);
    assert.equal(match("/about.html"), undefined);
  });

  test("a param matches one segment and a catch-all one or more, percent-decoded", () => {
    assert.deepEqual(match("/blog/caf%C3%A9%20menu/"), { file: "src/pages/blog/[slug].tsx", params: { slug: "café menu" } });
    assert.deepEqual(match("/docs/a/b%20c/d/"), { file: "src/pages/docs/[...path].tsx", params: { path: "a/b c/d" } });
    assert.deepEqual(match("/blog/x/y/z/"), { file: "src/pages/blog/[slug]/[...rest].tsx", params: { slug: "x", rest: "y/z" } });
    assert.equal(match("/docs/"), undefined);
  });

  test("a static segment beats a param and a param beats a catch-all, segment by segment", () => {
    assert.deepEqual(match("/blog/new/"), { file: "src/pages/blog/new.tsx", params: {} });
    assert.deepEqual(match("/docs/api/list/"), { file: "src/pages/docs/api/[name].tsx", params: { name: "list" } });
    assert.deepEqual(match("/docs/api/list/more/"), { file: "src/pages/docs/[...path].tsx", params: { path: "api/list/more" } });
  });

  test("a catch-all before other segments takes every part they leave, at least one", () => {
    const middle = [route("docs/[...path].tsx", "/docs/[...path]/"), route("docs/[...path]/[id]/edit.tsx", "/docs/[...path]/[id]/edit/"), route("docs/[...path]/edit.tsx", "/docs/[...path]/edit/"), route("[...all]/end.tsx", "/[...all]/end/")];
    const found = (path: string) => {
      const match = matchRoute(middle, path);
      return match && [match.route.file.slice("src/pages/".length), match.params];
    };
    assert.deepEqual(found("/docs/a/edit/"), ["docs/[...path]/edit.tsx", { path: "a" }]);
    assert.deepEqual(found("/docs/a/b/c/edit"), ["docs/[...path]/[id]/edit.tsx", { path: "a/b", id: "c" }]);
    assert.deepEqual(found("/docs/edit/"), ["docs/[...path].tsx", { path: "edit" }]);
    assert.deepEqual(found("/docs/a/edit/b/"), ["docs/[...path].tsx", { path: "a/edit/b" }]);
    assert.deepEqual(found("/docs/a/end/"), ["docs/[...path].tsx", { path: "a/end" }]);
    assert.deepEqual(found("/x/y%20z/end/"), ["[...all]/end.tsx", { all: "x/y z" }]);
    assert.equal(found("/end/"), undefined);
    const reversed = [...middle].reverse();
    for (const path of ["/docs/a/edit/", "/docs/a/b/c/edit/", "/docs/a/end/"]) assert.equal(matchRoute(reversed, path)?.route.file, matchRoute(middle, path)?.route.file, path);
  });

  test("a non-HTML route may have a catch-all before its file name", () => {
    const files = [route("p.json.ts", "/docs/[...path].json", "file"), route("m.json.ts", "/docs/[...path]/meta.json", "file"), route("n.json.ts", "/r/[...path]/[name].min.json", "file")];
    const found = (path: string) => matchRoute(files, path, "file");
    assert.deepEqual([found("/docs/a/b/meta.json")?.route.file, found("/docs/a/b/meta.json")?.params], ["src/pages/m.json.ts", { path: "a/b" }]);
    assert.deepEqual(found("/docs/meta.json")?.params, { path: "meta" });
    assert.deepEqual(found("/r/a/b/c.min.json")?.params, { path: "a/b", name: "c" });
    assert.equal(found("/r/a/b/.min.json"), undefined);
    assert.equal(found("/r/c.min.json"), undefined);
  });

  test("only page routes match", () => {
    assert.equal(match("/404/"), undefined);
    assert.equal(match("/sitemap.xml"), undefined);
  });

  test("a non-HTML route matches by its extension, and only when asked for", () => {
    const files = [route("a.json.ts", "/r/a.json", "file"), route("n.json.ts", "/r/[name].json", "file"), route("p.md.ts", "/docs/[...path].md", "file")];
    const params = (path: string) => matchRoute(files, path, "file")?.params;
    assert.deepEqual(params("/r/caf%C3%A9.json"), { name: "café" });
    assert.deepEqual(params("/r/a.json"), {});
    assert.deepEqual(params("/docs/forms/next.md"), { path: "forms/next" });
    for (const path of ["/r/.json", "/r/b.md", "/docs/.md", "/docs/a/.md", "/docs/a.md/b", "/docs/"]) assert.equal(params(path), undefined, path);
    assert.equal(matchRoute(files, "/r/a.json"), undefined);
  });

  test("a malformed percent-encoding matches nothing", () => {
    assert.equal(match("/blog/%E0%A4%A/"), undefined);
  });
});

describe("fileForm", () => {
  const route = (pattern: string): Route => ({ kind: "page", pattern, file: `src/pages${pattern}.tsx`, layouts: [], params: [...pattern.matchAll(/\[(\w+)\]/g)].map(([, name = ""]) => name) });
  const site = { urls: "file", routes: [route("/about"), route("/harbours/[harbour]")] } as const;

  test("a link to a page gets the name of its file", () => {
    assert.equal(fileForm("/harbours/arden/?day=1#tide", site), "/harbours/arden.html?day=1#tide");
    assert.equal(fileForm("/about", site), "/about.html");
  });

  test("a link to a non-HTML route stays, also where a page could have the address", () => {
    const file = (pattern: string, params: string[]): Route => ({ kind: "file", pattern, file: `src/pages${pattern}.ts`, layouts: [], params });
    const both = { ...site, routes: [...site.routes, file("/harbours/[harbour].md", ["harbour"]), file("/harbours/all.json", [])] };
    for (const link of ["/harbours/arden.md?raw", "/harbours/all.json"]) assert.equal(fileForm(link, both), link);
    assert.equal(fileForm("/harbours/arden/", both), "/harbours/arden.html");
    assert.equal(fileForm("/harbours/old.md", { ...both, redirects: { "/harbours/old.md": "/harbours/old.md.html" } }), "/harbours/old.md.html");
  });

  test("a link to a route with a catch-all that is not last gets the name of its file", () => {
    const route = (kind: Route["kind"], pattern: string, file: string): Route => ({ kind, pattern, file: `src/pages/${file}`, layouts: [], params: ["path"] });
    const docs = { urls: "file", routes: [route("page", "/docs/[...path]/edit/", "docs/[...path]/edit.tsx"), route("file", "/docs/[...path]/meta.json", "docs/[...path]/meta.json.ts"), route("page", "/docs/[...path]/", "docs/[...path].tsx")] } as const;
    assert.equal(fileForm("/docs/a/b/edit/?q", docs), "/docs/a/b/edit.html?q");
    assert.equal(fileForm("/docs/a/b/meta.json", docs), "/docs/a/b/meta.json");
  });

  test("a link that names the file of a page stays", () => {
    assert.equal(fileForm("/about.html", site), "/about.html");
    assert.equal(fileForm("/harbours/index.html", site), "/harbours/index.html");
    assert.equal(fileForm("/harbours/arden.html?day=1#tide", site), "/harbours/arden.html?day=1#tide");
  });
});
