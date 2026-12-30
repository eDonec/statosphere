import { type Case, steps } from "./more-cases.ts";

const random = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
interface Thing { text: string; name: string; change: string }
const things = {
  object: { text: 'const held = { word: "a", seen: "b" };', name: "held", change: 'held.seen = "cc";' },
  grown: { text: 'const held: Record<string, string> = { word: "a", seen: "b" };', name: "held", change: 'held.more = "cc";' },
  deep: { text: 'const held = { one: { word: "a" }, two: { seen: "b" } };', name: "held", change: 'held.two.seen = "cc";' },
  list: { text: 'const list = ["a", "b"];', name: "list", change: 'list[1] = "cc";' },
  longer: { text: 'const list = ["a", "b"];', name: "list", change: 'list.push("cc");' },
  map: { text: 'const all = new Map([["word", "a"], ["seen", "b"]]);', name: "all", change: 'all.set("seen", "cc");' },
} satisfies Record<string, Thing>;
interface Read { of: keyof typeof things; how: string; call: string; from: string; to: string; plain?: true; help?: string }
const typed = "{ word: string; seen: string }";
const reads: Read[] = [
  { of: "object", how: "fixed", call: "held.word", from: "a", to: "a", plain: true },
  { of: "object", how: "fixed", call: "held.seen", from: "b", to: "cc" },
  { of: "object", how: "fixed text key", call: 'held["word"]', from: "a", to: "a", plain: true },
  { of: "object", how: "computed", call: "held[key]", from: "a", to: "a", help: 'export const key = "word" as "word" | "seen";' },
  { of: "object", how: "computed", call: "held[key]", from: "b", to: "cc", help: 'export const key = "seen" as "word" | "seen";' },
  { of: "object", how: "taken apart", call: "take(held)", from: "a", to: "a", help: `export const take = ({ word }: ${typed}) => word;` },
  { of: "object", how: "rest", call: "take(held)", from: "b", to: "cc", help: `export const take = ({ word, ...rest }: ${typed}) => (word === "" ? "" : rest.seen);` },
  { of: "object", how: "spread", call: "({ ...held }).word", from: "a", to: "a" },
  { of: "object", how: "spread", call: "({ ...held }).seen", from: "b", to: "cc" },
  { of: "object", how: "spread over", call: '({ ...held, seen: "d" }).seen', from: "d", to: "d" },
  { of: "object", how: "handed on", call: "take(held)", from: "a", to: "a", help: `export function take(one: ${typed}): string { return one.word; }` },
  { of: "object", how: "handed on", call: "take(held)", from: "b", to: "cc", help: `export function take(one: ${typed}): string { return one.seen; }` },
  { of: "object", how: "member handed on", call: "take(held.word)", from: "a!", to: "a!", plain: true, help: 'export function take(one: string): string { return one + "!"; }' },
  { of: "object", how: "listed values", call: 'Object.values(held).join("")', from: "ab", to: "acc" },
  { of: "object", how: "listed names", call: 'Object.keys(held).join("")', from: "wordseen", to: "wordseen" },
  { of: "object", how: "listed as text", call: "JSON.stringify(held).length", from: "23", to: "24" },
  { of: "grown", how: "fixed", call: "held.word", from: "a", to: "a", plain: true },
  { of: "grown", how: "listed names", call: "Object.keys(held).length", from: "2", to: "3" },
  { of: "grown", how: "walked", call: "take(held)", from: "ab", to: "abcc", help: 'export function take(one: Record<string, string>): string { let all = ""; for (const name in one) all += one[name]; return all; }' },
  { of: "grown", how: "asked for", call: '("more" in held ? "yes" : "no")', from: "no", to: "yes" },
  { of: "deep", how: "fixed", call: "held.one.word", from: "a", to: "a", plain: true },
  { of: "deep", how: "fixed", call: "held.two.seen", from: "b", to: "cc" },
  { of: "deep", how: "member handed on", call: "take(held.one)", from: "a", to: "a", plain: true, help: "export function take(one: { word: string }): string { return one.word; }" },
  { of: "deep", how: "spread", call: "({ ...held }).one.word", from: "a", to: "a" },
  { of: "list", how: "fixed", call: "list[0]", from: "a", to: "a", plain: true },
  { of: "list", how: "fixed", call: "list[1]", from: "b", to: "cc" },
  { of: "list", how: "length", call: "list.length", from: "2", to: "2", plain: true },
  { of: "list", how: "listed", call: 'list.join("")', from: "ab", to: "acc" },
  { of: "list", how: "spread", call: "[...list].length", from: "2", to: "2" },
  { of: "longer", how: "fixed", call: "list[0]", from: "a", to: "a", plain: true },
  { of: "longer", how: "length", call: "list.length", from: "2", to: "3" },
  { of: "longer", how: "listed", call: 'list.map((one) => one).join("")', from: "ab", to: "abcc" },
  { of: "map", how: "fixed", call: 'all.get("word")', from: "a", to: "a" },
  { of: "map", how: "fixed", call: 'all.get("seen")', from: "b", to: "cc" },
  { of: "map", how: "listed", call: '[...all.values()].join("")', from: "ab", to: "acc" },
];
const times = ["later", "later", "later in a function", "at load before", "at load before, elsewhere", "at load after", "at load after, elsewhere", "in the component"] as const;
const bys = ["own", "other", "render", "timer"] as const;
const places = ["text", "attribute", "handler", "effect", "behaviour", "client", "side", "row", "derived", "child"] as const;

