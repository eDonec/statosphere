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
    fix: /^Call it in the component body and let client code read the result: `const result = write\(…\);`\. A function that the browser has to call is a handler, and its name starts with `on`\.$/,
    page: page('<Show value="a" write={(value) => value + "!"} />', "Show"),
    refused: reads("string", "", "write(value)"),
    applied: [
      reads("string", "  const result = write(value);\n", "result"),
      'function Inner({ onWrite }: { onWrite?: (value: string) => void }) {\n  return <button type="button" onClick={() => onWrite?.("a")}>x</button>;\n}\nexport function Show({ value }: { value: string; write: unknown }) {\n  let shown = $state(value);\n  return <div><Inner onWrite={(next) => (shown = next)} />{shown}</div>;\n}\n',
    ],
  },
  {
    name: "a function of the provider that a reader calls",
    code: "SS1131",
    fix: /^Give what it makes as a field of its own, where `<Bar\.Provider>` stands, `value=\{\{ text: show\(…\) \}\}`, and read `bar\.text` here\. A reader in the browser can call a function of the provider only where that function reads state\.$/,
    page: page("<Page />"),
    refused: meter('{ value, show: (n) => n + "%", text: "" }', "bar.show(bar.value)"),
    applied: [meter("{ value, show, text: show(value) }", "bar.text").replace("const Bar", 'const show = (n: number): string => n + "%";\nconst Bar'), meter("{ value, show: (n) => n + unit, text: \"\" }", "bar.show(bar.value)", 'let unit = $state("%");', "onClick={() => (unit += \"%\")}")],
  },
  {
    name: "a function of the provider that a reader takes out by its name",
    code: "SS1131",
    fix: /^Give what it makes as a field of its own, where `<Bar\.Provider>` stands, `value=\{\{ text: show\(…\) \}\}`, and read `text` here\. A reader in the browser/,
    page: page("<Page />"),
    refused: meter('{ value, show: (n) => n + "%", text: "" }', "show(value)").replace("const bar =", "const { show, value } ="),
    applied: [meter("{ value, show, text: show(value) }", "text").replace("const bar =", "const { text } =").replace("const Bar", 'const show = (n: number): string => n + "%";\nconst Bar')],
  },
  {
    name: "a function that client code calls for what it does",
    code: "SS1131",
    fix: /^Take it as a handler, whose name starts with `on`: `onWrite` in the place of `write`\.$/,
    page: page("<Page />"),
    refused: does("write"),
    applied: [does("onWrite")],
  },
  {
    name: "a function of the provider that a reader calls for what it does",
    code: "SS1131",
    fix: /^Give a handler prop there, where `<Bar\.Provider>` stands, `value=\{\{ pick: onPick \}\}`, or let the function read or assign state of that component\. A reader in the browser can call no other function of the provider\.$/,
    page: page("<Page />"),
    refused: picks("(n) => { console.log(n); }"),
    applied: [picks("onPick"), picks("(n) => { last = n; }"), picks("(n) => { console.log(n + last); }")],
  },
  {
    name: "a function of the provider that a reader takes by a pattern and calls for what it does",
    code: "SS1131",
    fix: /^Give a handler prop there, where `<Bar\.Provider>` stands, `value=\{\{ pick: onPick \}\}`, or/,
    page: page("<Page />"),
    refused: pattern(picks("(n) => { console.log(n); }")),
    applied: [pattern(picks("onPick"))],
  },
  {
    name: "a function of the provider whose name starts with on",
    code: "SS1131",
    fix: /^Give a handler prop there, where `<Bar\.Provider>` stands, `value=\{\{ onPick \}\}`, or/,
    page: page("<Page />"),
    refused: named(picks("(n) => { console.log(n); }")),
    applied: [named(picks("onPick"))],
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
  {
    name: "a value of an unknown type",
    code: "SS1131",
    fix: /^Say what `value` is with a type that JSON can hold, such as `string` or `string \| null`, in the place of `unknown`\.$/,
    page: page('<Show value="a" write={(value) => value} />', "Show"),
    refused: reads("unknown", "", "String(value)"),
    applied: [reads("string", "", "String(value)"), reads("string | null", "", "String(value)")],
  },
  {
    name: "a value whose type is a parameter",
    code: "SS1131",
    fix: /^Say what `value` is with a type that JSON can hold, .* in the place of `Value`\.$/,
    page: page('<Show value="a" write={(value) => value} />', "Show"),
    refused: reads("Value", "", "String(value)").replace("function Show(", "function Show<Value>("),
    applied: [reads("string", "", "String(value)")],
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
});
