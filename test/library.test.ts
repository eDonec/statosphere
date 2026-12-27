import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { build } from "../src/build/index.ts";
import { jsonReport, textReport } from "../src/build/report.ts";
import { listFiles } from "../src/build/write.ts";
import { type LibraryManifest, renderPage } from "../dist/library/index.js";
import { blocks, buildOk, libraryFiles, loadLibrary } from "./helpers/library.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const made = new Set<string>();
const site = (name: string, files: Readonly<Record<string, string>>): string => {
  made.add(name);
  return writeSite(name, files);
};
after(() => made.forEach(removeSite));

const manifestOf = (root: string): LibraryManifest => JSON.parse(readFileSync(join(root, "dist", "stato-library.json"), "utf8")) as LibraryManifest;
const idOf = (key: string): string => String.fromCharCode(...createHash("sha256").update(key).digest().subarray(0, 4).map((byte) => 97 + (byte % 26)));
const plain = (path: string): string => path.replace(/-[A-Z0-9]{8}/, "");
const filesOf = (root: string): string[] => listFiles(join(root, "dist"));

describe("the build of a library", () => {
  let root: string;
  let library: LibraryManifest;
  let result: Awaited<ReturnType<typeof buildOk>>;
  before(async () => {
    root = site("library-build", libraryFiles(blocks));
    result = await buildOk(root);
    library = manifestOf(root);
  });

  test("writes the entry, the assets folder and the manifest, and no page", () => {
    assert.deepEqual(filesOf(root).map(plain).sort(), [
      "_stato/card.css",
      "_stato/chunk.js",
      "_stato/counter.js",
      "_stato/dot & 1.svg",
      "_stato/grow_client.js",
      "_stato/logo it's.svg",
      "_stato/page.css",
      "index.js",
      "stato-library.json",
    ]);
  });

  test("ids are made from the name of the package and the path inside it", () => {
    assert.deepEqual(
      Object.fromEntries(Object.entries(library.components).map(([id, { name, file, behaviour }]) => [id, [name, file, behaviour ?? false]])),
      {
        [idOf("@acme/blocks/src/counter.tsx#Counter")]: ["Counter", "src/counter.tsx", false],
        [idOf("@acme/blocks/src/grow.client.ts#default")]: ["grow", "src/grow.client.ts", true],
      },
    );
  });

  test("the manifest names each chunk with what it imports, by paths inside the assets folder", () => {
    const counter = library.components[idOf("@acme/blocks/src/counter.tsx#Counter")];
    assert.equal(plain(counter?.chunk ?? ""), "counter.js");
    assert.deepEqual(counter?.imports.map(plain), ["chunk.js"]);
    assert.deepEqual(library.uses[counter?.chunk ?? ""]?.map(plain), ["logo it's.svg"]);
    assert.equal(library.package, "@acme/blocks");
    assert.deepEqual(library.load, { visibleMargin: "200px", idleTimeout: 2000 });
  });

  test("the manifest gives each component module its stylesheets, and each stylesheet its assets", () => {
    const sheets = Object.fromEntries(Object.entries(library.modules).map(([file, { stylesheets }]) => [file, stylesheets.map(plain)]));
    assert.deepEqual(sheets["src/card.tsx"], ["card.css"]);
    assert.deepEqual(sheets["src/page.tsx"], ["page.css"]);
    assert.deepEqual(sheets["src/hero.tsx"], []);
    assert.deepEqual(library.stylesheets.map(plain), ["card.css", "page.css"]);
    assert.deepEqual(library.uses[library.stylesheets[0] ?? ""]?.map(plain), ["dot & 1.svg"]);
  });

  test("a stylesheet and a script name their assets from their own address", () => {
    const text = (name: string): string => readFileSync(join(root, "dist", filesOf(root).find((path) => plain(path) === name) ?? ""), "utf8");
    assert.match(text("_stato/card.css"), /url\("?\.\/dot & 1-[A-Z0-9]{8}\.svg"?\)/);
    assert.match(text("_stato/counter.js"), /===location\.origin\?.*new URL\("\.\/logo%20it%27s-[A-Z0-9]{8}\.svg",import\.meta\.url\)/);
    assert.match(text("_stato/counter.js"), /from"\.\/chunk-[A-Z0-9]{8}\.js"/);
  });

  test("the entry imports the render code and no part of the compiler", () => {
    const specifiers = [...readFileSync(join(root, "dist", "index.js"), "utf8").matchAll(/\bfrom "([^"]+)"/g)].map(([, name]) => name);
    assert.deepEqual([...new Set(specifiers)], ["statosphere/render"]);
  });

  test("two builds are the same bytes", async () => {
    const read = (): Record<string, string> => Object.fromEntries(filesOf(root).map((path) => [path, readFileSync(join(root, "dist", path)).toString("base64")]));
    const first = read();
    await buildOk(root);
    assert.deepEqual(read(), first);
  });

  test("the report lists the components with the size of their chunk", () => {
    const text = textReport(result.report);
    assert.match(text, /^Counter {2}_stato\/counter-[A-Z0-9]{8}\.js +\d+ B \(\d+ B gzip\)$/m);
    assert.match(text, /^grow {5}_stato\/grow_client-[A-Z0-9]{8}\.js +\d+ B \(\d+ B gzip\)$/m);
    assert.match(text, /^budgets, largest with gzip: component \d+ of 2048 B \(\w+\)$/m);
    const json = JSON.parse(jsonReport(result.report)) as { components: { component: string; file: string; chunk: string; bytes: number; gzipBytes: number }[]; budgets: Record<string, unknown> };
    assert.deepEqual(Object.keys(json), ["pages", "components", "budgets"]);
    assert.deepEqual(json.components.map(({ component, file }) => [component, file]), [["Counter", "src/counter.tsx"], ["grow", "src/grow.client.ts"]]);
    assert.deepEqual(Object.keys(json.budgets), ["component"]);
  });
});

