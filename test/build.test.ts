import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import type { Plugin } from "esbuild";
import { createRenderPool, type RenderedFile, type RenderedPage } from "../src/build/render-pool.ts";
import { createServerGraph, type ServerBuild } from "../src/build/server-graph.ts";
import type { Diagnostic } from "../src/compiler/diagnostics/index.ts";
import { openSession, type Session } from "../src/compiler/ts/session.ts";
import type { ResolvedConfig } from "../src/config/define.ts";
import { validateConfig } from "../src/config/validate.ts";
import { discoverRoutes } from "../src/router/discover.ts";
import type { Route } from "../src/router/routes.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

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

const footer = 'export function Footer() {\n  return <footer>Footer</footer>;\n}\n';

const files: Readonly<Record<string, string>> = {
  "tsconfig.json": tsconfig,
  "src/pages/_layout.tsx": [
    'import "./layout.css";',
    'import { Nav } from "../components/Nav.tsx";',
    "",
    "export default function Layout({ children }: { children: unknown }) {",
    "  return (",
    "    <html>",
    '      <head><meta charset="utf-8" /></head>',
    "      <body><Nav />{children}</body>",
    "    </html>",
    "  );",
    "}",
    "",
  ].join("\n"),
  "src/pages/layout.css": "body { margin: 0; }\n",
  "src/pages/index.tsx": [
    'import { Card } from "../components/Card.tsx";',
    'import logo from "../logo.svg";',
    "",
    "export default function Index() {",
    '  return <main><img src={logo} alt="" /><Card /></main>;',
    "}",
    "",
  ].join("\n"),
  "src/pages/about.tsx": [
    'import { shout } from "tiny-pkg";',
    'import { Footer } from "../components/Footer.tsx";',
    "",
    "export default function About() {",
    "  return <main>{shout('about')}<Footer /></main>;",
    "}",
    "",
  ].join("\n"),
  "src/components/Nav.tsx": 'import "./nav.css";\n\nexport function Nav() {\n  return <nav>Nav</nav>;\n}\n',
  "src/components/nav.css": "nav { color: red; }\n",
  "src/components/Card.tsx": 'export function Card() {\n  return <div class="card">Card</div>;\n}\n',
  "src/components/Footer.tsx": footer,
  "src/logo.svg": '<svg xmlns="http://www.w3.org/2000/svg"/>\n',
  "src/logo.d.ts": 'declare module "*.svg" { const url: string; export default url; }\n',
  "node_modules/tiny-pkg/package.json": JSON.stringify({ name: "tiny-pkg", type: "module", exports: "./index.js" }),
  "node_modules/tiny-pkg/index.js": "export const shout = (text) => text.toUpperCase();\n",
};

const modules = [
  "src/components/Card.tsx",
  "src/components/Footer.tsx",
  "src/components/Nav.tsx",
  "src/pages/_layout.tsx",
  "src/pages/about.tsx",
  "src/pages/index.tsx",
];

const sites: string[] = [];

after(() => {
  for (const name of sites) removeSite(name);
});

interface Opened {
  root: string;
  session: Session;
  graph: ReturnType<typeof createServerGraph>;
  cache: string;
  config: ResolvedConfig;
  routes: readonly Route[];
}

function open(
  name: string,
  extra?: Readonly<Record<string, string>>,
  config?: Partial<ResolvedConfig>,
  base: Readonly<Record<string, string>> = files,
): Opened {
  const full = `build-${name}`;
  sites.push(full);
  const root = writeSite(full, { ...base, ...extra });
  const resolved = { ...validateConfig({ site: "https://example.com" }), ...config };
  const { routes } = discoverRoutes(join(root, "src", "pages"), root);
  const session = openSession(join(root, "tsconfig.json"));
  const graph = createServerGraph(resolved, routes, session, root);
  return { root, session, graph, cache: join(root, "node_modules", ".cache", "statosphere"), config: resolved, routes };
}

