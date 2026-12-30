import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, realpathSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { after, before, describe, test } from "node:test";
import { pathToFileURL } from "node:url";
import { build as esbuild, type OnResolveArgs, type Plugin, transformSync } from "esbuild";
import { pageEntry } from "../src/build/entry.ts";
import { type Entry, finalisePage } from "../src/build/finalise.ts";
import { type BuildResult, build } from "../src/build/index.ts";
import type { SiteInfo } from "../src/build/protocol.ts";
import { jsonReport, textReport } from "../src/build/report.ts";
import { buildCss, type CssBuild, type ModuleRecords, planCss } from "../src/build/css-graph.ts";
import { createServerGraph, type ServerBuild } from "../src/build/server-graph.ts";
import { createSiblingCache, siblingFile, statoPlugin } from "../src/compiler/plugin.ts";
import { ignored } from "../src/dev/watch.ts";
import { createSiteResolve } from "../src/compiler/site-resolve.ts";
import { createQueries } from "../src/compiler/ts/queries.ts";
import { openSession } from "../src/compiler/ts/session.ts";
import type { ResolvedConfig } from "../src/config/define.ts";
import { validateConfig } from "../src/config/validate.ts";
import { discoverRoutes } from "../src/router/discover.ts";
import { createContext, finish } from "../src/render/context.ts";
import type * as Render from "../src/render/index.ts";
import { headToken } from "../src/render/tokens.ts";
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
    badgeUsed = render.finish(ctx, await render.write(html.html, ctx)).usage.stylesheets;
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

