const random = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const steps = 4;
export interface Case { n: number; name: string; files: Record<string, string>; wants: string[][]; expect: "build" | "refuse" | "either"; apart?: string; still?: string }
type Next = () => number;
const pick = <T>(next: Next, list: readonly T[]): T => list[Math.floor(next() * list.length)] as T;

const kept = {
  array: { text: "const list: number[] = [1];", read: "list.length", change: "list.push(2);", from: "1", to: "2" },
  first: { text: 'const list: string[] = ["b"];', read: "list[0]", change: 'list.unshift("a");', from: "b", to: "a" },
  map: { text: "const all = new Map<string, number>();", read: "all.size", change: 'all.set("a", 1);', from: "0", to: "1" },
  set: { text: 'const all = new Set<string>(["a"]);', read: '[...all].join("")', change: 'all.add("b");', from: "a", to: "ab" },
  object: { text: 'const held: { name: string } = { name: "a" };', read: "held.name", change: 'held.name = "b";', from: "a", to: "b" },
  deep: { text: 'const held = { at: { names: ["a"] } };', read: "held.at.names.length", change: 'held.at.names.push("b");', from: "1", to: "2" },
  number: { text: "let count = 0;", read: "count", change: "count += 1;", from: "0", to: "1" },
  string: { text: 'let word = "a";', read: "word", change: 'word = "b";', from: "a", to: "b" },
} as const;
const readers = {
  arrow: { text: "export const size = () => READ;", call: "size()", name: "size" },
  function: { text: "export function size() { return READ; }", call: "size()", name: "size" },
  other: { text: "const inner = () => READ;\nexport const size = () => inner();", call: "size()", name: "size" },
  member: { text: "export const api = { size: () => READ };", call: "api.size()", name: "api" },
  nested: { text: "const inner = () => READ;\nexport const api = { of: { size: () => inner() } };", call: "api.of.size()", name: "api" },
  made: { text: "const make = () => () => READ;\nexport const size = make();", call: "size()", name: "size" },
  argument: { text: 'export const size = (after: string) => READ + after;', call: 'size("")', name: "size" },
} as const;
const changers = {
  call: "add();",
  loop: "for (const one of [1]) if (one) add();",
  callback: "[1].forEach(() => add());",
  helper: "const go = () => { add(); };\ngo();",
  condition: "if (Date.now() > 0) add();",
  declaration: "export const two = (() => { add(); return 2; })();",
  timer: "setTimeout(() => add(), 0);",
  promise: "void Promise.resolve().then(() => add());",
  none: "export {};",
} as const;
const uses = {
  text: { state: "", at: '<b class="out">{n + ":" + CALL}</b>' },
  attribute: { state: "", at: '<b class="out" title={n + ":" + CALL}>a</b>' },
  derived: { state: 'const all = $derived(n + ":" + CALL);', at: '<b class="out">{all}</b>' },
  side: { state: "", at: '<div>{n > 1 ? <b class="out">{n + ":" + CALL}</b> : null}</div>' },
  row: { state: "", at: '<div>{rows.map((row) => <b key={row} class="out">{row + ":" + CALL}</b>)}</div>' },
  handler: { state: 'let seen = $state("-");', at: '<b class="out">{seen}</b>' },
  effect: { state: 'let seen = $state("-"); $effect(() => { seen = n + ":" + CALL; });', at: '<b class="out">{seen}</b>' },
  child: { state: "", at: '<Child val={n + ":" + CALL} />' },
} as const;

