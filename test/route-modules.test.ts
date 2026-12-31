import { deepEqual, equal } from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import { build } from "../src/build/index.ts";
import { openDev } from "./helpers/dev.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const site = `route-modules-${process.pid}`;
const fills = (name: string): Record<string, string> => ({
  [`src/${name}.ts`]: `import { list } from "./list.ts";\nlist.push("${name}");\nexport const ${name} = list.join();\n`,
  [`src/part-${name}.tsx`]: `import { ${name} } from "./${name}.ts";\nexport function Part() {\n  let n = $state(0);\n  return <button type="button" id="${name}" onClick={() => (n += 1)}>{n + ":" + ${name}}</button>;\n}\n`,
});
const page = (parts: readonly string[], up = "../"): string => `${parts.map((one) => `import { Part as ${one.toUpperCase()} } from "${up}part-${one}.tsx";\n`).join("")}export default () => <main>${parts.map((one) => `<${one.toUpperCase()} />`).join("")}</main>;\n`;
const files: Record<string, string> = {
  ...devFiles,
  "package.json": '{ "type": "module" }',
  "src/list.ts": 'export const list: string[] = ["own"];\n',
  "src/items.ts": 'export const items: string[] = [];\nexport const add = (item: string): number => items.push(item);\n',
  "src/opened.ts": 'let count = 0;\nexport const open = (): number => (count += 1);\nexport const opened = open();\n',
  ...fills("a"),
  ...fills("b"),
  ...fills("c"),
  "src/pages/index.tsx": 'import { add } from "../items.ts";\nadd("index");\nexport default () => <main>a</main>;\n',
  "src/pages/alpha.tsx": page(["a"]),
  "src/pages/back.tsx": page(["b", "a"]),
  "src/pages/beta.tsx": page(["b"]),
  "src/pages/both.tsx": page(["a", "b"]),
  "src/pages/menu.tsx": 'import { add, items } from "../items.ts";\nimport { opened } from "../opened.ts";\nadd("menu");\nexport default () => <main id="menu">{items.join() + opened}</main>;\n',
  "src/pages/more/_layout.tsx": 'import { Part } from "../../part-c.tsx";\nexport default ({ children }: { children?: unknown }) => <section><Part />{children}</section>;\n',
  "src/pages/more/[name].tsx": 'import { list } from "../../list.ts";\nimport { opened } from "../../opened.ts";\nimport { Part } from "../../part-b.tsx";\nexport const paths = () => list.map((name) => ({ params: { name }, props: { all: list.join("+") } }));\nexport default ({ props }: { props: { all: string } }) => <main id="menu"><Part />{props.all + opened}</main>;\n',
};
const expected: Readonly<Record<string, readonly string[]>> = {
  alpha: ["own,a"],
  beta: ["own,b"],
  both: ["own,a", "own,a,b"],
  back: ["own,b", "own,b,a"],
  menu: ["index,menu1"],
  "more/own": ["own,b,c", "own,b"],
};
const shown = (html: string): string[] => [...html.matchAll(/(?:<button[^>]*>\d+:|<main id="menu">(?=\w))([^<]*)/g)].map(([, text]) => text as string);
const moreOf = (html: string): string | undefined => /own\+[^<]*/.exec(html)?.[0];

const built = async (workers: number, more: Record<string, string> = {}): Promise<ReadonlyMap<string, string>> => {
  const root = writeSite(site, { ...files, ...more });
  const { ok, diagnostics } = await build({ root, workers });
  deepEqual([ok, diagnostics.map(({ code, file, message }) => `${code} ${file} ${message}`)], [true, []]);
  return new Map(readdirSync(join(root, "dist"), { recursive: true, encoding: "utf8" }).filter((file) => file.includes(".")).sort().map((file) => [file.replaceAll("\\", "/"), readFileSync(join(root, "dist", file), "utf8")]));
};

