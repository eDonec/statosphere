import { deepEqual, equal, match } from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { build } from "../src/build/index.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { openEmitter } from "./helpers/emit.ts";
import { early, earlyPage, page, parts } from "./helpers/page-functions.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const built = async (name: string, files: Record<string, string>) => {
  const root = writeSite(`functions-${name}`, { ...devFiles, ...files });
  const result = await build({ root });
  const read = (file: string): string => readFileSync(join(root, "dist", file), "utf8");
  const scripts = result.ok ? readdirSync(join(root, "dist"), { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".js")).sort() : [];
  return { result, html: result.ok ? read("index.html") : "", scripts: scripts.map(read) };
};
const only = (body: string, setup = "", more = ""): Record<string, string> => ({
  "src/parts.tsx": parts,
  "src/pages/index.tsx": `import { type Country, Direct, List, Row, Still, Through, Told } from "../parts";
const all: Country[] = [{ code: "US", name: "United States" }];
const nameOf = (one: Country) => one.name;
${more}
function Example() { ${setup} return <div>${body}</div>; }
export default () => <main><Example /></main>;
`,
});

describe("a function that a page gives to a component", () => {
  it("writes the text in the build in every shape", async () => {
    const { result, html } = await built("all", { "src/parts.tsx": parts, "src/pages/index.tsx": page });
    deepEqual(result.diagnostics.map(({ code, file, message }) => `${code} ${file} ${message}`), []);
    match(html, /role="option"[^>]*aria-selected="false"[^>]*>- United States<\/div>/);
    match(html, />UNITED STATES<\/p>/);
    match(html, />US<\/p>/);
    match(html, /class="still">United States<\/b>/);
  });

  it("keeps a component that is a tag and is only tested beside state in the build", async () => {
    const calendar = `
type Look = (props: { day: number }) => Children;
const Day = ({ day }: { day: number }) => <b>{day}</b>;
const Month = ({ look: Look = Day, days, plain }: { look?: Look; days: number[]; plain?: boolean }) => <div class={plain ? "plain" : "own"}>{days.map((day) => <Look key={day} day={day} />)}</div>;
function Calendar({ look }: { look?: Look }) {
  let first = $state(1);
  const days = $derived([first, first + 1]);
  return <div><button type="button" onClick={() => (first += 1)}>Next</button><Month days={days} plain={!look} look={look} /></div>;
}
const Priced = ({ day }: { day: number }) => <i>{day}<small>$</small></i>;
type Given = Omit<JSX.IntrinsicElements["button"], "children"> & { children?: Children };
const Plain = ({ children, ...props }: Given) => <button {...props}>{children}</button>;
function Toggle({ render, children, ...props }: Given & { render?: JSX.Element | ((props: Given) => JSX.Element) }) {
  let on = $state(false);
  return <Slot of={render ?? <button />} type={render ? undefined : "button"} {...props} aria-pressed={on} onClick={() => (on = !on)}>{children}</Slot>;
}`;
    const { result, html } = await built("tag", { "src/parts.tsx": parts, "src/pages/index.tsx": `import { Slot, type Children } from "statosphere";${calendar}\nexport default () => <main><Calendar look={Priced} /><Calendar /><Toggle render={<Plain />}>x</Toggle><Toggle render={Plain}>x</Toggle><Toggle>x</Toggle></main>;\n` });
    deepEqual(result.diagnostics, []);
    match(html, /class="own"[^>]*>.*<small>.*class="plain"[^>]*>.*<b/);
    equal(html.match(/<button type="button" aria-pressed/g)?.length, 1);
  });

  it("says once what stands in the way in a function that another component calls", () => {
    const types = 'import type { Children } from "statosphere";\ntype Fn = (n: number) => string;\n';
    const cases = {
      "tags.tsx": `${types}const Leaf = ({ fn, k }: { fn: Fn; k: number }) => <b>{fn(1)}{k}</b>;
const Value = ({ k, children }: { k: number; children: (given: { n: number }) => Children }) => <div>{children({ n: k })}</div>;
const Outer = ({ fn, k }: { fn: Fn; k: number }) => <div><Value k={k}>{({ n }) => <Leaf fn={fn} k={n} />}</Value></div>;
export default function Page() { let mark = $state("m"); return <main><button type="button" onClick={() => (mark += "b")}>n</button><Outer fn={(x) => mark + x} k={mark.length} /></main>; }`,
      "rows.tsx": `${types}function Item({ render }: { render: (given: { id: number }) => Children }) { let k = $state(0); return <p><button type="button" onClick={() => k++}>k</button>{render({ id: k })}</p>; }
export default function Page() { let mark = $state("m"); return <main><button type="button" onClick={() => (mark += "b")}>n</button><ul>{[1, 2].map((row) => <li key={row}><Item render={({ id }) => <b title={mark + row}>{id}</b>} /></li>)}</ul></main>; }`,
    };
    const emitter = openEmitter("functions-once", cases);
    try {
      for (const [file, name] of [["tags.tsx", "fn"], ["rows.tsx", "mark"]] as const) {
        deepEqual(emitter.emit(file).diagnostics.map(({ code, message }) => `${code} ${message.split("\n")[0]}`), [`SS1900 \`${name}\` of \`${name === "fn" ? "Outer" : "Page"}\`, read in a function that another component calls, is not supported.`]);
      }
    } finally {
      emitter.close();
    }
  });

  it("costs nothing where only the build reads it", async () => {
    const { result, html, scripts } = await built("still", only('<Still value={all[0] as Country} textOf={(one) => one.name} /><Direct value={all[0] as Country} textOf={nameOf} /><Through one={all[0] as Country} write={nameOf} /><List picked="US" textOf={(one) => one.name}><Row value={all[0] as Country} /></List>'));
    deepEqual(result.diagnostics, []);
    deepEqual(scripts, []);
    equal(/<script|data-/.test(html.slice(html.indexOf("<main"), html.indexOf("</main>"))), false);
  });

  it("may read state, also where the component calls it in the build only", async () => {
    const state = 'let mark = $state("-"); const wide = $derived(mark + mark);';
    for (const [name, use] of [["state", "textOf={(it) => mark + it.name}"], ["derived", "textOf={(it) => wide + it.name}"]] as const) {
      const { result, html, scripts } = await built(`reads-${name}`, only(`<button type="button" onClick={() => (mark += "!")}>x</button><Still value={all[0] as Country} ${use} />`, state));
      deepEqual(result.diagnostics, []);
      match(html, new RegExp(`class="still"[^>]*>${name === "state" ? "-" : "--"}United States</b>`));
      equal(scripts.length > 0, true);
    }
  });

  it("keeps its own number where a use gives another value than a function", () => {
    const shapes = [["(() => string) | null", "null"], ["(() => string) | null | undefined", "null"], ["(() => string) | string", '"plain"']] as const;
    const files = shapes.flatMap(([type, other]) =>
      ["first, fn, last", "fn, last, first", "last, first, fn"].map((names) => `export function Told({ ${names} }: { first: number; fn${type.includes("undefined") ? "?" : ""}: ${type}; last: number }) {
  let one = $state(first);
  let said = $state("");
  return <button type="button" title={typeof fn === "function" ? fn() : String(fn)} onClick={() => { one += 1; said = String(fn) + last; }}>{one}{said}</button>;
}
export default function Page() { let n = $state(0); return <main><b onClick={() => n++}>{n}</b><Told first={1} fn={() => "f" + n} last={2} /><Told first={3} fn={${other}} last={4} /></main>; }
`),
    );
    const emitter = openEmitter("functions-values", Object.fromEntries(files.map((source, at) => [`${at}.tsx`, source])));
    try {
      files.forEach((_, at) => {
        const { diagnostics, client } = emitter.emit(`${at}.tsx`);
        deepEqual(diagnostics.map(({ code }) => code), []);
        match(client?.code ?? "", /\$given\?\.fn \?\? \$p\d/);
      });
    } finally {
      emitter.close();
      removeSite("functions-values");
    }
  });

  it("is found on the root by whatever the browser writes before a push", async () => {
    const { result, scripts } = await built("early", { "src/early.tsx": early, "src/pages/index.tsx": earlyPage });
    deepEqual(result.diagnostics, []);
    match(scripts.join("\n"), /\.value=\w+\.\$given\?\.textOf\(1\)/);
  });

  it("is refused in a constant of the component, and in a function of it that only a text calls where the component has state of its own, under a name and from the props", async () => {
    for (const [form, args, call] of [["name", "{ textOf }", "textOf(1)"], ["props", "props", "props.textOf(1)"]] as const) {
      const use = (name: string, setup: string, body: string) => built(`kept-${name}-${form}`, only('<button type="button" onClick={() => (mark += "b")}>x</button><Kept textOf={(n) => mark + n} />', 'let mark = $state("a");', `function Kept(${args}: { textOf: (n: number) => string }) { ${setup} return <b${body}</b>; }`));
      for (const [name, setup, body] of [["constant", `const once = ${call};`, ">{once}"], ["beside", `let n = $state(0); const once = () => ${call};`, " onClick={() => n++} title={once()}>{n}"]] as const) {
        const { result } = await use(name, setup, body);
        deepEqual(result.diagnostics.map(({ code }) => code), ["SS1131"], `${name} ${form}`);
        match(result.diagnostics[0]?.fix ?? "", new RegExp(`Call it where its result is read, \`\\{${call.slice(0, -3)}\\(…\\)\\}\``));
      }
      deepEqual((await use("function", `const once = () => ${call};`, ">{once()}")).result.diagnostics, []);
      deepEqual((await use("joined", `let n = $state(0); const once = () => ${call};`, " onClick={() => n++} title={n + once()}>x")).result.diagnostics, []);
      deepEqual((await use("place", "", `>{${call}}`)).result.diagnostics, []);
    }
  });

  it("is refused beside a value that follows state in another use, with the form that works", async () => {
    const flag = "function Flag({ off }: { off?: boolean | ((n: number) => boolean) }) { let n = $state(1); return <b title={String(typeof off === \"function\" ? off(n) : off)} onClick={() => (n += 1)}>{n}</b>; }";
    const fixed = await built("mixed", only("<Flag off={(n) => n > 1} /><Flag off /><Flag />", "", flag));
    deepEqual(fixed.result.diagnostics, []);
    deepEqual(fixed.html.match(/<b title="\w+"/g), ['<b title="false"', '<b title="true"', '<b title="undefined"']);
    const { result } = await built("mixed-state", only('<button type="button" onClick={() => (on = !on)}>x</button><Flag off={(n) => n > 1} /><Flag off={on} />', "let on = $state(false);", flag));
    deepEqual(result.diagnostics.map(({ code, message }) => `${code} ${message.split("\n")[0]}`), ["SS1900 State that is no function, passed as `off` to `<Flag>`, which another use gives a function, is not supported."]);
    match(result.diagnostics[0]?.fix ?? "", /`off=\{\(\) => on\}`/);
  });

  it("may read state where the child only writes with it", async () => {
    for (const read of ["mark", "wide"]) {
      const { result } = await built(`written-${read}`, only('<button type="button" onClick={() => { one = { code: "FR", name: "France" }; mark += "!"; }}>x</button><Direct value={one} textOf={(it) => MARK + it.name} />'.replace("MARK", read), 'let one = $state(all[0] as Country); let mark = $state("-"); const wide = $derived(mark + mark);'));
      deepEqual(result.diagnostics, []);
    }
  });

  it("may read state where the script of the child calls it", async () => {
    const own = "function Pressed({ textOf }: { textOf: (it: Country) => string }) { let said = $state(\"\"); return <button type=\"button\" onClick={() => (said = textOf(all[0] as Country))}>{said}</button>; }";
    for (const read of ["mark", "wide"]) {
      const { result } = await built(`state-${read}`, only('<button type="button" onClick={() => { mark += "!"; }}>x</button><Pressed textOf={(it) => MARK + it.name} />'.replace("MARK", read), 'let mark = $state("-"); const wide = $derived(mark + mark);', own));
      deepEqual(result.diagnostics, []);
    }
  });

  it("may read state where the script of a reader calls it, behind the component that hands it on", async () => {
    const body = '<button type="button" onClick={() => { mark += "!"; }}>x</button><List picked={mark} textOf={(it) => mark + it.name}><ToldInside value={all[0] as Country} /></List>';
    const files = only(body, 'let mark = $state("-");');
    const { result } = await built("reader", { ...files, "src/pages/index.tsx": (files["src/pages/index.tsx"] ?? "").replace("Told }", "ToldInside }") });
    deepEqual(result.diagnostics, []);
  });

  const go = '<button type="button" onClick={() => { mark += "!"; one = { code: "FR", name: "France" }; }}>x</button>';
  const both = 'let one = $state(all[0] as Country); let mark = $state("-"); ';
  const make = "const make = (end: number) => (it: Country) => it.name + end;";

  it("may be a name that reads state, and the value of a call, where the child only writes with it", async () => {
    const said = `${both}const said = (it: Country) => mark + it.name;`;
    for (const [name, body, setup] of [["by-name", "<Direct value={one} textOf={said} />", said], ["in-place", "<Direct value={one} textOf={(...given) => said(...given)} />", said], ["made", "<Direct value={one} textOf={make(1)} />", both], ["handed-on", "<Through one={one} write={make(1)} />", both], ["made-beside", "<Direct value={one} textOf={make(1)} /><Direct value={one} textOf={(it) => mark + it.name} />", both]] as const) {
      const { result } = await built(name, only(go + body, setup, make));
      deepEqual(result.diagnostics, [], name);
    }
  });

  it("builds or is refused in a page whatever another page gives", async () => {
    const other = only(`${go}<Direct value={one} textOf={(it) => mark + it.name} /><Told value={one} textOf={nameOf} />`, both)["src/pages/index.tsx"] as string;
    for (const [name, body, codes] of [["alone-made", "<Direct value={one} textOf={make(1)} />", []], ["alone-script", "<Told value={one} textOf={make(1)} />", ["SS1131"]]] as const) {
      const files = only(go + body, both, make);
      const alone = await built(name, files);
      const beside = await built(`${name}-beside`, { ...files, "src/pages/other.tsx": other });
      deepEqual(alone.result.diagnostics.map(({ code }) => code), codes, name);
      deepEqual(beside.result.diagnostics.map(({ code }) => code), codes, name);
    }
  });

  it("leaves a page without state as it is when another page gives its components state", async () => {
    const context = `import type { Children } from "statosphere";
const Fmt = $context<{ textOf: (it: string) => string }>({ textOf: (it) => it });
const upper = (it: string): string => it.toUpperCase();
export const Give = ({ children }: { children?: Children }) => <Fmt.Provider value={{ textOf: upper }}>{children}</Fmt.Provider>;
export const Boxed = ({ children }: { children?: Children }) => <section><Fmt.Provider value={{ textOf: upper }}>{children}</Fmt.Provider></section>;
export const Later = async ({ children }: { children?: Children }) => { await Promise.resolve(); return <section><Fmt.Provider value={{ textOf: upper }}>{children}</Fmt.Provider></section>; };
export function Shown({ value }: { value: string }) { const { textOf } = $use(Fmt); return <b>{textOf(value)}</b>; }
export function Pressed({ value }: { value: string }) { const { textOf } = $use(Fmt); let said = $state(""); return <button type="button" onClick={() => (said = textOf(value))}>{said}</button>; }
`;
    const own = (name: string, body: string): Record<string, string> => ({ "src/fmt.tsx": context, "src/parts.tsx": parts, [`src/pages/${name}.tsx`]: `import { Boxed, Give, Later, Pressed, Shown } from "../fmt";
import { type Country, Direct, List, Row } from "../parts";
const all: Country[] = [{ code: "US", name: "United States" }];
const nameOf = (one: Country) => one.name;
${body}
` });
    const forms = (value: string, one: string, picked: string): Record<string, string> => ({
      give: `<Give><Shown value={${value}} /></Give>`,
      boxed: `<Boxed><Shown value={${value}} /></Boxed>`,
      later: `<Later><Shown value={${value}} /></Later>`,
      nested: `<Give><Boxed><Shown value={${value}} /></Boxed><Shown value={${value}} /></Give>`,
      list: `<List picked={${picked}} textOf={nameOf}><Row value={${one}} /></List>`,
      twice: `<List picked={${picked}} textOf={nameOf}><List picked={${picked}} textOf={nameOf}><Row value={${one}} /></List></List>`,
    });
    const live = Object.values(forms("one.name", "one", "one.code")).join("");
    const pages = forms('"x"', "all[0] as Country", '"US"');
    for (const [name, body] of Object.entries(pages)) {
      const page = own("index", `export default () => <main>${body}</main>;`);
      const alone = await built(`still-${name}`, page);
      deepEqual(alone.result.diagnostics, [], name);
      const beside = await built(`still-${name}-beside`, { ...page, ...own("live", `function Example() { let one = $state(all[0] as Country); return <div><button type="button" onClick={() => (one = { code: "FR", name: "France" })}>x</button>${live}</div>; }\nexport default () => <main><Example /></main>;`) });
      deepEqual(beside.result.diagnostics, [], name);
      equal(beside.html, alone.html, name);
      equal(/<script|data-|\uE000/.test(beside.html), false, name);
    }
    const pressed = await built("still-pressed", own("index", 'export default () => <main><Give><Shown value="x" /></Give><Give><Pressed value="x" /></Give></main>;'));
    deepEqual(pressed.result.diagnostics, []);
    equal(pressed.html.split(' data-x="').length, 2);
  });

  it("may read state whatever another component does with what it hands on", async () => {
    const wrap = `import { type Country, Direct } from "./parts";
export function Wrap({ value, textOf }: { value: Country; textOf: (one: Country) => string }) { let said = $state(""); return <section><button type="button" onClick={() => (said = textOf(value))}>{said}</button><Direct value={value} textOf={textOf} /></section>; }
`;
    const files = only(`${go}<Direct value={one} textOf={(it) => mark + it.name} />`, both, 'import { Wrap } from "../wrap";\nvoid Wrap;');
    const { result } = await built("beside-unused", { ...files, "src/wrap.tsx": wrap });
    deepEqual(result.diagnostics, []);
    const other = only(`${go}<Wrap value={one} textOf={nameOf} />`, both, 'import { Wrap } from "../wrap";')["src/pages/index.tsx"] as string;
    const beside = await built("beside-other", { ...files, "src/wrap.tsx": wrap, "src/pages/other.tsx": other });
    deepEqual(beside.result.diagnostics, []);
  });

  it("is refused as the only child of a component whose build alone calls it, under a name as in place", async () => {
    const more = `type TextOf = (value: string) => string; const upper: TextOf = (value) => value.toUpperCase(); const fmt = { low: upper };
function Show({ value, children }: { value: string; children: TextOf }) { return <b>{children(value)}</b>; }`;
    for (const [at, child] of ["(value) => value + 1", "upper", "fmt.low"].entries()) {
      const { result } = await built(`child-${at}`, only(`<button type="button" onClick={() => (text += "a")}>x</button><Show value={text}>{${child}}</Show>`, 'let text = $state("a");', more));
      deepEqual(result.diagnostics.map(({ code }) => code), ["SS2070"], child);
    }
  });

  it("is refused where it changes state, in place or by its name", async () => {
    const change = '(it: Country) => { mark += "!"; return it.name; }';
    for (const [name, given, setup] of [["in-place", change, both], ["named", "said", `${both}const said = ${change};`]] as const) {
      const { result } = await built(`changes-${name}`, only(`${go}<Direct value={one} textOf={${given}} />`, setup));
      deepEqual(result.diagnostics.map(({ code }) => code), ["SS1900"], name);
      match(result.diagnostics[0]?.message ?? "", /^A function that changes state, given as `textOf` to `<Direct>`,/, name);
    }
  });

  it("is refused where the browser cannot run it", async () => {
    const { result } = await built("node", only('<button type="button" onClick={() => (one = { code: "FR", name: "France" })}>x</button><Direct value={one} textOf={(it) => basename(it.name)} />', "let one = $state(all[0] as Country);", 'import { basename } from "node:path";'));
    deepEqual(result.diagnostics.map(({ code, file }) => `${code} ${file}`), ["SS1134 src/pages/index.tsx"]);
    match(result.diagnostics[0]?.message ?? "", /^Client code reaches `basename` from `node:path`.* `<Direct>` calls `textOf` in the browser too\.$/s);
  });

  const moving = '<button type="button" onClick={() => (one = { code: "FR", name: "France" })}>x</button>';
  const state = "let one = $state(all[0] as Country);";

  it("is absent in a live context where no page gives it", async () => {
    const { result } = await built("absent", { "src/pages/index.tsx": `import type { Children } from "statosphere";
const Month = $context.live<{ disabled?: (day: number) => boolean; month: number }>();
function Around({ disabled, children }: { disabled?: (day: number) => boolean; children: Children }) { let month = $state(0); return <section><button type="button" onClick={() => (month += 1)}>m</button><Month.Provider value={{ disabled, month }}>{children}</Month.Provider></section>; }
function Day({ day }: { day: number }) { const shown = $use(Month); return <b data-off={shown.disabled?.(day + shown.month)}>{day}</b>; }
export default () => <main><Around><Day day={2} /></Around></main>;
` });
    deepEqual(result.diagnostics, []);
  });

  it("is refused with a start before the one that gives it", async () => {
    const refused: readonly [string, string, RegExp, RegExp][] = [
      ["eager", '<Direct value={one} load="eager" textOf={nameOf} />', /^`load="eager"` on `<Direct>`,/, /Leave `load` out/],
    ];
    for (const [name, body, message, fix] of refused) {
      const { result } = await built(`refused-${name}`, only(moving + body, state));
      deepEqual(result.diagnostics.map(({ code, file }) => `${code} ${file}`), ["SS1900 src/pages/index.tsx"], name);
      match(result.diagnostics[0]?.message ?? "", message);
      match(result.diagnostics[0]?.fix ?? "", fix);
    }
  });

  it("may be chosen by a condition, left out, or be a function of the component that gives it", async () => {
    const forms = ["textOf={undefined}", "textOf={all.length > 9 ? nameOf : undefined}", "textOf={all.length > 9 ? undefined : (it) => it.name}", "textOf={own}", "textOf={shout}"];
    for (const [index, form] of forms.entries()) {
      const { result } = await built(`form-${index}`, only(`${moving}<Direct value={one} ${form} /><Direct value={one} textOf={nameOf} />`, `${state} const own = (it: Country) => it.name; function shout(it: Country) { return own(it).toUpperCase(); }`));
      deepEqual(result.diagnostics.map(({ code, message }) => `${code} ${message}`), [], form);
    }
  });

  // A component of the build beside a row that calls the same functions keeps every form that the build allows.
  const root = `
import type { Children } from "statosphere";
export interface Country { code: string; name: string }
interface Fields { picked: readonly unknown[]; items: Country[]; textOf: (one: Country) => string }
const Root = $context<Fields>();
const Turn = $context<{ values: readonly unknown[] } | null>(null);
const sizeOf = (root: Fields) => root.items.length;
export function Select({ items, textOf, children }: { items: Country[]; textOf: (one: Country) => string; children: Children }) {
  const picked = [items[0]];
  return <div><Root.Provider value={{ picked, items, textOf }}>{children}</Root.Provider></div>;
}
export function Value() {
  const root = $use(Root);
  const { items, textOf } = root;
  return <><b data-size={sizeOf(root)}>{items.map(textOf).join()}</b><Turn.Provider value={{ values: items.filter((one) => textOf(one) !== "") }}><Chips /></Turn.Provider></>;
}
const Chips = () => { const turn = $use(Turn); return turn ? <i class="chips">{turn.values.length}</i> : null; };
export const Title = ({ text }: { text: string }) => <><h2>{text}</h2></>;
export const Named = ({ value, textOf }: { value: Country; textOf: (one: Country) => string }) => <section><Title text={textOf({ code: "", name: "still" })} /><p class="direct">{textOf(value)}</p></section>;
export function Row({ value }: { value: Country }) {
  const { textOf } = $use(Root);
  return <div role="option">{textOf(value)}</div>;
}
`;
  const roots = { "src/parts.tsx": root, "src/pages/index.tsx": `import { type Country, Named, Row, Select, Value } from "../parts";
const all: Country[] = [{ code: "US", name: "United States" }];
const nameOf = (one: Country) => one.name;
function Example() { let rows = $state(all); return <div><button type="button" onClick={() => (rows = [...rows, { code: "FR", name: "France" }])}>x</button><Select items={all} textOf={nameOf}><Value />{rows.map((one) => <Row key={one.code} value={one} />)}</Select><Named value={rows[0] as Country} textOf={nameOf} /></div>; }
export default () => <main><Example /></main>;
` };

  it("leaves what the build makes with it to the build", async () => {
    const { result, html } = await built("beside", roots);
    deepEqual(result.diagnostics.map(({ code, message }) => `${code} ${message}`), []);
    match(html, /<b data-size="1">United States<\/b><i class="chips">1<\/i>/);
    match(html, /<h2>still<\/h2>/);
  });

  it("asks for an object literal and a field by its name where the browser cannot find it", async () => {
    for (const [name, from, to] of [
      ["constant", "return <div><Root.Provider value={{ picked, items, textOf }}>", "const root = { picked, items, textOf }; return <div><Root.Provider value={root}>"],
      ["whole", "const { textOf } = $use(Root);\n  return <div role", "const root = $use(Root); const { textOf } = root;\n  return <div role"],
    ] as const) {
      const { result } = await built(`form-${name}`, { ...roots, "src/parts.tsx": root.replace(from, to) });
      deepEqual(result.diagnostics.map(({ code }) => code), ["SS1131"], name);
      match(result.diagnostics[0]?.fix ?? "", /`<Root\.Provider value=\{\{ textOf \}\}>`.*`const \{ textOf \} = \$use\(Root\);`/, name);
    }
  });
});