describe("how a module's imports are found", () => {
  const sites: string[] = [];
  after(() => {
    for (const site of sites) removeSite(site);
  });

  const importCases = {
    "src/pages/index.tsx": [
      'import { exact } from "../lib/exact.ts";',
      'import { both } from "../lib/both";',
      'import { folder } from "../lib/folder";',
      'import { rewritten } from "../lib/rewritten.js";',
      'import { aliased } from "#lib/aliased";',
      'import { unused } from "../lib/unused";',
      "",
      "export default function Index() {",
      "  return <main>{exact + both + folder + rewritten + aliased}</main>;",
      "}",
      "",
    ].join("\n"),
    "src/lib/exact.ts": 'export const exact = "exact";\n',
    "src/lib/both.tsx": 'export const both = "tsx";\n',
    "src/lib/folder/index.ts": 'export const folder = "folder";\n',
    "src/lib/rewritten.ts": 'export const rewritten = "rewritten";\n',
    "src/lib/aliased.ts": 'export const aliased = "aliased";\n',
    "src/lib/unused.ts": 'import "./unused.css";\n\nexport const unused = "unused";\n',
    "src/lib/unused.css": ".unused { color: red; }\n",
    "tsconfig.json": JSON.stringify({
      compilerOptions: {
        jsx: "preserve",
        noEmit: true,
        module: "esnext",
        moduleResolution: "bundler",
        allowImportingTsExtensions: true,
        paths: { "#lib/*": ["./src/lib/*"] },
        types: [],
      },
      include: ["src"],
    }),
  };
  const importedLibs = ["exact.ts", "both.tsx", "folder/index.ts", "rewritten.ts", "aliased.ts", "unused.ts"].map((file) => ({
    kind: "module",
    file: `src/lib/${file}`,
  }));

  const recorded = async (site: string, extra: Readonly<Record<string, string>>, esbuildPlugins: readonly Plugin[]) => {
    const full = `output-${site}`;
    sites.push(full);
    const siteRoot = writeSite(full, { ...importCases, ...extra });
    const found = discoverRoutes(join(siteRoot, "src", "pages"), siteRoot).routes;
    const session = openSession(join(siteRoot, "tsconfig.json"));
    const graph = createServerGraph({ ...config("split"), esbuildPlugins: [...esbuildPlugins] }, found, session, siteRoot);
    try {
      const built = await graph.rebuild();
      assert.deepEqual(built.diagnostics, []);
      return built.modules.get("src/pages/index.tsx")?.imports;
    } finally {
      await graph.close();
      session.close();
    }
  };

  test("imports are recorded as the files esbuild bundles, in source order, with and without a site plugin", async () => {
    assert.deepEqual(await recorded("imports", {}, []), importedLibs);
    assert.deepEqual(await recorded("imports-plugin", {}, [{ name: "idle", setup() {} }]), importedLibs);
  });

  test("a site plugin that redirects a relative import decides the recorded file", async () => {
    const redirect: Plugin = {
      name: "redirect",
      setup(build) {
        build.onResolve({ filter: /\/exact\.ts$/ }, (args) => ({ path: join(args.resolveDir, "../lib/swapped.ts") }));
      },
    };
    const imports = await recorded("imports-redirect", { "src/lib/swapped.ts": 'export const exact = "swapped";\n' }, [redirect]);
    assert.deepEqual(imports?.[0], { kind: "module", file: "src/lib/swapped.ts" });
  });

  test("an import a site plugin does not claim is recorded without esbuild, and what a plugin claims, refuses or changes is followed", async () => {
    const site: Record<string, string> = { "src/lib/swapped.ts": 'export const exact = "swapped";\n' };
    const first = async (name: string, setup: Plugin["setup"]) => (await recorded(name, site, [{ name, setup }]))?.[0];
    const exact = { kind: "module", file: "src/lib/exact.ts" };
    assert.deepEqual(await first("imports-pass", (build) => build.onResolve({ filter: /.*/ }, () => null)), exact);
    assert.deepEqual(await first("imports-warned", (build) => build.onResolve({ filter: /exact/ }, () => ({ warnings: [{ text: "seen" }] }))), exact);
    assert.deepEqual(await first("imports-other-namespace", (build) => build.onResolve({ filter: /exact/, namespace: "other" }, () => ({ path: "x", namespace: "other" }))), exact);
    const swapped = { kind: "module", file: "src/lib/swapped.ts" };
    const toSwapped = (args: OnResolveArgs) => ({ path: join(args.resolveDir, "../lib/swapped.ts") });
    const followed = (name: string, answer: object | undefined) =>
      first(name, (build) => {
        build.onResolve({ filter: /exact/ }, () => answer);
        build.onResolve({ filter: /exact/ }, toSwapped);
      });
    assert.deepEqual(await followed("imports-empty-answer", {}), exact);
    assert.deepEqual(await followed("imports-no-answer", undefined), swapped);
    assert.deepEqual(await first("imports-any-namespace", (build) => build.onResolve({ filter: /exact/, namespace: "" }, toSwapped)), swapped);
    const swap: Plugin["setup"] = async (build) => {
      await Promise.resolve();
      build.onResolve({ filter: /exact/ }, async (args) => {
        if (args.pluginData === "asked") return undefined;
        const { path } = await build.resolve("../lib/swapped.ts", { kind: args.kind, importer: args.importer, resolveDir: args.resolveDir, pluginData: "asked" });
        return { path };
      });
    };
    assert.deepEqual(await first("imports-nested", swap), swapped);
  });

  test("resolvers that change esbuild's own options leave every import to esbuild", async () => {
    const resolvers = createSiteResolve([{ name: "extensions", setup: (build) => void Object.assign(build.initialOptions, { resolveExtensions: [".ts", ".tsx"] }) }]);
    assert.equal(resolvers.standard(), true);
    await esbuild({ stdin: { contents: "" }, write: false, plugins: [...resolvers.plugins] });
    assert.equal(resolvers.standard(), false);
  });

  test("a relative import that names its file is found without esbuild, and any other is left to it", () => {
    const root = writeSite("output-direct", { ...importCases, "src/lib/both.ts": 'export const both = "ts";\n', "src/lib/panel.tsx": "", "src/lib/plain.js": "", "src/lib/plain.ts": "" });
    sites.push("output-direct");
    const importer = join(root, "src", "pages", "index.tsx");
    const lib = (file: string) => join(root, "src", "lib", file);
    assert.equal(siblingFile("../lib/exact.ts", importer), lib("exact.ts"));
    assert.equal(siblingFile("../lib/exact", importer), lib("exact.ts"));
    assert.equal(siblingFile("../lib/both", importer), lib("both.tsx"));
    assert.equal(siblingFile("../lib/both.js", importer), lib("both.ts"));
    assert.equal(siblingFile("../lib/panel.jsx", importer), lib("panel.tsx"));
    assert.equal(siblingFile("../lib/plain.js", importer), lib("plain.js"));
    if (process.platform === "win32") {
      const lower = (path: string): string => `${path.charAt(0).toLowerCase()}${path.slice(1)}`;
      assert.equal(siblingFile("../lib/exact.ts", lower(importer)), lower(lib("exact.ts")));
    }
    for (const specifier of ["../lib/folder", "../lib/missing.js", "../lib/EXACT.ts", "../lib/missing", "#lib/aliased", "exact.ts", "..", "../lib/"]) {
      assert.equal(siblingFile(specifier, importer), undefined, specifier);
    }
  });

  test("a file found is kept until files come, go or change, and never kept where the watcher does not look", (t) => {
    const root = writeSite("output-siblings", { "src/a.tsx": "", "src/b.ts": "", ".made/c.ts": "", "dist/e.ts": "", "node_modules/d/d.ts": "" });
    sites.push("output-siblings");
    const importer = join(root, "src", "a.tsx");
    const siblings = createSiblingCache((file) => !ignored(root, "dist", file));
    const asked = t.mock.method(realpathSync, "native");
    const lookups = (specifier: string): number => {
      const before = asked.mock.callCount();
      siblings.find(specifier, importer);
      return asked.mock.callCount() - before;
    };
    assert.deepEqual([lookups("./b"), lookups("./b")], [1, 0]);
    siblings.invalidate([importer]);
    assert.equal(lookups("./b"), 0);
    siblings.invalidate([join(root, "src", "b.ts")]);
    assert.deepEqual([lookups("./b"), lookups("./b")], [1, 0]);
    writeFileSync(join(root, "src", "b.tsx"), "");
    siblings.clear();
    assert.equal(siblings.find("./b", importer), join(root, "src", "b.tsx"));
    for (const specifier of ["../.made/c.ts", "../node_modules/d/d.ts", "../dist/e.ts"]) assert.deepEqual([lookups(specifier), lookups(specifier)], [1, 1], specifier);
  });

  test("a site whose relative imports name their files never asks esbuild to resolve one", async () => {
    const root = writeSite("output-no-resolve", files);
    sites.push("output-no-resolve");
    const session = openSession(join(root, "tsconfig.json"));
    const asked: string[] = [];
    const run = async (sitePlugins: readonly Plugin[]): Promise<string[]> => {
      asked.length = 0;
      const siteResolve = createSiteResolve(sitePlugins);
      const stato = statoPlugin({
        mode: "server",
        root,
        srcDir: join(root, "src"),
        routes: [],
        rootLayout: undefined,
        session,
        queries: createQueries(session),
        base: "/",
        assetsDir: "_stato",
        siteResolve,
        record: { modules: new Map(), codes: new Map(), ranges: new Map(), assets: new Map(), behaviours: new Set(), diagnostics: [] },
        models: new Map(),
        ids: new Map(),
      });
      const counted: Plugin = {
        name: "counted",
        setup(build) {
          const resolve: typeof build.resolve = (path, options) => {
            asked.push(path);
            return build.resolve(path, options);
          };
          return stato.setup({ ...build, resolve });
        },
      };
      const entryPoints = [join(root, "src/pages/_layout.tsx")];
      await esbuild({ entryPoints, bundle: true, write: false, format: "esm", packages: "external", plugins: [counted, ...siteResolve.plugins] });
      return [...asked];
    };
    try {
      assert.deepEqual(await run([]), []);
      const idle: Plugin = { name: "idle", setup: (build) => build.onResolve({ filter: /.*/ }, () => undefined) };
      assert.deepEqual(await run([idle]), []);
      const extensions: Plugin = { name: "extensions", setup: (build) => void Object.assign(build.initialOptions, { resolveExtensions: [".tsx", ".ts"] }) };
      assert.deepEqual(await run([extensions]), ["../components/Nav.tsx"]);
    } finally {
      session.close();
    }
  });

  test("a relative import through a linked folder is left to esbuild, which records the real path", () => {
    const root = writeSite("output-linked", importCases);
    sites.push("output-linked");
    symlinkSync(join(root, "src", "lib"), join(root, "src", "linked"), "junction");
    assert.equal(siblingFile("../linked/exact.ts", join(root, "src", "pages", "index.tsx")), undefined);
  });
});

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

