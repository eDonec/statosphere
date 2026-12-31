import { deepEqual, equal, rejects } from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { pathToFileURL } from "node:url";
import { renderPage } from "../dist/library/index.js";
import { build } from "../src/build/index.ts";
import { openDev } from "./helpers/dev.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { buildOk, libraryFiles, loadLibrary } from "./helpers/library.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

type Modules = Readonly<Record<string, string>>;

const says = (of: string, what: string, imports = "", more = "export {};\n"): string => `${imports}(((globalThis as { log?: Record<string, string[]> }).log ??= {}).${of} ??= []).push("${what}");\n${more}`;
const has = (of: string, what: string, imports = ""): string => says(of, what, imports, `export const ${what} = 1;\n`);
const seen = (of: string): string => `export const seen = ((globalThis as unknown as { log?: Record<string, string[]> }).log?.${of} ?? []).join();\n`;

const cases: Readonly<Record<string, Modules>> = {
  bare: {
    "a.ts": 'export const list = ["a", "b"];\n',
    "b.ts": 'import { list } from "./a.ts";\nlist.push("cc");\n',
    "start.ts": 'import "./b.ts";\nimport { list } from "./a.ts";\nexport const seen = String(list.length);\n',
  },
  chain: {
    "a.ts": says("chain", "a"),
    "b.ts": says("chain", "b", 'import "./a.ts";\n'),
    "c.ts": says("chain", "c", 'import "./b.ts";\n'),
    "start.ts": `import "./c.ts";\n${seen("chain")}`,
  },
  unrelated: {
    "x.ts": has("unrelated", "x"),
    "y.ts": has("unrelated", "y"),
    "z.ts": has("unrelated", "z"),
    "start.ts": `import { z } from "./z.ts";\nimport { x } from "./x.ts";\nimport "./y.ts";\nexport const sum = x + z;\n${seen("unrelated")}`,
  },
  cycle: {
    "a.ts": says("cycle", "a", 'import { late } from "./b.ts";\n', "export const early = (): number => late;\n"),
    "b.ts": says("cycle", "b", 'import "./d.ts";\nimport { early } from "./a.ts";\n', "export const late = 2;\nexport const back = (): number => early();\n"),
    "c.ts": says("cycle", "c"),
    "d.ts": says("cycle", "d"),
    "start.ts": `import "./c.ts";\nimport { early } from "./a.ts";\nexport const two = early();\n${seen("cycle")}`,
  },
  ring: {
    "a.ts": says("ring", "a", 'import { b } from "./b.ts";\n', "export const a = (): number => b() + 1;\n"),
    "b.ts": says("ring", "b", 'import { c } from "./c.ts";\n', "export const b = (): number => c();\n"),
    "c.ts": says("ring", "c", 'import { a } from "./a.ts";\n', "export const c = (): number => 1;\nexport const round = (): number => a();\nexport const stop = (): string => {\n  throw new Error(\"stopped\");\n};\n"),
    "start.ts": `import { b } from "./b.ts";\nexport const one = b();\n${seen("ring")}`,
  },
  due: {
    "a.ts": says("due", "a", 'import { back } from "./b.ts";\n', "export const early = (): unknown => back;\n"),
    "b.ts": says("due", "b", 'import { early } from "./a.ts";\nimport "./c.ts";\n', "export const back = (): unknown => early;\n"),
    "c.ts": says("due", "c"),
    "d.ts": says("due", "d"),
    "start.ts": `import "./b.ts";\nimport "./d.ts";\n${seen("due")}`,
  },
  waits: {
    "x.ts": `${says("waits", "x1")}await new Promise((done) => setTimeout(done, 5));\n${says("waits", "x2", "", "")}`,
    "a.ts": says("waits", "a"),
    "start.ts": `import "./x.ts";\nimport "./a.ts";\n${seen("waits")}`,
  },
  packaged: {
    "a.ts": says("packaged", "a"),
    "z.ts": says("packaged", "z"),
    "start.ts": `import "./z.ts";\nimport "tells";\nimport "./a.ts";\n${seen("packaged")}`,
  },
  passed: {
    "a.ts": has("passed", "a"),
    "z.ts": says("passed", "z"),
    "all.ts": 'import "./z.ts";\nexport { a } from "./a.ts";\n',
    "start.ts": `import { a } from "./all.ts";\nexport const one = a;\n${seen("passed")}`,
  },
};