async function shut(opened: Opened): Promise<void> {
  await opened.graph.close();
  opened.session.close();
}

function read(cache: string, file: string): string {
  return readFileSync(join(cache, file), "utf8");
}

function modulesIn(text: string): string[] {
  return [...new Set([...text.matchAll(/^\/\/ (src\/\S+\.tsx?)$/gm)].map((match) => match[1] as string))].sort();
}

function listFiles(dir: string, prefix = ""): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? listFiles(join(dir, entry.name), `${prefix}${entry.name}/`)
      : [`${prefix}${entry.name}`],
  );
}

describe("the server graph", () => {
  test("rebuild writes one hashed .mjs file per module, plus the render entry", async () => {
    const site = open("one-per-module");
    try {
      const built = await site.graph.rebuild();
      assert.ok(built.written.length > 0);
      for (const file of built.written) assert.match(file, /-[A-Z0-9]{8}\.mjs$/);
      assert.deepEqual([...built.written].sort(), listFiles(site.cache).sort());
      const owners = built.written.map((file) => modulesIn(read(site.cache, file)));
      for (const list of owners) assert.ok(list.length <= 1, `one module per file: ${list.join(", ")}`);
      assert.deepEqual(owners.flat().sort(), modules);
      assert.ok(built.entryUrl.startsWith("file:"));
      assert.match(built.entryUrl, /render-entry-[A-Z0-9]{8}\.mjs$/);
      assert.deepEqual([...built.modules.keys()], modules);
    } finally {
      await shut(site);
    }
  });

  test("the render entry loads in Node and maps each route to its module", async () => {
    const site = open("render-entry");
    try {
      const built = await site.graph.rebuild();
      const entry = (await import(built.entryUrl)) as {
        routes: Record<string, { module: Record<string, unknown>; layouts: readonly Record<string, unknown>[] }>;
      };
      assert.deepEqual(Object.keys(entry.routes), ["/about/", "/"]);
      for (const route of Object.values(entry.routes)) {
        assert.equal(typeof route.module.default, "function");
        assert.equal(route.layouts.length, 1);
        assert.equal(typeof route.layouts[0]?.default, "function");
      }
      assert.equal(entry.routes["/"]?.layouts[0], entry.routes["/about/"]?.layouts[0]);
    } finally {
      await shut(site);
    }
  });

  test("an edited component rewrites only its own file and its importers", async () => {
    const site = open("incremental");
    try {
      await site.graph.rebuild();
      const path = join(site.root, "src/components/Footer.tsx");
      writeFileSync(path, footer.replace(">Footer<", ">Changed footer<"));
      site.session.changed([path]);
      const second = await site.graph.rebuild();
      const rewritten = second.written.flatMap((file) => modulesIn(read(site.cache, file)));
      assert.deepEqual(rewritten.sort(), ["src/components/Footer.tsx", "src/pages/about.tsx"]);
      assert.ok(second.written.some((file) => file.startsWith("render-entry-")));
      assert.equal(second.written.length, 3);
      assert.match(read(site.cache, second.written.find((f) => modulesIn(read(site.cache, f))[0] === "src/components/Footer.tsx") ?? ""), /Changed footer/);
    } finally {
      await shut(site);
    }
  });

  test("files that none of the three newest versions use are deleted", async () => {
    const site = open("retention");
    try {
      const path = join(site.root, "src/components/Footer.tsx");
      const footers: string[] = [];
      for (const text of ["one", "two", "three", "four"]) {
        if (footers.length > 0) {
          writeFileSync(path, footer.replace(">Footer<", `>${text}<`));
          site.session.changed([path]);
        }
        const built = await site.graph.rebuild();
        const own = built.written.find((file) => modulesIn(read(site.cache, file)).includes("src/components/Footer.tsx"));
        assert.ok(own);
        footers.push(own);
      }
      const onDisk = new Set(listFiles(site.cache));
      assert.deepEqual(
        footers.map((file) => onDisk.has(file)),
        [false, true, true, true],
      );
    } finally {
      await shut(site);
    }
  });

  test("close removes the cache folder", async () => {
    const site = open("close");
    try {
      await site.graph.rebuild();
      assert.ok(existsSync(site.cache));
    } finally {
      await shut(site);
    }
    assert.equal(existsSync(site.cache), false);
  });

  test("an installed package stays external and resolves when the module loads", async () => {
    const site = open("package");
    try {
      const built = await site.graph.rebuild();
      const about = built.written.find((file) => modulesIn(read(site.cache, file)).includes("src/pages/about.tsx"));
      assert.ok(about);
      assert.match(read(site.cache, about), /from "tiny-pkg"/);
      const entry = (await import(built.entryUrl)) as { routes: Record<string, { module: Record<string, unknown> }> };
      assert.equal(typeof entry.routes["/about/"]?.module.default, "function");
    } finally {
      await shut(site);
    }
  });

  test("an imported .svg gets the same hashed URL under assetsDir in two builds", async () => {
    const urls: string[] = [];
    const written: (readonly string[])[] = [];
    for (const name of ["asset-a", "asset-b"]) {
      const site = open(name);
      try {
        const built: ServerBuild = await site.graph.rebuild();
        const index = built.written.find((file) => modulesIn(read(site.cache, file)).includes("src/pages/index.tsx"));
        assert.ok(index);
        const url = /"(\/_stato\/logo-[A-Z0-9]{8}\.svg)"/.exec(read(site.cache, index))?.[1];
        assert.ok(url, "the page holds the asset URL");
        urls.push(url);
        written.push(built.written);
        const asset = built.assets.find((a) => `/${a.path}` === url);
        assert.ok(asset, "the asset is held in memory");
        assert.equal(Buffer.from(asset.contents).toString(), files["src/logo.svg"]);
        assert.equal(existsSync(join(site.cache, "_stato")), false);
      } finally {
        await shut(site);
      }
    }
    assert.equal(urls[0], urls[1]);
    assert.deepEqual(written[0], written[1]);
  });

  test("the asset URL starts with base", async () => {
    const site = open("asset-base", undefined, { base: "/docs/" });
    try {
      const built = await site.graph.rebuild();
      const index = built.written.find((file) => modulesIn(read(site.cache, file)).includes("src/pages/index.tsx"));
      assert.ok(index);
      assert.match(read(site.cache, index), /"\/docs\/_stato\/logo-[A-Z0-9]{8}\.svg"/);
      await import(built.entryUrl);
    } finally {
      await shut(site);
    }
  });

  test("a CSS import is removed from the server module and recorded for it, in source order", async () => {
    const site = open("css-record");
    try {
      const built = await site.graph.rebuild();
      for (const file of built.written) assert.doesNotMatch(read(site.cache, file), /\.css/);
      assert.deepEqual(built.modules.get("src/components/Nav.tsx"), {
        component: true,
        imports: [{ kind: "css", file: "src/components/nav.css" }],
      });
      assert.deepEqual(built.modules.get("src/pages/_layout.tsx")?.imports, [
        { kind: "css", file: "src/pages/layout.css" },
        { kind: "module", file: "src/components/Nav.tsx" },
      ]);
      assert.deepEqual(built.modules.get("src/pages/about.tsx")?.imports, [
        { kind: "module", file: "src/components/Footer.tsx" },
      ]);
    } finally {
      await shut(site);
    }
  });

  test("$dev is false in the server build", async () => {
    const site = open("dev-flag", {
      "src/components/Card.tsx":
        'declare const $dev: boolean;\nexport function Card() {\n  if ($dev) return <div>dev only</div>;\n  return <div>Card</div>;\n}\n',
    });
    try {
      const built = await site.graph.rebuild();
      const text = built.written.map((file) => read(site.cache, file)).join("\n");
      assert.doesNotMatch(text, /\$dev/);
      assert.doesNotMatch(text, /dev only/);
    } finally {
      await shut(site);
    }
  });

  test("a plugin given in esbuildPlugins runs", async () => {
    const greeting: Plugin = {
      name: "greeting",
      setup(build) {
        build.onResolve({ filter: /^virtual:greeting$/ }, () => ({ path: "greeting", namespace: "greeting" }));
        build.onLoad({ filter: /.*/, namespace: "greeting" }, () => ({ contents: 'export const greeting = "hello from a plugin";' }));
      },
    };
    const site = open(
      "user-plugin",
      {
        "src/components/Card.tsx":
          'import { greeting } from "virtual:greeting";\nexport function Card() {\n  return <div>{greeting}</div>;\n}\n',
      },
      { esbuildPlugins: [greeting] },
    );
    try {
      const built = await site.graph.rebuild();
      const text = built.written.map((file) => read(site.cache, file)).join("\n");
      assert.match(text, /hello from a plugin/);
    } finally {
      await shut(site);
    }
  });
});

