// Pages where `<Slot>` gives attributes, state, handlers and children to an element of the page. `takes` is what the given component puts on its element.
const random = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
type Name = "title" | "class" | "data-q" | "onClick" | "children";
const everything: Name[] = ["title", "class", "data-q", "onClick", "children"];
interface Given { tag?: string; text?: string; takes: Name[] }
export const givens: Record<string, Given> = {
  none: { takes: everything },
  host: { tag: "a", takes: everything },
  Rest: { tag: "Rest", takes: everything },
  Far: { tag: "Far", takes: everything },
  Own: { tag: "Own", takes: everything },
  Nested: { tag: "Nested", takes: everything },
  Named: { tag: "Named", takes: ["title", "children"] },
  FarNamed: { tag: "FarNamed", takes: ["title", "children"] },
  Pressed: { tag: "Pressed", takes: ["onClick", "class"] },
  NoKids: { tag: "NoKids", takes: ["title", "class", "data-q", "onClick"] },
  Icon: { tag: "Icon", takes: [] },
  FarIcon: { tag: "FarIcon", takes: [] },
  fnRest: { text: "({ children, ...rest }: P) => <i {...rest}>{children}</i>", takes: everything },
  fnNamed: { text: "({ title, children }: P) => <i title={title}>{children}</i>", takes: ["title", "children"] },
  fnIcon: { text: "() => <i>icon</i>", takes: [] },
};
type Value = "none" | "fixed" | "state";
export interface Use { trigger: "Plain" | "Busy" | "Deep" | "Inside"; given: string; title: Value; cls: Value; q: Value; click: boolean; kids: Value | "part"; own: { title: boolean; cls: boolean; click: boolean; kids: boolean }; place: "plain" | "late" | "fixed-list" | "rows" }
export interface Case { n: number; uses: Use[] }
export const steps = 3;

export function caseOf(n: number, seed: number): Case {
  const next = random(seed * 7919 + n * 104729 + 3);
  const of = <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)] as T;
  const use = (): Use => {
    const given = of(Object.keys(givens));
    const { tag, takes } = givens[given] as Given;
    const values: Value[] = ["none", "none", "fixed", "state"];
    const may = tag !== undefined && next() < 0.4;
    return {
      trigger: of(["Plain", "Plain", "Busy", "Deep", "Inside"]), given, title: of(values), cls: of(values), q: of(values), click: next() < 0.35, kids: of(["none", "fixed", "fixed", "state", "part"]),
      own: { title: may && takes.includes("title") && next() < 0.5, cls: may && takes.includes("class") && next() < 0.5, click: may && takes.includes("onClick") && next() < 0.5, kids: may && takes.includes("children") && next() < 0.3 },
      place: of(["plain", "plain", "late", "fixed-list", "rows"]),
    };
  };
  return { n, uses: next() < 0.4 ? [use(), use()] : [use()] };
}

const parts = `import { type Children, Slot } from "statosphere";
type P = Omit<JSX.IntrinsicElements["button"], "children"> & { "data-q"?: string | undefined; children?: Children };
type T = P & { render?: JSX.Element | ((props: P) => JSX.Element) };
const Rest = ({ children, ...rest }: P) => <i {...rest}>{children}</i>;
const Far = (props: P) => <Rest {...props} />;
function Own({ children, ...rest }: P) { let mine = $state(0); return <i {...rest} data-mine={mine} onMouseEnter={() => { mine += 1; }}>{children}</i>; }
const Named = ({ title, children }: { title?: string | undefined; children?: Children }) => <i title={title}>{children}</i>;
const FarNamed = (props: P) => <Named title={props.title}>{props.children}</Named>;
const Pressed = ({ onClick, class: name }: P) => <i class={name} onClick={onClick}>icon</i>;
const NoKids = ({ children, ...rest }: P) => <i {...rest}>icon</i>;
const Icon = () => <i>icon</i>;
const FarIcon = () => <Icon />;
const Nested = ({ children, ...rest }: P) => <Plain render={<b />} {...rest}>{children}</Plain>;
function Plain({ render, children, ...rest }: T) { return <Slot of={render ?? <button type="button" />} {...rest}>{children}</Slot>; }
function Busy({ render, children, ...rest }: T) { let busy = $state(0); return <Slot of={render ?? <button type="button" />} {...rest} data-busy={busy} onClick={(event) => { busy += 1; rest.onClick?.(event); }}>{children}</Slot>; }
const Deep = (props: T) => <Plain {...props} />;
function Inside({ render, children, ...rest }: T) { return <span class="around"><Slot of={render ?? <button type="button" />} {...rest}>{children}</Slot></span>; }
`;

