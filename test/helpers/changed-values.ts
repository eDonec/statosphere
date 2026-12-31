interface Value {
  declare: string;
  read: string;
  names: string;
  call: string;
  given: string;
  own: string;
  pre?: string;
}

interface Actor {
  value: string;
  more?: Readonly<Record<string, string>>;
  page?: string;
  before?: string;
}

interface Place {
  part: string;
  more?: Readonly<Record<string, string>>;
  attribute?: string;
  alone?: boolean;
}

export type Files = Readonly<Record<string, string>>;

// A value at the top of a module, and how to change it.
export const what: Readonly<Record<string, Value>> = {
  replaced: { declare: "export let size = 0;\nexport const go = (): void => { size = 1; };\n", read: "size", names: "size", call: "go()", given: "go", own: "go()" },
  inside: { declare: "export const list: number[] = [];\nexport const go = (): void => { list.push(1); };\n", read: "list.length", names: "list", call: "fill(list)", given: "list", own: "go()", pre: "const fill = (to: number[]): void => { to.push(1); };\n" },
  member: { declare: "export const formats = { pick: () => 0 };\nexport const go = (): void => { formats.pick = () => 1; };\n", read: "formats.pick()", names: "formats", call: "arm(formats)", given: "formats", own: "arm(formats)", pre: "const arm = (all: { pick: () => number }): void => { all.pick = () => 1; };\n" },
  private: { declare: "const kept: number[] = [];\nexport const size = (): number => kept.length;\nexport const go = (): void => { kept.push(1); };\n", read: "size()", names: "size", call: "go()", given: "go", own: "go()" },
  returned: { declare: "const kept: number[] = [];\nconst make = () => (): number => kept.length;\nexport const size = make();\nexport const go = (): void => { kept.push(1); };\n", read: "size()", names: "size", call: "go()", given: "go", own: "go()" },
};

// Who changes it.
export const who: Readonly<Record<string, (value: Value) => Actor>> = {
  itself: (w) => ({ value: `${w.declare}${w.pre ?? ""}${w.own};\n` }),
  another: (w) => ({ value: w.declare, more: { "src/other.ts": `import { ${w.given} } from "./value.ts";\n${w.pre ?? ""}${w.call};\n` }, page: 'import "../other.ts";\n' }),
  called: (w) => ({ value: w.declare, more: { "src/tool.ts": `import { go } from "./value.ts";\nexport const start = (): void => { go(); };\n`, "src/other.ts": 'import { start } from "./tool.ts";\nstart();\n' }, page: 'import "../other.ts";\n' }),
  page: (w) => ({ value: w.declare, page: `import { ${w.given} } from "../value.ts";\n${w.pre ?? ""}${w.call};\n` }),
  render: (w) => ({ value: w.declare, page: 'import { go } from "../value.ts";\nfunction Change() {\n  go();\n  return <i>x</i>;\n}\n', before: "<Change />" }),
};
const button = '<button type="button" onClick={() => (n += 1)}>{n}</button>';
const live = (body: string, state = ""): string => `export function Part() {\n  let n = $state(0);\n${state}  return <div>${button}${body}</div>;\n}\n`;