describe("the modules that a page is made with", () => {
  after(() => removeSite(site));

  it("are its own where another page's change what its script reads, with any number of workers", async () => {
    const one = await built(1);
    deepEqual(Object.fromEntries(Object.keys(expected).map((name) => [name, shown(one.get(`${name}/index.html`) ?? "")])), expected);
    deepEqual([moreOf(one.get("more/own/index.html") ?? ""), [...one.keys()].filter((file) => file.startsWith("more/"))], ["own+b+c1", ["more/b/index.html", "more/c/index.html", "more/own/index.html"]]);
    deepEqual(await built(4), one);
  });

  it("are the same in dev, also after an edit of the module that makes the change", async () => {
    const project = await openDev(writeSite(site, files));
    try {
      const pageOf = async (name: string): Promise<string> => (await fetch(new URL(`/${name}/`, project.url))).text();
      const all = async (): Promise<Record<string, string[]>> => Object.fromEntries(await Promise.all(Object.keys(expected).map(async (name) => [name, shown(await pageOf(name))] as const)));
      deepEqual(await all(), expected);
      equal(moreOf(await pageOf("more/own")), "own+b+c1");
      await project.after(() => project.edit("src/a.ts", 'list.push("a")', 'list.push("aa")'));
      deepEqual(await all(), { ...expected, alpha: ["own,aa"], both: ["own,aa", "own,aa,b"], back: ["own,b", "own,b,aa"] });
      await project.after(() => project.edit("src/list.ts", '"own"', '"new"'));
      deepEqual((await all()).beta, ["new,b"]);
    } finally {
      await project.close();
    }
  });

  it("are those of the build where an edit of a page turns the order of the modules round", async () => {
    const project = await openDev(writeSite(site, { ...devFiles, "package.json": files["package.json"] ?? "", "src/list.ts": files["src/list.ts"] ?? "", ...fills("a"), ...fills("b"), "src/pages/alpha.tsx": page(["a"]), "src/pages/back.tsx": page(["b", "a"]), "src/pages/both.tsx": page(["a", "b"]) }));
    const read = async (name: string): Promise<string[]> => shown(await (await fetch(new URL(`/${name}/`, project.url))).text());
    try {
      deepEqual(await read("back"), expected.back);
      await project.after(() => project.edit("src/pages/alpha.tsx", "part-a", "part-b"));
      deepEqual([await read("alpha"), await read("back"), await read("both")], [["own,b"], expected.back, expected.both]);
    } finally {
      await project.close();
    }
  });

  it("run in the order of their imports also where they come back to each other", async () => {
    const adds = (name: string, imports: string, more: string): string => `import { list } from "./list.ts";\n${imports}list.push("${name}");\nexport const ${name} = list.join();\n${more}`;
    const circle: Record<string, string> = {
      ...devFiles,
      "package.json": files["package.json"] ?? "",
      "src/list.ts": "export const list: string[] = [];\n",
      "src/d.ts": adds("d", 'import { c } from "./c.ts";\n', "export const own = c;\n"),
      "src/a.ts": adds("a", 'import "./c.ts";\nimport * as b from "./b.ts";\n', "export const ofB = () => b.b;\n"),
      "src/b.ts": adds("b", 'import "./c.ts";\nimport { a } from "./a.ts";\n', "export const ofA = () => a;\n"),
      "src/c.ts": adds("c", 'import * as a from "./a.ts";\nimport "./b.ts";\n', "export const ofA = () => a.a;\n"),
      "src/part-c.tsx": 'import { c } from "./c.ts";\nimport { d } from "./d.ts";\nexport function Part() {\n  let n = $state(0);\n  return <button type="button" onClick={() => (n += 1)}>{n + ":" + c + "|" + d}</button>;\n}\n',
      "src/pages/first.tsx": 'import "../b.ts";\nimport { a } from "../a.ts";\nexport default () => <main>{a}</main>;\n',
      "src/pages/second.tsx": page(["c"]),
    };
    const root = writeSite(site, circle);
    const { ok, diagnostics } = await build({ root });
    deepEqual([ok, diagnostics, shown(readFileSync(join(root, "dist/second/index.html"), "utf8"))], [true, [], ["b,a,c|b,a,c,d"]]);
  });

  it("are found for every kind of client code that reads the value", async () => {
    const more: Record<string, string> = {
      "src/states.tsx": 'import { list } from "./list.ts";\nexport function States({ kind }: { kind: "one" | "two" }) {\n  let n = $state(0);\n  if (kind === "one") return <button type="button" onClick={() => (n += 1)}>{n + ":" + list.join()}</button>;\n  return <p><button type="button" onClick={() => (n += 2)}>{n + ":" + list.join()}</button></p>;\n}\n',
      "src/tagged.tsx": 'import { list } from "./list.ts";\nexport function Tagged({ as: As = "button" }: { as?: "button" | "div" }) {\n  let n = $state(0);\n  return <As onClick={() => (n += 1)}>{n + ":" + list.join()}</As>;\n}\n',
      "src/words.ts": 'import { list } from "./list.ts";\nexport const words = $store({ text: list.join() });\n',
      "src/worded.tsx": 'import { words } from "./words.ts";\nexport function Worded() {\n  return <button type="button" onClick={() => (words.text += "!")}>{"0:" + words.text}</button>;\n}\n',
      "src/pages/forms.tsx": 'import "../b.ts";\nimport { States } from "../states.tsx";\nimport { Part } from "../part-b.tsx";\nexport default () => <main><States kind="two" /><Part /></main>;\n',
      "src/pages/store.tsx": 'import { Part } from "../part-b.tsx";\nimport { Worded } from "../worded.tsx";\nexport default () => <main><Part /><Worded /></main>;\n',
      "src/pages/tags.tsx": 'import { Part } from "../part-b.tsx";\nimport { Tagged } from "../tagged.tsx";\nexport default () => <main><Part /><Tagged as="button" /></main>;\n',
    };
    const wanted = { forms: ["own,b", "own,b"], store: ["own,b", "own,b"], tags: ["own,b"] };
    const texts = async (htmlOf: (name: string) => Promise<string> | string): Promise<Record<string, string[]>> => Object.fromEntries(await Promise.all(Object.keys(wanted).map(async (name) => [name, shown(await htmlOf(name)).slice(0, name === "tags" ? 1 : 2)] as const)));
    const made = await built(2, more);
    deepEqual(await texts((name) => made.get(`${name}/index.html`) ?? ""), wanted);
    const project = await openDev(writeSite(site, { ...files, ...more }));
    try {
      deepEqual(await texts(async (name) => (await fetch(new URL(`/${name}/`, project.url))).text()), wanted);
    } finally {
      await project.close();
    }
  });

  it("are found beside a component that no page shows and no browser can load", async () => {
    const more = {
      "node_modules/only-node/package.json": '{ "name": "only-node", "version": "1.0.0", "type": "module", "exports": { "types": "./index.d.ts", "node": "./index.js" } }',
      "node_modules/only-node/index.d.ts": "export declare const word: () => string;\n",
      "node_modules/only-node/index.js": 'export const word = () => "w";\n',
      "src/broken.tsx": 'import { word } from "only-node";\nexport function Broken() {\n  return <button type="button" onClick={() => console.log(word())}>a</button>;\n}\n',
      "src/pages/beta.tsx": `import { Broken } from "../broken.tsx";\n${page(["b"])}export const kept = Broken;\n`,
    };
    const made = await built(1, more);
    deepEqual(shown(made.get("beta/index.html") ?? ""), expected.beta);
  });

  it("are judged for each page: a change that a page makes and its scripts do not is refused there alone", async () => {
    const root = writeSite(site, { ...files, "src/pages/alone.tsx": `import "../c.ts";\n${page(["a"])}` });
    const { ok, diagnostics } = await build({ root });
    deepEqual([ok, diagnostics.map(({ code, file, start }) => `${code} ${file} ${start}`)], [false, ["SS2022 src/c.ts 34"]]);
  });
});