export function moduleOf({ n, uses }: Case): string {
  const tags = uses.map((use, at) => {
    const { tag, text } = givens[use.given] as Given;
    const own = `${use.own.title ? ' title="mine"' : ""}${use.own.cls ? ' class="mine"' : ""}${use.own.click ? " onClick={() => { owns += 1; }}" : ""}`;
    const render = text !== undefined ? ` render={${text}}` : tag === undefined ? "" : ` render={${use.own.kids ? `<${tag}${own}>mine</${tag}>` : `<${tag}${own} />`}}`;
    const value = (name: string, one: Value): string => (one === "none" ? "" : one === "fixed" ? ` ${name}="fix"` : ` ${name}={t}`);
    const kids = { none: "", fixed: "kid", state: "{t}", part: "<em>{t}</em>" }[use.kids];
    const all = `${render}${value("title", use.title)}${value("class", use.cls)}${value("data-q", use.q)}${use.click ? " onClick={() => { hits += 1; }}" : ""}`;
    const within = kids === "" ? `<${use.trigger}${all} />` : `<${use.trigger}${all}>${kids}</${use.trigger}>`;
    const mark = `class="u" data-use="${at}"`;
    return { plain: `<div ${mark}>${within}</div>`, late: `{turn > 0 && <div ${mark}>${within}</div>}`, "fixed-list": `{["m", "n"].map((item) => <div key={item} ${mark}>${within}</div>)}`, rows: `<div>{rows.map((row) => <div key={row.id} ${mark}>${within}</div>)}</div>` }[use.place];
  });
  return `${parts}export function Case${n}() {
  let turn = $state(0);
  let t = $state("t0");
  let hits = $state(0);
  let owns = $state(0);
  let rows = $state([{ id: 1 }]);
  return <section id="k${n}"><button type="button" class="step" onClick={() => { turn += 1; t = "t" + turn; rows = [...rows, { id: rows.length + 1 }]; }}>step</button><i class="hits">{hits}</i><i class="owns">{owns}</i>${tags.join("")}</section>;
}
`;
}

// What the page has to show at each step. What a given component does not take and never changes may go.
export function wantOf({ uses }: Case): object[][] {
  return Array.from({ length: steps }, (_, step) => uses.map((use) => {
    const { takes } = givens[use.given] as Given;
    const text = (one: Value | "part"): string | null => (one === "none" ? null : one === "fixed" ? "fix" : `t${step}`);
    const free = (name: Name, one: Value | "part"): boolean => !takes.includes(name) && (one === "none" || one === "fixed");
    return {
      count: { plain: 1, late: step > 0 ? 1 : 0, "fixed-list": 2, rows: step + 1 }[use.place],
      title: free("title", use.title) ? undefined : use.own.title ? "mine" : text(use.title),
      class: free("class", use.cls) ? undefined : [use.own.cls ? "mine" : "", text(use.cls) ?? ""].filter(Boolean).join(" ") || null,
      "data-q": free("data-q", use.q) ? undefined : text(use.q),
      kids: free("children", use.kids) ? undefined : use.own.kids ? "mine" : use.kids === "fixed" ? "kid" : (text(use.kids) ?? ""),
      hits: use.click ? 1 : 0, owns: use.own.click ? 1 : 0, busy: use.trigger === "Busy",
    };
  }));
}
export const losesOf = ({ uses }: Case): string[] => uses.flatMap((use) => {
  const { takes } = givens[use.given] as Given;
  const lost = [["title", use.title === "state"], ["class", use.cls === "state"], ["data-q", use.q === "state"], ["onClick", use.click || use.trigger === "Busy"], ["data-busy", use.trigger === "Busy" && !takes.includes("data-q")], ["children", use.kids === "state" || use.kids === "part"]] as [Name, boolean][];
  return lost.filter(([name, is]) => is && !takes.includes(name)).map(([name]) => `${name} on ${use.given}`);
});
