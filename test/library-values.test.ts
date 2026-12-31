import { deepEqual, equal, match, rejects } from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import { renderPage } from "../dist/library/index.js";
import { build } from "../src/build/index.ts";
import type { LibraryManifest } from "../src/library/index.ts";
import { buildOk, libraryFiles, loadLibrary } from "./helpers/library.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

type Files = Readonly<Record<string, string>>;
type Page = (props: object) => unknown;

const site = `library-values-${process.pid}`;
const assets = { assets: "/a/" };

const pageOf = (imports: string, read: string): string => `${imports}
export function Count() {
  let n = $state(0);
  return <button type="button" onClick={() => { n = ${read}; }}>{n}</button>;
}
export const Page = () => <html lang="en"><head><title>a</title></head><body><Count /></body></html>;
`;
const list = "export const list: number[] = [];\n";
const fill = 'import { list } from "./list";\nconst fill = (to: number[]): void => { to.push(1); };\nfill(list);\n';

const held = "export const held = { seen: 1, list: [1] };\n";
const readFirst = (start: string, read = "start", imports = 'import { start } from "./start";\nimport "./fill";'): Files => ({
  "src/held.ts": held,
  "src/start.ts": `import { held } from "./held";\nexport const start = ${start};\n`,
  "src/fill.ts": 'import { held } from "./held";\nheld.seen += 1;\nheld.list.push(2);\n',
  "src/page.tsx": pageOf(imports, read),
});
const beside = (first: string, count = "", read = "list.length", order = "<First /><Count />"): Files => ({
  "src/list.ts": list,
  "src/fill.ts": `${fill}export const two = (): number => list.length;\n`,
  "src/first.tsx": 'import { two } from "./fill";\nexport function First() {\n  let n = $state(0);\n  return <button type="button" onClick={() => { n = two(); }}>{n}</button>;\n}\n',
  "src/count.tsx": `import { list } from "./list";\n${read === "start" ? "const start = [...list].length;\n" : ""}export function Count() {\n  let n = $state(0);\n  return <button type="button" onClick={() => { n = ${read}; }}>{n}</button>;\n}\n`,
  "src/page.tsx": `import "./fill";\nimport { First } from "./first";\nimport { Count } from "./count";\nexport const Page = () => <html lang="en"><head><title>a</title></head><body>${order.replace("<First", `<First${first}`).replace("<Count", `<Count${count}`)}</body></html>;\n`,
});

const refused: Readonly<Record<string, readonly [files: Files, place: string, name: string]>> = {
  "another module fills it": [{ "src/list.ts": list, "src/fill.ts": fill, "src/page.tsx": pageOf('import { list } from "./list";\nimport "./fill";', "list.length") }, "src/fill.ts:3:1", "list"],
  "its own module calls what fills it": [{ "src/page.tsx": pageOf(`${list}const fill = (to: number[]): void => { to.push(1); };\nfill(list);`, "list.length") }, "src/page.tsx:3:1", "list"],
  "a function reads what its module keeps": [
    { "src/list.ts": "const kept: number[] = [];\nexport const size = (): number => kept.length;\nexport const add = (): void => { kept.push(1); };\n", "src/fill.ts": 'import { add } from "./list";\nadd();\n', "src/page.tsx": pageOf('import { size } from "./list";\nimport "./fill";', "size()") },
    "src/fill.ts:2:1",
    "kept",
  ],
  "a handler of an object is set again": [
    { "src/list.ts": "export const formats = { pick: (): number => 0 };\n", "src/fill.ts": 'import { formats } from "./list";\nconst arm = (all: { pick: () => number }): void => { all.pick = () => 1; };\narm(formats);\n', "src/page.tsx": pageOf('import { formats } from "./list";\nimport "./fill";', "formats.pick()") },
    "src/fill.ts:3:1",
    "formats",
  ],
  "a function sets it": [{ "src/list.ts": "export let size = 0;\nexport const go = (): void => { size = 1; };\n", "src/fill.ts": 'import { go } from "./list";\ngo();\n', "src/page.tsx": pageOf('import { size } from "./list";\nimport "./fill";', "size") }, "src/fill.ts:2:1", "size"],
  "another name for it was made before": [readFirst("held.list", "start.length"), "src/fill.ts:3:1", "held"],
  "a module copies it after the change": [readFirst("held.seen", "start", 'import "./fill";\nimport { start } from "./start";'), "src/fill.ts:2:1", "held"],
  "only a script that comes later changes it too": [beside(' load="visible"'), "src/fill.ts:3:1", "list"],
};