export function readsCase(n: number, seed: number): Case {
  const next = random(seed * 100_043 + n);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)] as T;
  const read = reads[(n + seed * 11) % reads.length] as Read;
  const thing = things[read.of];
  const time = pick(times);
  const by = time === "at load after" ? "own" : time === "at load after, elsewhere" ? pick(["own", "other"] as const) : pick(bys);
  const place = pick(time === "in the component" ? places.filter((one) => one !== "behaviour") : places);
  const [a, b, c, d] = ["a", "b", "c", "d"].map((letter) => `./${letter}-k${n}.ts`) as [string, string, string, string];
  const helped = read.help?.match(/(?:const|function) (\w+)/)?.[1];
  const help = helped === undefined ? "" : `import { ${helped} } from "${c}";\n`;
  const far = time.endsWith("elsewhere");
  const atLoad = time.startsWith("at load");
  const start = `export const start = ${read.call};\n`;
  const inside = `${time === "at load before" ? start : ""}${by === "own" ? `${thing.change}\n` : ""}${time === "at load after" ? start : ""}${time === "later in a function" ? `export const tell = () => ${read.call};\n` : ""}`;
  const name = atLoad ? "start" : time === "later in a function" ? "tell" : thing.name;
  const call = atLoad ? "start" : time === "later in a function" ? "tell()" : time === "in the component" ? "mine" : read.call;
  const direct = call === read.call || time === "in the component";
  const from = far ? d : a;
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
  };
  const { state = "", markup: spot } = at[place === "derived" && thing.name === "all" ? "text" : place] as { state?: string; markup: string };
  const mark = place === "handler" ? ` seen = ${shown};` : place === "row" ? " rows = [...rows, n];" : "";
  const changing = by === "other" || by === "timer" ? `import "${b}";\n` : by === "render" ? `import { Setter } from "./b-k${n}.tsx";\n` : "";
  const taking = place === "behaviour" ? `import show from "./s-k${n}.client.ts";\n` : `import { ${name} } from "${from}";\n${direct ? help : ""}`;
  const body = `  let n = $state(1);\n  ${time === "in the component" ? `const mine = ${read.call};` : ""} ${state}\n  return <section id="k${n}"><button type="button" class="step" onClick={() => { n += 1;${mark} }}>{n}</button>${spot}</section>;\n}\n`;
  const child = place === "child" ? 'function Child({ val }: { val: string }) { return <b class="out">{val}</b>; }\n' : "";
  const page = `${time === "at load before, elsewhere" ? `${taking}${changing}` : `${changing}${taking}`}${child}${by === "render" ? `function Shown${n}() {\n${body}export function Case${n}() { return <><Setter /><Shown${n} /></>; }\n` : `export function Case${n}() {\n${body}`}`;
  const files: Record<string, string> = {
    [`src/cases/a-k${n}.ts`]: `${atLoad && !far || time === "later in a function" ? help : ""}${thing.text}\n${inside}export { ${thing.name} };\n`,
    ...(by === "other" && { [`src/cases/b-k${n}.ts`]: `import { ${thing.name} } from "${a}";\n${thing.change}\n` }),
    ...(by === "timer" && { [`src/cases/b-k${n}.ts`]: `import { ${thing.name} } from "${a}";\nsetTimeout(() => { ${thing.change} }, 0);\n` }),
    ...(by === "render" && { [`src/cases/b-k${n}.tsx`]: `import { ${thing.name} } from "${a}";\nexport function Setter() { ${thing.change} return <i class="set">set</i>; }\n` }),
    ...(read.help !== undefined && { [`src/cases/c-k${n}.ts`]: `${read.help}\n` }),
    ...(far && { [`src/cases/d-k${n}.ts`]: `${time === "at load after, elsewhere" && by === "other" ? `import "${b}";\n` : ""}import { ${thing.name} } from "${a}";\n${help}${start}` }),
    ...(place === "behaviour" && { [`src/cases/s-k${n}.client.ts`]: `import { ${name} } from "${from}";\n${direct ? help : ""}export default function show(box: HTMLElement): void { box.title = "c:" + ${call}; }\n` }),
    [`src/cases/k${n}.tsx`]: page,
  };
  const before = time === "at load before" || (time === "at load before, elsewhere" && by !== "own");
  const value = before ? read.from : read.to;
  const right = value === read.from;
  const wantAt = (step: number): string[] => {
    const now = step + 1;
    if (place === "side") return now > 1 ? [`${now}:${value}`] : [];
    if (place === "row") return Array.from({ length: now }, (_, row) => `${row + 1}:${value}`);
    if (place === "handler") return [now > 1 ? `${now}:${value}` : "-"];
    if (place === "client" || place === "behaviour") return [`c:${value}`];
    return [`${now}:${value}`];
  };
  return { n, name: `${right ? "same" : "other"} / ${read.of} ${read.how} / ${time} / ${by} / ${place}`, files, wants: Array.from({ length: steps }, (_, step) => wantAt(step)), expect: right && (before || read.plain === true) ? "build" : "either" };
}
