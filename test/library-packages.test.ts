import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { after, describe, test } from "node:test";
import { main } from "../src/cli/main.ts";
import { createDevSite, type DevSite } from "../src/dev/site.ts";
import { repoRoot } from "./helpers/site.ts";

type Files = Readonly<Record<string, string>>;

const compilerOptions = { jsx: "preserve", jsxImportSource: "statosphere", types: ["statosphere"], module: "esnext", moduleResolution: "bundler", strict: true };
const layout = 'import type { LayoutProps } from "statosphere";\nexport default function Layout({ children }: LayoutProps) {\n  return <html lang="en"><head><title>x</title></head><body>{children}</body></html>;\n}\n';

const js = (name: string, version: string, code: string, types: string): Files => ({
  [`${name}@${version}/package.json`]: JSON.stringify({ name, version, type: "module", exports: { types: "./index.d.ts", default: "./index.js" } }),
  [`${name}@${version}/index.js`]: code,
  [`${name}@${version}/index.d.ts`]: types,
});

const words = (version: string): Files => js("words", version, `export const words = (...all) => all.join(" ") + " ${version}";\n`, "export declare const words: (...all: string[]) => string;\n");

const store: Files = {
  ...words("1.0.0"),
  ...words("2.0.0"),
  ...js("token", "1.0.0", "export const token = {};\n", "export declare const token: object;\n"),
  "dual@1.0.0/package.json": JSON.stringify({ name: "dual", exports: { types: "./index.d.ts", import: "./index.mjs", require: "./index.cjs" } }),
  "dual@1.0.0/index.mjs": 'export const form = "esm";\n',
  "dual@1.0.0/index.cjs": 'exports.form = "cjs";\n',
  "dual@1.0.0/index.d.ts": "export declare const form: string;\n",
  "common@1.0.0/package.json": JSON.stringify({ name: "common", main: "index.js", types: "index.d.ts" }),
  "common@1.0.0/index.js": 'exports.form = "common";\n',
  "common@1.0.0/index.d.ts": "export declare const form: string;\n",
};

const kit: Files = {
  "package.json": JSON.stringify({ name: "kit", type: "module", statosphere: true, exports: { ".": "./src/index.tsx" }, imports: { "#words": "words" } }),
  "src/index.tsx": 'import { words } from "words";\nexport const Kit = () => <p class={words("a", "b")}>kit</p>;\n',
};

const web: Files = {
  "package.json": '{ "type": "module" }',
  "tsconfig.json": JSON.stringify({ compilerOptions, include: ["src"] }),
  "stato.config.ts": 'export default { site: "https://example.com" };\n',
  "src/pages/_layout.tsx": layout,
  "src/pages/index.tsx": 'import { Kit } from "kit";\nexport default function Page() {\n  return <Kit />;\n}\n',
};

const made = new Set<string>();
after(() => {
  for (const path of made) rmSync(path, { recursive: true, force: true });
});

function writeInto(folder: string, files: Files): void {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, path)), { recursive: true });
    writeFileSync(join(folder, path), text);
  }
}

function link(from: string, to: string): void {
  mkdirSync(dirname(from), { recursive: true });
  symlinkSync(to, from, "junction");
}

interface Layout {
  site?: Files;
  library?: Files;
  // The packages each of the two has, as `name@version` in the store.
  siteHas?: readonly string[];
  libraryHas?: readonly string[];
  // Where the library is: linked from the workspace, or in the store as pnpm installs one from a registry.
  published?: boolean;
}

// What `pnpm install` leaves: every package once in a store, and a link to it beside each file that may import it.
function workspace(name: string, { site = {}, library = {}, siteHas = [], libraryHas = ["words@2.0.0"], published = false }: Layout = {}): { root: string; kitAt: string } {
  const top = join(repoRoot, ".tmp", name);
  rmSync(top, { recursive: true, force: true });
  made.add(join(repoRoot, ".tmp", name.split("/")[0] ?? name));
  const inStore = (id: string): string => join(top, "node_modules/.pnpm", id, "node_modules", id.split("@")[0] ?? id);
  for (const [path, text] of Object.entries(store)) {
    const [id = "", ...rest] = path.split("/");
    writeInto(inStore(id), { [rest.join("/")]: text });
  }
  const root = join(top, "apps/web");
  const kitAt = published ? inStore("kit@1.0.0") : join(top, "packages/kit");
  writeInto(root, { ...web, ...site });
  writeInto(kitAt, { ...kit, ...library });
  link(join(root, "node_modules/kit"), kitAt);
  link(join(root, "node_modules/statosphere"), repoRoot);
  const beside = published ? dirname(kitAt) : join(kitAt, "node_modules");
  link(join(beside, "statosphere"), repoRoot);
  for (const id of siteHas) link(join(root, "node_modules", id.split("@")[0] ?? id), inStore(id));
  for (const id of libraryHas) link(join(beside, id.split("@")[0] ?? id), inStore(id));
  return { root, kitAt };
}

