type Wrapper = "pass" | "context" | "live" | "wrap" | "row" | "rowbuild" | "shut" | "open" | "given" | "slot";
type Leaf = "text" | "attr" | "handler" | "both" | "test" | "testboth";
type Kind = "required" | "optional" | "nullable";
type Given = keyof typeof givenCode;
type Fn = (x: number) => string;
type Click = readonly [button: string, at: number];

// A function prop and a value that go down through a chain of components to one that shows them.
export interface HandedCase {
  n: number;
  chain: readonly Wrapper[];
  kind: Kind;
  leaf: Leaf;
  given: Given;
  isLive: boolean;
}
export interface Step {
  click: Click | undefined;
  want: string;
}

const wrappers: readonly Wrapper[] = ["pass", "context", "live", "wrap", "row", "rowbuild", "shut", "open", "given", "slot"];
const leaves: readonly Leaf[] = ["text", "attr", "handler", "both", "test", "testboth"];
const givenCode = { state: "(x) => mark + x", plain: "shout", inline: '(x) => "i" + x', swap: "mark.length > 1 ? shout : hush", none: undefined, choice: "n % 2 ? shout : undefined", null: "null", choicenull: "n % 2 ? shout : null" };
const always: readonly Given[] = ["state", "plain", "inline", "swap"];
const givens: Readonly<Record<Kind, readonly Given[]>> = { required: always, optional: [...always, "none", "choice"], nullable: [...always, "none", "choice", "null", "choicenull"] };
const shout: Fn = (x) => `s${x}`;
const givenFn: Readonly<Record<Given, (mark: string, n: number) => Fn | undefined>> = {
  state: (mark) => (x) => mark + x,
  plain: () => shout,
  inline: () => (x) => `i${x}`,
  swap: (mark) => (mark.length > 1 ? shout : (x) => `h${x}`),
  none: () => undefined,
  choice: (_, n) => (n % 2 ? shout : undefined),
  null: () => undefined,
  choicenull: (_, n) => (n % 2 ? shout : undefined),
};

const random = (seed: number): (() => number) => {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
};

export function handedCases(seed: number, count: number): HandedCase[] {
  const next = random(seed);
  const pick = <Value>(list: readonly Value[]): Value => list[Math.floor(next() * list.length)] as Value;
  return Array.from({ length: count }, (_, n) => {
    const chain: Wrapper[] = [];
    for (let left = 1 + Math.floor(next() * 3); left > 0; left -= 1) {
      const isSide = (one: Wrapper): boolean => one === "shut" || one === "open";
      const isUsed = (one: Wrapper): boolean => (one === "given" || one === "row" ? chain.includes(one) : isSide(one) && chain.some(isSide));
      chain.push(pick(wrappers.filter((one) => !isUsed(one))));
    }
    const kind = pick<Kind>(["required", "optional", "nullable"]);
    return { n, chain, kind, leaf: pick(leaves.filter((leaf) => kind !== "required" || !leaf.startsWith("test"))), given: pick(givens[kind]), isLive: next() < 0.5 };
  });
}

const presses = (leaf: Leaf): boolean => leaf === "handler" || leaf.endsWith("both");

