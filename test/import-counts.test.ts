import assert from "node:assert/strict";
import fs, { readFileSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { join } from "node:path";
import { after, test } from "node:test";
import { createDevSite } from "../src/dev/site.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const counts = { asked: 0, looked: 0 };
const { existsSync } = fs;
fs.existsSync = (path) => {
  counts.looked += 1;
  return existsSync(path);
};
syncBuiltinESMExports();
// The compiler also asks the plugins itself, which costs no question to esbuild.
Object.assign(globalThis, {
  $asked() {
    if (new Error().stack?.includes(".claim ") !== true) counts.asked += 1;
  },
});

const made: string[] = [];
after(() => {
  fs.existsSync = existsSync;
  syncBuiltinESMExports();
  made.forEach(removeSite);
});

const many = Array.from({ length: 12 }, (_, index) => index);
const packages = ["alpha", "beta", "gamma"];
// Counts each question to esbuild, also those the compiler asks of it.
const config = 'export default { site: "https://example.com", esbuildPlugins: [{ name: "count", setup(build) {\n  build.onResolve({ filter: /.*/ }, () => { globalThis.$asked(); return undefined; });\n} }] };\n';

async function editOf(name: string, files: Readonly<Record<string, string>>, edited: string): Promise<{ asked: number; looked: number }> {
  made.push(name);
  const root = writeSite(name, { ...devFiles, "stato.config.ts": config, ...files });
  const dev = createDevSite({ root: join(root, files["web/stato.config.ts"] === undefined ? "." : "web"), cacheDir: join(root, "node_modules/.cache/statosphere-dev/4000"), log: () => undefined });
  try {
    await dev.update({ added: [], changed: [], removed: [] });
    assert.deepEqual(dev.errors(), []);
    const file = join(root, edited);
    let found = { asked: 0, looked: 0 };
    for (const text of ["one", "two"]) {
      writeFileSync(file, readFileSync(file, "utf8").replace(/<p[^>]*>/, `<p title="${text}">`));
      Object.assign(counts, { asked: 0, looked: 0 });
      await dev.update({ added: [], changed: [file], removed: [] });
      assert.deepEqual(dev.errors(), []);
      found = { ...counts };
    }
    return found;
  } finally {
    await dev.close();
  }
}

const page = (from: (index: number) => string): string => `${many.map((index) => `import { C${index} } from "${from(index)}";`).join("\n")}\nexport default function Page() {\n  return <main>${many.map((index) => `<C${index} />`).join("")}</main>;\n}\n`;

test("an edit of a module of a library asks nothing for what its other modules import", async () => {
  const found = await editOf(
    "import-counts-kit",
    {
      ...Object.fromEntries(packages.flatMap((name) => [[`node_modules/kit/node_modules/${name}/package.json`, `{ "name": "${name}", "type": "module", "exports": { "types": "./i.d.ts", "default": "./i.js" } }`], [`node_modules/kit/node_modules/${name}/i.js`, `export const ${name} = "${name}";\n`], [`node_modules/kit/node_modules/${name}/i.d.ts`, `export declare const ${name}: string;\n`]])),
      "node_modules/kit/package.json": '{ "name": "kit", "type": "module", "statosphere": true, "exports": { "./*": "./src/*.tsx" } }',
      ...Object.fromEntries(many.map((index) => [`node_modules/kit/src/c${index}.tsx`, `${packages.map((name) => `import { ${name} } from "${name}";`).join("\n")}\nexport const C${index} = () => <p>{${packages.join("+")}}</p>;\n`])),
      "src/pages/index.tsx": page((index) => `kit/c${index}`),
    },
    "node_modules/kit/src/c3.tsx",
  );
  assert.ok(found.asked < 40 && found.looked < 10, JSON.stringify(found));
});
