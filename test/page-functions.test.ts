import { deepEqual, equal, match } from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { build } from "../src/build/index.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { page, parts } from "./helpers/page-functions.ts";
import { writeSite } from "./helpers/site.ts";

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

  it("may be the name of one that reads state", async () => {
    const { result } = await built("by-name", only('<button type="button" onClick={() => { mark += "!"; one = { code: "FR", name: "France" }; }}>x</button><Direct value={one} textOf={said} />', 'let one = $state(all[0] as Country); let mark = $state("-"); const said = (it: Country) => mark + it.name;'));
    deepEqual(result.diagnostics, []);
    const { result: placed } = await built("in-place", only('<button type="button" onClick={() => { mark += "!"; one = { code: "FR", name: "France" }; }}>x</button><Direct value={one} textOf={(...given) => said(...given)} />', 'let one = $state(all[0] as Country); let mark = $state("-"); const said = (it: Country) => mark + it.name;'));
    deepEqual(placed.diagnostics, []);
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
