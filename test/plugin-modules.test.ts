import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { main } from "../src/cli/main.ts";
import { createDevSite, type DevSite } from "../src/dev/site.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const tsconfig = JSON.stringify({
  compilerOptions: { jsx: "preserve", jsxImportSource: "statosphere", types: ["statosphere"], module: "esnext", moduleResolution: "bundler", strict: true },
});
const layout = 'import type { LayoutProps } from "statosphere";\nexport default function Layout({ children }: LayoutProps) {\n  return <html lang="en"><head><title>x</title></head><body>{children}</body></html>;\n}\n';
const button = 'export function Button({ children, ...props }: JSX.IntrinsicElements["button"]) {\n  return <button {...props}>{children}</button>;\n}\n';
const count = `import { Button } from "../button";
export default function Count() {
  let n = $state(0);
  return (
    <div>
      <Button onClick={() => (n += 1)} disabled={n > 2}>Add</Button>
      <output>{n}</output>
    </div>
  );
}
`;

const configOf = (setup: string): string => `// @ts-nocheck
import { readFileSync } from "node:fs";
import { join } from "node:path";
export default {
  site: "https://example.com",
  esbuildPlugins: [{ name: "writer", setup(build) { const root = build.initialOptions.absWorkingDir; ${setup} } }],
};
`;

const virtual = (contents: string, more = ""): string => `
  build.onResolve({ filter: /^site:/ }, ({ path }) => ({ path: path.slice(5), namespace: "site" }));
  build.onLoad({ filter: /.*/, namespace: "site" }, ({ path }) => ({ contents: ${contents}, resolveDir: root, loader: "ts", ${more} }));`;

