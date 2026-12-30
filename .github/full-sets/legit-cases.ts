import { type Case, steps } from "./more-cases.ts";

const random = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
interface Form { a: string; b?: string; names: string; call: (at: string) => string; value: (now: number) => string; still?: string; stillWant?: string; local?: string; places?: readonly string[]; doubt?: true }
const places = ["text", "attribute", "derived", "side", "row", "child", "handler", "effect", "client", "behaviour", "given state"] as const;
const label = (at: string) => `label(${at})`;
const twice = (now: number) => `v${now * 2}`;
const caches: Record<string, string> = {
  map: 'const cache = new Map<number, string>();\nexport function label(at: number): string { let got = cache.get(at); if (got === undefined) { got = "v" + at * 2; cache.set(at, got); } return got; }',
  record: 'const cache: Record<number, string> = {};\nexport const label = (at: number): string => (cache[at] ??= "v" + at * 2);',
  array: 'const cache: string[] = [];\nexport function label(at: number): string { while (cache.length <= at) cache.push("v" + cache.length * 2); return cache[at] as string; }',
  lazy: 'let table: number[] | undefined;\nconst all = () => (table ??= [0, 2, 4, 6, 8, 10, 12, 14]);\nexport const label = (at: number): string => "v" + all()[at];',
  last: 'let from = -1;\nlet to = "";\nexport function label(at: number): string { if (at !== from) { from = at; to = "v" + at * 2; } return to; }',
  weak: 'const key = {};\nconst cache = new WeakMap<object, Map<number, string>>();\nexport function label(at: number): string { let mine = cache.get(key); if (mine === undefined) { mine = new Map(); cache.set(key, mine); } let got = mine.get(at); if (got === undefined) { got = "v" + at * 2; mine.set(at, got); } return got; }',
  class: 'class Cache { all = new Map<number, string>(); of(at: number): string { let got = this.all.get(at); if (got === undefined) { got = "v" + at * 2; this.all.set(at, got); } return got; } }\nconst cache = new Cache();\nexport const label = (at: number): string => cache.of(at);',
  formatter: 'const made = new Map<string, Intl.NumberFormat>();\nexport function label(at: number): string { let one = made.get("en"); if (one === undefined) { one = new Intl.NumberFormat("en"); made.set("en", one); } return "v" + one.format(at * 2); }',
};
const plain = 'export const label = (at: number): string => "v" + at * 2;';
const read = { names: "label", call: label, value: twice };
const forms: Record<string, Form> = {
  ...Object.fromEntries(Object.entries(caches).flatMap(([name, a]) => [
    [`cache ${name}`, { ...read, a }],
    [`cache ${name} filled for others`, { ...read, a, still: "{[5, 6, 7].map((at) => <i>{label(at)}</i>)}", stillWant: "v10v12v14" }],
  ])),
  "counter beside": { ...read, a: `let built = 0;\nexport function count(): number { built += 1; return built; }\n${plain}`, names: "label, count", still: '{count() > 0 ? "yes" : "no"}', stillWant: "yes" },
  "counter in an object": { ...read, a: `const stats = { seen: 0 };\nexport function count(): number { stats.seen += 1; return stats.seen; }\n${plain}`, names: "label, count", still: '{count() > 0 ? "yes" : "no"}', stillWant: "yes" },
  "counter as modules load": { ...read, a: `let built = 0;\nexport function count(): void { built += 1; }\nexport const seen = (): number => built;\n${plain}`, b: 'import { count } from "FROM";\ncount();\nexport {};\n', names: "label, seen", still: '{seen() > 0 ? "yes" : "no"}', stillWant: "yes" },
  "counter on what is read": { a: 'export const stats = { seen: 0, word: "v" };\nexport function count(): number { stats.seen += 1; return stats.seen; }', names: "stats, count", call: (at) => `stats.word + ${at} * 2`, value: twice, still: '{count() > 0 ? "yes" : "no"}', stillWant: "yes", doubt: true },
  "registry for the build": { ...read, a: `const all = new Map<string, number>();\nexport function register(name: string, at: number): void { all.set(name, at); }\nexport const names = (): string => [...all.keys()].join("");\n${plain}`, b: 'import { register } from "FROM";\nregister("a", 1);\nregister("b", 2);\nexport {};\n', names: "label, names", still: "{names()}", stillWant: "ab" },
  "registry filled by a declaration": { ...read, a: `const all: string[] = [];\nexport function register(name: string): string { all.push(name); return name; }\nexport const names = (): string => all.join("");\n${plain}`, b: 'import { register } from "FROM";\nexport const one = register("a");\nexport const two = register("b");\n', names: "label, names", still: "{names()}", stillWant: "ab" },
  "registry read into a local": { a: 'const all: string[] = [];\nexport function register(name: string): void { all.push(name); }\nexport const names = (): string => all.join("");', b: 'import { register } from "FROM";\nregister("a");\nregister("b");\nexport {};\n', names: "names", local: "const known: string = names();", call: () => "known", value: () => "ab", places: places.filter((place) => place !== "behaviour" && place !== "given state") },
  "list filled in render": { ...read, a: `const heads: string[] = [];\nexport function head(name: string): string { heads.push(name); return name; }\nexport const list = (): string => (heads.includes("a") ? "has" : "none");\n${plain}`, names: "label, head, list", still: '{head("a")}{list()}', stillWant: "ahas" },
  "set to the same": { a: 'export let word = "v";\nexport function setWord(to: string): void { word = to; }', b: 'import { setWord } from "FROM";\nsetWord("v");\nexport {};\n', names: "word", call: (at) => `word + ${at} * 2`, value: twice },
  "sorted already": { a: 'export const list = ["v", "w"];', b: 'import { list } from "FROM";\nlist.sort();\nexport {};\n', names: "list", call: (at) => `list[0] + ${at} * 2`, value: twice, doubt: true },
  frozen: { a: 'export const held = { word: "v" };', b: 'import { held } from "FROM";\nObject.freeze(held);\nexport {};\n', names: "held", call: (at) => `held.word + ${at} * 2`, value: twice, doubt: true },
  "filled where it is declared": { a: 'export const list = (() => { const all = ["u"]; all.push("v"); return all; })();', names: "list", call: (at) => `list[1] + ${at} * 2`, value: twice },
  "whole module": { a: 'export const list = ["u"];\nexport const tell = (): string => list.join("");', b: 'import { list } from "FROM";\nlist.push("v");\nexport {};\n', names: "tell", call: () => "tell()", value: () => "uv", places: ["behaviour"] },
  "whole registry": { a: 'const all = new Map<string, string>();\nexport function register(name: string, to: string): void { all.set(name, to); }\nexport const tell = (): string => [...all.values()].join("");', b: 'import { register } from "FROM";\nregister("one", "u");\nregister("two", "v");\nexport {};\n', names: "tell", call: () => "tell()", value: () => "uv", places: ["behaviour"] },
  "whole module by itself": { a: 'const list = ["u"];\nlist.push("v");\nfor (const one of ["w"]) list.push(one);\nexport const tell = (): string => list.join("");', names: "tell", call: () => "tell()", value: () => "uvw" },
};