export function handedModule({ n, chain, kind, leaf, given, isLive }: HandedCase): string {
  const type = { required: ": Fn", optional: "?: Fn", nullable: "?: Fn | null" }[kind];
  const call = (x: number): string => (kind === "required" ? `fn(${x})` : `(fn?.(${x}) ?? "none")`);
  const props = `{ fn, val, k }: { fn${type}; val: string; k?: number }`;
  const text = `<b class="t">{${call(1)}}</b>`;
  const test = '<b class="t">{fn ? "has" : "lacks"}</b>';
  const shown = { text, attr: `<b class="t" title={${call(1)}}>a</b>`, handler: "", both: text, test, testboth: test }[leaf];
  const button = presses(leaf) ? `<button type="button" class="leaf" onClick={() => (seen = ${call(2)})}>leaf</button><i class="s">{seen}</i>` : "";
  const parts = chain.map((wrapper, at) => {
    const next = at + 1 < chain.length ? `W${at + 1}` : "Leaf";
    const inner = `<${next} fn={fn} val={val} k={k} />`;
    if (wrapper === "pass") return `function W${at}(${props}) { return <div class="pass">${inner}</div>; }`;
    if (wrapper === "context" || wrapper === "live") return `const B${at} = $context${wrapper === "live" ? ".live" : ""}<{ fn${type}; val: string; k?: number }>();
function R${at}() { ${wrapper === "live" ? `const c = $use(B${at}); return <div class="read"><${next} fn={${kind === "required" ? "(x) => c.fn(x)" : 'c.fn ? (x) => c.fn?.(x) ?? "none" : undefined'}} val={c.val} k={c.k} /></div>;` : `const { fn, val, k } = $use(B${at}); return <div class="read"><${next} fn={${kind === "required" && at % 2 === 0 ? "(x) => fn(x)" : "fn"}} val={val} k={k} /></div>;`} }
function W${at}(${props}) { return <div class="held"><B${at}.Provider value={{ fn, val, k }}><R${at} /></B${at}.Provider></div>; }`;
    if (wrapper === "wrap") return `function W${at}({ fn, val }: { fn${type}; val: string; k?: number }) {
  let k = $state(0);
  return <div><button type="button" class="k" onClick={() => (k += 1)}>k</button><${next} k={k} fn={${{ required: "(x) => fn(x)", optional: "fn ? (x) => fn(x) : undefined", nullable: "fn && ((x) => fn(x))" }[kind]}} val={val} /></div>;
}`;
    if (wrapper === "row") return `function W${at}(${props}) {
  let rows = $state([1]);
  return <div><button type="button" class="more" onClick={() => (rows = [...rows, rows.length + 1])}>more</button><ul>{rows.map((row) => <li key={row}>${inner}</li>)}</ul></div>;
}`;
    if (wrapper === "rowbuild") return `function W${at}(${props}) { return <ul>{[1, 2].map((row) => <li key={row}>${inner}</li>)}</ul>; }`;
    if (wrapper === "given") return `function G${at}({ fn, val, children }: { fn${type}; val: string; children: (given: { k: number; textOf${type}; shown: string }) => Children }) {
  let k = $state(0);
  return <div><button type="button" class="k" onClick={() => (k += 1)}>k</button><section>{children({ k, textOf: ${kind === "required" && at % 2 === 1 ? "(x) => fn(x)" : "fn"}, shown: val })}</section></div>;
}
function W${at}({ fn, val }: { fn${type}; val: string; k?: number }) { return <G${at} fn={fn} val={val}>{({ k, textOf, shown }) => <div class="g"><${next} fn={textOf} val={shown} k={k} /></div>}</G${at}>; }`;
    if (wrapper === "slot") return `function W${at}(${props}) { return <Tog render={<div class="tog" />}><span class="spot">t</span>${inner}</Tog>; }`;
    return `function W${at}(${props}) {
  let open = $state(${wrapper === "open"});
  return <div><button type="button" class="turn" onClick={() => (open = !open)}>turn</button>{open ? <div class="side">${inner}</div> : null}</div>;
}`;
  });
  const tog = `function Tog({ render, children, ...rest }: { render?: JSX.Element; children?: Children } & Omit<JSX.IntrinsicElements["div"], "children">) {
  let on = $state(false);
  return <Slot of={render ?? <div />} {...rest} aria-pressed={on} onClick={() => (on = !on)}>{children}</Slot>;
}`;
  const fn = givenCode[given];
  return `${chain.includes("slot") || chain.includes("given") ? 'import { type Children, Slot } from "statosphere";' : ""}
type Fn = (x: number) => string;
const shout: Fn = (x) => "s" + x;
const hush: Fn = (x) => "h" + x;
function Leaf(${props}) {
  ${presses(leaf) ? 'let seen = $state("-");' : ""}
  return <div class="leafroot">${button}${shown}<u class="v">{val}</u><s class="kk">{k === undefined ? "-" : String(k)}</s></div>;
}
${chain.includes("slot") ? tog : ""}
${parts.join("\n")}
export function Case${n}() {
  let mark = $state("m");
  let n = $state(0);
  return <article id="k${n}"><button type="button" class="mark" onClick={() => (mark += "b")}>mark</button><button type="button" class="n" onClick={() => (n += 1)}>n</button><i>{mark}{n}</i><W0 ${fn === undefined ? "" : `fn={${fn}} `}val={${isLive ? "mark + n" : '"v"'}} /></article>;
}
`;
}