// Where client code reads it.
export const where: Readonly<Record<string, (read: string, names: string) => Place>> = {
  text: (r) => ({ part: live(`<b id="out">{n * 0 + ${r}}</b>`) }),
  attribute: (r) => ({ part: live(`<b id="out" title={String(n * 0 + ${r})}>x</b>`), attribute: "title" }),
  handler: (r) => ({ part: `export function Part() {\n  let n = $state(7);\n  return <button type="button" onClick={() => (n = ${r})}><b id="out">{n}</b></button>;\n}\n` }),
  effect: (r) => ({ part: live('<b id="out">{m}</b>', `  let m = $state(7);\n  $effect(() => { m = ${r}; });\n`) }),
  client: (r) => ({ part: live('<b id="out">{m}</b>', `  let m = $state(7);\n  $client(() => { m = ${r}; });\n`) }),
  behaviour: (r, names) => ({ part: 'import show from "./show.client.ts";\nexport function Part() {\n  return <div><button type="button">x</button><b id="out" use={show}>7</b></div>;\n}\n', more: { "src/show.client.ts": `import { ${names} } from "./value.ts";\nexport default (el: HTMLElement): void => { el.textContent = String(${r}); };\n` }, alone: true }),
  local: (r) => ({ part: `const got = (): number => ${r};\n${live('<b id="out">{n * 0 + got()}</b>')}` }),
  module: (r, names) => ({ part: `import { got } from "./got.ts";\n${live('<b id="out">{n * 0 + got()}</b>')}`, more: { "src/got.ts": `import { ${names} } from "./value.ts";\nexport const got = (): number => ${r};\n` }, alone: true }),
  moduleHandler: (r, names) => ({ part: `import { got } from "./got.ts";\nexport function Part() {\n  let n = $state(7);\n  return <button type="button" onClick={() => (n = got())}><b id="out">{n}</b></button>;\n}\n`, more: { "src/got.ts": `import { ${names} } from "./value.ts";\nexport const got = (): number => ${r};\n` }, alone: true }),
  hidden: (r) => ({ part: live(`{n > 0 ? <b id="out">{${r}}</b> : null}`) }),
  row: (r) => ({ part: `export function Part() {\n  let all = $state<number[]>([]);\n  return <div><button type="button" onClick={() => (all = [...all, 0])}>x</button><p>{all.map((one) => <b key={one} id="out">{one + ${r}}</b>)}</p></div>;\n}\n` }),
  lazy: (r) => ({ part: `function Late() {\n  let n = $state(0);\n  return <button type="button" onClick={() => (n += 1)}><b id="out">{n * 0 + ${r}}</b></button>;\n}\nexport function Part() {\n  return <div><Late load="visible" /></div>;\n}\n` }),
};

export function filesOf(value: Value, actorOf: (value: Value) => Actor, placeOf: (read: string, names: string) => Place): Files {
  const actor = actorOf(value);
  const place = placeOf(value.read, value.names);
  const imported = place.alone === true ? "" : `import { ${value.names} } from "./value.ts";\n`;
  return {
    "src/value.ts": actor.value,
    ...actor.more,
    ...place.more,
    "src/part.tsx": imported + place.part,
    "src/pages/index.tsx": `import { Part } from "../part.tsx";\n${actor.page ?? ""}export default () => <main>${actor.before ?? ""}<Part /></main>;\n`,
  };
}

const page = (body: string, head = ""): string => `import { Part } from "../part.tsx";\n${head}export default () => <main>${body}</main>;\n`;
const counter = (read: string, head: string, more = ""): string => `${head}export function Part({ at = 1 }: { at?: number }) {\n  let n = $state(0);\n${more}  return <button type="button" onClick={() => (n += 1)}>{${read}}</button>;\n}\n`;

