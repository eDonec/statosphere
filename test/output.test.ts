import assert from "node:assert/strict";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { pathToFileURL } from "node:url";
import type { SiteInfo } from "../src/build/protocol.ts";
import { buildCss, type CssBuild } from "../src/build/css-graph.ts";
import { createServerGraph, type ServerBuild } from "../src/build/server-graph.ts";
import { openSession } from "../src/compiler/ts/session.ts";
import type { ResolvedConfig } from "../src/config/define.ts";
import { validateConfig } from "../src/config/validate.ts";
import { discoverRoutes } from "../src/router/discover.ts";
import type * as Render from "../src/render/index.ts";
import type { Route } from "../src/router/routes.ts";
import { removeSite, repoRoot, writeSite } from "./helpers/site.ts";

const tsconfig = JSON.stringify({
  compilerOptions: {
    jsx: "preserve",
    noEmit: true,
    module: "nodenext",
    moduleResolution: "nodenext",
    allowImportingTsExtensions: true,
    types: [],
  },
  include: ["src"],
});

const rule = (name: string): string => `.${name} { color: red; }\n`;

const files: Readonly<Record<string, string>> = {
  "tsconfig.json": tsconfig,
  "src/pages/_layout.tsx": [
    'import "./reset.css";',
    'import { Nav } from "../components/Nav.tsx";',
    'import "./layout.css";',
    "",
    "export default function Layout({ children }: { children: unknown }) {",
    "  return <html><head></head><body><Nav />{children}</body></html>;",
    "}",
    "",
  ].join("\n"),
  "src/pages/reset.css": rule("reset"),
  "src/pages/layout.css": rule("layout"),
  "src/pages/blog/_layout.tsx": [
    'import "./blog.css";',
    "",
    "export default function Blog({ children }: { children: unknown }) {",
    "  return <section>{children}</section>;",
    "}",
    "",
  ].join("\n"),
  "src/pages/blog/blog.css": rule("blog"),
  "src/pages/blog/post.tsx": [
    'import { Card } from "../../components/Card.tsx";',
    "",
    "export default function Post() {",
    "  return <article><Card /></article>;",
    "}",
    "",
  ].join("\n"),
  "src/pages/index.tsx": [
    'import { accent } from "../lib/theme.ts";',
    'import { Card } from "../components/Card.tsx";',
    "",
    "export default function Index() {",
    "  return <main class={accent}><Card /></main>;",
    "}",
    "",
  ].join("\n"),
  "src/pages/about.tsx": [
    'import "./about.css";',
    "",
    "export default function About() {",
    "  return <main>About</main>;",
    "}",
    "",
  ].join("\n"),
  "src/pages/about.css": rule("about"),
  "src/pages/badge.tsx": [
    'import { Badge } from "../components/Badge.tsx";',
    "",
    "export default function BadgePage() {",
    "  return <main><Badge /></main>;",
    "}",
    "",
  ].join("\n"),
  "src/components/Badge.tsx": [
    'import { badge } from "../lib/badge-style.ts";',
    "",
    "export function Badge() {",
    "  return <span class={badge}>Badge</span>;",
    "}",
    "",
  ].join("\n"),
  "src/lib/badge-style.ts": 'import "./badge.css";\n\nexport const badge = "badge";\n',
  "src/lib/badge.css": rule("badge"),
  "src/pages/sitemap.xml.ts": 'export default function sitemap() {\n  return "<urlset/>";\n}\n',
  "src/lib/theme.ts": 'import "./theme.css";\n\nexport const accent = "accent";\n',
  "src/lib/theme.css": rule("theme"),
  "src/components/Nav.tsx": 'import "./nav.css";\n\nexport function Nav() {\n  return <nav>Nav</nav>;\n}\n',
  "src/components/nav.css": rule("nav"),
  "src/components/Card.tsx": 'import "./card.css";\n\nexport function Card() {\n  return <div>Card</div>;\n}\n',
  "src/components/card.css": rule("card"),
};

const name = "output-css";
let root = "";
let server: ServerBuild;
let routes: readonly Route[] = [];
let badgeUsed: readonly string[] = [];

function config(css: "split" | "site"): ResolvedConfig {
  return { ...validateConfig({ site: "https://example.com" }), css };
}

before(async () => {
  root = writeSite(name, files);
  routes = discoverRoutes(join(root, "src", "pages"), root).routes;
  const session = openSession(join(root, "tsconfig.json"));
  const graph = createServerGraph(config("split"), routes, session, root);
  try {
    server = await graph.rebuild();
    const entry = (await import(server.entryUrl)) as {
      routes: Record<string, { module: { default: (props: unknown, ctx: Render.RenderContext) => Promise<Render.Html> } }>;
    };
    const render = (await import(pathToFileURL(join(repoRoot, "dist", "render", "index.js")).href)) as typeof Render;
    const site: SiteInfo = { site: "https://example.com", base: "/", urls: "directory", assetsDir: "_stato", routes };
    const ctx = render.createContext(site);
    const page = entry.routes["/badge/"]?.module.default;
    assert.ok(page);
    const html = await page({ params: {}, props: undefined, url: new URL("https://example.com/badge/") }, ctx);
    badgeUsed = render.finish(ctx, html.html).usage.stylesheets;
  } finally {
    await graph.close();
    session.close();
  }
});