const blogPage = [
  'import { Post, posts } from "../../posts.ts";',
  "",
  "let calls = 0;",
  "",
  "export const paths = () => {",
  "  calls += 1;",
  "  return posts.map((post) => ({ params: { slug: post.slug }, props: { post } }));",
  "};",
  "",
  "export default function BlogPost({ params, props }: { params: { slug: string }; props: { post: Post } }) {",
  "  return <article><h1>{props.post.title}</h1><p>{[params.slug, props.post instanceof Post, calls].join(\":\")}</p></article>;",
  "}",
  "",
].join("\n");

const renderSite: Readonly<Record<string, string>> = {
  "tsconfig.json": tsconfig,
  "src/posts.ts": [
    "export class Post {",
    "  slug: string;",
    "  title: string;",
    "  constructor(slug: string, title: string) {",
    "    this.slug = slug;",
    "    this.title = title;",
    "  }",
    "}",
    "",
    'export const posts = [new Post("gamma", "Gamma"), new Post("alpha", "Alpha"), new Post("beta", "Beta")];',
    "",
  ].join("\n"),
  "src/pages/_layout.tsx": [
    'import { Head } from "statosphere";',
    'import "./site.css";',
    "",
    "export default function Layout({ children, url }: { children: unknown; url: URL }) {",
    "  return (",
    "    <html>",
    '      <head><meta charset="utf-8" /></head>',
    "      <body>",
    '        <Head><meta name="generator" content="stato" /></Head>',
    '        <a href="/">Home</a>',
    "        {children}",
    "        <footer>{url.href}</footer>",
    "      </body>",
    "    </html>",
    "  );",
    "}",
    "",
  ].join("\n"),
  "src/pages/site.css": "body { margin: 0; }\n",
  "src/pages/index.tsx": [
    'import { Head } from "statosphere";',
    "",
    "export default function Index() {",
    '  return <main><Head><title>Home</title></Head><a href="/blog/alpha/">Alpha</a></main>;',
    "}",
    "",
  ].join("\n"),
  "src/pages/about.tsx": "export default function About() {\n  return <main>About</main>;\n}\n",
  "src/pages/blog/[slug].tsx": blogPage,
  "src/pages/sitemap.xml.ts": [
    "export default function sitemap({ routes, site }: { routes: unknown; site: unknown }) {",
    "  return JSON.stringify({ routes, site });",
    "}",
    "",
  ].join("\n"),
};