const styled: Modules = { "z.ts": says("styled", "z"), "a.ts": says("styled", "a"), "look.css": ".look { color: red }\n", "start.ts": `import "./z.ts";\nimport "./look.css";\nimport "./a.ts";\n${seen("styled")}` };
const tells = { "node_modules/tells/package.json": '{ "name": "tells", "version": "1.0.0", "type": "module", "exports": "./index.js" }', "node_modules/tells/index.js": '((globalThis.log ??= {}).packaged ??= []).push("tells");\n' };

const at = (name: string, modules: Modules): Record<string, string> => Object.fromEntries(Object.entries(modules).map(([file, text]) => [`src/${name}/${file}`, text]));
const all = { ...cases, styled };
const sources: Record<string, string> = Object.assign({}, ...Object.entries(all).map(([name, modules]) => at(name, modules)));
const expected = new Map<string, string>([["styled", "z,a"]]);
const site = `module-order-${process.pid}`;

async function asNode(): Promise<void> {
  const root = writeSite(`${site}-node`, { ...sources, ...tells, "package.json": '{ "type": "module" }' });
  for (const name of Object.keys(cases)) expected.set(name, ((await import(pathToFileURL(join(root, "src", name, "start.ts")).href)) as { seen: string }).seen);
  delete (globalThis as { log?: unknown }).log;
}

const pages = Object.fromEntries(Object.keys(all).flatMap((name) => ["", "-again"].map((more) => [`src/pages/${name}${more}.tsx`, `import { seen } from "../${name}/start.ts";\nexport default () => <main id="seen">{seen}</main>;\n`])));
const text = (html: string): string | undefined => /id="seen">([^<]*)</.exec(html)?.[1];
const files = { ...devFiles, "package.json": '{ "type": "module" }', ...sources, ...tells, ...pages, "src/pages/index.tsx": "export default () => <main>a</main>;\n" };