describe('css: "split" with CSS that layouts and components share', () => {
  const css = (...files: string[]) => files.map((file) => ({ kind: "css" as const, file }));
  const module = (file: string) => ({ kind: "module" as const, file });
  const modules: ModuleRecords = new Map([
    ["src/pages/_layout.tsx", { component: true, imports: [module("src/components/Nav.tsx"), ...css("src/pages/base.css")] }],
    ["src/pages/blog/_layout.tsx", { component: true, imports: css("src/pages/blog/shared.css", "src/pages/blog/blog.css") }],
    ["src/pages/index.tsx", { component: true, imports: [module("src/components/Card.tsx")] }],
    ["src/pages/blog/post.tsx", { component: true, imports: [module("src/components/Card.tsx")] }],
    ["src/components/Nav.tsx", { component: true, imports: css("src/components/nav.css") }],
    ["src/components/Card.tsx", { component: true, imports: css("src/pages/blog/shared.css", "src/components/card.css") }],
  ]);
  const page = (file: string, layouts: string[]): Route => ({ kind: "page", pattern: "/", file, layouts, params: [] });
  const index = page("src/pages/index.tsx", ["src/pages/_layout.tsx"]);
  const post = page("src/pages/blog/post.tsx", ["src/pages/_layout.tsx", "src/pages/blog/_layout.tsx"]);
  const plan = planCss(modules, [index, post], "src/pages/_layout.tsx", "split");

  test("a CSS file the layout chain links is left out of the component stylesheets on that page", () => {
    const linked = plan.entriesFor(post, ["src/components/Card.tsx"]);
    assert.deepEqual(linked, [
      ["src/pages/base.css", "src/pages/blog/shared.css", "src/pages/blog/blog.css"],
      ["src/components/card.css"],
    ]);
    assert.deepEqual(plan.entriesFor(index, ["src/components/Card.tsx"]), [
      ["src/pages/base.css"],
      ["src/pages/blog/shared.css", "src/components/card.css"],
    ]);
  });

  test("every list a page links is an entry of the CSS build", () => {
    const entries = new Set(plan.entries.map((list) => list.join("\n")));
    for (const route of [index, post]) {
      for (const list of plan.entriesFor(route, ["src/components/Card.tsx", "src/components/Nav.tsx"])) {
        assert.ok(entries.has(list.join("\n")), list.join(", "));
      }
    }
  });

  test("the layout chain's stylesheet comes first, even when a component's CSS is earlier in the site-wide order", () => {
    const early: ModuleRecords = new Map([
      ["src/pages/_layout.tsx", { component: true, imports: [module("src/components/Nav.tsx")] }],
      ["src/pages/blog/_layout.tsx", { component: true, imports: css("src/pages/blog/blog.css") }],
      ["src/pages/blog/post.tsx", { component: true, imports: [] }],
      ["src/components/Nav.tsx", { component: true, imports: css("src/components/nav.css") }],
    ]);
    const nested = planCss(early, [post], "src/pages/_layout.tsx", "split");
    assert.deepEqual(nested.order, ["src/components/nav.css", "src/pages/blog/blog.css"]);
    assert.deepEqual(nested.entriesFor(post, ["src/components/Nav.tsx"]), [
      ["src/pages/blog/blog.css"],
      ["src/components/nav.css"],
    ]);
  });
});

