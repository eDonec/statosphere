import { deepEqual, equal, match } from "node:assert/strict";
import { describe, it } from "node:test";
import { build } from "../src/build/index.ts";
import { early, type Files, filesOf, right, what, where, who, wrong } from "./helpers/changed-values.ts";
import { openDev } from "./helpers/dev.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const list = "const list: number[] = [1];\n";
const page = (source: string, read = "list.length"): string => `${source}\nexport default function Page() { let n = $state(0); return <main><button type="button" onClick={() => { n += 1; }}>{n}</button><i>{n + ":" + ${read}}</i></main>; }\n`;
const listed = { "src/list.ts": "export const list: number[] = [1];\n" };
const filled = { ...listed, "src/fill.ts": 'import { list } from "./list.ts";\nconst go = (to: number[]) => { to.push(2); };\ngo(list);\n' };

let count = 0;
async function found(source: string, more: Readonly<Record<string, string>> = {}): Promise<string[]> {
  const site = `changed-by-build-${process.pid}-${count++}`;
  try {
    const { diagnostics } = await build({ root: writeSite(site, { ...devFiles, ...more, "src/pages/index.tsx": source }) });
    return diagnostics.map(({ code, severity, file, message }) => `${code} ${severity} ${file} ${message.split("\n")[0]}`);
  } finally {
    removeSite(site);
  }
}

const said = (name: string, text: string, line: number, severity = "error", file = "src/pages/index.tsx"): string[] => [`SS2022 ${severity} ${file} Client code reads \`${name}\`, which \`${text}\` in line ${line} changed as the module loaded.`];

const refused: Readonly<Record<string, readonly [source: string, name: string, text: string, line: number]>> = {
  "an object that holds it": [page(`${list}const box = { list };\nbox.list.push(2);`), "list", "box.list.push(2);", 3],
  "a property given later": [page(`${list}const hold: { at?: number[] } = {};\nhold.at = list;\nhold.at.push(2);`), "list", "hold.at.push(2);", 4],
  "a pattern": [page(`${list}const [first] = [list];\nfirst!.push(2);`), "list", "first!.push(2);", 3],
  "a callback by its name": [page(`${list}const add = (x: number) => { list.push(x); };\n[2].forEach(add);`), "list", "[2].forEach(add);", 3],
  "a method": [page(`${list}const o = { add() { list.push(2); } };\no.add();`), "list", "o.add();", 3],
  "a stored function": [page(`${list}const all = [() => { list.push(2); }];\nfor (const one of all) one();`), "list", "for (const one of all) one();", 3],
  "a parameter": [page(`${list}const go = (to: number[]) => { to.push(2); };\ngo(list)`), "list", "go(list);", 3],
  "a default of a parameter": [page(`${list}function go(to = list) { to.push(2); }\ngo();`), "list", "go();", 3],
  "a computed name": [page(`${list}const key = "push" as const;\nlist[key](2);`), "list", "list[key](2);", 3],
  "a constructor": [page(`${list}class A { constructor() { list.push(2); } }\nnew A();`), "list", "new A();", 3],
  "an object of a class": [page("class Box { n = 1; set(n: number) { this.n = n; } }\nconst box = new Box();\nbox.set(2);", "box.n"), "box", "box.set(2);", 3],
  "a list in an object of a class": [page("const Box = class { all: number[] = []; add(n: number) { this.all.push(n); } size() { return this.all.length; } };\nconst box = new Box();\nbox.add(2);", "box.size()"), "box", "box.add(2);", 3],
  "a name of a pattern": [page("let { size, other } = { size: 1, other: 2 };\nconst up = () => { size = 2; };\n[0].forEach(up);", "size + other"), "size", "[0].forEach(up);", 3],
  "a loop": [page(`${list}for (const one of [list]) one.push(2);`), "list", "for (const one of [list]) one.push(2);", 2],
  "a name that a callback assigns": [page("let size = 1;\nconst up = () => { size = 2; };\n[0].forEach(up);", "size"), "size", "[0].forEach(up);", 3],
  "a declaration": [page(`${list}const size = list.push(2);`), "list", "const size = list.push(2);", 2],
  "the last statement of the module": [`${page(list)}const go = (to: number[]) => { to.push(2); };\ngo(list)`, "list", "go(list);", 5],
};