describe("what the options of a library change", () => {
  test("two entries share their modules in chunks/, and a component is one function", async () => {
    const root = site("library-entries", {
      ...libraryFiles({ ...blocks, "src/card-only.ts": `export { Card } from "./card";\n` }),
      "stato.config.ts": `export default { library: { entries: { index: "src/index.ts", "card.only": "src/card-only.ts" } } };\n`,
    });
    await buildOk(root);
    assert.equal(filesOf(root).filter((path) => path.startsWith("chunks/")).length, 1);
    const [index, only] = await Promise.all(["index", "card.only"].map((name) => import(`file:///${join(root, "dist", `${name}.js`).replaceAll("\\", "/")}`)));
    assert.equal(index.blocks.Card, only.Card);
  });

  test('css: "site" writes one stylesheet for every component module', async () => {
    const root = site("library-css-site", libraryFiles(blocks, 'css: "site"'));
    await buildOk(root);
    const library = manifestOf(root);
    assert.equal(library.stylesheets.length, 1);
    assert.deepEqual(library.modules["src/hero.tsx"]?.stylesheets, library.stylesheets);
  });

  test("--sourcemap writes maps beside the server modules and the chunks", async () => {
    const root = site("library-maps", libraryFiles(blocks));
    await buildOk(root, { sourceMaps: true });
    const map = JSON.parse(readFileSync(join(root, "dist", "index.js.map"), "utf8")) as { sources: string[]; sourcesContent: string[] };
    const at = map.sources.findIndex((source) => source.endsWith("src/page.tsx"));
    assert.equal(map.sourcesContent[at], blocks["src/page.tsx"]);
    assert.ok(filesOf(root).some((path) => /^_stato\/counter-.*\.js\.map$/.test(path)));
  });

  for (const css of ["site", "split"]) {
    test(`the stylesheet of a module whose only component has no name comes with it, with css: ${css}`, async () => {
      const root = site(`library-unnamed-${css}`, libraryFiles({
        "src/page.css": "p { color: red }\n",
        "src/page.tsx": `import "./page.css";\nexport default ({ t }: { t: string }) => <html><head></head><body><p>{t}</p></body></html>;\n`,
        "src/index.ts": `export { default as Page } from "./page";\n`,
      }, `css: "${css}"`));
      await buildOk(root);
      const { library, module } = await loadLibrary<{ Page: (props: { t: string }) => unknown }>(root);
      const { html, files } = await renderPage(library, module.Page, { t: "a" }, { assets: "/a/" });
      assert.match(html, /<link rel="stylesheet" href="\/a\/[a-z]+-[A-Z0-9]{8}\.css">/);
      assert.equal(files.length, 1);
    });
  }

  test("the stylesheet of a module with only a helper comes with the helper, and with a component that imports the module", async () => {
    const root = site("library-helper-css", libraryFiles({
      "src/h.css": "p { color: red }\n",
      "src/helpers.tsx": `import "./h.css";\nexport const size = 2;\nexport const line = () => <p>a</p>;\n`,
      "src/other.tsx": `import { line } from "./helpers";\nexport const again = line;\n`,
      "src/index.tsx": `import { size } from "./helpers";\nimport { again } from "./other";\nexport const Sized = () => <html><head></head><body>{size}</body></html>;\nexport const Lined = ({ inside }: { inside: () => unknown }) => <html><head></head><body>{inside() as never}</body></html>;\nexport { again };\n`,
      "stato.config.ts": `export default { library: { entries: { index: "src/index.tsx" } } };\n`,
    }));
    await buildOk(root);
    const { library, module } = await loadLibrary<{ Sized: () => unknown; Lined: (props: { inside: () => unknown }) => unknown; again: () => unknown }>(root);
    for (const page of [renderPage(library, module.Sized, {}, { assets: "/a/" }), renderPage(library, module.Lined, { inside: module.again }, { assets: "/a/" })]) {
      assert.match((await page).html, /<link rel="stylesheet"/);
    }
    assert.deepEqual(Object.keys(library.modules), ["src/helpers.tsx", "src/index.tsx"]);
  });

  test("a source package is compiled in, and another package stays an import", async () => {
    const root = site("library-packages", {
      ...libraryFiles({
        "src/index.ts": `export { Page } from "./page";\n`,
        "src/page.tsx": `import { Tab } from "kit";\nimport { word } from "words";\nexport const Page = () => <p>{word}<Tab /></p>;\n`,
      }),
      "node_modules/kit/package.json": '{ "name": "kit", "statosphere": true, "exports": "./tab.tsx" }',
      "node_modules/kit/tab.tsx": `export function Tab() { let on = $state(false); return <button onClick={() => (on = !on)}>{on ? "a" : "b"}</button>; }\n`,
      "node_modules/words/package.json": '{ "name": "words", "type": "module", "exports": "./index.js" }',
      "node_modules/words/index.js": 'export const word = "w";\n',
      "node_modules/words/index.d.ts": "export const word: string;\n",
    });
    await buildOk(root);
    assert.deepEqual(Object.keys(manifestOf(root).components), [idOf("kit/tab.tsx#Tab")]);
    assert.match(readFileSync(join(root, "dist", "index.js"), "utf8"), /from "words"/);
  });

  test("the script of a component whose own package is a source package keeps one id in both", async () => {
    const files = libraryFiles(blocks);
    const root = site("library-own-source", { ...files, "package.json": '{ "name": "@acme/blocks", "type": "module", "statosphere": true }' });
    await buildOk(root);
    assert.ok(idOf("@acme/blocks/src/counter.tsx#Counter") in manifestOf(root).components);
  });
});