const finishedName = "output-finished";

const finishedFiles: Readonly<Record<string, string>> = {
  "stato.config.ts": 'export default { site: "https://example.com" };\n',
  "tsconfig.json": tsconfig,
  "public/favicon.svg": '<svg xmlns="http://www.w3.org/2000/svg"/>\n',
  "src/pages/site.css": "body { margin: 0; }\n",
  "src/pages/_layout.tsx": [
    'import { Head } from "statosphere";',
    'import "./site.css";',
    "",
    "export default function Layout({ children }: { children: unknown }) {",
    "  return (",
    '    <html lang="en">',
    "      <head>",
    '        <meta charset="utf-8" />',
    '        <meta name="viewport" content="width=device-width" />',
    '        <link rel="icon" href="/favicon.svg" />',
    "      </head>",
    "      <body>",
    '        <Head><meta name="generator" content="stato" /></Head>',
    "        {children}",
    "      </body>",
    "    </html>",
    "  );",
    "}",
    "",
  ].join("\n"),
  "src/pages/index.tsx": [
    'import { Head } from "statosphere";',
    "",
    "export default function Index() {",
    "  return <main><Head><title>Home</title></Head><h1>Home</h1></main>;",
    "}",
    "",
  ].join("\n"),
  "src/pages/about.tsx": "export default function About() {\n  return <main>About</main>;\n}\n",
  "src/pages/404.tsx": "export default function Missing() {\n  return <main>Not found</main>;\n}\n",
  "src/pages/sitemap.xml.ts": 'export default function sitemap() {\n  return "<urlset/>";\n}\n',
};

const shapesName = "output-css-shapes";

const shapesFiles: Readonly<Record<string, string>> = {
  "stato.config.ts": 'export default { site: "https://example.com" };\n',
  "tsconfig.json": tsconfig,
  "src/pages/site.css": rule("site"),
  "src/pages/_layout.tsx": [
    'import "./site.css";',
    "",
    "export default function Layout({ children }: { children: unknown }) {",
    "  return <html><head></head><body>{children}</body></html>;",
    "}",
    "",
  ].join("\n"),
  "src/pages/blog/blog.css": "/* blog */\n",
  "src/pages/blog/_layout.tsx": [
    'import "./blog.css";',
    "",
    "export default function Blog({ children }: { children: unknown }) {",
    "  return <section>{children}</section>;",
    "}",
    "",
  ].join("\n"),
  "src/pages/blog/x.tsx": "export default function X() {\n  return <main>X</main>;\n}\n",
  "src/pages/index.tsx": "export default function Index() {\n  return <main>Home</main>;\n}\n",
  "src/pages/cards.tsx": [
    'import { One } from "../components/one/One.tsx";',
    'import { Two } from "../components/two/Two.tsx";',
    "",
    "export default function Cards() {",
    "  return <main><One /><Two /></main>;",
    "}",
    "",
  ].join("\n"),
  "src/pages/one.tsx":
    'import { One } from "../components/one/One.tsx";\n\nexport default function OnePage() {\n  return <main><One /></main>;\n}\n',
  "src/pages/two.tsx":
    'import { Two } from "../components/two/Two.tsx";\n\nexport default function TwoPage() {\n  return <main><Two /></main>;\n}\n',
  "src/pages/page.css": rule("page"),
  "src/pages/variable.tsx": [
    'import "./page.css";',
    "",
    "export default function Variable() {",
    "  const body = <main>Variable</main>;",
    "  return body;",
    "}",
    "",
  ].join("\n"),
  "src/components/one/card.css": rule("card"),
  "src/components/one/One.tsx": 'import "./card.css";\n\nexport function One() {\n  return <b>One</b>;\n}\n',
  "src/components/two/card.css": rule("card"),
  "src/components/two/Two.tsx": 'import "./card.css";\n\nexport function Two() {\n  return <i>Two</i>;\n}\n',
  "src/pages/shapes.tsx": [
    'import { Maybe } from "../components/Maybe.tsx";',
    'import { Wrapped } from "../components/Wrapped.tsx";',
    'import { List } from "../components/List.tsx";',
    "",
    "export default function Shapes() {",
    '  return <main><Maybe ok={true} /><Wrapped /><List items={["a"]} /></main>;',
    "}",
    "",
  ].join("\n"),
  "src/components/maybe.css": rule("maybe"),
  "src/components/Maybe.tsx": [
    'import "./maybe.css";',
    "",
    "export function Maybe({ ok }: { ok: boolean }) {",
    "  return ok && <p>Maybe</p>;",
    "}",
    "",
  ].join("\n"),
  "src/components/wrapped.css": rule("wrapped"),
  "src/components/Wrapped.tsx": [
    'import "./wrapped.css";',
    "",
    "export function Wrapped() {",
    "  const body = <p>Wrapped</p>;",
    "  return body;",
    "}",
    "",
  ].join("\n"),
  "src/components/list.css": rule("list"),
  "src/components/List.tsx": [
    'import "./list.css";',
    "",
    "export function List({ items }: { items: string[] }) {",
    "  return items.map((item) => <p>{item}</p>);",
    "}",
    "",
  ].join("\n"),
};

