import { readFileSync } from "node:fs";

export interface Spec { place: string; box: string; named: boolean; kids: string[] }
interface Row { id: number; own: string[] }
interface State { n: number; items: string[]; open: boolean; rows: Row[]; boxes: Map<number, Shown> }
interface Shown { on: boolean; deep: boolean; more: number }
export interface KidsCase { n: number; spec: Spec; name: string; source: string; wants: string[]; actions: string[]; at: string; whole?: true }

const list = ["a", "b"];
const each = (all: readonly string[], one: (it: string) => string): string => all.map(one).join("");
const i = (text: string | number) => `i(${text})`;
const map = (of: string) => `${of}.map((one) => <i key={one}>{one}</i>)`;
const kids: Record<string, [string, (state: State, row: Row) => string, "row"?]> = {
  text: ["one", () => "one"],
  live: ["{n}", ({ n }) => `${n}`],
  "text and live": ["a{n}b", ({ n }) => `a${n}b`],
  element: ["<i>e</i>", () => i("e")],
  "live element": ["<i>{n}</i>", ({ n }) => i(n)],
  fragment: ["<><i>a</i><i>b</i></>", () => i("a") + i("b")],
  list: [`{${map("list")}}`, () => each(list, i)],
  "list with state": ["{list.map((one) => <i key={one}>{one}{n}</i>)}", ({ n }) => each(list, (one) => i(one + n))],
  "live list": [`{${map("items")}}`, ({ items }) => each(items, i)],
  "nested list": ["{groups.map((group) => <small key={group.id}>{group.all.map((one) => <i key={one}>{one}</i>)}</small>)}", () => `small(${i("g")}${i("h")})small(${i("j")})`],
  "nested live list": ["{items.map((item) => <small key={item}>{list.map((one) => <i key={one}>{item}{one}</i>)}</small>)}", ({ items }) => each(items, (item) => `small(${each(list, (one) => i(item + one))})`)],
  condition: ["{n % 2 ? <i>odd</i> : <u>even</u>}", ({ n }) => (n % 2 ? i("odd") : "u(even)")],
  "condition or nothing": ["{n % 2 === 0 ? <i>{n}</i> : null}", ({ n }) => (n % 2 === 0 ? i(n) : "")],
  "condition of texts": ['{n % 2 ? "odd" : "even"}', ({ n }) => (n % 2 ? "odd" : "even")],
  "fixed condition": ["{list.length > 1 ? <i>many</i> : null}", () => i("many")],
  "condition with a list": [`{n % 2 === 0 ? ${map("list")} : null}`, ({ n }) => (n % 2 === 0 ? each(list, i) : "")],
  "condition with a live list": [`{n % 2 === 0 ? <small>{${map("items")}}</small> : null}`, ({ n, items }) => (n % 2 === 0 ? `small(${each(items, i)})` : "")],
  component: ["<Leaf val={n} />", ({ n }) => `b(${n})`],
  "fixed component": ["<Leaf val={7} />", () => "b(7)"],
  "component with children": ["<Wrap><i>w</i>{n}</Wrap>", ({ n }) => `em(${i("w")}${n})`],
  "component with a list": [`<Wrap>{${map("list")}}</Wrap>`, () => `em(${each(list, i)})`],
  "component with a live list": [`<Wrap>{${map("items")}}</Wrap>`, ({ items }) => `em(${each(items, i)})`],
  "list of components": ["{list.map((one) => <Leaf key={one} val={one} />)}", () => each(list, (one) => `b(${one})`)],
  "live list of components": ["{items.map((one) => <Leaf key={one} val={one} />)}", ({ items }) => each(items, (one) => `b(${one})`)],
  "row text": ["{row.id}", (_, row) => `${row.id}`, "row"],
  "row list": [`{${map("row.own")}}`, (_, row) => each(row.own, i), "row"],
  "row condition": ["{row.id % 2 ? <i>{row.id}</i> : <u>r</u>}", (_, row) => (row.id % 2 ? i(row.id) : "u(r)"), "row"],
  "row component": ["<Leaf val={row.id} />", (_, row) => `b(${row.id})`, "row"],
};
const show = '<button type="button" class="show" onClick={() => (on = !on)}>show</button>';
const off = "let on = $state(false);";
const boxes: Record<string, { state: string; body: string; text: (at: Shown, kids: string) => string; starts?: boolean }> = {
  plain: { state: "", body: "<p>{children}</p>", text: (_, all) => `p(${all})` },
  twice: { state: "", body: "<p>{children}</p><q>{children}</q>", text: (_, all) => `p(${all})q(${all})` },
  none: { state: "", body: "<p>none</p>", text: () => "p(none)" },
  side: { state: off, body: `${show}{on ? <p>{children}</p> : null}`, text: ({ on }, all) => (on ? `p(${all})` : "") },
  "open side": { state: "let on = $state(true);", body: `${show}{on ? <p>{children}</p> : null}`, text: ({ on }, all) => (on ? `p(${all})` : ""), starts: true },
  "bare side": { state: off, body: `${show}<p>{on ? children : null}</p>`, text: ({ on }, all) => `p(${on ? all : ""})` },
  "both sides": { state: off, body: `${show}{on ? <p>{children}</p> : <q>{children}</q>}`, text: ({ on }, all) => (on ? `p(${all})` : `q(${all})`) },
  "side twice": { state: off, body: `${show}{on ? <p>{children}</p> : null}{on ? <q>{children}</q> : null}`, text: ({ on }, all) => (on ? `p(${all})q(${all})` : "") },
  "side and beside": { state: off, body: `${show}<q>{children}</q>{on ? <p>{children}</p> : null}`, text: ({ on }, all) => `q(${all})${on ? `p(${all})` : ""}` },
  "side of a side": { state: `${off} let deep = $state(false);`, body: `${show}{on ? <div><button type="button" class="deep" onClick={() => (deep = !deep)}>deep</button>{deep ? <p>{children}</p> : null}</div> : null}`, text: ({ on, deep }, all) => (on ? `div(${deep ? `p(${all})` : ""})` : "") },
  row: { state: "let more = $state([1]);", body: '<button type="button" class="more" onClick={() => (more = [...more, more.length + 1])}>more</button>{more.map((one) => <p key={one}>{children}</p>)}', text: ({ more }, all) => `p(${all})`.repeat(more) },
  "side in a row": { state: `${off} let more = $state([1]);`, body: `${show}<button type="button" class="more" onClick={() => (more = [...more, more.length + 1])}>more</button>{more.map((one) => <p key={one}>{on ? <q>{children}</q> : null}</p>)}`, text: ({ on, more }, all) => `p(${on ? `q(${all})` : ""})`.repeat(more) },
  "passed on": { state: "", body: "<Wrap>{children}</Wrap>", text: (_, all) => `em(${all})` },
  "passed on in a side": { state: off, body: `${show}{on ? <Wrap>{children}</Wrap> : null}`, text: ({ on }, all) => (on ? `em(${all})` : "") },
  "passed on to a side": { state: "", body: "<Side>{children}</Side>", text: ({ on }, all) => `div(${on ? `p(${all})` : ""})` },
};
const places: Record<string, { rows: "none" | "live" | "build"; first?: number; side?: boolean; open?: boolean; markup: (use: string) => string }> = {
  fixed: { rows: "none", markup: (use) => `<section>${use}</section>` },
  side: { rows: "none", side: true, markup: (use) => `<section>{open ? ${use} : null}</section>` },
  "open side": { rows: "none", side: true, open: true, markup: (use) => `<section>{open ? ${use} : null}</section>` },
  row: { rows: "live", markup: (use) => `<ul>{rows.map((row) => <li key={row.id}>${use}</li>)}</ul>` },
  "first row": { rows: "live", first: 1, markup: (use) => `<ul>{rows.map((row) => <li key={row.id}>${use}</li>)}</ul>` },
  "side of a row": { rows: "live", first: 1, side: true, markup: (use) => `<ul>{rows.map((row) => <li key={row.id}>{open ? ${use} : null}</li>)}</ul>` },
  "row of a side": { rows: "live", first: 1, side: true, markup: (use) => `<section>{open ? <ul>{rows.map((row) => <li key={row.id}>${use}</li>)}</ul> : null}</section>` },
  "row of the build": { rows: "build", markup: (use) => `<ul>{fixed.map((row) => <li key={row.id}>${use}</li>)}</ul>` },
};
const allActions = ["", "step", "turn", "add", "show", "deep", "step", "item", "more", "add", "show", "step", "item", "drop", "show", "flip", "less", "show", "show", "turn", "step", "turn", "show"];
const rowOf = (id: number): Row => ({ id, own: [`x${id}`, `y${id}`] });

