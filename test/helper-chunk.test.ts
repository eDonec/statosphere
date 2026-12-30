import { deepEqual, equal, match } from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { build } from "../src/build/index.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const behaviour = (head: string, body: string): string => `${head}export default (root: HTMLElement): void => {\n  root.addEventListener("click", async () => {\n    ${body}\n  });\n};\n`;
const page = (name: string): string => `import run from "../${name}.client.ts";\nexport default () => <button type="button" use={run}>Press</button>;\n`;

describe("the chunk that holds the helpers of the bundler alone", () => {
  const name = `helper-chunk-${process.pid}`;
  const scripts = new Map<string, string>();
  const pages = new Map<string, string>();

  before(async () => {
    const { "src/pages/index.tsx": _index, ...base } = devFiles;
    const root = writeSite(name, {
      ...base,
      "package.json": '{ "type": "module" }',
      "src/names.ts": "export const one = 1;\nexport const two = 2;\n",
      "src/far.ts": 'import * as names from "./names.ts";\nexport const all = (): string[] => Object.keys(names);\n',
      "src/effect.ts": "globalThis.document.title = String(Date.now());\n",
      "src/names.client.ts": behaviour("", 'root.textContent = (await import("./far.ts")).all().join();'),
      "src/plain.client.ts": behaviour("", 'root.textContent = "done";'),
      "src/first.client.ts": behaviour('import "./effect.ts";\n', 'root.textContent = "first";'),
      "src/second.client.ts": behaviour('import "./effect.ts";\n', 'root.textContent = "second";'),
      ...Object.fromEntries(["names", "plain", "first", "second"].map((one) => [`src/pages/${one}.tsx`, page(one)])),
    });
    const { diagnostics } = await build({ root });
    deepEqual(diagnostics, []);
    const dist = join(root, "dist");
    for (const file of readdirSync(join(dist, "_stato"))) scripts.set(file.replace(/-[A-Z0-9]{8}\.js$/, ""), readFileSync(join(dist, "_stato", file), "utf8"));
    for (const one of ["names", "plain", "first", "second"]) pages.set(one, readFileSync(join(dist, one, "index.html"), "utf8"));
  });
  after(() => removeSite(name));

  it("is loaded by the script that uses them", () => match(scripts.get("far") ?? "", /^import\{\w+ as \w+\}from"\.\/chunk-/));

  for (const one of ["names", "plain"]) {
    it(`is no import and no preload where the script of a page does not use them: ${one}`, () => {
      equal(/import"/.test(scripts.get(`${one}_client`) ?? 'import"'), false);
      equal(pages.get(one)?.includes("modulepreload"), false);
    });
  }

  it("leaves an import for its effect alone", () => {
    for (const one of ["first", "second"]) {
      match(scripts.get(`${one}_client`) ?? "", /^import"\.\/chunk-[A-Z0-9]{8}\.js";/);
      match(pages.get(one) ?? "", /modulepreload/);
    }
  });
});