// Right code, whose values may differ.
export const right: Readonly<Record<string, Files>> = {
  "cache in a Map, filled in a render": { "src/value.ts": "const cache = new Map<number, string>();\nexport const show = (x: number): string => {\n  const known = cache.get(x);\n  if (known !== undefined) return known;\n  const made = \"<\" + x + \">\";\n  cache.set(x, made);\n  return made;\n};\n", "src/part.tsx": counter("show(n)", 'import { show } from "./value.ts";\n'), "src/pages/index.tsx": page("<Part /><i>{show(3)}</i>", 'import { show } from "../value.ts";\n') },
  "cache in an object": { "src/value.ts": "const cache: Record<string, number> = {};\nexport const show = (x: number): number => (cache[x] ??= x * 2);\n", "src/part.tsx": counter("show(n)", 'import { show } from "./value.ts";\n'), "src/pages/index.tsx": page("<Part /><i>{show(3)}</i>", 'import { show } from "../value.ts";\n') },
  "cache in a let": { "src/value.ts": "let made: Intl.NumberFormat | undefined;\nexport const show = (x: number): string => (made ??= new Intl.NumberFormat(\"en\")).format(x);\n", "src/part.tsx": counter("show(n)", 'import { show } from "./value.ts";\n'), "src/pages/index.tsx": page("<Part /><i>{show(3)}</i>", 'import { show } from "../value.ts";\n') },
  "cache in a let with null": { "src/value.ts": "let made: number[] | null = null;\nexport const all = (): number[] => {\n  if (made === null) made = [1, 2, 3];\n  return made;\n};\n", "src/part.tsx": counter("all()[n % 3]", 'import { all } from "./value.ts";\n'), "src/pages/index.tsx": page("<Part /><i>{all().length}</i>", 'import { all } from "../value.ts";\n') },
  "cache in a WeakMap": { "src/value.ts": "const cache = new WeakMap<object, number>();\nexport const list = [1];\nexport const size = (of: number[]): number => {\n  const known = cache.get(of) ?? of.length;\n  cache.set(of, known);\n  return known;\n};\n", "src/part.tsx": counter("size(list) + n", 'import { list, size } from "./value.ts";\n'), "src/pages/index.tsx": page("<Part /><i>{size(list)}</i>", 'import { list, size } from "../value.ts";\n') },
  "regular expression with a last index": { "src/value.ts": "const word = /a/g;\nexport const has = (x: string): boolean => {\n  word.lastIndex = 0;\n  return word.test(x);\n};\n", "src/part.tsx": counter('has("a".repeat(n)) ? "y" : "n"', 'import { has } from "./value.ts";\n'), "src/pages/index.tsx": page("<Part /><i>{String(has(\"ba\"))}</i>", 'import { has } from "../value.ts";\n') },
  "counter that both use for a name": { "src/value.ts": "let count = 0;\nexport const next = (): string => \"n\" + (count += 1);\n", "src/part.tsx": counter("n", 'import { next } from "./value.ts";\n', '  let own = $state("");\n  $client(() => { own = next(); });\n'), "src/pages/index.tsx": page("<i>{next()}</i><Part />", 'import { next } from "../value.ts";\n') },
  "counter that only the build uses": { "src/value.ts": "let count = 0;\nexport const next = (): number => (count += 1);\nexport const twice = (x: number): number => x * 2;\n", "src/part.tsx": counter("twice(n)", 'import { twice } from "./value.ts";\n'), "src/pages/index.tsx": page("<i>{next()}</i><Part />", 'import { next } from "../value.ts";\n') },
  "list that only the build reads": { "src/value.ts": "export const headings: string[] = [];\nexport const one = 1;\n", "src/part.tsx": counter("n + one", 'import { one } from "./value.ts";\n'), "src/pages/index.tsx": page("<Head /><Part />", 'import { headings } from "../value.ts";\nfunction Head() {\n  headings.push("a");\n  return <h1>{headings.length}</h1>;\n}\n') },
  "value taken once at load": { "src/value.ts": "export const list: number[] = [];\nexport const fill = (): void => { list.push(1); };\n", "src/part.tsx": 'import { list } from "./value.ts";\nexport function Part() {\n  let n = $state(list.length);\n  return <button type="button" onClick={() => (n += 1)}>{n}</button>;\n}\n', "src/pages/index.tsx": page("<Part />", 'import { fill } from "../value.ts";\nfill();\n') },
  "registry that the browser fills": { "src/value.ts": "const open = new Set<string>();\nexport const add = (x: string): number => open.add(x).size;\n", "src/part.tsx": counter("n", 'import { add } from "./value.ts";\n', '  $effect(() => { add("a"); });\n'), "src/pages/index.tsx": page("<Part />") },
  "the browser runs the change too": { "src/value.ts": "export const list: number[] = [];\n", "src/other.ts": 'import { list } from "./value.ts";\nlist.push(1);\nexport const two = 2;\n', "src/part.tsx": counter("list.length * two + n", 'import { list } from "./value.ts";\nimport { two } from "./other.ts";\n'), "src/pages/index.tsx": page("<Part />") },
  "date and formatter": { "src/value.ts": 'export const day = new Date(0);\nexport const format = new Intl.DateTimeFormat("en", { timeZone: "UTC" });\n', "src/part.tsx": counter("format.format(day) + n", 'import { day, format } from "./value.ts";\n'), "src/pages/index.tsx": page("<Part /><i>{format.format(day)}</i>", 'import { day, format } from "../value.ts";\n') },
  "regular expression that a test leaves in the middle": {
    "src/value.ts": 'const word = /a/g;\nexport const has = (x: string): boolean => word.test(x);\n',
    "src/part.tsx": counter('has("a".repeat(n)) ? "y" : "n"', 'import { has } from "./value.ts";\n'),
    "src/pages/index.tsx": page('<Part /><i>{String(has("ba"))}</i>', 'import { has } from "../value.ts";\n'),
  },
  "object of Node with a list of its own": {
    "src/value.ts": 'export const bus = new EventTarget();\nexport const hear = (): string => {\n  bus.addEventListener("a", () => undefined);\n  return "x";\n};\n',
    "src/part.tsx": counter("n", 'import { bus } from "./value.ts";\n', '  $effect(() => { bus.dispatchEvent(new Event("a")); });\n'),
    "src/pages/index.tsx": page("<Part /><i>{hear()}</i>", 'import { hear } from "../value.ts";\n'),
  },
  "object of a package that keeps what it has worked out": {
    "node_modules/keeps/package.json": '{ "name": "keeps", "version": "1.0.0", "type": "module", "exports": "./index.js", "types": "./index.d.ts" }',
    "node_modules/keeps/index.js": "export class Keeps {\n  constructor() { this.known = {}; }\n  twice(x) { return (this.known[x] ??= x * 2); }\n}\n",
    "node_modules/keeps/index.d.ts": "export declare class Keeps { twice(x: number): number }\n",
    "src/value.ts": 'import { Keeps } from "keeps";\nexport const keeps = new Keeps();\n',
    "src/part.tsx": counter("keeps.twice(n)", 'import { keeps } from "./value.ts";\n'),
    "src/pages/index.tsx": page("<Part /><i>{keeps.twice(4)}</i>", 'import { keeps } from "../value.ts";\n'),
  },
  "a class that keeps what it has worked out": {
    "src/value.ts": "class Lines {\n  all: string[] | undefined;\n  get(): string[] { return (this.all ??= [\"a\", \"b\"]); }\n}\nexport const lines = new Lines();\n",
    "src/part.tsx": counter("lines.get()[n % 2]", 'import { lines } from "./value.ts";\n'),
    "src/pages/index.tsx": page("<Part /><i>{lines.get().length}</i>", 'import { lines } from "../value.ts";\n'),
  },
  "the global object under a name": {
    "src/value.ts": "export const all = globalThis as unknown as Record<string, unknown>;\n",
    "src/part.tsx": counter("n", 'import { all } from "./value.ts";\n', '  $effect(() => { all.seen = 1; });\n'),
    "src/pages/index.tsx": page("<Mark /><Part />", 'function Mark() {\n  (globalThis as unknown as Record<string, unknown>).built = 1;\n  return <i>x</i>;\n}\n'),
  },
  "a namespace of a module that is still loading": {
    "src/value.ts": 'import * as other from "./other.ts";\nexport const all = { other };\nexport const one = 1;\n',
    "src/other.ts": 'import { one } from "./value.ts";\nexport const two = (): number => one + 1;\nexport const three = [3];\n',
    "src/part.tsx": counter("all.other.two() + n", 'import { all } from "./value.ts";\n'),
    "src/pages/index.tsx": 'import "../other.ts";\n' + page("<Part />"),
  },
};