async function run(root: string, command: string): Promise<{ code: number; err: string }> {
  const err: string[] = [];
  const code = await main([command, "--config", join(root, "stato.config.ts")], { out: () => undefined, err: (line) => err.push(line) });
  return { code, err: err.join("\n") };
}

async function built(root: string): Promise<{ html: string; script: string; files: Files }> {
  assert.deepEqual(await run(root, "check"), { code: 0, err: "" });
  const { code, err } = await run(root, "build");
  assert.equal(code, 0, err);
  const out = join(root, "dist");
  const files = Object.fromEntries(readdirSync(out, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name)).sort().map((path) => [path.slice(out.length), readFileSync(path, "utf8")]));
  return { html: readFileSync(join(out, "index.html"), "utf8"), script: Object.entries(files).filter(([path]) => path.endsWith(".js")).map(([, text]) => text).join(), files };
}

async function pageOf(dev: DevSite): Promise<string> {
  const route = dev.build()?.routes.find(({ pattern }) => pattern === "/");
  const page = route && (await dev.render(route, {}));
  return page?.ok === true ? page.page : "";
}

function testOf(root: string): { status: number | null; stdout: string; stderr: string } {
  const { NODE_TEST_CONTEXT: _, ...env } = process.env;
  return spawnSync(process.execPath, ["--import", "statosphere/register", "--test", "src/kit.test.tsx"], { cwd: root, encoding: "utf8", env });
}