interface RenderOutcome {
  diagnostics: readonly Diagnostic[];
  pages: readonly RenderedPage[];
  files: readonly RenderedFile[];
}

async function renderOf(
  name: string,
  extra?: Readonly<Record<string, string>>,
  options: { workers?: number; renderTimeoutMs?: number } = {},
): Promise<RenderOutcome> {
  const site = open(name, extra, undefined, renderSite);
  try {
    const built = await site.graph.rebuild();
    const pool = createRenderPool({
      entryUrl: built.entryUrl,
      site: {
        site: site.config.site,
        base: site.config.base,
        urls: site.config.urls,
        assetsDir: site.config.assetsDir,
        routes: site.routes,
      },
      ...options,
    });
    try {
      const planned = await pool.paths();
      if (planned.diagnostics.length > 0) return { diagnostics: planned.diagnostics, pages: [], files: [] };
      return { diagnostics: [], pages: await pool.render(), files: await pool.renderFiles() };
    } finally {
      await pool.close();
    }
  } finally {
    await shut(site);
  }
}

const pageOf = (outcome: RenderOutcome, url: string): RenderedPage => {
  const page = outcome.pages.find((p) => p.url === url);
  assert.ok(page, `the page ${url} was rendered`);
  return page;
};

const emptyBlog = "export default function BlogPost() {\n  return <article />;\n}\n";

