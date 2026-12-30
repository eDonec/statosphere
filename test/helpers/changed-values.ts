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