describe("a change of a module-scope value that only the build sees", () => {
  for (const [name, [source, value, text, line]] of Object.entries(refused)) it(`is refused through ${name}`, async () => deepEqual(await found(source), said(value, text, line)));

  it("is refused for an import that the module changes", async () => deepEqual(await found(page('import { list } from "../list.ts";\nconst go = (to: number[]) => { to.push(2); };\ngo(list);'), listed), said("list", "go(list);", 3)));

  it("is refused where another module changes it that the browser does not load", async () => deepEqual(await found(page('import { list } from "../list.ts";\nimport "../fill.ts";'), filled), said("list", "go(list);", 3, "error", "src/fill.ts")));

  it("builds where the browser loads the module that changes it", async () => deepEqual(await found(page('import { list } from "../list.ts";\nimport { full } from "../fill.ts";', "list.length + full"), { ...filled, "src/fill.ts": `${filled["src/fill.ts"]}export const full = 1;\n` }), []));

  it("is a warning where a declaration calls a function that changes it", async () => deepEqual(await found(page(`${list}const add = (n: number) => { list.push(n); return n; };\nconst two = add(2);\nexport const three = two + 1;`)), said("list", "const two = add(2);", 3, "warning")));

  const builds: Readonly<Record<string, string>> = {
    "a cache that a declaration fills": page('const cache = new Map<number, string>();\nconst format = (n: number) => { const known = cache.get(n); if (known !== undefined) return known; cache.set(n, "<" + n); return "<" + n; };\nlet memo: string | undefined;\nconst once = () => (memo ??= "m");\nexport const first = format(1) + once();', "format(n) + once()"),
    "a value that client code does not read": page(`${list}const other: number[] = [];\nconst go = (to: number[]) => { to.push(2); };\ngo(other)`),
    "a value that only the build reads": `export ${list}const go = (to: number[]) => { to.push(2); };\ngo(list);\nexport default function Page() { let n = $state(0); return <main title={String(list.length)}><button type="button" onClick={() => { n += 1; }}>{n}</button></main>; }\n`,
    "a name of a pattern that client code does not read": page("let { size, other } = { size: 1, other: 2 };\nconst up = () => { size = 2; };\n[0].forEach(up);", "other"),
    "a call that changes nothing": page(`${list}const go = (to: number[]) => to.length;\ngo(list);`),
  };
  for (const [name, source] of Object.entries(builds)) it(`builds with ${name}`, async () => deepEqual(await found(source), []));

  const own = {
    "src/all.ts": `${list}let count = 0;
const cache = new Map<number, number>();
const first = () => list.at(-1);
export const size = () => list.length;
export function add(x: number) { list.push(x); }
export const inc = () => { count += 1; };
export const now = () => count;
export const api = { first: () => first() };
export const twice = (x: number) => { if (!cache.has(x)) cache.set(x, x * 2); return cache.get(x); };
`,
  };
  const reading = (names: string, read: string): string => page(`import "../fill.ts";\nimport { ${names} } from "../all.ts";`, read);
  const through: Readonly<Record<string, readonly [name: string, read: string, given: string, call: string]>> = {
    "a function": ["size", "size()", "add", "add(2);"],
    "a function of a name that is assigned": ["now", "now()", "inc", "inc();"],
    "a member that calls another function": ["api", "api.first()", "add", "add(2);"],
  };
  for (const [form, [name, read, given, call]] of Object.entries(through)) {
    it(`is refused for what a module keeps for itself, read through ${form}`, async () =>
      deepEqual(await found(reading(name, read), { ...own, "src/fill.ts": `import { ${given} } from "./all.ts";\n${call}\n` }), said(form === "a function of a name that is assigned" ? "count" : "list", call, 2, "error", "src/fill.ts")));
  }

  it("is refused for what a module keeps for itself where the page changes it", async () => deepEqual(await found(page('import { add, size } from "../all.ts";\nadd(2);', "size()"), own), said("list", "add(2);", 2)));

  it("builds with a cache of another module that a call fills", async () => deepEqual(await found(page('import { four } from "../fill.ts";\nimport { twice } from "../all.ts";', "twice(3) + four"), { ...own, "src/fill.ts": 'import { twice } from "./all.ts";\nexport const four = twice(2);\n' }), []));

  it("builds with a call that only reads what a module keeps for itself", async () => deepEqual(await found(page('import { one } from "../fill.ts";\nimport { size } from "../all.ts";', "size() + one"), { ...own, "src/fill.ts": 'import { size } from "./all.ts";\nexport const one = size();\n' }), []));

  const byTimer = "SS2024 warning src/all.ts Client code reads `list`, which a timer or a promise changed in the build after its module had loaded.";

  it("is a warning for a change by a promise of the module", async () =>
    deepEqual(await found(page('import { size } from "../all.ts";\nimport "../fill.ts";', "size()"), { ...own, "src/fill.ts": 'import { add } from "./all.ts";\nvoid Promise.resolve().then(() => add(2));\n' }), [byTimer]));

  const waiting: Readonly<Record<string, readonly [other: string, said: readonly string[], page?: string]>> = {
    "names the call after an await": ['import { add } from "./all.ts";\nawait Promise.resolve();\nadd(2);\nexport {};\n', said("list", "add(2);", 3, "error", "src/fill.ts")],
    "blames no await for a change by a promise": ['import { add } from "./all.ts";\nvoid Promise.resolve().then(() => add(2));\nawait new Promise((done) => setTimeout(done, 1));\nexport {};\n', [byTimer]],
    "blames no statement after a wait of another module": ['import { add } from "./all.ts";\nvoid Promise.resolve().then(() => add(2));\nawait new Promise((done) => setTimeout(done, 1));\nexport {};\n', [byTimer], 'import "../next.ts";\n'],
  };
  for (const [name, [fill, expected, more = ""]] of Object.entries(waiting)) {
    it(name, async () => deepEqual(await found(page(`import { size } from "../all.ts";\nimport "../fill.ts";\n${more}`, "size()"), { ...own, "src/fill.ts": fill, "src/next.ts": "const seen = new Set<number>();\nseen.add(1);\nexport {};\n" }), expected));
  }

  it("names the statement that holds JSX", async () => {
    const fill = 'import { add } from "./all.ts";\nconst both = (...all: unknown[]): number => all.length;\nexport const two = both(<i>x</i>, add(2));\nconst later = new Set<number>();\nlater.add(1);\n';
    match(String(await found(page('import { size } from "../all.ts";\nimport "../fill.tsx";', "size()"), { ...own, "src/fill.tsx": fill })), /`export const two = both\(.*in line 3/);
  });

  it("says what can be read by its name, where only a part changed", async () => {
    const site = `changed-by-build-${process.pid}-part`;
    const fixOf = async (read: string): Promise<string> => (await build({ root: writeSite(site, { ...devFiles, "src/pages/index.tsx": page('const stats = { seen: 0, word: "v" };\nconst up = () => { stats.seen += 1; };\n[0].forEach(up);', read) }) })).diagnostics[0]?.fix ?? "";
    try {
      match(await fixOf("Object.keys(stats).length"), / What did not change can be read by its name: `stats\.word`\.$/);
      match(await fixOf("stats.seen"), /make\(\);`\.$/);
    } finally {
      removeSite(site);
    }
  });

  it("blames no await of another page", async () => {
    const waits = 'import { add } from "./all.ts";\nvoid Promise.resolve().then(() => add(2));\nawait new Promise((done) => setTimeout(done, 1));\nexport {};\n';
    const other = "await Promise.resolve();\nexport {};\n";
    deepEqual(await found(page('import { size } from "../all.ts";\nimport "../fill.ts";', "size()"), { ...own, "src/fill.ts": waits, "src/other.ts": other, "src/pages/second.tsx": 'import "../other.ts";\nexport default () => <main>two</main>;\n' }), [byTimer]);
  });

  it("builds with an await that the browser runs too", async () => deepEqual(await found(page('import { size } from "../all.ts";\nimport { two } from "../fill.ts";', "size() + two"), { ...own, "src/fill.ts": 'import { add } from "./all.ts";\nconst later = async (): Promise<void> => { await Promise.resolve(); add(2); };\nawait later();\nexport const two = 2;\n' }), []));

  it("says how to write it", async () => {
    const site = `changed-by-build-${process.pid}-fix`;
    try {
      const { diagnostics } = await build({ root: writeSite(site, { ...devFiles, "src/pages/index.tsx": refused["a parameter"]?.[0] as string }) });
      match(diagnostics[0]?.fix ?? "", /const list = make\(\);/);
    } finally {
      removeSite(site);
    }
  });

  it("builds in dev too where another member changes, or the value was read before", async () => {
    const site = `changed-by-build-${process.pid}-early`;
    for (const name of ["a member beside one that a render changes", "read by its member before a render changes it", "a list that client code only writes to and a module changes"]) {
      const project = await openDev(writeSite(site, { ...devFiles, ...early[name] }));
      try {
        const page = await fetch(project.url);
        deepEqual([name, page.status, (await page.text()).includes("SS202")], [name, 200, false]);
      } finally {
        await project.close();
        removeSite(site);
      }
    }
  });

  it("is found in dev too where a page makes the change as it is rendered", async () => {
    const site = `changed-by-build-${process.pid}-late`;
    const files = filesOf(what.inside as (typeof what)[string], who.render as (typeof who)[string], where.handler as (typeof where)[string]);
    const project = await openDev(writeSite(site, { ...devFiles, ...files }));
    const isRefused = async (): Promise<boolean> => (await (await fetch(project.url)).text()).includes("which changed in the build as a page was rendered");
    try {
      equal(await isRefused(), true);
      equal(await isRefused(), true);
      await project.after(() => project.edit("src/pages/index.tsx", "  go();\n", ""));
      equal(await isRefused(), false);
      await project.after(() => project.edit("src/pages/index.tsx", "  return <i>", "  go();\n  return <i>"));
      equal(await isRefused(), true);
    } finally {
      await project.close();
      removeSite(site);
    }
  });

  it("is found in dev too, and goes with the edit that mends it", async () => {
    const site = `changed-by-build-${process.pid}-dev`;
    const source = page('import { list } from "../list.ts";\nimport "../fill.ts";');
    const { "src/fill.ts": fill } = filled;
    const project = await openDev(writeSite(site, { ...devFiles, ...filled, "src/pages/index.tsx": source }));
    const isRefused = async (): Promise<boolean> => (await (await fetch(project.url)).text()).includes("which `go(list);` in line 3 changed as the module loaded");
    try {
      equal(await isRefused(), true);
      await project.after(() => project.write("src/fill.ts", "export {};\n"));
      equal(await isRefused(), false);
      await project.after(() => project.write("src/fill.ts", fill));
      equal(await isRefused(), true);
      await project.after(() => project.write("src/list.ts", "export const list: number[] = [1, 3];\n"));
      equal(await isRefused(), true);
      await project.after(() => project.edit("src/pages/index.tsx", 'import "../fill.ts";', ""));
      equal(await isRefused(), false);
    } finally {
      await project.close();
      removeSite(site);
    }
  });
});

