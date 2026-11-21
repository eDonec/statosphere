import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import type { Plugin } from "esbuild";
import { createServerGraph, type ServerBuild } from "../src/build/server-graph.ts";
import { openSession, type Session } from "../src/compiler/ts/session.ts";
import type { ResolvedConfig } from "../src/config/define.ts";
import { validateConfig } from "../src/config/validate.ts";
import { discoverRoutes } from "../src/router/discover.ts";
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
}

function open(name: string, extra?: Readonly<Record<string, string>>, config?: Partial<ResolvedConfig>): Opened {
  const full = `build-${name}`;
  sites.push(full);
  const root = writeSite(full, { ...files, ...extra });
  const resolved = { ...validateConfig({ site: "https://example.com" }), ...config };
  const { routes } = discoverRoutes(join(root, "src", "pages"), root);
  const session = openSession(join(root, "tsconfig.json"));
  const graph = createServerGraph(resolved, routes, session, root);
  return { root, session, graph, cache: join(root, "node_modules", ".cache", "statosphere") };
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
