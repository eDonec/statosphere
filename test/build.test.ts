import assert from "node:assert/strict";
import { execFile, spawnSync } from "node:child_process";
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { promisify } from "node:util";
import { build as esbuild, type Plugin } from "esbuild";
import { build } from "../src/build/index.ts";
import { createRenderPool, type RenderedFile, type RenderedPage } from "../src/build/render-pool.ts";
import { main } from "../src/cli/main.ts";
import { reading, statoPlugin } from "../src/compiler/plugin.ts";
import { createServerGraph, type ServerBuild } from "../src/build/server-graph.ts";
import type { Diagnostic } from "../src/compiler/diagnostics/index.ts";
import type { Queries } from "../src/compiler/ts/queries.ts";
import { openSession, type Session } from "../src/compiler/ts/session.ts";
import type { ResolvedConfig } from "../src/config/define.ts";
import { validateConfig } from "../src/config/validate.ts";
import { discoverRoutes } from "../src/router/discover.ts";
import type { Route } from "../src/router/routes.ts";
import { copySite, removeSite, repoRoot, writeSite } from "./helpers/site.ts";
import { utilityFiles } from "./helpers/utility-css.ts";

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
  // The module of each compile, in order.
  compiled: readonly string[];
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
  const compiled: string[] = [];
  const opened = openSession(join(root, "tsconfig.json"));
  const session: Session = {
    ...opened,
    syntaxErrors(path) {
      compiled.push(path);
      return opened.syntaxErrors(path);
    },
  };
  const graph = createServerGraph(resolved, routes, session, root);
  return { root, compiled, session, graph, cache: join(root, "node_modules", ".cache", "statosphere"), config: resolved, routes };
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
  test("a fault of the compiler itself names the file it was reading, and any other error stays as it is", () => {
    const fail = (error: Error) => (): never => {
      throw error;
    };
    assert.throws(() => reading("src/part.tsx", fail(new TypeError("no parent"))), /^Error: src\/part\.tsx: the compiler failed on this file, by a fault of its own: no parent$/);
    const own = new Error("The type checker stopped.");
    assert.throws(() => reading("src/part.tsx", fail(own)), (error) => error === own);
  });

  test("each module is compiled once, although the first build only finds the modules", async () => {
    const site = open("compiled-once");
    try {
      const { modules } = await site.graph.rebuild();
      assert.ok(modules.size > 3);
      assert.equal(site.compiled.length, new Set(site.compiled).size, site.compiled.join("\n"));
    } finally {
      await shut(site);
    }
  });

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
      const end = Date.now() + 5000;
      while (listFiles(site.cache).includes(footers[0] ?? "") && Date.now() < end) await new Promise((done) => setTimeout(done, 10));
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
  options: { workers?: number; maxWorkers?: number; renderTimeoutMs?: number } = {},
): Promise<RenderOutcome> {
  const site = open(name, extra, undefined, renderSite);
  try {
    const built = await site.graph.rebuild();
    const pool = createRenderPool({
      entryUrl: built.entryUrl,
      noted: [],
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

  test("output files that differ only in case give SS2003, for a page and for a file, on every system", async () => {
    const refused = async (name: string, extra: Readonly<Record<string, string>>) => {
      const { diagnostics } = await renderOf(`ss2003-case-${name}`, extra);
      return diagnostics.map((d) => [d.code, d.file, d.message, d.fix ?? ""] as const);
    };
    const list = (file: string, ...values: string[]): Record<string, string> => ({
      [file]: `export const paths = () => ${JSON.stringify(values.map((slug) => ({ params: { slug } })))};\nexport default () => ${file.endsWith(".tsx") ? "<article />" : '"{}"'};\n`,
    });
    const page = "src/pages/blog/[slug].tsx";
    const file = "src/pages/r/[slug].json.ts";
    for (const [at, outputs] of [[page, ["blog/Button/index.html", "blog/button/index.html"]], [file, ["r/Button.json", "r/button.json"]]] as const) {
      const found = await refused(at === page ? "page" : "file", list(at, "Button", "button", "other"));
      assert.deepEqual(found.map(([code, name]) => [code, name]), [["SS2003", at]]);
      for (const output of outputs) assert.ok(found[0]?.[2].includes(`\`${output}\``), output);
      assert.match(found[0]?.[2] ?? "", /differ only in case/);
    }
    assert.deepEqual(await refused("near", list(file, "button", "button-2", "ß", "ss")), []);
    const mixed = await refused("static", { ...list("src/pages/[slug].tsx", "ABOUT") });
    assert.deepEqual(mixed.map(([code, name]) => [code, name]), [["SS2003", "src/pages/[slug].tsx"]]);
    assert.match(mixed[0]?.[2] ?? "", /src\/pages\/about\.tsx.*\n.*only in case/);
  });

  test("two routes with no param that write one output file give SS2003, whose fix does not speak of paths", async () => {
    for (const [name, file, message] of [["case", "src/pages/About/index.html.ts", /only in case/], ["same", "src/pages/about/index.html.ts", /would overwrite/]] as const) {
      const { diagnostics } = await renderOf(`ss2003-static-${name}`, { [file]: 'export default () => "";\n' });
      assert.deepEqual(diagnostics.map((d) => d.code), ["SS2003"]);
      assert.match(diagnostics[0]?.message ?? "", message);
      assert.doesNotMatch(diagnostics[0]?.fix ?? "", /paths/);
    }
  });

  for (const [label, value] of [
    ["climbs out of outDir", "../../escaped"],
    ["is ..", ".."],
    ["is .", "."],
    ["holds a /", "a/b"],
    ["holds a \\\\", "a\\\\b"],
    ["is empty", ""],
  ] as const) {
    test(`a [slug] value that ${label} is refused naming the route and its file`, async () => {
      await assert.rejects(
        renderOf(`param-${label.replace(/\W+/g, "-")}`, {
          "src/pages/blog/[slug].tsx": `export const paths = () => [{ params: { slug: "${value}" } }];\n\n${emptyBlog}`,
        }),
        (error: Error) => {
          assert.match(error.message, /src\/pages\/blog\/\[slug\]\.tsx/);
          assert.match(error.message, /`slug`/);
          assert.match(error.message, /URL path segment/);
          return true;
        },
      );
    });
  }

  test("a catch-all value with an empty or .. part is refused, and one with / separators is accepted", async () => {
    const docs = (value: string) => ({
      "src/pages/docs/[...path].tsx": `export const paths = () => [{ params: { path: "${value}" } }];\n\n${emptyBlog}`,
    });
    await assert.rejects(renderOf("param-catch-all-dots", docs("a/../../b")), /`path`[\s\S]*URL path segment/);
    await assert.rejects(renderOf("param-catch-all-empty", docs("")), /`path`[\s\S]*URL path segment/);
    const outcome = await renderOf("param-catch-all-good", docs("a/b"));
    assert.equal(pageOf(outcome, "/docs/a/b/").file, "docs/a/b/index.html");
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

  const threadPages = (count: number, waitMs: number): Record<string, string> =>
    Object.fromEntries(
      Array.from({ length: count }, (_, i) => [
        `src/pages/t${i}.tsx`,
        `import { threadId } from "node:worker_threads";\nexport default async function Page() {\n  await new Promise((done) => setTimeout(done, ${waitMs}));\n  return <main>thread {threadId}.</main>;\n}\n`,
      ]),
    );
  const threadsOf = (outcome: RenderOutcome): Set<string> =>
    new Set(outcome.pages.flatMap((page) => /thread (?:<!--.*?-->)?(\d+)/.exec(page.html)?.[1] ?? []));

  test("a site whose pages render quickly is rendered by one worker", async () => {
    assert.equal(threadsOf(await renderOf("workers-quick", threadPages(6, 0))).size, 1);
  });

  test("workers are added while slow pages wait, up to the most allowed, and pages keep their order", async () => {
    const slow = threadPages(8, 1000);
    const grown = await renderOf("workers-grown", slow, { maxWorkers: 3 });
    assert.equal(threadsOf(grown).size, 3);
    assert.match(pageOf(grown, "/blog/beta/").html, /<p>beta:true:1<\/p>/);
    const single = await renderOf("workers-single", threadPages(3, 400), { maxWorkers: 1 });
    assert.equal(threadsOf(single).size, 1);
    assert.deepEqual(grown.pages.map((p) => p.url).filter((url) => /t[0-2]/.test(url)), single.pages.map((p) => p.url).filter((url) => /t[0-2]/.test(url)));
  });

  test("workers are added while slow paths wait", async () => {
    const folder = join(repoRoot, ".tmp", "workers-slow-paths-opened");
    const opened = JSON.stringify(folder);
    rmSync(folder, { recursive: true, force: true });
    const held = Object.fromEntries(
      Array.from({ length: 6 }, (_, i) => [
        `src/pages/s${i}/[slug].tsx`,
        [
          'import { mkdirSync, readdirSync } from "node:fs";',
          'import { threadId } from "node:worker_threads";',
          "export const paths = async () => {",
          `  mkdirSync(${opened} + "/" + threadId, { recursive: true });`,
          `  for (let tries = 0; tries < 500 && readdirSync(${opened}).length < 5; tries += 1) await new Promise((done) => setTimeout(done, 20));`,
          '  return [{ params: { slug: "a" } }];',
          "};",
          "export default function Page() {",
          "  return <main>thread {threadId}.</main>;",
          "}",
          "",
        ].join("\n"),
      ]),
    );
    const threads = threadsOf(await renderOf("workers-slow-paths", held, { maxWorkers: 6 })).size;
    rmSync(folder, { recursive: true, force: true });
    assert.ok(threads > 4 && threads <= 6, `${threads} workers`);
  });

  test("a stuck page fails the build by name while the other workers finish", async () => {
    const stuck = { ...threadPages(4, 0), "src/pages/stuck.tsx": "export default async function Stuck() {\n  await new Promise(() => {});\n  return <main />;\n}\n" };
    await assert.rejects(renderOf("workers-stuck", stuck, { maxWorkers: 3, renderTimeoutMs: 600 }), /src\/pages\/stuck\.tsx[\s\S]*600 ms/);
  });

  test("more than ten workers print no listener warning", async () => {
    const warnings: string[] = [];
    const listen = (warning: Error): void => void warnings.push(warning.name);
    process.on("warning", listen);
    try {
      await renderOf("workers-many", threadPages(12, 0), { workers: 12 });
      await new Promise((done) => setImmediate(done));
    } finally {
      process.off("warning", listen);
    }
    assert.deepEqual(warnings, []);
  });
});

const layoutOf = (inner: string): string =>
  [
    'import "./site.css";',
    "",
    "export default function Layout({ children }: { children: unknown }) {",
    `  return ${inner};`,
    "}",
    "",
  ].join("\n");

const goodLayout = layoutOf('<html lang="en"><head><meta charset="utf-8" /></head><body>{children}</body></html>');

const indexPage = (extra = ""): string =>
  [
    'import logo from "../logo.svg";',
    "",
    "export default function Index() {",
    "  return (",
    "    <main>",
    '      <img src={logo} alt="" />',
    '      <a href="/about/">About</a>',
    '      <a href="/about/#team">Team</a>',
    '      <a href="/robots.txt">Robots</a>',
    '      <a href="/files/data.bin?v=1">Data</a>',
    '      <a href="/sitemap.xml">Sitemap</a>',
    `      ${extra}`,
    "    </main>",
    "  );",
    "}",
    "",
  ].join("\n");

const binary = "\u0000\u0001ÿ binary \r\n";

const siteFiles: Readonly<Record<string, string>> = {
  "stato.config.ts": 'export default { site: "https://example.com" };\n',
  "tsconfig.json": tsconfig,
  "public/robots.txt": "User-agent: *\r\n",
  "public/files/data.bin": binary,
  "src/logo.svg": '<svg xmlns="http://www.w3.org/2000/svg"/>\n',
  "src/logo.d.ts": 'declare module "*.svg" { const url: string; export default url; }\n',
  "src/pages/site.css": "body { margin: 0; }\n",
  "src/pages/_layout.tsx": goodLayout,
  "src/pages/index.tsx": indexPage(),
  "src/pages/about.tsx": 'export default function About() {\n  return <main id="team">About</main>;\n}\n',
  "src/pages/404.tsx": "export default function Missing() {\n  return <main>Not found</main>;\n}\n",
  "src/pages/sitemap.xml.ts": 'export default function sitemap() {\n  return "<urlset/>";\n}\n',
};

const brokenLink = '<a href="/missing/?q=1#top">Missing</a>';

function siteOf(name: string, extra?: Readonly<Record<string, string>>): string {
  const full = `full-${name}`;
  sites.push(full);
  return writeSite(full, { ...siteFiles, ...extra });
}

function treeOf(dir: string): Record<string, string> {
  return Object.fromEntries(listFiles(dir).sort().map((file) => [file, readFileSync(join(dir, file)).toString("base64")]));
}

const markdown: Readonly<Record<string, string>> = {
  "src/calls.ts": "export const calls = { paths: 0 };\n",
  "src/pages/docs/[...path].tsx": [
    'export const paths = () => [{ params: { path: "installation" } }, { params: { path: "forms/next" } }];',
    "export default function Doc({ params }: { params: { path: string } }) {",
    '  return <main><a href={["/docs/", params.path, ".md"].join("")}>Markdown</a></main>;',
    "}",
    "",
  ].join("\n"),
  "src/pages/docs/[...path].md.ts": [
    'import { calls } from "../../calls.ts";',
    'const texts: Record<string, string> = { installation: "# Installation", "forms/next": "# Forms" };',
    "export const paths = async () => {",
    "  calls.paths += 1;",
    "  return Object.keys(texts).map((path) => ({ params: { path }, props: { text: () => texts[path] } }));",
    "};",
    "export default ({ params, props, site, routes }: { params: { path: string }; props: { text(): string }; site: string; routes: { url: string }[] }) =>",
    '  [props.text(), params.path, calls.paths, site, routes.length, routes.sort((a, b) => (a.url < b.url ? 1 : -1)).pop()?.url].join("|");',
    "",
  ].join("\n"),
};

const cacheOf = (root: string): string => join(root, "node_modules", ".cache", "statosphere");

describe("the build", () => {
  test("the site builds with no diagnostic: a public file, an imported asset, /sitemap.xml and a page with a fragment are valid links", async () => {
    const root = siteOf("valid");
    const result = await build({ root, workers: 2 });
    assert.deepEqual(result.diagnostics, []);
    assert.equal(result.ok, true);
    const written = listFiles(join(root, "dist")).sort();
    assert.ok(written.includes("index.html"));
    assert.ok(written.includes("about/index.html"));
    assert.ok(written.includes("404.html"));
    assert.ok(written.includes("sitemap.xml"));
    assert.ok(written.some((file) => /^_stato\/logo-[A-Z0-9]{8}\.svg$/.test(file)));
    assert.ok(written.some((file) => /^_stato\/site-[A-Z0-9]{8}\.css$/.test(file)));
    assert.equal(readFileSync(join(root, "dist", "sitemap.xml"), "utf8"), "<urlset/>");
  });

  test("a non-HTML route with a param writes a file for each entry of paths, which runs once, and links to them are checked", async () => {
    for (const urls of ["directory", "file"]) {
      const root = siteOf(`file-params-${urls}`, { ...markdown, "stato.config.ts": `export default { site: "https://example.com", urls: "${urls}" };\n` });
      const result = await build({ root });
      assert.deepEqual(result.diagnostics, []);
      const read = (file: string): string => readFileSync(join(root, "dist", file), "utf8");
      const about = urls === "file" ? "/about.html" : "/about/";
      const first = urls === "file" ? about : "/";
      assert.equal(read("docs/installation.md"), `# Installation|installation|1|https://example.com|4|${first}`);
      assert.equal(read("docs/forms/next.md"), `# Forms|forms/next|1|https://example.com|4|${first}`);
      assert.match(read(urls === "file" ? "docs/forms/next.html" : "docs/forms/next/index.html"), /href="\/docs\/forms\/next\.md"/);
      const manifest = JSON.parse(read("stato-manifest.json")) as { files: Record<string, { type: string }> };
      assert.equal(manifest.files["docs/forms/next.md"]?.type, "text/markdown; charset=utf-8");
    }
    const root = siteOf("file-params-link", { ...markdown, "src/pages/about.tsx": 'export default () => <main><a href="/docs/missing.md">x</a></main>;\n' });
    assert.deepEqual((await build({ root })).diagnostics.map((d) => [d.code, d.file]), [["SS2010", "src/pages/about.tsx"]]);
  });

  test("links to routes with a catch-all that is not last are checked and lead to the files written", async () => {
    const paths = 'export const paths = () => [{ params: { path: "a/b" } }];\n';
    for (const urls of ["directory", "file"]) {
      const root = siteOf(`middle-${urls}`, {
        "stato.config.ts": `export default { site: "https://example.com", urls: "${urls}" };\n`,
        "src/pages/docs/[...path]/edit.tsx": `${paths}export default () => <main><a href="/docs/a/b/meta.json">Meta</a><a href="/docs/a/b/edit/">Edit</a></main>;\n`,
        "src/pages/docs/[...path]/meta.json.ts": `${paths}export default ({ params }: { params: { path: string } }) => JSON.stringify(params);\n`,
      });
      assert.deepEqual((await build({ root })).diagnostics, []);
      const read = (file: string): string => readFileSync(join(root, "dist", file), "utf8");
      assert.equal(read("docs/a/b/meta.json"), '{"path":"a/b"}');
      const html = read(urls === "file" ? "docs/a/b/edit.html" : "docs/a/b/edit/index.html");
      assert.ok(html.includes('href="/docs/a/b/meta.json"'));
      assert.ok(html.includes(urls === "file" ? 'href="/docs/a/b/edit.html"' : 'href="/docs/a/b/edit/"'));
    }
  });

  test("a non-HTML route with a param is refused as a page is", async () => {
    const run = async (name: string, extra: Readonly<Record<string, string>>) => {
      const result = await build({ root: siteOf(`file-params-${name}`, extra) });
      return result.diagnostics.map((d) => [d.code, d.file, /\bpages?\b/.test(`${d.message}${d.fix}`.replaceAll("src/pages", ""))]);
    };
    const route = "src/pages/r/[name].json.ts";
    const of = (paths: string): string => `export const paths = () => ${paths};\nexport default () => "{}";\n`;
    assert.deepEqual(await run("none", { [route]: 'export default () => "{}";\n' }), [["SS2002", route, false]]);
    assert.deepEqual(await run("twice", { [route]: of('[{ params: { name: "a" } }, { params: { name: "a" } }]') }), [["SS2003", route, false]]);
    assert.deepEqual(await run("clash", { [route]: of('[{ params: { name: "a" } }]'), "src/pages/r/a.json.ts": 'export default () => "{}";\n' }), [["SS2003", route, false]]);
    assert.deepEqual(await run("same", { [route]: of("[]"), "src/pages/r/[id].json.ts": of("[]") }), [["SS2001", route, false]]);
    await assert.rejects(run("lost", { [route]: of("[{ params: {} }]") }), /without the param `name`/);
    await assert.rejects(run("slash", { [route]: of('[{ params: { name: "a/b" } }]') }), /must be a valid URL path segment/);
    await assert.rejects(run("throws", { [route]: 'export const paths = () => [{ params: { name: "a" } }];\nexport default () => { throw new Error("no data"); };\n' }), /Rendering the file \/r\/a\.json of the route `\/r\/\[name\]\.json`.*no data/);
  });

  test("a non-HTML route with no param does not run its paths, and bytes are written as they are", async () => {
    const root = siteOf("file-params-bytes", {
      "src/pages/plain.txt.ts": 'export const paths = () => { throw new Error("called"); };\nexport default ({ params, props }: { params: object; props: unknown }) => JSON.stringify([params, props === undefined]);\n',
      "src/pages/og/[name].png.ts": "const all = new Uint8Array([9, 0, 255, 128]);\nexport const paths = () => [1, 2].map((at) => ({ params: { name: String(at) }, props: { at } }));\nexport default ({ props }: { props: { at: number } }) => all.subarray(props.at);\n",
    });
    assert.deepEqual((await build({ root })).diagnostics, []);
    assert.equal(readFileSync(join(root, "dist", "plain.txt"), "utf8"), "[{},true]");
    assert.deepEqual([...readFileSync(join(root, "dist", "og", "1.png"))], [0, 255, 128]);
    assert.deepEqual([...readFileSync(join(root, "dist", "og", "2.png"))], [255, 128]);
  });

  test("a thousand files of one function are the same whatever the number of workers", async () => {
    const extra = {
      "src/pages/r/[name].json.ts": "export const paths = () => Array.from({ length: 1000 }, (_, at) => ({ params: { name: String(at) }, props: { at } }));\nexport default ({ props, routes }: { props: { at: number }; routes: unknown[] }) => JSON.stringify([props.at, routes.length]);\n",
      "src/pages/s/[name].json.ts": 'export const paths = () => [{ params: { name: "a" } }];\nexport default ({ params }: { params: object }) => JSON.stringify(params);\n',
    };
    const [one, many] = [siteOf("file-params-one", extra), siteOf("file-params-many", extra)];
    assert.ok((await build({ root: one, workers: 1 })).ok);
    assert.ok((await build({ root: many, workers: 4 })).ok);
    const tree = treeOf(join(one, "dist"));
    assert.equal(Object.keys(tree).filter((file) => file.startsWith("r/")).length, 1000);
    assert.deepEqual(treeOf(join(many, "dist")), tree);
  });

  test("--sourcemap writes a map beside each chunk that points at the .tsx source, and a plain build writes none", async () => {
    const root = copySite("full-sourcemap", join(repoRoot, "examples", "site"), ["node_modules", "dist"]);
    sites.push("full-sourcemap");
    const scripts = (ending: string): string[] => listFiles(join(root, "dist")).filter((file) => file.endsWith(ending)).sort();
    assert.ok((await build({ root, workers: 1 })).ok);
    assert.deepEqual(scripts(".map"), []);
    assert.ok((await build({ root, workers: 1, sourceMaps: true })).ok);
    assert.deepEqual(scripts(".map"), scripts(".js").map((file) => `${file}.map`));
    const counter = scripts(".map").find((file) => file.includes("counter")) ?? "";
    const map = JSON.parse(readFileSync(join(root, "dist", counter), "utf8")) as { sources: string[]; sourcesContent: string[] };
    const at = map.sources.findIndex((source) => source.endsWith("src/components/counter.tsx"));
    assert.equal(map.sourcesContent[at], readFileSync(join(root, "src", "components", "counter.tsx"), "utf8"));
  });

  test("a plugin that generates rules from class names in other files fills the stylesheet the page links", async () => {
    const root = siteOf("utilities", {
      ...utilityFiles,
      "src/pages/_layout.tsx": `import "../site.css";\n${layoutOf('<html><head><meta charset="utf-8" /></head><body class="u-navy">{children}</body></html>')}`,
      "src/pages/about.tsx": 'export default function About() {\n  return <main class="u-red">About</main>;\n}\n',
    });
    const result = await build({ root, workers: 1 });
    assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
    const href = /<link rel="stylesheet" href="([^"]+)">/.exec(readFileSync(join(root, "dist", "about", "index.html"), "utf8"))?.[1] ?? "";
    const css = readFileSync(join(root, "dist", href), "utf8");
    assert.match(css, /^\.u-navy\{color:navy\}\.u-red\{color:red\}/);
  });

  const themed = (html: string): string => `import type { Children } from "statosphere";\nconst Dark = $context.live<{ dark: boolean }>();\nfunction Theme({ children }: { children?: Children }) {\n  let dark = $state(false);\n  $effect(() => { document.title = String(dark); });\n  return <Dark.Provider value={{ dark }}>{children}</Dark.Provider>;\n}\n${layoutOf(html)}`;

  test("a provider with no element of its own inside <body> gives no SS2004", async () => {
    const root = siteOf("ss2004-theme", { "src/pages/_layout.tsx": themed('<html><head><meta charset="utf-8" /></head><body><Theme>{children}<i /></Theme></body></html>') });
    assert.deepEqual((await build({ root, workers: 1 })).diagnostics, []);
  });

  for (const [name, layout, reason] of [
    ["no-head", layoutOf("<html><body>{children}</body></html>"), /<head>/],
    ["not-html", layoutOf('<div><head><meta charset="utf-8" /></head><body>{children}</body></div>'), /<html>/],
    ["no-body", layoutOf('<html><head><meta charset="utf-8" /></head><main>{children}</main></html>'), /<body>/],
    ["a-provider-around-body", themed('<html><head><meta charset="utf-8" /></head><Theme><body>{children}</body></Theme></html>'), /directly in `<html>`/],
    ["a-provider-around-head", themed('<html><Theme><head><meta charset="utf-8" /></head></Theme><body>{children}</body></html>'), /directly in `<html>`/],
  ] as const) {
    test(`a root layout with ${name.replace("-", " ")} gives SS2004 and writes nothing`, async () => {
      const root = siteOf(`ss2004-${name}`, { "src/pages/_layout.tsx": layout });
      const result = await build({ root, workers: 2 });
      assert.equal(result.ok, false);
      assert.deepEqual(
        result.diagnostics.map((d) => [d.code, d.file]),
        [["SS2004", "src/pages/_layout.tsx"]],
      );
      assert.match(result.diagnostics[0]?.message ?? "", reason);
      assert.equal(existsSync(join(root, "dist")), false);
    });
  }

  test("a root layout with <html>, <head> and <body> but no charset or viewport tag gives no SS2004", async () => {
    const root = siteOf("ss2004-near", {
      "src/pages/_layout.tsx": layoutOf("<html><head></head><body>{children}</body></html>"),
    });
    const result = await build({ root, workers: 2 });
    assert.deepEqual(result.diagnostics, []);
    assert.match(readFileSync(join(root, "dist", "index.html"), "utf8"), /^<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="[^"]+"><link rel="stylesheet"/);
  });

  test("a link to a missing page gives SS2010 naming the page and the attribute", async () => {
    const root = siteOf("ss2010", { "src/pages/index.tsx": indexPage(brokenLink) });
    const result = await build({ root, workers: 2 });
    assert.equal(result.ok, false);
    assert.deepEqual(
      result.diagnostics.map((d) => [d.code, d.severity, d.file]),
      [["SS2010", "error", "src/pages/index.tsx"]],
    );
    const diagnostic = result.diagnostics[0];
    assert.ok(diagnostic);
    assert.match(diagnostic.message, /\/missing\//);
    assert.match(diagnostic.message, /`href`/);
    assert.match(diagnostic.message, /page `\/`/);
    const source = readFileSync(join(root, "src/pages/index.tsx"), "utf8");
    assert.equal(source.slice(diagnostic.start, diagnostic.end), "href");
    assert.equal(existsSync(join(root, "dist")), false);
  });

  test('links: "warn" reports SS2010 as a warning and the build succeeds', async () => {
    const root = siteOf("links-warn", {
      "stato.config.ts": 'export default { site: "https://example.com", links: "warn" };\n',
      "src/pages/index.tsx": indexPage(brokenLink),
    });
    const result = await build({ root, workers: 2 });
    assert.equal(result.ok, true);
    assert.deepEqual(
      result.diagnostics.map((d) => [d.code, d.severity]),
      [["SS2010", "warning"]],
    );
    assert.ok(existsSync(join(root, "dist", "index.html")));
  });

  test('links: "off" checks no link', async () => {
    const root = siteOf("links-off", {
      "stato.config.ts": 'export default { site: "https://example.com", links: "off" };\n',
      "src/pages/index.tsx": indexPage(brokenLink),
    });
    const result = await build({ root, workers: 2 });
    assert.equal(result.ok, true);
    assert.deepEqual(result.diagnostics, []);
  });

  test("public/ is copied unchanged", async () => {
    const root = siteOf("public");
    const result = await build({ root, workers: 2 });
    assert.equal(result.ok, true);
    for (const file of ["robots.txt", "files/data.bin"]) {
      assert.deepEqual(readFileSync(join(root, "dist", file)), readFileSync(join(root, "public", file)), file);
    }
  });

  test("a failed build leaves the previous outDir untouched and no .stato-new folder", async () => {
    const root = siteOf("failed");
    assert.equal((await build({ root, workers: 2 })).ok, true);
    const before = treeOf(join(root, "dist"));
    writeFileSync(join(root, "src/pages/index.tsx"), indexPage(brokenLink));
    const result = await build({ root, workers: 2 });
    assert.equal(result.ok, false);
    assert.deepEqual(treeOf(join(root, "dist")), before);
    assert.equal(existsSync(join(root, "dist.stato-new")), false);
    assert.equal(existsSync(join(root, "dist.stato-old")), false);
  });

  test("a successful build leaves no file from the previous one, and no folder an earlier crash left", async () => {
    const root = siteOf("fresh");
    assert.equal((await build({ root, workers: 2 })).ok, true);
    writeFileSync(join(root, "dist", "stale.txt"), "stale");
    rmSync(join(root, "src/pages/about.tsx"));
    writeFileSync(join(root, "src/pages/index.tsx"), indexPage().replace('<a href="/about/">About</a>', "").replace('<a href="/about/#team">Team</a>', ""));
    for (const leftover of ["dist.stato-new", "dist.stato-old"]) {
      mkdirSync(join(root, leftover), { recursive: true });
      writeFileSync(join(root, leftover, "crash.txt"), "crash");
    }
    const result = await build({ root, workers: 2 });
    assert.deepEqual(result.diagnostics, []);
    const written = listFiles(join(root, "dist"));
    assert.equal(written.includes("stale.txt"), false);
    assert.equal(written.includes("about/index.html"), false);
    assert.ok(written.includes("index.html"));
    assert.equal(existsSync(join(root, "dist.stato-new")), false);
    assert.equal(existsSync(join(root, "dist.stato-old")), false);
  });

  test("the config option workers is the most render workers a build opens", async () => {
    const pages = Array.from({ length: 4 }, (_, i) => `src/pages/slow${i}.tsx`);
    // Each page waits until the wanted number of workers has one, so a slow start of the second one does not count.
    const page = (folder: string, workers: string): string => `import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { threadId } from "node:worker_threads";
export default async function Page() {
  mkdirSync(${JSON.stringify(folder)}, { recursive: true });
  writeFileSync(${JSON.stringify(folder)} + "/" + threadId, "");
  for (let at = 0; at < 250 && (at < 3 || readdirSync(${JSON.stringify(folder)}).length < ${workers}); at += 1) await new Promise((done) => setTimeout(done, 100));
  return <main>{threadId}</main>;
}
`;
    const threads = async (workers: string): Promise<number> => {
      const name = `config-workers-${workers.replace(/\W/g, "")}`;
      const seen = join(siteOf(`${name}-seen`), "threads").replaceAll("\\", "/");
      const root = siteOf(name, {
        "stato.config.ts": `export default { site: "https://example.com", workers: ${workers} };\n`,
        ...Object.fromEntries(pages.map((file) => [file, page(seen, workers)])),
      });
      assert.equal((await build({ root })).ok, true);
      return new Set(pages.map((_, i) => /<main>(.*?)<\/main>/.exec(readFileSync(join(root, "dist", `slow${i}`, "index.html"), "utf8"))?.[1])).size;
    };
    assert.equal(await threads("1"), 1);
    assert.equal(await threads("2"), 2);
  });

  test("an output folder another program holds for a moment on Windows is still replaced", { skip: process.platform !== "win32" }, async () => {
    const root = siteOf("held-folder");
    assert.equal((await build({ root, workers: 1 })).ok, true);
    const handle = openSync(join(root, "dist", "index.html"), "r");
    const second = build({ root, workers: 1 });
    while (!existsSync(join(root, "dist.stato-new", "index.html"))) await new Promise((done) => setTimeout(done, 1));
    await new Promise((done) => setTimeout(done, 200));
    closeSync(handle);
    assert.equal((await second).ok, true);
  });

  test("a build that finds only the old folder of a crash between the two renames restores it as outDir", async () => {
    const root = siteOf("restore");
    mkdirSync(join(root, "dist.stato-old"), { recursive: true });
    writeFileSync(join(root, "dist.stato-old", "previous.txt"), "previous");
    writeFileSync(join(root, "src/pages/index.tsx"), indexPage(brokenLink));
    assert.equal((await build({ root, workers: 2 })).ok, false);
    assert.equal(readFileSync(join(root, "dist", "previous.txt"), "utf8"), "previous");
    assert.equal(existsSync(join(root, "dist.stato-old")), false);
  });

  test("the cache folder is gone after a build that succeeds and after one that fails", async () => {
    const root = siteOf("cache");
    assert.equal((await build({ root, workers: 2 })).ok, true);
    assert.equal(existsSync(cacheOf(root)), false);
    writeFileSync(join(root, "src/pages/index.tsx"), indexPage(brokenLink));
    assert.equal((await build({ root, workers: 2 })).ok, false);
    assert.equal(existsSync(cacheOf(root)), false);
  });

  test('outDir: "." is refused naming the option, and the project is left in place', async () => {
    const root = siteOf("outdir-root", { "stato.config.ts": 'export default { site: "https://example.com", outDir: "." };\n' });
    const before = treeOf(join(root, "src"));
    await assert.rejects(build({ root, workers: 2 }), /"outDir"/);
    assert.deepEqual(treeOf(join(root, "src")), before);
    assert.ok(existsSync(join(root, "stato.config.ts")));
    assert.ok(existsSync(join(root, "public", "robots.txt")));
    assert.equal(existsSync(`${root}.stato-new`), false);
    assert.equal(existsSync(`${root}.stato-old`), false);
  });

  test("two builds are byte-identical", async () => {
    const one = siteOf("twice-one");
    const two = siteOf("twice-two");
    assert.equal((await build({ root: one, workers: 1 })).ok, true);
    assert.equal((await build({ root: two, workers: 3 })).ok, true);
    assert.deepEqual(treeOf(join(two, "dist")), treeOf(join(one, "dist")));
  });
});

const run = promisify(execFile);

describe("stato build", () => {
  test("node dist/cli/main.js build and statosphere build exit 0 and write the same bytes", async () => {
    const one = siteOf("cli-node");
    const two = siteOf("cli-main");
    const child = await run(process.execPath, [join(repoRoot, "dist", "cli", "main.js"), "build", "--verbose"], { cwd: one });
    assert.match(child.stderr, /index\.html\s+\d+ B HTML\s+0 B script/);
    assert.equal(child.stdout, "");
    const out: string[] = [];
    const err: string[] = [];
    const code = await main(["build", "--config", join(two, "stato.config.ts")], {
      out: (line) => out.push(line),
      err: (line) => err.push(line),
    });
    assert.equal(code, 0, err.join("\n"));
    assert.deepEqual(out, []);
    assert.deepEqual(treeOf(join(two, "dist")), treeOf(join(one, "dist")));
  });

  test("--report json prints the report to standard output and nothing else there", async () => {
    const root = siteOf("cli-json");
    const out: string[] = [];
    const code = await main(["build", "--config", join(root, "stato.config.ts"), "--report", "json"], {
      out: (line) => out.push(line),
      err: () => undefined,
    });
    assert.equal(code, 0);
    const report = JSON.parse(out.join("\n")) as { pages: { file: string; scriptBytes: number }[] };
    assert.deepEqual(
      report.pages.map((page) => [page.file, page.scriptBytes]),
      [
        ["404.html", 0],
        ["about/index.html", 0],
        ["index.html", 0],
      ],
    );
  });

  test("--report json keeps standard output to the report when site code calls console.log", async () => {
    const root = siteOf("cli-json-log", {
      "src/pages/about.tsx": [
        'console.log("loaded about");',
        "",
        "export default function About() {",
        '  console.log("rendering about");',
        '  console.error("an error line");',
        '  return <main id="team">About</main>;',
        "}",
        "",
      ].join("\n"),
    });
    const child = await run(process.execPath, [join(repoRoot, "dist", "cli", "main.js"), "build", "--report", "json"], { cwd: root });
    const report = JSON.parse(child.stdout) as { pages: { file: string }[] };
    assert.ok(report.pages.some((page) => page.file === "about/index.html"));
    assert.match(child.stderr, /rendering about/);
    assert.match(child.stderr, /an error line/);
  });

  test("a failed build exits 1 and prints the diagnostic with its code frame", async () => {
    const root = siteOf("cli-fail", { "src/pages/index.tsx": indexPage(brokenLink) });
    const err: string[] = [];
    const code = await main(["build", "--config", join(root, "stato.config.ts")], {
      out: () => undefined,
      err: (line) => err.push(line),
    });
    assert.equal(code, 1);
    const text = err.join("\n");
    assert.match(text, /^SS2010 {2}src\/pages\/index\.tsx:\d+:\d+$/m);
    assert.match(text, /\^\^\^\^/);
  });

  const failing = async (name: string, files: Record<string, string>, without: readonly string[] = [], command = "build"): Promise<string> => {
    const root = siteOf(name, files);
    for (const path of without) rmSync(join(root, path), { recursive: true });
    const child = spawnSync(process.execPath, [join(repoRoot, "dist", "cli", "main.js"), command], { cwd: root, encoding: "utf8" });
    assert.equal(child.status, 1);
    return child.stderr;
  };

  test("a missing tsconfig.json is named once, with what to put in it", async () => {
    const text = await failing("cli-no-tsconfig", {}, ["tsconfig.json"]);
    assert.match(text, /^There is no `tsconfig\.json` in /);
    assert.match(text, /"jsxImportSource": "statosphere"/);
    assert.equal(text.split("tsconfig.json").length, 2);
    assert.doesNotMatch(text, /^\s+at /m);
  });

  test("a missing pages folder says which page to create", async () => {
    const text = await failing("cli-no-pages", {}, ["src/pages"]);
    assert.match(text, /^There is no folder `src\/pages`\. Create `src\/pages\/index\.tsx`/);
    assert.doesNotMatch(text, /ENOENT|^\s+at /m);
  });

  test("a mistake in the config prints no frames of the package", async () => {
    const text = await failing("cli-no-site", { "stato.config.ts": "export default {};\n" });
    assert.match(text, /site/);
    assert.doesNotMatch(text, /^\s+at /m);
  });

  for (const command of ["build", "check"]) {
    test(`stato ${command} names the module that imports a missing stylesheet`, async () => {
      const text = await failing(`cli-no-css-${command}`, { "src/pages/index.tsx": `import "../sites.css";\n${indexPage("")}` }, [], command);
      assert.match(text, /^src\/pages\/index\.tsx:1:8$/m);
      assert.match(text, /Could not resolve "\.\.\/sites\.css"/);
      assert.doesNotMatch(text, /^\s+at /m);
    });
  }

  test("assigning to a constant in a handler gives SS1133 at the author's line, not the emitted one", async () => {
    const text = await failing("cli-const", {
      "src/pages/index.tsx": 'export function X({ ids }: { ids: string[] }) {\n  const n = 0;\n  return <p><button onClick={() => { n = 1; }}>{n}</button>{ids.length}</p>;\n}\nexport default () => <X ids={[]} />;\n',
    });
    assert.match(text, /^SS1133 {2}src\/pages\/index\.tsx:3:/);
    assert.match(text, /Fix: {2}let n = \$state\(0\);/);
    assert.doesNotMatch(text, /\$h\(/);
  });

  for (const [name, source, line] of [
    ["before a space at the end of its line", "export default function Index() {\n  const a = ; \n  return <p>x</p>;\n}\n", "2:13"],
    ["at the end of the file", "export default function Index() {\n  return <p>x</p>;\n", "3:1"],
  ] as const) {
    test(`a syntax error ${name} keeps its place`, async () => {
      const text = await failing("cli-syntax-place", { "src/pages/index.tsx": source });
      assert.ok(text.startsWith(`src/pages/index.tsx:${line}\n`), text);
    });
  }

  test("a variable of a loop is not told to become state where it stands", async () => {
    const text = await failing("cli-loop-let", {
      "src/pages/index.tsx": 'export function X({ ids }: { ids: string[] }) {\n  return <ul>{ids.map((id) => { let n = 0; return <li><button onClick={() => { n = 1; }}>{id}{n}</button></li>; })}</ul>;\n}\nexport default () => <X ids={["a"]} />;\n',
    });
    assert.match(text, /SS1133/);
    assert.doesNotMatch(text, /let n = \$state/);
  });

  test("an unresolved import is placed on its own line, not on the same text in a comment", async () => {
    const text = await failing("cli-comment-line", { "src/pages/index.tsx": `/*\nimport "../gone.css";\n*/\nimport "../gone.css";\n${indexPage("")}` });
    assert.match(text, /^src\/pages\/index\.tsx:4:8$/m);
  });

  test("pages with no root layout are reported once", async () => {
    const root = siteOf("cli-no-layout", {});
    rmSync(join(root, "src/pages/_layout.tsx"));
    const result = await build({ root, workers: 2 });
    assert.deepEqual(result.diagnostics.map((d) => d.code), ["SS2004"]);
  });
});

const liveTsconfig = JSON.stringify({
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

const liveComponent = (name: string): string =>
  [
    `export function ${name}({ start = 0 }: { start?: number }) {`,
    "  let count = $state(start);",
    "  return (",
    "    <div>",
    "      <output>{count}</output>",
    "      <button onClick={() => (count += 1)}>+</button>",
    "    </div>",
    "  );",
    "}",
    "",
  ].join("\n");

const liveSite = (pages: Readonly<Record<string, string>>, components: Readonly<Record<string, string>>): Record<string, string> => ({
  "tsconfig.json": liveTsconfig,
  "stato.config.ts": 'export default { site: "https://example.com" };\n',
  "src/pages/_layout.tsx": [
    "export default function Layout({ children }: { children: unknown }) {",
    '  return <html><head><meta charset="utf-8" /></head><body>{children}</body></html>;',
    "}",
    "",
  ].join("\n"),
  ...pages,
  ...components,
});

describe("live components in a build", () => {
  test("an asset imported only by client code is written once, beside one the server build also writes", async () => {
    const name = "build-live-client-asset";
    sites.push(name);
    const root = writeSite(
      name,
      liveSite(
        {
          "src/pages/index.tsx": [
            'import { Toggle } from "../components/Toggle.tsx";',
            "",
            "export default function Index() {",
            "  return <main><Toggle /></main>;",
            "}",
            "",
          ].join("\n"),
        },
        {
          "src/components/Toggle.tsx": [
            'import on from "./on.svg";',
            'import both from "./both.svg";',
            "",
            "export function Toggle() {",
            '  let src = $state("");',
            "  return (",
            "    <div>",
            '      <img src={both} alt="" />',
            "      <button onClick={() => (src = on + both)}>{src}</button>",
            "    </div>",
            "  );",
            "}",
            "",
          ].join("\n"),
          "src/components/on.svg": '<svg xmlns="http://www.w3.org/2000/svg" id="on"/>\n',
          "src/components/both.svg": '<svg xmlns="http://www.w3.org/2000/svg" id="both"/>\n',
          "src/components/svg.d.ts": 'declare module "*.svg" { const url: string; export default url; }\n',
        },
      ),
    );
    const result = await build({ root, workers: 2 });
    assert.deepEqual(result.diagnostics, []);
    const written = listFiles(join(root, "dist")).sort();
    const svgs = written.filter((file) => file.endsWith(".svg"));
    assert.deepEqual(
      svgs.map((file) => file.replace(/-[A-Z0-9]{8}\./, "-#.")),
      ["_stato/both-#.svg", "_stato/on-#.svg"],
    );
    const chunk = readFileSync(join(root, "dist", written.find((file) => file.endsWith(".js")) as string), "utf8");
    for (const file of svgs) assert.ok(chunk.includes(`"/${file}"`), `the chunk names /${file}`);
    assert.match(readFileSync(join(root, "dist", svgs[1] as string), "utf8"), /id="on"/);
  });

  test("a site with one live component builds one chunk and one entry, and the root carries data-c", async () => {
    const name = "build-live-one";
    sites.push(name);
    const root = writeSite(
      name,
      liveSite(
        {
          "src/pages/index.tsx": [
            'import { Counter } from "../components/Counter.tsx";',
            "",
            "export default function Index() {",
            "  return <main><Counter start={2} /></main>;",
            "}",
            "",
          ].join("\n"),
          "src/pages/about.tsx": [
            'import { Unused } from "../components/Unused.tsx";',
            "",
            "export const kept = Unused;",
            "",
            "export default function About() {",
            "  return <main>About</main>;",
            "}",
            "",
          ].join("\n"),
        },
        { "src/components/Counter.tsx": liveComponent("Counter"), "src/components/Unused.tsx": liveComponent("Unused") },
      ),
    );
    const result = await build({ root, workers: 2 });
    assert.deepEqual(result.diagnostics, []);
    assert.equal(result.ok, true);
    const scripts = listFiles(join(root, "dist")).filter((file) => file.endsWith(".js"));
    assert.equal(scripts.length, 1);
    assert.match(scripts[0] ?? "", /^_stato\/counter-[A-Z0-9]{8}\.js$/);
    const index = readFileSync(join(root, "dist", "index.html"), "utf8");
    assert.equal(index.match(/<script type="module">/g)?.length, 1);
    assert.ok(index.includes(`import a from"/${scripts[0]}";`), index);
    assert.match(index, /<main><div data-c="[a-z]{4}" data-p="\[2\]"><output data-r="[a-z]{4}0">2<\/output><button data-r="[a-z]{4}1">\+<\/button><\/div><\/main>/);
    assert.doesNotMatch(readFileSync(join(root, "dist", "about", "index.html"), "utf8"), /<script/);
  });

  test("safeUrl goes into the chunk of the one component that uses it, and into a shared chunk when two do", async () => {
    const name = "build-live-helper";
    sites.push(name);
    const link = (component: string): string =>
      [
        `export function ${component}() {`,
        '  let safeUrl = $state("/a/");',
        `  return <p><button onClick={() => (safeUrl = "/${component}/")}>Go</button><a href={safeUrl}>A</a></p>;`,
        "}",
        "",
      ].join("\n");
    const page = (...components: string[]): string =>
      [
        ...components.map((component) => `import { ${component} } from "../components/${component}.tsx";`),
        "export default function Index() {",
        `  return <main>${components.map((component) => `<${component} />`).join("")}</main>;`,
        "}",
        "",
      ].join("\n");
    const components = {
      "src/components/One.tsx": link("One"),
      "src/components/Two.tsx": link("Two"),
      "src/components/Plain.tsx": liveComponent("Plain"),
      "stato.config.ts": 'export default { site: "https://example.com", base: "/docs/" };\n',
    };
    const root = writeSite(name, liveSite({ "src/pages/index.tsx": page("One", "Plain") }, components));
    const namesIn = (site: string): string[] => listFiles(join(site, "dist")).filter((file) => file.endsWith(".js")).sort();
    const scripts = (): [string, string][] =>
      listFiles(join(root, "dist"))
        .filter((file) => file.endsWith(".js"))
        .sort()
        .map((file) => [file.replace(/-[A-Z0-9]{8}/, ""), readFileSync(join(root, "dist", file), "utf8")]);
    const holds = (files: [string, string][]): [string, boolean][] => files.map(([file, text]) => [file, text.includes("mailto:")]);

    assert.deepEqual((await build({ root, workers: 1 })).diagnostics, []);
    assert.deepEqual(holds(scripts()), [["_stato/one.js", true], ["_stato/plain.js", false]]);
    assert.match(readFileSync(join(root, "dist", "index.html"), "utf8"), /<a href="\/a\/" data-r=/);

    writeFileSync(join(root, "src", "pages", "index.tsx"), page("One", "Two", "Plain"));
    assert.deepEqual((await build({ root, workers: 1 })).diagnostics, []);
    const shared = scripts();
    assert.deepEqual(holds(shared), [["_stato/chunk.js", true], ["_stato/one.js", false], ["_stato/plain.js", false], ["_stato/two.js", false]]);
    assert.deepEqual(shared.map(([, text]) => /from"\.\/chunk-/.test(text)), [false, true, false, true]);
    assert.match(readFileSync(join(root, "dist", "index.html"), "utf8"), /<link rel="modulepreload" href="\/docs\/_stato\/chunk-/);

    const deeper = `${name}-deeper/site`;
    sites.push(`${name}-deeper`);
    const other = writeSite(deeper, liveSite({ "src/pages/index.tsx": page("One", "Two", "Plain") }, components));
    assert.deepEqual((await build({ root: other, workers: 1 })).diagnostics, []);
    assert.deepEqual(namesIn(other), namesIn(root), "a chunk's name does not depend on where the package is");
  });

  test("a helper is the module beside the running compiler, dropped when unused, and an unknown name is an error", async () => {
    const compiled: string = "../dist/compiler/plugin.js";
    const built = (await import(compiled)) as { statoPlugin: typeof statoPlugin };
    for (const plugin of [statoPlugin, built.statoPlugin]) {
      const bundle = (contents: string) =>
        esbuild({
          stdin: { contents, resolveDir: repoRoot },
          absWorkingDir: repoRoot,
          bundle: true,
          format: "esm",
          write: false,
          logLevel: "silent",
          plugins: [
            plugin({
              mode: "client",
              root: repoRoot,
              base: "/",
              assetsDir: "_stato",
              components: [],
              models: () => new Map(),
              session: {} as Session,
              queries: {} as Queries,
              srcDir: repoRoot,
              plainUrls: true,
              diagnostics: [],
              assets: new Map(),
            }),
          ],
        });
      const used = await bundle('import { safeUrl } from "stato:helper/safe-url"; console.log(safeUrl);');
      assert.match(used.outputFiles[0]?.text ?? "", /mailto/);
      const unused = await bundle('import { safeUrl } from "stato:helper/safe-url"; console.log(1);');
      assert.doesNotMatch(unused.outputFiles[0]?.text ?? "", /mailto/);
      for (const name of ["missing", "../compiler/plugin"]) {
        await assert.rejects(bundle(`import "stato:helper/${name}";`), (error: Error) => error.message.includes(`has no browser helper named ${JSON.stringify(name)}`));
      }
    }
  });

  test("the colliding pair c1000 and c1583 takes five-letter ids, and each page attaches its own", async () => {
    const name = "build-live-collision";
    sites.push(name);
    const page = (component: string): string =>
      [
        `import { ${component} } from "../components/${component.toLowerCase()}.tsx";`,
        "",
        `export default function Page() {`,
        `  return <main><${component} /></main>;`,
        "}",
        "",
      ].join("\n");
    const root = writeSite(
      name,
      liveSite(
        { "src/pages/index.tsx": page("C1000"), "src/pages/other.tsx": page("C1583") },
        {
          "src/components/c1000.tsx": liveComponent("C1000"),
          "src/components/c1583.tsx": liveComponent("C1583"),
          "stato.config.ts": [
            "const starts: number[] = [];",
            "(globalThis as Record<string, unknown>).__statoServerStarts = starts;",
            "export default {",
            '  site: "https://example.com",',
            "  esbuildPlugins: [",
            "    {",
            '      name: "count-server-builds",',
            "      setup(build: { initialOptions: { platform?: string }; onStart(callback: () => void): void }) {",
            '        if (build.initialOptions.platform !== "node") return;',
            "        const at = starts.push(0) - 1;",
            "        build.onStart(() => {",
            "          starts[at] = (starts[at] ?? 0) + 1;",
            "        });",
            "      },",
            "    },",
            "  ],",
            "};",
            "",
          ].join("\n"),
        },
      ),
    );
    const result = await build({ root, workers: 2 });
    assert.deepEqual(result.diagnostics, []);
    const starts = (globalThis as Record<string, unknown>).__statoServerStarts as number[];
    assert.equal(starts.at(-1), 2, "the settled server build ran once with four-letter ids and once more after the collision");
    const index = readFileSync(join(root, "dist", "index.html"), "utf8");
    const other = readFileSync(join(root, "dist", "other", "index.html"), "utf8");
    assert.match(index, /data-c="nzprg"/);
    assert.match(index, /const M=\{nzprg:a\}/);
    assert.match(other, /data-c="nzprc"/);
    assert.match(other, /const M=\{nzprc:a\}/);
    const scripts = listFiles(join(root, "dist")).filter((file) => file.endsWith(".js")).sort();
    assert.equal(scripts.length, 2);
    assert.ok(scripts.every((file) => /^_stato\/c1(000|583)-[A-Z0-9]{8}\.js$/.test(file)), scripts.join(", "));
    assert.ok(readFileSync(join(root, "dist", scripts[0] ?? ""), "utf8").includes("[data-r=nzprg0]"));
  });

  test("client code imports an exported constant from a module that holds a live component", async () => {
    const name = "build-live-export";
    sites.push(name);
    const root = writeSite(
      name,
      liveSite(
        {
          "src/pages/index.tsx": [
            'import { Counter } from "../components/counter.tsx";',
            'import { Stepper } from "../components/stepper.tsx";',
            "",
            "export default function Index() {",
            "  return <main><Counter /><Stepper /></main>;",
            "}",
            "",
          ].join("\n"),
        },
        {
          "src/components/counter.tsx": `export const STEP = 5;\n\n${liveComponent("Counter")}`,
          "src/components/stepper.tsx": [
            'import { STEP } from "./counter.tsx";',
            "",
            "export function Stepper() {",
            "  let total = $state(0);",
            "  return <button onClick={() => (total += STEP)}>{total}</button>;",
            "}",
            "",
          ].join("\n"),
        },
      ),
    );
    const result = await build({ root, workers: 2 });
    assert.deepEqual(result.diagnostics, []);
    assert.equal(result.ok, true);
    const scripts = listFiles(join(root, "dist")).filter((file) => file.endsWith(".js"));
    const stepper = scripts.find((file) => file.startsWith("_stato/stepper-"));
    assert.ok(stepper !== undefined, scripts.join(", "));
    assert.match(readFileSync(join(root, "dist", stepper), "utf8"), /\+=5\b/);
  });

  for (const [label, helper] of [
    ["a site helper", 'export function loadPosts(): string[] {\n  return ["posts-from-the-build"];\n}\n'],
    [
      "a site helper that imports node:fs",
      'import { readFileSync } from "node:fs";\n\nexport function loadPosts(): string[] {\n  return ["posts-from-the-build", String(readFileSync.length)];\n}\n',
    ],
  ] as const) {
    test(`an export computed by ${label} at module load stays out of the chunk`, async () => {
      const name = `build-live-export-load-${label.length}`;
      sites.push(name);
      const root = writeSite(
        name,
        liveSite(
          {
            "src/pages/index.tsx": [
              'import { Counter, posts } from "../components/counter.tsx";',
              "",
              "export default function Index() {",
              "  return <main><p>{posts.join()}</p><Counter /></main>;",
              "}",
              "",
            ].join("\n"),
          },
          {
            "src/lib/posts.ts": helper,
            "src/components/counter.tsx": [
              'import { loadPosts } from "../lib/posts.ts";',
              "",
              "export const posts = loadPosts();",
              "export const stamp = Date.now();",
              "",
              liveComponent("Counter"),
            ].join("\n"),
          },
        ),
      );
      const result = await build({ root, workers: 2 });
      assert.deepEqual(result.diagnostics, []);
      assert.equal(result.ok, true);
      assert.match(readFileSync(join(root, "dist", "index.html"), "utf8"), /<p>posts-from-the-build/);
      const scripts = listFiles(join(root, "dist")).filter((file) => file.endsWith(".js"));
      assert.ok(scripts.length > 0);
      for (const file of scripts) {
        const code = readFileSync(join(root, "dist", file), "utf8");
        assert.doesNotMatch(code, /posts-from-the-build|Date\.now/, file);
      }
    });
  }

  for (const css of ["split", "site"] as const) {
    test(`with css: "${css}", a stylesheet reached only through a handler's import is linked on the page that renders the component`, async () => {
      const name = `build-live-client-css-${css}`;
      sites.push(name);
      const root = writeSite(name, {
        ...liveSite(
          {
            "src/pages/index.tsx": [
              'import { Opener } from "../components/opener.tsx";',
              "",
              "export default function Index() {",
              "  return <main><Opener /></main>;",
              "}",
              "",
            ].join("\n"),
            "src/pages/plain.tsx": "export default function Plain() {\n  return <main>plain</main>;\n}\n",
          },
          {
            "src/components/opener.tsx": [
              'import { open } from "./dialog.ts";',
              "",
              "export function Opener() {",
              '  let label = $state("");',
              "  return <button onClick={() => (label = open())}>{label}</button>;",
              "}",
              "",
            ].join("\n"),
            "src/components/dialog.ts": [
              'import { frame } from "./frame.ts";',
              'import "./dialog.css";',
              "",
              "export function open(): string {",
              "  return frame();",
              "}",
              "",
            ].join("\n"),
            "src/components/frame.ts": 'import "./frame.css";\n\nexport function frame(): string {\n  return "open";\n}\n',
            "src/components/dialog.css": ".dialog-rule { color: blue; }\n",
            "src/components/frame.css": ".frame-rule { color: red; }\n",
          },
        ),
        "stato.config.ts": `export default { site: "https://example.com", css: "${css}" };\n`,
      });
      const result = await build({ root, workers: 2 });
      assert.deepEqual(result.diagnostics, []);
      assert.equal(result.ok, true);
      const linked = (page: string): string =>
        [...readFileSync(join(root, "dist", page), "utf8").matchAll(/<link rel="stylesheet" href="\/([^"]+)"/g)]
          .map((match) => readFileSync(join(root, "dist", match[1] as string), "utf8"))
          .join("\n");
      const index = linked("index.html");
      assert.match(index, /\.dialog-rule/);
      assert.ok(index.indexOf(".frame-rule") >= 0 && index.indexOf(".frame-rule") < index.indexOf(".dialog-rule"), index);
      if (css === "split") assert.doesNotMatch(linked("plain/index.html"), /dialog-rule|frame-rule/);
      for (const file of listFiles(join(root, "dist")).filter((f) => f.endsWith(".js"))) {
        assert.doesNotMatch(readFileSync(join(root, "dist", file), "utf8"), /dialog-rule/);
      }
    });
  }

  test("SS1134 for a .ts helper that imports node:fs and is imported by a handler, found by the client build", async () => {
    const name = "build-live-node-helper";
    sites.push(name);
    const root = writeSite(
      name,
      liveSite(
        {
          "src/pages/index.tsx": [
            'import { Stamp } from "../components/stamp.tsx";',
            "",
            "export default function Index() {",
            "  return <main><Stamp /></main>;",
            "}",
            "",
          ].join("\n"),
        },
        {
          "src/helpers.ts": 'import { readFileSync } from "node:fs";\n\nexport function stamp(): string {\n  return String(readFileSync.length);\n}\n',
          "src/components/stamp.tsx": [
            'import { stamp } from "../helpers.ts";',
            "",
            "export function Stamp() {",
            '  let text = $state("");',
            "  return <button onClick={() => (text = stamp())}>{text}</button>;",
            "}",
            "",
          ].join("\n"),
        },
      ),
    );
    const result = await build({ root, workers: 2 });
    assert.equal(result.ok, false);
    assert.deepEqual(
      result.diagnostics.map((d) => [d.code, d.file, d.start, d.end, d.message.split("\n")[0]]),
      [["SS1134", "src/helpers.ts", 0, 'import { readFileSync } from "node:fs";'.length, "Client code reaches `node:fs`, which exists only at build time."]],
    );
    assert.ok(!existsSync(join(root, "dist")), "nothing is written");
  });
});

describe("bare names of Node built-ins in client code", () => {
  const userlandEvents = {
    "node_modules/events/package.json": JSON.stringify({ name: "events", type: "module", exports: "./index.js" }),
    "node_modules/events/index.js": 'export class EventEmitter {\n  label() {\n    return "userland-events";\n  }\n}\nexport default EventEmitter;\n',
  };
  const helperPackage = {
    "node_modules/emitter-helper/package.json": JSON.stringify({ name: "emitter-helper", type: "module", exports: "./index.js" }),
    "node_modules/emitter-helper/index.js": 'import EventEmitter from "events";\nexport const make = () => new EventEmitter();\n',
  };
  const busSite = (name: string, importLine: string, call: string, extra: Readonly<Record<string, string>>): string => {
    sites.push(name);
    return writeSite(
      name,
      liveSite(
        { "src/pages/index.tsx": 'import { Bus } from "../components/Bus.tsx";\n\nexport default function Index() {\n  return <main><Bus /></main>;\n}\n' },
        {
          "src/components/Bus.tsx": [
            importLine,
            "",
            "export function Bus() {",
            '  let text = $state("");',
            `  return <button onClick={() => (text = String(${call}))}>{text}</button>;`,
            "}",
            "",
          ].join("\n"),
          ...extra,
        },
      ),
    );
  };
  const chunksOf = (root: string): string =>
    listFiles(join(root, "dist"))
      .filter((file) => file.endsWith(".js"))
      .map((file) => readFileSync(join(root, "dist", file), "utf8"))
      .join("\n");
  const helperImport = 'import { make } from "emitter-helper";';
  const directImport = 'import { EventEmitter } from "events";';
  const bareFix = "Install a package named `events` that runs in the browser (`npm install events`), or remove the import from client code.";

  test("a package that imports events builds clean when an events package is installed, and the chunk holds its code", async () => {
    const root = busSite("build-builtin-helper-installed", helperImport, "make().label()", { ...helperPackage, ...userlandEvents });
    const result = await build({ root, workers: 1 });
    assert.deepEqual(result.diagnostics, []);
    assert.match(chunksOf(root), /userland-events/);
  });

  test("a package that imports events is SS1134 when no events package is installed", async () => {
    const root = busSite("build-builtin-helper-missing", helperImport, "make()", helperPackage);
    const result = await build({ root, workers: 1 });
    assert.equal(result.ok, false);
    assert.deepEqual(
      result.diagnostics.map((d) => [d.code, d.file, d.message.split("\n")[0], d.fix]),
      [["SS1134", "node_modules/emitter-helper/index.js", "Client code reaches `events`, which exists only at build time.", bareFix]],
    );
  });

  test("a live module that imports events builds clean when an events package is installed", async () => {
    const root = busSite("build-builtin-direct-installed", directImport, "new EventEmitter().label()", userlandEvents);
    const result = await build({ root, workers: 1 });
    assert.deepEqual(result.diagnostics, []);
    assert.match(chunksOf(root), /userland-events/);
  });

  test("a live module that imports events is SS1134 at the import when no events package is installed", async () => {
    const root = busSite("build-builtin-direct-missing", directImport, "new EventEmitter()", {});
    const result = await build({ root, workers: 1 });
    assert.equal(result.ok, false);
    assert.deepEqual(
      result.diagnostics.map((d) => [d.code, d.file, d.start, d.end, d.fix]),
      [["SS1134", "src/components/Bus.tsx", 0, directImport.length, bareFix]],
    );
  });

  test("a package whose browser field disables fs builds clean, with esbuild's empty module in its place", async () => {
    const disabling = {
      "node_modules/fs-user/package.json": JSON.stringify({ name: "fs-user", type: "module", exports: "./index.js", browser: { fs: false } }),
      "node_modules/fs-user/index.js": 'import * as fs from "fs";\nexport const kind = () => "fs-user:" + Object.keys(fs).length;\n',
    };
    const root = busSite("build-builtin-browser-disabled", 'import { kind } from "fs-user";', "kind()", disabling);
    const result = await build({ root, workers: 1 });
    assert.deepEqual(result.diagnostics, []);
    assert.match(chunksOf(root), /fs-user:/);
  });

  test("node:events is SS1134 even when an events package is installed", async () => {
    const root = busSite("build-builtin-node-scheme", 'import { EventEmitter } from "node:events";', "new EventEmitter()", userlandEvents);
    const result = await build({ root, workers: 1 });
    assert.equal(result.ok, false);
    assert.deepEqual(
      result.diagnostics.map((d) => [d.code, d.file, d.fix]),
      [["SS1134", "src/components/Bus.tsx", "Read the value into a local in the component body; it is then captured into the page."]],
    );
  });
});

describe("stato check", () => {
  test("a syntax error is told once, at its place in the source, by build and by check", async () => {
    const root = siteOf("syntax", { "src/pages/about.tsx": "export default function About() {\n  return <h1>About</h2>;\n}\n" });
    for (const command of ["build", "check"]) {
      const child = await run(process.execPath, [join(repoRoot, "dist", "cli", "main.js"), command], { cwd: root }).then(
        () => assert.fail(`${command} passed`),
        (error: { code: number; stderr: string }) => error,
      );
      assert.equal(child.code, 1);
      assert.equal(child.stderr.match(/closing tag for 'h1'/g)?.length, 1, child.stderr);
      assert.match(child.stderr, /src\/pages\/about\.tsx:2:21/);
      assert.doesNotMatch(child.stderr, /esbuild|^\s+at /m);
    }
  });

  const sites: string[] = [];
  after(() => {
    for (const name of sites) removeSite(name);
  });

  const reference = (name: string): string => {
    sites.push(name);
    return copySite(name, join(repoRoot, "examples", "site"), ["node_modules", "dist", "package-lock.json"]);
  };

  const check = async (root: string, ...flags: string[]): Promise<{ code: number; text: string }> => {
    const err: string[] = [];
    const code = await main(["check", "--config", join(root, "stato.config.ts"), ...flags], {
      out: (line) => err.push(line),
      err: (line) => err.push(line),
    });
    return { code, text: err.join("\n") };
  };

  test("exits 0 on the reference site, prints nothing and leaves outDir and the cache folder alone", async () => {
    const root = reference("check-clean");
    const { code, text } = await check(root);
    assert.equal(code, 0, text);
    assert.equal(text, "");
    assert.ok(!existsSync(join(root, "dist")));
    assert.ok(!existsSync(join(root, "node_modules", ".cache", "statosphere")));
  });

  test("exits 1 with SS1102, its code frame and its fix, and writes no output", async () => {
    const root = reference("check-ss1102");
    writeFileSync(
      join(root, "src", "components", "counter.tsx"),
      [
        "export function Counter() {",
        "  let items = $state<string[]>([]);",
        "  return (",
        '    <div class="counter">',
        '      <button onClick={() => items.push("x")}>+</button>',
        "      <output>{items.length}</output>",
        "    </div>",
        "  );",
        "}",
        "",
      ].join("\n"),
    );
    const { code, text } = await check(root);
    assert.equal(code, 1);
    assert.match(text, /^SS1102 {2}src\/components\/counter\.tsx:5:\d+$/m);
    assert.match(text, /items = \[\.\.\.items, "x"\]/);
    assert.ok(!existsSync(join(root, "dist")));
  });

  test("exits 1 with a type error, printed as file, line, column and TS code", async () => {
    const root = reference("check-types");
    const about = join(root, "src", "pages", "about.tsx");
    writeFileSync(about, `const wrong: string = 5;\n${readFileSync(about, "utf8")}`);
    const { code, text } = await check(root);
    assert.equal(code, 1);
    assert.match(text, /^src\/pages\/about\.tsx:1:7: TS2322: /m);
    assert.ok(!existsSync(join(root, "dist")));
  });

  test("refuses a flag that does nothing for it", async () => {
    const root = reference("check-flag");
    const { code, text } = await check(root, "--sourcemap");
    assert.equal(code, 1);
    assert.match(text, /--sourcemap/);
  });
});