const inFolder = (files: Files, folder: string): Files =>
  Object.fromEntries(Object.entries(files).map(([file, text]) => (file === "src/pages/index.tsx" ? [`src/pages/${folder}.tsx`, text.replaceAll('"../', `"../${folder}/`)] : file.startsWith("src/pages/") ? [file.replace("src/pages/", `src/pages/${folder}/`), text.replaceAll('"../', `"../../${folder}/`)] : file.startsWith("node_modules/") ? [file, text] : [file.replace("src/", `src/${folder}/`), text])));

async function folders(name: string, sites: readonly Files[], workers?: number, isWhole = false): Promise<Map<number, string[]>> {
  const site = `changed-by-build-${process.pid}-${name}`;
  try {
    const { "src/pages/index.tsx": _own, ...base } = devFiles;
    const root = writeSite(site, { ...base, "package.json": '{ "type": "module" }', ...Object.assign({}, ...sites.map((files, at) => inFolder(files, `c${at}`))) });
    const said = new Map<number, string[]>();
    for (const { code, severity, file, message } of (await build({ root, ...(workers === undefined ? {} : { workers }) })).diagnostics) {
      const at = Number(/^src\/(?:pages\/)?c(\d+)/.exec(file)?.[1]);
      said.set(at, [...(said.get(at) ?? []), `${code} ${severity} ${isWhole ? message : message.split("\n")[0]}`]);
    }
    return said;
  } finally {
    removeSite(site);
  }
}