// What stands on the page after each of up to seven clicks, everything made anew from the state.
export function handedSteps({ n, chain, leaf, given, isLive }: HandedCase, seed: number): Step[] {
  const next = random(n * 7919 + seed);
  const held = new Map<string, number | string>();
  const at = <Value extends number | string>(key: string, first: Value): Value => (held.get(key) ?? first) as Value;
  let [mark, count] = ["m", 0];
  const render = (): { want: string; buttons: (readonly [name: string, run: () => void])[] } => {
    const buttons: (readonly [string, () => void])[] = [["mark", () => (mark += "b")], ["n", () => (count += 1)]];
    const [rows, togs]: [string[], number[]] = [[], []];
    const fn = givenFn[given](mark, count);
    const say = (x: number): string => fn?.(x) ?? "none";
    const walk = (depth: number, path: string, around: readonly string[], k: string): void => {
      const flip = (keys: readonly string[]): void => {
        for (const key of keys) held.set(key, 1 - at(key, 0));
      };
      const add = (name: string, run: () => void): void => {
        buttons.push([name, () => {
          run();
          flip(around);
        }]);
      };
      const inner = (step: string, tags = around, given = k): void => walk(depth + 1, `${path}/${step}`, tags, given);
      const wrapper = chain[depth];
      if (wrapper === undefined) {
        if (presses(leaf)) add("leaf", () => held.set(path, say(2)));
        const shown = leaf === "handler" ? "" : leaf.startsWith("test") ? (fn ? "has" : "lacks") : say(1);
        rows.push(`t=${shown} v=${isLive ? `${mark}${count}` : "v"} k=${k} s=${presses(leaf) ? at(path, "-") : ""}`);
      } else if (wrapper === "pass" || wrapper === "context" || wrapper === "live") inner("p");
      else if (wrapper === "rowbuild") for (const step of ["b1", "b2"]) inner(step);
      else if (wrapper === "row") {
        const length = at(path, 1);
        add("more", () => held.set(path, length + 1));
        for (let row = 1; row <= length; row += 1) inner(`r${row}`);
      } else if (wrapper === "given" || wrapper === "wrap") {
        add("k", () => held.set(path, at(path, 0) + 1));
        inner("g", around, String(at(path, 0)));
      } else if (wrapper === "slot") {
        togs.push(at(path, 0));
        const all = [...around, path];
        buttons.push(["spot", () => flip(all)]);
        inner("s", all);
      } else {
        const isOpen = at(path, wrapper === "open" ? 1 : 0) === 1;
        add("turn", () => held.set(path, isOpen ? 0 : 1));
        if (isOpen) inner("o");
      }
    };
    walk(0, "", [], "-");
    return { want: `${rows.join(" , ")} | ${togs.map((on) => on === 1).join()}`, buttons };
  };
  const steps: Step[] = [{ click: undefined, want: render().want }];
  let isTurned = false;
  for (let step = 1; step <= 7; step += 1) {
    const { buttons } = render();
    // A side forgets its state when it closes, which the model does not, so a side is turned once and an open one last.
    const choices = buttons.flatMap(([name, run], index) => (name === "turn" && (isTurned || (chain.includes("open") && step < 7)) ? [] : [{ name, run, at: buttons.slice(0, index).filter(([other]) => other === name).length }]));
    const { name, run, at: place } = choices[Math.floor(next() * choices.length)] as (typeof choices)[number];
    isTurned ||= name === "turn";
    run();
    steps.push({ click: [name, place], want: render().want });
  }
  return steps;
}

interface Found {
  className: string;
  textContent: string | null;
  title: string;
  click(): void;
  getAttribute(name: string): string | null;
  querySelector(selector: string): Found | null;
  querySelectorAll(selector: string): Iterable<Found>;
}

// Runs in the page: clicks through every case and tells the first step of each where the page is not what it has to be.
export const playHanded = async (cases: readonly { n: number; steps: readonly Step[] }[]): Promise<string[]> => {
  const { document } = globalThis as unknown as { document: Found };
  const read = (root: Found): string => {
    const text = (one: Found | null): string => one?.title || one?.textContent || "";
    const rows = [...root.querySelectorAll(".leafroot")].map((one) => `t=${text(one.querySelector(".t"))} v=${text(one.querySelector(".v"))} k=${text(one.querySelector(".kk"))} s=${text(one.querySelector(".s"))}`);
    return `${rows.join(" , ")} | ${[...root.querySelectorAll(".tog")].map((one) => one.getAttribute("aria-pressed")).join()}`;
  };
  const wrong: string[] = [];
  for (const { n, steps } of cases) {
    const root = document.querySelector(`#k${n}`) as Found;
    const done: string[] = [];
    for (const { click, want } of steps) {
      const found = click && [...root.querySelectorAll(`.${click[0]}`)][click[1]];
      if (click) done.push(click.join("#"));
      found?.click();
      await new Promise((ready) => setTimeout(ready));
      const got = click && found === undefined ? "no such button" : read(root);
      if (got === want) continue;
      wrong.push(`case ${n} after ${done.join(" ") || "the start"}: ${got}, not ${want}`);
      break;
    }
  }
  return wrong;
};