function moduleCase(n: number, next: Next): Case {
  const [k, r, c, u] = [pick(next, Object.keys(kept)), pick(next, Object.keys(readers)), pick(next, Object.keys(changers)), pick(next, Object.keys(uses))] as [keyof typeof kept, keyof typeof readers, keyof typeof changers, keyof typeof uses];
  const who = pick(next, ["other", "other", "case", "loaded"] as const);
  const [state, reader, use] = [kept[k], readers[r], uses[u]];
  const late = c === "timer" || c === "promise";
  const value = c === "none" ? state.from : state.to;
  const call = reader.call;
  const fill = `import { add } from "./a-k${n}.tsx";\n${changers[c]}\n`;
  const text = (step: number): string[] => {
    const at = step + 1;
    if (u === "side") return at > 1 ? [`${at}:${value}`] : [];
    if (u === "row") return Array.from({ length: at }, (_, row) => `${row + 1}:${value}`);
    if (u === "handler") return [at > 1 ? `${at}:${value}` : "-"];
    return [`${at}:${value}`];
  };
  return {
    n, name: `${k} ${r} ${c} by ${who}, shown in ${u}`,
    files: {
      [`src/cases/a-k${n}.tsx`]: `${state.text}\n${reader.text.replace("READ", state.read)}\nexport function add() { ${state.change} }\n`,
      ...(who === "case" ? {} : { [`src/cases/b-k${n}.tsx`]: `${fill}${who === "loaded" ? "export const full = 1;\n" : ""}` }),
      [`src/cases/k${n}.tsx`]: `import { ${reader.name}${who === "case" && c !== "none" ? ", add" : ""} } from "./a-k${n}.tsx";\n${who === "case" ? (c === "none" ? "" : `${changers[c]}\n`) : who === "loaded" ? `import { full } from "./b-k${n}.tsx";\n` : `import "./b-k${n}.tsx";\n`}${u === "child" ? 'function Child({ val }: { val: string }) { return <b class="out">{val}</b>; }\n' : ""}export function Case${n}() {\n  let n = $state(1);\n  ${u === "row" ? "let rows = $state([1]);" : ""}${use.state.replaceAll("CALL", call)}\n  return <section id="k${n}"><button type="button" class="step" onClick={() => { n += 1;${u === "row" ? " rows = [...rows, n];" : ""}${u === "handler" ? ` seen = n + ":" + ${call};` : ""} }}>{n${who === "loaded" ? " + full" : ""}}</button>${use.at.replaceAll("CALL", call)}</section>;\n}\n`,
    },
    wants: Array.from({ length: steps }, (_, step) => text(step)),
    expect: c === "none" || who === "loaded" ? "build" : late || c === "declaration" ? "either" : "refuse",
    ...(late && { apart: "a timer or a promise (SPEC 28.1)" }), ...(c === "declaration" && { apart: "a declaration that calls a function (a warning by SPEC 28.2)" }),
  };
}

