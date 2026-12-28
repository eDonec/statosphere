import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { after, before, describe, test } from "node:test";
import { type BuildResult, build } from "../src/build/index.ts";
import { main } from "../src/cli/main.ts";
import { modulePath } from "../src/compiler/source-packages.ts";
import { type DevProject, openDev } from "./helpers/dev.ts";
import { removeSite, repoRoot, writeSite } from "./helpers/site.ts";

const kit: Readonly<Record<string, string>> = {
  "package.json": JSON.stringify({ name: "@acme/kit", type: "module", statosphere: true, exports: { "./*": "./src/*" }, imports: { "#text": "./src/lib/text.ts", "#plain": "plain" } }),
  "src/lib/text.ts": 'import { suffix } from "#plain";\nexport const label = (name: string): string => name + suffix;\n',
  "src/panel.css": ".panel { color: green; }\n",
  "src/theme.ts": "export const Theme = $context<{ tone: string }>({ tone: \"plain\" });\n",
  "src/count.ts": "export const count = $store({ clicks: 0 });\n",
  "src/panel.tsx": [
    'import "./panel.css";',
    'import type { Children } from "statosphere";',
    'import { label } from "#text";',
    'import { count } from "@acme/kit/count.ts";',
    'import { Theme } from "./theme.ts";',
    "",
    "export function Panel({ children }: { children: Children }) {",
    "  let open = $state(true);",
    "  const { tone } = $use(Theme);",
    "  return (",
    '    <section class="panel" data-tone={tone} data-clicks={count.clicks}>',
    '      <button onClick={() => (open = !open)}>{label("Close")}</button>',
    "      <div hidden={!open}>{children}</div>",
    "    </section>",
    "  );",
    "}",
    "",
  ].join("\n"),
};

const plain: Readonly<Record<string, string>> = {
  "package.json": JSON.stringify({ name: "plain", type: "module", exports: { types: "./index.d.ts", default: "./index.js" } }),
  "index.js": 'export const suffix = "!";\n',
  "index.d.ts": "export declare const suffix: string;\n",
};

const site: Readonly<Record<string, string>> = {
  "stato.config.ts": 'export default { site: "https://example.com" };\n',
  "tsconfig.json": JSON.stringify({
    compilerOptions: { jsx: "preserve", jsxImportSource: "statosphere", types: ["statosphere"], module: "esnext", moduleResolution: "bundler", allowImportingTsExtensions: true, noEmit: true, strict: true },
    include: ["src"],
  }),
  "src/pages/_layout.tsx": 'export default function Layout({ children }: { children: unknown }) {\n  return <html><head><meta charset="utf-8" /></head><body>{children}</body></html>;\n}\n',
  "src/components/adder.tsx": [
    'import { count } from "@acme/kit/count.ts";',
    "",
    "export function Adder() {",
    "  return <button onClick={() => count.clicks++}>add</button>;",
    "}",
    "",
  ].join("\n"),
  "src/pages/index.tsx": [
    'import { Panel } from "@acme/kit/panel.tsx";',
    'import { Theme } from "@acme/kit/theme.ts";',
    'import { Adder } from "../components/adder.tsx";',
    "",
    "export default function Index() {",
    '  return <Theme.Provider value={{ tone: "warm" }}><Panel><p>Hello</p></Panel><Adder /></Theme.Provider>;',
    "}",
    "",
  ].join("\n"),
};

function writeInto(dir: string, files: Readonly<Record<string, string>>): void {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
}

const linkedKit = join(repoRoot, ".tmp", "packages-link");

function install(name: string, how: "installed" | "linked"): string {
  const root = writeSite(name, site);
  const modules = join(root, "node_modules");
  writeInto(join(modules, "plain"), plain);
  if (how === "installed") writeInto(join(modules, "@acme", "kit"), kit);
  else {
    rmSync(linkedKit, { recursive: true, force: true });
    writeInto(linkedKit, kit);
    writeInto(join(linkedKit, "node_modules", "plain"), plain);
    symlinkSync(repoRoot, join(linkedKit, "node_modules", "statosphere"), "junction");
    mkdirSync(join(modules, "@acme"));
    symlinkSync(linkedKit, join(modules, "@acme", "kit"), "junction");
  }
  return root;
}

after(() => {
  for (const name of ["packages-installed", "packages-linked", "packages-plain", "packages-copies", "packages-copies-beside", "packages-broken", "packages-broken-beside"]) removeSite(name);
  rmSync(linkedKit, { recursive: true, force: true });
});