describe("the render workers", () => {
  test("paths runs once per build for a dynamic route, and props reach the page by reference", async () => {
    const outcome = await renderOf("paths-once", undefined, { workers: 4 });
    assert.deepEqual(outcome.diagnostics, []);
    for (const slug of ["gamma", "alpha", "beta"]) {
      assert.match(pageOf(outcome, `/blog/${slug}/`).html, new RegExp(`<p>${slug}:true:1</p>`));
    }
  });

  test("a page and its layouts receive params and url", async () => {
    const outcome = await renderOf("page-props", undefined, { workers: 2 });
    const page = pageOf(outcome, "/blog/beta/");
    assert.equal(page.file, "blog/beta/index.html");
    assert.deepEqual(page.params, { slug: "beta" });
    assert.match(page.html, /<h1>Beta<\/h1>/);
    assert.match(page.html, /<footer>https:\/\/example\.com\/blog\/beta\/<\/footer>/);
  });

  test("a dynamic route without paths gives SS2002", async () => {
    const outcome = await renderOf("ss2002", { "src/pages/blog/[slug].tsx": emptyBlog });
    assert.deepEqual(
      outcome.diagnostics.map((d) => [d.code, d.file]),
      [["SS2002", "src/pages/blog/[slug].tsx"]],
    );
    assert.match(outcome.diagnostics[0]?.message ?? "", /paths/);
  });

  test("paths that returns an empty list gives no SS2002 and no page", async () => {
    const outcome = await renderOf("ss2002-near", {
      "src/pages/blog/[slug].tsx": `export const paths = () => [];\n\n${emptyBlog}`,
    });
    assert.deepEqual(outcome.diagnostics, []);
    assert.equal(outcome.pages.filter((p) => p.route.file === "src/pages/blog/[slug].tsx").length, 0);
  });

  test("two paths entries with equal params give SS2003", async () => {
    const outcome = await renderOf("ss2003-params", {
      "src/pages/blog/[slug].tsx": `export const paths = () => [{ params: { slug: "a" }, props: 1 }, { params: { slug: "a" }, props: 2 }];\n\n${emptyBlog}`,
    });
    assert.deepEqual(
      outcome.diagnostics.map((d) => [d.code, d.file]),
      [["SS2003", "src/pages/blog/[slug].tsx"]],
    );
    assert.match(outcome.diagnostics[0]?.message ?? "", /"slug":"a"|slug: "a"/);
  });

  test("two paths entries with equal props and different params give no SS2003", async () => {
    const outcome = await renderOf("ss2003-near", {
      "src/pages/blog/[slug].tsx": `export const paths = () => [{ params: { slug: "a" }, props: 1 }, { params: { slug: "b" }, props: 1 }];\n\n${emptyBlog}`,
    });
    assert.deepEqual(outcome.diagnostics, []);
  });

  test("a dynamic-route page that writes another page's output file gives SS2003", async () => {
    const outcome = await renderOf("ss2003-file", {
      "src/pages/[page].tsx": `export const paths = () => [{ params: { page: "about" } }];\n\n${emptyBlog}`,
    });
    assert.deepEqual(
      outcome.diagnostics.map((d) => [d.code, d.file]),
      [["SS2003", "src/pages/[page].tsx"]],
    );
    assert.match(outcome.diagnostics[0]?.message ?? "", /about\/index\.html/);
    assert.match(outcome.diagnostics[0]?.message ?? "", /src\/pages\/about\.tsx/);
  });

  test("a non-HTML route returns its text and receives every built page, in route order, with four workers", async () => {
    const outcome = await renderOf("non-html", undefined, { workers: 4 });
    assert.equal(outcome.files.length, 1);
    const sitemap = outcome.files[0];
    assert.equal(sitemap?.file, "sitemap.xml");
    assert.equal(typeof sitemap?.body, "string");
    assert.deepEqual(JSON.parse(String(sitemap?.body)), {
      site: "https://example.com",
      routes: [
        { route: "/about/", url: "/about/", params: {} },
        { route: "/blog/[slug]/", url: "/blog/gamma/", params: { slug: "gamma" } },
        { route: "/blog/[slug]/", url: "/blog/alpha/", params: { slug: "alpha" } },
        { route: "/blog/[slug]/", url: "/blog/beta/", params: { slug: "beta" } },
        { route: "/", url: "/", params: {} },
      ],
    });
  });

  test("the usage record of a page lists its stylesheets, its hoisted head content and its internal links", async () => {
    const outcome = await renderOf("usage");
    const index = pageOf(outcome, "/");
    assert.deepEqual(index.usage.stylesheets, ["src/pages/_layout.tsx", "src/pages/index.tsx"]);
    assert.match(index.usage.head, /<meta name="generator" content="stato">/);
    assert.match(index.usage.head, /<title>Home<\/title>/);
    assert.deepEqual(
      index.usage.links.map((link) => [link.href, link.attribute, link.file]),
      [
        ["/", "href", "src/pages/_layout.tsx"],
        ["/blog/alpha/", "href", "src/pages/index.tsx"],
      ],
    );
  });

  test("an error thrown by site code fails with the route named and the original stack", async () => {
    await assert.rejects(
      renderOf("site-error", {
        "src/pages/broken.tsx": [
          "function explode(): never {",
          '  throw new Error("boom");',
          "}",
          "",
          "export default function Broken() {",
          "  explode();",
          "  return <main />;",
          "}",
          "",
        ].join("\n"),
      }),
      (error: Error) => {
        assert.match(error.message, /src\/pages\/broken\.tsx/);
        assert.match(error.message, /\/broken\//);
        assert.match(error.message, /boom/);
        assert.match(error.stack ?? "", /explode/);
        return true;
      },
    );
  });

  test("a page that never resolves fails after renderTimeoutMs with the route named", async () => {
    await assert.rejects(
      renderOf(
        "timeout",
        {
          "src/pages/stuck.tsx": [
            "export default async function Stuck() {",
            "  await new Promise(() => {});",
            "  return <main />;",
            "}",
            "",
          ].join("\n"),
        },
        { renderTimeoutMs: 200 },
      ),
      (error: Error) => {
        assert.match(error.message, /src\/pages\/stuck\.tsx/);
        assert.match(error.message, /200 ms/);
        return true;
      },
    );
  });

  test("one worker and four workers give byte-identical output", async () => {
    const one = await renderOf("workers-one", undefined, { workers: 1 });
    const four = await renderOf("workers-four", undefined, { workers: 4 });
    assert.equal(one.pages.length, 5);
    assert.deepEqual(
      four.pages.map((p) => [p.file, p.html]),
      one.pages.map((p) => [p.file, p.html]),
    );
    assert.deepEqual(
      four.files.map((f) => [f.file, f.body]),
      one.files.map((f) => [f.file, f.body]),
    );
  });
});