describe("a package that a library of the workspace imports", { concurrency: false }, () => {
  for (const published of [false, true]) {
    test(`is found from the library, ${published ? "installed from a registry" : "linked from the workspace"}`, async () => {
      const { html } = await built(workspace(`library-packages-${published}`, { published }).root);
      assert.match(html, /<p class="a b 2\.0\.0">kit<\/p>/);
    });
  }

  test("is another version than the site's in the page and in the browser, and each has its own", async () => {
    const component = (name: string) => `import { words } from "words";\nexport function ${name}() {\n  let n = $state("");\n  return <button title={words("${name}")} onClick={() => (n = words("${name}", n))}>{n}</button>;\n}\n`;
    const { root } = workspace("library-packages-versions", {
      siteHas: ["words@1.0.0"],
      library: { "src/index.tsx": component("Kit") },
      site: { "src/own.tsx": component("Own"), "src/pages/index.tsx": 'import { Kit } from "kit";\nimport { Own } from "../own";\nexport default () => <main><Kit /><Own /></main>;\n' },
    });
    const { html, script } = await built(root);
    assert.match(html, /title="Kit 2\.0\.0"/);
    assert.match(html, /title="Own 1\.0\.0"/);
    assert.match(script, / 2\.0\.0/);
    assert.match(script, / 1\.0\.0/);
  });

  test("is one instance where both have the same", async () => {
    const { root } = workspace("library-packages-one", {
      siteHas: ["token@1.0.0"],
      libraryHas: ["token@1.0.0"],
      library: { "src/index.tsx": 'import { token } from "token";\nexport const same = (other: object): boolean => other === token;\n' },
      site: { "src/pages/index.tsx": 'import { same } from "kit";\nimport { token } from "token";\nexport default () => <p>{same(token) ? "one" : "two"}</p>;\n' },
    });
    assert.match((await built(root)).html, /<p>one<\/p>/);
  });

  test("is the site's own where it is statosphere, whatever copy the library has", async () => {
    const { root, kitAt } = workspace("library-packages-statosphere", {
      libraryHas: [],
      library: { "src/index.tsx": 'import { raw } from "statosphere";\nexport const Kit = () => <div>{raw("<b>bold</b>")}</div>;\n' },
    });
    const copy = join(kitAt, "node_modules/statosphere");
    rmSync(copy);
    cpSync(join(repoRoot, "dist"), join(copy, "dist"), { recursive: true });
    cpSync(join(repoRoot, "src/types"), join(copy, "src/types"), { recursive: true });
    cpSync(join(repoRoot, "package.json"), join(copy, "package.json"));
    assert.match((await built(root)).html, /<div><b>bold<\/b><\/div>/);
  });

  test("is the form for an import, also of CommonJS, behind a name of the library's own and when it is imported later", async () => {
    const { root } = workspace("library-packages-forms", {
      libraryHas: ["dual@1.0.0", "common@1.0.0", "words@2.0.0"],
      library: { "src/index.tsx": 'import { form } from "dual";\nimport { form as other } from "common";\nimport { words } from "#words";\nexport async function Kit() {\n  const later = await import("words");\n  return <p>{form} {other} {words("named")} {later.words("later")}</p>;\n}\n' },
    });
    assert.match((await built(root)).html, /<p>esm common named 2\.0\.0 later 2\.0\.0<\/p>/);
  });

  test("is found from any file outside the site, such as one a path of tsconfig.json leads to", async () => {
    const { root } = workspace("library-packages-paths", {
      library: { "package.json": '{ "name": "kit", "type": "module" }' },
      site: {
        "tsconfig.json": JSON.stringify({ compilerOptions: { ...compilerOptions, paths: { "@kit/*": ["../../packages/kit/src/*"] } }, include: ["src"] }),
        "src/pages/index.tsx": web["src/pages/index.tsx"]?.replace('"kit"', '"@kit/index"') ?? "",
      },
    });
    assert.match((await built(root)).html, /class="a b 2\.0\.0"/);
  });

  const live = 'import { words } from "words";\nexport function Kit() {\n  let n = $state("");\n  return <button title={words("Kit")} onClick={() => (n = words("Kit", n))}>{n}</button>;\n}\n';
  const peer = { siteHas: ["words@1.0.0"], libraryHas: [], library: { "package.json": JSON.stringify({ ...JSON.parse(kit["package.json"] ?? ""), peerDependencies: { words: "*" } }), "src/index.tsx": live } };
  const wordsTest = (version: string): string => `import assert from "node:assert/strict";\nimport { test } from "node:test";\nimport { render } from "statosphere/test";\nimport { Kit } from "kit";\ntest("kit", async () => assert.match((await render(<Kit />)).html, /title="Kit ${version}"/));\n`;

  for (const [what, layouts, version] of [
    ["is found from the site where only the site has it, as a peer", peer, "1.0.0"],
    ["is the library's own where both have one", { ...peer, libraryHas: ["words@2.0.0"] }, "2.0.0"],
  ] as const) {
    test(`${what}, in the page, the browser, dev and a test`, async () => {
      const { root, kitAt } = workspace(`library-packages-peer-${version}`, { ...layouts, site: { "src/kit.test.tsx": wordsTest(version.replaceAll(".", "\\.")) } });
      const { code, err } = await run(root, "build");
      assert.equal(code, 0, err);
      assert.ok(readFileSync(join(root, "dist/index.html"), "utf8").includes(`title="Kit ${version}"`));
      const scripts = readdirSync(join(root, "dist/_stato")).filter((name) => name.endsWith(".js")).map((name) => readFileSync(join(root, "dist/_stato", name), "utf8")).join();
      assert.deepEqual(scripts.match(/\d\.0\.0/g), [version]);

      const dev = createDevSite({ root, cacheDir: join(root, "node_modules/.cache/statosphere-dev/4000"), log: () => undefined });
      try {
        await dev.update({ added: [], changed: [], removed: [] });
        assert.deepEqual(dev.errors(), []);
        assert.ok((await pageOf(dev)).includes(`title="Kit ${version}"`));
        writeFileSync(join(kitAt, "src/index.tsx"), live.replace("<button ", '<button lang="en" '));
        await dev.update({ added: [], changed: [join(kitAt, "src/index.tsx")], removed: [] });
        assert.ok((await pageOf(dev)).includes(`lang="en" title="Kit ${version}"`));
      } finally {
        await dev.close();
      }
      const { status, stdout, stderr } = testOf(root);
      assert.equal(status, 0, stdout + stderr);
    });
  }

  test("is found from the site also as an asset, a stylesheet and the source of another kit", async () => {
    const { root } = workspace("library-packages-peer-kinds", {
      libraryHas: [],
      library: {
        "src/kit.css": '@import "art/more.css";\n',
        "src/index.tsx": '// @ts-nocheck\nimport logo from "art/logo.svg";\nimport "art/art.css";\nimport "./kit.css";\nimport { inner } from "inner";\nexport const Kit = () => <p><img src={logo} alt="" /><b>{inner()}</b></p>;\n',
      },
      site: {
        "src/pages/other.tsx": 'import { inner } from "inner";\nexport default function Page() {\n  return <p>{inner()}</p>;\n}\n',
        "node_modules/art/package.json": '{ "name": "art" }',
        "node_modules/art/logo.svg": "<svg/>",
        "node_modules/art/art.css": ".art { color: red; }\n",
        "node_modules/art/more.css": ".more { color: blue; }\n",
        "node_modules/inner/package.json": '{ "name": "inner", "statosphere": true, "exports": "./inner.ts" }',
        "node_modules/inner/inner.ts": 'export const inner = (): string => "inner";\n',
      },
    });
    const { code, err } = await run(root, "build");
    assert.equal(code, 0, err);
    const html = readFileSync(join(root, "dist/index.html"), "utf8");
    assert.match(html, /<p><img src="\/_stato\/logo-\w+\.svg" alt=""><b>inner<\/b><\/p>/);
    const styles = readdirSync(join(root, "dist/_stato")).filter((name) => name.endsWith(".css")).map((name) => readFileSync(join(root, "dist/_stato", name), "utf8")).join();
    assert.match(styles, /\.art\b.*\.more\b/s);
  });

  for (const [where, has] of [["the library", { libraryHas: ["words@2.0.0"] }], ["the site alone", { libraryHas: [], siteHas: ["words@2.0.0"] }]] as const) {
    test(`reaches client code of the site through a module with a live component, from ${where}`, async () => {
      const library = { "src/index.tsx": 'export { words } from "words";\nexport function Kit() {\n  let n = $state(0);\n  return <button type="button" onClick={() => (n += 1)}>{n}</button>;\n}\n' };
      const site = {
        "src/pages/index.tsx": 'import { Kit, words } from "kit";\nfunction Use() {\n  let text = $state("");\n  return <p title={text} onClick={() => (text = words("a"))}>x<Kit /></p>;\n}\nexport default function Page() {\n  return <Use />;\n}\n',
      };
      const { root } = workspace("library-reexports", { library, site, ...has });
      const { code, err } = await run(root, "build");
      assert.equal(code, 0, err);
      const scripts = readdirSync(join(root, "dist/_stato")).filter((name) => name.endsWith(".js")).map((name) => readFileSync(join(root, "dist/_stato", name), "utf8")).join();
      assert.deepEqual(scripts.match(/\d\.0\.0/g), ["2.0.0"]);
    });
  }

  test("is an error with its place where it is a source package that only the site has and only the library imports", async () => {
    const { root } = workspace("library-packages-peer-source", {
      libraryHas: [],
      library: { "src/index.tsx": '// @ts-nocheck\nimport { inner } from "inner/a";\nexport const Kit = () => <p>{inner()}</p>;\n' },
      site: {
        "node_modules/inner/package.json": '{ "name": "inner", "statosphere": true, "exports": { "./a": "./inner.ts" } }',
        "node_modules/inner/inner.ts": 'export const inner = (): string => "inner";\n',
      },
    });
    const { code, err } = await run(root, "build");
    assert.equal(code, 1);
    assert.match(err, /SS1900 .*packages\/kit\/src\/index\.tsx:2:1/);
    assert.match(err, /The import of `inner\/a`, a source package that is installed for the site and not for this file/);
    assert.match(err, /Install `inner` for the package of this file/);
    assert.doesNotMatch(err, /not part of the project/);
  });

  test("goes by the path aliases of the library, and a plugin of the site sees no mark of the compiler", async () => {
    const paths = { "@/*": ["./none/*", "./src/*"], words: ["./src/words.js"] };
    const { root } = workspace("library-packages-aliases", {
      siteHas: ["words@1.0.0"],
      library: {
        "tsconfig.json": JSON.stringify({ compilerOptions: { ...compilerOptions, paths } }),
        "src/words.js": 'export const words = (...all) => all.join(" ") + " own";\n',
        "src/look.css": '@import "art/more.css";\n.look { color: red; }\n',
        "src/index.tsx": '// @ts-nocheck\nimport { words } from "words";\nimport "@/look.css";\nexport const Kit = () => <p class={words("a")}>kit</p>;\n',
      },
      site: {
        "stato.config.ts": 'export default { site: "https://example.com", esbuildPlugins: [{ name: "spy", setup(build) {\n  build.onResolve({ filter: /^art/ }, ({ pluginData }) => (pluginData === undefined ? undefined : { errors: [{ text: "marked" }] }));\n} }] };\n',
        "node_modules/art/package.json": '{ "name": "art" }',
        "node_modules/art/more.css": ".more { color: blue; }\n",
      },
    });
    const { code, err } = await run(root, "build");
    assert.equal(code, 0, err);
    assert.match(readFileSync(join(root, "dist/index.html"), "utf8"), /<p class="a own">/);
    const styles = readdirSync(join(root, "dist/_stato")).filter((name) => name.endsWith(".css")).map((name) => readFileSync(join(root, "dist/_stato", name), "utf8")).join();
    assert.match(styles, /\.more\b.*\.look\b/s);
  });

  test("that the library does not have is an error that names the file of the library", async () => {
    const { root } = workspace("library-packages-missing", { libraryHas: [], siteHas: [], library: { "src/index.tsx": '// @ts-nocheck\nimport { words } from "words";\nexport const Kit = () => <p class={words("a")}>kit</p>;\n' } });
    const { code, err } = await run(root, "build");
    assert.equal(code, 1);
    assert.match(err, /Cannot find package 'words' imported from .*packages[\\/]kit[\\/]src[\\/]index\.tsx/);
  });

  test("leaves the same output in a folder of another name, and no path of the machine in it", async () => {
    const layouts = { siteHas: ["words@1.0.0"], library: { "src/index.tsx": 'import { words } from "words";\nexport function Kit() {\n  let n = $state("");\n  return <p class={words("a")} onClick={() => (n = words(n))}>{n}</p>;\n}\n' } };
    const one = await built(workspace("library-packages-here", layouts).root);
    const two = await built(workspace("library-packages-there/a folder & #1", layouts).root);
    assert.deepEqual(one.files, two.files);
    assert.doesNotMatch(Object.values(one.files).join(), /library-packages|stato-from|packages\/kit/);
  });

  test("is found again by the next build after an install changed it", async () => {
    const { root, kitAt } = workspace("library-packages-again");
    assert.match((await built(root)).html, /2\.0\.0/);
    const at = join(kitAt, "node_modules/words");
    rmSync(at);
    link(at, join(root, "../../node_modules/.pnpm/words@1.0.0/node_modules/words"));
    assert.match((await built(root)).html, /1\.0\.0/);
  });

  test("is found in dev, also after an edit and after the package is installed", async () => {
    const { root, kitAt } = workspace("library-packages-dev", { libraryHas: [] });
    const dev = createDevSite({ root, cacheDir: join(root, "node_modules/.cache/statosphere-dev/4000"), log: () => undefined });
    const html = (): Promise<string> => pageOf(dev);
    try {
      await dev.update({ added: [], changed: [], removed: [] });
      assert.match(dev.errors()[0]?.text ?? "", /words/);
      link(join(kitAt, "node_modules/words"), join(root, "../../node_modules/.pnpm/words@2.0.0/node_modules/words"));
      const file = join(kitAt, "src/index.tsx");
      const edit = async (text: string): Promise<void> => {
        writeFileSync(file, (kit["src/index.tsx"] ?? "").replace(">kit<", `>${text}<`));
        await dev.update({ added: [], changed: [file], removed: [] });
        assert.deepEqual(dev.errors(), []);
      };
      await edit("first");
      assert.match(await html(), /class="a b 2\.0\.0">first/);
      await edit("second");
      assert.match(await html(), /class="a b 2\.0\.0">second/);
    } finally {
      await dev.close();
    }
  });

  test("is found by a test of the site", () => {
    const own = 'import assert from "node:assert/strict";\nimport { test } from "node:test";\nimport { render } from "statosphere/test";\nimport { Kit } from "kit";\ntest("kit", async () => assert.match((await render(<Kit />)).html, /class="a b 2\\.0\\.0"/));\n';
    const { root } = workspace("library-packages-register", { siteHas: ["words@1.0.0"], site: { "src/kit.test.tsx": own } });
    const { status, stdout, stderr } = testOf(root);
    assert.equal(status, 0, stdout + stderr);
  });

  test("keeps its name in what a library that compiles another one publishes", async () => {
    const { root } = workspace("library-packages-library", {
      siteHas: ["words@1.0.0"],
      site: { "package.json": '{ "name": "outer", "type": "module" }', "stato.config.ts": 'export default { library: { entries: { index: "src/index.ts" } } };\n', "src/index.ts": 'export { Kit } from "kit";\n' },
    });
    const { code, err } = await run(root, "build");
    assert.equal(code, 0, err);
    assert.match(readFileSync(join(root, "dist/index.js"), "utf8"), /from "words"/);
  });
});