describe("a value that another place changes, wherever client code reads it", () => {
  const cells = Object.entries(what).flatMap(([value, one]) => Object.entries(who).flatMap(([actor, by]) => Object.entries(where).map(([place, at]) => ({ name: `${value} ${actor} ${place}`, value, actor, place, files: filesOf(one, by, at) }))));

  const kept: Readonly<Record<string, string>> = { replaced: "size", inside: "list", member: "formats", private: "kept", returned: "kept" };
  const later = (name: string): string => `SS2023 error Client code reads \`${name}\`, which changed in the build as a page was rendered.`;

  it("stops the build with the change, unless the browser runs that too or the page holds the value", async () => {
    const said = await folders("grid", cells.map(({ files }) => files));
    for (const [at, { name, value, actor, place }] of cells.entries()) {
      const text = `${actor === "called" ? "start()" : what[value]?.call};`;
      const line = actor === "called" || what[value]?.pre === undefined ? 2 : 3;
      const first = actor === "page" ? 1 : 0;
      const message = actor === "render" ? later(kept[value] ?? "") : `SS2022 error Client code reads \`${kept[value]}\`, which \`${text}\` in line ${line + first} changed as the module loaded.`;
      deepEqual(said.get(at), actor === "itself" || place === "hidden" ? undefined : [message], name);
    }
  });

  it("says the same with one worker as with several, and where one page of many makes the change", async () => {
    const picked = cells.filter(({ value, actor, place }) => value === "inside" && (actor === "render" || actor === "another") && place === "handler").map(({ files }) => files);
    const still = Array.from({ length: 6 }, (_, at): Files => ({ [`src/pages/index.tsx`]: `import { Part } from "../../c${at % 2}/part.tsx";\nexport default () => <main><Part /></main>;\n` }));
    const all = [...picked, ...still];
    const one = await folders("one", all, 1);
    equal(one.size, 2);
    for (const workers of [2, 5]) deepEqual(await folders(`many-${workers}`, all, workers), one);
  });

  it("builds where the value is read before the change, or another member changes", async () => deepEqual([...(await folders("early", Object.values(early)))].map(([at, said]) => [Object.keys(early)[at], said]), []));

  it("stops where a read comes after the change, or reads what changes", async () => {
    const said = await folders("wrong", Object.values(wrong).map(([, files]) => files));
    deepEqual(Object.entries(wrong).map(([name, [value]], at) => [name, said.has(at) && said.get(at)?.every((one) => new RegExp(`^SS202[23] error Client code reads \`(${value})\`, which `).test(one))]), Object.keys(wrong).map((name) => [name, true]));
  });

  it("builds right code", async () => deepEqual([...(await folders("right", Object.values(right)))].map(([at, said]) => [Object.keys(right)[at], said]), []));
});

describe("a value that is read as the modules load", () => {
  const held = { "src/held.ts": 'export const held: { seen: string; list: string[]; all: Map<string, string>; more?: string } = { seen: "b", list: ["a"], all: new Map([["a", "b"]]) };\nexport const change = (): void => { held.seen = "c"; held.list.push("c"); held.all.set("a", "c"); held.more = "c"; };\n' };
  const reads: Readonly<Record<string, string>> = { member: "held.seen", names: "Object.keys(held).length", spread: "[...held.list].length", object: "{ ...held.list }", get: 'held.all.get("a")', joined: "held.list.join()", branch: 'held.more ?? "none"' };
  const changes: Readonly<Record<string, readonly [other: string, jsx?: string, page?: string]>> = {
    module: ['import { change } from "./held.ts";\nchange();\nexport {};\n'],
    timer: ['import { change } from "./held.ts";\nsetTimeout(() => change(), 0);\nexport {};\n'],
    promise: ['import { change } from "./held.ts";\nvoid Promise.resolve().then(() => change());\nexport {};\n'],
    page: ["export {};\n", "<Change />", 'import { change } from "../held.ts";\nfunction Change() {\n  change();\n  return <i>x</i>;\n}\n'],
  };
  const places: Readonly<Record<string, readonly [part: string, more?: Files]>> = {
    handler: ['import { start } from "./start.ts";\nexport function Part() {\n  let n = $state("");\n  return <button type="button" onClick={() => (n = JSON.stringify(start))}>{n}</button>;\n}\n'],
    effect: ['import { start } from "./start.ts";\nexport function Part() {\n  let n = $state(0);\n  let m = $state("");\n  $effect(() => { m = n + JSON.stringify(start); });\n  return <button type="button" onClick={() => (n += 1)}>{m}</button>;\n}\n'],
    client: ['import { start } from "./start.ts";\nexport function Part() {\n  const me = $ref<HTMLElement>();\n  $client(() => { me.title = JSON.stringify(start); });\n  return <b ref={me}>x</b>;\n}\n'],
    behaviour: ['import show from "./show.client.ts";\nexport const Part = () => <b use={show}>x</b>;\n', { "src/show.client.ts": 'import { start } from "./start.ts";\nexport default (at: HTMLElement): void => { at.title = JSON.stringify(start); };\n' }],
    text: ['import { start } from "./start.ts";\nexport function Part() {\n  let n = $state(0);\n  return <button type="button" onClick={() => (n += 1)}>{n + JSON.stringify(start)}</button>;\n}\n'],
  };
  const site = (read: string, [other, jsx = "", own = ""]: readonly [string, string?, string?], [part, more = {}]: readonly [string, Files?], isFirst = false): Files => ({
    ...held,
    ...more,
    "src/start.ts": `import { held } from "./held.ts";\nexport const start = ${read};\n`,
    "src/other.ts": other,
    "src/part.tsx": part,
    "src/pages/index.tsx": `${isFirst ? 'import "../other.ts";\n' : ""}import { Part } from "../part.tsx";\n${isFirst ? "" : 'import "../other.ts";\n'}${own}export default () => <main>${jsx}<Part /></main>;\n`,
  });

  it("is right in the browser where the change comes later, also in a module that only the browser runs", async () => {
    const cells = Object.entries(reads).flatMap(([read, text]) => Object.entries(changes).flatMap(([by, change]) => Object.entries(places).map(([place, at]) => ({ name: `${read} ${by} ${place}`, files: site(text, change, at) }))));
    deepEqual([...(await folders("early-read", cells.map(({ files }) => files)))].map(([at, said]) => [cells[at]?.name, said]), []);
  });

  it("is right where another script of the page makes the change, which starts at once", async () => {
    const parts = {
      "src/list.ts": "export const list: string[] = [];\n",
      "src/first.ts": 'import { list } from "./list.ts";\nlist.push("first");\nexport const first = list.join(" ");\n',
      "src/last.ts": 'import { list } from "./list.ts";\nlist.push("last");\nexport const last = list.join(" ");\n',
      "src/one.tsx": 'import { first } from "./first.ts";\nexport function One() {\n  let n = $state(0);\n  return <button type="button" onClick={() => (n += 1)}>{n + first}</button>;\n}\n',
      "src/two.tsx": 'import { last } from "./last.ts";\nexport function Two() {\n  let n = $state(0);\n  return <button type="button" onClick={() => (n += 1)}>{n + last}</button>;\n}\n',
    };
    const at = (jsx: string): Files => ({ ...parts, "src/pages/index.tsx": `import "../first.ts";\nimport { One } from "../one.tsx";\nimport { Two } from "../two.tsx";\nexport default () => <main>${jsx}</main>;\n` });
    const cells = ["<One /><Two />", '<One /><Two load="visible" />', '<One load="visible" /><Two />', "<Two />", '<Two /><One load="visible" />'];
    const said = await folders("beside", cells.map(at));
    deepEqual(cells.map((_, cell) => said.get(cell)?.map((one) => one.slice(0, 12))), [undefined, undefined, ["SS2022 error"], ["SS2022 error"], ["SS2022 error"]]);
  });

  it("goes by the order of each page, and not by that of another one", async () => {
    const [change, handler] = [changes.module as readonly [string], places.handler as readonly [string]];
    const own = site(reads.member ?? "", change, handler, true);
    const folder = `changed-by-build-${process.pid}-orders`;
    const saidOf = async (first: string, second: string): Promise<number> => {
      const { "src/pages/index.tsx": _own, ...base } = devFiles;
      const { "src/pages/index.tsx": _page, ...modules } = own;
      const text = (order: string): string => `${order === "change" ? 'import "../other.ts";\n' : ""}import { Part } from "../part.tsx";\n${order === "read" ? 'import "../other.ts";\n' : ""}export default () => <main><Part /></main>;\n`;
      try {
        return (await build({ root: writeSite(folder, { ...base, ...modules, "src/pages/a.tsx": text(first), "src/pages/b.tsx": text(second) }) })).diagnostics.filter(({ code, severity }) => code === "SS2022" && severity === "error").length;
      } finally {
        removeSite(folder);
      }
    };
    deepEqual([await saidOf("read", "change"), await saidOf("change", "read"), await saidOf("read", "read"), await saidOf("read", "alone")], [1, 1, 0, 0]);
  });

  it("is refused where the change comes first, or where what it keeps changes with it", async () => {
    const [change, handler] = [changes.module as readonly [string], places.handler as readonly [string]];
    const kept: Readonly<Record<string, string>> = { whole: "held", list: "held.list", object: "{ ...held }", inside: "[held.list]", closure: "((to: typeof held) => ({ toJSON: () => to.seen }))(held)", sorted: "held.list.sort()" };
    const files = [...Object.values(reads).map((read) => site(read, change, handler, true)), ...Object.values(kept).map((read) => site(read, change, handler))];
    const said = await folders("late-read", files);
    deepEqual([...Object.keys(reads), ...Object.keys(kept)].map((name, at) => [name, said.get(at)?.every((one) => one.startsWith("SS2022 error Client code reads `held`, which "))]), [...Object.keys(reads), ...Object.keys(kept)].map((name) => [name, true]));
  });
});

