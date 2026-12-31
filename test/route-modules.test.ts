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
  return new Map(readdirSync(join(root, "dist"), { recursive: true, encoding: "utf8" }).filter((file) => file.includes(".")).sort().map((file) => [file, readFileSync(join(root, "dist", file), "utf8")]));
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

  it("are judged for each page: a change that a page makes and its scripts do not is refused there alone", async () => {
    const root = writeSite(site, { ...files, "src/pages/alone.tsx": `import "../c.ts";\n${page(["a"])}` });
    const { ok, diagnostics } = await build({ root });
    deepEqual([ok, diagnostics.map(({ code, file, start }) => `${code} ${file} ${start}`)], [false, ["SS2022 src/c.ts 34"]]);
  });
});
