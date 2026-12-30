// Makes the cases. `step` undefined is the site under test, a number the site whose first values are those of that step.
export type Mode = "fixed" | "follow" | "absent" | "later" | "away";
export type Place = "plain" | "shown" | "rows" | "list" | "hidden";
export interface Use { place: Place; provider: "none" | "component" | "rootless" | "direct"; modes: Record<string, Mode>; seqs: Record<string, (string | undefined)[]>; fn: boolean; wrap: "none" | "spread" | "names"; look: Mode }
export interface Read { how: string; from: string; via: string }
export interface Case { n: number; sources: ("prop" | "ctx" | "own")[]; style: "object" | "pattern"; taken: "pattern" | "whole"; self: boolean; reads: Read[]; uses: Use[] }
export const steps = 4;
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
  return { n, sources, style: pick(["object", "pattern"] as const), taken: pick(["pattern", "whole"] as const), self, reads, uses };
}
const lit = (value: unknown): string => (value === undefined ? "undefined" : JSON.stringify(value));
const ownSeq = ["o", "p", undefined, "q"];
export function moduleOf(c: Case, step: number | undefined): string {
  const o = step !== undefined;
  const out: string[] = [];
  const { sources, reads } = c;
  const has = (kind: string): boolean => sources.includes(kind as never);
  const type = "string | undefined";
  const isCtx = (name: string): boolean => c.self || sources[Number(name.slice(1))] === "ctx";
  const names = sources.map((_, at) => `v${at}`);
  if (has("ctx") || c.self) out.push(`const Ctx = $context<{ q: ${type}; q0?: ${type}; f: (n: number) => string }>({ q: undefined, f: () => "def" });`);
  out.push(`const up = (value: ${type}): string => (value ?? "none").toUpperCase();`);
  const props: string[] = [];
  const pre: string[] = [];
  const at = (name: string): string => {
    const kind = c.self ? "ctx" : sources[Number(name.slice(1))];
    if (kind === "ctx") return c.style === "object" ? "ctx.q" : "q";
    if (kind === "own") return name;
    return c.taken === "whole" ? `props.${name}` : name;
  };
  const first = (name: string): string => {
    const kind = c.self ? "ctx" : sources[Number(name.slice(1))];
    if (kind === "ctx") return c.style === "object" ? "ctx.q0" : "q0";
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
  const uses = (kind: string): boolean => reads.some(({ via, from }) => via.startsWith("fn") && (kind === "ctx") === isCtx(from));
  const fnOf = (name: string): string => (isCtx(name) ? (c.style === "object" ? "ctx.f" : "f") : c.taken === "whole" ? `props.f${name}` : `f${name}`);
  if (uses("ctx") && c.style === "pattern") pre[pre.length - 1] = `const { q${o ? ", q0" : ""}, f } = $use(Ctx);`;
  const exprOf = (from: string, get: (name: string) => string): string => from.split("+").map(get).join(" ?? ");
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
  if (has("own")) inside.push(`<button type="button" class="step" onClick={() => { turn += 1; v${sources.indexOf("own")} = ${JSON.stringify(ownSeq).replaceAll("null", "undefined")}[turn]; }}>own</button>`);
  if (reads.some(({ how }) => how.startsWith("child"))) out.push(`function Child({ value }: { value?: string }) {\n  return <em title={value}>{value ?? "nil"}</em>;\n}`);
  const shapes: { taken: string[]; shape: string }[] = [];
  const leaf = (name: string, taken: string[]): void => {
    const fns = c.self ? [] : names.filter((prop) => reads.some((read) => read.via.startsWith("fn") && read.from === prop && !isCtx(prop))).map((prop) => `f${prop}`);
    const shape = `{ ${[...taken.map((prop) => `${prop}?: ${type}`), ...fns.map((prop) => `${prop}: (n: number) => string`), ...(fnChild ? extra : [])].join("; ")} }`;
    taken = [...taken, ...fns, ...(fnChild ? ["look", "children"] : [])];
    if (fnChild && !c.self) shapes.push({ taken, shape });
    const parameter = taken.length === 0 ? "" : c.taken === "whole" ? `props: ${shape}` : `{ ${taken.join(", ")} }: ${shape}`;
    out.push(`function ${name}(${parameter}) {\n  ${[...pre, ...body, ...(early ? [early] : [])].join("\n  ")}\n  return <div${attributes.map((text) => ` ${text}`).join("")}>${inside.join("")}</div>;\n}`);
  };
  if (c.self) {
    leaf("Inner", []);
    const taken = ["v0", ...(o ? ["v0f"] : [])];
    out.push(`function Leaf({ ${taken.join(", ")} }: { ${taken.map((prop) => `${prop}?: ${type}`).join("; ")} }) {\n  return <Ctx.Provider value={{ q: v0${o ? ", q0: v0f" : ""}, f: (n) => \`\${v0 ?? "n"}\${n}\` }}><div title={v0}><Inner /></div></Ctx.Provider>;\n}`);
  } else leaf("Leaf", props);
  for (const { taken, shape } of shapes) {
    out.push(`function Spread(props: ${shape}) {\n  return <Leaf {...props} />;\n}`);
    out.push(`function Names({ ${taken.join(", ")} }: ${shape}) {\n  return <div><Leaf${taken.filter((name) => name !== "children").map((name) => ` ${name}={${name}}`).join("")}>{children}</Leaf></div>;\n}`);
  }
  const provided = c.uses.some(({ provider }) => provider === "component") && has("ctx");
  const rootless = c.uses.some(({ provider }) => provider === "rootless") && has("ctx");
  const provides = (name: string, open: string, close: string): void => {
    out.push(`function ${name}({ q${o ? ", q0" : ""}, children }: { q?: ${type}; q0?: ${type}; children: JSX.Element }) {\n  return ${open}<Ctx.Provider value={{ q${o ? ", q0" : ""}, f: (n) => (q ?? "n") + n }}>{children}</Ctx.Provider>${close};\n}`);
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
    const tag = !fnChild || c.self || use.wrap === "none" ? "Leaf" : use.wrap === "spread" ? "Spread" : "Names";
    const end = fnChild && !c.self && use.fn ? `>{(value) => \`#\${value}\`}</${tag}>` : " />";
    let leafs = `<${tag}${around === undefined ? keyed : ""}${own}${end}`;
    if (around !== undefined) {
      const { text, first: start } = around as { text: string | undefined; first: string };
      if (use.provider === "direct") leafs = `<Ctx.Provider value={{ q: ${text}${o ? `, q0: ${start}` : ""}, f: (n) => (${text} ?? "n") + n }}><${tag}${own}${end}</Ctx.Provider>`;
      else leafs = `<${use.provider === "component" ? "Around" : "Bare"}${text === undefined ? "" : ` q={${text}}`}${o ? ` q0={${start}}` : ""}><${tag}${own}${end}</${use.provider === "component" ? "Around" : "Bare"}>`;
      if (keyed !== "") leafs = `<div${keyed}>${leafs}</div>`;
    }
    if (use.place === "shown") { states.push(`let on${u} = $state(${step !== undefined && step > 0});`); moves.push(`on${u} = true;`); return `{on${u} && <article>${leafs}</article>}`; }
    if (use.place === "hidden") { states.push(`let on${u} = $state(${step === 2});`); moves.push(`on${u} = turn === 2;`); return `{on${u} && <article>${leafs}</article>}`; }
    if (use.place === "rows") return `{["m", "n"].map((item) => ${leafs})}`;
    if (use.place === "list") { states.push(`let list${u} = $state([{ id: 1 }${(step ?? 0) > 0 ? ", { id: 2 }" : ""}]);`); moves.push(`list${u} = [{ id: 1 }, { id: 2 }];`); return `<div>{list${u}.map((row) => ${leafs})}</div>`; }
    return `<aside>${leafs}</aside>`;
  });
  out.push(`export function Case${c.n}() {\n  let turn = $state(${step ?? 0});\n  ${states.join("\n  ")}\n  return <section id="k${c.n}"><button type="button" class="step" onClick={() => { turn += 1; ${moves.join(" ")} }}>step</button>${jsx.join("")}</section>;\n}`);
  return `${out.join("\n")}\n`;
}
