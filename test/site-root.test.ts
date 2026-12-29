import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { main } from "../src/cli/main.ts";
import { createDevSite } from "../src/dev/site.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const names: string[] = [];
after(() => names.forEach(removeSite));

const site = (name: string, files: Readonly<Record<string, string>>): string => {
  names.push(name);
  return writeSite(name, { ...devFiles, "node_modules/kit/package.json": JSON.stringify({ name: "kit", type: "module", statosphere: true, exports: { "./*": "./src/*.tsx" } }), ...files });
};
const options = JSON.parse(devFiles["tsconfig.json"] ?? "{}").compilerOptions as object;
const config = (more: object): string => JSON.stringify({ compilerOptions: { ...options, ...more }, include: ["src"] });

async function run(root: string, command: "build" | "check"): Promise<{ code: number; err: string }> {
  const err: string[] = [];
  const code = await main([command, "--config", join(root, "stato.config.ts")], { out: () => undefined, err: (line) => err.push(line) });
  return { code, err: err.join("\n") };
}
const page = (root: string): string => readFileSync(join(root, "dist/index.html"), "utf8");
const styles = (root: string): string => readdirSync(join(root, "dist/_stato")).filter((name) => name.endsWith(".css")).map((name) => readFileSync(join(root, "dist/_stato", name), "utf8")).join("");
const counter = (name: string, text: string): string => `export function ${name}() {\n  let n = $state(0);\n  return <button onClick={() => n++}>${text} {n}</button>;\n}\n`;
const pageWith = (specifier: string): string => `import { Part } from "${specifier}";\nexport default function Page() {\n  return <main><Part /></main>;\n}\n`;

describe("a site whose folder has another name", () => {
  const files = { "node_modules/kit/src/part.tsx": counter("Part", "of the kit"), "src/pages/index.tsx": pageWith("kit/part") };

  test("a link to it: `check` and `build` take a component of a package", async () => {
    const root = site("root-link", files);
    const link = `${root}-to`;
    rmSync(link, { recursive: true, force: true });
    symlinkSync(root, link, "junction");
    try {
      assert.deepEqual(await run(link, "check"), { code: 0, err: "" });
      const built = await run(link, "build");
      assert.equal(built.code, 0, built.err);
      assert.match(page(root), /of the kit/);
    } finally {
      rmSync(link, { recursive: true, force: true });
    }
  });

  test("its short name on Windows", { skip: process.platform !== "win32" }, async (context) => {
    const root = site("root-with-a-long-name", files);
    const short = execSync(`for %I in ("${root}") do @echo %~sI`, { encoding: "utf8" }).trim();
    if (short.toLowerCase() === root.toLowerCase()) return context.skip("the drive makes no short names");
    assert.deepEqual(await run(short, "check"), { code: 0, err: "" });
    const built = await run(short, "build");
    assert.equal(built.code, 0, built.err);
  });
});

describe("a stylesheet that `imports` of package.json names", () => {
  test("is in the output, also from a package and from client code", async () => {
    const root = site("imports-sheet", {
      "package.json": JSON.stringify({ name: "imports-sheet", type: "module", imports: { "#sheet": "./src/own.css", "#deep": "./src/deep.css" } }),
      "node_modules/kit/package.json": JSON.stringify({ name: "kit", type: "module", statosphere: true, exports: { "./*": "./src/*.tsx" }, imports: { "#theme": "./src/theme.css" } }),
      "node_modules/kit/src/part.tsx": `import "#theme";\n${counter("Part", "kit")}`,
      "node_modules/kit/src/theme.css": ".of-the-kit { color: green; }\n",
      "src/own.css": ".of-the-site { color: red; }\n",
      "src/deep.css": ".of-a-helper { color: blue; }\n",
      "src/help.ts": 'import "#deep";\nexport const help = (): string => "help";\n',
      "src/pages/index.tsx": `import "#sheet";\nimport { help } from "../help";\nimport { Part } from "kit/part";\nexport default function Page() {\n  return <main title={help()}><Part /></main>;\n}\n`,
    });
    const { code, err } = await run(root, "build");
    assert.equal(code, 0, err);
    const css = styles(root) + page(root);
    for (const name of ["of-the-site", "of-the-kit", "of-a-helper"]) assert.match(css, new RegExp(name));
  });
});