test("a component over its budget is a warning, and the library is written", async () => {
  const result = await build({ root: site("library-budget", libraryFiles(blocks, "budgets: { component: 40 }")) });
  assert.deepEqual([...new Set(result.diagnostics.map(({ code, severity }) => `${code} ${severity}`))], ["SS2060 warning"]);
  assert.equal(result.ok, true);
});

describe("what a library build refuses", () => {
  test("a stylesheet that only a module without components imports, with css: split", async () => {
    const files = libraryFiles({ ...blocks, "src/index.ts": `import "./all.css";\nexport { Page } from "./page";\n`, "src/all.css": "p { margin: 0 }\n" });
    const root = site("library-lost-css", files);
    await assert.rejects(build({ root }), /No component brings the stylesheet `src\/all\.css` to a page/);
    assert.ok(!existsSync(join(root, "dist")));
  });

  test("and takes it with css: site", async () => {
    const files = libraryFiles({ ...blocks, "src/index.ts": `import "./all.css";\nexport { Page } from "./page";\n`, "src/all.css": "p { margin: 0 }\n" }, 'css: "site"');
    await buildOk(site("library-all-css", files));
  });

  test("a compiler error, and keeps the last output", async () => {
    const root = site("library-error", libraryFiles({ ...blocks, "dist/kept.txt": "kept" }));
    writeFileSync(join(root, "src", "counter.tsx"), "export const Counter = ({ start }: { start: number }) => { let n = $state(start); return <><b onClick={() => n++}>{n}</b></>; };\n");
    const result = await build({ root });
    assert.deepEqual([result.ok, result.diagnostics.map(({ code }) => code)], [false, ["SS1001"]]);
    assert.ok(existsSync(join(root, "dist", "kept.txt")));
  });

  test("an output folder that holds an entry", async () => {
    const root = site("library-outdir", { ...libraryFiles(blocks), "lib/index.ts": "export {};\n", "stato.config.ts": 'export default { outDir: "lib", library: { entries: { index: "lib/index.ts" } } };\n' });
    await assert.rejects(build({ root }), /"outDir" is or holds the folder of the entry "index"/);
  });
});
