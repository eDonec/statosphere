// Makes the cases. `step` undefined is the site under test, a number the site whose first values are those of that step.
export type Mode = "fixed" | "follow" | "absent" | "later" | "away";
export type Place = "plain" | "shown" | "rows" | "list" | "hidden";
export interface Use { place: Place; provider: "none" | "component" | "rootless" | "direct"; modes: Record<string, Mode>; seqs: Record<string, (string | undefined)[]>; fn: boolean; wrap: "none" | "spread" | "names"; look: Mode }
export interface Read { how: string; from: string; via: string }
export interface Case { n: number; sources: ("prop" | "ctx" | "own")[]; style: "object" | "pattern"; taken: "pattern" | "whole"; self: boolean; reads: Read[]; uses: Use[]; idle?: string; box?: number; named?: number
  ask?: number;
  // A store that `Bump` (1) or the component of the case (2) writes, read in the field `box`.
  store?: 1 | 2;
  // A state that only its readers assign, given to two contexts, or more; `res` a field made of a resource.
  nil?: { leaves: { how: number; reads: number[]; at: number }[]; uses: { leaf: number; around: number; place: number }[] };
  slot?: { parts: { attrs: number[]; own: boolean; deep: boolean }[]; uses: { part: number; given: number; attrs: number[]; kids: number; place: number }[]; shows: { how: number; fn: number; value: number; place: number; kid: boolean }[]; fns: { host: number; attr: number; given: number; fn: number; part: number; plain: number; place: number }[] };
  tell?: { style: number; fn: number; used: number; own: boolean; place: number; second: boolean; given: number }[];
  hold?: { form: number; named?: number; live: boolean; bound: boolean; watched: boolean; around: boolean; res?: number; third: boolean };
}
export const results = ["data.value ?? []", "[data.loading]", "{ v: data.value }", "via", "data.value", "{ e: data.error !== undefined }", "[via]", "all"];
export const steps = 4;
// What a provider gives beside, a new object at each read by its form alone; `Q` is the value of the use.
export const boxes = ["[Q]", "Q !== undefined && { a: Q }", "Q ? { a: Q } : { b: 1 }", "Q ?? []", "Q || { z: 0 }", "{ a: Q }", "Q === \"b\" ? [1] : Q", "(Q ?? [])!", "[[Q]][0]", "Q"];
// A field that names a constant of the provider's component: how that is declared, and what the field says.
export const named: readonly (readonly [string, string])[] = [["$derived((Q ?? \"\").split(\"\"))", "madeN"], ["$derived([Q])", "madeN"], ["$derived({ a: Q })", "madeN"], ["$derived({ in: [Q] })", "madeN.in"], ["Q === undefined ? [] : [Q]", "madeN"], ["$derived(Q)", "madeN"], ["$derived([Q].map((one) => one))", "Q ? madeN : []"], ["$derived([Q].filter(Boolean))", "madeN ?? 0"]];
// Forms that only cases with a store take.
export const more = ["up(Q)", "[Q].map((one) => one)", "`${Q}`", "(Q ?? \"\") + \"!\""];
const formOf = (at: number): string => [...boxes, ...more][at] as string;
export const storeSeq = [undefined, "sb", undefined, "sd"];
export const random = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const hows = ["text", "attribute", "data", "class", "classes", "style", "condition", "and", "early", "static-row", "client-row", "handler", "effect", "child", "child-in-condition", "input", "control", "fn-child", "fn-child"];
export const vias = ["direct", "const", "call", "derived", "derived-call", "first", "const-of-first", "id", "const-of-const", "fn", "fn-const"];
const modes: Mode[] = ["fixed", "follow", "absent", "later", "away"];
const places: Place[] = ["plain", "plain", "plain", "shown", "hidden", "rows", "list"];
const seqOf = (mode: Mode, r: () => number): (string | undefined)[] => {
  if (mode === "fixed") return Array(steps).fill("f");
  if (mode === "absent") return Array(steps).fill(undefined);
  if (mode === "later") return r() < 0.5 ? [undefined, "b", "c", "c"] : [undefined, undefined, "b", "b"];
  if (mode === "away") return r() < 0.5 ? ["a", undefined, "b", undefined] : ["a", "a", undefined, "a"];
  return r() < 0.5 ? ["a", "b", "b", "c"] : ["a", "a", "b", "a"];
};
export function caseOf(n: number, seed: number): Case {
  const r = random(seed * 100003 + n * 7919);
  const pick = <T>(all: readonly T[]): T => all[Math.floor(r() * all.length)] as T;
  const kinds = [["prop"], ["ctx"], ["prop", "ctx"], ["prop", "ctx"], ["prop", "own"], ["ctx", "own"], ["prop", "prop"], ["prop"], ["ctx"]] as Case["sources"][];
  const sources = pick(kinds);
  const names = sources.map((_, at) => `v${at}`);
  let self = sources.length === 1 && sources[0] === "prop" && r() < 0.35;
  const reads = Array.from({ length: 1 + Math.floor(r() * 3) }, (): Read => ({ how: pick(hows), from: names.length > 1 && r() < 0.25 ? names.join("+") : pick(names), via: pick(vias) }));
  const uses = Array.from({ length: 2 + Math.floor(r() * 3) }, (): Use => {
    const own: Use = { place: pick(places), provider: pick(["none", "component", "rootless", "direct"] as const), modes: {}, seqs: {}, fn: false, wrap: pick(["none", "none", "spread", "names"] as const), look: pick(["fixed", "follow", "absent", "later", "away"] as const) };
    names.forEach((name) => { own.modes[name] = pick(modes); own.seqs[name] = seqOf(own.modes[name] as Mode, r); });
    return own;
  });
  for (const read of reads) if (sources.includes("own") && r() < 0.95 && read.from.split("+").some((name) => sources[Number(name.slice(1))] === "own")) read.via = pick(["direct", "derived", "derived-call"]);
  for (const read of reads) if (read.via.startsWith("fn")) read.from = read.from.split("+")[0] as string;
  for (const read of reads) if (read.via.startsWith("fn") && sources[Number(read.from.slice(1))] === "own") read.via = "derived";
  const fnChild = reads.filter(({ how }) => how === "fn-child");
  if (fnChild.length > 0) for (const use of uses) {
    const still = fnChild.every(({ from }) => from.split("+").every((name) => { const kind = sources[Number(name.slice(1))]; return kind === "own" ? false : kind === "ctx" ? use.provider === "none" || ["fixed", "absent"].includes(use.modes[name] as string) : ["fixed", "absent"].includes(use.modes[name] as string); }));
    use.fn = still ? r() < 0.75 : r() < 0.04;
    use.seqs["look"] = seqOf(use.look, r);
  }
  if (sources.length === 1 && fnChild.length > 0) self = false;
  const isConst = reads.some(({ via }) => ["const", "call", "const-of-first", "id", "const-of-const", "fn-const"].includes(via));
  let direct = false;
  for (const use of uses) {
    if (isConst && ["shown", "hidden", "list"].includes(use.place) && r() < 0.85) use.place = "plain";
    if ((sources.includes("own") || reads.some(({ how }) => how === "client-row")) && ["shown", "hidden", "list"].includes(use.place)) use.place = r() < 0.5 ? "plain" : "rows";
    if (use.provider === "direct" && direct && r() < 0.9) use.provider = r() < 0.5 ? "component" : "rootless";
    direct ||= use.provider === "direct";
  }
  // A control that a value leaves stays as it is (SPEC 8.9), which a page made anew cannot tell.
  for (const read of reads) if (read.how === "control") {
    const from = read.from.split("+").map((name) => Number(name.slice(1)));
    if (from.some((at) => sources[at] === "own")) read.how = "input";
    else for (const use of uses) for (const at of from) if (use.modes[`v${at}`] === "away") { use.modes[`v${at}`] = "follow"; use.seqs[`v${at}`] = ["a", "b", "b", "c"]; }
  }
  const style = pick(["object", "pattern"] as const);
  const taken = pick(["pattern", "whole"] as const);
  // A stream of its own, so a seed gives the cases it always gave, with these beside.
  const beside = random(seed * 7 + n * 104729 + 5);
  const idle = beside() < 0.6 ? ["item", "state", "both", "made"][Math.floor(beside() * 4)] : undefined;
  const box = (self || sources.includes("ctx")) && beside() < 0.7 ? Math.floor(beside() * boxes.length) : undefined;
  const chosen = random(seed * 13 + n * 7919 + 3);
  const name = box !== undefined && chosen() < 0.6 ? Math.floor(chosen() * named.length) : undefined;
  const asked = random(seed * 17 + n * 6007 + 11);
  const ask = !process.env.NOASK && seed >= 1000 && style === "object" && (self || sources.includes("ctx")) ? Math.floor(asked() * 5) : 0;
  const kept = random(seed * 23 + n * 4001 + 7);
  const store = seed >= 2000 && (self || sources.includes("ctx")) && kept() < 0.8 ? (kept() < 0.75 ? 1 : 2) : undefined;
  const hs = random(seed * 29 + n * 3001 + 13);
  if (seed >= 5000) {
    const d = (of: number): number => Math.floor(hs() * of);
    const some = (of: number, p: number): number[] => Array.from({ length: of }, (_, at) => at).filter(() => hs() < p);
    const slot = { parts: Array.from({ length: 2 }, () => ({ attrs: some(6, 0.4), own: hs() < 0.4, deep: hs() < 0.3 })), uses: Array.from({ length: 4 }, () => ({ part: d(2), given: d(7), attrs: some(5, 0.35), kids: d(4), place: d(5) })), shows: Array.from({ length: 3 }, () => ({ how: d(6), fn: d(7), value: d(3), place: d(5), kid: hs() < 0.3 })), fns: [] as unknown[] };
    if (seed >= 6000) Object.assign(slot, { uses: slot.uses.slice(0, 1), shows: [], fns: Array.from({ length: 3 }, () => ({ host: d(3), attr: d(4), given: d(4), fn: d(10), part: d(2), plain: d(9), place: d(5) })) });
    return { n, sources: [], style, taken, self: false, reads: [], uses: [], slot } as unknown as Case;
  }
  if (seed >= 4500) {
    const d = (of: number): number => Math.floor(hs() * of);
    const nil = { leaves: Array.from({ length: 3 }, () => ({ how: d(4), reads: Array.from({ length: 1 + d(3) }, () => d(8)), at: d(4) })), uses: Array.from({ length: 5 }, () => ({ leaf: d(3), around: d(4), place: d(5) })).map((use) => (use.around % 3 === 0 || use.place % 2 === 1 || use.place === 0 ? use : { ...use, place: 3 })) };
    return { n, sources: [], style, taken, self: false, reads: [], uses: [], nil } as unknown as Case;
  }
  if (seed >= 4000) {
    const d = (of: number): number => Math.floor(hs() * of);
    return { n, sources, style, taken, self, reads, uses, tell: Array.from({ length: 6 }, () => ({ style: d(6), fn: d(4), used: d(7), own: hs() < 0.2, place: d(5), second: hs() < 0.4, given: d(4) })), ...(idle !== undefined && { idle }) };
  }
  if (seed >= 3000) {
    const hold = { form: Math.floor(hs() * (boxes.length + more.length)), live: hs() < 0.4, bound: hs() < 0.4, watched: hs() < 0.3, around: hs() < 0.6, third: hs() < 0.3, ...(hs() < 0.4 && { named: Math.floor(hs() * named.length) }), ...(hs() < 0.6 && { res: Math.floor(hs() * results.length) }) };
    return { n, sources, style, taken, self, reads, uses, hold, ...(ask > 0 && { ask }), ...(idle !== undefined && { idle }), ...(box !== undefined && { box }), ...(name !== undefined && { named: name }) };
  }
  if (store !== undefined) return { n, sources, style, taken, self, reads, uses, store, box: Math.floor(kept() * (boxes.length + more.length)), ...(ask > 0 && { ask }), ...(idle !== undefined && { idle }), ...(kept() < 0.4 && { named: Math.floor(kept() * named.length) }) };
  return { n, sources, style, taken, self, reads, uses, ...(ask > 0 && { ask }), ...(idle !== undefined && { idle }), ...(box !== undefined && { box }), ...(name !== undefined && { named: name }) };
}
const lit = (value: unknown): string => (value === undefined ? "undefined" : JSON.stringify(value));
const ownSeq = ["o", "p", undefined, "q"];
const askOf = (c: Case, field: string): string => {
  if (c.ask === 1 || (c.ask !== undefined && field === "f")) return `ctx!.${field}`;
  if (c.ask === 2) return `(ctx as NonNullable<typeof ctx>).${field}`;
  if (c.ask === 3) return `ctx?.${field}`;
  if (c.ask === 4) return `(ctx !== null ? ctx.${field} : undefined)`;
  return `ctx.${field}`;
};
export function moduleOf(c: Case, step: number | undefined): string {
  const o = step !== undefined;
  const out: string[] = [];
  const { sources, reads } = c;
  const has = (kind: string): boolean => sources.includes(kind as never);
  const type = "string | undefined";
  if (c.store !== undefined) out.push(`export const bag${c.n} = $store<{ t: ${type}; i: number }>({ t: ${lit(storeSeq[step ?? 0])}, i: ${step ?? 0} });`, `function Bump() {\n  return <button type="button" class="step" onClick={() => { bag${c.n}.i += 1; bag${c.n}.t = ${JSON.stringify(storeSeq).replaceAll("null", "undefined")}[bag${c.n}.i]; }}>bump</button>;\n}`);
  const boxed = c.box !== undefined;
  const stored = (text: string): string => (c.store === undefined ? text : `(bag${c.n}.t ?? ${text})`);
  const boxOf = (text: string | undefined): string => (boxed ? `box: ${formOf(c.box as number).replaceAll("Q", stored(text ?? "(undefined as string | undefined)"))}, ` : "");
  const inBody = (text: string): { before: string; field: string } => {
    const form = c.named === undefined ? undefined : named[c.named];
    if (form === undefined) return { before: "", field: boxOf(text) };
    return { before: `const madeN = ${form[0].replaceAll("Q", stored(text))};\n  `, field: `box: ${form[1].replaceAll("Q", stored(text))}, ` };
  };
  const isCtx = (name: string): boolean => c.self || sources[Number(name.slice(1))] === "ctx";
  const names = sources.map((_, at) => `v${at}`);
  if (has("ctx") || c.self) out.push(`const Ctx = $context<{ q: ${type}; q0?: ${type}; f: (n: number) => string${boxed ? "; box?: string | number | boolean | (string | undefined | number)[] | (string | undefined)[][] | { a?: string | undefined; b?: number; z?: number } | undefined" : ""} }${c.ask === undefined ? "" : " | null"}>({ q: undefined,${boxed ? " box: 0," : ""} f: () => "def" });`);
  out.push(`const up = (value: ${type}): string => (value ?? "none").toUpperCase();`);
  const props: string[] = [];
  const pre: string[] = [];
  const at = (name: string): string => {
    const kind = c.self ? "ctx" : sources[Number(name.slice(1))];
    if (kind === "ctx") return c.style === "object" ? askOf(c, "q") : "q";
    if (kind === "own") return name;
    return c.taken === "whole" ? `props.${name}` : name;
  };
  const first = (name: string): string => {
    const kind = c.self ? "ctx" : sources[Number(name.slice(1))];
    if (kind === "ctx") return c.style === "object" ? askOf(c, "q0") : "q0";
    if (kind === "own") return lit(ownSeq[0]);
    return c.taken === "whole" ? `props.${name}f` : `${name}f`;
  };
  names.forEach((name, i) => {
    if (c.self) return;
    if (sources[i] === "prop") props.push(name, ...(o ? [`${name}f`] : []));
    if (sources[i] === "own") { pre.push(`let ${name} = $state<${type}>(${lit(ownSeq[step ?? 0])});`, `let turn = $state(${step ?? 0});`); }
  });
  if (c.self || has("ctx")) pre.push(c.style === "object" ? "const ctx = $use(Ctx);" : `const { q${o ? ", q0" : ""} } = $use(Ctx);`);
  const body: string[] = [];
  const box = c.style === "object" ? askOf(c, "box") : "box";
  const uses = (kind: string): boolean => reads.some(({ via, from }) => via.startsWith("fn") && (kind === "ctx") === isCtx(from));
  const fnOf = (name: string): string => (isCtx(name) ? (c.style === "object" ? askOf(c, "f") : "f") : c.taken === "whole" ? `props.f${name}` : `f${name}`);
  if (uses("ctx") && c.style === "pattern") pre[pre.length - 1] = `const { q${o ? ", q0" : ""}, f } = $use(Ctx);`;
  const exprOf = (from: string, get: (name: string) => string): string => from.split("+").map(get).join(" ?? ");
  if (boxed && c.style === "pattern") pre[pre.length - 1] = (pre.at(-1) as string).replace(" } = $use", ", box } = $use");
  const value = reads.map((read, i): string => {
    const x = exprOf(read.from, at);
    const x0 = exprOf(read.from, first);
    const id = `c${i}`;
    switch (read.via) {
      case "direct": return x;
      case "const": body.push(`const ${id} = ${x} ?? "d";`); return id;
      case "call": body.push(`const ${id} = up(${x});`); return id;
      case "derived": body.push(`const ${id} = $derived(${x} ?? "d");`); return id;
      case "derived-call": body.push(`const ${id} = $derived(up(${x}));`); return id;
      case "first": body.push(`let ${id} = $state(${o ? x0 : x} ?? "d");`); return id;
      case "const-of-first": body.push(`let ${id}f = $state(${o ? x0 : x} ?? "d");`, `const ${id} = up(${id}f);`); return id;
      case "fn": return `${fnOf(read.from)}(${i})`;
      case "fn-const": body.push(`const ${id} = $derived(${fnOf(read.from)}(${i}));`); return id;
      case "id": body.push(`const ${id} = ${x} ?? $id();`); return id;
      default: body.push(`const ${id}a = ${x} ?? "d";`, `const ${id} = \`\${${id}a}-\${${id}a}\`;`); return id;
    }
  });
  const fnChild = reads.some(({ how }) => how === "fn-child");
  const given = (name: string): string => (c.taken === "whole" ? `props.${name}` : name);
  const extra = fnChild ? ["look?: string | undefined", "children?: (value: string | undefined) => string"] : [];
  const attributes: string[] = [];
  const inside: string[] = [];
  let early = "";
  reads.forEach(({ how }, i) => {
    const v = value[i] as string;
    if (how === "text") inside.push(`<b>{${v} ?? ""}</b>`);
    if (how === "attribute") inside.push(`<b title={${v}}>t</b>`);
    if (how === "data") attributes.push(`data-v${i}={${v}}`);
    if (how === "class") inside.push(`<b class={${v}}>c</b>`);
    if (how === "classes") inside.push(`<b class={["k", ${v} && "on", ${v} === "b" && "b"]}>c</b>`);
    if (how === "style") inside.push(`<b style={{ "--x": ${v} ?? "z" }}>s</b>`);
    if (how === "condition") inside.push(`{${v} ? <b>yes {${v}}</b> : <i>no</i>}`);
    if (how === "and") inside.push(`{${v} === "b" && <b title={${v}}>is b</b>}`);
    if (how === "early" && early === "") early = `if (${v} === undefined) return <p class="none">none</p>;`;
    if (how === "static-row") inside.push(`<ul>{["x", "y"].map((item) => <li key={item} title={${v}}>{item}</li>)}</ul>`);
    if (how === "client-row") {
      body.push(`let rows${i} = $state([{ id: 1 }${(step ?? 0) > 0 ? ", { id: 2 }" : ""}]);`);
      inside.push(`<ul class="step" onClick={() => (rows${i} = [{ id: 1 }, { id: 2 }])}>{rows${i}.map((row) => <li key={row.id} title={${v}}>{row.id}</li>)}</ul>`);
    }
    if (how === "handler") {
      if (!o) body.push(`let log${i} = $state("-");`);
      inside.push(o ? `<button type="button" class="log">{String(${v})}</button>` : `<button type="button" class="log" onClick={() => (log${i} = String(${v}))}>{log${i}}</button>`);
    }
    if (how === "effect") {
      if (!o) body.push(`let seen${i} = $state("-");`, `$effect(() => { seen${i} = String(${v}); });`);
      inside.push(o ? `<output>{String(${v})}</output>` : `<output>{seen${i}}</output>`);
    }
    if (how === "child") inside.push(`<Child value={${v}} />`);
    if (how === "child-in-condition") inside.push(`{${v} !== "b" ? <Child value={${v}} /> : <i>b</i>}`);
    if (how === "control") inside.push(`<input value={${v}} aria-label="i" />`);
    if (how === "fn-child") {
      const call = i % 2 === 0 ? `typeof ${given("children")} === "function" ? ${given("children")}(${v}) : ${v} ?? ""` : `!${given("children")} ? ${v} ?? "" : ${given("children")}(${v})`;
      inside.push(`<b title={${given("look")}}>{${call}}</b>`);
    }
    if (how === "input") inside.push(`<input value={${v} ?? ""} aria-label="i" />`);
  });
  if (boxed) {
    if (!o) body.push('let held = $state("-");', `$effect(() => { held = JSON.stringify(${box}) ?? "none"; });`);
    inside.push(o ? `<output>{JSON.stringify(${box}) ?? "none"}</output>` : "<output>{held}</output>");
  }
  if (has("own")) inside.push(`<button type="button" class="step" onClick={() => { turn += 1; v${sources.indexOf("own")} = ${JSON.stringify(ownSeq).replaceAll("null", "undefined")}[turn]; }}>own</button>`);
  if (reads.some(({ how }) => how.startsWith("child"))) out.push(`function Child({ value }: { value?: string }) {\n  return <em title={value}>{value ?? "nil"}</em>;\n}`);
  const shapes: { taken: string[]; shape: string }[] = [];
  const leaf = (name: string, taken: string[]): void => {
    const fns = c.self ? [] : names.filter((prop) => reads.some((read) => read.via.startsWith("fn") && read.from === prop && !isCtx(prop))).map((prop) => `f${prop}`);
    const shape = `{ ${[...taken.map((prop) => `${prop}?: ${type}`), ...fns.map((prop) => `${prop}: (n: number) => string`), ...(fnChild ? extra : []), ...(c.idle !== undefined && !c.self ? ["idle?: unknown"] : [])].join("; ")} }`;
    taken = [...taken, ...fns, ...(fnChild ? ["look", "children"] : [])];
    if (fnChild && !c.self) shapes.push({ taken, shape });
    const parameter = taken.length === 0 && (c.idle === undefined || c.self) ? "" : c.taken === "whole" ? `props: ${shape}` : `{ ${taken.join(", ")} }: ${shape}`;
    out.push(`function ${name}(${parameter}) {\n  ${[...pre, ...body, ...(early ? [early] : [])].join("\n  ")}\n  return <div${attributes.map((text) => ` ${text}`).join("")}>${inside.join("")}</div>;\n}`);
  };
  if (c.self) {
    leaf("Inner", []);
    const taken = ["v0", ...(o ? ["v0f"] : [])];
    out.push(`function Leaf({ ${taken.join(", ")} }: { ${taken.map((prop) => `${prop}?: ${type}`).join("; ")} }) {\n  ${inBody("v0").before}return <Ctx.Provider value={{ q: v0${o ? ", q0: v0f" : ""}, ${inBody("v0").field}f: (n) => \`\${v0 ?? "n"}\${n}\` }}><div title={v0}><Inner /></div></Ctx.Provider>;\n}`);
  } else leaf("Leaf", props);
  for (const { taken, shape } of shapes) {
    out.push(`function Spread(props: ${shape}) {\n  return <Leaf {...props} />;\n}`);
    out.push(`function Names({ ${taken.join(", ")} }: ${shape}) {\n  return <div><Leaf${taken.filter((name) => name !== "children").map((name) => ` ${name}={${name}}`).join("")}>{children}</Leaf></div>;\n}`);
  }
  const provided = c.uses.some(({ provider }) => provider === "component") && has("ctx");
  const rootless = c.uses.some(({ provider }) => provider === "rootless") && has("ctx");
  const provides = (name: string, open: string, close: string): void => {
    out.push(`function ${name}({ q${o ? ", q0" : ""}, children }: { q?: ${type}; q0?: ${type}; children: JSX.Element }) {\n  ${inBody("q").before}return ${open}<Ctx.Provider value={{ q${o ? ", q0" : ""}, ${inBody("q").field}f: (n) => (q ?? "n") + n }}>{children}</Ctx.Provider>${close};\n}`);
  };
  if (provided) provides("Around", "<div>", "</div>");
  if (rootless) provides("Bare", "", "");
  const states: string[] = [];
  const moves: string[] = [];
  const jsx = c.uses.map((use, u) => {
    const shownAt = use.place === "shown" ? 1 : use.place === "hidden" ? 2 : 0;
    const given = (name: string): { text: string | undefined; first: string } => {
      const seq = use.seqs[name] as (string | undefined)[];
      const start = seq[shownAt];
      const mode = use.modes[name];
      if (mode === "absent") return { text: undefined, first: "undefined" };
      if (mode === "fixed") return { text: '"f"', first: '"f"' };
      const state = `s${u}${name}`;
      if (!states.some((text) => text.includes(`let ${state} `))) {
        states.push(`let ${state} = $state<${type}>(${lit(seq[step ?? 0])});`);
        moves.push(`${state} = ${JSON.stringify(seq).replaceAll("null", "undefined")}[turn];`);
      }
      return { text: state, first: use.place === "list" ? `(row.id === 1 ? ${lit(seq[0])} : ${lit(seq[1])})` : lit(start) };
    };
    const keyed = use.place === "rows" ? " key={item}" : use.place === "list" ? " key={row.id}" : "";
    let own = "";
    let around: { text: string | undefined; first: string } | undefined;
    names.forEach((name, i) => {
      if (c.self || sources[i] === "prop") {
        const { text, first: start } = given(name);
        if (text !== undefined) own += ` ${name}={${text}}`;
        if (reads.some((read) => read.via.startsWith("fn") && read.from === name) && !c.self) own += ` f${name}={(n) => (${text} ?? "n") + n}`;
        if (o) own += ` ${name}f={${start}}`;
      } else if (sources[i] === "ctx" && use.provider !== "none") around = given(name);
    });
    if (fnChild && !c.self) {
      const { text } = given("look");
      if (text !== undefined) own += ` look={${text}}`;
    }
    if (c.idle !== undefined && !c.self) {
      const row = use.place === "rows" ? "item" : use.place === "list" ? "row.id" : "turn";
      own += ` idle={${c.idle === "item" ? row : c.idle === "state" ? "turn" : c.idle === "both" ? `turn + String(${row})` : `[${row}].map((one) => one)`}}`;
    }
    const tag = !fnChild || c.self || use.wrap === "none" ? "Leaf" : use.wrap === "spread" ? "Spread" : "Names";
    const end = fnChild && !c.self && use.fn ? `>{(value) => \`#\${value}\`}</${tag}>` : " />";
    let leafs = `<${tag}${around === undefined ? keyed : ""}${own}${end}`;
    if (around !== undefined) {
      const { text, first: start } = around as { text: string | undefined; first: string };
      if (use.provider === "direct") leafs = `<Ctx.Provider value={{ q: ${text}${o ? `, q0: ${start}` : ""}, ${boxOf(text)}f: (n) => (${text} ?? "n") + n }}><${tag}${own}${end}</Ctx.Provider>`;
      else leafs = `<${use.provider === "component" ? "Around" : "Bare"}${text === undefined ? "" : ` q={${text}}`}${o ? ` q0={${start}}` : ""}><${tag}${own}${end}</${use.provider === "component" ? "Around" : "Bare"}>`;
      if (keyed !== "") leafs = `<div${keyed}>${leafs}</div>`;
    }
    if (use.place === "shown") { states.push(`let on${u} = $state(${step !== undefined && step > 0});`); moves.push(`on${u} = true;`); return `{on${u} && <article>${leafs}</article>}`; }
    if (use.place === "hidden") { states.push(`let on${u} = $state(${step === 2});`); moves.push(`on${u} = turn === 2;`); return `{on${u} && <article>${leafs}</article>}`; }
    if (use.place === "rows") return `{["m", "n"].map((item) => ${leafs})}`;
    if (use.place === "list") { states.push(`let list${u} = $state([{ id: 1 }${(step ?? 0) > 0 ? ", { id: 2 }" : ""}]);`); moves.push(`list${u} = [{ id: 1 }, { id: 2 }];`); return `<div>{list${u}.map((row) => ${leafs})}</div>`; }
    return `<aside>${leafs}</aside>`;
  });
  let open = "", close = "";
  const told: string[] = [];
  if (c.tell !== undefined) {
    out.push("const Told = $context<{ of: string | undefined }>();");
    states.push(`let tl${c.n} = $state([{ id: 1 }${(step ?? 0) > 0 ? ", { id: 2 }" : ""}]);`, `let tt = $state(${step ?? 0});`);
    moves.push("tt += 1;", `tl${c.n} = [{ id: 1 }, { id: 2 }];`);
    out.push('const nthT = (at: number): string | undefined => ["a", undefined, "bb", "bb"][at];');
  }
  if (c.nil !== undefined) {
    states.push(`let tl${c.n} = $state([{ id: 1 }${(step ?? 0) > 0 ? ", { id: 2 }" : ""}]);`, `let tt = $state(${step ?? 0});`);
    moves.push("tt += 1;", `tl${c.n} = [{ id: 1 }, { id: 2 }];`);
    out.push('import type { Children } from "statosphere";', "interface Nil { at: { x: string; n?: number }; x: string; m?: { y?: string }; all: string[]; go: (n: number) => string }", "const Nil = $context<Nil | null>(null);");
    out.push('const Give = ({ of, children }: { of: number; children: Children }) => <Nil.Provider value={{ at: { x: `x${of}`, ...(of > 0 && { n: of }) }, x: `y${of}`, m: of % 2 === 0 ? {} : { y: "m" }, all: ["q", `${of}`], go: (n) => `${n + of}` }}>{children}</Nil.Provider>;');
    const forms = ["Q?.at.x", "Q?.at.x.toUpperCase()", "Q?.at.n", "Q?.m?.y", "Q?.all[1]", "Q?.all.length", "Q?.x", "Q?.x.length"];
    for (const [at, leaf] of c.nil.leaves.entries()) {
      const body = leaf.how === 0 ? leaf.reads.map((one, i) => `const r${i} = ${(forms[one] as string).replace(/\.toUpperCase\(\)|\.length|\[1\]/, "").replaceAll("Q", "$use(Nil)")};`).join(" ") : `const nil = $use(Nil); ${leaf.how === 1 ? leaf.reads.map((one, i) => `const r${i} = $derived(${(forms[one] as string).replaceAll("Q", "nil")});`).join(" ") : leaf.how === 2 ? `const all = () => [${leaf.reads.map((one) => (forms[one] as string).replaceAll("Q", "nil")).join(", ")}].map(String).join("+");` : ""}`;
      const reads = leaf.how === 2 ? ["all()"] : leaf.reads.map((one, i) => (leaf.how === 3 ? (forms[one] as string).replaceAll("Q", "nil") : `r${i}`));
      const first = reads[0] as string;
      out.push(`function Nl${at}() { ${body} let own = $state(0); return <i${leaf.at === 1 ? ` title={String(${first})}` : leaf.at === 2 ? ` hidden={${first} === undefined}` : ""} onClick={() => { own += ${reads.length}; document.body.lang = String(${first})${leaf.how > 0 && c.nil?.uses.some(({ around }) => around === 1) ? ' + String(nil?.go(own))' : ""}; }}>${reads.map((read) => `<b>{String(${read})}</b>`).join("")}${leaf.at === 3 ? `{${first} !== undefined && <u>{String(${first})}</u>}` : ""}</i>; }`);
    }
    for (const use of c.nil.uses) {
      const leaf = (key = ""): string => { const tag = `<Nl${use.leaf} />`; return use.around === 0 || use.around === 3 ? (key === "" ? tag : tag.replace(" />", `${key} />`)) : `<Give${key} of={${use.around === 1 ? "tt" : "3"}}>${tag}</Give>`; };
      told.push([leaf(), `{tt > 0 && <p>${leaf()}</p>}`, `{["m", "n"].map((item) => ${leaf(" key={item}")})}`, `<div>{tl${c.n}.map((row) => <div key={row.id}>${leaf()}</div>)}</div>`, `<div>{tl${c.n}.map((row) => ${leaf(" key={row.id}")})}</div>`][use.place] as string);
    }
  }
  if (c.slot !== undefined) {
    const s = c.slot;
    states.push(`let tl${c.n} = $state([{ id: 1 }${(step ?? 0) > 0 ? ", { id: 2 }" : ""}]);`, `let tt = $state(${step ?? 0});`);
    moves.push("tt += 1;", `tl${c.n} = [{ id: 1 }, { id: 2 }];`);
    out.push('import { type Children, Slot } from "statosphere";', 'const nthT = (at: number): string | undefined => ["a", undefined, "bb", "bb"][at];');
    out.push('type P = Omit<JSX.IntrinsicElements["button"], "children"> & { render?: JSX.Element; children?: Children };', 'type TextOf = (v: string) => string;', 'const upper: TextOf = (v) => v.toUpperCase();', 'const fmt = { low: (v: string): string => `<${v}>`, other: upper };', 'const make = (end: string): TextOf => (v) => v + end;');
    out.push("const Out = ({ children, ...rest }: P) => <b data-kind=\"out\" {...rest}>{children}</b>;");
    for (const [at, part] of s.parts.entries()) {
      const attrs = part.attrs.map((one) => ['class="part"', 'title="own"', "aria-pressed={own > 0}", 'style={{ color: "red" }}', 'style={{ "margin-top": "2px" }}', "data-n={own}"][one] as string).filter((text, i, all) => !text.startsWith("style") || all.findIndex((x) => x.startsWith("style")) === i).filter((text) => part.own || !text.includes("own}") && !text.includes("own >"));
      const state = part.own ? "let own = $state(0);" : "";
      const click = part.own ? " onClick={() => { own += 0; }}" : "";
      out.push(`function Btn${at}${part.deep ? "In" : ""}({ render, children, ...rest }: P) { ${state} return <Slot of={render ?? <button type="button" />} {...rest} ${attrs.join(" ")}${click}>{children}</Slot>; }`);
      if (part.deep) out.push(`const Btn${at} = ({ ...rest }: P) => <Btn${at}In lang="en" {...rest} />;`);
    }
    const where = (place: number, tag: (key?: string) => string): string => [tag(), `{tt > 0 && <p>${tag()}</p>}`, `{["m", "n"].map((item) => ${tag(" key={item}")})}`, `<div>{tl${c.n}.map((row) => <div key={row.id}>${tag()}</div>)}</div>`, `<div>{tl${c.n}.map((row) => ${tag(" key={row.id}")})}</div>`][place] as string;
    for (const use of s.uses) {
      const given = ["", ' render={<a href="/" />}', ' render={<a class="g" title="q" style="color: blue" />}', ' render={<Out />}', ' render={<Out class="o" title={nthT(tt)} />}', ' render={<b title={String(tt)} class={tt > 0 ? "on" : "off"} />}', ' render={<b style={{ "margin-top": `${tt}px` }} data-n={tt} />}'][use.given];
      const attrs = use.attrs.map((one) => ["class={tt > 1 ? \"two\" : \"few\"}", "title={nthT(tt)}", "style={{ \"margin-top\": `${tt}px` }}", "data-n={tt}", 'class="use"'][one] as string).filter((text, i, all) => !text.startsWith("class") || all.findIndex((x) => x.startsWith("class")) === i);
      const kids = ["", "plain", "{tt}", "at {tt} <i>{nthT(tt) ?? \"u\"}</i>"][use.kids];
      told.push(where(use.place, (key = "") => `<Btn${use.part}${key}${given} ${attrs.join(" ")}>${kids}</Btn${use.part}>`));
    }
    if (s.fns.length > 0) {
      out.push("type Fn = (given: { v: string | undefined; n: number; onNote: () => void }) => JSX.Element;", 'type H = Omit<JSX.IntrinsicElements["section"], "children"> & { value?: string | undefined; count?: number; children?: Children | Fn };');
      const kid = 'typeof children === "function" ? children({ v: value, n: count, onNote: () => { own += 0; } }) : children';
      out.push(`function Host0({ value, count = 0, children, ...rest }: H) { let own = $state(0); return <section {...rest} data-own={own}>{${kid}}</section>; }`);
      out.push(`function Host1({ value, count = 0, render, children, ...rest }: H & { render?: JSX.Element }) { let own = $state(0); return <Slot of={render ?? <section />} {...rest} data-own={own}>{${kid}}</Slot>; }`);
      out.push('function Host2({ value, count = 0, children }: H) { let own = $state(0); return <section data-own={own}><b>{own}</b><div>{children !== undefined && typeof children === "function" ? children({ v: value, n: count, onNote: () => { own += 0; } }) : children}</div></section>; }');
      for (const use of s.fns) {
        const attrs = use.host === 2 ? "" : ["", ' title="h"', " title={nthT(tt)}", ' class={tt > 0 ? "on" : "off"}'][use.attr];
        const given = use.host === 1 ? ["", " render={<div />}", " render={<Out />}", ' render={<article class="g" title={String(tt)} />}'][use.given] : "";
        const fn = [
          "({ v }) => <p>{v ?? \"none\"}</p>", "({ v, n }) => <p title={v}>{n} <i>{v ?? \"-\"}</i></p>", "({ n, onNote }) => <button type=\"button\" onClick={onNote}>{n}</button>",
          `({ v, n }) => <Btn${use.part} title={v}>{n}</Btn${use.part}>`, `({ v, n }) => <Btn${use.part} render={<a class="g" title={v} />}>{n}</Btn${use.part}>`,
          "({ v, n }) => <p>{n > 0 ? <b>{v ?? \"-\"}</b> : <s>no</s>}</p>", "({ v, onNote }) => <input value={v ?? \"\"} onInput={onNote} />", "({ n }) => { const twice = n * 2; return <p>{twice}</p>; }",
          `({ v, n }) => <Host0 value={v} count={n}>{(inner) => <em>{inner.v ?? "e"}{inner.n}</em>}</Host0>`, "(given) => <p {...{ lang: \"en\" }}>{given.v ?? \"none\"}{given.n}</p>",
        ][use.fn] as string;
        const kids = use.plain === 0 ? "plain {tt}" : use.plain === 1 ? "" : `{${fn}}`;
        told.push(where(use.place, (key = "") => `<Host${use.host}${key}${given}${attrs} value={nthT(tt)} count={tt}>${kids}</Host${use.host}>`).replace(/^\{tt > 0 && <p>(.*)<\/p>\}$/s, "{tt > 0 && <div>$1</div>}"));
      }
    }
    for (const [at, show] of s.shows.entries()) {
      const call = "textOf(value)";
      const [body, result] = [["", `<i>{${call}}</i>`], ["", `<i title={${call}}>x</i>`], [`const label = () => ${call};`, "<i>{label()}</i>"], [`const all = $derived(${call});`, "<i title={all}>{all}{all}</i>"], ["", `<i onClick={() => { document.body.lang = ${call}; }}>{${call}}</i>`], ["", `<i>{value.length > 1 ? <b>{${call}}</b> : <s>{value}</s>}</i>`]][show.how] as [string, string];
      if (show.kid) out.push(`function Show${at}({ value, children }: { value: string; children: TextOf }) { ${body.replaceAll("textOf", "children")} return ${result.replaceAll("textOf", "children")}; }`);
      else out.push(`function Show${at}({ value, textOf }: { value: string; textOf: TextOf }) { ${body} return ${result}; }`);
      const fn = ["upper", '(it) => it + "!"', "(it) => it + tt", "fmt.low", "tt > 1 ? upper : fmt.low", 'make("1")', "(it) => fmt.low(it) + (nthT(tt) ?? \"u\")"][show.fn];
      const value = ['nthT(tt) ?? "u"', "String(tt)", '"k"'][show.value];
      told.push(where(show.place, (key = "") => (show.kid ? `<Show${at}${key} value={${value}}>{${fn}}</Show${at}>` : `<Show${at}${key} value={${value}} textOf={${fn}} />`)));
    }
  }
  for (const [at, one] of (c.tell ?? []).entries()) {
    const name = `Tell${at}`;
    const more = one.second ? ", more" : "", type = "{ value?: string | undefined; more?: number }";
    const [params, value, first, more2] = ([
      [`{ value${more} }: ${type}`, "value", "", "more"],
      [`{ value: own${more} }: ${type}`, "own", "", "more"],
      [`{ value = "z"${more} }: ${type}`, "value", "", "more"],
      [`{ ...rest }: ${type}`, "rest.value", "", "rest.more"],
      [`props: ${type}`, "props.value", "", "props.more"],
      [`{ ${one.second ? "more" : ""} }: ${type}`, "ctx.of", "const ctx = $use(Told);", "more"],
    ] as const)[one.style] as readonly [string, string, string, string];
    const read = `String(${value} ?? "u")${one.second ? ` + String(${more2} ?? "m")` : ""}${one.own ? " + n" : ""}`;
    const fn = [`function label(): string { return ${read}; }`, `const label = () => ${read};`, `function label(i = 0): string { return i > 1 ? ${read} : over(i); } function over(i: number): string { return label(i + 1); }`, `const inner = () => ${read}; const label = () => { const got = [1].map(() => inner()); return got.join(); };`][one.fn] as string;
    const own = `${first} ${one.own ? "let n = $state(0);" : ""} ${fn}`;
    const click = one.own ? " onClick={() => { n += 0; }}" : "";
    out.push(`function ${name}(${params}) { ${own} ${[
      `return <i${click}>{label()}</i>;`,
      `return <i${click} title={label()}>x</i>;`,
      `return <i${click} title={label()}>{label()}</i>;`,
      `return <i title={label()} onClick={() => { document.body.lang = label(); }}>{label()}</i>;`,
      o ? "return <i lang={label()}>{label()}</i>;" : `let held = $state("-"); $effect(() => { held = label(); }); return <i lang={held}>{label()}</i>;`,
      `const all = $derived(label()); return <i${click} title={all}>{all}{all}</i>;`,
      `return <i${click}>{(${value} ?? "u").length > 1 ? <b>{label()}</b> : <s title={label()}>{label()}</s>}</i>;`,
    ][one.used]} }`);
    const given = one.style === 5 ? "" : ` value={${["nthT(tt)", "nthT(tt)", 'String(tt)', '"k"'][one.given]}}`;
    const two = one.second ? " more={tt}" : "";
    const tag = (key = ""): string => `<${name}${key}${given}${two} />`;
    told.push([tag(), `{tt > 0 && <p>${tag()}</p>}`, `{["m", "n"].map((item) => ${tag(" key={item}")})}`, `<div>{tl${c.n}.map((row) => <div key={row.id}>${tag()}</div>)}</div>`, `<div>{tl${c.n}.map((row) => ${tag(" key={row.id}")})}</div>`][one.place] as string);
  }
  if (c.hold !== undefined) {
    const h = c.hold;
    const form = h.named === undefined ? undefined : named[h.named];
    const q = "nth(on)";
    const text = (form === undefined ? formOf(h.form) : form[1].replaceAll("madeN", "madeH")).replaceAll("Q", q);
    out.push('const nth = (at: number): string => ["", "sb", "b", "sd"][at] as string;');
    out.push("const Live = $context.live<{ on: number }>();", `const Seen = ${h.live ? "$context.live" : "$context"}<{ box: string | number | boolean | (string | number)[] | string[][] | { a?: string | undefined; b?: number; z?: number } | undefined; res: string | boolean | (string | boolean)[] | { v?: string | undefined; e?: boolean } | undefined }>();`);
    if (h.third) out.push("const Third = $context<{ on: number[] }>();");
    out.push('function Turn() {\n  const live = $use(Live);\n  return <button type="button" class="step" onClick={() => { live.on += 1; }}>{live.on}</button>;\n}');
    const third = h.third ? "const third = $use(Third);" : "";
    const more3 = h.third ? " data-third={third.on.join()}" : "";
    out.push(o ? `function Look() {\n  const live = $use(Live);\n  const seen = $use(Seen);\n  ${third}\n  return <u title={String(live.on)}${more3}><s>{JSON.stringify(seen.res) ?? "none"}</s><q>{JSON.stringify([seen.box, seen.res])}</q></u>;\n}`
      : `function Look() {\n  const live = $use(Live);\n  const seen = $use(Seen);\n  ${third}\n  let heldL = $state("-");\n  $effect(() => { heldL = JSON.stringify([seen.box, seen.res]); });\n  return <u title={String(live.on)}${more3}><s>{JSON.stringify(seen.res) ?? "none"}</s><q>{heldL}</q></u>;\n}`);
    const lines = [`let on = $state(${step ?? 0});`];
    if (form !== undefined) lines.push(`const madeH = ${form[0].replaceAll("Q", q)};`);
    if (h.res !== undefined) {
      lines.push(o ? 'const data = $derived({ value: ("r" + on) as string | undefined, loading: false, error: undefined as string | undefined });' : 'const data = $resource(async () => { const at = on; return "r" + at; }, { initial: undefined as string | undefined });');
      if (/via/.test(results[h.res] as string)) lines.push('const via = $derived(data.value ?? "none");');
      if (/all/.test(results[h.res] as string)) lines.push("const all = $derived([data.value ?? 'u', String(on)]);");
    }
    if (h.watched && !o) lines.push('let watched = $state("");', "$effect(() => { watched = String(on); });");
    const mark = h.bound ? " title={String(on)}" : "";
    const watch = h.watched ? `<i>{${o ? "String(on)" : "watched"}}</i>` : "";
    const [first3, last3] = h.third ? ["<Third.Provider value={{ on: [on] }}>", "</Third.Provider>"] : ["", ""];
    out.push(`function Hold({ children }: { children: JSX.Element | JSX.Element[] }) {\n  ${lines.join("\n  ")}\n  return <div${mark}>${watch}<Live.Provider value={{ on }}><Seen.Provider value={{ box: ${text}, res: ${h.res === undefined ? "undefined" : results[h.res]} }}>${first3}{children}${last3}</Seen.Provider></Live.Provider></div>;\n}`);
    states.push(`let onH = $state(${(step ?? 0) > 0});`);
    moves.push("onH = true;");
    const looks = '<Turn /><Look />{["x", "y"].map((item) => <Look key={item} />)}{onH && <p><Look /></p>}';
    [open, close] = h.around ? [`<Hold>${looks}`, "</Hold>"] : ["", `<Hold>${looks}</Hold>`];
  }
  out.push(`export function Case${c.n}() {\n  let turn = $state(${step ?? 0});\n  ${states.join("\n  ")}\n  return <section id="k${c.n}"><button type="button" class="step" onClick={() => { turn += 1; ${moves.join(" ")}${c.store === 2 ? ` bag${c.n}.i += 1; bag${c.n}.t = ${JSON.stringify(storeSeq).replaceAll("null", "undefined")}[bag${c.n}.i];` : ""} }}>step</button>${c.store === 1 ? "<Bump />" : ""}${open}${jsx.join("")}${close}${told.length === 0 ? "" : c.slot !== undefined || c.nil !== undefined ? `<div class="told">${told.join("")}</div>` : `<Told.Provider value={{ of: nthT(tt) }}><div class="told">${told.join("")}</div></Told.Provider>`}</section>;\n}`);
  return `${out.join("\n")}\n`;
}
