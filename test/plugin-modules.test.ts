import assert from "node:assert/strict";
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
    setup: 'build.onLoad({ filter: /\\.list$/ }, ({ path }) => ({ contents: readFileSync(path, "utf8").trim().split("\\n").map((name) => `export { default as ${name} } from "./${name}";`).join("\\n"), loader: "js" }));',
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
});