export function legitCase(n: number, seed: number): Case {
  const next = random(seed * 100_019 + n);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)] as T;
  const formName = Object.keys(forms)[(n + seed * 7) % Object.keys(forms).length] as string;
  const form = forms[formName] as Form;
  const place = pick(form.places ?? places) as string;
  const whole = place === "behaviour";
  const end = formName.startsWith("whole") ? "ts" : pick(["ts", "tsx"]);
  const from = `./a-k${n}.${end}`;
  const call = form.call(place === "row" ? "row" : place === "client" || place === "given state" ? "1" : "n");
  const shown = `n + ":" + ${call}`;
  const spots: Record<string, { state?: string; markup: string }> = {
    text: { markup: `<b class="out">{${shown}}</b>` },
    attribute: { markup: `<b class="out" title={${shown}}>a</b>` },
    derived: { state: `const all = $derived(${shown});`, markup: '<b class="out">{all}</b>' },
    side: { markup: `<div>{n > 1 ? <b class="out">{${shown}}</b> : null}</div>` },
    row: { state: "let rows = $state([1]);", markup: `<div>{rows.map((row) => <b key={row} class="out">{row + ":" + ${call}}</b>)}</div>` },
    child: { markup: `<Child val={${shown}} />` },
    handler: { state: 'let seen = $state("-");', markup: '<b class="out">{seen}</b>' },
    effect: { state: `let seen = $state("-"); $effect(() => { seen = ${shown}; });`, markup: '<b class="out">{seen}</b>' },
    client: { state: `const me = $ref<HTMLElement>(); $client(() => { me.title = "c:" + ${call}; });`, markup: '<b ref={me} class="out">-</b>' },
    behaviour: { markup: '<b use={show} class="out">-</b>' },
    "given state": { state: `let first = $state(String(${call}));`, markup: `<b class="out" onClick={() => { first += "!"; }}>{n + ":" + first}</b>` },
  };
  const { state = "", markup } = spots[place] as { state?: string; markup: string };
  const names = form.names.split(", ").filter((name) => !whole || (form.still ?? "").includes(`${name}(`));
  const mark = place === "handler" ? ` seen = ${shown};` : place === "row" ? " rows = [...rows, n];" : "";
  const page = [
    form.b !== undefined && !formName.startsWith("whole") ? `import "./b-k${n}.${end}";` : "",
    names.length === 0 ? "" : `import { ${names.join(", ")} } from "${from}";`,
    whole ? `import show from "./s-k${n}.client.ts";` : "",
    place === "child" ? 'function Child({ val }: { val: string }) { return <b class="out">{val}</b>; }' : "",
    form.still === undefined ? "" : `function Still() { return <p class="still">${form.still}</p>; }`,
    `export function Case${n}() {`,
    "  let n = $state(1);",
    `  ${form.local ?? ""} ${state}`,
    `  return <section id="k${n}"><button type="button" class="step" onClick={() => { n += 1;${mark} }}>{n}</button>${form.still === undefined ? "" : "<Still />"}${markup}</section>;`,
    "}\n",
  ].filter((line) => line !== "").join("\n");
  const files: Record<string, string> = {
    [`src/cases/a-k${n}.${end}`]: `${form.a}\n`,
    ...(form.b !== undefined && { [`src/cases/b-k${n}.${end}`]: form.b.replaceAll("FROM", from) }),
    ...(whole && { [`src/cases/s-k${n}.client.ts`]: `${form.b === undefined ? "" : `import "./b-k${n}.${end}";\n`}import { ${form.names.split(", ")[0]} } from "${from}";\nexport default function show(box: HTMLElement): void { box.title = "c:" + ${form.call("1")}; }\n` }),
    [`src/cases/k${n}.tsx`]: page,
  };
  const wantAt = (step: number): string[] => {
    const now = step + 1;
    if (place === "side") return now > 1 ? [`${now}:${form.value(now)}`] : [];
    if (place === "row") return Array.from({ length: now }, (_, row) => `${row + 1}:${form.value(row + 1)}`);
    if (place === "handler") return [now > 1 ? `${now}:${form.value(now)}` : "-"];
    if (place === "client" || whole) return [`c:${form.value(1)}`];
    return [`${now}:${form.value(place === "given state" ? 1 : now)}`];
  };
  return { n, name: `${formName} / ${end} / ${place}`, files, wants: Array.from({ length: steps }, (_, step) => wantAt(step)), expect: form.doubt ? "either" : "build", ...(form.stillWant !== undefined && { still: form.stillWant }) };
}
