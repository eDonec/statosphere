const random = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const shapes = ["row", "side", "sides", "rowside", "siderow", "filtered", "open"] as const;
const holders = ["part", "element", "nested", "state", "root", "beside"] as const;
const kinds = ["live", "plain", "effect", "client", "context", "upper", "deep", "fixed", "branch"] as const;
const values = ["one", "both", "count"] as const;
const provided = ["outside", "inside", "around"] as const;
export interface Case { n: number; shape: (typeof shapes)[number]; holder: (typeof holders)[number]; leaves: (typeof kinds)[number][]; value: (typeof values)[number]; from: (typeof provided)[number]; second: boolean }
export const lists = [["a", "b"], ["a", "b", "cc"], ["dd", "b", "cc"], ["dd", "ee", "b", "f"]];
export const steps = lists.length;

export function caseOf(n: number, seed: number): Case {
  const next = random(seed * 100_003 + n);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)] as T;
  const shape = pick(shapes);
  const rows = shape !== "side" && shape !== "sides" && shape !== "open";
  const from = pick(provided);
  return { n, shape, holder: pick(holders), leaves: Array.from({ length: 1 + Math.floor(next() * 3) }, () => pick(kinds)), value: rows ? pick(values) : "count", from: rows && from === "outside" ? "inside" : from, second: next() < 0.3 };
}

const textOf = (kind: Case["leaves"][number], value: string): string => (kind === "fixed" ? "fix=fix0" : kind === "upper" ? `${value}=${value.toUpperCase()}` : `${value}=${value}${kind === "plain" || kind === "context" ? "" : "0"}`);

export function wantOf(c: Case, step: number): string[][] {
  const n = step + 1;
  const list = lists[step] as string[];
  const of = (item: string): string => (c.value === "one" ? item : c.value === "both" ? item + n : `v${n}`);
  const box = (value: string): string[][] => Array.from({ length: c.holder === "nested" ? 2 : 1 }, () => c.leaves.map((kind) => textOf(kind, value)));
  const on = n % 2 === 0;
  const each = (items: string[]): string[][] => items.flatMap((item) => box(of(item)));
  const first = { row: () => each(list), filtered: () => each(list.filter((one) => one.length <= n % 3)), side: () => (on ? box(`v${n}`) : []), sides: () => box(`v${n}`), open: () => (on ? [] : box(`v${n}`)), rowside: () => (on ? each(list) : []), siderow: () => (on ? each(list) : []) }[c.shape]();
  return c.second ? [...first, ...(on ? box(`v${n}`) : [])] : first;
}