const shown = (head: string, read: string): string => counter(`n + ":" + ${read}`, head);
const from = (names: string): string => `import { ${names} } from "./value.ts";\n`;
const fromOther = 'import "../other.ts";\n';
const changing = 'import { change } from "./value.ts";\nchange();\n';
const inRender = 'import { change } from "../value.ts";\nfunction Setter() {\n  change();\n  return <i>x</i>;\n}\n';
const box = "class Box { at = 1; own() { return this.at; } }\nconst box = new Box();\nexport function change(): void { box.at = 2; }\n";
const stats = 'export const stats = { seen: 0, word: "v", deep: { at: 1, name: "d" }, say: (): string => "s" };\nexport function change(): void { stats.seen += 1; stats.deep.at += 1; }\n';

export const taken: Readonly<Record<string, string>> = {
  "by its member": `${box}export const start = box.at;\n`,
  "by a method": `${box}export const start = box.own();\n`,
  "in a function that is called at once": `${box}const read = (): number => box.at + 1;\nexport const start = read();\n`,
  "in an object": `${box}export const start = { at: box.at, all: [box.at] }.all[0];\n`,
  "by a function of the language": `${box}export const start = String(box.at);\n`,
  "by a function of its own that gets the number": `${box}const twice = (x: number): number => x * 2;\nexport const start = twice(box.at);\n`,
  "in a copy of a list": 'const list: string[] = ["a"];\nexport function change(): void { list.push("b"); }\nexport const start = [...list, "z"].join();\n',
  "in a list made from it": 'const list: string[] = ["a"];\nexport function change(): void { list.push("b"); }\nexport const start = list.map((one) => one + "!").join();\n',
  "by a function of its own that gets the object": `${box}const pick = (of: Box): number => { const at = of.own(); return at; };\nexport const start = pick(box);\n`,
  "by a function of its own that takes a member": `${box}const pick = ({ at }: { at: number }): number => at;\nexport const start = pick(box);\n`,
  "in a function that keeps the number": `${box}const all: (() => number)[] = [];\nconst keep = (of: number): number => { all.push(() => of); return of; };\nexport const start = keep(box.at);\n`,
  "in a variable of a function": `${box}const read = (): number => { const of = box; return of.at; };\nexport const start = read();\n`,
  "in a variable": "let size = 1;\nexport function change(): void { size = 2; }\nexport const start = size;\n",
};

