import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { after, describe, test } from "node:test";
import { build } from "../src/build/index.ts";
import { setupReexports } from "../src/compiler/reexports.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { openEmitter } from "./helpers/emit.ts";
import { removeSite, repoRoot, writeSite } from "./helpers/site.ts";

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

  for (const [what, exported] of [
    ["an expression", 'export default (id: string) => "size of " + id;'],
    ["a constant", 'const size = (id: string) => "size of " + id;\nexport default size;'],
    ["a constant that it exports by name too", 'export const size = (id: string) => "size of " + id;\nexport default size;'],
    ["an object of its scope", 'const word = "size of ";\nconst own = { size: (id: string) => word + id };\nexport default own.size;'],
    ["a cast", 'export default ((id: string) => "size of " + id) satisfies (id: string) => string;'],
    ["an import", 'import size from "./size.ts";\nexport default size;'],
  ] as const) {
    test(`the default export of a module with a component, ${what}`, async () => {
      const { codes, code } = await built("default-value", { "src/box.tsx": box(exported), "src/pages/index.tsx": page('import size, { Box } from "../box.tsx";', 'size("a")') });
      assert.deepEqual(codes, []);
      assert.equal(once(code), 1, code);
    });
  }

  test("nothing of a default export that needs the build", async () => {
    for (const exported of ["export default <p>size of</p>;", 'import { readFileSync } from "node:fs";\nexport default () => "size of " + readFileSync("a");', 'const own = () => "size of ";\nexport default own();']) {
      const { codes, code } = await built("default-build", { "src/box.tsx": box(exported), "src/pages/index.tsx": 'import { Box } from "../box.tsx";\nexport default function Page() {\n  return <Box id="a" />;\n}\n' });
      assert.deepEqual(codes, []);
      assert.equal(once(code), 0, code);
    }
  });

  const other = (value: string): string => box(value).replace("Box", "Other");
  const made = "const make = (): string => 'made';\nexport const size = make();\nexport default size;\nexport const kept = 7;\n";
  const both = (imports: string, call: string): string => page(`import { Other } from "../other.tsx";\n${imports}`, call).replace("return <Example />", 'return <main><Other id="o" /><Example /></main>');
  for (const [what, reexport, imports] of [
    ["by its name", 'export { size } from "./other.tsx";', 'import { Box, size } from "../box.tsx";'],
    ["the default", 'export { default } from "./other.tsx";', 'import size, { Box } from "../box.tsx";'],
    ["through `export *`", 'export * from "./other.tsx";', 'import { Box, size } from "../box.tsx";'],
  ] as const) {
    test(`fails the build for a value that the client variant leaves out, ${what}`, async () => {
      const files = { "src/other.tsx": other(made), "src/pages/index.tsx": both(imports, "size") };
      const text = /No matching export in "src\/other\.tsx" for import "(?:size|default)"/;
      await assert.rejects(built("reexport-without", { "src/box.tsx": box(reexport), ...files }), text);
      const plain = { "src/box.ts": `${reexport}\nexport { Box } from "./whole.tsx";\n`, "src/whole.tsx": box("") };
      await assert.rejects(built("reexport-without", { ...files, ...plain, "src/pages/index.tsx": both(imports, "size").replace("box.tsx", "box.ts") }), text);
    });
  }

  const store = "export const cart = $store({ n: 3 });\nexport function start(): void {\n  cart.n = 9;\n}\nexport const LIMIT = 'size of ';\n";
  const reader = (from: string): string => page(`import { Box } from "../box.tsx";\nimport { cart, LIMIT, start } from "${from}";`, "(start(), LIMIT + cart.n)");
  const kit = { "node_modules/kit/package.json": JSON.stringify({ name: "kit", type: "module", statosphere: true, exports: { ".": "./src/index.ts" } }), "node_modules/kit/src/theme.ts": store };
  for (const [what, from, files] of [
    ["`export *`", "../stores/index.ts", { "src/stores/cart.ts": store, "src/stores/index.ts": 'export * from "./cart.ts";\n' }],
    ["its names", "../stores/index.ts", { "src/stores/cart.ts": store, "src/stores/index.ts": 'export { cart, LIMIT, start } from "./cart.ts";\n' }],
    ["a folder", "../stores", { "src/stores/cart.ts": store, "src/stores/index.ts": 'export * from "./cart";\n' }],
    ["the index of a kit", "kit", { ...kit, "node_modules/kit/src/index.ts": 'export * from "./theme.ts";\n' }],
  ] as const) {
    test(`gets what a store module exports, through ${what}`, async () => {
      const { codes, code } = await built("reexport-store", { "src/box.tsx": box(""), "src/pages/index.tsx": reader(from), ...files });
      assert.deepEqual(codes, []);
      assert.equal(once(code), 1, code);
    });
  }

  test("gets what a module with a static component makes by a call, through an index", async () => {
    const made = "const make = () => 'size of ';\nexport const size = make();\nexport function Plain() {\n  return <p>plain</p>;\n}\n";
    const { codes, code } = await built("reexport-static", { "src/box.tsx": box(""), "src/plain.tsx": made, "src/index.ts": 'export * from "./plain.tsx";\n', "src/pages/index.tsx": page('import { Box } from "../box.tsx";\nimport { size } from "../index.ts";', "size") });
    assert.deepEqual(codes, []);
    assert.equal(once(code), 1, code);
  });

  test("gets each value that the client variant has, beside one that it leaves out", async () => {
    const pair = { "src/other.tsx": other("export let size = 'size of ', two = 2;\ntwo = 3;") };
    const { codes, code } = await built("reexport-pair", { ...pair, "src/pages/index.tsx": page('import { Other as Box, size } from "../other.tsx";', "size") });
    assert.deepEqual(codes, []);
    assert.equal(once(code), 1, code);
    await assert.rejects(built("reexport-pair", { ...pair, "src/pages/index.tsx": page('import { Other as Box, two } from "../other.tsx";', "String(two)") }), /`two` is in line 1 of src\/other\.tsx.*`two` is changed by `two = 3;` in line 2 as the module loads/s);
  });

  test("refuses an import that a module with a component changes and passes on", async () => {
    const from = (more: string) => ({ "src/list.ts": "export const list: number[] = [];\nexport function size(id: string) {\n  return 'size of ' + id;\n}\nsize.label = '';\n", "src/other.tsx": other(more), "src/pages/index.tsx": page('import { Other as Box, given } from "../other.tsx";', "String(given)") });
    for (const more of [
      'import { list } from "./list.ts";\nlist.push(1);\nexport { list as given };',
      'import { list as given } from "./list.ts";\ngiven.push(1);\nexport { given };',
    ]) await assert.rejects(built("reexport-changed", from(more)), /`given` is in line 1 of src\/other\.tsx.*`given` is changed by `(list|given)\.push\(1\);` in line 2 as the module loads/s);
    const asDefault = { ...from('import { list } from "./list.ts";\nlist.push(1);\nexport default list;'), "src/pages/index.tsx": page('import given, { Other as Box } from "../other.tsx";', "String(given)") };
    await assert.rejects(built("reexport-changed", asDefault), /The default export is in line 3 of src\/other\.tsx.*`list\.push\(1\);` in line 2/s);
    for (const more of ['import { list as given } from "./list.ts";\nexport { given };', 'import { size as given } from "./list.ts";\ngiven.label = "x";\nexport { given };']) assert.deepEqual((await built("reexport-changed", from(more))).codes, []);
  });

  test("says why the browser gets no name that stands for a whole module", async () => {
    for (const form of ['import * as all from "./size.ts";\nexport { all };', 'import * as own from "./size.ts";\nexport { own as all };', 'export * as all from "./size.ts";']) {
      const files = { "src/other.tsx": other(form), "src/pages/index.tsx": page('import { Other as Box, all } from "../other.tsx";', 'all.size("a")') };
      await assert.rejects(built("reexport-whole", files), /`all` is in line \d of src\/other\.tsx.*`all` stands for a whole module\..*Move `all`, with what it needs, to a module that holds no component/s, form);
      assert.deepEqual((await built("reexport-whole", { ...files, "src/pages/index.tsx": page('import { Other as Box } from "../other.tsx";', '"a"') })).codes, [], form);
    }
  });

  test("refuses an import that is changed by its other name and passed on", async () => {
    const files = { "src/list.ts": "export const list: number[] = [];\n", "src/other.tsx": other('import { list, list as again } from "./list.ts";\nagain.push(1);\nexport { list };'), "src/pages/index.tsx": page('import { Other as Box, list } from "../other.tsx";', "String(list)") };
    await assert.rejects(built("reexport-again", files), /`list` is changed by `again\.push\(1\);` in line 2/);
  });

  test("gets each import that a module passes on beside one that it changes", async () => {
    const beside = async (imports: string, from: string, changed: string, own: string): Promise<string[]> => {
      const files = { "src/list.ts": `export const list: number[] = [];\nexport const size = 'size of ';\nexport default ${own};\n`, "src/other.tsx": other(`import ${imports} from "./list.ts";\n${changed};\nexport ${from};`) };
      return (await built("reexport-beside", { ...files, "src/pages/index.tsx": page('import { Other as Box, given } from "../other.tsx";', "String(given)") })).codes;
    };
    for (const [imports, from, changed] of [
      ["{ list, size as given }", "{ list, given }", "list.push(1)"],
      ["list, { size as given }", "{ list, given }", "list.push(1)"],
    ] as const) assert.deepEqual(await beside(imports, from, changed, "list"), [], imports);
    for (const [imports, from, changed] of [
      ["given, { list }", "{ list, given }", "list.push(1)"],
      ["given, * as all", "{ all, given }", "all.list.push(1)"],
    ] as const) {
      assert.deepEqual(await beside(imports, from, changed, "[size]"), [], imports);
      assert.deepEqual(await beside(imports, from, changed, "list"), ["SS2020 src/other.tsx"], `${imports}, the same list`);
    }
    const taken = { "src/other.tsx": other("export let { a, given } = { a: 1, given: 'size of ' };\na = 2;") };
    assert.deepEqual((await built("reexport-beside", { ...taken, "src/pages/index.tsx": page('import { Other as Box, given } from "../other.tsx";', "given") })).codes, []);
    await assert.rejects(built("reexport-beside", { ...taken, "src/pages/index.tsx": page('import { Other as Box, a } from "../other.tsx";', "String(a)") }), /`a` is changed by `a = 2;` in line 2/);
  });

  for (const [what, exported, reason] of [
    ["an enum", 'export enum Color { Red = "red" }', "`Color` is an `enum`"],
    ["an enum of a list", 'enum Own { Red = "red" }\nexport { Own as Color };', "`Color` is an `enum`"],
    ["a namespace", 'export namespace Color {\n  export const Red = "red";\n}', "`Color` is a `namespace`"],
    ["a call", 'const make = () => ({ Red: "red" });\nexport const Color = make();', "`Color` is made by a call as the module loads"],
    ["an import", 'import { size } from "./size.ts";\nexport const Color = { Red: size };', "`Color` reads `size`, which is imported"],
    ["a value of the build", 'export const Color = { Red: process.env.HOME };', "`Color` reads `process`"],
  ] as const) {
    test(`says why the browser does not have ${what}, and builds with the fix`, async () => {
      const files = { "src/index.ts": 'export { Color } from "./other.tsx";\n', "src/other.tsx": other(exported), "src/pages/index.tsx": both('import { Box } from "../box.tsx";\nimport { Color } from "../index.ts";', "String(Color.Red)"), "src/box.tsx": box("") };
      await assert.rejects(built("reexport-reason", files), (error: Error) => {
        assert.ok(error.message.includes(`No matching export in "src/other.tsx" for import "Color"`) && error.message.includes(reason), error.message);
        return true;
      });
      if (what === "a value of the build") return;
      const { codes } = await built("reexport-reason", { ...files, "src/color.ts": exported, "src/other.tsx": other(""), "src/index.ts": 'export { Color } from "./color.ts";\n' });
      assert.deepEqual(codes, []);
    });
  }

  test("says it of a module whose components are modules of their own, and gets what the browser has from one", async () => {
    const late = other('const make = () => ({ Red: "red" });\nexport const made = make();\nexport const list: number[] = [];\nlist.push(1);\nexport const size = "size of ";');
    const files = (from: string, name: string) => ({
      "src/index.ts": 'export { list, made, size } from "./other.tsx";\n',
      "src/other.tsx": `${late}${box("").replace("Box", "Late").trimStart()}`,
      "src/pages/index.tsx": page(`import { Late, Other as Box } from "../other.tsx";\nimport { ${name} } from "${from}";`, `String(${name})`).replace("return <Example />", 'return <><Example /><Late id="b" load="visible" /></>'),
    });
    for (const from of ["../index.ts", "../other.tsx"]) {
      await assert.rejects(built("reexport-split", files(from, "made")), /No matching export in "src\/other\.tsx" for import "made".*`made` is made by a call as the module loads/s, from);
      await assert.rejects(built("reexport-split", files(from, "list")), /`list` is changed by `list\.push\(1\);` in line/s, from);
      const { codes, code } = await built("reexport-split", files(from, "size"));
      assert.deepEqual(codes, []);
      assert.equal(once(code), 1, code);
    }
  });

  test("asks for no value where a module reads only the type of one", async () => {
    const help = 'import { kept, size } from "./box.tsx";\nexport const help = (): typeof size => String(kept);\n';
    const { codes, code } = await built("reexport-type", {
      "src/other.tsx": other(made),
      "src/box.tsx": box('export { kept, size } from "./other.tsx";'),
      "src/help.ts": help,
      "src/pages/index.tsx": both('import { Box } from "../box.tsx";\nimport { help } from "../help.ts";', "help()"),
    });
    assert.deepEqual(codes, []);
    assert.doesNotMatch(code, /made/);
  });

  test("fails the build for a value that a bare statement of its module changes", async () => {
    for (const change of ["size = 2;", "if (process.env.WIDE) size = 2;"]) {
      for (const form of ["export let size = 1;", "let size = 1;\nexport { size };", "let size = 1;\nexport const read = () => size;\nexport default size;"]) {
        const imports = form.includes("default") ? 'import size, { Other as Box } from "../other.tsx";' : 'import { Other as Box, size } from "../other.tsx";';
        await assert.rejects(built("reexport-changed", { "src/other.tsx": other(`${form}\n${change}`), "src/pages/index.tsx": page(imports, "String(size)") }), /No matching export/, form + change);
      }
    }
    const { codes, code } = await built("reexport-changed", { "src/other.tsx": other("export let size = 1;\nexport const grow = () => (size = 2);"), "src/pages/index.tsx": page('import { Other as Box, grow, size } from "../other.tsx";', "String(grow() + size)") });
    assert.deepEqual(codes, []);
    assert.match(code, /=2/);
  });

  test("in a component and in a row that one module gives it", async () => {
    const { codes, code } = await built("reexport-row", {
      "src/size.ts": `${size}export const next = (n: number) => 'next of ' + n;\n`,
      "src/box.tsx": box('export { size, next } from "./size.ts";'),
      "src/list.tsx":
        'import { next, size } from "./box.tsx";\nfunction Row({ item }: { item: string }) {\n  return <li>{size(item)}</li>;\n}\nexport function List() {\n  let rows = $state(["a"]);\n  return <div><button type="button" onClick={() => (rows = [...rows, next(rows.length)])}>x</button><ul>{rows.map((row) => <Row key={row} item={row} />)}</ul></div>;\n}\n',
      "src/pages/index.tsx": 'import { Box } from "../box.tsx";\nimport { List } from "../list.tsx";\nexport default function Page() {\n  return <main><Box id="a" /><List /></main>;\n}\n',
    });
    assert.deepEqual(codes, []);
    assert.equal(once(code), 1, code);
    assert.equal(code.split("next of ").length - 1, 1, code);
  });

  const circle = Array.from({ length: 14 }, (_, at) => at);
  const inCircle = (count: number): Record<string, string> =>
    Object.fromEntries(
      circle.slice(0, count).map((at) => {
        const others = circle.slice(0, count).filter((other) => other !== at).map((other) => `export * from "./m${other}.tsx";`);
        return [`src/m${at}.tsx`, box([...others, ...(at === 0 ? ['export * from "./size.ts";'] : [])].join("\n")).replace("Box", at === 0 ? "Box" : `M${at}`)];
      }),
    );
  const user = page('import { Box, size } from "../m0.tsx";', 'size("a")');

  test("through modules that all export each other", async () => {
    const { codes, code } = await built("reexport-circle", { ...inCircle(6), "src/pages/index.tsx": user });
    assert.deepEqual(codes, []);
    assert.equal(once(code), 1, code);
  });

  // esbuild takes ten times as long for each module of such a circle, so more of them are not built.
  test("passes each module of a circle once", { timeout: 60_000 }, async () => {
    names.push("reexport-large");
    const files = { ...inCircle(circle.length), "src/size.ts": size, "src/pages/index.tsx": user };
    const emitter = openEmitter("reexport-large", files);
    try {
      const { model, diagnostics } = emitter.emit("src/pages/index.tsx");
      assert.deepEqual(diagnostics, []);
      const root = join(repoRoot, ".tmp", "reexport-large");
      const resolvers: ((args: unknown) => Promise<{ path: string } | undefined>)[] = [];
      let asked = 0;
      const plugin = {
        onStart() {},
        onLoad() {},
        onResolve: (_: unknown, resolver: (typeof resolvers)[number]) => resolvers.push(resolver),
        resolve: async (specifier: string, { importer }: { importer: string }) => ({ path: join(dirname(importer), specifier), namespace: "file", suffix: "", errors: [] }),
      };
      setupReexports(plugin as never, {
        errorSource: "import",
        scopeOf: () => undefined,
        moduleAt({ path }) {
          asked += 1;
          return { file: path, tree: emitter.session.tree(path), model: path.endsWith(".tsx") ? model : undefined, resolveDir: undefined, pluginData: undefined };
        },
      });
      const found = await resolvers[0]?.({ kind: "import-statement", path: "../m0.tsx", importer: join(root, "src/pages/index.tsx"), namespace: "file" });
      assert.match(found?.path ?? "", /#Box,size$|#size$/);
      assert.ok(asked < 500, `${asked} questions`);
    } finally {
      emitter.close();
    }
  });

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
  for (const jsx of ['<a href="/">x</a>', '<img src="/a.png" alt="" />', 'true ? <p><a href="/">x</a></p> : null', '<b {...{ id: "x" }} />', "<span id={$id()}>x</span>", "<span>{$id()}</span>", "<p>{[1].map(() => $id())}</p>", 'true ? <p><b title={$id() + "-b"} /></p> : null', "(() => <b id={$id()} />)()", '(function () { return <a href="/">x</a>; })()']) assert.deepEqual((await built("jsx-default", { "src/pages/index.tsx": source(jsx) })).codes, ["SS1900 src/pages/index.tsx"], jsx);
  for (const jsx of ["<b>x</b>", "<Star />", "true ? <p><Star /></p> : null", '() => <a href="/">x</a>', "() => <b id={$id()} />"]) assert.deepEqual((await built("jsx-default", { "src/pages/index.tsx": source(jsx) })).codes, [], jsx);
});

test("`$id()` in the parameter of a component is refused, and in a function of it is not", async () => {
  const source = (id: string): string => `function Box({ id = ${id} }: { id?: unknown }) {\n  return <div>{typeof id}</div>;\n}\nexport default function Page() {\n  return <main><Box /></main>;\n}\n`;
  assert.deepEqual((await built("id-default", { "src/pages/index.tsx": source("$id()") })).codes, ["SS1900 src/pages/index.tsx"]);
  assert.deepEqual((await built("id-default", { "src/pages/index.tsx": source("(() => $id())()") })).codes, ["SS1900 src/pages/index.tsx"]);
  assert.deepEqual((await built("id-default", { "src/pages/index.tsx": source("() => $id()") })).codes, []);
});