export function moduleOf(c: Case): string {
  const leaf = (kind: Case["leaves"][number], value: string): string =>
    kind === "context" ? "<Reader />" : kind === "fixed" ? '<Live val="fix" load="idle" />' : `<${{ live: "Live", plain: "Plain", effect: "Effect", client: "Client", upper: "Upper", deep: "Deep", branch: "Branch" }[kind]} val={${value}} />`;
  const rows = !["side", "sides", "open"].includes(c.shape);
  const reads = c.leaves.includes("context");
  const provide = (value: string, inner: string): string => `<Held val={${value}}>${inner}</Held>`;
  const box = (value: string): string => {
    const inner = c.leaves.map((kind) => leaf(kind, value)).join("");
    const held = reads && c.from === "inside" ? provide(value, inner) : inner;
    const made = { part: `<Box>${held}</Box>`, element: rows ? `<Box>${held}</Box>` : `<div class="box" use={seen}>${held}</div>`, nested: `<Box><Box>${held}</Box></Box>`, state: `<Turns>${held}</Turns>`, root: `<Box>${held}</Box>`, beside: `<div><Mark>first</Mark><Box>${held}</Box><Mark>last</Mark></div>` }[c.holder];
    return reads && (c.from === "around" || (c.from === "outside" && value !== '"v" + n')) ? provide(value, made) : made;
  };
  const item = { one: "item", both: "item + n", count: '"v" + n' }[c.value];
  const row = (list: string, inner: string): string => (c.holder === "root" && !inner.startsWith("{") ? `<ul>{${list}.map((item) => <li key={item}>${inner}</li>)}</ul>` : `<div>{${list}.map((item) => <div key={item}>${inner}</div>)}</div>`);
  const side = '"v" + n';
  const shape = {
    row: () => row("items", box(item)),
    filtered: () => row("items.filter((one) => one.length <= n % 3)", box(item)),
    side: () => `<div>{n % 2 === 0 ? ${box(side)} : null}</div>`,
    open: () => `<div>{n % 2 === 1 ? ${box(side)} : null}</div>`,
    sides: () => `<div>{n % 2 === 0 ? <section>${box(side)}</section> : <div>${box(side)}</div>}</div>`,
    rowside: () => row("items", `{n % 2 === 0 ? ${box(item)} : null}`),
    siderow: () => `<div>{n % 2 === 0 ? ${row("items", box(item))} : null}</div>`,
  }[c.shape]();
  const all = `${shape}${c.second ? `<div>{n % 2 === 0 ? ${box(side)} : null}</div>` : ""}`;
  const used = (name: string, text: string): string => (all.includes(`<${name}`) || (name === "Held" && reads) ? text : "");
  return `import seen from "../seen.client";
${reads ? "const Word = $context.live<{ word: string }>();\n" : ""}const lists = ${JSON.stringify(lists)};
const note = (what: string): void => { (((window as any).log ??= {})[${c.n}] ??= []).push(what); };
${used("Live", 'function Live({ val }: { val: string }) { let k = $state(0); return <b class="v" title={val} onClick={() => { k += 1; }}>{val}{k}</b>; }\n')}${used("Plain", 'function Plain({ val }: { val: string }) { return <b class="v" title={val}>{val}</b>; }\n')}${used("Upper", 'function Upper({ val }: { val: string }) { return <b class="v" title={val}>{val.toUpperCase()}</b>; }\n')}${used("Effect", 'function Effect({ val }: { val: string }) { let k = $state(0); $effect(() => { note("effect " + val); }); return <b class="v" title={val} onClick={() => { k += 1; }}>{val}{k}</b>; }\n')}${used("Client", 'function Client({ val }: { val: string }) { let k = $state(0); const me = $ref<HTMLElement>(); $client(() => { note("client " + me.className); }); return <b ref={me} class="v" title={val} onClick={() => { k += 1; }}>{val}{k}</b>; }\n')}${used("Deep", 'function Inner({ val }: { val: string }) { let k = $state(0); return <b class="v" title={val} onClick={() => { k += 1; }}>{val}{k}</b>; }\nfunction Deep({ val }: { val: string }) { return <span><Inner val={val} /></span>; }\n')}${used("Branch", 'function Branch({ val }: { val: string }) { let k = $state(0); return <span onClick={() => { k += 1; }}><b class="v" title={val}>{val}{k}</b>{k > 0 ? <i>{val}</i> : null}</span>; }\n')}${used("Reader", 'function Reader() { const at = $use(Word); return <b class="v" title={at.word}>{at.word}</b>; }\n')}${used("Held", 'function Held({ val, children }: { val: string; children?: JSX.Children }) { return <section><Word.Provider value={{ word: val }}>{children}</Word.Provider></section>; }\n')}${used("Mark", 'function Mark({ children }: { children?: JSX.Children }) { return <p use={seen}>{children}</p>; }\n')}${used("Box", 'function Box({ children }: { children?: JSX.Children }) { return <div class="box" use={seen}>{children}</div>; }\n')}${used("Turns", 'function Turns({ children }: { children?: JSX.Children }) { let k = $state(0); return <div class="box" data-n={k} use={seen} onClick={() => { k += 1; }}>{children}</div>; }\n')}
export function Case${c.n}() {
  let n = $state(1);
${all.includes("items") ? `  let items = $state(${JSON.stringify(lists[0])});\n` : ""}  return <section id="k${c.n}"><button type="button" class="step" onClick={() => { n += 1;${all.includes("items") ? " items = lists[n - 1] ?? [];" : ""} }}>step</button>${reads && c.from === "outside" ? provide(side, all) : all}</section>;
}
`;
}