describe("a change by a timer or a promise", () => {
  const starts: Readonly<Record<string, string>> = { timer: "setTimeout(() => { go(); }, 0);", promise: "void Promise.resolve().then(() => go());", chain: "void Promise.resolve().then(() => new Promise((done) => setTimeout(done, 2))).then(() => { setTimeout(go, 1); });", function: "const begin = (): void => { setTimeout(go, 0); };\nbegin();" };
  const value = "export const list: string[] = [\"a\"];\nexport const go = (): void => { list.push(\"b\"); };\nexport const tell = (): number => list.length;\n";
  const part = (body: string, state = ""): string => `import { tell } from "./value.ts";\nexport function Part() {\n  let n = $state(1);\n${state}  return <section><button type="button" onClick={() => { n += 1; }}>{n}</button>${body}</section>;\n}\n`;
  const places: Readonly<Record<string, string>> = {
    text: part("<b>{n + tell()}</b>"),
    attribute: part("<b title={String(n + tell())}>x</b>"),
    child: part("{n > 0 ? <b>{n + tell()}</b> : null}"),
    row: part("<div>{rows.map((row) => <b key={row}>{row + tell()}</b>)}</div>", "  let rows = $state([1]);\n  $client(() => { rows = [...rows, 2]; });\n"),
    handler: 'import { tell } from "./value.ts";\nexport function Part() {\n  let n = $state(1);\n  return <button type="button" onClick={() => { n = tell(); }}>{n}</button>;\n}\n',
  };
  const page = (first = "", jsx = ""): string => `import { Part } from "../part.tsx";\n${first}export default () => <main>${jsx}<Part /></main>;\n`;
  const held = (text: string, hold: string): string => `${text}export const paths = async () => {\n  ${hold};\n  return [{ params: { at: "x" } }];\n};\n`;
  const told = `${value.replace('list.push("b"); }', 'list.push("b"); done(); }')}let done = (): void => undefined;\nexport const ticked = new Promise<void>((resolve) => { done = resolve; });\n`;
  const cells = Object.entries(starts).flatMap(([start, text]) => Object.entries(places).map(([place, body]) => ({ name: `${start} ${place}`, text, body })));
  const late = (severity: string): string => (severity === "error" ? "SS2023 error Client code reads `list`, which changed in the build as a page was rendered." : "SS2024 warning Client code reads `list`, which a timer or a promise changed in the build after its module had loaded.");

  it("is right where the browser starts it too", async () => {
    const said = await folders("own-timer", cells.map(({ text, body }) => ({ "src/value.ts": `${value}${text}\n`, "src/part.tsx": body, "src/pages/index.tsx": page() })));
    deepEqual([...said].map(([at, said]) => [cells[at]?.name, said]), []);
  });

  it("is a warning where only the build starts it", async () => {
    const said = await folders("other-timer", cells.map(({ text, body }) => ({ "src/value.ts": told, "src/other.ts": `import { go } from "./value.ts";\n${text}\nexport {};\n`, "src/part.tsx": body, "src/pages/[at].tsx": held(page('import "../other.ts";\nimport { ticked } from "../value.ts";\n'), "await ticked") })));
    deepEqual(cells.map(({ name }, at) => [name, said.get(at)]), cells.map(({ name }) => [name, [late("warning")]]));
  });

  it("does not hide a change of the page beside it, which alone is refused", async () => {
    const change = 'import { go } from "../value.ts";\nfunction Change() {\n  go();\n  return <i>x</i>;\n}\n';
    const own = (value: string, hold: string): Files => ({ "src/value.ts": value, "src/part.tsx": places.text ?? "", "src/pages/[at].tsx": held(page(`import { ticked } from "../value.ts";\n${change}`, "<Change />"), hold) });
    const timer = (ms: number): string => `${value}export const ticked = new Promise<void>((done) => {\n  setTimeout(() => { go(); done(); }, ${ms});\n});\n`;
    const said = await folders("page-and-timer", [own(`${value}export const ticked = 0;\n`, "void ticked"), own(timer(0), "await ticked"), own(timer(60_000), "void ticked")]);
    deepEqual([0, 1, 2].map((at) => said.get(at)), [[late("error")], [late("warning")], undefined]);
  });

  it("does not hide a change of the page of another member than the timer changes, whether it comes before the page or after it", async () => {
    const stats = (ms: number): string => `export const stats = { seen: 0, word: "a" };\nexport const go = (): void => { stats.word = "b"; };\nexport const ticked = new Promise<void>((done) => {\n  setTimeout(() => { stats.seen += 1; done(); }, ${ms});\n});\n`;
    const change = 'import { go, ticked } from "../value.ts";\nfunction Change() {\n  go();\n  return <i>x</i>;\n}\n';
    const reading = (read: string): string => part("<b>{n + read}</b>").replace("{ tell }", "{ stats }").replace("n + read", `n + ":" + ${read}`);
    const cells = [["stats.word", "<Change />"], ["stats.seen", "<Change />"], ["stats.word", ""]] as const;
    const saidWhen = async (name: string, ms: number, hold: string): Promise<(string[] | undefined)[]> => {
      const said = await folders(name, cells.map(([read, jsx]): Files => ({ "src/value.ts": stats(ms), "src/part.tsx": reading(read), "src/pages/[at].tsx": held(page(change, jsx), hold) })));
      return cells.map((_, at) => said.get(at));
    };
    const word = [late("error").replace("`list`", "`stats`")];
    deepEqual(await saidWhen("page-beside-timer", 0, "await ticked"), [word, [late("warning").replace("`list`", "`stats`")], undefined]);
    deepEqual(await saidWhen("page-before-timer", 60_000, "void ticked"), [word, undefined, undefined]);
  });
});