test("a module of a source package is named by the package and its path inside", () => {
  const root = writeSite("packages-plain", { "node_modules/kit/package.json": '{ "name": "kit", "statosphere": true }', "node_modules/kit/node_modules/dep/package.json": '{ "name": "dep" }' });
  const src = join(root, "src");
  assert.equal(modulePath(src, join(root, "node_modules", "kit", "src", "a.tsx")), "kit/src/a.tsx");
  assert.equal(modulePath(src, join(src, "a", "b.tsx")), "a/b.tsx");
  assert.equal(modulePath(src, join(root, "node_modules", "kit", "node_modules", "dep", "a.ts")), "../node_modules/kit/node_modules/dep/a.ts");
});

const htmlOf = (root: string): string => readFileSync(join(root, "dist", "index.html"), "utf8");

describe("a site with a source package", () => {
  const results: Record<string, { root: string; result: BuildResult }> = {};

  before(async () => {
    for (const how of ["installed", "linked"] as const) {
      const root = install(`packages-${how}`, how);
      results[how] = { root, result: await build({ root, workers: 1 }) };
    }
  });

  for (const how of ["installed", "linked"]) {
    test(`${how}, its components, styles, stores and contexts are the site's own`, () => {
      const { root, result } = results[how] ?? assert.fail();
      assert.deepEqual(result.diagnostics, []);
      const html = htmlOf(root);
      assert.match(html, /<section class="panel" data-tone="warm" data-clicks="0" data-c="[a-z]{4}"/);
      assert.match(html, /Close!/);
      const style = /href="\/(_stato\/[^"]+\.css)"/.exec(html)?.[1] ?? "";
      assert.match(readFileSync(join(root, "dist", style), "utf8"), /\.panel/);
      assert.equal(result.report.pages[0]?.chunks.filter((chunk) => /panel|adder/.test(chunk)).length, 2);
      assert.equal(result.report.pages[0]?.chunks.length, 3);
      const panel = result.report.pages[0]?.chunks.find((chunk) => chunk.includes("panel")) ?? "";
      assert.match(readFileSync(join(root, "dist", panel), "utf8"), /data-clicks/);
    });
  }

  test("an id does not depend on where the package is", () => {
    const [one, two] = ["installed", "linked"].map((how) => htmlOf(results[how]?.root ?? "").match(/data-c="[a-z]+"/g));
    assert.deepEqual(one, two);
  });

  test("a package without the field is not compiled", async () => {
    const root = results.installed?.root ?? "";
    writeInto(join(root, "node_modules", "@acme", "kit"), { "package.json": (kit["package.json"] ?? "").replace("true", "false") });
    const built = await build({ root, workers: 1 }).then(({ ok }) => ok, () => false);
    assert.equal(built, false);
  });
});

describe("a linked package with a `statosphere` of its own", () => {
  const second: Readonly<Record<string, string>> = {
    "node_modules/statosphere/package.json": JSON.stringify({ name: "statosphere", type: "module", exports: { "./*": "./second.js" } }),
    "node_modules/statosphere/second.js": 'export const hole = () => "second copy";\nthrow new Error("second copy");\n',
  };
  let root = "";

  before(() => {
    const beside = writeSite("packages-copies-beside", {
      ...Object.fromEntries(["parts", "tools"].flatMap((name) => Object.entries(second).map(([path, text]) => [`${name}/${path}`, text]))),
      "parts/package.json": JSON.stringify({ name: "parts", type: "module", statosphere: true, exports: { "./*": "./*.tsx" } }),
      "parts/badge.tsx": "export function Badge() {\n  let on = $state(false);\n  return <button onClick={() => (on = !on)}>{on ? 1 : 0}</button>;\n}\n",
      "tools/package.json": JSON.stringify({ name: "tools", type: "module", exports: { types: "./index.d.ts", default: "./index.js" } }),
      "tools/index.js": 'import { hole } from "statosphere/mount";\nexport const slot = () => String(hole("slot"));\n',
      "tools/index.d.ts": "export declare const slot: () => string;\n",
    });
    root = writeSite("packages-copies", {
      ...site,
      "src/components/adder.tsx": 'import { slot } from "tools";\nexport function Adder() {\n  let text = $state("");\n  return <button onClick={() => (text = slot())}>{text}</button>;\n}\n',
      "src/pages/index.tsx": 'import { Badge } from "parts/badge";\nimport { Adder } from "../components/adder.tsx";\nexport default () => <main><Badge /><Adder /></main>;\n',
      "src/badge.test.tsx": 'import assert from "node:assert/strict";\nimport { test } from "node:test";\nimport { Badge } from "parts/badge";\nimport { render } from "statosphere/test";\ntest("renders", async () => assert.deepEqual((await render(<Badge />)).live, ["Badge"]));\n',
    });
    for (const name of ["parts", "tools"]) symlinkSync(join(beside, name), join(root, "node_modules", name), "junction");
  });

  test("runs with the copy of the site in the browser", async () => {
    const { diagnostics, report } = await build({ root, workers: 1 });
    assert.deepEqual(diagnostics, []);
    const chunks = (report.pages[0]?.chunks ?? []).map((chunk) => readFileSync(join(root, "dist", chunk), "utf8"));
    assert.ok(chunks.length >= 2);
    assert.doesNotMatch(chunks.join(""), /second copy/);
  });

  test("runs with the copy of the site in tests", () => {
    const { status, stdout, stderr } = spawnSync(process.execPath, ["--import", "statosphere/register", "--test", "src/badge.test.tsx"], { cwd: root, encoding: "utf8", env: { ...process.env, NODE_TEST_CONTEXT: undefined } });
    assert.equal(status, 0, stdout + stderr);
  });
});