export function kidsCase(n: number, spec: Spec): KidsCase {
  const place = places[spec.place]!, box = boxes[spec.box]!;
  const actions = allActions.filter((action, at) => at !== 2 || !place.open);
  const inside = spec.kids.map((kid) => kids[kid]![0]).join("");
  const prop = spec.named ? "foot" : "children";
  const use = spec.named ? `<Box foot={<em>${inside}</em>} />` : `<Box>${inside}</Box>`;
  const state: State = { n: 1, items: ["p"], open: place.open ?? false, rows: place.rows === "live" ? Array.from({ length: place.first ?? 0 }, (_, id) => rowOf(id)) : place.rows === "build" ? [rowOf(0), rowOf(1)] : [], boxes: new Map() };
  const wants = actions.map((action) => {
    const seen = place.side && !state.open ? [] : [...state.boxes.values()];
    if (action === "step") state.n += 1;
    if (action === "item") state.items = [...state.items, `p${state.items.length}`];
    if (action === "turn" && place.side) { state.open = !state.open; }
    if (action === "drop") state.items = state.items.slice(1);
    if (action === "flip") state.items = [...state.items].reverse();
    if (action === "less" && place.rows === "live") { state.boxes.delete(state.rows[0]!.id); state.rows = state.rows.slice(1); }
    if (action === "add" && place.rows === "live") state.rows = [...state.rows, rowOf(state.rows.length)];
    if (action === "show") for (const one of seen) one.on = !one.on;
    if (action === "deep") for (const one of seen) if (one.on) one.deep = !one.deep;
    if (action === "more") for (const one of seen) one.more += 1;
    const shut = place.side === true && !state.open;
    const useOf = (row: Row): string => {
      if (shut) return "";
      if (!state.boxes.has(row.id)) state.boxes.set(row.id, { on: box.starts ?? false, deep: false, more: 1 });
      const all = spec.kids.map((kid) => kids[kid]![1](state, row)).join("");
      return `div(${box.text(state.boxes.get(row.id)!, spec.named ? `em(${all})` : all)})`;
    };
    if (place.rows === "none") return `section(${useOf(rowOf(0))})`;
    const ul = `ul(${state.rows.map((row) => `li(${useOf(row)})`).join("")})`;
    return spec.place === "row of a side" ? `section(${shut ? "" : ul})` : ul;
  });
  const needs = (text: string) => use.includes(text) || box.body.includes(text);
  const button = (name: string, code: string) => `<button type="button" class="${name}" onClick={() => (${code})}>${name}</button>`;
  const source = [
    'import type { Children } from "statosphere";',
    needs("list") ? 'const list = ["a", "b"];' : "",
    needs("groups") ? 'const groups = [{ id: 1, all: ["g", "h"] }, { id: 2, all: ["j"] }];' : "",
    place.rows === "build" ? 'const fixed = [{ id: 0, own: ["x0", "y0"] }, { id: 1, own: ["x1", "y1"] }];' : "",
    needs("<Leaf") ? "function Leaf({ val }: { val: string | number }) { return <b>{val}</b>; }" : "",
    needs("<Wrap") ? "function Wrap({ children }: { children?: Children }) { return <em>{children}</em>; }" : "",
    needs("<Side") ? `function Side({ children }: { children?: Children }) { ${off} return <div>${show}{on ? <p>{children}</p> : null}</div>; }` : "",
    `function Box({ ${prop} }: { ${prop}?: Children }) { ${box.state} return <div>${box.body.replaceAll("{children}", `{${prop}}`).replaceAll("? children :", `? ${prop} :`)}</div>; }`,
    `export function Case${n}() {`,
    "  let n = $state(1);",
    use.includes("items") ? '  let items = $state(["p"]);' : "",
    place.side ? `  let open = $state(${place.open ?? false});` : "",
    place.rows === "live" ? `  let rows = $state<{ id: number; own: string[] }[]>(${JSON.stringify(state.rows.length === 0 ? [] : Array.from({ length: place.first ?? 0 }, (_, id) => rowOf(id)))});` : "",
    `  return <main>${button("step", "n += 1")}${use.includes("items") ? button("item", 'items = [...items, "p" + items.length]') + button("drop", "items = items.slice(1)") + button("flip", "items = [...items].reverse()") : ""}${place.side ? button("turn", "open = !open") : ""}${place.rows === "live" ? button("add", 'rows = [...rows, { id: rows.length, own: ["x" + rows.length, "y" + rows.length] }]') + button("less", "rows = rows.slice(1)") : ""}<div class="at">${place.markup(use)}</div></main>;`,
    "}\n",
  ].filter((line) => line !== "").join("\n");
  return { n, spec, name: `${spec.kids.join(" + ")} / ${spec.named ? "prop, " : ""}${spec.box} / ${spec.place}`, source, wants, actions, at: ".at" };
}