const quiet: Readonly<Record<string, Files>> = {
  "a value that nothing changes": { "src/list.ts": "export const list: number[] = [1];\n", "src/page.tsx": pageOf('import { list } from "./list";', "list.length") },
  "a change for the server on purpose": { "src/list.ts": list, "src/fill.ts": 'import { list } from "./list";\nif (typeof window === "undefined") list.push(1);\n', "src/page.tsx": pageOf('import { list } from "./list";\nimport "./fill";', "list.length") },
  "a module that the script runs whole": { "src/list.ts": list, "src/fill.ts": `${fill}export const two = (): number => list.length;\n`, "src/page.tsx": pageOf('import { list } from "./list";\nimport { two } from "./fill";', "list.length + two()") },
  "a cache that a call fills": {
    "src/list.ts": "const cache = new Map<number, number>();\nexport const twice = (x: number): number => { if (!cache.has(x)) cache.set(x, x * 2); return cache.get(x) ?? 0; };\n",
    "src/fill.ts": 'import { twice } from "./list";\nexport const four = twice(2);\n',
    "src/page.tsx": pageOf('import { twice } from "./list";\nimport { four } from "./fill";', "twice(3) + four"),
  },
  "a value that a script read before": { "src/list.ts": `${list}export const size = list.length;\n`, "src/fill.ts": fill, "src/page.tsx": pageOf('import { size } from "./list";\nimport "./fill";', "size") },
  "a member beside one that changes": { "src/list.ts": 'export const stats = { seen: 0, word: "v" };\n', "src/fill.ts": 'import { stats } from "./list";\nstats.seen += 1;\n', "src/page.tsx": pageOf('import { stats } from "./list";\nimport "./fill";', "stats.word.length") },
  "a list that a script only writes to": { "src/list.ts": "const list: number[] = [];\nexport const add = (n: number): number => { list.push(n); return n; };\n", "src/fill.ts": 'import { add } from "./list";\nadd(1);\n', "src/page.tsx": pageOf('import { add } from "./list";\nimport "./fill";', "add(2)") },
  "a number that a module of the script copied before the change": readFirst("held.seen"),
  "a list that a module of the script copied before the change": readFirst("[...held.list]", "start.length"),
  "a text that a module of the script made before the change": readFirst("JSON.stringify(held.list)", "start.length"),
  "a value that another script of the page changes too": beside(""),
  "a value that a first script of the page changes before a later one reads it": beside("", ' load="visible"'),
  "a value that a script reads at load after another one has changed it": beside("", "", "start", "<Count /><First />"),
  "a value that no script keeps": { "src/list.ts": list, "src/fill.ts": fill, "src/page.tsx": pageOf('import { list } from "./list";\nimport "./fill";\nexport const Size = () => <i>{list.length}</i>;', "n + 1") },
};

const built = async (files: Files, name = site, own = "@acme/blocks"): Promise<{ library: LibraryManifest; module: { Page: Page; Fine?: Page; add?: () => void }; code: string }> => {
  const root = writeSite(name, libraryFiles({ "src/index.ts": 'export { Page } from "./page";\n', ...files }, "", own));
  await buildOk(root);
  const dist = join(root, "dist");
  const code = readdirSync(dist, { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".js") && !file.startsWith("_stato")).map((file) => readFileSync(join(dist, file), "utf8")).join("\n");
  return { ...(await loadLibrary<{ Page: Page; Fine?: Page; add?: () => void }>(root)), code };
};

