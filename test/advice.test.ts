import assert from "node:assert/strict";
import { after, describe, test } from "node:test";
import { build } from "../src/build/index.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

interface Advice {
  name: string;
  code: string;
  fix: RegExp;
  refused: string;
  // The source after each way that the fix offers.
  applied: readonly string[];
}

const imports = 'import type { Children } from "statosphere";\n';
const page = (use: string, name = "Page"): string => `import { ${name} } from "../parts.tsx";\nexport default () => <main>${use}</main>;\n`;

const root = (value: string, body = ""): string =>
  `${imports}const Menu = $context<{ labels: { trigger: string }; onLabelsChange?: (labels: { trigger: string }) => void }>();\nfunction Root({ name, id, children }: { name: string; id?: string; children?: Children }) {\n${body}  return <Menu.Provider value={${value}}>{children}</Menu.Provider>;\n}\n`;
const user = '\nexport function Page() {\n  let name = $state("a");\n  return <div><button type="button" onClick={() => (name += "b")}>{name}</button><Root name={name} id="own"><Trigger /></Root></div>;\n}\n';
const trigger = (body: string, attributes = ""): string => `function Trigger() {\n  const menu = $use(Menu);\n${body}  return <button type="button"${attributes}>{menu.labels.trigger}</button>;\n}\n`;

const spread = (inner: string): string =>
  `function Part({ attributes }: { attributes: Record<string, unknown> }) {\n  return <button type="button" {...attributes} />;\n}\nfunction Inner(props: JSX.IntrinsicElements["button"]) {\n  return <button type="button" {...props} />;\n}\nfunction Press(props: JSX.IntrinsicElements["button"]) {\n  return <div>${inner}</div>;\n}\nexport function Page() {\n  let n = $state(0);\n  return <div><Press title="t" onClick={() => (n += 1)}>{n}</Press></div>;\n}\n`;

const reads = (type: string, body: string, read: string): string => `export function Show({ value, write }: { value: ${type}; write: (value: string) => string }) {\n  void write;\n${body}  let shown = $state("");\n  return <button type="button" onClick={() => (shown = ${read})}>Show {shown}</button>;\n}\n`;

const meter = (value: string, read: string, body = "", attributes = ""): string =>
  `${imports}const Bar = $context<{ value: number; text: string; show: (n: number) => string }>({ value: 0, text: "", show: String });\nfunction Meter({ value, children }: { value: number; children: Children }) {\n  ${body}\n  return <div ${attributes}><Bar.Provider value={${value}}>{children}</Bar.Provider></div>;\n}\nfunction Value() {\n  const bar = $use(Bar);\n  return <b>{${read}}</b>;\n}\nexport function Page() {\n  let n = $state(1);\n  return <section><button type="button" onClick={() => (n += 1)}>x</button><Meter value={n}><Value /></Meter></section>;\n}\n`;

const does = (name: string): string => `function Show({ value, ${name} }: { value: string; ${name}: (value: string) => unknown }) {\n  let n = $state(0);\n  return <button type="button" onClick={() => { n += 1; ${name}(value); }}>Show {n}</button>;\n}\nexport function Page() {\n  return <Show value="a" ${name}={(value) => console.log(value)} />;\n}\n`;

const picks = (pick: string): string =>
  `${imports}const Bar = $context<{ value: number; pick?: ((n: number) => void) | undefined }>({ value: 0 });\nfunction Meter({ value, onPick, children }: { value: number; onPick?: (n: number) => void; children: Children }) {\n  let last = $state(0);\n  void onPick;\n  return <div title={String(last)} onClick={() => (last += 1)}><Bar.Provider value={{ value, pick: ${pick} }}>{children}</Bar.Provider></div>;\n}\nfunction Value() {\n  const bar = $use(Bar);\n  return <button type="button" onClick={() => bar.pick?.(bar.value)}>{bar.value}</button>;\n}\nexport function Page() {\n  let n = $state(1);\n  return <section><button type="button" onClick={() => (n += 1)}>x</button><Meter value={n} onPick={(next) => (n = next)}><Value /></Meter></section>;\n}\n`;

const pattern = (text: string): string => text.replace("const bar = $use(Bar);", "const { pick, value } = $use(Bar);").replace("bar.pick?.(bar.value)}>{bar.value}", "pick?.(value)}>{value}");
const named = (text: string): string => text.replace("pick?: ((n", "onPick?: ((n").replace("pick: ", "onPick: ").replace("bar.pick", "bar.onPick");

const chosen = (text: string): string => `export function Page({ label = "a" }: { label?: string }) {\n  let on = $state(false);\n  return <button type="button" onClick={() => (on = !on)}>{${text}}</button>;\n}\n`;