after(() => removeSite(name));

function route(file: string): Route {
  const found = routes.find((r) => r.file === `src/pages/${file}`);
  assert.ok(found, file);
  return found;
}

const used: Readonly<Record<string, readonly string[]>> = {
  "index.tsx": ["src/components/Card.tsx", "src/components/Nav.tsx", "src/pages/_layout.tsx"],
  "about.tsx": ["src/components/Nav.tsx", "src/pages/_layout.tsx", "src/pages/about.tsx"],
  "blog/post.tsx": [
    "src/components/Card.tsx",
    "src/components/Nav.tsx",
    "src/pages/_layout.tsx",
    "src/pages/blog/_layout.tsx",
  ],
};

function rules(css: CssBuild, urls: readonly string[]): string[] {
  return urls.flatMap((url) => {
    const file = css.files.find((f) => `/${f.path}` === url);
    assert.ok(file, `${url} is built`);
    return [...Buffer.from(file.contents).toString().matchAll(/\.([a-z]+)\{/g)].map((m) => m[1] as string);
  });
}

describe("CSS order and subsets", () => {
  test("the site-wide order is the first visit of one walk from the root layout", async () => {
    const css = await buildCss(config("split"), root, routes, server.modules);
    assert.deepEqual(css.order, [
      "src/pages/reset.css",
      "src/components/nav.css",
      "src/pages/layout.css",
      "src/pages/about.css",
      "src/lib/badge.css",
      "src/pages/blog/blog.css",
      "src/components/card.css",
      "src/lib/theme.css",
    ]);
  });

  test("each page links only its subset, in the site-wide order", async () => {
    const css = await buildCss(config("split"), root, routes, server.modules);
    const index = css.stylesheets(route("index.tsx"), used["index.tsx"] ?? []);
    for (const url of index) assert.match(url, /^\/_stato\/[a-z]+-[A-Z0-9]{8}\.css$/);
    assert.deepEqual(rules(css, index), ["reset", "layout", "nav", "card", "theme"]);
    assert.match(index[0] ?? "", /^\/_stato\/reset-/);
    assert.deepEqual(rules(css, css.stylesheets(route("about.tsx"), used["about.tsx"] ?? [])), [
      "reset",
      "layout",
      "nav",
      "about",
    ]);
    assert.deepEqual(rules(css, css.stylesheets(route("blog/post.tsx"), used["blog/post.tsx"] ?? [])), [
      "reset",
      "layout",
      "blog",
      "nav",
      "card",
    ]);
    assert.deepEqual(css.stylesheets(route("index.tsx"), ["src/pages/_layout.tsx"]).length, 2);
    assert.deepEqual(css.stylesheets(route("sitemap.xml.ts"), []), []);
  });

  test("CSS imported by a module with no component belongs to its importers", async () => {
    assert.deepEqual(server.modules.get("src/lib/theme.ts"), {
      component: false,
      imports: [{ kind: "css", file: "src/lib/theme.css" }],
    });
    const css = await buildCss(config("split"), root, routes, server.modules);
    const index = css.stylesheets(route("index.tsx"), ["src/pages/_layout.tsx"]);
    assert.deepEqual(rules(css, index), ["reset", "layout", "theme"]);
    assert.ok(css.files.every((file) => !file.path.includes("theme-") || index.includes(`/${file.path}`)));
  });

  test("a component whose CSS comes through a module with no component reports its use, and its page links that CSS", async () => {
    assert.ok(badgeUsed.includes("src/components/Badge.tsx"), badgeUsed.join(", "));
    const css = await buildCss(config("split"), root, routes, server.modules);
    assert.deepEqual(rules(css, css.stylesheets(route("badge.tsx"), badgeUsed)), ["reset", "layout", "badge"]);
  });

  test('css: "site" gives one stylesheet that every page links', async () => {
    const css = await buildCss(config("site"), root, routes, server.modules);
    const sheets = css.files.filter((file) => file.path.endsWith(".css"));
    assert.equal(sheets.length, 1);
    const url = `/${sheets[0]?.path}`;
    assert.match(url, /^\/_stato\/reset-[A-Z0-9]{8}\.css$/);
    for (const file of ["index.tsx", "about.tsx", "badge.tsx", "blog/post.tsx"]) {
      assert.deepEqual(css.stylesheets(route(file), []), [url]);
    }
    assert.deepEqual(css.stylesheets(route("sitemap.xml.ts"), []), []);
    assert.deepEqual(rules(css, [url]), ["reset", "nav", "layout", "about", "badge", "blog", "card", "theme"]);
  });

  test("two CSS builds are byte-identical", async () => {
    const a = await buildCss(config("split"), root, routes, server.modules);
    const b = await buildCss(config("split"), root, routes, server.modules);
    assert.deepEqual(
      a.files.map((f) => [f.path, Buffer.from(f.contents).toString()]),
      b.files.map((f) => [f.path, Buffer.from(f.contents).toString()]),
    );
  });
});