describe("`baseUrl` beside `paths`", () => {
  test("`paths` lead from the folder of the config, as in TypeScript", async () => {
    const root = site("base-url", {
      "tsconfig.json": config({ baseUrl: "./base", paths: { "~/*": ["./src/*"] } }),
      "src/part.tsx": counter("Part", "from the config"),
      "base/src/part.tsx": counter("Part", "from baseUrl"),
      "src/sheet.css": ".from-the-config { color: red; }\n",
      "base/src/sheet.css": ".from-base-url { color: red; }\n",
      "src/say.ts": 'export const say = (): string => "said by the config";\n',
      "base/src/say.ts": 'export const say = (): string => "said by baseUrl";\n',
      "src/pages/index.tsx": 'import "~/sheet.css";\nimport { Part } from "~/part";\nimport { say } from "~/say";\nfunction Own() {\n  let text = $state("");\n  return <p onClick={() => (text = say())}>{text}</p>;\n}\nexport default function Page() {\n  return <main><Part /><Own /></main>;\n}\n',
    });
    const { code, err } = await run(root, "build");
    assert.equal(code, 0, err);
    assert.match(page(root), /from the config/);
    assert.match(styles(root) + page(root), /from-the-config/);
    const scripts = readdirSync(join(root, "dist/_stato")).filter((name) => name.endsWith(".js")).map((name) => readFileSync(join(root, "dist/_stato", name), "utf8")).join("");
    assert.match(scripts, /said by the config/);
    assert.doesNotMatch(scripts + page(root), /baseUrl/);
  });
});

describe("the config of a linked package", () => {
  test("counts in dev when one that it extends has changed", async () => {
    names.push("kit-config");
    const kitConfig = (letter: string): string => config({ paths: { "~/*": [`./src/${letter}/*`] } });
    const top = writeSite("kit-config", {
      ...Object.fromEntries(Object.entries(devFiles).map(([path, text]) => [`web/${path}`, text])),
      "web/tsconfig.json": config({ paths: { "~/*": ["../kit/src/a/*"] } }).replace('["src"]', '["src", "../kit/src"]'),
      "web/src/pages/index.tsx": pageWith("kit/part"),
      "kit/package.json": JSON.stringify({ name: "kit", type: "module", statosphere: true, exports: { "./*": "./src/*.tsx" } }),
      "kit/tsconfig.json": '{ "extends": "./base.json" }',
      "kit/base.json": kitConfig("a"),
      "kit/src/part.tsx": 'import { add, tally } from "~/tally";\nexport function Part() {\n  return <button onClick={add}>{tally.from} {tally.n}</button>;\n}\n',
      "kit/src/a/tally.ts": 'export const tally = { n: 0, from: "object" };\nexport const add = (): void => { tally.n++; };\n',
      "kit/src/b/tally.ts": 'export const tally = $store({ n: 0, from: "store" });\nexport const add = (): void => { tally.n++; };\n',
    });
    const root = join(top, "web");
    mkdirSync(join(root, "node_modules"), { recursive: true });
    symlinkSync(join(top, "kit"), join(root, "node_modules/kit"), "junction");
    const dev = createDevSite({ root, cacheDir: join(root, "node_modules/.cache/statosphere-dev/4000"), log: () => undefined });
    const html = async (): Promise<string> => {
      assert.deepEqual(dev.errors(), []);
      const route = dev.build()?.routes.find(({ pattern }) => pattern === "/");
      assert.ok(route !== undefined);
      const shown = await dev.render(route, {});
      return shown?.ok === true ? shown.page : "";
    };
    try {
      await dev.update({ added: [], changed: [], removed: [] });
      assert.match(await html(), /object 0/);
      writeFileSync(join(top, "kit/base.json"), kitConfig("b"));
      const edited = join(root, "src/pages/index.tsx");
      writeFileSync(edited, pageWith("kit/part").replace("<main>", '<main lang="en">'));
      await dev.update({ added: [], changed: [edited], removed: [] });
      assert.match(await html(), /<button[^>]*>.*store.*<span[^>]*>0<\/span><\/button>/);
    } finally {
      await dev.close();
    }
  });
});