describe("a value that a module copies as it loads, beside another script that changes it", () => {
  const loads = ["", ' load="visible"', ' load="idle"', ' load="interact"'];
  const button = (name: string, imports: string, read: string): string => `${imports}export function ${name}() {\n  let n = $state(0);\n  return <button type="button" onClick={() => (n += 1)}>{n + ":" + ${read}}</button>;\n}\n`;
  const files = (first: string, count: string, isBefore: boolean, isTurned: boolean): Files => {
    const modules = ['import "../start.ts";\n', 'import "../fill.ts";\n'];
    const parts = ['import { First } from "../first.tsx";\n', 'import { Count } from "../count.tsx";\n'];
    return {
      "src/held.ts": "export const held = { seen: 1 };\n",
      "src/start.ts": 'import { held } from "./held.ts";\nexport const start = held.seen;\n',
      "src/fill.ts": 'import { held } from "./held.ts";\nheld.seen += 1;\nexport const two = (): number => held.seen;\n',
      "src/first.tsx": button("First", 'import { two } from "./fill.ts";\n', "two()"),
      "src/count.tsx": button("Count", 'import { start } from "./start.ts";\n', "start"),
      "src/pages/index.tsx": `${[...(isBefore ? modules : modules.reverse()), ...(isTurned ? parts.reverse() : parts)].join("")}export default () => <main><First${first} /><Count${count} /></main>;\n`,
    };
  };
  const cells = loads.flatMap((first) => loads.flatMap((count) => [true, false].flatMap((isBefore) => [true, false].map((isTurned) => ({ name: `First${first}, Count${count}, copied ${isBefore ? "before" : "after"}${isTurned ? ", turned" : ""}`, first, count, isBefore, isTurned })))));

  it("is refused where the visitor decides which script comes first, and right where both start with the page", async () => {
    const said = await folders("copied-beside", cells.map(({ first, count, isBefore, isTurned }) => files(first, count, isBefore, isTurned)));
    const expected = ({ first, count, isBefore }: (typeof cells)[number]): readonly string[] | undefined => {
      if (count === "" ? first === "" || isBefore : first === "" && !isBefore) return undefined;
      return [isBefore ? "SS2027 error `start` takes `held` as its module loads, and a script of another component changes it, before or after." : "SS2022 error Client code reads `held`, which `held.seen += 1;` in line 2 changed as the module loaded."];
    };
    deepEqual(cells.map(({ name }, at) => [name, said.get(at)]), cells.map((cell) => [cell.name, expected(cell)]));
  });

  it("is judged for each change, where a second one comes in another script", async () => {
    const third = (load: string): Files => {
      const own = files("", ' load="visible"', false, false);
      return {
        ...own,
        "src/fill.ts": 'import { held } from "./held.ts";\nheld.seen += 1;\nexport const two = "done";\n',
        "src/first.tsx": button("First", 'import { two } from "./fill.ts";\n', "two"),
        "src/last.ts": 'import { held } from "./held.ts";\nheld.seen += 10;\nexport const three = "done";\n',
        "src/third.tsx": button("Third", 'import { three } from "./last.ts";\n', "three"),
        "src/pages/index.tsx": (own["src/pages/index.tsx"] ?? "").replace("export default", 'import { Third } from "../third.tsx";\nexport default').replace("</main>", `<Third${load} /></main>`),
      };
    };
    const said = await folders("copied-twice", [third(' load="interact"'), third("")]);
    const once = ["SS2027 error `start` takes `held` as its module loads, and a script of another component changes it, before or after."];
    deepEqual([0, 1].map((at) => said.get(at)), [once, once]);
  });

  it("is no question where the order is the same whichever script comes first", async () => {
    const map = (start: string, page: readonly string[], jsx: string): Files => ({
      "src/held.ts": 'const all = new Map([["seen", "a"]]);\nexport { all };\n',
      "src/start.ts": `${start}import { all } from "./held.ts";\nexport const start = [...all.values()].join("");\n`,
      "src/fill.ts": 'import { all } from "./held.ts";\nall.set("seen", all.get("seen") + "b");\nexport const two = "done";\n',
      "src/first.tsx": button("First", 'import { two } from "./fill.ts";\n', "two"),
      "src/count.tsx": button("Count", 'import { start } from "./start.ts";\n', "start"),
      "src/pages/index.tsx": `${page.join("")}export default () => <main>${jsx}</main>;\n`,
    });
    const [start, fill, First, Count] = ['import "../start.ts";\n', 'import "../fill.ts";\n', 'import { First } from "../first.tsx";\n', 'import { Count } from "../count.tsx";\n'] as const;
    const pages: Readonly<Record<string, Files>> = {
      "both share the module of the value, the change first": map("", [fill, Count, First], "<First /><Count />"),
      "both share the module of the value, the copy first": map("", [start, First, Count], "<First /><Count />"),
      "the copy brings the change itself": map('import "./fill.ts";\n', [First, Count], '<First load="visible" /><Count load="idle" />'),
    };
    const said = await folders("copied-known", Object.values(pages));
    deepEqual(Object.keys(pages).map((name, at) => [name, said.get(at)]), Object.keys(pages).map((name) => [name, undefined]));
  });

  it("says in which order the build ran the two and in which the browser runs them", async () => {
    const [start, fill, First, Count] = ['import "../start.ts";\n', 'import "../fill.ts";\n', 'import { First } from "../first.tsx";\n', 'import { Count } from "../count.tsx";\n'] as const;
    const inHandler = (name: string, imports: string, read: string): string => button(name, imports, '"x"').replace("n += 1", `n = Number(${read})`);
    const page = (imports: readonly string[], jsx = "<First /><Count />"): string => `${imports.join("")}export default () => <main>${jsx}</main>;\n`;
    const own = (imports: readonly string[], count = ""): Files => ({
      ...files("", "", true, false),
      "src/first.tsx": inHandler("First", 'import { two } from "./fill.ts";\n', "two()"),
      "src/count.tsx": inHandler("Count", 'import { start } from "./start.ts";\n', "start"),
      "src/pages/index.tsx": page(imports, `<First /><Count${count} />`),
    });
    const third: Files = {
      ...own([]),
      "src/count.tsx": button("Count", 'import { start } from "./start.ts";\n', "start"),
      "src/third.tsx": button("Third", 'import { two } from "./fill.ts";\n', "two()"),
      "src/pages/index.tsx": page([First, Count, 'import { Third } from "../third.tsx";\n'], "<First /><Count /><Third />"),
    };
    const both = { ...own([start, fill, Count]), "src/count.tsx": inHandler("Count", 'import { two } from "./fill.ts";\nimport { start } from "./start.ts";\n', "two() + start"), "src/pages/index.tsx": page([start, fill, Count], "<Count />") };
    const copied = (at: number, how: string, second: string, other = "a script of another component"): string => `SS2027 error \`start\` takes \`held\` as its module loads, and ${other} changes it, before or after.\nThe build ran src/c${at}/start.ts ${how} line 2 of src/c${at}/fill.ts. In the browser ${second}, so \`start\` may be another value there.`;
    const leftOut = "\nThe build leaves out an import that only client code needs, so the other imports of the page decided its order.";
    const [countFirst, firstFirst] = [(at: number) => `the script of \`<Count>\`, with src/c${at}/start.ts, starts before that of \`<First>\``, (at: number) => `the script of \`<First>\`, with src/c${at}/fill.ts, starts before that of \`<Count>\``] as const;
    const beside = "SS2022 error Client code reads `held`, which `held.seen += 1;` in line 2 changed as the module loaded.\nThe browser runs it only with a script that needs it, as that of `<First>`. Where no such script has started, that of `<Count>` would have the value from before it.";
    const cells: Readonly<Record<string, readonly [Files, ((at: number) => string)?]>> = {
      "the lines of the page after its components": [own([Count, First, fill, start]), (at) => copied(at, "after", countFirst(at)) + leftOut],
      "those lines, the copy first": [own([First, Count, start, fill]), (at) => copied(at, "before", firstFirst(at)) + leftOut],
      "those lines, and one starts later": [own([First, Count, start, fill], ' load="visible"'), (at) => copied(at, "before", firstFirst(at)) + leftOut],
      "the lines above the components, as the message says": [own([start, fill, Count, First])],
      "the lines above the components, the change first": [own([fill, start, First, Count])],
      "the lines above the components, and one starts later": [own([fill, start, First, Count], ' load="visible"')],
      "the lines above the components, as they stood": [own([fill, start, Count, First])],
      "another component brings the change": [third, (at) => copied(at, "before", firstFirst(at).replace("<First>", "<Third>")) + leftOut],
      "one starts later": [files("", ' load="visible"', true, false), (at) => copied(at, "before", firstFirst(at))],
      "both start later": [files(' load="visible"', ' load="visible"', true, false), (at) => copied(at, "before", "`<Count>` brings the one and `<First>` the other, and on this page they do not surely start in that order")],
      "one script has both": [both, (at) => copied(at, "before", `the script of \`<Count>\` runs both, src/c${at}/fill.ts first`, "another module")],
      "a script that may start before the change": [files(' load="visible"', "", false, false), () => beside],
    };
    const said = await folders("copied-said", Object.values(cells).map(([files]) => files), undefined, true);
    deepEqual(Object.keys(cells).map((name, at) => [name, said.get(at)]), Object.entries(cells).map(([name, [, expected]], at) => [name, expected === undefined ? undefined : [expected(at)]]));
  });

  it("names both modules and both components, in dev too", async () => {
    const site = `copied-beside-dev-${process.pid}`;
    const project = await openDev(writeSite(site, { ...devFiles, "package.json": '{ "type": "module" }', ...files("", ' load="visible"', true, false) }));
    try {
      const html = await (await fetch(project.url)).text();
      for (const text of ["SS2027", "src/start.ts", "src/fill.ts", "&lt;First&gt;", "&lt;Count&gt;"]) equal(`${text} ${html.includes(text)}`, `${text} true`);
    } finally {
      await project.close();
      removeSite(site);
    }
  });
});