describe("the order in which the modules of the build run", () => {
  before(asNode);
  after(() => [site, `${site}-node`].forEach(removeSite));

  it("is that of ES modules in a build, on each page that shares them", async () => {
    const root = writeSite(site, files);
    const { ok, diagnostics } = await build({ root });
    deepEqual([ok, diagnostics], [true, []]);
    for (const [name, order] of expected) for (const more of ["", "-again"]) equal(`${name}: ${text(readFileSync(join(root, "dist", name + more, "index.html"), "utf8"))}`, `${name}: ${order}`);
  });

  it("is that of ES modules in dev, also after a change of one of them", async () => {
    const project = await openDev(writeSite(site, files));
    try {
      const shown = async (name: string): Promise<string | undefined> => text(await (await fetch(new URL(`/${name}/`, project.url))).text());
      for (const [name, order] of expected) equal(`${name}: ${await shown(name)}`, `${name}: ${order}`);
      await project.after(() => project.edit("src/bare/a.ts", '["a", "b"]', '["a", "b", "z"]'));
      equal(await shown("bare"), "4");
    } finally {
      await project.close();
    }
  });

  it("is that of ES modules in a library with several entries", async () => {
    const names = Object.keys(cases).filter((name) => name !== "packaged");
    const entries = Object.fromEntries(names.flatMap((name) => Object.keys(cases[name] as Modules).map((file) => [`${name}-${file.replace(".ts", "")}`, `src/${name}/${file}`])));
    const root = writeSite(site, {
      ...libraryFiles(sources),
      "src/index.tsx": `${names.map((name) => `import { seen as ${name} } from "./${name}/start.ts";\n`).join("")}export const Page = () => <html lang="en"><head><title>a</title></head><body>{[${names.map((name) => `"${name}: " + ${name}`).join(", ")}].join("; ")}</body></html>;\n`,
      "stato.config.ts": `export default { library: { entries: ${JSON.stringify({ index: "src/index.tsx", ...entries })} } };\n`,
    });
    await buildOk(root);
    const { library, module } = await loadLibrary<{ Page: () => unknown }>(root);
    const { html } = (await renderPage(library, module.Page, {}, { assets: "/a/" }));
    equal(/<body>(.*?)<\/body>/.exec(html)?.[1], names.map((name) => `${name}: ${expected.get(name)}`).join("; "));
  });

  it("is that of ES modules where the entries of a library share only some of them", async () => {
    const says = (what: string): string => `((globalThis as { shares?: string[] }).shares ??= []).push("${what}");\n`;
    const page = (name: string, imports: readonly string[]): string => `${imports.map((one) => `import "./${one}";\n`).join("")}const seen = (globalThis as { shares?: string[] }).shares?.join() ?? "";\nexport const ${name} = () => <html lang="en"><head><title>a</title></head><body>{seen}</body></html>;\n`;
    const orders = { index: ["p", "x", "q", "y", "r"], more: ["y", "x"], third: ["x", "q"], fourth: ["p", "r"] };
    const root = writeSite(site, {
      ...libraryFiles(Object.fromEntries(["p", "q", "r", "x", "y"].map((one) => [`src/${one}.ts`, says(one)]))),
      ...Object.fromEntries(Object.entries(orders).map(([name, order]) => [`src/${name}.tsx`, page("Page", order)])),
      "stato.config.ts": `export default { library: { entries: ${JSON.stringify(Object.fromEntries(Object.keys(orders).map((name) => [name, `src/${name}.tsx`])))} } };\n`,
    });
    await buildOk(root);
    try {
      const { library, module } = await loadLibrary<{ Page: () => unknown }>(root);
      const { html } = await renderPage(library, module.Page, {}, { assets: "/a/" });
      equal(/<body>(.*?)<\/body>/.exec(html)?.[1], orders.index.join());
    } finally {
      delete (globalThis as { shares?: unknown }).shares;
    }
  });

  it("is named where a circle of modules cannot follow it, as one of them waits", async () => {
    const says = (what: string): string => `export const ${what} = "${what}";\n((globalThis as { round?: string[] }).round ??= []).push("${what}");\n`;
    const circle = {
      ...devFiles,
      "src/a.ts": `import { back } from "./b.ts";\n${says("a")}export const early = (): unknown => back;\n`,
      "src/b.ts": `import { early } from "./a.ts";\nimport "./c.ts";\n${says("b")}export const back = (): unknown => early;\n`,
      "src/c.ts": `await null;\n${says("c")}`,
      "src/pages/index.tsx": 'import "../b.ts";\nexport default () => <main>a</main>;\n',
    };
    const { ok, diagnostics } = await build({ root: writeSite(site, circle) });
    deepEqual([ok, diagnostics.map(({ code, severity, file, message }) => [code, severity, file, message.split("\n")[0]])], [true, [["SS2021", "warning", "src/a.ts", "`src/c.ts` runs before `src/a.ts`, and by the order of the imports it is to run after it."]]]);
    const quiet = { ...circle, "src/a.ts": 'import { back } from "./b.ts";\nexport const early = (): unknown => back;\n', "src/b.ts": 'import { early } from "./a.ts";\nimport "./c.ts";\nexport const back = (): unknown => early;\n' };
    deepEqual((await build({ root: writeSite(site, quiet) })).diagnostics, []);
  });

  it("is that of ES modules beside a circle that waits, and each circle that waits is named", async () => {
    const circle = (name: string, last: string): Record<string, string> => {
      const says = (what: string): string => `((globalThis as unknown as { circles?: Record<string, string[]> }).circles ??= {}).${name} = [...((globalThis as unknown as { circles?: Record<string, string[]> }).circles?.${name} ?? []), "${what}"];\n`;
      return {
        [`src/${name}/a.ts`]: `import { back } from "./b.ts";\n${says("a")}export const early = (): unknown => back;\n`,
        [`src/${name}/b.ts`]: `import { early } from "./a.ts";\nimport "./c.ts";\n${says("b")}export const back = (): unknown => early;\n`,
        [`src/${name}/c.ts`]: `${last}${says("c")}export {};\n`,
        [`src/pages/${name}.tsx`]: `import "../${name}/b.ts";\nconst seen = (globalThis as unknown as { circles?: Record<string, string[]> }).circles?.${name}?.join();\nexport default () => <main id="seen">{seen}</main>;\n`,
      };
    };
    const root = writeSite(site, { ...devFiles, "package.json": '{ "type": "module" }', "src/pages/index.tsx": "export default () => <main>a</main>;\n", ...circle("alpha", "await null;\n"), ...circle("beta", ""), ...circle("gamma", "await null;\n"), ...circle("omega", "") });
    const { ok, diagnostics } = await build({ root });
    deepEqual([ok, diagnostics.map(({ code, file }) => `${code} ${file}`)], [true, ["SS2021 src/alpha/a.ts", "SS2021 src/gamma/a.ts"]]);
    deepEqual(["beta", "omega"].map((name) => text(readFileSync(join(root, "dist", name, "index.html"), "utf8"))), ["a,c,b", "a,c,b"]);
  });

  it("takes no further pass for a picture or data before a module, which do nothing as they load", async () => {
    const counted = globalThis as { passes?: number };
    const passes = async (imports: string): Promise<number | undefined> => {
      const page = `${imports}import "../b.ts";\nexport default () => <main><img src={String(pic)} alt="" />{data.length}</main>;\n`;
      delete counted.passes;
      const root = writeSite(site, {
        ...devFiles,
        "src/pic.svg": '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
        "src/data.json": "[1, 2]\n",
        "src/b.ts": says("data", "b"),
        "src/pages/index.tsx": 'import "../b.ts";\nexport default () => <main>a</main>;\n',
        "src/pages/about.tsx": page,
        "stato.config.ts": 'export default { site: "https://example.com", esbuildPlugins: [{ name: "count", setup: (build: { onStart(run: () => void): void }) => build.onStart(() => void ((globalThis as { passes?: number }).passes = ((globalThis as { passes?: number }).passes ?? 0) + 1)) }] };\n',
      });
      const { ok, diagnostics } = await build({ root });
      deepEqual([ok, diagnostics], [true, []]);
      return counted.passes;
    };
    equal(await passes('import pic from "../pic.svg";\nimport data from "../data.json";\n'), await passes("const pic = 1;\nconst data = [1];\n"));
  });

  it("leaves out an import that nothing uses, as TypeScript does", async () => {
    const root = writeSite(site, { ...devFiles, "src/a.ts": "export const a = 1;\nthrow new Error(\"loaded\");\n", "src/part.tsx": 'import { a } from "./a.ts";\nexport function Part() {\n  let a = $state(0);\n  return <button type="button" onClick={() => (a += 1)}>{a}</button>;\n}\n', "src/pages/index.tsx": 'import { Part } from "../part.tsx";\nexport default () => <main><Part /></main>;\n' });
    equal((await build({ root })).ok, true);
  });

  it("leaves the places of an error as they are, in a cycle too", async () => {
    const page = 'import { seen } from "../ring/start.ts";\nimport { stop } from "../ring/c.ts";\nexport default () => <main>{seen + stop()}</main>;\n';
    await rejects(build({ root: writeSite(site, { ...files, "src/pages/index.tsx": page }) }), ({ stack }: Error) => /src\/ring\/c\.ts:6:9[\s\S]*src\/pages\/index\.tsx:3:36/.test(stack ?? ""));
  });

  it("gives the files the same names in two builds", async () => {
    const root = writeSite(site, files);
    const once = async (): Promise<readonly string[]> => {
      await build({ root });
      return readdirSync(join(root, "dist"), { recursive: true, encoding: "utf8" }).filter((file) => file.includes(".")).sort().map((file) => `${file} ${readFileSync(join(root, "dist", file), "utf8")}`);
    };
    const first = await once();
    equal(first.length > 10, true);
    deepEqual(await once(), first);
  });
});