describe("stylesheets that bundle to the same bytes, and components whose return is not literally JSX", () => {
  let siteRoot = "";
  let result: BuildResult;

  before(async () => {
    siteRoot = writeSite(shapesName, shapesFiles);
    result = await build({ root: siteRoot, workers: 1 });
  });

  after(() => removeSite(shapesName));

  const linked = (file: string): string[] => {
    const html = readFileSync(join(siteRoot, "dist", file), "utf8");
    return [...html.matchAll(/<link rel="stylesheet" href="\/([^"]+)">/g)].map((m) => m[1] as string);
  };

  const rulesOf = (files: readonly string[]): string[] =>
    files.flatMap((file) =>
      [...readFileSync(join(siteRoot, "dist", file), "utf8").matchAll(/\.([a-z]+)\{/g)].map((m) => m[1] as string),
    );

  test("the build succeeds", () => {
    assert.deepEqual(result.diagnostics, []);
    assert.equal(result.ok, true);
  });

  test("a layout chain whose own CSS adds no bytes links the same stylesheet as the root layout's chain", () => {
    const home = linked("index.html");
    assert.equal(home.length, 1);
    assert.deepEqual(linked("blog/x/index.html"), home);
    assert.deepEqual(rulesOf(home), ["site"]);
  });

  test("two component modules importing byte-identical CSS both get that stylesheet", () => {
    const one = linked("one/index.html");
    assert.deepEqual(rulesOf(one), ["site", "card"]);
    assert.deepEqual(linked("two/index.html"), one);
    assert.deepEqual(linked("cards/index.html"), one);
  });

  test("the CSS of a component whose return is not literally JSX is linked", () => {
    assert.deepEqual(rulesOf(linked("shapes/index.html")).sort(), ["list", "maybe", "site", "wrapped"]);
    assert.deepEqual(rulesOf(linked("variable/index.html")), ["site", "page"]);
  });
});

function htmlFiles(dir: string, prefix = ""): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? htmlFiles(join(dir, entry.name), `${prefix}${entry.name}/`)
      : entry.name.endsWith(".html")
        ? [`${prefix}${entry.name}`]
        : [],
  );
}

describe("finished pages and the report", () => {
  let siteRoot = "";
  let result: BuildResult;

  before(async () => {
    siteRoot = writeSite(finishedName, finishedFiles);
    result = await build({ root: siteRoot, workers: 2 });
  });

  after(() => removeSite(finishedName));

  test("the build succeeds", () => {
    assert.deepEqual(result.diagnostics, []);
    assert.equal(result.ok, true);
  });

  test("each page starts with <!doctype html>", () => {
    const pages = htmlFiles(join(siteRoot, "dist")).sort();
    assert.deepEqual(pages, ["404.html", "about/index.html", "index.html"]);
    for (const file of pages) {
      assert.ok(readFileSync(join(siteRoot, "dist", file), "utf8").startsWith("<!doctype html><html"), file);
    }
  });

  test("the injected tags follow the charset and viewport tags and come before the rest of the author's head, hoisted head content first", () => {
    const html = readFileSync(join(siteRoot, "dist", "index.html"), "utf8");
    assert.match(
      html,
      new RegExp(
        [
          '^<!doctype html><html lang="en"><head>',
          '<meta charset="utf-8"><meta name="viewport" content="width=device-width">',
          '<meta http-equiv="Content-Security-Policy" content="[^"]+">',
          '<meta name="generator" content="stato"><title>Home</title>',
          '<link rel="stylesheet" href="/_stato/site-[A-Z0-9]{8}\\.css">',
          '<link rel="icon" href="/favicon.svg"></head><body>',
        ].join(""),
      ),
    );
  });

  test("the report gives each page's HTML bytes and 0 script bytes, in route order", () => {
    const sizeOf = (file: string): number => statSync(join(siteRoot, "dist", file)).size;
    const gzipOf = (file: string): number => gzipSync(readFileSync(join(siteRoot, "dist", file)), { level: 9 }).byteLength;
    const page = (url: string, file: string) => ({
      url,
      file,
      htmlBytes: sizeOf(file),
      htmlGzipBytes: gzipOf(file),
      scriptBytes: 0,
      scriptGzipBytes: 0,
      chunks: [],
      captures: [],
      captureGzipBytes: 0,
    });
    assert.deepEqual(result.report, {
      pages: [page("/404.html", "404.html"), page("/about/", "about/index.html"), page("/", "index.html")],
      budgets: {
        component: { limit: 2048, largest: 0, at: null },
        pageJs: { limit: 15360, largest: 0, at: null },
        pageHtml: { limit: 153600, largest: gzipOf("index.html"), at: "/" },
        captures: { limit: 20480, largest: 0, at: null },
      },
    });
  });

  test("the text report has one line per static page, then the budgets", () => {
    const lines = textReport(result.report).split("\n");
    assert.equal(lines.length, 4);
    assert.match(lines[3] ?? "", /^budgets, largest with gzip: component 0 of 2048 B, pageJs 0 of 15360 B, pageHtml \d+ of 153600 B \(\/\), captures 0 of 20480 B$/);
    for (const [index, page] of result.report.pages.entries()) {
      const escaped = page.file.replaceAll(".", "\\.");
      assert.match(lines[index] ?? "", new RegExp(`^${escaped}\\s+${page.htmlBytes} B HTML\\s+0 B script$`));
    }
  });

  test("the JSON report is the document of SPEC 17.7", () => {
    assert.deepEqual(JSON.parse(jsonReport(result.report)), {
      pages: result.report.pages.map((page) => ({
        url: page.url,
        file: page.file,
        htmlBytes: page.htmlBytes,
        htmlGzipBytes: page.htmlGzipBytes,
        scriptBytes: 0,
        scriptGzipBytes: 0,
        chunks: [],
        captures: [],
        captureGzipBytes: 0,
      })),
      budgets: result.report.budgets,
    });
  });
});

