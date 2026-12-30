import { type Case, steps } from "./more-cases.ts";

const random = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
interface Kind { text: string; name: string; read: string; change: string; from: string; to: string; outside?: boolean; silent?: string }
const kinds: Record<string, Kind> = {
  "replaced string": { text: 'let word = "a";', name: "word", read: "word", change: 'word = "b";', from: "a", to: "b" },
  "replaced number": { text: "let count = 1;", name: "count", read: "count", change: "count += 4;", from: "1", to: "5" },
  "replaced array": { text: 'let list = ["a"];', name: "list", read: "list.length", change: 'list = [...list, "b"];', from: "1", to: "2" },
  "replaced later": { text: "let found: string | undefined;", name: "found", read: '(found ?? "none")', change: 'found = "b";', from: "none", to: "b" },
  "array filled": { text: 'const list = ["a"];', name: "list", read: 'list.join("")', change: 'list.push("b");', from: "a", to: "ab", outside: true },
  "array sorted": { text: 'const list = ["b", "a"];', name: "list", read: 'list.join("")', change: "list.sort();", from: "ba", to: "ab", outside: true },
  "array item": { text: "const list = [1, 2];", name: "list", read: "list[1]", change: "list[1] = 7;", from: "2", to: "7", outside: true },
  "map filled": { text: "const all = new Map<string, number>();", name: "all", read: '(all.get("a") ?? 0)', change: 'all.set("a", 3);', from: "0", to: "3", outside: true },
  "set emptied": { text: 'const all = new Set(["a"]);', name: "all", read: "all.size", change: "all.clear();", from: "1", to: "0", outside: true },
  "member value": { text: 'const held: { name: string } = { name: "a" };', name: "held", read: "held.name", change: 'held.name = "b";', from: "a", to: "b", outside: true },
  "member added": { text: "const held: Record<string, string> = {};", name: "held", read: '(held.at ?? "none")', change: 'held.at = "b";', from: "none", to: "b", outside: true },
  "member removed": { text: 'const held: { at?: string } = { at: "a" };', name: "held", read: '(held.at ?? "none")', change: "delete held.at;", from: "a", to: "none", outside: true },
  "member deep": { text: 'const held = { of: { list: ["a"] } };', name: "held", read: "held.of.list.length", change: 'held.of.list.push("b");', from: "1", to: "2", outside: true },
  "member function": { text: 'const held = { show: (): string => "a" };', name: "held", read: "held.show()", change: 'held.show = () => "b";', from: "a", to: "b", outside: true },
  "class field": { text: "class Box { at = 1; }\nconst box = new Box();", name: "box", read: "box.at", change: "box.at = 2;", from: "1", to: "2", outside: true },
  "date": { text: "const day = new Date(0);", name: "day", read: "day.getUTCFullYear()", change: "day.setUTCFullYear(2001);", from: "1970", to: "2001", outside: true },
  "private field": { text: "class Box { #at = 1; up() { this.#at = 2; } get at() { return this.#at; } }\nconst box = new Box();", name: "box", read: "box.at", change: "box.up();", from: "1", to: "2", outside: true, silent: "a private field" },
  "weak map": { text: "const key = {};\nconst weak = new WeakMap<object, number>([[key, 1]]);\nconst weakAt = { of: () => weak.get(key) };", name: "weakAt", read: "weakAt.of()", change: "weak.set(key, 2);", from: "1", to: "2", silent: "a WeakMap" },
};
interface Via { text: string; name: string; call: string; early?: boolean }
const vias: Record<string, (kind: Kind) => Via> = {
  direct: ({ name, read }) => ({ text: `export { ${name} };`, name, call: read }),
  arrow: ({ read }) => ({ text: `export const tell = () => ${read};`, name: "tell", call: "tell()" }),
  declared: ({ read }) => ({ text: `export function tell() { return ${read}; }`, name: "tell", call: "tell()" }),
  deeper: ({ read }) => ({ text: `const inner = () => ${read};\nfunction middle() { return inner(); }\nexport const tell = () => middle();`, name: "tell", call: "tell()" }),
  member: ({ read }) => ({ text: `export const api = { tell() { return ${read}; } };`, name: "api", call: "api.tell()" }),
  getter: ({ read }) => ({ text: `export const api = { get now() { return ${read}; } };`, name: "api", call: "api.now" }),
  method: ({ read }) => ({ text: `class Teller { tell() { return ${read}; } }\nexport const teller = new Teller();`, name: "teller", call: "teller.tell()" }),
  static: ({ read }) => ({ text: `export class Teller { static tell() { return ${read}; } }`, name: "Teller", call: "Teller.tell()" }),
  made: ({ read }) => ({ text: `const make = () => () => ${read};\nexport const tell = make();`, name: "tell", call: "tell()" }),
  bound: ({ read }) => ({ text: `function plain(after: string) { return ${read} + after; }\nexport const tell = plain.bind(undefined, "");`, name: "tell", call: "tell()" }),
  fallback: ({ read }) => ({ text: `export const tell = (one: string | number | undefined = ${read}) => one;`, name: "tell", call: "tell()" }),
  listed: ({ read }) => ({ text: `export const tellers = [() => ${read}];`, name: "tellers", call: "tellers[0]?.()" }),
  early: ({ read }) => ({ text: `export const start = ${read};`, name: "start", call: "start", early: true }),
};
const whens: Record<string, (what: string) => string> = {
  plain: (what) => what,
  loop: (what) => `for (const one of [1]) if (one > 0) { ${what} }`,
  callback: (what) => `[1].forEach(() => { ${what} });`,
  helper: (what) => `const go = () => { ${what} };\ngo();`,
  caught: (what) => `try { ${what} } catch { void 0; }`,
  awaited: (what) => `await Promise.resolve();\n${what}`,
  declared: (what) => `export const two = (() => { ${what} return 2; })();`,
  timer: (what) => `setTimeout(() => { ${what} }, 0);`,
  promise: (what) => `void Promise.resolve().then(() => { ${what} });`,
};
const whos = ["own", "own function", "other", "other", "other inside", "given", "case", "render", "render", "render own"] as const;
const places = ["text", "attribute", "handler", "effect", "behaviour", "client", "side", "row", "derived", "child", "given state"] as const;