test("a `tsconfig.json` of a package that cannot be read is the one error, once, and goes when it is fixed", async () => {
  const beside = writeSite("packages-broken-beside", {
    "package.json": JSON.stringify({ name: "broken", type: "module", statosphere: true, exports: { "./*": "./*.tsx" } }),
    "tsconfig.json": '{\n  "compilerOptions": {\n    "jsxImportSource": "statosphere"\n    "jsx": "preserve"\n  }\n}\n',
    "press.tsx": "export function Press({ onPress }: { onPress: () => void }) {\n  return <button onClick={onPress}>x</button>;\n}\n",
  });
  const user = (name: string): string => `import { Press } from "broken/press";\nexport function ${name}() {\n  let n = $state(0);\n  return <p><Press onPress={() => (n += 1)} />{n}</p>;\n}\n`;
  const root = writeSite("packages-broken", {
    ...site,
    "src/pages/_layout.tsx": (site["src/pages/_layout.tsx"] ?? "").replace("unknown", "JSX.Element"),
    "src/components/adder.tsx": user("Adder"),
    "src/components/other.tsx": user("Other"),
    "src/pages/index.tsx": 'import { Adder } from "../components/adder.tsx";\nimport { Other } from "../components/other.tsx";\nexport default () => <main><Adder /><Other /></main>;\n',
  });
  symlinkSync(beside, join(root, "node_modules", "broken"), "junction");
  const err: string[] = [];
  const check = (): Promise<number> => main(["check", "--config", join(root, "stato.config.ts")], { out: () => {}, err: (line) => err.push(line) });
  assert.equal(await check(), 1);
  const text = err.join("\n");
  assert.equal(text.match(/packages-broken-beside\/tsconfig\.json:4:5/g)?.length, 1, text);
  assert.match(text, /Expected "," in JSON/);
  assert.doesNotMatch(text, /SS1900/);
  writeInto(beside, { "tsconfig.json": '{ "compilerOptions": { "jsxImportSource": "statosphere", "jsx": "preserve" } }' });
  err.length = 0;
  assert.equal(await check(), 0, err.join("\n"));
});

describe("dev with a source package", () => {
  test("an edit in a package that holds the site reaches the page, and one in the site rebuilds once", async () => {
    const holder = join(repoRoot, ".tmp", "packages-holder");
    rmSync(holder, { recursive: true, force: true });
    writeInto(holder, { "package.json": JSON.stringify({ name: "holder", type: "module", statosphere: true, exports: { "./*": "./src/*" } }), "src/word.ts": 'export const word = "one";\n' });
    mkdirSync(join(holder, "node_modules"));
    symlinkSync(repoRoot, join(holder, "node_modules", "statosphere"), "junction");
    const root = join(holder, "example");
    writeInto(root, { ...site, "package.json": '{ "name": "example", "type": "module" }', "src/pages/index.tsx": 'import { word } from "../../../src/word.ts";\n\nexport default () => <p>{word}</p>;\n' });
    const project = await openDev(root);
    try {
      await project.after(() => project.edit("../src/word.ts", '"one"', '"two"'));
      assert.match(await (await fetch(project.url)).text(), /<p>two<\/p>/);
      const before = project.log.length;
      await project.after(() => project.edit("src/pages/index.tsx", "<p>{word}</p>", "<b>{word}</b>"));
      await new Promise((done) => setTimeout(done, 400));
      assert.equal(project.log.length, before + 1);
    } finally {
      await project.close();
      rmSync(holder, { recursive: true, force: true });
    }
  });

  for (const how of ["installed", "linked"] as const) {
    test(`an edit in an ${how} package reaches the page`, async () => {
      const root = install(`packages-${how}`, how);
      let project: DevProject | undefined;
      try {
        project = await openDev(root);
        assert.match(await (await fetch(project.url)).text(), /Close!/);
        const open = project;
        await open.after(() => open.edit(`${how === "linked" ? "../packages-link" : "node_modules/@acme/kit"}/src/panel.tsx`, '"Close"', '"Shut"'));
        assert.match(open.log.at(-1) ?? "", /^Rebuilt after .*src\/panel\.tsx/);
        assert.match(await (await fetch(project.url)).text(), /Shut!/);
      } finally {
        await project?.close();
      }
    });
  }
});