describe("a value of a library that the server has changed", () => {
  after(() => removeSite(site));

  for (const [name, [files, place, value]] of Object.entries(refused)) {
    it(`stops each page where a script keeps it and ${name}`, async () => {
      const { library, module } = await built(files);
      for (let at = 0; at < 2; at += 1) {
        await rejects(renderPage(library, module.Page, {}, assets), (error: Error & { code?: string }) => {
          equal(error.code, "SS2022");
          match(error.message, new RegExp(`^SS2022 {2}${place.replaceAll(".", "\\.")}$`, "m"));
          match(error.message, new RegExp(`Client code reads \`${value}\`, which the statement in line \\d+ changed as the module loaded`));
          return true;
        });
      }
    });
  }

  for (const [name, files] of Object.entries(quiet)) {
    it(`says nothing of ${name}`, async () => {
      const { library, module } = await built(files);
      deepEqual((await renderPage(library, module.Page, {}, assets)).warnings, []);
    });
  }

  const copied = (first: string, count: string, isBefore = true): Files => {
    const button = (name: string, imports: string, read: string): string => `${imports}export function ${name}() {\n  let n = $state(0);\n  return <button type="button" onClick={() => { n = ${read}; }}>{n}</button>;\n}\n`;
    const modules = ['import "./start";\n', 'import "./fill";\n'];
    return {
      ...readFirst("held.seen"),
      "src/fill.ts": 'import { held } from "./held";\nheld.seen += 1;\nexport const two = (): number => held.seen;\n',
      "src/first.tsx": button("First", 'import { two } from "./fill";\n', "two()"),
      "src/count.tsx": button("Count", 'import { start } from "./start";\n', "start"),
      "src/page.tsx": `${(isBefore ? modules : modules.reverse()).join("")}${isBefore ? 'import { First } from "./first";\nimport { Count } from "./count";\n' : 'import { Count } from "./count";\nimport { First } from "./first";\n'}export const Page = () => <html lang="en"><head><title>a</title></head><body><First${first} /><Count${count} /></body></html>;\n`,
    };
  };
  const visible = ' load="visible"';

  for (const [name, files, code, said] of [
    ["starts later than the one that changes it", copied("", visible), "SS2027", "The program ran src/start.ts before line 2 of src/fill.ts. In the browser the script of `<First>`, with src/fill.ts, starts before that of `<Count>`, so"],
    ["starts later, as the one that changes it", copied(visible, visible), "SS2027", "The program ran src/start.ts before line 2 of src/fill.ts. In the browser `<Count>` brings the one and `<First>` the other, and on this page they do not surely start in that order, so"],
    ["starts with the page, and the change comes later", copied(visible, "", false), "SS2022", "The browser runs it only with a script that needs it, as that of `<First>`. Where no such script has started, that of `<Count>` would have"],
  ] as const) {
    it(`stops a page where a module copies the value and its script ${name}`, async () => {
      const { library, module } = await built(files);
      await rejects(renderPage(library, module.Page, {}, assets), (error: Error & { code?: string }) => {
        equal(error.code, code);
        equal(`${said} ${error.message.includes(said)}`, `${said} true`);
        return true;
      });
    });
  }

  const unrun = (count: string, jsx: string, order: readonly string[]): Files => ({
    "src/held.ts": held,
    "src/start.ts": 'import { held } from "./held";\nexport const start = held.seen;\n',
    "src/fill.ts": 'import { held } from "./held";\nheld.seen += 1;\nexport const two = "done";\n',
    "src/first.tsx": 'import { two } from "./fill";\nexport function First() {\n  let n = $state(0);\n  return <button type="button" onClick={() => { n = two.length; }}>{n}</button>;\n}\n',
    "src/count.tsx": count,
    "src/page.tsx": `${order.join("")}export const Page = () => <html lang="en"><head><title>a</title></head><body>${jsx}</body></html>;\n`,
  });
  const shows = (imports: string, shown: string, handler = "n += 1"): string => `${imports}export function Count() {\n  let n = $state(0);\n  return <button type="button" onClick={() => { ${handler}; }}>{n + ":" + ${shown}}</button>;\n}\n`;
  const [take, own] = ['import { start } from "./start";\n', 'import { held } from "./held";\n'];
  const [first, count, fills] = ['import { First } from "./first";\n', 'import { Count } from "./count";\n', 'import "./fill";\n'];
  for (const [name, files, code] of [
    ["the value itself is shown", unrun(shows(own, "held.seen"), "<First /><Count />", [first, count]), "SS2028"],
    ["a copy made after it is shown", unrun(shows(take, "start"), "<First /><Count />", [first, count]), "SS2028"],
    ["a copy made before it is shown", unrun(shows(take, "start"), "<First /><Count />", [count, first]), undefined],
    ["a copy is read in a handler, and its script comes later", unrun(shows(take, '"y"', "n = start"), '<First /><Count load="visible" />', [count, first]), "SS2027"],
    ["the copy that a handler reads imports the change itself", { ...unrun(shows(take, '"y"', "n = start"), "<First /><Count />", [count, first]), "src/start.ts": 'import "./fill";\nimport { held } from "./held";\nexport const start = held.seen;\n' }, undefined],
    ["the page brings the change", unrun(shows(own, "held.seen"), "<First /><Count />", [fills, first, count]), undefined],
    ["the one that changes it is not on the page", unrun(shows(own, "held.seen"), "<Count />", [first, count]), undefined],
  ] as const) {
    it(`${code === undefined ? "says nothing" : `warns with ${code}`} where only client code needs the change and ${name}`, async () => {
      const { library, module } = await built(files);
      const { warnings } = await renderPage(library, module.Page, {}, assets);
      deepEqual(warnings.map((one) => one.code), code === undefined ? [] : [code]);
      if (code !== undefined) match(warnings[0]?.message ?? "", /src\/fill\.ts:2:1/);
    });
  }

  it("warns as the library is built where a mount may hold both", async () => {
    const folder = `${site}-unrun-mount`;
    const { "stato.config.ts": config = "", ...files } = libraryFiles({ "src/index.ts": 'export { Page } from "./page";\n', ...unrun(shows(own, "held.seen"), "<First /><Count />", [first, count]) });
    after(() => removeSite(folder));
    const { diagnostics } = await build({ root: writeSite(folder, { ...files, "stato.config.ts": config.replace("library: {", "library: { mount: true,") }) });
    deepEqual(diagnostics.map(({ code, severity, file, message }) => [code, severity, file, message.split("\n")[0]]), [["SS2028", "warning", "src/fill.ts", "The page shows `held` without the change of `held.seen += 1;` in line 2, which only the browser runs."]]);
  });

  for (const isBefore of [true, false]) {
    it(`starts the scripts of a page in the order of the modules where one copies the value ${isBefore ? "before" : "after"} the change`, async () => {
      const { library, module } = await built(copied("", "", isBefore));
      const { html, warnings } = await renderPage(library, module.Page, {}, assets);
      deepEqual(warnings, []);
      const order = [...html.matchAll(/from"\/a\/(?:[^"]*\/)?(first|count)-/g)].map(([, one]) => one);
      deepEqual(order, isBefore ? ["count", "first"] : ["first", "count"]);
    });
  }

  it("says nothing of a page whose script does not keep the value, beside one that does", async () => {
    const other = "export function Other() {\n  let n = $state(0);\n  return <button type=\"button\" onClick={() => { n = rest.length; }}>{n}</button>;\n}\nexport const Fine = () => <html lang=\"en\"><head><title>a</title></head><body><Other /></body></html>;\n";
    const { library, module } = await built({
      "src/index.ts": 'export { Fine, Page } from "./page";\n',
      "src/list.ts": `${list}export const rest: number[] = [1, 2];\n`,
      "src/fill.ts": fill,
      "src/page.tsx": pageOf('import { list, rest } from "./list";\nimport "./fill";', "list.length + rest.length") + other,
    });
    await rejects(renderPage(library, module.Page, {}, assets), /Client code reads `list`/);
    deepEqual((await renderPage(library, module.Fine as Page, {}, assets)).warnings, []);
  });

  it("adds nothing to a library whose scripts keep no such value", async () => {
    const helper = { "src/page.tsx": pageOf("const next = (n: number): number => n + 1;", "next(n)") };
    for (const files of [quiet["a value that no script keeps"] as Files, helper]) {
      const { library, code } = await built(files);
      equal("kept" in library, false);
      equal(/\$noted|\$passed|\$class|stato:/.test(code), false);
    }
  });

  it("is a warning where the program or a page changes it later, and the page is the same", async () => {
    const { library, module } = await built({ "src/index.ts": 'export { Page } from "./page";\nexport { add } from "./list";\n', "src/list.ts": `${list}export const add = (): void => { list.push(1); };\n`, "src/page.tsx": pageOf('import { list } from "./list";', "list.length") });
    const first = await renderPage(library, module.Page, {}, assets);
    deepEqual(first.warnings, []);
    module.add?.();
    const { warnings, ...page } = await renderPage(library, module.Page, {}, assets);
    deepEqual(warnings.map(({ code }) => code), ["SS2023"]);
    match(warnings[0]?.message ?? "", /^SS2023 {2}src\/list\.ts:1:1$/m);
    match(warnings[0]?.message ?? "", /Client code reads `list`, which this program changed after its module had loaded/);
    const { warnings: _none, ...same } = first;
    deepEqual(page, same);
  });

  for (const prop of ["fn", "onPick"]) {
    it(`is a warning where the program sets a function again later that a use gives as ${prop}`, async () => {
      const { library, module } = await built({
        "src/index.ts": 'export { Page } from "./page";\nexport { add } from "./list";\n',
        "src/list.ts": "export const formats = { pick: (): number => 0 };\nexport const add = (): void => { formats.pick = () => 1; };\n",
        "src/page.tsx": `import { formats } from "./list";
export function Leaf({ ${prop} }: { ${prop}: () => number }) {
  let n = $state(0);
  return <button type="button" onClick={() => { n = ${prop}(); }}>{n}</button>;
}
export const Page = () => <html lang="en"><head><title>a</title></head><body><Leaf ${prop}={formats.pick} /></body></html>;
`,
      });
      const { html } = await renderPage(library, module.Page, {}, assets);
      module.add?.();
      const page = await renderPage(library, module.Page, {}, assets);
      equal(page.html, html);
      deepEqual(page.warnings.map(({ message }) => /Client code reads `formats`, which this program changed after/.test(message)), [true]);
    });
  }

  it("says nothing with a manifest of an older version", async () => {
    const { library, module } = await built(refused["another module fills it"]?.[0] as Files);
    const { kept: _kept, ...older } = library;
    deepEqual((await renderPage(older, module.Page, {}, assets)).warnings, []);
  });
});
