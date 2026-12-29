import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { build } from "../src/build/index.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const names: string[] = [];
after(() => names.forEach(removeSite));

const size = "export const size = (id: string) => 'size of ' + id;\nexport default size;\n";
const box = (reexport: string): string => `${reexport}\nexport function Box({ id }: { id: string }) {\n  let n = $state(0);\n  return <div id={id} onClick={() => (n += 1)}>{n}</div>;\n}\n`;
const page = (imports: string, call: string, before = ""): string =>
  `${imports}\nfunction Example() {\n  let text = $state("");\n  return <div><button type="button" onClick={() => (text = ${call})}>{text}</button><Box id="a" /></div>;\n}\nexport default function Page() {\n  ${before}\n  return <Example />;\n}\n`;

async function built(name: string, files: Readonly<Record<string, string>>): Promise<{ codes: string[]; code: string }> {
  names.push(name);
  const root = writeSite(name, { ...devFiles, "src/size.ts": size, ...files });
  const { ok, diagnostics } = await build({ root, workers: 1 });
  const dir = join(root, "dist", "_stato");
  const code = ok && existsSync(dir) ? readdirSync(dir).filter((file) => file.endsWith(".js")).sort().map((file) => readFileSync(join(dir, file), "utf8")).join("\n") : "";
  return { codes: diagnostics.map((d) => `${d.code} ${d.file}`), code };
}

const once = (code: string): number => code.split("size of ").length - 1;

describe("client code that imports what a component module re-exports", () => {
  for (const [what, reexport, imports, call, more] of [
    ["by its name", 'export { size } from "./size.ts";', 'import { Box, size } from "../box.tsx";', 'size("a")', {}],
    ["renamed", 'export { size as width } from "./size.ts";', 'import { Box, width as wide } from "../box.tsx";', 'wide("a")', {}],
    ["the default", 'export { default as size } from "./size.ts";', 'import { Box, size } from "../box.tsx";', 'size("a")', {}],
    ["through `export *`", 'export * from "./size.ts";', 'import { Box, size } from "../box.tsx";', 'size("a")', {}],
    ["as an import exported again", 'import { size } from "./size.ts";\nexport { size };', 'import { Box, size } from "../box.tsx";', 'size("a")', {}],
    ["through a second module with a component", 'export * from "./other.tsx";', 'import { Box, size } from "../box.tsx";', 'size("a")', { "src/other.tsx": box('export { size } from "./size.ts";').replace("Box", "Other") }],
    ["through an index", 'export { size } from "./size.ts";', 'import { Box, size } from "../index.ts";', 'size("a")', { "src/index.ts": 'export * from "./box.tsx";\n' }],
    ["from a helper of its own", 'export { size } from "./size.ts";', 'import { Box } from "../box.tsx";\nimport { help } from "../help.ts";', 'help("a")', { "src/help.ts": 'import { size } from "./box.tsx";\nexport const help = (id: string) => size(id);\n' }],
  ] as const) {
    test(what, async () => {
      const { codes, code } = await built("reexport", { "src/box.tsx": box(reexport), "src/pages/index.tsx": page(imports, call), ...more });
      assert.deepEqual(codes, []);
      assert.equal(once(code), 1, code);
    });
  }

  test("loads nothing that only the build imports from there", async () => {
    const { codes, code } = await built("reexport-node", {
      "src/disk.ts": 'import { readFileSync } from "node:fs";\nexport const disk = () => typeof readFileSync;\n',
      "src/box.tsx": box('export { size } from "./size.ts";\nexport { disk } from "./disk.ts";'),
      "src/pages/index.tsx": page('import { Box, disk, size } from "../box.tsx";', 'size("a")', "disk();"),
    });
    assert.deepEqual(codes, []);
    assert.equal(once(code), 1);
  });

  test("asks a plugin that asks esbuild itself, which stops by its own mark", { timeout: 60_000 }, async () => {
    const { codes, code } = await built("reexport-plugin", {
      "stato.config.ts": `const own = { name: "own", setup(build: any) {
  build.onResolve({ filter: /size/ }, async (args: any) => {
    if (args.pluginData === own) return undefined;
    return build.resolve(args.path.replace("#", "./"), { importer: args.importer, namespace: args.namespace, resolveDir: args.resolveDir, kind: args.kind, pluginData: own });
  });
} };
export default { site: "https://example.com", esbuildPlugins: [own] };\n`,
      "src/types.d.ts": 'declare module "#size.ts" { export const size: (id: string) => string; }\n',
      "src/box.tsx": box('export { size } from "#size.ts";'),
      "src/size-of.ts": 'export { size } from "./box.tsx";\n',
      "src/pages/index.tsx": page('import { Box } from "../box.tsx";\nimport { size } from "../size-of.ts";', 'size("a")'),
    });
    assert.deepEqual(codes, []);
    assert.equal(once(code), 1);
  });

  test("reports a Node module where it is re-exported", async () => {
    const { codes } = await built("reexport-builtin", { "src/box.tsx": box('export { readFileSync } from "node:fs";'), "src/pages/index.tsx": page('import { Box, readFileSync } from "../box.tsx";', 'String(readFileSync("a"))') });
    assert.deepEqual(codes, ["SS1134 src/box.tsx"]);
  });
});

test("JSX in the parameter of a component is refused only where an element needs the page", async () => {
  const source = (jsx: string): string => `function Star() {\n  return <i>*</i>;\n}\nfunction Box({ icon = ${jsx} }: { icon?: unknown }) {\n  return <div>{typeof icon === "function" ? icon() : icon}</div>;\n}\nexport default function Page() {\n  return <main><Star /><Box /></main>;\n}\n`;
  for (const jsx of ['<a href="/">x</a>', '<img src="/a.png" alt="" />', 'true ? <p><a href="/">x</a></p> : null', '<b {...{ id: "x" }} />']) assert.deepEqual((await built("jsx-default", { "src/pages/index.tsx": source(jsx) })).codes, ["SS1900 src/pages/index.tsx"], jsx);
  for (const jsx of ["<b>x</b>", "<Star />", "true ? <p><Star /></p> : null", '() => <a href="/">x</a>']) assert.deepEqual((await built("jsx-default", { "src/pages/index.tsx": source(jsx) })).codes, [], jsx);
});

test("`$id()` in the parameter of a component is refused, and in a function of it is not", async () => {
  const source = (id: string): string => `function Box({ id = ${id} }: { id?: unknown }) {\n  return <div>{typeof id}</div>;\n}\nexport default function Page() {\n  return <main><Box /></main>;\n}\n`;
  assert.deepEqual((await built("id-default", { "src/pages/index.tsx": source("$id()") })).codes, ["SS1900 src/pages/index.tsx"]);
  assert.deepEqual((await built("id-default", { "src/pages/index.tsx": source("() => $id()") })).codes, []);
});