describe("a change in a module that only client code needs, which the build does not run", () => {
  const button = (name: string, imports: string, shown: string, handler = "n += 1"): string => `${imports}export function ${name}() {\n  let n = $state(0);\n  return <button type="button" onClick={() => { ${handler}; }}>{n + ":" + ${shown}}</button>;\n}\n`;
  const site = (count: string, parts: readonly string[], jsx: string, change = "held.seen += 1;"): Files => ({
    "src/held.ts": 'export const held = { seen: 1, word: "a", list: [1] };\n',
    "src/start.ts": 'import { held } from "./held.ts";\nexport const start = held.seen;\n',
    "src/fill.ts": `import { held } from "./held.ts";\n${change}\nexport const two = "done";\n`,
    "src/first.tsx": button("First", 'import { two } from "./fill.ts";\n', '"x"', "n = two.length"),
    "src/count.tsx": count,
    "src/pages/index.tsx": `${parts.map((one) => (one === "fill" ? 'import "../fill.ts";\n' : `import { ${one} } from "../${one.toLowerCase()}.tsx";\n`)).join("")}export default () => <main>${jsx}</main>;\n`,
  });
  const [take, own] = ['import { start } from "./start.ts";\n', 'import { held } from "./held.ts";\n'];
  const [inHandler, shown, live] = [button("Count", take, '"y"', "n = start"), button("Count", take, "start"), button("Count", own, "held.seen")];
  const [both, late] = ["<First /><Count />", '<First /><Count load="visible" />'];
  const open = "SS2027 warning `start` takes `held` as its module loads, and a script of another component changes it, before or after.";
  const unrun = (text = "held.seen += 1;", line = 2): string => `SS2028 warning The page shows \`held\` without the change of \`${text}\` in line ${line}, which only the browser runs.`;
  const cells: Readonly<Record<string, readonly [Files, string?]>> = {
    "a copy in a handler, both at once": [site(inHandler, ["Count", "First"], both)],
    "a copy in a handler, both at once, the change first": [site(inHandler, ["First", "Count"], both)],
    "a copy in a handler, later": [site(inHandler, ["Count", "First"], late), open],
    "a copy in a handler, later, the change first": [site(inHandler, ["First", "Count"], late)],
    "a copy in a handler, both later": [site(inHandler, ["Count", "First"], '<First load="idle" /><Count load="idle" />'), open],
    "a copy that the page shows": [site(shown, ["Count", "First"], both)],
    "a copy that the page shows, the change first": [site(shown, ["First", "Count"], both), unrun()],
    "a copy that the page shows, the change first, where the page brings it": [site(shown, ["fill", "First", "Count"], both)],
    "a copy that the page shows, later": [site(shown, ["Count", "First"], late), open],
    "the value itself": [site(live, ["First", "Count"], both), unrun()],
    "the value itself, where the page brings the change": [site(live, ["fill", "First", "Count"], both)],
    "another member": [site(button("Count", own, "held.word"), ["First", "Count"], both)],
    "a list that a function fills": [site(button("Count", own, "held.list.length"), ["First", "Count"], both, "const add = (to: number[]) => { to.push(2); };\nadd(held.list);"), unrun("add(held.list);", 3)],
    "a list that a callback fills": [site(button("Count", own, "held.list.length"), ["First", "Count"], both, "[2, 3].forEach((one) => { held.list.push(one); });"), unrun("[2, 3].forEach((one) => { held.list.push(one); });")],
    "a member that Object.assign sets": [site(live, ["First", "Count"], both, "Object.assign(held, { seen: 2 });"), unrun("Object.assign(held, { seen: 2 });")],
    "another member than Object.assign sets": [site(button("Count", own, "held.word"), ["First", "Count"], both, "Object.assign(held, { seen: 2 });")],
    "what a spread may set": [site(button("Count", own, "held.word"), ["First", "Count"], both, 'const more = { word: "b" };\nObject.assign(held, { ...more });'), unrun("Object.assign(held, { ...more });", 3)],
    "a function that is not called": [site(live, ["First", "Count"], both, "export const add = () => { held.seen += 1; };")],
    "a change for the browser on purpose": [site(live, ["First", "Count"], both, 'if (typeof window !== "undefined") held.seen += 1;')],
    "a module without a change": [site(live, ["First", "Count"], both, "console.debug(held.seen);")],
  };

  it("is no question where the module of a copy that only handlers need imports the change itself", async () => {
    const brings = (parts: readonly string[], jsx: string): Files => ({ ...site(inHandler, parts, jsx), "src/start.ts": 'import "./fill.ts";\nimport { held } from "./held.ts";\nexport const start = held.seen;\n' });
    const pages: Readonly<Record<string, Files>> = {
      "the page brings the change": brings(["Count", "First", "fill"], both),
      "the page brings the change, and one starts later": brings(["Count", "First", "fill"], late),
      "only handlers need the change": brings(["Count", "First"], both),
      "only handlers need the change, and one starts later": brings(["Count", "First"], late),
    };
    const said = await folders("copy-with-change", Object.values(pages));
    deepEqual(Object.keys(pages).map((name, at) => [name, said.get(at)]), Object.keys(pages).map((name) => [name, undefined]));
  });

  it("is a warning where the page and the browser may differ, and nothing where they do not", async () => {
    const said = await folders("unrun", Object.values(cells).map(([files]) => files));
    deepEqual(Object.keys(cells).map((name, at) => [name, said.get(at)]), Object.entries(cells).map(([name, [, expected]]) => [name, expected === undefined ? undefined : [expected]]));
  });
});