describe("a value in a test beside one that follows", () => {
  const box = (limit: string, called = "") => `import type { Children } from "statosphere";
const Root = $context<{ items: readonly unknown[]; key: (one: unknown) => string }>({ items: [], key: String });
export function Items() {
  const { items, key } = $use(Root);
  return <ul>{items.map((item) => <li>{key(item)}</li>)}</ul>;
}
function Store({ limit, textOf }: { limit?: number | undefined; textOf?: ((one: number) => string) | undefined }) {
  return <input type="hidden" data-limit={limit} data-text={textOf?.(limit ?? 0)} />;
}
export function Box<Value>({ items = [], limit = -1, name, textOf, children }: { items?: readonly Value[]; limit?: number; name?: (one: Value) => string; textOf?: (one: number) => string; children?: Children }) {
  const key = (one: unknown): string => (name ? name(one as Value) : String(one));
  const root = { items, key };
  return <Root.Provider value={root}>{children}<Store limit={${limit}} ${called} /></Root.Provider>;
}
`;
  const used = (more = "") => `import { Box, Items } from "../parts";
function App() { let limit = $state(2); return <section><button type="button" onClick={() => (limit += 1)}>x</button><Box items={["a", "b"]} limit={limit}${more}><Items /></Box></section>; }
export default () => <main><App /></main>;
`;

  for (const [name, limit, called, more] of [
    ["a condition", "limit < 0 || !items.length ? undefined : limit", "", ""],
    ["the left side of `&&`", "items.length > 0 && limit > 0 ? limit : undefined", "", ""],
    ["the choice of a function", "limit", "textOf={items.length ? textOf : undefined}", " textOf={(one) => String(one)}"],
  ] as const) {
    it(`stays with the build: ${name}`, async () => {
      const { result, html } = await built("test-beside", { "src/parts.tsx": box(limit, called), "src/pages/index.tsx": used(more) });
      deepEqual(result.diagnostics.map(({ code, message }) => `${code} ${message}`), []);
      match(html, /<li>a<\/li><li>b<\/li>/);
      match(html, /data-limit="2"/);
    });
  }
});