const random = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const allowed = (place: string) => Object.keys(kids).filter((kid) => places[place]!.rows !== "none" || kids[kid]![2] === undefined);
export const everySingle: Spec[] = Object.keys(places).flatMap((place) => Object.keys(boxes).flatMap((box) => allowed(place).map((kid) => ({ place, box, named: false, kids: [kid] }))));
const fixed = "i(a)i(b)";
const pages: { file: string; at: string; live?: true; steps: [string, string][] }[] = [
  { file: "24", at: "ul", steps: [["add", "li(div())"], ["show", `li(div(p(${fixed})))`], ["show", "li(div())"], ["show", `li(div(p(${fixed})))`], ["add", `li(div(p(${fixed})))li(div())`], ["show", `li(div())li(div(p(${fixed})))`], ["show", `li(div(p(${fixed})))li(div())`]] },
  { file: "24b", at: "section", steps: [["turn", "ul(li(div()))"], ["show", `ul(li(div(p(${fixed}))))`], ["show", "ul(li(div()))"], ["show", `ul(li(div(p(${fixed}))))`], ["turn", ""], ["turn", `ul(li(div(p(${fixed}))))`], ["show", "ul(li(div()))"]] },
  { file: "24c", at: "ul", steps: [["turn", "li(div())"], ["show", `li(div(p(${fixed})))`], ["add", `li(div(p(${fixed})))li(div())`], ["show", `li(div())li(div(p(${fixed})))`], ["turn", "li()li()"], ["add", "li()li()li()"], ["turn", `li(div())li(div(p(${fixed})))li(div())`], ["show", `li(div(p(${fixed})))li(div())li(div(p(${fixed})))`]] },
  { file: "24", at: "ul", live: true, steps: [["item", ""], ["add", "li(div())"], ["show", `li(div(p(${fixed}i(c2))))`], ["show", "li(div())"], ["item", "li(div())"], ["show", `li(div(p(${fixed}i(c2)i(c3))))`], ["show", "li(div())"], ["drop", "li(div())"], ["show", "li(div(p(i(b)i(c2)i(c3))))"], ["drop", "li(div(p(i(c2)i(c3))))"]] },
  { file: "24b", at: "section", live: true, steps: [["item", ""], ["turn", "ul(li(div()))"], ["item", "ul(li(div()))"], ["show", `ul(li(div(p(${fixed}i(c2)i(c3)))))`], ["turn", ""], ["drop", ""], ["turn", "ul(li(div(p(i(b)i(c2)i(c3)))))"], ["show", "ul(li(div()))"], ["drop", "ul(li(div()))"], ["show", "ul(li(div(p(i(c2)i(c3)))))"]] },
  { file: "24c", at: "ul", live: true, steps: [["turn", "li(div())"], ["show", `li(div(p(${fixed})))`], ["turn", "li()"], ["item", "li()"], ["add", "li()li()"], ["turn", `li(div(p(${fixed}i(c2))))li(div())`], ["show", `li(div())li(div(p(${fixed}i(c2))))`], ["drop", "li(div())li(div(p(i(b)i(c2))))"], ["show", "li(div(p(i(b)i(c2))))li(div())"]] },
];
function pageCase({ file, at, live, steps }: (typeof pages)[number], n: number): KidsCase {
  let source = readFileSync(new URL(`pages24/${file}.tsx`, import.meta.url), "utf8");
  if (live) {
    source = source.replace('const list = ["a", "b"];\n', "").replace('["a", "b"].map', "list.map").replace("  let rows = $state", '  let list = $state(["a", "b"]);\n  let rows = $state');
    source = source.replace(/<(main|div)>\n/, (all) => `${all}      <button type="button" class="item" onClick={() => (list = [...list, "c" + list.length])}>item</button><button type="button" class="drop" onClick={() => (list = list.slice(1))}>drop</button>\n`);
  }
  return { n, spec: { place: file, box: live ? "live" : "as sent", named: false, kids: [] }, name: `page ${file}${live ? " with a live list" : ""}`, source, wants: [file === "24c" ? "li()" : "", ...steps.map(([, want]) => want)], actions: ["", ...steps.map(([action]) => action)], at, whole: true };
}
export const casesOf = (seed: string, count: number): KidsCase[] => (seed === "pages" ? pages.map(pageCase) : specsOf(seed, count).map((spec, n) => kidsCase(n, spec)));
function specsOf(seed: string, count: number): Spec[] {
  if (seed === "file") return JSON.parse(readFileSync(process.env.SPECS as string, "utf8")) as Spec[];
  if (seed.startsWith("single")) return everySingle.slice(Number(seed.slice(6)) * count, (Number(seed.slice(6)) + 1) * count);
  const next = random(Number(seed) * 1009);
  const pick = <T>(all: readonly T[]): T => all[Math.floor(next() * all.length)] as T;
  return Array.from({ length: count }, () => {
    const place = pick(Object.keys(places));
    return { place, box: pick(Object.keys(boxes)), named: pick([true, false, false]), kids: Array.from({ length: pick([1, 2, 2, 3]) }, () => pick(allowed(place))) };
  });
}