export const beside: Readonly<Record<string, string>> = {
  "a member": "stats.word",
  "a member with a question mark": "stats?.word",
  "a member in quotes": 'stats["word"]',
  "a member of a member": "stats.deep.name",
  "a function that needs nothing of the object": "stats.say()",
  "a method of a member": "stats.word.toUpperCase()",
};

export const written: Readonly<Record<string, string>> = {
  "a list": "const all: number[] = [];\nexport function change(): void { all.push(1); }\nexport const twice = (n: number): number => { all.push(n); return n * 2; };\n",
  "a count": "let all = 0;\nexport function change(): void { all += 1; }\nexport const twice = (n: number): number => { all += 1; return n * 2; };\n",
  "a member": "const all = { count: 0 };\nexport function change(): void { all.count += 1; }\nexport const twice = (n: number): number => { all.count++; return n * 2; };\n",
};

export const kept: Readonly<Record<string, string>> = { "a fixed index": "list[0].at", "a list in a list": "list[1].all.length" };

const others: Readonly<Record<string, readonly [more: Files, head: string, body: string]>> = {
  "a module": [{ "src/other.ts": changing }, fromOther, "<Part />"],
  "a render": [{}, inRender, "<Setter /><Part />"],
};

export const early: Readonly<Record<string, Files>> = Object.fromEntries(
  Object.entries(others).flatMap(([actor, [more, head, body]]) => [
    ...Object.entries(taken).map(([name, value]) => [`read ${name} before ${actor} changes it`, { "src/value.ts": value, ...more, "src/part.tsx": shown(from("start"), "start"), "src/pages/index.tsx": page(body, head) }] as const),
    ...Object.entries(written).map(([name, value]) => [`${name} that client code only writes to and ${actor} changes`, { "src/value.ts": value, ...more, "src/part.tsx": shown(from("twice"), "twice(2)"), "src/pages/index.tsx": page(body, head) }] as const),
    ...Object.entries(kept).map(([name, read]) => [`${name} of a list that ${actor} makes longer`, { "src/value.ts": 'export const list = [{ at: 1, all: ["a"] }, { at: 2, all: ["b"] }] as [{ at: number; all: string[] }, { at: number; all: string[] }];\nexport function change(): void { (list as object[]).push({ at: 3, all: [] }); }\n', ...more, "src/part.tsx": shown(from("list"), read), "src/pages/index.tsx": page(body, head) }] as const),
    ...Object.entries(beside).map(([name, read]) => [`${name} beside one that ${actor} changes`, { "src/value.ts": stats, ...more, "src/part.tsx": shown(from("stats"), read), "src/pages/index.tsx": page(body, head) }] as const),
  ]),
);

const stopped = (value: string, names: string, read: string, more: Files = { "src/other.ts": changing }, head = fromOther, body = "<Part />"): Files => ({ "src/value.ts": value, ...more, "src/part.tsx": shown(from(names), read), "src/pages/index.tsx": page(body, head) });

