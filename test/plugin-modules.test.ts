import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { main } from "../src/cli/main.ts";
import { createPluginModules } from "../src/compiler/plugin-modules.ts";
import type { PluginScript, SiteResolve } from "../src/compiler/site-resolve.ts";
import type { Session } from "../src/compiler/ts/session.ts";
import { createDevSite, type DevSite } from "../src/dev/site.ts";
import { removeSite, repoRoot, writeSite } from "./helpers/site.ts";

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

  test("the modules one file imports are asked for at once", async () => {
    const names = ["a", "b", "c", "d", "e", "f"];
    const setup = `
      let asked = 0;
      let all;
      const started = new Promise((done) => (all = done));
      build.onLoad({ filter: /\\.slow$/ }, async () => {
        asked += 1;
        if (asked === ${names.length}) all("together");
        const how = await Promise.race([started, new Promise((done) => setTimeout(done, 3000, "alone"))]);
        return { contents: "import '../button'; export default " + JSON.stringify(how) + ";", loader: "js" };
      });`;
    const root = site("plugin-modules-at-once", setup, {
      ...Object.fromEntries(names.map((name) => [`src/content/${name}.slow`, ""])),
      "src/slow.d.ts": 'declare module "*.slow" {\n  const how: string;\n  export default how;\n}\n',
      "src/pages/index.tsx": `${names.map((name) => `import ${name} from "../content/${name}.slow";`).join("\n")}\nexport default () => <main>{[${names.join(", ")}].join()}</main>;\n`,
    });
    const output = await outputOf(root);
    assert.match(Object.values(output).join(), new RegExp(`<main>${names.map(() => "together").join()}</main>`));
  });

  test("a text with components that comes with no folder for its imports is compiled", async () => {
    const kit = 'import { Button } from "./src/button";\nexport const Press = () => { let n = $state(0); return <p><Button onClick={() => (n += 1)}>{n}</Button></p>; };\nexport function Item({ name }: { name: string }) { return <li>{name}</li>; }\nexport const Count = () => { let n = $state(0); return <b onClick={() => (n += 1)}>{n}</b>; };\n';
    const setup = `const text = ${JSON.stringify(kit)};${virtual("text").replace('"ts"', '"tsx"').replace("resolveDir: root, ", "")}`;
    const output = await outputOf(site("plugin-modules-no-folder", setup, {
      "src/site.d.ts": 'declare module "site:kit" {\n  export const Item: (props: { name: string }) => JSX.Element;\n  export const Count: () => JSX.Element;\n  export const Press: () => JSX.Element;\n}\n',
      "src/rows.tsx": 'import { Item } from "site:kit";\nexport function Rows() { let rows = $state(["a"]); return <ul onClick={() => (rows = [...rows, "b"])}>{rows.map((row) => <Item key={row} name={row} />)}</ul>; }\n',
      "src/pages/index.tsx": 'import { Count, Press } from "site:kit";\nimport { Rows } from "../rows";\nexport default () => <main><Count /><Rows /><Press /></main>;\n',
    }));
    assert.match(Object.values(output).join(), /<b data-c="\w+">0<\/b><ul/);
  });

  test("what a plugin gives with a text reaches whoever resolves its imports", async () => {
    const setup = `
      build.onResolve({ filter: /^site:/ }, ({ path }) => ({ path: path.slice(5), namespace: "site" }));
      build.onResolve({ filter: /^the-/ }, ({ path, pluginData }) => (pluginData?.home ? { path: join(pluginData.home, path.slice(4) + ".tsx") } : undefined));
      build.onLoad({ filter: /.*/, namespace: "site" }, () => ({ contents: 'import count from "the-count"; export const examples = { count };', loader: "ts", resolveDir: root, pluginData: { home: join(root, "src", "examples") } }));`;
    const output = await outputOf(site("plugin-modules-data", setup, { "src/site.d.ts": exampleTypes, "src/pages/index.tsx": mapPage('import { examples } from "site:examples";', "examples.count!") }));
    assert.match(Object.values(output).join(), /<output/);
  });

  test("two namespaces of one file above the site are two modules", async () => {
    const setup = `
      const list = join(root, "..", "..", "shared", "list.txt");
      build.onResolve({ filter: /^(map|title):list$/ }, ({ path }) => ({ path: list, namespace: path.split(":")[0] }));
      build.onLoad({ filter: /.*/, namespace: "map" }, () => ({ contents: 'import count from "./src/examples/count"; export const examples = { count };', loader: "ts", resolveDir: root }));
      build.onLoad({ filter: /.*/, namespace: "title" }, () => ({ contents: 'import "./src/button"; export const title = "Examples";', loader: "ts", resolveDir: root }));`;
    const types = 'declare module "map:list" {\n  export const examples: Readonly<Record<string, () => JSX.Element>>;\n}\ndeclare module "title:list" {\n  export const title: string;\n}\n';
    const imports = ['import { examples } from "map:list";', 'import { title } from "title:list";'];
    for (const [order, lines] of [["map", imports], ["title", imports.toReversed()]] as const) {
      const page = `${lines.join("\n")}\nexport default function Page() {\n  const Example = examples.count!;\n  return <main><h1>{title}</h1><Example /></main>;\n}\n`;
      const output = await outputOf(site(`plugin-modules-above-${order}`, setup, { "src/site.d.ts": types, "src/pages/index.tsx": page }));
      assert.match(Object.values(output).join(), /<h1>Examples<\/h1><div/);
    }
  });

  const tip = 'import tip from "../tip.client";\nexport default () => <main><button type="button" use={tip}>Tip</button></main>;\n';
  const behaviour = 'import { delay } from "FROM";\nexport default (root: HTMLElement) => {\n  const timer = setTimeout(() => root.classList.add("tip"), delay);\n  return () => clearTimeout(timer);\n};\n';
  const delayTypes = 'declare module "site:tip" {\n  export const delay: number;\n}\n';

  test("the CSS that a behaviour reaches through one is linked", async () => {
    const css = { "src/tip.css": ".tip { color: rebeccapurple; }\n", "src/pages/index.tsx": tip };
    const through = await outputOf(site("plugin-modules-behaviour", virtual(`'import "./src/tip.css"; export const delay = 100;'`), { ...css, "src/site.d.ts": delayTypes, "src/tip.client.ts": behaviour.replace("FROM", "site:tip") }));
    const plain = await outputOf(site("plugin-modules-behaviour-direct", "", { ...css, "src/delay.ts": 'import "./tip.css"; export const delay = 100;\n', "src/tip.client.ts": behaviour.replace("FROM", "./delay") }));
    assert.match(Object.values(through).join(), /<link rel="stylesheet"/);
    assert.deepEqual(Object.keys(through).filter((path) => path.endsWith(".css")), Object.keys(plain).filter((path) => path.endsWith(".css")));
  });

  test("the CSS that a behaviour reaches through another one and a module of a plugin is linked", async () => {
    const outer = 'import inner from "./inner.client";\nexport default (root: HTMLElement) => inner(root);\n';
    const output = await outputOf(site("plugin-modules-behaviours", virtual(`'import "./src/tip.css"; export const delay = 100;'`), { "src/tip.css": ".tip { color: rebeccapurple; }\n", "src/pages/index.tsx": tip, "src/site.d.ts": delayTypes, "src/inner.client.ts": behaviour.replace("FROM", "site:tip"), "src/tip.client.ts": outer }));
    assert.match(Object.values(output).join(), /<link rel="stylesheet"/);
  });

  test("a store that only behaviours reach through one is compiled", async () => {
    const setup = virtual(`'export const cart = $store({ count: 7 });'`);
    const use = 'import { cart } from "site:cart";\nexport default (root: HTMLElement) => {\n  root.title = String(cart.count);\n};\n';
    const output = await outputOf(site("plugin-modules-behaviour-store", setup, { "src/site.d.ts": 'declare module "site:cart" {\n  export const cart: { count: number };\n}\n', "src/tip.client.ts": use, "src/pages/index.tsx": tip }));
    assert.doesNotMatch(Object.values(output).join(), /\$store/);
  });

  test("a text that is only data is not read by the compiler", async () => {
    const parsed: string[] = [];
    let text = "";
    const session = { provide: () => true, tree: (path: string) => { parsed.push(path); throw new Error("parsed"); } } as unknown as Session;
    const siteResolve = { script: async (): Promise<PluginScript> => ({ plugin: "writer", text, loader: "js", resolveDir: undefined }) } as unknown as SiteResolve;
    const modules = createPluginModules(repoRoot, session, siteResolve);
    for (const data of ["export default { a: 1 };", 'export const rows = ["from here", "x"];', 'export default {"html":"<p>import a from \\"b\\"</p>","price":"$state(1)"};']) {
      text = data;
      assert.deepEqual((await modules.read(join(repoRoot, "a.data"))).written, false, data);
    }
    assert.deepEqual(parsed, []);
    for (const code of ['import "a";', 'export{a}from"b";', 'export * from // x\n "b";', 'const a = () => import("b");', "export default () => <p/>;", "export default () => <p>x</p>;", "let a = $state(0);", "export const a = $store({});"]) {
      text = code;
      await assert.rejects(modules.read(join(repoRoot, "a.data")), /parsed/, code);
    }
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

  for (const [name, use] of [
    ["live component", { "src/pages/index.tsx": 'import { delay } from "site:tip";\nfunction Counter() {\n  let n = $state(0);\n  return <button onClick={() => (n += delay)}>Count {n}</button>;\n}\nexport default () => <main><Counter /></main>;\n' }],
    ["behaviour", { "src/tip.client.ts": behaviour.replace("FROM", "site:tip"), "src/pages/index.tsx": tip }],
  ] as const) {
    test(`dev follows an edit to what one is made of that only a ${name} reads`, async () => {
      const setup = virtual('"export const delay = " + readFileSync(join(root, "delay.txt"), "utf8").trim() + ";"', 'watchFiles: [join(root, "delay.txt")]');
      const { root, dev } = await opened(`plugin-modules-dev-client-${name.split(" ")[0]}`, setup, { "delay.txt": "1234\n", "src/site.d.ts": delayTypes, ...use });
      const scripts = (): string => [...(dev.build()?.files ?? [])].flatMap(([path, contents]) => (path.endsWith(".js") ? [new TextDecoder().decode(contents)] : [])).join();
      try {
        assert.match(scripts(), /1234/);
        writeFileSync(join(root, "delay.txt"), "5678\n");
        await dev.update({ added: [], changed: [join(root, "delay.txt")], removed: [] });
        assert.match(scripts(), /5678/);
      } finally {
        await dev.close();
      }
    });
  }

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