describe("the page entry, preloads and script bytes", () => {
  const name = "output-live";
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
  const component = (component: string, step: number): string =>
    [
      'import { twice } from "../lib/twice.ts";',
      "",
      `export function ${component}() {`,
      "  let count = $state(0);",
      `  return <button onClick={() => (count = twice(count + ${step}))}>{count}</button>;`,
      "}",
      "",
    ].join("\n");
  let siteRoot = "";
  let result: BuildResult;

  before(async () => {
    siteRoot = writeSite(name, {
      "tsconfig.json": liveTsconfig,
      "stato.config.ts": 'export default { site: "https://example.com" };\n',
      "src/pages/_layout.tsx": [
        'import "./site.css";',
        "",
        "export default function Layout({ children }: { children: unknown }) {",
        '  return <html><head><meta charset="utf-8" /></head><body>{children}</body></html>;',
        "}",
        "",
      ].join("\n"),
      "src/pages/site.css": "body { margin: 0; }\n",
      "src/pages/index.tsx": [
        'import { Ones } from "../components/ones.tsx";',
        'import { Twos } from "../components/twos.tsx";',
        "",
        "export default function Index() {",
        "  return <main><Twos /><Ones /></main>;",
        "}",
        "",
      ].join("\n"),
      "src/components/ones.tsx": component("Ones", 1),
      "src/components/twos.tsx": component("Twos", 2),
      "src/lib/twice.ts": "export const twice = (n: number): number => n * 2;\n",
    });
    result = await build({ root: siteRoot, workers: 2 });
  });

  after(() => removeSite(name));

  test("the head holds the stylesheets, then one modulepreload per shared chunk, then the entry", () => {
    assert.deepEqual(result.diagnostics, []);
    const html = readFileSync(join(siteRoot, "dist", "index.html"), "utf8");
    assert.match(
      html,
      new RegExp(
        [
          '<head><meta charset="utf-8">',
          '<meta http-equiv="Content-Security-Policy" content="[^"]+">',
          '<link rel="stylesheet" href="/_stato/site-[A-Z0-9]{8}\\.css">',
          '<link rel="modulepreload" href="/_stato/chunk-[A-Z0-9]{8}\\.js">',
          '<script type="module">import a from"/_stato/(ones|twos)-[A-Z0-9]{8}\\.js";import b from"/_stato/(ones|twos)-[A-Z0-9]{8}\\.js";',
          "const M=\\{[a-z]{4}:a,[a-z]{4}:b\\};",
          'for\\(const r of document\\.querySelectorAll\\("\\[data-c\\]"\\)\\)try\\{M\\[r\\.dataset\\.c\\]\\(r\\);r\\.dataset\\.enhanced=""\\}catch\\(e\\)\\{reportError\\(e\\)\\}',
          "</script></head>",
        ].join(""),
      ),
    );
  });

  test("a page with a stylesheet and an entry ends with a script that waits for the stylesheet, and its policy allows it", () => {
    const html = readFileSync(join(siteRoot, "dist", "index.html"), "utf8");
    const wait = "document.currentScript.remove()";
    assert.ok(html.endsWith(`</main><script>${wait}</script></body></html>`), html.slice(-200));
    assert.ok(html.includes(`'sha256-${createHash("sha256").update(wait).digest("base64")}'`));
  });

  test("the script that waits stands last in the body, and only where there is something to wait for", () => {
    const usage = { ...finish(createContext({ site: "https://example.com", base: "/", urls: "directory", assetsDir: "_stato", routes: [] }), "").usage, inline: { scripts: [], styles: [] } };
    const pageWith = (stylesheets: string[], entry: Entry | undefined, head = "", end = "</body></html>", hoisted = ""): string => {
      const page = finalisePage(`<html><head>${headToken}${head}</head><body><p title="</body>">x</p>${end}`, { ...usage, head: hoisted }, { stylesheets, layout: "l", file: "f", expectedLayout: "l", preloads: [], entry });
      assert.ok(page.ok);
      return page.html;
    };
    const waits = '<p title="</body>">x</p><script>document.currentScript.remove()</script></body></html>';
    assert.ok(pageWith(["/a.css"], "entry").endsWith(waits));
    assert.ok(pageWith(["/a.css"], { src: "/@stato/entry", waits: true }).endsWith(waits));
    for (const [stylesheets, entry] of [[[], "entry"], [["/a.css"], undefined], [["/a.css"], { src: "/e.js" }], [["/a.css"], { classic: "x" }]] as [string[], Entry | undefined][]) {
      assert.doesNotMatch(pageWith(stylesheets, entry), /currentScript/);
    }
    const own = '<link href="/own.css" rel="preload StyleSheet">';
    assert.ok(pageWith([], "entry", own).endsWith(waits));
    assert.ok(pageWith([], "entry", "", "</body></html>", own).endsWith(waits));
    assert.ok(pageWith([], "entry", `<!--${own}--><link title="a > b" rel="stylesheet" href="/own.css">`).endsWith(waits));
    for (const head of ['<link rel="alternate stylesheet" href="/a.css">', '<link rel="preload" as="style" href="/a.css">', `<noscript>${own}</noscript>`, `<template>${own}</template>`, `<!--${own}-->`, `<meta content='${own}'>`, '<style>@import "/a.css";</style>', `<script>"${own.replaceAll('"', "'")}"</script>`]) {
      assert.doesNotMatch(pageWith([], "entry", head), /currentScript/, head);
    }
    assert.doesNotMatch(pageWith([], undefined, own), /currentScript/);
    assert.ok(pageWith(["/a.css"], "entry", "", "").replace('title="</body>"', "").endsWith("x</p><script>document.currentScript.remove()</script>"));
  });

  test("scriptBytes is the entry plus the chunks the page loads, and the report lists those chunks", () => {
    const html = readFileSync(join(siteRoot, "dist", "index.html"), "utf8");
    const entry = /<script type="module">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? "";
    const page = result.report.pages.find((p) => p.url === "/");
    assert.ok(page !== undefined);
    assert.equal(page.chunks.length, 3);
    const chunks = page.chunks.map((chunk) => readFileSync(join(siteRoot, "dist", chunk)));
    assert.equal(page.scriptBytes, Buffer.byteLength(entry) + chunks.reduce((sum, bytes) => sum + bytes.byteLength, 0));
    assert.equal(page.scriptGzipBytes, gzipSync(Buffer.concat([Buffer.from(entry), ...chunks]), { level: 9 }).byteLength);
    assert.match(textReport(result.report), new RegExp(`index\\.html\\s+\\d+ B HTML\\s+${page.scriptBytes} B script`));
  });

  const { load } = validateConfig({ site: "https://example.com" });

  test("pageEntry: none for a page with no live component, the fixed template for one, and names in id order for two", () => {
    assert.equal(pageEntry([], new Map(), load), undefined);
    assert.equal(
      pageEntry([{ id: "uhwz", load: "eager" }], new Map([["uhwz", "/_stato/counter-4F1A2B3C.js"]]), load),
      'import a from"/_stato/counter-4F1A2B3C.js";const M={uhwz:a};for(const r of document.querySelectorAll("[data-c]"))try{M[r.dataset.c](r);r.dataset.enhanced=""}catch(e){reportError(e)}',
    );
    assert.equal(
      pageEntry(
        [
          { id: "zzzz", load: "eager" },
          { id: "dyur", load: "eager" },
        ],
        new Map([
          ["dyur", "/_stato/tabs-1.js"],
          ["zzzz", "/a</script>/z.js"],
        ]),
        load,
      ),
      'import a from"/_stato/tabs-1.js";import b from"/a\\u003c/script>/z.js";const M={dyur:a,zzzz:b};for(const r of document.querySelectorAll("[data-c]"))try{M[r.dataset.c](r);r.dataset.enhanced=""}catch(e){reportError(e)}',
    );
  });

  const attach = 'A=(f,r)=>{try{f(r);r.dataset.enhanced=""}catch(e){reportError(e)}},';
  const query = "Q=(s,f)=>document.querySelectorAll(s).forEach(f);";
  const chunks = new Map(
    ["counter", "ambient_video", "tabs", "carousel_client", "tooltip"].map((name, index) => [`aaa${index}`, `/_stato/${name}-4F1A2B3C.js`]),
  );
  const blocks = {
    visible: /^Q\("\[data-l\^=v\]",r=>new IntersectionObserver\(.*rootMargin:"200px"[^;]*;$/,
    idle: /^Q\("\[data-l\^=id\]",.*requestIdleCallback.*setTimeout\(f,2000\)[^;]*,\{timeout:2000\}\)\);$/,
    interact: /^Q\("\[data-l\^=in\]",.*"pointerenter","focusin","touchstart".*;$/,
    media: /^Q\("\[data-l\^=m\]",.*matchMedia\(r\.dataset\.l\.slice\(6\)\).*;$/,
  };

  test("pageEntry writes one dynamic import and only the block of the strategy present", () => {
    for (const [name, block] of Object.entries(blocks)) {
      const entry = pageEntry([{ id: "aaa0", load: name }], chunks, load) ?? "";
      const start = `const L={aaa0:"/_stato/counter-4F1A2B3C.js"},${attach}F=async r=>A((await import(L[r.dataset.c])).default,r),${query}`;
      assert.ok(entry.startsWith(start), entry);
      assert.match(entry.slice(start.length), block);
      transformSync(entry, { format: "esm" });
      const marks = { visible: "IntersectionObserver", idle: "requestIdleCallback", interact: "pointerenter", media: "matchMedia" };
      for (const [other, mark] of Object.entries(marks)) assert.equal(entry.includes(mark), other === name, `${mark} in the entry of ${name}`);
    }
  });

  test("pageEntry with every strategy attaches the eager roots first, then writes the blocks in a fixed order", () => {
    const names = ["eager", "visible", "idle", "interact", "media"];
    const all = pageEntry(names.map((name, index) => ({ id: `aaa${index}`, load: name })).reverse(), chunks, load) ?? "";
    transformSync(all, { format: "esm" });
    assert.ok(all.startsWith('import a from"/_stato/counter-4F1A2B3C.js";const M={aaa0:a},L={aaa1:'));
    assert.ok(all.includes('Q("[data-c]:not([data-l])",r=>A(M[r.dataset.c],r));'));
    const places = ["^=v]", "^=id]", "^=in]", "^=m]"].map((text) => all.indexOf(text));
    assert.ok(places[0] !== -1 && places.join() === [...places].sort((a, b) => a - b).join(), places.join());
  });

  test("pageEntry imports a component used eagerly and lazily once, statically", () => {
    const entry = pageEntry([{ id: "aaa0", load: "eager" }, { id: "aaa0", load: "idle" }, { id: "aaa0", load: "visible" }], chunks, load) ?? "";
    assert.equal(entry.split("/_stato/counter-4F1A2B3C.js").length, 2);
    assert.ok(entry.includes("F=async r=>A(M[r.dataset.c],r)"));
    assert.ok(!entry.includes("import("));
    const mixed = pageEntry([{ id: "aaa0", load: "eager" }, { id: "aaa0", load: "idle" }, { id: "aaa1", load: "idle" }], chunks, load) ?? "";
    assert.ok(mixed.includes('L={aaa1:"/_stato/ambient_video-4F1A2B3C.js"},'));
    assert.ok(mixed.includes("A(M[r.dataset.c]||(await import(L[r.dataset.c])).default,r)"));
  });

  test("pageEntry looks for roots again only on a page whose branches hold one", () => {
    const eager = [{ id: "aaa0", load: "eager" }];
    const lazy = ["eager", "visible", "idle", "interact", "media"].map((name, index) => ({ id: `aaa${index}`, load: name }));
    for (const uses of [eager, lazy]) {
      const plain = pageEntry(uses, chunks, load) ?? "";
      const watching = pageEntry(uses, chunks, load, { branches: true }) ?? "";
      transformSync(watching, { format: "esm" });
      assert.equal(pageEntry(uses, chunks, load, { branches: false }), plain);
      assert.ok(!plain.includes("MutationObserver"));
      assert.ok(watching.endsWith("new MutationObserver(G).observe(document,{childList:true,subtree:true});G()"), watching);
    }
  });

  test("pageEntry has another form only on a page where a behaviour is on the root of a component", () => {
    const names = ["eager", "visible", "idle", "interact", "media"];
    for (const uses of [names, ["eager"], ["idle"], ["visible", "media"]]) {
      const components = uses.map((name, index) => ({ id: `aaa${index}`, load: name }));
      for (const branches of [true, false]) {
        const entry = pageEntry(components, chunks, load, { branches, shared: true }) ?? "";
        transformSync(entry, { format: "esm" });
        assert.ok(entry.includes("[data-u]"), entry);
        const marks = { visible: "IntersectionObserver", idle: "requestIdleCallback", interact: "pointerenter", media: "matchMedia" };
        for (const [name, mark] of Object.entries(marks)) assert.equal(entry.includes(mark), uses.includes(name), `${mark} in ${uses.join()}`);
        assert.equal(pageEntry(components, chunks, load, { branches, shared: false }), pageEntry(components, chunks, load, { branches }));
      }
    }
  });

  test("pageEntry keeps its own names apart from those of many imports, and escapes every URL and the margin", () => {
    const many = Array.from({ length: 60 }, (_, index) => `b${String(index).padStart(3, "0")}`);
    const urls = new Map(many.map((id) => [id, `/a</script>/${id}.js`]));
    const uses = many.flatMap((id) => ["eager", "visible", "idle", "interact", "media"].map((name) => ({ id, load: name })));
    const entry = pageEntry([...uses, { id: "lazy", load: "idle" }], new Map([...urls, ["lazy", "/a</script>/l.js"]]), { ...load, visibleMargin: "0px" }) ?? "";
    transformSync(entry, { format: "esm" });
    assert.ok(!entry.includes("</script"));
    assert.ok(entry.includes('rootMargin:"0px"'));
  });
});