export const wrong: Readonly<Record<string, readonly [name: string, files: Files]>> = {
  "a function that keeps the object it gets": ["box", stopped(`${box}const keep = (of: Box): (() => number) => () => of.at;\nexport const start = keep(box);\n`, "start", "start()")],
  "a function that gives back the object it gets": ["start", stopped(`${box}const same = (of: Box): Box => of;\nexport const start = same(box);\n`, "start", "start.at")],
  "a length after a push": ["list", stopped('export const list = ["a"];\nexport function change(): void { list.push("b"); }\n', "list", "list.length")],
  "an index after an unshift": ["list", stopped('export const list = ["a"];\nexport function change(): void { list.unshift("b"); }\n', "list", "list[0]")],
  "an index that a push fills": ["list", stopped('export const list = ["a"];\nexport function change(): void { list.push("b"); }\n', "list", "list[1]")],
  "a list that is written and counted": ["all", stopped("const all: number[] = [];\nexport function change(): void { all.push(1); }\nexport const twice = (n: number): number => { all.push(n); return all.length; };\n", "twice", "twice(2)")],
  "a number that is counted up and given": ["all", stopped("let all = 0;\nexport function change(): void { all += 1; }\nexport const twice = (): number => ++all;\n", "twice", "twice()")],
  "a class with a push of its own": ["all|out", stopped("class All { count = 0; seen = 0; push(n: number) { this.count += n; this.seen = this.count; out.at = this.count; } }\nconst out = { at: 0 };\nconst all = new All();\nexport function change(): void { all.count = 5; }\nexport const twice = (): number => { all.push(1); return out.at; };\n", "twice", "twice()")],
  "a value read at load after the change": ["box", { "src/value.ts": box.replace("const box", "export const box"), "src/part.tsx": shown('import { box, change } from "./value.ts";\nchange();\nconst start = box.at;\n', "start"), "src/pages/index.tsx": page("<Part />") }],
  "a value read in a function at load after the change": ["box", { "src/value.ts": `${box}export const read = (): number => box.at;\n`, "src/part.tsx": shown('import { change, read } from "./value.ts";\nchange();\nconst start = read();\n', "start"), "src/pages/index.tsx": page("<Part />") }],
  "a value read at load and later": ["box", stopped(`${box}export const start = box.at;\nexport const now = (): number => box.at;\n`, "now, start", "start + now()")],
  "a function made at load": ["box", stopped(`${box}const make = () => (): number => box.at;\nexport const start = make();\n`, "start", "start()")],
  "a function kept at load": ["box", stopped(`${box}const kept: (() => number)[] = [];\nconst keep = (of: Box): number => { kept.push(() => of.at); return 1; };\nexport const start = keep(box);\nexport const now = (): number => (kept[0]?.() ?? 0) + start;\n`, "now", "now()")],
  "a method that keeps its object": ["box", stopped(`const kept: (() => number)[] = [];\nclass Box { at = 1; keep(): number { kept.push(() => this.at); return 1; } }\nconst box = new Box();\nexport function change(): void { box.at = 2; }\nexport const start = box.keep();\nexport const now = (): number => (kept[0]?.() ?? 0) + start;\n`, "now", "now()")],
  "the member that changes": ["stats", stopped(stats, "stats", "stats.seen")],
  "a member of a member that changes": ["stats", stopped(stats, "stats", "stats.deep.at")],
  "the object around the member that changes": ["stats", stopped(stats, "stats", "JSON.stringify(stats.deep)")],
  "the whole object": ["stats", stopped(stats, "stats", "JSON.stringify(stats)")],
  "a spread": ["stats", stopped(stats, "stats", "{ ...stats }.seen")],
  "a computed name": ["stats", stopped(`${stats}export const key: keyof typeof stats = ["seen" as const][0]!;\n`, "key, stats", "stats[key]")],
  "a method of the object": ["stats", stopped("export const stats = { seen: 0, say() { return this.seen; } };\nexport function change(): void { stats.seen += 1; }\n", "stats", "stats.say()")],
  "a getter": ["stats", stopped("export const stats = { seen: 0, get twice() { return this.seen * 2; } };\nexport function change(): void { stats.seen += 1; }\n", "stats", "stats.twice")],
  "a method of a class": ["box", stopped(box.replace("const box", "export const box"), "box", "box.own()")],
  "a member that is added": ["stats", stopped("export const stats: { word: string; more?: string } = { word: \"v\" };\nexport function change(): void { stats.more = \"m\"; }\n", "stats", "stats.more")],
  "a member that a render changes": ["stats", stopped(stats, "stats", "stats.seen", {}, inRender, "<Setter /><Part />")],
  "an object that is put in the place of another": ["stats", stopped('export let stats = { word: "v" };\nexport function change(): void { stats = { word: "w" }; }\n', "stats", "stats.word")],
  "the length of a list": ["list", stopped("export const list: number[] = [];\nexport function change(): void { list.push(1); }\n", "list", "list.length")],
};
