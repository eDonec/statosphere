import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { main } from "../src/cli/main.ts";
import { createDevSite } from "../src/dev/site.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const files: Readonly<Record<string, string>> = {
  "stato.config.ts": 'export default { site: "https://example.com" };\n',
  "tsconfig.json": JSON.stringify({
    compilerOptions: { jsx: "preserve", jsxImportSource: "statosphere", types: ["statosphere"], module: "esnext", moduleResolution: "bundler", strict: true },
  }),
  "node_modules/@fonts/sans/package.json": '{ "name": "@fonts/sans", "main": "index.js", "exports": { ".": "./index.js", "./files/*": "./lib/*" } }',
  "node_modules/@fonts/sans/index.js": 'exports.where = typeof __filename === "string" ? "outside" : "bundled";\n',
  "node_modules/@fonts/sans/lib/sans.woff2": "font",
  "node_modules/flags/package.json": '{ "name": "flags" }',
  "node_modules/flags/tn.svg": "<svg/>",
  "src/fonts.d.ts": 'declare module "@fonts/sans" {\n  export const where: string;\n}\n',
  "src/pages/_layout.tsx": 'import type { LayoutProps } from "statosphere";\nexport default function Layout({ children }: LayoutProps) {\n  return <html lang="en"><head><title>x</title></head><body>{children}</body></html>;\n}\n',
  "src/pages/index.tsx": `import sans from "@fonts/sans/files/sans.woff2";
import { where } from "@fonts/sans";
import flag from "flags/tn.svg";
function Flag() {
  let src = $state("");
  return <p onClick={() => (src = flag)} title={src}>x</p>;
}
export default () => <main><a href={sans}>{where}</a><img src={flag} alt="" /><Flag /></main>;
`,
};

const made = new Set<string>();
after(() => made.forEach(removeSite));
const site = (name: string, more: Readonly<Record<string, string>> = {}): string => {
  made.add(name);
  return writeSite(name, { ...files, ...more });
};
const run = async (root: string, command: string): Promise<{ code: number; err: string }> => {
  const err: string[] = [];
  const code = await main([command, "--config", join(root, "stato.config.ts")], { out: () => undefined, err: (line) => err.push(line) });
  return { code, err: err.join("\n") };
};

describe("an asset of an installed package", { concurrency: false }, () => {
  test("goes through the build, in the page and in client code, and the code of the package does not", async () => {
    const root = site("package-assets");
    assert.deepEqual(await run(root, "check"), { code: 0, err: "" });
    const { code, err } = await run(root, "build");
    assert.equal(code, 0, err);
    const html = readFileSync(join(root, "dist/index.html"), "utf8");
    const [, font = "", where = ""] = /<a href="(\/_stato\/sans-[A-Z0-9]{8}\.woff2)">(\w+)</.exec(html) ?? [];
    const [, flag = ""] = /<img src="(\/_stato\/tn-[A-Z0-9]{8}\.svg)"/.exec(html) ?? [];
    assert.equal(where, "outside");
    assert.equal(readFileSync(join(root, "dist", font), "utf8"), "font");
    assert.equal(readFileSync(join(root, "dist", flag), "utf8"), "<svg/>");
    const script = readdirSync(join(root, "dist/_stato")).filter((name) => name.endsWith(".js")).map((name) => readFileSync(join(root, "dist/_stato", name), "utf8")).join("");
    assert.ok(script.includes(flag), script);
  });

  test("that is not there stops the build and the check at its import", async () => {
    const root = site("package-assets-missing", { "src/pages/index.tsx": 'import sans from "@fonts/sans/files/bold.woff2";\nexport default () => <p>{sans}</p>;\n' });
    for (const command of ["build", "check"]) {
      const { code, err } = await run(root, command);
      assert.equal(code, 1);
      assert.match(err, /^src\/pages\/index\.tsx:1:\d+[\s\S]*Could not resolve "@fonts\/sans\/files\/bold\.woff2"/);
    }
  });

  test("is left to a plugin that claims it", async () => {
    const root = site("package-assets-claimed", {
      "stato.config.ts": 'export default { site: "https://example.com", esbuildPlugins: [{ name: "own", setup(build: import("esbuild").PluginBuild) { build.onResolve({ filter: /tn\\.svg$/ }, () => ({ path: "tn", namespace: "own" })); build.onLoad({ filter: /.*/, namespace: "own" }, () => ({ contents: \'export default "/own.svg"\' })); } }], links: "off" };\n',
    });
    const { code, err } = await run(root, "build");
    assert.equal(code, 0, err);
    assert.match(readFileSync(join(root, "dist/index.html"), "utf8"), /<img src="\/own\.svg"/);
  });

  test("is served in dev", async () => {
    const root = site("package-assets-dev");
    const dev = createDevSite({ root, cacheDir: join(root, "node_modules", ".cache", "dev"), log: () => undefined });
    try {
      await dev.update({ added: [], changed: [], removed: [] });
      assert.deepEqual(dev.errors(), []);
      assert.ok([...(dev.build()?.files.keys() ?? [])].some((path) => /^_stato\/sans-\w+\.woff2$/.test(path)));
    } finally {
      await dev.close();
    }
  });
});