const plain = ["title", "data-val", "aria-label", "lang", "class"] as const;
function spreadCase(n: number, next: Next): Case {
  const order = pick(next, ["props own", "props own", "props own", "own props", "attribute props own", "props own attribute", "props own last"] as const);
  const element = pick(next, ["button", "button", "button", "slot", "slot", "a", "input", "part"] as const);
  const place = pick(next, ["here", "here", "side", "row", "given"] as const);
  const live = [...new Set([pick(next, plain), pick(next, plain)])] as string[];
  if (element === "a" && next() < 0.5) live.push("href");
  if (element === "input" && next() < 0.5) live.push("value");
  const others = ["title", "data-val", "aria-label", "lang", "class", "id", "data-wid"].filter((name) => !live.includes(name));
  const own = [...new Set([pick(next, others), pick(next, others)])] as string[];
  const same = next() < 0.25 ? pick(next, live) : undefined;
  if (same !== undefined) own.push(same);
  const last = ["data-zed"];
  const from = pick(next, ["prop", "constant", "maybe"] as const);
  const attributes = order.split(" ").map((one) => ({ props: "{...props}", own: from === "constant" ? "{...mine}" : "{...own}", attribute: 'data-abc="1"', last: '{...{ "data-zed": "z" }}' })[one]).join(" ");
  const kids = element === "input" ? "" : "{children}";
  const tag = element === "a" || element === "input" ? element : "button";
  const body = element === "slot" ? `<Slot of={render ?? <button />} ${attributes}>${kids}</Slot>` : element === "part" ? `<Inner ${attributes}>${kids}</Inner>` : element === "input" ? `<input ${attributes} />` : `<${tag} ${attributes}>${kids}</${tag}>`;
  const type = `JSX.IntrinsicElements["${tag}"]`;
  const mine = JSON.stringify(Object.fromEntries(own.map((name) => [name, name === "href" ? "/own" : `own${name}`])));
  const given = (value: string): string => live.map((name) => `${name}={${name === "href" ? `"/" + ${value}` : value}}`).join(" ");
  const use = (value: string): string => { const one = `<Stand ${from === "constant" ? "" : `own={${from === "maybe" ? "n0 ? mine : undefined" : "mine"}} `}${given(value)}${element === "input" ? " />" : ">t</Stand>"}`; return place === "given" ? `<Box render={(more) => <Stand {...more} ${from === "constant" ? "" : "own={mine} "}${given(value)}${element === "input" ? " />" : ">t</Stand>"}} />` : one; };
  const at = { here: use('"v" + n'), given: use('"v" + n'), side: `<div>{n % 2 === 0 ? ${use('"v" + n')} : null}</div>`, row: `<div>{rows.map((row) => <p key={row}><Stand ${from === "constant" ? "" : "own={mine} "}${given('"v" + row')}${element === "input" ? " />" : ">t</Stand>"}</p>)}</div>` }[place];
  const show = (value: string): string => {
    const all: Record<string, string> = {};
    for (const one of order.split(" ")) {
      if (one === "props") for (const name of live) all[name] = name === "href" ? `/${value}` : value;
      if (one === "own") for (const name of own) all[name] = name === "class" && all.class !== undefined ? `${all.class} ownclass` : name === "href" ? "/own" : `own${name}`;
      if (one === "attribute") all["data-abc"] = "1";
      if (one === "last") for (const name of last) all[name] = "z";
    }
    return Object.keys(all).sort().map((name) => `${name}=${all[name]}`).join(" ");
  };
  const wants = Array.from({ length: steps }, (_, step) => (place === "side" ? (step % 2 === 1 ? [show(`v${step + 1}`)] : []) : place === "row" ? Array.from({ length: step + 1 }, (_, row) => show(`v${row + 1}`)) : [show(`v${step + 1}`)]));
  const first = order.indexOf("props") < order.indexOf("own");
  return {
    n, name: `${element} ${order}, live ${live.join("+")}, own ${own.join("+")} from ${from}, ${place}`,
    files: { [`src/cases/k${n}.tsx`]: `${element === "slot" ? 'import { Slot } from "statosphere";\n' : ""}import type { Children } from "statosphere";\ntype P = Omit<${type}, "children" | "class"> & { class?: string; own?: Record<string, string>; children?: Children; render?: JSX.Element };\nconst mine: Record<string, string> = ${mine};\nconst n0 = mine !== undefined;\nvoid n0;\n${element === "part" ? `function Inner({ children, ...rest }: P) { return <button {...rest}>{children}</button>; }\n` : ""}${place === "given" ? 'function Box({ render }: { render: (more: { "data-mid": string }) => JSX.Element }) { return <div>{render({ "data-mid": "m" })}</div>; }\n' : ""}function Stand({ own, children, render, ...props }: P) { return ${body}; }\nexport function Case${n}() {\n  let n = $state(1);\n  ${place === "row" ? "let rows = $state([1]);" : ""}\n  return <section id="k${n}"><button type="button" class="step" onClick={() => { n += 1;${place === "row" ? " rows = [...rows, n];" : ""} }}>step</button><div class="outs">${at}</div></section>;\n}\n` },
    wants,
    expect: !first ? "either" : same !== undefined && same !== "class" ? "refuse" : live.some((name) => name === "href" || name === "value") || place === "row" || place === "given" || element === "part" || same === "class" ? "either" : "build",
  };
}
export const caseOf = (kind: string, n: number, seed: number): Case => { const next = random(seed * 100_003 + n); return kind === "modules" ? moduleCase(n, next) : spreadCase(n, next); };