const mdx = `build.onLoad({ filter: /\\.mdx$/ }, ({ path }) => ({ contents: readFileSync(path, "utf8").replace(/^# (.*)$/m, "export default function Doc() { return <article><h1>$1</h1><Live /></article>; }"), loader: "tsx" }));`;
const mdxTypes = 'declare module "*.mdx" {\n  const Doc: () => JSX.Element;\n  export default Doc;\n}\n';
const mdxPage = 'import Doc from "../content/intro.mdx";\nexport default () => <main><Doc /></main>;\n';
const live = `import { Button } from "../button";
import "./intro.css";
interface Row { id: number; name: string }
const start: Row[] = [{ id: 1, name: "one" }];
function Item({ row }: { row: Row }) {
  return <li>{row.name}</li>;
}
function Live() {
  let rows = $state<Row[]>(start);
  let open = $state(false);
  $effect(() => { document.title = String(rows.length); });
  return (
    <section>
      <Button onClick={() => (rows = [...rows, { id: rows.length + 1, name: "more" }])} disabled={open}>Add</Button>
      <b onClick={() => (open = !open)}>{open ? "open" : "shut"}</b>
      <ul>{rows.map((row) => <Item key={row.id} row={row} />)}</ul>
    </section>
  );
}
# Hello
`;
const asComponent = (text: string): string => text.replace(/^# (.*)$/m, "export default function Doc() { return <article><h1>$1</h1><Live /></article>; }");

const store = `export const cart = $store({ count: 1 });
export const Add = () => <button onClick={() => (cart.count += 1)}>Add</button>;
export const Total = () => <output>{cart.count}</output>;
`;

const made = new Set<string>();
after(() => made.forEach(removeSite));

const site = (name: string, setup: string, files: Readonly<Record<string, string>>): string => {
  made.add(name);
  return writeSite(name, { "tsconfig.json": tsconfig, "stato.config.ts": configOf(setup), "src/pages/_layout.tsx": layout, "src/button.tsx": button, "src/examples/count.tsx": count, ...files });
};

const run = async (root: string, command: "build" | "check"): Promise<{ code: number; err: string }> => {
  const err: string[] = [];
  const code = await main([command, "--config", join(root, "stato.config.ts")], { out: () => undefined, err: (line) => err.push(line) });
  return { code, err: err.join("\n") };
};

const explained = async (root: string, name: string): Promise<string> => {
  const out: string[] = [];
  assert.equal(await main(["explain", name, "--config", join(root, "stato.config.ts")], { out: (line) => out.push(line), err: (line) => out.push(line) }), 0, out.join("\n"));
  const text = out.join("\n");
  const [, id = ""] = /^id: (\w+)$/m.exec(text) ?? [];
  assert.notEqual(id, "");
  return text.replaceAll(id, "id").replaceAll(/src\/content\/intro\.\w+/g, "file");
};

const outputOf = async (root: string): Promise<Record<string, string>> => {
  const { code, err } = await run(root, "build");
  assert.equal(code, 0, err);
  assert.deepEqual(await run(root, "check"), { code: 0, err: "" });
  const out = join(root, "dist");
  const files = readdirSync(out, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
  return Object.fromEntries(files.map((entry) => join(entry.parentPath, entry.name)).sort().map((path) => [path.slice(out.length), readFileSync(path, "utf8")]));
};

const mapPage = (imported: string, expression: string): string => `${imported}\nexport default function Page() {\n  const Example = ${expression};\n  return <Example />;\n}\n`;
const exampleTypes = 'declare module "site:examples" {\n  export const examples: Readonly<Record<string, () => JSX.Element>>;\n}\n';

interface Pair {
  setup: string;
  files: Readonly<Record<string, string>>;
  direct: Readonly<Record<string, string>>;
}

const pairs: Readonly<Record<string, Pair>> = {
  "a map of components": {
    setup: virtual(`'import count from "./src/examples/count"; export const examples = { count };'`),
    files: { "src/site.d.ts": exampleTypes, "src/pages/index.tsx": mapPage('import { examples } from "site:examples";', "examples.count!") },
    direct: { "src/pages/index.tsx": mapPage('import count from "../examples/count";\nconst examples = { count };', "examples.count") },
  },
  "a map of components it imports when they are asked for": {
    setup: virtual(`'export const examples = { count: () => import("./src/examples/count") };'`),
    files: {
      "src/site.d.ts": 'declare module "site:examples" {\n  export const examples: { count: () => Promise<{ default: () => JSX.Element }> };\n}\n',
      "src/pages/index.tsx": 'import { examples } from "site:examples";\nexport default async function Page() {\n  const { default: Example } = await examples.count();\n  return <Example />;\n}\n',
    },
    direct: { "src/pages/index.tsx": 'const examples = { count: () => import("../examples/count") };\nexport default async function Page() {\n  const { default: Example } = await examples.count();\n  return <Example />;\n}\n' },
  },
  "a list of exports, given through a second one": {
    setup: virtual(`path === "kit" ? 'export * from "site:inner";' : 'export { Button as Press } from "./src/button"; import "./src/kit.css";'`),
    files: {
      "src/site.d.ts": 'declare module "site:kit" {\n  export { Button as Press } from "src/button";\n}\n',
      "src/kit.css": "button { color: red; }\n",
      "tsconfig.json": tsconfig.replace('"strict":true', '"strict":true,"paths":{"src/*":["./src/*"]}'),
      "src/examples/count.tsx": count.replace('{ Button } from "../button"', '{ Press as Button } from "site:kit"'),
      "src/pages/index.tsx": 'import Count from "../examples/count";\nexport default () => <main><Count /></main>;\n',
    },
    direct: { "src/kit.ts": 'export { Button as Press } from "./button";\nimport "./kit.css";\n', "src/examples/count.tsx": count.replace('{ Button } from "../button"', '{ Press as Button } from "../kit"') },
  },
  "the source of a package": {
    setup: virtual(`'export { Pill as Button } from "@kit/pills";'`),
    files: {
      "node_modules/@kit/pills/package.json": '{ "name": "@kit/pills", "statosphere": true, "exports": "./pill.tsx" }',
      "node_modules/@kit/pills/pill.tsx": button.replace("Button", "Pill"),
      "src/site.d.ts": 'declare module "site:pills" {\n  export { Pill as Button } from "@kit/pills";\n}\n',
      "src/examples/count.tsx": count.replace("../button", "site:pills"),
      "src/pages/index.tsx": 'import Count from "../examples/count";\nexport default () => <main><Count /></main>;\n',
    },
    direct: { "src/examples/count.tsx": count.replace('{ Button } from "../button"', '{ Pill as Button } from "@kit/pills"') },
  },
  "a file of another ending": {
    setup: 'build.onLoad({ filter: /\\.list$/ }, ({ path }) => ({ contents: readFileSync(path, "utf8").replace(/(\\w+)\\s*/g, \'export { default as $1 } from "./$1";\'), loader: "js" }));',
    files: {
      "src/examples/all.list": "count\n",
      "src/list.d.ts": 'declare module "*.list" {\n  export const count: () => JSX.Element;\n}\n',
      "src/pages/index.tsx": 'import { count as Count } from "../examples/all.list";\nexport default () => <main><Count /></main>;\n',
    },
    direct: { "src/pages/index.tsx": 'import Count from "../examples/count";\nexport default () => <main><Count /></main>;\n' },
  },
};

describe("a module that a plugin of the site writes", { concurrency: false }, () => {
  for (const [what, { setup, files, direct }] of Object.entries(pairs)) {
    test(`${what} is followed as a file is`, async () => {
      const id = Object.keys(pairs).indexOf(what);
      const through = await outputOf(site(`plugin-modules-${id}`, setup, files));
      const plain = await outputOf(site(`plugin-modules-${id}-direct`, "", { ...files, ...direct }));
      assert.deepEqual(through, plain);
      assert.ok(Object.keys(through).some((path) => path.endsWith(".js")) || Object.values(through).some((text) => text.includes("<script")));
    });
  }

  const alike = (output: Readonly<Record<string, string>>): string => {
    const all = JSON.stringify(output);
    const ids = [...new Set([...all.matchAll(/data-c=\\"(\w+)\\"/g)].map(([, id = ""]) => id))];
    const names = [...new Set([...all.matchAll(/_stato\/([\w.-]+)\.(?:js|css)/g)].map(([, name = ""]) => name))].sort((a, b) => all.indexOf(a) - all.indexOf(b));
    assert.ok(ids.length > 0);
    return [...ids.map((id) => [id, `id${ids.indexOf(id)}`] as const), ...names.map((name, index) => [name, `file${index}`] as const)].reduce((text, [from, to]) => text.replaceAll(from, to), all).replace(/sha256-[\w+/=]+/g, "hash");
  };

  test("a file it writes components for is compiled as a file of the site is", async () => {
    const files = { "src/site.d.ts": mdxTypes, "src/content/intro.css": "b { color: red; }\n", "src/content/intro.mdx": live, "src/pages/index.tsx": mdxPage };
    const root = site("plugin-modules-mdx", mdx, files);
    const direct = site("plugin-modules-mdx-direct", "", { ...files, "src/content/intro.tsx": asComponent(live), "src/pages/index.tsx": mdxPage.replace(".mdx", "") });
    const through = await outputOf(root);
    const plain = await outputOf(direct);
    assert.equal(await explained(root, "Live"), await explained(direct, "Live"));
    assert.equal(Object.keys(through).length, Object.keys(plain).length);
    // The minifier picks its short names by how often a letter is used, ids included, so scripts are equal in length only.
    assert.equal(alike(through).length, alike(plain).length);
    assert.match(through["\\index.html"] ?? through["/index.html"] ?? "", /<h1>Hello<\/h1><section/);
  });

  test("two builds of one are the same bytes", async () => {
    const root = site("plugin-modules-twice", mdx, { "src/site.d.ts": mdxTypes, "src/content/intro.css": "b { color: red; }\n", "src/content/intro.mdx": live, "src/pages/index.tsx": mdxPage });
    assert.deepEqual(await outputOf(root), await outputOf(root));
  });

  test("a test of the site renders a component of one", () => {
    const own = 'import assert from "node:assert/strict";\nimport { test } from "node:test";\nimport { render } from "statosphere/test";\nimport Doc from "./content/intro.mdx";\ntest("doc", async () => {\n  const { html } = await render(<Doc />);\n  assert.match(html, /<h1>Hello<\\/h1><section/);\n});\n';
    const root = site("plugin-modules-register", mdx, { "src/site.d.ts": mdxTypes, "src/content/intro.css": "", "src/content/intro.mdx": live, "src/doc.test.tsx": own });
    const { NODE_TEST_CONTEXT: _, ...env } = process.env;
    const { status, stdout, stderr } = spawnSync(process.execPath, ["--import", "statosphere/register", "--test", "src/doc.test.tsx"], { cwd: root, encoding: "utf8", env });
    assert.equal(status, 0, stdout + stderr);
  });

  test("components and a store in a namespace are compiled, and shared by what imports them", async () => {
    const types = 'declare module "site:cart" {\n  export const Add: () => JSX.Element;\n  export const Total: () => JSX.Element;\n  export const cart: { count: number };\n}\n';
    const reset = 'import { cart } from "FROM";\nexport const Reset = () => <i onClick={() => (cart.count = 0)}>Reset</i>;\n';
    const page = 'import { Add, Total } from "FROM";\nimport { Reset } from "../reset";\nexport default () => <main><Add /><Total /><Reset /></main>;\n';
    const setup = `const text = ${JSON.stringify(store)};${virtual("text").replace('"ts"', '"jsx"')}`;
    const through = await outputOf(site("plugin-modules-store", setup, { "src/site.d.ts": types, "src/reset.tsx": reset.replace("FROM", "site:cart"), "src/pages/index.tsx": page.replace("FROM", "site:cart") }));
    const plain = await outputOf(site("plugin-modules-store-direct", "", { "src/cart.tsx": store, "src/reset.tsx": reset.replace("FROM", "./cart"), "src/pages/index.tsx": page.replace("FROM", "../cart") }));
    assert.equal(Object.values(through).filter((text) => text.includes("count:1")).length, 1);
    assert.equal(Object.keys(through).length, Object.keys(plain).length);
  });

  test("its components are rows of a client list and roots of live components elsewhere", async () => {
    const kit = 'import { useful } from "./src/useful";\nexport function Item({ name }: { name: string }) { return <li>{useful(name)}</li>; }\nexport function Panel({ open, children }: { open: boolean; children: JSX.Element }) { let n = $state(0); return <div hidden={!open} onClick={() => (n += 1)} title={String(n)}>{children}</div>; }\n';
    const user = 'import { Item, Panel } from "FROM";\nexport function Rows() { let rows = $state(["a"]); return <ul onDblClick={() => (rows = [...rows, "b"])}>{rows.map((row) => <Item key={row} name={row} />)}</ul>; }\nexport function Shell() { let open = $state(true); return <Panel open={open}><b onClick={() => (open = false)}>x</b></Panel>; }\n';
    const page = 'import { Rows, Shell } from "../user";\nexport default () => <main><Rows /><Shell /></main>;\n';
    const types = 'declare module "site:kit" {\n  export const Item: (props: { name: string }) => JSX.Element;\n  export const Panel: (props: { open: boolean; children: JSX.Element }) => JSX.Element;\n}\n';
    const files = { "src/useful.ts": "export const useful = (text: string): string => text.toUpperCase();\n", "src/pages/index.tsx": page };
    const through = await outputOf(site("plugin-modules-rows", `const text = ${JSON.stringify(kit)};${virtual("text").replace('"ts"', '"tsx"')}`, { ...files, "src/site.d.ts": types, "src/user.tsx": user.replace("FROM", "site:kit") }));
    const plain = await outputOf(site("plugin-modules-rows-direct", "", { ...files, "src/kit.tsx": kit.replace("./src/", "./"), "src/user.tsx": user.replace("FROM", "./kit") }));
    assert.equal(alike(through).length, alike(plain).length);
  });

  test("what is refused in one names it and the plugin, in the build, the check and dev", async () => {
    const wrong = live.replace("(rows = [...rows, {", "(rows.push({").replace('"more" }])', '"more" }))');
    const root = site("plugin-modules-refused", mdx, { "src/site.d.ts": mdxTypes, "src/content/intro.css": "", "src/content/intro.mdx": wrong, "src/pages/index.tsx": mdxPage });
    const expected = /SS1102 {2}src\/content\/intro\.mdx:14:\d+ in what the plugin "writer" writes\n\n {2}14 \|\s+<Button onClick=\{\(\) => \(rows\.push/;
    for (const command of ["build", "check"] as const) {
      const { code, err } = await run(root, command);
      assert.equal(code, 1);
      assert.match(err, expected);
    }
    writeFileSync(join(root, "src/content/intro.mdx"), live.replace("<section>", "<section"));
    for (const command of ["build", "check"] as const) {
      const { code, err } = await run(root, command);
      assert.equal(code, 1);
      assert.match(err, /^src\/content\/intro\.mdx:\d+:\d+\n[\s\S]*This is in what the plugin "writer" writes\./);
    }
  });

  const opened = async (name: string, setup: string, files: Readonly<Record<string, string>>): Promise<{ root: string; dev: DevSite }> => {
    const root = site(name, setup, files);
    const dev = createDevSite({ root, cacheDir: join(root, "node_modules", ".cache", "dev"), log: () => undefined });
    await dev.update({ added: [], changed: [], removed: [] });
    if (dev.errors().length > 0) await dev.close();
    assert.deepEqual(dev.errors(), []);
    return { root, dev };
  };
  const htmlOf = async (dev: DevSite): Promise<string> => {
    const route = dev.build()?.routes.find(({ pattern }) => pattern === "/");
    assert.ok(route);
    const page = await dev.render(route, {});
    assert.ok(page?.ok === true, JSON.stringify(page));
    return page.page;
  };

  test("an error of esbuild or of its own code is at its line in what the plugin writes", async () => {
    const text = 'export function Bad() {\n  const parsed = JSON.parse("{");\n  return <p>{parsed}</p>;\n}\n';
    const files = { "src/site.d.ts": 'declare module "site:bad" {\n  export const Bad: () => JSX.Element;\n}\n', "src/pages/index.tsx": 'import { Bad } from "site:bad";\nexport default () => <main><Bad /></main>;\n' };
    const setup = (contents: string): string => `const text = ${JSON.stringify(contents)};${virtual("text").replace('"ts"', '"tsx"')}`;
    const thrown = await run(site("plugin-modules-throws", setup(text), files), "build");
    assert.match(thrown.err, /at Bad \(site:bad:2:23\)/);
    const gone = await run(site("plugin-modules-gone", setup(`${text}import { gone } from "./gone";\nexport const also = gone;\n`), files), "build");
    assert.match(gone.err, /^site:bad:5:\d+\n\n {2}5 \| import \{ gone \} from "\.\/gone";\n\nCould not resolve "\.\/gone"/);
  });

  test("dev follows an edit behind it, and one to what it is made of", async () => {
    const { root, dev } = await opened("plugin-modules-dev", virtual('readFileSync(join(root, "examples.txt"), "utf8")', 'watchFiles: [join(root, "examples.txt")]'), {
      "examples.txt": 'import count from "./src/examples/count"; export const examples = { count };',
      "src/examples/other.tsx": count.replace("Add", "Other"),
      "src/site.d.ts": exampleTypes,
      "src/pages/index.tsx": mapPage('import { examples } from "site:examples";', "examples.count!"),
    });
    const edit = async (file: string, text: string): Promise<void> => {
      writeFileSync(join(root, file), text);
      await dev.update({ added: [], changed: [join(root, file)], removed: [] });
      assert.deepEqual(dev.errors(), []);
    };
    try {
      assert.match(await htmlOf(dev), />Add</);
      await edit("src/examples/count.tsx", count.replace("Add", "More"));
      assert.match(await htmlOf(dev), />More</);
      await edit("examples.txt", 'import count from "./src/examples/other"; export const examples = { count };');
      assert.match(await htmlOf(dev), />Other</);
      await edit("src/examples/other.tsx", count.replace("disabled={n > 2}", ""));
      assert.match(await htmlOf(dev), />Add</);
      writeFileSync(join(root, "examples.txt"), "export const = 1;");
      await dev.update({ added: [], changed: [join(root, "examples.txt")], removed: [] });
      assert.match(dev.errors()[0]?.text ?? "", /Expected identifier/);
      await edit("examples.txt", 'import count from "./src/examples/count"; export const examples = { count };');
      assert.match(await htmlOf(dev), />More</);
      await edit("src/button.tsx", button.replace("<button", '<button title="a"'));
      assert.match(await htmlOf(dev), /title="a"/);
    } finally {
      await dev.close();
    }
  });

  test("dev follows an edit to a file it writes components for", async () => {
    const { root, dev } = await opened("plugin-modules-dev-mdx", mdx, { "src/site.d.ts": mdxTypes, "src/content/intro.css": "", "src/content/intro.mdx": live, "src/pages/index.tsx": mdxPage });
    const edit = async (text: string): Promise<readonly string[]> => {
      writeFileSync(join(root, "src/content/intro.mdx"), text);
      return (await dev.update({ added: [], changed: [join(root, "src/content/intro.mdx")], removed: [] })).map(({ type }) => type);
    };
    try {
      assert.match(await htmlOf(dev), /<h1>Hello<\/h1>/);
      assert.deepEqual(await edit(live.replace("Hello", "Again")), ["html"]);
      assert.match(await htmlOf(dev), /<h1>Again<\/h1>/);
      assert.deepEqual(await edit(live.replace("Hello", "Again").replace('"more"', '"less"')), ["component"]);
      assert.deepEqual(await edit(live.replace("rows = [...rows, {", "rows.push({").replace('"more" }]', '"more" })')), ["error"]);
      assert.match(dev.errors()[0]?.text ?? "", /^SS1102 {2}src\/content\/intro\.mdx:14:\d+ in what the plugin "writer" writes/);
      assert.ok((await edit(live)).includes("html"));
      assert.deepEqual(dev.errors(), []);
      writeFileSync(join(root, "src/late.tsx"), "export const Late = ({ n }: { n: number }) => <i>{n}</i>;\n");
      await dev.update({ added: [join(root, "src/late.tsx")], changed: [], removed: [] });
      await edit(`import { Late } from "../late";\n${live.replace("<section>", "<section><Late n={rows.length} />")}`);
      assert.deepEqual(dev.errors(), []);
      assert.match(await htmlOf(dev), /<section[^>]*><i[^>]*>1<\/i>/);
      await edit(live);
      assert.deepEqual(dev.errors(), []);
      assert.match(await htmlOf(dev), /<h1>Hello<\/h1>/);
    } finally {
      await dev.close();
    }
  });
});
