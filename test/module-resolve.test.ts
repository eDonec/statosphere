import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { build } from "../src/build/index.ts";
import { serverModuleResolver } from "../src/build/module-resolve.ts";
import { importedFrom } from "../src/compiler/package-from.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const folder = "file:///site/node_modules/.cache/statosphere/";

const counted = () => {
  const asked: string[] = [];
  const resolve = serverModuleResolver(folder);
  const ask = (specifier: string, parentURL: string | undefined) =>
    resolve(specifier, { parentURL, conditions: ["node", "import"], importAttributes: {} }, (name) => {
      asked.push(name);
      return { url: `file:///found/${name}`, format: "module" };
    });
  return { asked, ask };
};

test("a module of the build is found from its name alone", () => {
  const { asked, ask } = counted();
  const parent = `${folder}src/pages/posts/[id]-ABCDEF12.mjs`;
  assert.equal(ask("../../card-12345678.mjs", parent).url, `${folder}src/card-12345678.mjs`);
  assert.equal(ask("./my page-12345678.mjs", parent).url, `${folder}src/pages/posts/my%20page-12345678.mjs`);
  assert.deepEqual(asked, []);
});

test("a package asked for from a file outside is looked up from there", () => {
  const asked: unknown[] = [];
  const resolve = serverModuleResolver(folder);
  const parents = [
    ["/work/packages/my kit#1/src/a.tsx", "file:///work/packages/my%20kit%231/src/a.tsx"],
    ["/site/node_modules/kit/a.tsx", "file:///site/node_modules/kit/a.tsx"],
  ] as const;
  for (const [file] of parents) {
    for (const specifier of ["pkg/sub", "#own"]) {
      const written = importedFrom(specifier, file, "/site/node_modules/.cache/statosphere/");
      assert.doesNotMatch(written, /\/site\/|\/\/|^\//);
      resolve(written, { parentURL: `${folder}a-12345678.mjs`, conditions: ["import"], importAttributes: { type: "json" } }, (name, context) => {
        asked.push([name, context?.parentURL, context?.conditions, context?.importAttributes]);
        return { url: "file:///found" };
      });
    }
  }
  assert.deepEqual(asked, parents.flatMap(([, url]) => ["pkg/sub", "#own"].map((name) => [name, url, ["import"], { type: "json" }])));
});

test("everything else is left to Node", () => {
  const { asked, ask } = counted();
  const others: readonly (readonly [string, string | undefined])[] = [
    ["./data.json", `${folder}a-12345678.mjs`],
    ["pkg", `${folder}a-12345678.mjs`],
    ["./x-12345678.mjs", "file:///site/node_modules/pkg/index.js"],
    ["pkg", undefined],
  ];
  for (const [specifier, parent] of others) ask(specifier, parent);
  assert.deepEqual(asked, others.map(([specifier]) => specifier));
});

test("a page that requires a package and a module of Node is rendered", async () => {
  const root = writeSite("module-resolve-require", {
    "stato.config.ts": 'export default { site: "https://example.com" };\n',
    "tsconfig.json": '{ "extends": "statosphere/tsconfig", "include": ["src"] }\n',
    "node_modules/both/package.json": '{ "name": "both", "exports": { "import": "./a.mjs", "require": "./a.cjs" } }\n',
    "node_modules/both/a.mjs": 'export default "imported";\n',
    "node_modules/both/a.cjs": 'module.exports = "required";\n',
    "src/pages/_layout.tsx": 'export default function Layout({ children }: { children: unknown }) {\n  return <html lang="en"><head><title>x</title></head><body>{children}</body></html>;\n}\n',
    "src/pages/index.tsx": 'import { createRequire } from "node:module";\nconst load = createRequire(import.meta.url);\nconst both: string = load("both");\nconst { posix } = load("node:path");\nexport default function Page() {\n  return <main>{both} {posix.join("a", "b")}</main>;\n}\n',
  });
  try {
    const result = await build({ root, workers: 1 });
    assert.ok(result.ok, JSON.stringify(result));
    assert.match(readFileSync(join(root, "dist/index.html"), "utf8"), /required a\/b/);
  } finally {
    removeSite("module-resolve-require");
  }
});