export function familyCase(n: number, seed: number): Case {
  const next = random(seed * 100_003 + n);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)] as T;
  const kindName = pick(Object.keys(kinds));
  const kind = kinds[kindName] as Kind;
  const viaName = pick(["direct", "direct", ...Object.keys(vias)]);
  const via = (vias[viaName] as (kind: Kind) => Via)(kind);
  let who = pick(whos) as string;
  if ((who === "other inside" || who === "given") && !kind.outside) who = "other";
  const inRender = who.startsWith("render");
  const whenName = inRender ? "plain" : pick(["plain", "plain", "plain", ...Object.keys(whens)]);
  const when = whens[whenName] as (what: string) => string;
  const place = pick(places) as string;
  const again = pick([true, false, false]) && kindName !== "replaced number";
  const own = who === "own" ? `${when(kind.change)}\n` : who === "own function" ? `${when("change();")}\n` : "";
  const inside = who === "other inside" || who === "given";
  const exported = inside && viaName !== "direct" ? `export { ${kind.name} };\n` : "";
  const a = `${kind.text}\nexport function change() { ${kind.change} }\n${via.early ? `${via.text}\n${exported}${own}` : `${own}${via.text}\n${exported}`}`;
  const from = `./a-k${n}.tsx`;
  const b = who === "other" ? `import { change } from "${from}";\n${when("change();")}\nexport {};\n`
    : who === "other inside" ? `import { ${kind.name} } from "${from}";\n${when(kind.change)}\nexport {};\n`
    : who === "given" ? `import { ${kind.name} } from "${from}";\nimport { fill } from "./c-k${n}.tsx";\n${when(`fill(${kind.name});`)}\nexport {};\n`
    : who === "render" ? `import { change } from "${from}";\nexport function Setter() { change(); return <i class="set">set</i>; }\n` : undefined;
  const c = who === "given" ? `import type { ${kind.name} as It } from "${from}";\nexport function fill(${kind.name}: typeof It): void { ${kind.change} }\n` : undefined;
  const call = via.call;
  const shown = `n + ":" + ${call}`;
  const at: Record<string, { state?: string; markup: string }> = {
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
  const { state = "", markup } = at[place] as { state?: string; markup: string };
  const mark = place === "handler" ? ` seen = ${shown};` : place === "row" ? " rows = [...rows, n];" : "";
  const imports = [
    ...(b === undefined ? [] : who === "render" ? [`import { Setter } from "./b-k${n}.tsx";`] : [`import "./b-k${n}.tsx";`]),
    ...(place === "behaviour" ? [`import show from "./s-k${n}.client.ts";`] : []),
    ...(place === "behaviour" ? (who === "case" || who === "render own" ? [`import { change } from "${from}";`] : []) : [`import { ${via.name}${who === "case" || who === "render own" ? ", change" : ""} } from "${from}";`]),
  ].join("\n");
  const page = `${imports}\n${who === "case" ? `${when("change();")}\n` : ""}${place === "child" ? 'function Child({ val }: { val: string }) { return <b class="out">{val}</b>; }\n' : ""}${who === "render own" ? 'function Own() { change(); return <i class="set">set</i>; }\n' : ""}export function Case${n}() {\n  let n = $state(1);\n  ${state}\n  return <section id="k${n}"><button type="button" class="step" onClick={() => { n += 1;${mark} }}>{n}</button>${markup}</section>;\n}\n`;
  const setter = who === "render" ? "<Setter />" : who === "render own" ? "<Own />" : "";
  const files: Record<string, string> = {
    [`src/cases/a-k${n}.tsx`]: a,
    ...(b !== undefined && { [`src/cases/b-k${n}.tsx`]: b }), ...(c !== undefined && { [`src/cases/c-k${n}.tsx`]: c }),
    ...(place === "behaviour" && { [`src/cases/s-k${n}.client.ts`]: `import { ${via.name} } from "${from}";\nexport default function show(box: HTMLElement): void { box.title = "c:" + ${call}; }\n` }),
    [`src/cases/k${n}.tsx`]: setter === "" ? page : `${page.replace(`export function Case${n}(`, `function Shown${n}(`)}export function Case${n}() { return <>${setter}<Shown${n} />${again ? setter : ""}</>; }\n`,
  };
  const value = via.early ? kind.from : kind.to;
  const wantAt = (step: number): string[] => {
    const now = step + 1;
    if (place === "side") return now > 1 ? [`${now}:${value}`] : [];
    if (place === "row") return Array.from({ length: now }, (_, row) => `${row + 1}:${value}`);
    if (place === "handler") return [now > 1 ? `${now}:${value}` : "-"];
    if (place === "client" || place === "behaviour") return [`c:${value}`];
    return [`${now}:${value}`];
  };
  const silent = via.early ? undefined : kind.silent ?? (who.startsWith("own") && (whenName === "timer" || whenName === "promise") ? "a timer or a promise that the browser runs too" : undefined);
  return { n, name: `${kindName} / ${viaName} / ${who} ${whenName} / ${place}`, files, wants: Array.from({ length: steps }, (_, step) => wantAt(step)), expect: "either", ...(silent !== undefined && { apart: `${silent} (SPEC 28)` }) };
}