const items = (label: string, read: string): string =>
  `${imports}interface Item { value: string; label: ${label} }\nexport function List({ items }: { items: Item[] }) {\n  let shown = $state("");\n  return <div><button type="button" onClick={() => (shown = ${read})}>Show {shown}</button>{items.map(({ label }) => <p>{label}</p>)}</div>;\n}\n`;

const cases: readonly (Advice & { page: string })[] = [
  {
    name: "a field of a context that is changed in the body",
    code: "SS1102",
    fix: /^`menu\.labels` belongs to the provider, and the body runs only in the build\. Work the value out where `<Menu\.Provider>` stands and give it in `value`\. To change it in the browser, /,
    page: page("<Page />"),
    refused: root("{ labels: { trigger: name } }") + trigger('  menu.labels.trigger = "own";\n') + user,
    applied: [root("{ labels: { trigger: id ?? name } }") + trigger("") + user],
  },
  {
    name: "a field of a context that is changed in a handler",
    code: "SS1102",
    fix: /^Give a function in the value too, `value=\{\{ labels, onLabelsChange \}\}`, call it here with the new value, `menu\.onLabelsChange\(…\)`, /,
    page: page("<Page />"),
    refused: root("{ labels: { trigger: name } }") + trigger("", ' onClick={() => { menu.labels.trigger = "own"; }}') + user,
    applied: [root("{ labels, onLabelsChange: (next) => (labels = next) }", "  void id;\n  let labels = $state({ trigger: name });\n") + trigger("", ' onClick={() => menu.onLabelsChange?.({ trigger: "own" })}') + user],
  },
  {
    name: "state that is changed in the body",
    code: "SS1102",
    fix: /^Make it part of the first value, `\$state\(…\)`, or do it in a handler: `names = \[\.\.\.names, "b"\];`$/,
    page: page("<Page />"),
    refused: 'export function Page() {\n  let names = $state(["a"]);\n  names.push("b");\n  return <button type="button" onClick={() => (names = [])}>{names.length}</button>;\n}\n',
    applied: [
      'export function Page() {\n  let names = $state(["a", "b"]);\n  return <button type="button" onClick={() => (names = [])}>{names.length}</button>;\n}\n',
      'export function Page() {\n  let names = $state(["a"]);\n  return <button type="button" onClick={() => { names = [...names, "b"]; }}>{names.length}</button>;\n}\n',
    ],
  },
  {
    name: "the props copied into an object",
    code: "SS1900",
    fix: /^Name the props that are needed: `props\.onClick`, or `\(\{ onClick \}\)` in the parameter\. A component that passes on whatever it is given does so in JSX: `<Part \{\.\.\.props\} \/>`\.$/,
    page: page("<Page />"),
    refused: spread("<Part attributes={{ ...props }} />"),
    applied: [spread("<Inner {...props} />"), spread('<Inner title="own" {...props} />'), spread("<Inner onClick={props.onClick}>x</Inner>")],
  },
  {
    name: "a function that client code calls",
    code: "SS1131",
    fix: /^Call it in the component body and let client code read the result: `const result = made\(…\);`\. Where the browser has to call it, write it where it is read, or give it as a prop by its name\.$/,
    page: page('<Show value="a" write={(value) => value + "!"} />', "Show"),
    refused: reads("string", "  const made = [write][0] ?? write;\n", "made(value)"),
    applied: [
      reads("string", "", "write(value)"),
      reads("string", "  const result = write(value);\n", "result"),
      'function Inner({ onWrite }: { onWrite?: (value: string) => void }) {\n  return <button type="button" onClick={() => onWrite?.("a")}>x</button>;\n}\nexport function Show({ value }: { value: string; write: unknown }) {\n  let shown = $state(value);\n  return <div><Inner onWrite={(next) => (shown = next)} />{shown}</div>;\n}\n',
    ],
  },
  {
    name: "a function of the provider that a reader calls",
    code: "SS1131",
    fix: /^Give the function by its name in an object literal, `<Bar\.Provider value=\{\{ show \}\}>`, and take it from the context itself, `const \{ show \} = \$use\(Bar\);`\. The browser can then call it\.$/,
    page: page("<Page />"),
    refused: meter('{ value, show: (n) => n + "%", text: "" }', "told").replace("$use(Bar);", "$use(Bar);\n  const own = bar;\n  let told = $state(\"\");").replace("<b>", "<b onClick={() => (told = own.show(1))}>").replace("value={n}", "value={1}"),
    applied: [meter('{ value, show: (n) => n + "%", text: "" }', "bar.show(bar.value)"), meter("{ value, show, text: show(value) }", "bar.text").replace("const Bar", 'const show = (n: number): string => n + "%";\nconst Bar'), meter("{ value, show: (n) => n + unit, text: \"\" }", "bar.show(bar.value)", 'let unit = $state("%");', "onClick={() => (unit += \"%\")}"), ...["(n) => { console.log(n); }", "onPick"].map((pick) => pattern(picks(pick))), named(picks("onPick"))],
  },
  {
    name: "a condition whose text may be nothing",
    code: "SS1900",
    fix: /^Make a text of it: `\{\(on \? label : undefined\) \?\? ""\}` where it can be empty,/,
    page: page("<Page />"),
    refused: chosen("on ? label : undefined"),
    applied: [chosen('(on ? label : undefined) ?? ""')],
  },
  {
    name: "a number that may be nothing",
    code: "SS1900",
    fix: /, `\{String\(\(on \? 1 : undefined\) \?\? ""\)\}` where that is a number,/,
    page: page("<Page />"),
    refused: chosen("on ? 1 : undefined"),
    applied: [chosen('String((on ? 1 : undefined) ?? "")')],
  },
  ...([
    ["a text or a number", 'on ? label : 1', 'String(on ? label : 1)'],
    ["a number that is given a text where it is nothing", '(on ? 1 : undefined) ?? ""', 'String((on ? 1 : undefined) ?? "")'],
    ["a text, a number or nothing", 'on ? label : [1, null][0]', 'String((on ? label : [1, null][0]) ?? "")'],
  ] as const).map(([name, refused, applied]) => ({
    name,
    code: "SS1900",
    fix: new RegExp(`^Make one text of both: \`\\{${applied.replace(/[()[\]?]/g, "\\$&")}\\}\`\\.$`),
    page: page("<Page />"),
    refused: chosen(refused),
    applied: [chosen(applied)],
  })),
  {
    name: "a value of an unknown type",
    code: "SS1131",
    fix: /^Say what `value\.a` is with a type that JSON can hold, such as `string` or `string \| null`, in the place of `unknown`\.$/,
    page: page('<Show value={{ a: "a" }} write={(value) => value} />', "Show"),
    refused: reads("{ a: unknown }", "", "String(value.a)"),
    applied: [reads("{ a: string }", "", "String(value.a)"), reads("{ a: string | null }", "", "String(value.a)")],
  },
  {
    name: "a value whose type is a parameter",
    code: "SS1131",
    fix: /^Say what `value\.a` is with a type that JSON can hold, .* in the place of `Value`\.$/,
    page: page('<Show value={{ a: "a" }} write={(value) => value} />', "Show"),
    refused: reads("{ a: Value }", "", "String(value.a)").replace("function Show(", "function Show<Value>("),
    applied: [reads("{ a: string }", "", "String(value.a)")],
  },
  {
    name: "a list of which one field may hold JSX",
    code: "SS1003",
    fix: /^Give `items\[\]\.label` a type without JSX, such as `string`, or take what client code needs out of it in the component body, `const needed = …;`, and read that\.$/,
    page: page('<List items={[{ value: "a", label: "A" }]} />', "List"),
    refused: items("Children", "JSON.stringify(items)"),
    applied: [items("string", "JSON.stringify(items)"), items("Children", 'needed.join(" ")').replace("  let shown", "  const needed = items.map(({ value }) => value);\n  let shown")],
  },
];

describe("the fix of an error is one that builds", () => {
  const compile = async (name: string, parts: string, index: string) => {
    const site = `advice-${name}-${process.pid}`;
    after(() => removeSite(site));
    return (await build({ root: writeSite(site, { ...devFiles, "src/parts.tsx": parts, "src/pages/index.tsx": index }), workers: 1 })).diagnostics;
  };
  cases.forEach(({ name, code, fix, refused, applied, page }, index) => {
    test(name, async () => {
      const found = (await compile(`${index}`, refused, page)).find((diagnostic) => diagnostic.code === code);
      assert.match(found?.fix ?? "", fix);
      for (const [way, source] of applied.entries()) assert.deepEqual(await compile(`${index}-${way}`, source, page), [], `way ${way + 1}`);
    });
  });
  test("needs none where client code calls a function of another component", async () => {
    const taken = meter('{ value, show: (n) => n + "%", text: "" }', "show(value)").replace("const bar =", "const { show, value } =");
    for (const [index, source] of [taken, does("write"), picks("(n) => { console.log(n); }"), named(picks("(n) => { console.log(n); }"))].entries()) assert.deepEqual(await compile(`none-${index}`, source, page("<Page />")), [], source);
  });
});
