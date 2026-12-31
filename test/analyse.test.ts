import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { findComponents } from "../src/compiler/analyse/components.ts";
import { idKey, longerIds, idOf, setIds } from "../src/compiler/analyse/ids.ts";
import { throwRefusal } from "./helpers/refusal.ts";
import { type AnalyseInput, analyse, noFailures, type Work } from "../src/compiler/analyse/index.ts";
import { isSourceFile, type Node } from "../src/compiler/ts/nodes.ts";
import { createQueries, type Queries } from "../src/compiler/ts/queries.ts";
import { openSession, startApi } from "../src/compiler/ts/session.ts";
import { emitterTsconfig, siteIn } from "./helpers/emit.ts";
import { repoRoot, writeSite } from "./helpers/site.ts";

const refusals: readonly (readonly [string, string, string])[] = [
  ["store", "  const s = $store(0);", "2:13: A `$store` that is not `export const name = $store(initial, { … })` at module scope, with literal options, is not supported."],
];

const attributeRefusals: readonly (readonly [string, string, string])[] = [
  ["ref", "<div ref={undefined} />", "3:15: A `ref` attribute whose value is not the name of a ref of the same component is not supported."],
];

const files: Record<string, string> = { "tsconfig.json": emitterTsconfig };
for (const [name, line] of refusals) {
  files[`refuse/${name}.tsx`] = `export function Box() {\n${line}\n  return <div />;\n}\n`;
}
for (const [name, jsx] of attributeRefusals) {
  files[`refuse/${name}.tsx`] = `export function Box(props: object) {\n  void props;\n  return ${jsx};\n}\n`;
}
Object.assign(files, {
  "refuse/component-spread.tsx": [
    "function Inner(props: object) {",
    "  return <p>{String(props)}</p>;",
    "}",
    "",
    "export function Box(props: object) {",
    "  return <Inner {...props} />;",
    "}",
    "",
  ].join("\n"),
  "found/static.tsx": "export function Card() {\n  return <p>Hi</p>;\n}\n",
  "found/state.tsx": "export function Counter() {\n  let count = $state(0);\n  return <p>{count}</p>;\n}\n",
  "found/handler.tsx": "export const Button = () => <button onClick={() => {}}>Go</button>;\n",
  "found/derived.tsx": "function Double() {\n  const two = $derived(2);\n  return <p>{two}</p>;\n}\n\nexport { Double as Twice };\n",
  "found/prop-handler.tsx": [
    "function Inner(props: { onClick: () => void }) {",
    "  return <p>{String(props)}</p>;",
    "}",
    "",
    "export function Outer() {",
    "  return <Inner onClick={() => {}} />;",
    "}",
    "",
  ].join("\n"),
  "found/page.tsx": "export default () => <main />;\n",
});

const box = (body: readonly string[], params = "", before: readonly string[] = []): string =>
  [...before, `export function Box(${params}) {`, ...body.map((line) => `  ${line}`), "}", ""].join("\n");
const card = ["function Card(props: { onPick?: () => void; children?: unknown }) {", "  return <p>{String(props)}</p>;", "}", ""];

const laterNamed: readonly (readonly [string, string, string, string, number | "none" | "reserved"])[] = [
  [
    "inside-function",
    ["export function Outer() {", "  function Inner() {", "    let n = $state(0);", "    return <p>{n}</p>;", "  }", "  return <div>{String(Inner)}</div>;", "}", ""].join("\n"),
    "function Inner",
    "A live component declared inside another function",
    "none",
  ],
  [
    "outside-return",
    box(["let n = $state(0);", "const b = <button onClick={() => (n += 1)}>+</button>;", "return <div>{b}</div>;"]),
    "onClick",
    "A handler or binding on JSX outside the `return` of a live component",
    "none",
  ],
  [
    "dollar-name",
    box(["let n = $state($x);", "return <p>{n}</p>;"], "", ["const $x = 1;"]),
    "$x = 1",
    "A declaration named `$x`",
    "reserved",
  ],
  [
    "file-value",
    box(['let text = $state("");', 'return <div><input type="file" value={text} /></div>;']),
    "value=",
    "`value` bound to state on a file input, which a page may not set,",
    "none",
  ],
  [
    "class-form",
    box(["let n = $state(0);", "return <p class={n}>{n}</p>;"]),
    "n}>",
    "A `class` binding that is not a string or an array or object literal of class names",
    "none",
  ],
  [
    "style-form",
    box(['let css = $state({ color: "red" });', "return <p style={css}>x</p>;"]),
    "css}>",
    "A `style` binding that is not a string or an object literal of plain entries",
    "none",
  ],
  [
    "style-name",
    box(['let colour = $state("red");', "return <p style={{ backgroundColor: colour }}>x</p>;"]),
    "backgroundColor: colour",
    "The style name `backgroundColor`",
    "none",
  ],
  [
    "outer-loop",
    box(
      ["let n = $state(0);", "return <div>{rows.map((row) => <ul>{row.cells.map((cell) => <li onClick={() => (n = row.id)}>{cell}</li>)}</ul>)}</div>;"],
      "{ rows }: { rows: { id: number; cells: string[] }[] }",
    ),
    "row.id)",
    "Client code that reads a name of an outer loop's callback",
    "none",
  ],
  [
    "text-type",
    box(["let on = $state(false);", "return <p>{on}</p>;"]),
    "on}",
    "A text binding whose type is not `string` or `number`",
    "none",
  ],
  [
    "derived-pattern",
    box(["let o = $state({ a: 1 });", "const { a = 2 } = $derived(o);", "return <p>{String(a)}</p>;"]),
    "{ a = 2 }",
    "A derived constant with a pattern that has defaults, nesting, renaming or a rest element",
    "none",
  ],
  [
    "nested-function",
    box(["let n = $state(0);", "return <div>{(() => <button onClick={() => (n += 1)}>+</button>)()}</div>;"]),
    "<button",
    "A marked element inside a nested function that is not the inline callback of a `.map()` call",
    "none",
  ],
];

const compiled: readonly (readonly [string, string])[] = [
  ["an assignment in a nested callback", box(["let n = $state(0);", "return <button onClick={() => setTimeout(() => (n += 1), 10)}>+</button>;"])],
  ["an assignment after an `await`", box(["let n = $state(0);", "return <button onClick={async () => { await Promise.resolve(); n += 1; }}>+</button>;"])],
  ["a client function passed as a value", box(["let n = $state(0);", "function inc() {", "  n += 1;", "}", "return <button onClick={() => setTimeout(inc, 10)}>+</button>;"])],
  ["a postfix update through `!` in a nested callback", box(["let n = $state(0);", "return <button onClick={() => setTimeout(() => { n!++; }, 10)}>+</button>;"])],
  ["a client function called in a nested callback", box(["let n = $state(0);", "const inc = () => (n += 1);", "return <button onClick={() => setTimeout(() => inc(), 1000)}>{n}</button>;"])],
  ["a client function called in a `then` callback", box(["let n = $state(\"\");", "const done = (t: string) => (n = t);", "return <button onClick={() => fetch(\"/\").then((r) => r.text()).then((t) => done(t))}>{n}</button>;"])],
  ["a client function called after an `await`", box(["let n = $state(0);", "function inc() {", "  n += 1;", "}", "return <button onClick={async () => { await Promise.resolve(); inc(); }}>{n}</button>;"])],
  ["a client function that calls another in a nested callback", box(["let n = $state(0);", "const inc = () => (n += 1);", "const twice = () => { inc(); inc(); };", "return <button onClick={() => setTimeout(() => twice(), 10)}>{n}</button>;"])],
  ["mixed text, with the wrapper", box(["let n = $state(0);", "return <p>Count: {n}</p>;"])],
  ["text as a direct child of a component, with the wrapper", box(["let n = $state(0);", "return <div onClick={() => (n += 1)}><Card>{n}</Card></div>;"], "", card)],
  ["a derived constant read in client code", box(["let n = $state(0);", "const d = $derived(n * 2);", "return <button onClick={() => console.log(d)}>+</button>;"])],
  ["bindings that read different state", box(["let a = $state(0);", "let b = $state(0);", "return <p onClick={() => (a += 1)}><b>{a}</b><i>{b}</i></p>;"])],
  ["the Capture suffix", box(["let n = $state(0);", "return <button onClickCapture={() => (n += 1)}>+</button>;"])],
  ["an event that does not bubble", box(["let n = $state(0);", "return <button onFocus={() => (n += 1)}>+</button>;"])],
  ["a handler that takes the event as a parameter", box(["let n = $state(0);", "return <button onClick={(e) => (n += e.detail)}>+</button>;"])],
  ["an async handler", box(["let n = $state(0);", "return <button onClick={async () => { n += 1; }}>+</button>;"])],
  ["a block body with a return", box(["let n = $state(0);", "return <button onClick={() => { if (n > 3) return; n += 1; }}>+</button>;"])],
  ["a function expression as a handler", box(["let n = $state(0);", "return <button onClick={function () { n += 1; }}>+</button>;"])],
  ["nested elements that handle the same event", box(["let n = $state(0);", "return <div onClick={() => (n += 1)}><button onClick={() => (n -= 1)}>-</button></div>;"])],
  ["a shorthand property in client code", box(["let n = $state(0);", "const d = $derived(n + 1);", "return <button onClick={() => console.log({ n, d })}>+</button>;"])],
  ["a client function declared beside other names", box(["let n = $state(0);", "const inc = () => (n += 1), dec = () => (n -= 1);", "return <button onClick={() => { inc(); dec(); }}>{n}</button>;"])],
  ["a handler for an event that already fired", box(["let n = $state(0);", 'return <div><img src="/a.png" onLoad={() => (n += 1)} /><video onCanPlay={() => (n += 1)} /></div>;'])],
  ...["Scroll", "Wheel", "TouchStart", "TouchMove"].map((event): readonly [string, string] => [
    `a \`${event.toLowerCase()}\` handler`,
    box(["let n = $state(0);", `return <div on${event}={() => (n += 1)}>{n}</div>;`]),
  ]),
];

const coded: readonly (readonly [string, string, string, string])[] = [
  ["process", box(["let n = $state(0);", "return <button onClick={() => (n = process.pid)}>{n}</button>;"]), "SS1134", "process"],
  ["raw", box(["let n = $state(\"\");", 'return <button onClick={() => (n = String(raw("x")))}>{n}</button>;'], "", ['import { raw } from "statosphere";', ""]), "SS1031", "raw("],
  ["await-scope", box(["let n = $state(0);", "return <button onClick={() => (n = data)}>{n}</button>;"], "", ["const data = await Promise.resolve(1);", ""]), "SS1134", "data)"],
  ["env", box(['const key = process.env.KEY ?? "";', "let n = $state(\"\");", "return <button onClick={() => (n = key)}>{n}</button>;"]), "SS1132", "key)"],
  ["env-destructured", box(["const { SECRET } = process.env;", "let n = $state(\"\");", 'return <button onClick={() => (n = SECRET ?? "")}>{n}</button>;']), "SS1132", "SECRET ??"],
  ["env-object", box(["const env = process.env;", "let n = $state(\"\");", 'return <button onClick={() => (n = env.TOKEN ?? "")}>{n}</button>;']), "SS1132", "env.TOKEN"],
  ["promise-capture", box(["let n = $state(\"\");", "return <button onClick={() => (n = String(later))}>{n}</button>;"], "{ later }: { later: Promise<string> }"), "SS1002", "later))"],
  ["head", box(["let n = $state(0);", "return <div onClick={() => (n += 1)}><Head><title>{n}</title></Head></div>;"], "", ['import { Head } from "statosphere";', ""]), "SS1030", "{n}"],
];

const unlisted: readonly (readonly [string, string, string, string])[] = [
  [
    "server-function",
    box(["let n = $state(0);", "function show() {", "  return n;", "}", "const label = show();", "return <button onClick={() => (n += 1)}>{label}</button>;"]),
    "n;",
    "A read of `n` in this position",
  ],
  ["state-initialiser", box(["let n = $state(0);", "let m = $state(n);", "return <button onClick={() => (m += 1)}>{m}</button>;"]), "n);", "A read of `n` in this position"],
  [
    "fragment-text",
    box(["let n = $state(0);", "return <div onClick={() => (n += 1)}><>{n}</></div>;"]),
    "{n}",
    "A text binding that is not a child of a host element or of a component",
  ],
  [
    "statosphere",
    box(["let n = $state(\"\");", "return <button onClick={() => (n = String(Head))}>{n}</button>;"], "", ['import { Head } from "statosphere";', ""]),
    "Head))",
    "Client code that reads a name imported from `statosphere`",
  ],
];

const allowed: readonly (readonly [string, string])[] = [
  ["mount in client code", box(["const at = $ref<HTMLDivElement>();", "$client(() => {", "  void mount({} as never, at, {} as never, {}, { assets: \"/\" });", "});", "return <div ref={at}></div>;"], "", ['import { mount } from "statosphere/mount";', ""])],
  ["state read in a binding", box(["let n = $state(0);", "return <p>{n}</p>;"])],
  ["state read as the whole value of an attribute", box(["let n = $state(0);", "return <p onClick={() => (n += 1)}><b title={String(n)}>b</b></p>;"])],
  ["state read as a child expression of a component", box(["let n = $state(0);", "return <p onClick={() => (n += 1)}><Card>{n}</Card></p>;"], "", card)],
  ["state read in an inline handler", box(["let n = $state(0);", "return <button onClick={() => console.log(n)}>+</button>;"])],
  ["state read in a client function", box(["let n = $state(0);", "const log = () => console.log(n);", "return <button onClick={() => log()}>+</button>;"])],
  ["state read in a derived initialiser", box(["let n = $state(0);", "const d = $derived(n * 2);", "return <button onClick={() => (n += 1)}>{n}</button>;"])],
  ["state read as the whole of a derived initialiser", box(["let n = $state(0);", "const d = $derived(n);", "return <button onClick={() => (n += 1)}>{d}</button>;"])],
  ["a derived constant read in a binding", box(["let n = $state(0);", "const d = $derived(n * 2);", "return <button onClick={() => (n += 1)}>{d}</button>;"])],
  ["a derived constant read in an inline handler", box(["let n = $state(0);", "const d = $derived(n * 2);", "return <button onClick={() => (n = d)}>+</button>;"])],
  ["a derived constant read in a client function", box(["let n = $state(0);", "const d = $derived(n * 2);", "const twice = () => (n = d);", "return <button onClick={() => twice()}>+</button>;"])],
  ["a derived constant read in another derived initialiser", box(["let n = $state(0);", "const d = $derived(n * 2);", "const e = $derived(d + 1);", "return <button onClick={() => (n += 1)}>{e}</button>;"])],
  ["state assigned in an inline handler", box(["let n = $state(0);", "return <button onClick={() => (n = 1)}>{n}</button>;"])],
  ["state assigned in a client function", box(["let n = $state(0);", "function inc() {", "  n += 1;", "}", "return <button onClick={() => inc()}>{n}</button>;"])],
  ["a client function as the callee in a binding", box(["let n = $state(0);", "const show = () => String(n);", "return <button onClick={() => (n += 1)}>{show()}</button>;"])],
  ["a client function as an on* value", box(["let n = $state(0);", "function inc() {", "  n += 1;", "}", "return <button onClick={inc}>{n}</button>;"])],
];

const twoClicks = (form: string): string =>
  box(["let n = $state(0);", `return <div><button onClick={(e) => { ${form}; n += 1; }}>a</button><button onClick={() => (n -= 1)}>b</button></div>;`]);

const review = {
  shorthandCapture: box(["let n = $state(0);", "return <button onClick={() => console.log({ step, n })}>{n}</button>;"], "{ step }: { step: number }"),
  shorthandAssign: box(["let n = $state(0);", "return <button onClick={() => ({ n } = { n: 2 })}>{n}</button>;"]),
  shorthandBinding: box(["let n = $state(0);", "return <button onClick={() => (n += 1)}>{JSON.stringify({ n })}</button>;"]),
  shorthandReach: box(["let n = $state(0);", "return <button onClick={() => (n = wrap.load())}>{n}</button>;"], "", [
    "function load() {",
    "  return 1;",
    "}",
    "const wrap = { load };",
    "",
  ]),
  nonNullAssign: box(["let n = $state(0);", "return <button onClick={() => { n! += 1; }}>{n}</button>;"]),
  asIncrement: box(["let n = $state(0);", "return <button onClick={() => { (n as number)++; }}>{n}</button>;"]),
  satisfiesAssign: box(["let n = $state(0);", "return <button onClick={() => { (n satisfies number) = 2; }}>{n}</button>;"]),
  intersection: box(["let n = $state(0);", "return <button onClick={() => (n += 1)}>{n}</button>;"], "props: { a: number } & { b: string }"),
  typeParameter: [
    "export function Box<P>(props: P) {",
    "  let n = $state(0);",
    "  return <button onClick={() => (n += 1)}>{n}{String(props)}</button>;",
    "}",
    "",
  ].join("\n"),
  loopDerived: box(
    ["let count = $state(0);", "const big = $derived(count > step);", "return <ul onClick={() => (count += 1)}>{rows.map((step) => <li hidden={big && step > 0}>x</li>)}</ul>;"],
    "{ rows, step }: { rows: number[]; step: number }",
  ),
  deepPush: box(["let data = $state({ list: [1] });", "return <button onClick={() => data.list.push(2)}>{data.list.length}</button>;"]),
  wholeEnv: box(["const all = JSON.stringify(process.env);", 'let n = $state("");', "return <button onClick={() => (n = all)}>{n}</button>;"]),
};

const escapes: readonly (readonly [string, string, boolean])[] = [
  ["a destructuring of the event", "const { currentTarget } = e; console.log(currentTarget)", false],
  ["an alias of the event", "const ev = e; console.log(ev)", false],
  ["the event given to new", "console.log(new WeakRef(e))", false],
  ["the event in an array", "console.log([e])", false],
  ["a computed member of the event", 'console.log(e["currentTarget"])', false],
  ["the event in a shorthand property", "console.log({ e })", false],
  ["a plain member read of the event", "console.log(e.currentTarget, e.type)", true],
];

const unbubbled = [["onCommand", "dialog"], ["onContextLost", "canvas"], ["onContextRestored", "canvas"], ["onCueChange", "track"], ["onEncrypted", "video"], ["onResize", "video"], ["onWaitingForKey", "video"], ["onInterest", "a"], ["onLoseInterest", "a"], ["onScrollSnapChange", "ul"], ["onScrollSnapChanging", "ul"], ["onWebGLContextCreationError", "canvas"], ["onWebGLContextLost", "canvas"], ["onWebGLContextRestored", "canvas"]] as const;

for (const [event, tag] of unbubbled) {
  const element = tag === "track" ? `<video><track ${event}={() => (n += 1)} /></video>` : `<${tag} ${event}={() => (n += 1)}></${tag}>`;
  files[`review/unbubbled-${event}.tsx`] = box(["let n = $state(0);", `return <div>{n}${element}${element}</div>;`]);
}

const passives: readonly (readonly [string, string, boolean, boolean])[] = [
  ["a handler that takes no event", "{() => (n += 1)}", true, false],
  ["a handler that reads the event", "{(e) => (n += e.deltaY)}", true, false],
  ["a handler that calls `stopPropagation`", "{(e) => { e.stopPropagation(); n += 1; }}", true, true],
  ["a handler that calls `preventDefault`", "{(e) => { e.preventDefault(); n += 1; }}", false, false],
  ["a handler that assigns `returnValue`", "{(e) => { e.returnValue = false; n += 1; }}", false, false],
  ["a handler that assigns `returnValue` through a type assertion", "{(e) => { (e as WheelEvent).returnValue = false; }}", false, true],
  ["a handler that assigns `returnValue` in a pattern", "{(e) => { [e.returnValue] = [false]; }}", false, false],
  ["a handler that reads `returnValue`", "{(e) => { if (e.returnValue) n += 1; }}", true, false],
  ["a client function that assigns `returnValue`", "{cancel}", false, true],
  ["a handler that calls `preventDefault` in a nested function", "{(e) => [1].forEach(() => e.preventDefault())}", false, false],
  ["a handler that passes the event elsewhere", "{(e) => console.log(e)}", false, true],
  ["a handler that destructures the event", "{({ deltaY }) => (n += deltaY)}", false, true],
  ["a handler that reads `arguments`", "{function () { arguments[0].preventDefault(); }}", false, false],
  ["a client function that reads the event", "{read}", true, true],
  ["a client function that calls `preventDefault`", "{stop}", false, true],
  ["a client function that passes the event elsewhere", "{pass}", false, true],
  ["a client function with a `this` parameter that calls `preventDefault`", "{held}", false, true],
  ["a function expression with a `this` parameter that calls `preventDefault`", "{function (this: HTMLElement, e) { e.preventDefault(); }}", false, false],
  ["a function expression with a `this` parameter that passes the event elsewhere", "{function (this: HTMLElement, e) { console.log(e); }}", false, true],
];

const reviewCompiled: readonly (readonly [string, string])[] = [
  ["a .map() in an inline handler", box(["let items = $state([1]);", "return <button onClick={() => (items = items.map((x) => x + 1))}>{items.length}</button>;"])],
  [
    "a .map() in a client function",
    box(["let items = $state([1]);", "const bump = () => (items = items.map((x) => x + 1));", "return <button onClick={() => bump()}>{items.length}</button>;"]),
  ],
  [
    "a .map() in a binding expression",
    box(["let n = $state(0);", 'return <button onClick={() => (n += 1)}>{tags.map((t) => t + n).join(",")}</button>;'], "{ tags }: { tags: string[] }"),
  ],
  ["a .map() in a derived initialiser", box(["let n = $state(0);", "const all = $derived([1, 2].map((x) => x + n).join());", "return <button onClick={() => (n += 1)}>{all}</button>;"])],
  ["a public variable by a computed key", box(['const key = process.env["PUBLIC_KEY"] ?? "";', 'let n = $state("");', "return <button onClick={() => (n = key)}>{n}</button>;"])],
  ["a public variable through an alias of process", box(["const { env } = process;", 'const key = env.PUBLIC_KEY ?? "";', 'let n = $state("");', "return <button onClick={() => (n = key)}>{n}</button>;"])],
  ["a public variable in a state initialiser", box(['let n = $state(process.env.PUBLIC_KEY ?? "");', 'return <button onClick={() => (n = "")}>{n}</button>;'])],
];

const reviewCoded: readonly (readonly [string, string, string, string])[] = [
  [
    "shorthand-node",
    box(["let n = $state(0);", "return <button onClick={() => (n = wrap.load())}>{n}</button>;"], "", [
      'import { existsSync, readdirSync, readFileSync } from "node:fs";',
      "function load() {",
      '  return readFileSync("x", "utf8").length;',
      "}",
      "const wrap = { load };",
      "",
    ]),
    "SS1134",
    "wrap.load",
  ],
  ["non-null-push", box(["let rows = $state([1]);", "return <button onClick={() => rows!.push(2)}>{rows.length}</button>;"]), "SS1102", "rows!.push"],
  ["deep-push", review.deepPush, "SS1102", "data.list.push"],
  [
    "derived-assigns",
    box(["let n = $state(0);", "const inc = () => (n += 1);", "const d = $derived(inc());", "return <button onClick={() => inc()}>{d}</button>;"]),
    "SS1101",
    "inc());",
  ],
  ["state-env", box(['let t = $state(process.env.API_TOKEN ?? "");', 'return <button onClick={() => (t = "")}>{t}</button>;']), "SS1132", "process.env.API_TOKEN"],
  ["state-env-local", box(['const tok = process.env.X ?? "";', "let s = $state(tok);", 'return <button onClick={() => (s = "")}>{s}</button>;']), "SS1132", "tok);"],
  ["state-env-object", box(['let s = $state({ token: process.env.X ?? "" });', 'return <button onClick={() => (s = { token: "" })}>{s.token}</button>;']), "SS1132", "{ token: process"],
  ["env-computed", box(['const key = process.env["API_TOKEN"] ?? "";', 'let n = $state("");', "return <button onClick={() => (n = key)}>{n}</button>;"]), "SS1132", "key)"],
  [
    "env-shorthand",
    box(['const k = process.env.K ?? "";', "const cfg = { k };", 'let n = $state("");', "return <button onClick={() => (n = cfg.k)}>{n}</button>;"]),
    "SS1132",
    "cfg.k",
  ],
  [
    "env-of-process",
    box(["const { env } = process;", 'const k = env.API_TOKEN ?? "";', 'let n = $state("");', "return <button onClick={() => (n = k)}>{n}</button>;"]),
    "SS1132",
    "k)",
  ],
  ["env-whole", review.wholeEnv, "SS1132", "all)"],
  ["env-spread", box(["const copy = { ...process.env };", 'let n = $state("");', 'return <button onClick={() => (n = copy.HOME ?? "")}>{n}</button>;']), "SS1132", "copy.HOME"],
  ["env-alias-whole", box(["const e = process.env;", 'let n = $state("");', "return <button onClick={() => (n = String(e))}>{n}</button>;"]), "SS1132", "e))"],
  ["global-process", box(["let n = $state(\"\");", 'return <button onClick={() => (n = K ?? "")}>{n}</button>;'], "", ["const K = globalThis.process.env.SECRET;", ""]), "SS1134", "K ??"],
];

for (const [name, source] of Object.entries(review)) files[`review/${name}.tsx`] = source;
const wheels: Readonly<Record<string, string>> = {
  "{read}": "const read = (e: WheelEvent) => (n += e.deltaY);",
  "{stop}": "function stop(e: WheelEvent) { e.preventDefault(); }",
  "{held}": "function held(this: HTMLElement, e: WheelEvent) { e.preventDefault(); }",
  "{cancel}": "function cancel(e: WheelEvent) { e.returnValue &&= false; }",
  "{pass}": "function pass(e: WheelEvent) { console.log(e); }",
};
passives.forEach(([, handler], index) => {
  files[`review/passive-${index}.tsx`] = box([
    "let n = $state(0);",
    wheels[handler] ?? "",
    `return <div><p onWheel=${handler}>a</p><p onWheel={() => (n -= 1)} onClick={() => (n = 0)}>{n}</p></div>;`,
  ]);
});
files["review/fired.tsx"] = box(
  [
    "let n = $state(0);",
    "return (",
    '  <div><img src="/a.png" onLoad={() => (n = 1)} onError={() => (n = 2)} onLoadCapture={() => (n = 3)} onAbort={() => (n = 4)} />',
    "    <Tag onLoadedMetadata={() => (n = 5)} onLoadedData={() => (n = 6)} onCanPlay={() => (n = 7)} onPlay={() => (n = 8)} />",
    '    <iframe src="/a/" onLoad={() => (n = 9)} /></div>',
    ");",
  ],
  '{ as: Tag }: { as: "video" | "audio" }',
);
escapes.forEach(([, form], index) => {
  files[`review/escape-${index}.tsx`] = twoClicks(form);
});
reviewCompiled.forEach(([, source], index) => {
  files[`review/compiled-${index}.tsx`] = source;
});
for (const [name, source] of reviewCoded) files[`review/coded-${name}.tsx`] = source;

const decisionRefusals: readonly (readonly [string, string, string, string, number | "none"])[] = [
  ["script-text", box(['let code = $state("");', "return <div><script>{code}</script></div>;"]), "{code}", "A binding on a `<script>` element", "none"],
  ["script-root", box(['let code = $state("");', "return <script>{code}</script>;"]), "{code}", "A binding on a `<script>` element", "none"],
  ["script-src", box(['let code = $state("");', "return <div><script src={code} /></div>;"]), "src=", "A binding on a `<script>` element", "none"],
  ["script-href", box(['let code = $state("");', "return <div><svg><script href={code} /></svg></div>;"]), "href=", "A binding on a `<script>` element", "none"],
  ["script-xlink", box(['let code = $state("");', "return <div><svg><script xlink:href={code} /></svg></div>;"]), "xlink:href=", "A binding on a `<script>` element", "none"],
  ["srcdoc", box(['let html = $state("");', "return <div><iframe srcdoc={html} /></div>;"]), "srcdoc=", "An `srcdoc` attribute bound to state", "none"],
  ...(
    [
      ["wrapper-svg", "<svg><text>Clicked {n} times</text></svg>", "text"],
      ["wrapper-math", "<math><mi>x {n}</mi></math>", "mi"],
      ["wrapper-svg-component", "<svg><Card>{n}</Card></svg>", "Card"],
      ["wrapper-option", "<select><option>Item {n}</option></select>", "option"],
      ["wrapper-textarea", "<textarea>Text {n}</textarea>", "textarea"],
      ["wrapper-title", "<title>Count {n}</title>", "title"],
    ] as const
  ).map(([name, jsx, parent]): readonly [string, string, string, string, "none"] => [
    name,
    box(["let n = $state(0);", `return <div onClick={() => (n += 1)}>${jsx}</div>;`], "", card),
    "{n}",
    `A text binding that needs a \`<span>\` wrapper in \`<${parent}>\``,
    "none",
  ]),
];
const urlBindings: readonly (readonly [string, string, string, string, boolean, string])[] = [
  ["href", "string", "<a href={url}>A</a>", "href", false, "string"],
  ["a value that may be null", "string | null", "<a href={url}>A</a>", "href", false, "general"],
  ["an upper-case name", "string", "<a HREF={url}>A</a>", "href", false, "string"],
  ["src on a media element", "string", '<img alt="" src={url} />', "src", true, "string"],
  ["src on an element that is not media", "string", "<iframe src={url} />", "src", false, "string"],
  ["poster", "string", "<video poster={url} />", "poster", false, "string"],
  ["data on object", "string", "<object data={url} />", "data", false, "string"],
  ["xlink:href", "string", "<svg><use xlink:href={url} /></svg>", "xlink:href", false, "string"],
  ["src on a tag that is always a media element", "string", "<Media src={url} />", "src", true, "string"],
  ["src on a tag that is never one", "string", "<Frame src={url} />", "src", false, "string"],
];
urlBindings.forEach(([, type, jsx], index) => {
  files[`decisions/url-${index}.tsx`] = box(
    [`let url = $state<${type}>("/a/");`, `return <div onClick={() => (url = "/b/")}>${jsx}</div>;`],
    '{ media: Media, frame: Frame }: { media: "audio" | "video"; frame: "iframe" }',
  );
});
for (const [name, source] of decisionRefusals) files[`decisions/${name}.tsx`] = source;
const wrapperKept: readonly (readonly [string, string, boolean])[] = [
  ["the only child of <text> inside <svg>", "<svg><text>{n}</text></svg>", false],
  // biome-ignore lint/suspicious/noTemplateCurlyInString: the source under test holds a template literal
  ["one expression that builds the whole text of an <option>", "<select><option>{`Item ${n}`}</option></select>", false],
  ["mixed text in a <p>", "<p>Clicked {n} times</p>", true],
];
wrapperKept.forEach(([, jsx], index) => {
  files[`decisions/wrapper-kept-${index}.tsx`] = box(["let n = $state(0);", `return <div onClick={() => (n += 1)}>${jsx}</div>;`]);
});
files["decisions/div-data.tsx"] = box(['let x = $state("a");', "return <div><p data={x}>p</p></div>;"]);
files["decisions/exports.tsx"] = box(
  ["let n = $state(0);", "return <button onClick={() => (n += 1)}>{n}</button>;"],
  "",
  [
    'import { existsSync, readdirSync, readFileSync } from "node:fs";',
    'import { loadPosts } from "../lib/posts.ts";',
    "const base = 2;",
    "const unused = 9;",
    "export const STEP = base + 3;",
    'export const PAIR = [1, { a: "b" }];',
    "export const posts = loadPosts();",
    "export const stamp = Date.now();",
    "function inner(n: number) {",
    "  return n + base;",
    "}",
    "export function clamp(n: number) {",
    "  return Math.max(0, inner(n));",
    "}",
    "export function fresh() {",
    "  return loadPosts();",
    "}",
    "export const made = new Map();",
    "export const tagged = String.raw`a`;",
    'export const RAW = readFileSync("x", "utf8");',
    "const size = RAW.length;",
    "export function twice(n: number) {",
    "  return n * STEP;",
    "}",
    "export class Tally {}",
    "function hidden() {",
    "  return base;",
    "}",
    "export { hidden as shown, size };",
    'export type Kind = "a";',
    "export { type Kind as K };",
    "export const later = await Promise.resolve(unused);",
    "export const icon = <i>x</i>;",
    "export function Static() {",
    "  return <p>s</p>;",
    "}",
    'export * from "./other.ts";',
    'export { other } from "./other.ts";',
    'export type { Other } from "./other.ts";',
    'export { readFileSync as read } from "node:fs";',
    "export { Static as Plain, Box as Live };",
    "",
  ],
);

for (const name of ["counter", "tabs", "captures", "derived"]) {
  files[`${name}/input.tsx`] = readFileSync(join(repoRoot, "fixtures", name, "input.tsx"), "utf8");
}
for (const [name, source] of laterNamed) files[`named/${name}.tsx`] = source;
compiled.forEach(([, source], index) => {
  files[`compiled/${index}.tsx`] = source;
});
for (const [name, source] of coded) files[`coded/${name}.tsx`] = source;
for (const [name, source] of unlisted) files[`unlisted/${name}.tsx`] = source;
allowed.forEach(([, source], index) => {
  files[`allowed/${index}.tsx`] = source;
});
files["model/bits.tsx"] = box(['let a = $state(0);', 'let b = $state("");', "let c = $state(false);", "return <button onClick={() => (a += 1)}>{a}</button>;"]);
files["model/captures.tsx"] = box(
  [
    "let n = $state(user.name);",
    "let m = $state(0);",
    "return (",
    "  <div>",
    "    <button onClick={() => (m = p.name.length)} onBlur={() => (n = \"\")}>{m}</button>",
    "    <i onClick={() => console.log(user.address.city, user.name.toUpperCase(), n)}>i</i>",
    "    <b onClick={() => console.log(items.map(String), whole.a, whole)}>b</b>",
    "  </div>",
    ");",
  ],
  "{ p, user, items, whole }: { p: { name: string }; user: { name: string; address: { city: string } }; items: number[]; whole: { a: number } }",
);
files["model/reach.tsx"] = box(
  ["let i = $state(0);", "return <button onClick={() => (i = labels.length)}>{i}</button>;"],
  "",
  ['const labels = ["a", "b"];', "const unused = 1;", 'console.log("loaded", unused);', ""],
);

const final = {
  loopWrapper: box(
    [
      "let sel = $state(0);",
      'return <ul>{items.map((item, i) => (<li><button onClick={() => (sel = i)}>pick</button> Row {sel === i ? "on" : "off"} of {item.id}: {sel + item.id.length}</li>))}</ul>;',
    ],
    "{ items }: { items: { id: string }[] }",
  ),
  outsideState: [
    "let shared = $state(1);",
    "function useCount() {",
    "  let c = $state(2);",
    "  return c;",
    "}",
    "const twice = $derived(2);",
    "export default function Page() {",
    "  return <p>{shared + useCount() + twice}</p>;",
    "}",
    "",
  ].join("\n"),
  outsideHandler: [
    "function renderButton() {",
    "  return <button onClick={() => alert(1)}>x</button>;",
    "}",
    "export default function Page() {",
    "  return <main>{renderButton()}</main>;",
    "}",
    "",
  ].join("\n"),
  outsideHandlerScope: "const go = <a onClick={() => alert(1)}>x</a>;\nexport default function Page() {\n  return <main>{go}</main>;\n}\n",
  serverValue: box(["let n = $state(0);", "const inc = () => {", "  n += 1;", "};", "items.forEach(inc);", "return <button onClick={inc}>{n}</button>;"], "{ items }: { items: number[] }"),
  serverFunctionValue: box(
    ["let n = $state(0);", "const show = (x: number) => String(x);", "const labels = items.map(show);", "return <button onClick={() => (n += 1)}>{labels.join()}{n}</button>;"],
    "{ items }: { items: number[] }",
  ),
  componentValue: box(["let n = $state(0);", "const inc = () => (n += 1);", "return <div><button onClick={inc}>+</button><Card onPick={inc} />{n}</div>;"], "", card),
  styleEntries: box(
    ["let pct = $state(10);", 'return <p onClick={() => (pct += 1)} style={{ color: colour, "--t": token, width: pct + "%" }}>x</p>;'],
    "{ colour, token }: { colour: string; token: string }",
  ),
  staticPassed: [
    "function Button(props: { onClick?: () => void }) {",
    "  return <button>{String(props)}</button>;",
    "}",
    "export default function Page() {",
    "  return <main><Button onClick={() => alert(1)} /></main>;",
    "}",
    "",
  ].join("\n"),
};
for (const [name, source] of Object.entries(final)) files[`final/${name}.tsx`] = source;

const branchBox = (child: string, state = "let n = $state(0);"): string => box([state, `return <div onClick={() => { n = 1; }}>${child}</div>;`]);
const formRefused = "A JSX expression that reads state and holds JSX";
const branchRefusals: readonly (readonly [string, string, string, string])[] = [
  ["or", branchBox("{n || <b>x</b>}"), "n ||", formRefused],
  ["nullish", branchBox("{n ?? <b>x</b>}"), "n ??", formRefused],
  ["text-side", branchBox('{n ? <b>x</b> : "none"}'), "n ?", formRefused],
  ["fragment-side", branchBox("{n ? <><b>x</b></> : null}"), "n ?", formRefused],
  ["array", branchBox("{[n, <b>x</b>]}"), "n, <b>", formRefused],
  ["map-body-fragment", branchBox("{[1, 2].map((x) => (n === x ? <><b>x</b></> : null))}"), "n ===", formRefused],
  ["map-body-statements", branchBox("{[1, 2].map((x) => { const on = x > 1; return on && n === x && <b>x</b>; })}"), "n ===", formRefused],
  ["map-body-around", branchBox("{n > 1 && [1, 2].map((x) => n === x && <b>x</b>)}"), "n > 1", formRefused],
  ["map-body-textarea", branchBox("<textarea>{[1, 2].map((x) => n === x && <b>x</b>)}</textarea>"), "{[1, 2]", "A branch as a child of `<textarea>`"],
  ["and-or", branchBox("{n && (n > 1 || <b>x</b>)}"), "n &&", formRefused],
  ["jsx-condition", branchBox("{[n, <b>x</b>].length > 1 && <i>y</i>}"), "n, <b>", formRefused],
  ["svg", branchBox("<svg>{n > 0 && <g />}</svg>"), "{n > 0", "A branch inside `<svg>` or `<math>`"],
  ["textarea", branchBox("<textarea>{n > 0 && <b>x</b>}</textarea>"), "{n > 0", "A branch as a child of `<textarea>`"],
  [
    "ref-all",
    box(["let n = $state(0);", "const all = $ref.all<HTMLElement>();", "return <div onClick={() => { n = all.length; }}>{n > 0 && <p><b ref={all}>x</b></p>}</div>;"]),
    "ref={all}",
    "A `$ref.all` on an element inside a branch",
  ],
];
for (const [name, source] of branchRefusals) files[`branches/refuse-${name}.tsx`] = source;

const knownCases: readonly (readonly [string, string, number | undefined])[] = [
  ["{n && <b>x</b>}", "let n = $state(0);", -1],
  ["{!n && <b>x</b>}", "let n = $state(0);", 0],
  ["{(n) ? (<b>x</b>) : <i>y</i>}", "let n = $state(-1);", 0],
  ["{n === 0 ? null : n === 1 ? <b>x</b> : <i>y</i>}", "let n = $state(1);", 0],
  ["{n === 0 ? null : n === 1 ? <b>x</b> : <i>y</i>}", "let n = $state(2);", 1],
  ["{n ? <b>x</b> : undefined}", 'let n: unknown = $state("");', -1],
  ["{n === null || n === undefined ? <b>x</b> : false}", "let n = $state<unknown>();", 0],
  ["{(n ?? 3) >= 3 && <b>x</b>}", "let n = $state<number | null>(null);", 0],
  ["{n && <b>x</b>}", "let n: unknown = $state([]);", 0],
  ["{n !== 0 && n < 5 && <b>x</b>}", "let n = $state(3);", 0],
  ["{n + 1 > 0 && <b>x</b>}", "let n = $state(0);", undefined],
  ["{n && (n > 1 ? <b>x</b> : <i>y</i>)}", "let n = $state(0);", -1],
  ["{n && (n > 1 ? <b>x</b> : <i>y</i>)}", "let n = $state(1);", 1],
  ["{n > 1 ? <b>x</b> : n && <i>y</i>}", "let n = $state(1);", 1],
  ["{n && <b>x</b>}", "let n = $state(Math.random());", undefined],
  ["{n > 0 && d && <b>x</b>}", "let n = $state(1); const d = $derived(n > 0);", undefined],
  ["{n > 0 && d && <b>x</b>}", "let n = $state(0); const d = $derived(n > 0);", -1],
];
knownCases.forEach(([child, state], index) => {
  files[`branches/known-${index}.tsx`] = branchBox(child, state);
});
files["branches/nested.tsx"] = box(
  [
    "let a = $state(true);",
    "let b = $state(false);",
    "let c = $state(0);",
    "const close = $ref<HTMLButtonElement>();",
    "return (",
    "  <div onClick={() => { a = !a; b = !b; c = close ? 1 : 2; }}>",
    "    {a && <p title={String(c)}>{b ? <b>{c}</b> : <Card v={1} />}<button ref={close} onBlur={() => (c = 3)}>x</button></p>}",
    "    <ul>{[1, 2].map((x) => <li>{c === x && <i>{c}</i>}</li>)}</ul>",
    "    <u>{c}</u>",
    "  </div>",
    ");",
  ],
  "",
  card,
);
files["branches/map-body.tsx"] = box([
  "let n = $state(0);",
  "return (",
  "  <ul onClick={() => { n = 1; }}>",
  "    {[1, 2].map((x, i) => (n === x ? <li>{n}</li> : <li title={String(i)}>no</li>))}",
  "    {[[1], [2]].map((x) => { return n > 0 && (n > x.length ? <li>a</li> : <li>b</li>); })}",
  "    {[...[1].map((x) => n === x && <li>c</li>), ...[2].map((x) => n > x && <li>d</li>)]}",
  "  </ul>",
  ");",
]);
const moving = (child: string, ...lines: string[]): string =>
  box(["let n = $state(0);", ...lines, `return <div><button onClick={() => (n += 1)}>x</button>{n > 0 ? ${child} : <b>x</b>}</div>;`]);
const save = "async function save() { n = 1; await 0; n = 2; }";
const reentrantCases: readonly (readonly [string, string, boolean])[] = [
  ["no handler a move can set off", moving("<input onInput={() => (n = 0)} />"), false],
  ["an `async` blur handler", moving("<input onBlur={async () => { n = 0; await 0; n = 1; }} />"), true],
  ["a blur handler that calls a client function that assigns", moving("<input onBlur={() => reset()} />", "const reset = () => { n = 0; };"), true],
  ["a blur handler that calls an `async` client function", moving("<input onBlur={() => save()} />", save), true],
  ["a named `async` blur handler", moving("<input onBlur={save} />", save), true],
  ["a blur handler that clicks another element", moving("<input onBlur={() => other.click()} />", "const other = $ref<HTMLButtonElement>();").replace("<button", "<button ref={other}"), true],
  ["an `async` client function given to `addEventListener`", moving("<input />", save, '$client(() => addEventListener("blur", save, true));'), true],
  ["an `async` callback given to `addEventListener`", moving("<input />", '$client(() => addEventListener("blur", async () => { n = 1; await 0; }, true));'), true],
];
reentrantCases.forEach(([, source], index) => {
  files[`branches/reentrant-${index}.tsx`] = source;
});
files["branches/uniform.tsx"] = branchBox("{n > 0 && <b>{n}</b>}<i>{n}</i>");

const derivedBody = ["let n = $state(0);", "const d = $derived(n * 2);"];
const callBody = ["let n = $state(0);", "const total = () => n + 1;"];
const notChain = "A `.map()` over a value that is not a chain of `.filter()`, `.toSorted()`, `.toReversed()` and `.slice()` on a build-time array";
const offChain = "A `.map()` over state that goes through anything but property reads, `.filter()`, `.toSorted()`, `.toReversed()` and `.slice()`";
const prReviewRefusals: readonly (readonly [string, string, string, string, number | "none"])[] = [
  [
    "derived-outside-return",
    // biome-ignore lint/suspicious/noTemplateCurlyInString: the source under test holds a template literal
    box([...derivedBody, "const el = <b title={`${d}`}>x</b>;", "return <div onClick={() => n++}>{el}</div>;"]),
    "d}`}",
    "A handler or binding on JSX outside the `return` of a live component",
    "none",
  ],
  [
    "call-outside-return",
    box([...callBody, "const el = <b title={String(total())}>x</b>;", "return <div onClick={() => n++}>{el}</div>;"]),
    "total())}",
    "A handler or binding on JSX outside the `return` of a live component",
    "none",
  ],
  ["call-map", box(["let n = $state(0);", "const rows = () => [n];", "return <ul onClick={() => n++}>{rows().map((x) => <li>{x}</li>)}</ul>;"]), "rows().map", offChain, "none"],
  ["concat-map", box(['let one = $state("");', "return <ul onClick={() => (one = 'a')}>{list.concat(list).filter((x) => x === one).map((x) => <li>{x}</li>)}</ul>;"], "{ list }: { list: string[] }"), "list.concat", notChain, "none"],
];
const prReviewCompiled: readonly (readonly [string, string])[] = [
  ["a list of a derived array", box(["let n = $state(0);", "const d = $derived([n]);", "return <ul onClick={() => n++}>{d.map((x) => <li key={x}>{x}</li>)}</ul>;"])],
  ["a derived constant in the condition of a branch", box([...derivedBody, "return <div onClick={() => n++}>{d > 0 && <b>yes</b>}</div>;"])],
  ["a body function in the condition of a branch", box([...callBody, "return <div onClick={() => n++}>{total() > 0 && <b>yes</b>}</div>;"])],
  ["a derived constant in a host attribute", box([...derivedBody, "const total = () => n + 1;", "return <div onClick={() => n++}><b title={String(d)}>{total()}</b></div>;"])],
  ["a derived constant in a child expression", box([...derivedBody, "const total = () => n + 1;", "return <div onClick={() => n++}><b>{d}</b><i>{String(total())}</i></div>;"])],
  ["a body function that reads no state, passed a call to a component", box(["let n = $state(0);", "const two = () => 2;", "return <div onClick={() => n++}><Card v={two()} />{n}</div>;"], "", card)],
];
for (const [name, source] of prReviewRefusals) files[`pr4/refuse-${name}.tsx`] = source;
prReviewCompiled.forEach(([, source], index) => {
  files[`pr4/compiled-${index}.tsx`] = source;
});

const page = (params: string, body: string, jsx: string): string =>
  `import { Head } from "statosphere";\nvoid Head;\nconst Card = () => <p>Hi</p>;\nvoid Card;\nexport function Box(${params}) {\n${body}\n  return ${jsx};\n}\n`;

const refusedTags: readonly (readonly [string, string, string, string, string])[] = [
  ["any", "{ as: Tag }: { as: any }", "", "<Tag />", "is `any`"],
  ["unknown", "{ as }: { as: unknown }", "  const Tag = as as unknown;", "<Tag />", "is `unknown`"],
  ["error", "", "  const Tag = missing;", "<Tag />", "is `any`"],
  ["optional", '{ as: Tag }: { as?: "p" }', "", "<Tag />", 'is `"p" | undefined`'],
  ["branded", "{ as: Tag }: { as: string & {} }", "", "<Tag />", "is `string & {}`"],
  ["upper-case", '{ as: Tag }: { as: "p" | "sCRIPT" }', "", "<Tag>x</Tag>", 'is `"p" | "sCRIPT"`'],
  ["not-a-name", '{ as: Tag }: { as: "p onclick=x" }', "", "<Tag />", 'is `"p onclick=x"`'],
  ["void", '{ as: Tag }: { as: "div" | "br" }', "", "<Tag />", "children and the closing tag"],
  ["first-newline", '{ as: Tag, code }: { as: "div" | "pre"; code: string }', "", "<Tag>{code}</Tag>", "a newline at the start of their content"],
  ["raw", '{ as: Tag }: { as: "style" | "script" }', "", "<Tag>x</Tag>", "the text inside them"],
  ["url", '{ as: Tag }: { as: "object" | "div" }', "", '<Tag data="/x" />', "the `data` attribute"],
  ["media", '{ as: Tag }: { as: "video" | "iframe" }', "", '<Tag src="/x" />', "the `src` attribute"],
  ["fired", '{ as: Tag }: { as: "video" | "div" }', "", "<Tag onCanPlay={() => {}} />", "a `canplay` handler"],
  ["wrapper", '{ as: Tag }: { as: "option" | "li" }', "  let n = $state(0);", "<div onClick={() => (n += 1)}><Tag>a {n}</Tag></div>", "text bound to state"],
  ["foreign", '{ as: Tag }: { as: "svg" | "div" }', "", "<Tag onClick={() => {}} />", "the elements inside them"],
  ["head-entry", '{ as: Tag }: { as: "meta" | "link" }', "", '<p><Head><Tag /></Head></p>', "an entry of `<Head>`"],
];
for (const [name, params, body, jsx] of refusedTags) files[`tags/${name}.tsx`] = page(params, body, jsx);

const acceptedTags: readonly (readonly [string, string, string, string])[] = [
  ["style-names", '{ as: Tag }: { as: "div" | "style" }', "", "<Tag />"],
  ["fixed-start", '{ as: Tag, code }: { as: "div" | "pre"; code: string }', "", "<Tag>a {code}</Tag>"],
  ["object-alone", '{ as: Tag }: { as: "object" | "div" }', "", '<Tag title="x" />'],
  ["video-click", '{ as: Tag }: { as: "video" | "div" }', "", "<Tag onClick={() => {}} />"],
  ["option-alone", '{ as: Tag }: { as: "option" | "li" }', "  let n = $state(0);", "<div onClick={() => (n += 1)}><Tag>{n}</Tag></div>"],
  ["compound", "{ as: Tag }: { as: (() => never) & { part: string } }", "", "<Tag />"],
  ["component-or-name", "{ on }: { on: boolean }", '  const Tag = on ? "p" : Card;', "<Tag />"],
  ["maybe-component", "{ on }: { on: boolean }", "  const Tag = on ? Card : undefined;", "<Tag />"],
];
for (const [name, params, body, jsx] of acceptedTags) files[`tags/${name}.tsx`] = page(params, body, jsx);

Object.assign(files, {
  "tags/state.tsx": 'export function Box() {\n  let Tag = $state<"h1" | "h2">("h1");\n  return <div onClick={() => (Tag = "h2")}><Tag>x</Tag></div>;\n}\n',
  "tags/derived.tsx":
    'export function Box() {\n  let n = $state(0);\n  const Tag = $derived(n > 1 ? "h1" : "h2");\n  return <div onClick={() => (n += 1)}><Tag>x</Tag></div>;\n}\n',
  "tags/plain.tsx":
    'export function Box() {\n  let n = $state(0);\n  const Tag = n > 1 ? "h1" : "h2";\n  return <div onClick={() => (n += 1)}><Tag>x</Tag></div>;\n}\n',
  "tags/state-in-expression.tsx":
    'export function Box({ on }: { on: boolean }) {\n  let Tag = $state<"h1" | "h2">("h1");\n  return <div onClick={() => (Tag = "h2")}>{on && <Tag>x</Tag>}</div>;\n}\n',
  "tags/live.tsx": [
    'export function Box({ as: Tag, rows, p }: { as: "ul" | "ol"; rows: { id: string }[]; p: { step: number } }) {',
    "  let n = $state(p.step);",
    "  const twice = $derived(n * 2);",
    '  return <Tag style={{ color: n > 1 ? "red" : "blue" }} onClick={() => (n += p.step)}>{rows.map((row) => <li title={row.id} hidden={n > 1} onClick={() => console.log(row.id)}>{twice}</li>)}</Tag>;',
    "}",
    "",
  ].join("\n"),
  "tags/reflected.tsx": [
    'export function Box({ as: Tag }: { as: "a" | "button" }) {',
    "  let off = $state(false);",
    "  return <Tag disabled={off} onClick={() => (off = true)}>x</Tag>;",
    "}",
    "",
  ].join("\n"),
  "tags/spread.tsx": 'export function Box({ as: Tag, ...rest }: { as: "p" | "div" }) {\n  return <Tag {...rest} />;\n}\n',
  "tags/spread-names.tsx": 'export function Box({ as: Tag, ...rest }: { as: "p" | "select" }) {\n  return <Tag {...rest} />;\n}\n',
  "tags/reserved.tsx": 'export function Box({ as: Tag }: { as: "p" | "div" }) {\n  return <Tag data-c="x" />;\n}\n',
});

files["tags/layout.tsx"] = page('{ as: Tag }: { as: "body" | "div" }', "", "<Tag />");
for (const name of readdirSync(join(repoRoot, "fixtures"))) {
  const folder = join(repoRoot, "fixtures", name);
  if (!existsSync(join(folder, "input.tsx"))) continue;
  const outputs = ["server.ts", "client.ts", "layout.server.ts"];
  for (const file of readdirSync(folder).filter((file) => /\.tsx?$/.test(file) && !outputs.includes(file))) {
    files[`all/${name}/${file}`] = readFileSync(join(folder, file), "utf8");
  }
}

const generics: readonly (readonly [string, string, string, readonly string[] | undefined | "SS1013"])[] = [
  ["names", 'T extends "h2" | "h1"', "T", ["h1", "h2"]],
  ["through-another", 'U extends "ul" | "ol", T extends U', "T", ["ol", "ul"]],
  ["component", "T extends () => never", "T", undefined],
  ["unconstrained", "T", "T", "SS1013"],
  ["string", "T extends string", "T", "SS1013"],
  ["void", 'T extends "br" | "div"', "T", "SS1013"],
  ["defaulted", 'T extends "h1" | "h2"', "T | undefined", "SS1013"],
];
for (const [name, parameters, as] of generics) {
  files[`generic/${name}.tsx`] = `export function Box<${parameters}>({ as: Tag }: { as: ${as} }) {\n  return <Tag />;\n}\n`;
}
files["generic/two.tsx"] = [
  'export function Box<A extends "h1" | "h2", B extends () => never>({ a: One, b: Two }: { a: A; b: B }) {',
  "  return <p><One>x</One><Two /><One>y</One></p>;",
  "}",
  "",
].join("\n");

const refForm = "A call of `$ref` that is not the whole initialiser of a `const` at the top level of a component body";
const refValue = "A `ref` attribute whose value is not the name of a ref of the same component";
const inBox = (line: string, jsx = "<button onClick={() => (n += 1)}>{n}</button>"): string => box(["let n = $state(0);", line, `return ${jsx};`]);
const pressing = (handler: string): string => box(["let n = $state(0);", `return <button onClick={${handler}}>{n}</button>;`]);
const lifecycleRefusals: readonly (readonly [string, string, string, string])[] = [
  ["effect-nested", inBox("if (true) $effect(() => {});"), "$effect", "A call of `$effect` that is not a statement at the top level of a component body"],
  ["effect-value", inBox("const e = $effect(() => {});"), "$effect", "A call of `$effect` that is not a statement at the top level of a component body"],
  ["client-outside", "$client(() => {});\nexport function Box() {\n  return <p />;\n}\n", "$client", "A call of `$client` that is not a statement at the top level of a component body"],
  ["effect-async", inBox("$effect(async () => {});"), "async", "An `async` function given to `$effect`"],
  ["effect-generator", inBox("$effect(function* () {});"), "function*", "A generator function given to `$effect`"],
  ["ref-let", inBox("let r = $ref();", "<p ref={r}>{n}</p>"), "$ref()", refForm],
  ["ref-part", inBox("const r = [$ref()];"), "$ref()", refForm],
  ["ref-component", box(["const r = $ref();", "return <div><Card ref={r} /></div>;"], "", card), "ref=", "A `ref` attribute on a component"],
  ["ref-other-value", inBox('const r = "x";', "<p ref={r}>{n}</p>"), "ref=", refValue],
  ["ref-static-value", box(['const r = "x";', "return <p ref={r} />;"]), "ref=", refValue],
  ["ref-outside-return", box(["const r = $ref();", "$client(() => r.focus());", "const p = <p ref={r} />;", "return <div>{p}</div>;"]), "ref=", "A `ref` on JSX outside the `return` of a live component"],
  ["generator", pressing("() => { function* g() { n = 1; yield 1; } g(); }"), "function*", "A generator function in client code that can assign state"],
  ["for-await", pressing("async () => { for await (const x of []) n = Number(x); }"), "for await", "A `for await` loop in client code that can assign state"],
  ["class-field", pressing("() => { class A { x = (n = 1); } new A(); }"), "n = 1", "State assigned in a class field"],
  ["named-in-build", inBox("const inc = () => (n += 1); const all = [inc];", "<button onClick={inc}>{all.length}</button>"), "inc];", "A client function named as a value in code the build evaluates"],
];
for (const [name, source] of lifecycleRefusals) files[`lifecycle/refuse-${name}.tsx`] = source;
Object.assign(files, {
  "lifecycle/effect.tsx": box(["$effect(() => {});", "return <p>x</p>;"]),
  "lifecycle/client.tsx": box(["$client(() => {});", "return <p>x</p>;"]),
  "lifecycle/client-async.tsx": box(["$client(async () => {", "  await 0;", "});", "return <p>x</p>;"]),
  "lifecycle/ref.tsx": box(["const r = $ref();", "return <p ref={r}>x</p>;"]),
  "lifecycle/masks.tsx": box(
    [
      "let a = $state(0);",
      "let b = $state(0);",
      "let c = $state(0);",
      "const twice = $derived(b * 2);",
      "const show = () => twice;",
      "$effect(() => console.log(a));",
      "$effect(() => { show(); return () => console.log(1); });",
      "$effect(() => { setTimeout(() => console.log(c)); });",
      "$effect(() => { if (a) c = 1; });",
      "$effect(() => {});",
      "return <button onClick={() => { a += 1; b += 1; }}>{a}</button>;",
    ],
  ),
  "lifecycle/refs.tsx": box(
    [
      "const root = $ref();",
      "const one = $ref();",
      "const many = $ref.all();",
      "const unread = $ref();",
      "$client(() => console.log(root, { one }, many.length));",
      "return <div ref={root}><b ref={one} /><i ref={many} /><u ref={unread} /><i ref={many} /></div>;",
    ],
  ),
  "lifecycle/ref-twice.tsx": box(["const r = $ref();", "return <div><b ref={r} /><i ref={r} /></div>;"]),
  "lifecycle/client-returns.tsx": box([
    "$client(() => { if (top) return; return () => {\n  stop();\n}; });",
    "$client(async () => { await 0; return 1; });",
    "$client(() => (() => close()));",
    "$client(function () { [1].map(() => { return 2; }); });",
    "$client(() => [1].push(3));",
    "$client(() => { if (top) return init(); return (void init()); });",
    "$client(() => { switch (1) { case 1: return void 0; default: return { a: init() }; } });",
    "$client(() => (() => close()) as () => void);",
    "$client(() => (() => close()) satisfies () => void);",
    "$client(() => { return (() => close()) as never; });",
    "return <p>x</p>;",
  ]),
  "lifecycle/ref-called.tsx": box(["const r = $ref<HTMLElement>();", "const wide = () => r.clientWidth;", "$client(() => console.log(wide()));", "const w = wide();", "return <div ref={r}>{w}</div>;"]),
  "lifecycle/ref-named.tsx": box(["const r = $ref<HTMLElement>();", "const wide = () => r.clientWidth;", "const all = () => [1].map(wide);", "$client(() => console.log(all()));", "const w = all();", "return <div ref={r}>{w}</div>;"]),
  "lifecycle/ref-static-read.tsx": box(["const r = $ref<HTMLElement>();", "return <div ref={r}>{r.title}</div>;"]),
  "lifecycle/jsx.tsx": ["const icon = <b>x</b>;", box(["$client(() => console.log(icon));", "return <p>x</p>;"])].join("\n"),
});

const keylessLists = (count: number): string =>
  `interface Row { slug: string; size: number }\nexport default function Rows() {\n  let rows = $state<Row[]>([]);\n  return <div onClick={() => (rows = [])}>${"<ul>{rows.map((row) => <li>{row.size}</li>)}</ul>".repeat(count)}</div>;\n}\n`;
files["keyless-one/input.tsx"] = keylessLists(1);
files["keyless-three/input.tsx"] = keylessLists(3);
const orderedStyles = (count: number): string =>
  `export default function Page() { return <main><Styles /></main>; }\nfunction Styles() {\n  let n = $state(0);\n  return <div><button onClick={() => (n += 1)}>{n}</button>${Array.from({ length: count }, (_, at) => `<i style={{ margin: "2px", "margin-top": n > ${at} ? "${at}px" : undefined }} />`).join("")}</div>;\n}\n`;
files["styles-one/input.tsx"] = orderedStyles(1);
files["styles-three/input.tsx"] = orderedStyles(3);
files["crash/error.tsx"] = "export function Box() {\n  let items = $state([1]);\n  return <button onClick={() => items.push(2)}>{items.length}</button>;\n}\n";
const named = (entries: string): string => `export function Box({ colour }: { colour: string }) {\n  return <p style={{ ${entries} }}>{colour}</p>;\n}\n`;
files["names/camel.tsx"] = named('backgroundColor: "red", WebkitLineClamp: 2, webkitLineClamp: 2, MozAppearance: "none", msTransform: "none", cssFloat: "left", "fontSize": "1px", backgroundImage: colour, lineHeight: colour');
files["names/css.tsx"] = named('color: "red", "background-color": "red", "-webkit-line-clamp": 2, "--cardWidth": colour, "--Gap": 1');
const root = writeSite("analyse-unit", files);
const session = openSession(join(root, "tsconfig.json"));
const { live: followed, places } = siteIn(session, root, Object.keys(files).filter((file) => file.startsWith("all/")));
const queries = createQueries(session);
after(() => session.close());

function inputOf(file: string, pageModule = false): AnalyseInput {
  return { file, root, srcDir: root, tree: session.tree(join(root, file)), session, queries, pageModule };
}

const refuse = (input: AnalyseInput): void => throwRefusal(analyse(input).diagnostics, root);

function workOf(file: string, pageModule = false): Work {
  return {
    input: inputOf(file, pageModule),
    tags: [],
    fetched: undefined,
    always: undefined,
    derive: new Set(),
    callable: new Set(), needs: new Map(), makers: new Map(),
    crowded: new Set(),
    components: [],
    shared: new Map(),
    functions: new Set(), untold: [],
    loose: [],
    refAttributes: [],
    diagnostics: [],
    form: 0,
    hidden: new Set(),
    failed: noFailures(),
    keyless: [],
    module: { clientImports: [], clientReads: [], clientScope: [], clientExports: [], leftOut: [], clientOnlyImports: [], contexts: [], stores: [], types: [] },
  };
}

describe("named refusals 1 to 6", () => {
  for (const [name, , message] of [...refusals, ...attributeRefusals]) {
    test(`refuses ${name} with its milestone`, () => {
      const file = `refuse/${name}.tsx`;
      assert.throws(() => refuse(inputOf(file)), { message: `${file}:${message}` });
    });
  }

  test("a spread attribute on a component is not refused", () => {
    const analysis = analyse(inputOf("refuse/component-spread.tsx"));
    assert.deepEqual(
      analysis.model.components.map((c) => c.name),
      ["Inner", "Box"],
    );
  });
});

describe("component discovery", () => {
  const found = (file: string, pageModule = false) => {
    const work = workOf(file, pageModule);
    findComponents(work);
    return work.components.map(({ name, exportName, live }) => ({ name, exportName, live }));
  };

  test("a static component", () => {
    assert.deepEqual(found("found/static.tsx"), [{ name: "Card", exportName: "Card", live: false }]);
  });

  test("a component that declares $state is live", () => {
    assert.deepEqual(found("found/state.tsx"), [{ name: "Counter", exportName: "Counter", live: true }]);
  });

  test("a component with an onClick on a host element is live", () => {
    assert.deepEqual(found("found/handler.tsx"), [{ name: "Button", exportName: "Button", live: true }]);
  });

  test("$derived alone does not make a component live", () => {
    assert.deepEqual(found("found/derived.tsx"), [{ name: "Double", exportName: "Twice", live: false }]);
  });

  test("a handler written for a component makes the caller live", () => {
    assert.deepEqual(found("found/prop-handler.tsx"), [
      { name: "Inner", exportName: undefined, live: false },
      { name: "Outer", exportName: "Outer", live: true },
    ]);
  });

  test("the anonymous default export of a page module", () => {
    assert.deepEqual(found("found/page.tsx", true), [{ name: "default", exportName: "default", live: false }]);
    assert.deepEqual(found("found/page.tsx", false), []);
  });

  test("analyse fills the model of a static module", () => {
    const { model, diagnostics } = analyse(inputOf("found/static.tsx"));
    assert.deepEqual(diagnostics, []);
    const text = session.tree(join(root, "found/static.tsx")).text;
    assert.equal(model.file, "found/static.tsx");
    assert.deepEqual(model.clientImports, []);
    const [card] = model.components;
    assert.ok(card !== undefined);
    assert.equal(text.slice(card.fn.start, card.fn.end), text.trimEnd());
    assert.equal(card.id, "");
    assert.equal(card.nested, false);
    assert.deepEqual(card.flush, { blocks: [], reentrant: false });
  });
});

describe("ids", () => {
  test("idOf gives four letters, or five after a collision", () => {
    assert.equal(idOf("components/counter.tsx#Counter", 4), "uhwz");
    assert.equal(idOf("components/c1000.tsx#C1000", 4), "nzpr");
    assert.equal(idOf("components/c1583.tsx#C1583", 4), "nzpr");
    assert.equal(idOf("components/c1000.tsx#C1000", 5), "nzprg");
    assert.equal(idOf("components/c1583.tsx#C1583", 5), "nzprc");
  });

  test("setIds hashes the path relative to srcDir and takes a five-letter id from input.ids", () => {
    const work = workOf("found/state.tsx");
    findComponents(work);
    setIds(work);
    assert.equal(work.components[0]?.id, idOf("found/state.tsx#Counter", 4));

    const nested = workOf("found/handler.tsx");
    nested.input = { ...nested.input, srcDir: join(root, "found"), ids: new Map([["handler.tsx#Button", "nzprg"]]) };
    findComponents(nested);
    setIds(nested);
    assert.equal(nested.components[0]?.id, "nzprg");
  });

  test("a static component has no id", () => {
    const work = workOf("found/static.tsx");
    findComponents(work);
    setIds(work);
    assert.equal(work.components[0]?.id, "");
  });
});

function at(file: string, marker: string): string {
  const text = files[file] as string;
  const offset = text.indexOf(marker);
  assert.ok(offset >= 0, `${marker} is in ${file}`);
  const before = text.slice(0, offset).split("\n");
  return `${file}:${before.length}:${(before.at(-1) ?? "").length + 1}`;
}

const endings: Readonly<Record<string, string>> = {
  none: "is not supported.",
  reserved: "is not supported.",
};

describe("named refusals 7 to 24", () => {
  for (const [name, , marker, what, milestone] of laterNamed) {
    test(`refuses ${name}`, () => {
      const file = `named/${name}.tsx`;
      const ending = endings[milestone];
      assert.throws(() => refuse(inputOf(file)), { message: `${at(file, marker)}: ${what} ${ending}` });
    });
  }

  test("no row that is left waits for a later milestone of 1.0", () => {
    assert.deepEqual(laterNamed.filter((row) => typeof row[4] === "number" && row[4] <= 6), []);
  });
});

describe("a use the allow-list rule refuses with no code and no row", () => {
  for (const [name, , marker, what] of unlisted) {
    test(`refuses ${name}, and is not supported`, () => {
      const file = `unlisted/${name}.tsx`;
      assert.throws(() => refuse(inputOf(file)), { message: `${at(file, marker)}: ${what} ${endings.none}` });
    });
  }
});

describe("constructs task 6 compiles", () => {
  compiled.forEach(([name], index) => {
    test(`compiles ${name}`, () => {
      const analysis = analyse(inputOf(`compiled/${index}.tsx`));
      assert.deepEqual(analysis.diagnostics, []);
      assert.equal(analysis.model.components.find((c) => c.name === "Box")?.live, true);
    });
  });
});

describe("uses an SS code covers", () => {
  for (const [name, , code, marker] of coded) {
    test(`${name} is ${code} at its read`, () => {
      const file = `coded/${name}.tsx`;
      const { diagnostics } = analyse(inputOf(file));
      assert.deepEqual(diagnostics.map((d) => d.code), [code]);
      assert.equal(diagnostics[0]?.start, (files[file] as string).indexOf(marker));
    });
  }
});

describe("the allow-list rule", () => {
  allowed.forEach(([name], index) => {
    test(`allows ${name}`, () => {
      const analysis = analyse(inputOf(`allowed/${index}.tsx`));
      assert.deepEqual(analysis.diagnostics, []);
      assert.equal(analysis.model.components.find((c) => c.name === "Box")?.live, true);
    });
  });
});

describe("the model of Counter", () => {
  const { model, diagnostics } = analyse({ ...inputOf("counter/input.tsx", true), srcDir: join(root, "counter") });
  const counter = model.components[0];
  const text = files["counter/input.tsx"] as string;
  const slice = (range: { start: number; end: number }): string => text.slice(range.start, range.end);

  test("has no diagnostics, and Counter is live with the id of input.tsx#Counter", () => {
    assert.deepEqual(diagnostics, []);
    assert.equal(counter?.name, "Counter");
    assert.equal(counter?.id, "vdir");
    assert.equal(counter?.nested, false);
    assert.equal(model.components[1]?.live, false);
  });

  test("one state variable at bit 0, captured from its initialiser in slot 0, and step in slot 1", () => {
    assert.deepEqual(counter?.states.map((s) => [s.name, s.bit, s.capture, slice(s.initialiser)]), [["count", 0, 0, "start"]]);
    assert.deepEqual(
      counter?.captures.map((c) => [c.slot, c.scope, slice(c.expression), c.reads.map(slice)]),
      [
        [0, "instance", "start", []],
        [1, "instance", "step", ["step", "step"]],
      ],
    );
  });

  test("three marked elements, numbered in source order, each found once; the root is not marked", () => {
    assert.deepEqual(
      counter?.elements.map((e) => [e.marker, e.count, e.html, slice(e.opening).slice(0, 8)]),
      [
        [0, "one", true, "<button "],
        [1, "one", true, "<output>"],
        [2, "one", true, "<button "],
      ],
    );
    assert.equal(slice(counter?.root ?? { start: 0, end: 0 }).slice(0, 21), '<div class="counter">');
  });

  test("a text binding on marker 1, two delegated click handlers on markers 0 and 2, and one flush block", () => {
    assert.deepEqual(
      counter?.bindings.map((b) => [b.element, b.target.kind, b.shape, b.mask, slice(b.expression)]),
      [[1, "text", "number", 1, "count"]],
    );
    assert.deepEqual(
      counter?.handlers.map((h) => [h.element, h.event, h.delegated, h.assignsMask, h.source.kind === "inline" ? slice(h.source.body) : ""]),
      [
        [0, "click", true, 1, "(count -= step)"],
        [2, "click", true, 1, "(count += step)"],
      ],
    );
    assert.deepEqual(counter?.flush, { blocks: [{ mask: undefined, bindings: [0] }], reentrant: false });
  });

  test("costs two batched requests and the six that prime its props type", () => {
    assert.equal(requestsFor("counter"), 8);
  });
});

describe("an exception inside a stage", () => {
  const crash = new Error("crash");
  const failing: Queries = {
    ...queries,
    prime() {
      throw crash;
    },
  };

  test("is thrown for a module with no error", () => {
    assert.throws(() => analyse({ ...inputOf("counter/input.tsx", true), queries: failing }), crash);
  });

  test("is dropped for a module with one, which is reported", () => {
    const { diagnostics } = analyse({ ...inputOf("crash/error.tsx"), queries: failing });
    assert.deepEqual(diagnostics.map(({ code }) => code), ["SS1102"]);
  });
});

test("the types behind the keys that SS1301 suggests are asked for together, not once for each list", () => {
  assert.equal(requestsFor("keyless-three"), requestsFor("keyless-one"));
});

test("styles that may lose an entry are asked about in one request, however many there are", () => {
  assert.equal(requestsFor("styles-three", "getTypeAtLocations"), 1);
});

test("styles that may lose an entry cost one walk over the module, however many there are", (t) => {
  const tree = session.tree(join(root, "styles-one/input.tsx"));
  let owner = tree as unknown as { forEachChild: (...given: unknown[]) => unknown };
  while (!Object.hasOwn(owner, "forEachChild")) owner = Object.getPrototypeOf(owner);
  const walks = t.mock.method(owner, "forEachChild");
  const walksFor = (name: string): number => {
    walks.mock.resetCalls();
    requestsFor(name);
    return walks.mock.calls.filter(({ this: node }) => isSourceFile(node as Node)).length;
  };
  assert.equal(walksFor("styles-three"), walksFor("styles-one"));
});

function requestsFor(name: string, method?: string): number {
  let requests = 0;
  const counting = openSession(join(root, "tsconfig.json"), {
    createApi(cwd) {
      const api = startApi(cwd);
      const client = (api as unknown as { client: { apiRequest: (...args: unknown[]) => unknown } }).client;
      const send = client.apiRequest.bind(client);
      client.apiRequest = (...args: unknown[]) => {
        if (method === undefined || args[0] === method) requests += 1;
        return send(...args);
      };
      return api;
    },
  });
  try {
    const tree = counting.tree(join(root, `${name}/input.tsx`));
    const before = requests;
    analyse({
      file: `${name}/input.tsx`,
      root,
      srcDir: join(root, name),
      tree,
      session: counting,
      queries: createQueries(counting),
      pageModule: true,
    });
    return requests - before;
  } finally {
    counting.close();
  }
}

describe("the model of Tabs", () => {
  const { model, diagnostics } = analyse({ ...inputOf("tabs/input.tsx", true), srcDir: join(root, "tabs") });
  const tabs = model.components[0];
  const text = files["tabs/input.tsx"] as string;
  const slice = (range: { start: number; end: number }): string => text.slice(range.start, range.end);

  test("has no diagnostics, the id of input.tsx#Tabs and no ownership filter", () => {
    assert.deepEqual(diagnostics, []);
    assert.equal(tabs?.id, "dyur");
    assert.equal(tabs?.nested, false);
    assert.deepEqual(tabs?.captures, []);
  });

  test("two marked elements, both many, each reading the index i from data-i", () => {
    assert.deepEqual(
      tabs?.elements.map((e) => [e.marker, e.count, e.index, e.indexReads.map(slice), slice(e.opening).slice(0, 8)]),
      [
        [0, "many", "i", ["i", "i", "i"], "<button\n"],
        [1, "many", "i", ["i"], "<section"],
      ],
    );
  });

  test("an ARIA property, a reflected tabIndex and hidden, and one delegated click handler", () => {
    assert.deepEqual(
      tabs?.bindings.map((b) => [b.element, b.target, b.shape, b.mask]),
      [
        [0, { kind: "aria", property: "ariaSelected" }, "boolean", 1],
        [0, { kind: "property", name: "tabIndex" }, "number", 1],
        [1, { kind: "property", name: "hidden" }, "boolean", 1],
      ],
    );
    assert.deepEqual(tabs?.handlers.map((h) => [h.element, h.event, h.delegated, h.assignsMask]), [[0, "click", true, 1]]);
  });

  test("costs two batched requests and thirteen that prime its types", () => {
    assert.equal(requestsFor("tabs"), 15);
  });
});

describe("iteration captures", () => {
  test("each marked element in a loop has its own slots, in source order, with the shapes that pick the data-v form", () => {
    const text = files["captures/input.tsx"] as string;
    const { model, diagnostics } = analyse({ ...inputOf("captures/input.tsx", true), srcDir: join(root, "captures") });
    assert.deepEqual(diagnostics, []);
    const slice = (range: { start: number; end: number }): string => text.slice(range.start, range.end);
    const [component] = model.components;
    assert.deepEqual(
      component?.captures.filter((c) => c.scope === "iteration").map((c) => [c.element, c.slot, slice(c.expression), c.shape]),
      [
        [5, 0, "item.label", "string"],
        [6, 0, "item.count", "number"],
        [7, 0, "item.label", "string"],
        [7, 1, "item.count", "number"],
      ],
    );
    assert.deepEqual(component?.elements.map((e) => [e.marker, e.count, e.index]).filter(([, count]) => count === "many"), [
      [4, "many", undefined],
      [5, "many", undefined],
      [6, "many", undefined],
      [7, "many", "i"],
    ]);
  });
});

describe("request B after a compiler restart", () => {
  test("analyse asks for the types again and repeats step 11 once", () => {
    let generation = 0;
    let typeCalls = 0;
    let failed = false;
    const restarting = {
      ...session,
      generation: () => generation,
      types(nodes: Parameters<typeof session.types>[0]) {
        typeCalls += 1;
        return session.types(nodes);
      },
      properties(type: Parameters<typeof session.properties>[0]) {
        if (!failed) {
          failed = true;
          generation += 1;
          throw new Error("The compiler restarted; ask for the types again.");
        }
        return session.properties(type);
      },
    };
    const { model, diagnostics } = analyse({
      ...inputOf("tabs/input.tsx", true),
      srcDir: join(root, "tabs"),
      session: restarting,
      queries: createQueries(restarting),
    });
    assert.deepEqual(diagnostics, []);
    assert.equal(typeCalls, 2);
    assert.equal(model.components[0]?.bindings.length, 3);
  });
});

describe("state bits, capture slots and module-scope reach", () => {
  test("three state variables take bits 0, 1 and 2 in declaration order", () => {
    const [component] = analyse(inputOf("model/bits.tsx")).model.components;
    assert.deepEqual(component?.states.map((s) => [s.name, s.bit, s.capture]), [
      ["a", 0, undefined],
      ["b", 1, undefined],
      ["c", 2, undefined],
    ]);
  });

  test("a capture is the longest chain of plain reads, stopping before a call; a bare read takes the whole value", () => {
    const text = files["model/captures.tsx"] as string;
    const { model, diagnostics } = analyse(inputOf("model/captures.tsx"));
    assert.deepEqual(diagnostics, []);
    const [component] = model.components;
    const slice = (range: { start: number; end: number }): string => text.slice(range.start, range.end);
    assert.deepEqual(
      component?.captures.map((c) => [c.slot, slice(c.expression), c.reads.map(slice)]),
      [
        [0, "user.name", []],
        [1, "p.name.length", ["p.name.length"]],
        [2, "user.address.city", ["user.address.city"]],
        [3, "user.name", ["user.name"]],
        [4, "items", ["items"]],
        [5, "whole", ["whole", "whole"]],
      ],
    );
    assert.deepEqual(component?.states.map((s) => [s.name, s.capture]), [
      ["n", 0],
      ["m", undefined],
    ]);
  });

  test("only the module-scope declarations client code reaches are kept, and never a bare statement", () => {
    const text = files["model/reach.tsx"] as string;
    const { model } = analyse(inputOf("model/reach.tsx"));
    assert.deepEqual(
      model.clientScope.map((range) => text.slice(range.start, range.end)),
      ['const labels = ["a", "b"];'],
    );
    assert.deepEqual(model.clientImports, []);
  });
});

describe("the flush plan of fixtures/derived", () => {
  const text = files["derived/input.tsx"] as string;
  const slice = (range: { start: number; end: number }): string => text.slice(range.start, range.end);
  const { model, diagnostics } = analyse({ ...inputOf("derived/input.tsx", true), srcDir: join(root, "derived") });
  const derived = model.components[0];

  test("three state variables give each binding the mask of what it reads, through derived constants and a client function", () => {
    assert.deepEqual(diagnostics, []);
    assert.deepEqual(
      derived?.bindings.map((b) => [slice(b.expression), b.mask]),
      [
        ["sum", 3],
        // biome-ignore lint/suspicious/noTemplateCurlyInString: the expected text is source code that holds a template literal
        ["`${sum} ${c}`", 7],
        ["left", 1],
        ["first", 4],
        ["size", 4],
        ["shout()", 4],
      ],
    );
  });

  test("adjacent bindings with the same mask share one block, in document order", () => {
    assert.deepEqual(derived?.flush.blocks, [
      { mask: 3, bindings: [0] },
      { mask: 7, bindings: [1] },
      { mask: 1, bindings: [2] },
      { mask: 4, bindings: [3, 4, 5] },
    ]);
  });

  test("a derived constant read once in a binding is inlined; one read more often, or never, is not", () => {
    assert.deepEqual(
      derived?.derived.map((d) => [d.names.join(","), d.mask, d.reads.length, d.inlined]),
      [
        ["sum", 3, 3, false],
        ["left", 1, 1, true],
        ["unused", 2, 0, false],
        ["first,size", 4, 2, false],
      ],
    );
  });

  test("each state assignment in client code carries the bits it sets", () => {
    assert.deepEqual(
      derived?.assignments.map((a) => [slice(a.range), a.mask]),
      [
        ["a += 1", 1],
        ["b += 1", 2],
        // biome-ignore lint/suspicious/noTemplateCurlyInString: the expected text is source code that holds a template literal
        ["c = `${c}${sum}`", 4],
      ],
    );
  });

  test("a component whose bindings all read one mask has one block with no mask", () => {
    const [counter] = analyse({ ...inputOf("counter/input.tsx", true), srcDir: join(root, "counter") }).model.components;
    assert.deepEqual(counter?.flush, { blocks: [{ mask: undefined, bindings: [0] }], reentrant: false });
  });
});

describe("ids after a collision", () => {
  const entry = (key: string, name: string) => ({ key, id: idOf(key, 4), name, file: `${name}.tsx` });

  test("the colliding pair takes five letters and every other component keeps its four", () => {
    const ids = longerIds([
      entry("components/c1000.tsx#C1000", "C1000"),
      entry("components/c1583.tsx#C1583", "C1583"),
      entry("components/counter.tsx#Counter", "Counter"),
    ]);
    assert.deepEqual([...ids], [
      ["components/c1000.tsx#C1000", "nzprg"],
      ["components/c1583.tsx#C1583", "nzprc"],
    ]);
  });

  test("a form that is still equal at five letters takes seven, since nobody can rename it", () => {
    const [one, other] = [2070, 2963].map((part) => idKey({ file: "item.tsx", root: "/", srcDir: "/" }, { name: `Item$$${part}`, exportName: undefined, variant: `[0,false,["Tag","part${part}.tsx#Part"]]` })) as [string, string];
    const ids = longerIds([{ ...entry(one, "Item$$2070"), id: "abcd" }, { ...entry(other, "Item$$2963"), id: "abcd" }]);
    assert.deepEqual([...ids], [[one, "cdqdpyj"], [other, "cdqdpkt"]]);
  });

  test("two keys forced equal stop with an error that names both components", () => {
    assert.throws(() => longerIds([entry("same.tsx#A", "A"), entry("same.tsx#A", "B")]), {
      message: `The components A in A.tsx and B in B.tsx have the same id, ${idOf("same.tsx#A", 5)}, even at five letters. Rename one of them.`,
    });
  });
});

describe("review fixes", () => {
  const modelOf = (name: string) => {
    const file = `review/${name}.tsx`;
    const text = files[file] as string;
    const analysis = analyse(inputOf(file));
    const box = analysis.model.components.find((c) => c.name === "Box");
    return { ...analysis, box, slice: (range: { start: number; end: number }) => text.slice(range.start, range.end) };
  };

  test("a shorthand property in client code reads the name it holds", () => {
    const capture = modelOf("shorthandCapture");
    assert.deepEqual(capture.diagnostics, []);
    assert.deepEqual(capture.box?.captures.map((c) => capture.slice(c.expression)), ["step"]);

    const assign = modelOf("shorthandAssign");
    assert.deepEqual(assign.diagnostics, []);
    assert.deepEqual(assign.box?.assignments.map((a) => assign.slice(a.range)), ["{ n } = { n: 2 }"]);
    assert.deepEqual(assign.box?.handlers.map((h) => h.assignsMask), [1]);

    const binding = modelOf("shorthandBinding");
    assert.deepEqual(binding.box?.bindings.map((b) => [binding.slice(b.expression), b.mask]), [["JSON.stringify({ n })", 1]]);

    const reach = modelOf("shorthandReach");
    assert.deepEqual(reach.diagnostics, []);
    assert.deepEqual(reach.model.clientScope.map(reach.slice), ["function load() {\n  return 1;\n}", "const wrap = { load };"]);
  });

  test("!, as and satisfies around a state name still assign it", () => {
    for (const [name, written] of [
      ["nonNullAssign", "n! += 1"],
      ["asIncrement", "(n as number)++"],
      ["satisfiesAssign", "(n satisfies number) = 2"],
    ] as const) {
      const { box, slice } = modelOf(name);
      assert.deepEqual(box?.assignments.map((a) => slice(a.range)), [written], name);
      assert.deepEqual(box?.handlers.map((h) => h.assignsMask), [1], name);
    }
  });

  escapes.forEach(([name, , delegated], index) => {
    test(`${name} ${delegated ? "keeps the handler delegated" : "makes the handler direct"}`, () => {
      const { box, diagnostics } = modelOf(`escape-${index}`);
      assert.deepEqual(diagnostics, []);
      assert.deepEqual(box?.handlers.map((h) => h.delegated), [delegated, true]);
    });
  });

  for (const [event, tag] of unbubbled) {
    test(`two elements with ${event} each get a listener of their own`, () => {
      const { box, diagnostics } = modelOf(`unbubbled-${event}`);
      assert.deepEqual(diagnostics, []);
      assert.deepEqual(box?.handlers.map((h) => h.delegated), [false, false], tag);
    });
  }

  passives.forEach(([name, , passive, direct], index) => {
    test(`${name} ${passive ? "gets a passive listener" : "gets a listener that is not passive"}`, () => {
      const { box, diagnostics } = modelOf(`passive-${index}`);
      assert.deepEqual(diagnostics, []);
      assert.deepEqual(box?.handlers.map((h) => [h.event, h.passive, h.delegated]), [["wheel", passive, !direct], ["wheel", true, true], ["click", false, false]]);
    });
  });

  test("a handler has the test for its event having fired only on the elements of SPEC 9.2", () => {
    const { box, diagnostics } = modelOf("fired");
    assert.deepEqual(diagnostics, []);
    const loaded = ["complete", "naturalWidth > 0"];
    assert.deepEqual(box?.handlers.map((h) => [h.event, h.fired]), [
      ["load", loaded],
      ["error", ["complete", "naturalWidth === 0"]],
      ["load", loaded],
      ["abort", undefined],
      ["loadedmetadata", ["readyState >= 1"]],
      ["loadeddata", ["readyState >= 2"]],
      ["canplay", ["readyState >= 3"]],
      ["play", undefined],
      ["load", undefined],
    ]);
  });

  test("a props type the walk cannot look inside may hold Html, so the ownership filter is on", () => {
    assert.equal(modelOf("intersection").box?.nested, false);
    assert.equal(modelOf("typeParameter").box?.nested, true);
  });

  test("a derived constant read once on a many element with loop locals is not inlined", () => {
    const { box, diagnostics } = modelOf("loopDerived");
    assert.deepEqual(diagnostics, []);
    assert.deepEqual(box?.derived.map((d) => [d.names.join(), d.reads.length, d.inlined]), [["big", 1, false]]);
  });

  test("SS1102 below the state name gives the generic assignment as its fix", () => {
    const { diagnostics } = modelOf("deepPush");
    assert.deepEqual(diagnostics.map((d) => [d.code, d.fix]), [["SS1102", "data = <a new value>;"]]);
  });

  test("SS1132 for process.env used whole names process.env itself", () => {
    const { diagnostics } = modelOf("wholeEnv");
    assert.deepEqual(diagnostics.map((d) => d.code), ["SS1132"]);
    assert.match(diagnostics[0]?.message ?? "", /comes from `process\.env`\./);
  });

  reviewCompiled.forEach(([name], index) => {
    test(`compiles ${name}`, () => {
      const analysis = analyse(inputOf(`review/compiled-${index}.tsx`));
      assert.deepEqual(analysis.diagnostics, []);
    });
  });

  for (const [name, , code, marker] of reviewCoded) {
    test(`${name} is ${code} at its read`, () => {
      const file = `review/coded-${name}.tsx`;
      const { diagnostics } = analyse(inputOf(file));
      assert.deepEqual(diagnostics.map((d) => d.code), [code]);
      assert.equal(diagnostics[0]?.start, (files[file] as string).indexOf(marker));
    });
  }
});

describe("the owner decisions of 2026-11-23", () => {
  for (const [name, , marker, what, milestone] of decisionRefusals) {
    test(`refuses ${name}`, () => {
      const file = `decisions/${name}.tsx`;
      const ending = endings[milestone];
      assert.throws(() => refuse(inputOf(file)), { message: `${at(file, marker)}: ${what} ${ending}` });
    });
  }

  wrapperKept.forEach(([name, , wrapper], index) => {
    test(`compiles ${name}, ${wrapper ? "with" : "without"} the wrapper`, () => {
      const { model, diagnostics } = analyse(inputOf(`decisions/wrapper-kept-${index}.tsx`));
      assert.deepEqual(diagnostics, []);
      assert.deepEqual(model.components[0]?.elements.map((e) => e.wrapper), [wrapper]);
    });
  });

  urlBindings.forEach(([name, , , attribute, media, shape], index) => {
    test(`compiles a URL attribute bound to state: ${name}`, () => {
      const { model, diagnostics } = analyse(inputOf(`decisions/url-${index}.tsx`));
      assert.deepEqual(diagnostics, []);
      assert.deepEqual(model.components[0]?.bindings.map((b) => [b.target, b.shape]), [[{ kind: "url", name: attribute, media }, shape]]);
    });
  });

  test("data on an element other than object is an ordinary attribute binding", () => {
    const { model, diagnostics } = analyse(inputOf("decisions/div-data.tsx"));
    assert.deepEqual(diagnostics, []);
    assert.deepEqual(model.components[0]?.bindings.map((b) => b.target), [{ kind: "attribute", name: "data" }]);
  });

  test("the client variant keeps only inert exported declarations and what they read, and leaves out re-exports", () => {
    const text = files["decisions/exports.tsx"] as string;
    const slice = (range: { start: number; end: number }): string => text.slice(range.start, range.end);
    const { model, diagnostics } = analyse(inputOf("decisions/exports.tsx"));
    assert.deepEqual(diagnostics, []);
    assert.deepEqual(model.clientImports, []);
    assert.deepEqual(model.clientScope.map(slice), [
      "const base = 2;",
      "export const STEP = base + 3;",
      'export const PAIR = [1, { a: "b" }];',
      "function inner(n: number) {\n  return n + base;\n}",
      "export function clamp(n: number) {\n  return Math.max(0, inner(n));\n}",
      "export function twice(n: number) {\n  return n * STEP;\n}",
      "export class Tally {}",
      "function hidden() {\n  return base;\n}",
    ]);
    assert.deepEqual(model.clientExports.map((list) => list.map(slice)), [["hidden as shown"]]);
  });
});

describe("the final review of Milestone 1", () => {
  const modelOf = (name: string, pageModule = false) => {
    const file = `final/${name}.tsx`;
    const text = files[file] as string;
    const analysis = analyse(inputOf(file, pageModule));
    const box = analysis.model.components.find((c) => c.name === "Box");
    return { ...analysis, box, text, slice: (range: { start: number; end: number }) => text.slice(range.start, range.end) };
  };

  test("a text wrapper inside a loop is the marked element its reads of the index and its captures belong to", () => {
    const { box, diagnostics, slice } = modelOf("loopWrapper");
    assert.deepEqual(diagnostics, []);
    assert.deepEqual(
      box?.elements.map((e) => [e.marker, e.wrapper, e.count, e.index ?? null, e.indexReads.length]),
      [
        [0, false, "many", "i", 1],
        [1, true, "many", "i", 1],
        [2, true, "many", null, 0],
      ],
    );
    assert.deepEqual(
      box?.captures.map((c) => [c.scope, c.element, slice(c.expression)]),
      [["iteration", 2, "item.id.length"]],
    );
    assert.deepEqual(box?.bindings.map((b) => b.element), [1, 2]);
  });

  test("$state and $derived inside no component function are SS1100", () => {
    const { diagnostics, text } = modelOf("outsideState", true);
    assert.deepEqual(
      diagnostics.map((d) => [d.code, text.slice(d.start, d.end)]),
      [
        ["SS1100", "$state(1)"],
        ["SS1100", "$state(2)"],
        ["SS1100", "$derived(2)"],
      ],
    );
  });

  test("an on* attribute on a host element inside no component function is refused", () => {
    for (const name of ["outsideHandler", "outsideHandlerScope"]) {
      const file = `final/${name}.tsx`;
      assert.throws(() => refuse(inputOf(file, true)), {
        message: `${at(file, "onClick")}: An \`onClick\` handler outside a component function ${endings.none}`,
      });
    }
  });

  test("a client function named as a value in server code is refused, and a server function is not", () => {
    const file = "final/serverValue.tsx";
    assert.throws(() => refuse(inputOf(file)), {
      message: `${at(file, "inc);")}: A client function named as a value in code the build evaluates is not supported.`,
    });
    assert.deepEqual(modelOf("serverFunctionValue").diagnostics, []);
  });

  test("a client function passed to a component whose props are not followed is refused", () => {
    assert.throws(() => refuse(inputOf("final/componentValue.tsx")), /A handler passed as `onPick` to `<Card>`, whose use of it the compiler cannot follow, is not supported\.$/);
  });

  test("only the style entries that became bindings are client code, so only their reads are captured", () => {
    const { box, diagnostics, slice } = modelOf("styleEntries");
    assert.deepEqual(diagnostics, []);
    assert.deepEqual(box?.bindings.map((b) => slice(b.expression)), ['pct + "%"']);
    assert.deepEqual(box?.captures, []);
  });

  test("a handler is refused the same way in a module with no other client code", () => {
    assert.throws(() => refuse(inputOf("final/staticPassed.tsx", true)), /A handler passed as `onClick` to `<Button>`, whose use of it the compiler cannot follow/);
  });
});

describe("the code review of PR 4", () => {
  for (const [name, , marker, what, milestone] of prReviewRefusals) {
    test(`refuses ${name}`, () => {
      const file = `pr4/refuse-${name}.tsx`;
      const ending = endings[milestone];
      assert.throws(() => refuse(inputOf(file)), { message: `${at(file, marker)}: ${what} ${ending}` });
    });
  }

  prReviewCompiled.forEach(([name], index) => {
    test(`compiles ${name}`, () => {
      const analysis = analyse(inputOf(`pr4/compiled-${index}.tsx`));
      assert.deepEqual(analysis.diagnostics, []);
      assert.equal(analysis.model.components.find((c) => c.name === "Box")?.live, true);
    });
  });
});

describe("process under the tsconfig of SPEC 5.2, with no Node types loaded", () => {
  const sources: Record<string, string> = {
    "handler.tsx": box(["let n = $state(\"\");", 'return <button onClick={() => (n = process.env.X ?? "")}>{n}</button>;']),
    "scope.tsx": box(["let n = $state(\"\");", "return <button onClick={() => (n = KEY)}>{n}</button>;"], "", ['const KEY = process.env.API_KEY ?? "";', ""]),
    "local.tsx": box(["let n = $state(0);", "return <button onClick={() => (n = process.length)}>{n}</button>;"], "", ['const process = "abc";', ""]),
  };
  const site = writeSite("analyse-no-node", {
    ...sources,
    "tsconfig.json": JSON.stringify({
      compilerOptions: { jsx: "preserve", jsxImportSource: "statosphere", types: ["statosphere"], module: "esnext", moduleResolution: "bundler", strict: true },
      include: ["*.tsx"],
    }),
  });
  const plain = openSession(join(site, "tsconfig.json"));
  const plainQueries = createQueries(plain);
  after(() => plain.close());
  const run = (file: string) =>
    analyse({ file, root: site, srcDir: site, tree: plain.tree(join(site, file)), session: plain, queries: plainQueries, pageModule: false });

  test("a handler that reads process.env.X is SS1134 at process", () => {
    const { diagnostics } = run("handler.tsx");
    assert.deepEqual(diagnostics.map((d) => d.code), ["SS1134"]);
    assert.equal(diagnostics[0]?.start, (sources["handler.tsx"] as string).indexOf("process"));
  });

  test("a module-scope value that reads process, read by a handler, is SS1134 at the read", () => {
    const { diagnostics } = run("scope.tsx");
    assert.deepEqual(diagnostics.map((d) => d.code), ["SS1134"]);
    assert.equal(diagnostics[0]?.start, (sources["scope.tsx"] as string).indexOf("KEY)"));
  });

  test("a name process declared in the module's own file is not Node", () => {
    assert.deepEqual(run("local.tsx").diagnostics, []);
  });
});

describe("tags held in a variable", () => {
  for (const [name, , , , expected] of refusedTags) {
    test(`SS1013: ${name}`, () => {
      const { diagnostics } = analyse(inputOf(`tags/${name}.tsx`));
      assert.deepEqual(diagnostics.map((d) => d.code), ["SS1013"]);
      const [found] = diagnostics;
      assert.ok(found?.message.includes(expected), found?.message);
      assert.equal(files[`tags/${name}.tsx`]?.slice(found?.start, found?.end), "Tag");
    });
  }

  for (const [name] of acceptedTags) {
    test(`accepted: ${name}`, () => assert.deepEqual(analyse(inputOf(`tags/${name}.tsx`)).diagnostics, []));
  }

  for (const [name, parameters, as, expected] of generics) {
    test(`<${parameters}> with a tag of type ${as} is judged by the constraint`, () => {
      const { model, diagnostics } = analyse(inputOf(`generic/${name}.tsx`));
      assert.deepEqual(diagnostics.map((d) => d.code), expected === "SS1013" ? ["SS1013"] : []);
      if (expected !== "SS1013") assert.deepEqual(model.tags.map((tag) => tag.names), [expected]);
    });
  }

  test("the constraints of a module are asked for in one request, and only when a tag has a type parameter", () => {
    const asked = (file: string): number[] => {
      const sizes: number[] = [];
      const counting = {
        ...session,
        constraints(types: Parameters<typeof session.constraints>[0]) {
          if (types.length > 0) sizes.push(types.length);
          return session.constraints(types);
        },
      };
      analyse({ ...inputOf(file), session: counting, queries: createQueries(counting) });
      return sizes;
    };
    assert.deepEqual(asked("generic/two.tsx"), [2]);
    assert.deepEqual(asked("tags/live.tsx"), []);
  });

  test("<html>, <head> and <body> disagree with other names in the root layout only", () => {
    const input = inputOf("tags/style-names.tsx");
    assert.deepEqual(analyse({ ...input, rootLayout: true }).diagnostics, []);
    assert.deepEqual(analyse(inputOf("tags/layout.tsx")).diagnostics, []);
    const { diagnostics } = analyse({ ...inputOf("tags/layout.tsx"), rootLayout: true });
    assert.deepEqual(diagnostics.map((d) => d.code), ["SS1013"]);
  });

  test("a tag that is state or a derived constant is SS1104, one declared from state SS1105, and one inside an expression a named refusal", () => {
    assert.deepEqual(analyse(inputOf("tags/state.tsx")).diagnostics.map((d) => d.code), ["SS1104"]);
    assert.deepEqual(analyse(inputOf("tags/derived.tsx")).diagnostics.map((d) => d.code), ["SS1104"]);
    assert.deepEqual(analyse(inputOf("tags/plain.tsx")).diagnostics.map((d) => d.code), ["SS1105"]);
    assert.throws(() => refuse(inputOf("tags/state-in-expression.tsx")), /A JSX expression that reads state and holds JSX/);
  });

  test("the names are sorted, and a component has none", () => {
    assert.deepEqual(analyse(inputOf("tags/live.tsx")).model.tags.map((tag) => tag.names), [["ol", "ul"]]);
    assert.deepEqual(analyse(inputOf("tags/compound.tsx")).model.tags.map((tag) => tag.names), [undefined]);
  });

  test("it is the root of a live component, with its own bindings and handlers", () => {
    const { model, diagnostics } = analyse(inputOf("tags/live.tsx"));
    assert.deepEqual(diagnostics, []);
    const [box] = model.components;
    assert.equal(box?.live, true);
    assert.equal(box?.nested, false);
    assert.equal(box?.rootHtml, true);
    assert.deepEqual(box?.bindings.map((b) => [b.element, b.target.kind]), [[-1, "style"], [0, "property"], [0, "text"]]);
    assert.deepEqual(box?.handlers.map((h) => h.element), [-1, 0]);
  });

  test("a reflected property is used only when every name has it", () => {
    const [box] = analyse(inputOf("tags/reflected.tsx")).model.components;
    assert.deepEqual(box?.bindings.map((b) => b.target), [{ kind: "boolean", name: "disabled" }]);
  });

  test("a spread and a reserved attribute on it follow the rules of a host element", () => {
    assert.deepEqual(analyse(inputOf("tags/spread.tsx")).diagnostics, []);
    assert.deepEqual(analyse(inputOf("tags/spread-names.tsx")).diagnostics.map((d) => d.code), ["SS1013"]);
    assert.deepEqual(analyse(inputOf("tags/reserved.tsx")).diagnostics.map((d) => d.code), ["SS1012"]);
  });
});

describe("the names in `style`", () => {
  const fixes = (name: string): string[] => analyse(inputOf(`names/${name}.tsx`)).diagnostics.map(({ code, fix }) => `${code} ${/^Write `"(.*?)"`/.exec(fix ?? "")?.[1]}`);
  test("one in camel case is refused in a static component too, and the fix has the name of CSS", () => {
    assert.deepEqual(
      fixes("camel"),
      ["background-color", "-webkit-line-clamp", "-webkit-line-clamp", "-moz-appearance", "-ms-transform", "float", "font-size", "background-image", "line-height"].map((name) => `SS1900 ${name}`),
    );
  });
  test("a name of CSS and a custom property are kept", () => assert.deepEqual(fixes("css"), []));
});

describe("one type request per module", () => {
  const typeCalls = (input: AnalyseInput): number => {
    let calls = 0;
    const counting = {
      ...session,
      types(nodes: Parameters<typeof session.types>[0]) {
        calls += 1;
        return session.types(nodes);
      },
    };
    analyse({ ...input, session: counting, queries: createQueries(counting) });
    return calls;
  };

  test("no request for a static module with no tag held in a variable", () => {
    assert.equal(typeCalls(inputOf("found/static.tsx")), 0);
  });

  for (const file of ["tags/object-alone.tsx", "tags/live.tsx", "tags/reflected.tsx", "tags/option-alone.tsx", "refuse/component-spread.tsx"]) {
    test(`one request for ${file}`, () => assert.equal(typeCalls(inputOf(file)), 1));
  }

  for (const name of readdirSync(join(repoRoot, "fixtures")).filter((folder) => folder !== "diagnostics").sort()) {
    test(`at most one request for fixtures/${name}`, () => {
      assert.ok(typeCalls({ ...inputOf(`all/${name}/input.tsx`, true), followed: followed.get(join(root, `all/${name}/input.tsx`)), places: places.get(join(root, `all/${name}/input.tsx`)) }) <= 1);
    });
  }
});

describe("refs, effects, `$client` and runs", () => {
  const boxOf = (name: string) => {
    const file = `lifecycle/${name}.tsx`;
    const { model, diagnostics } = analyse(inputOf(file));
    const component = model.components.find((c) => c.name === "Box");
    assert.ok(component);
    return { component, diagnostics, slice: (range: { start: number; end: number }) => (files[file] as string).slice(range.start, range.end) };
  };

  for (const [name, , marker, what] of lifecycleRefusals) {
    test(`refuses ${name}`, () => {
      const file = `lifecycle/refuse-${name}.tsx`;
      assert.throws(() => refuse(inputOf(file)), { message: `${at(file, marker)}: ${what} ${endings.none}` });
    });
  }

  test("`$effect` and `$client` make a component live, and `$ref` does not", () => {
    assert.deepEqual(
      ["effect", "client", "client-async", "ref"].map((name) => boxOf(name).component.live),
      [true, true, true, false],
    );
  });

  test("an effect depends on the state its body reads, through derived constants, client functions and nested functions", () => {
    const { component } = boxOf("masks");
    assert.deepEqual(component.effects.map((e) => [e.mask, e.assigns, e.calls, e.cleanup]), [
      [1, 0, true, "maybe"],
      [2, 0, true, "function"],
      [4, 0, true, "none"],
      [1, 4, false, "none"],
      [0, 0, false, "none"],
    ]);
  });

  test("a value returned from a `$client` body itself, or a function as its expression, is SS1150 at the statement or the function", () => {
    const { diagnostics, slice } = boxOf("client-returns");
    assert.deepEqual(diagnostics.map((d) => [d.code, slice(d), d.fix]), [
      ["SS1150", "return () => {\n  stop();\n};", "Delete `return () => { … };`."],
      ["SS1150", "return 1;", "Delete `return 1;`, or write `return;` where the body has to end early."],
      ["SS1150", "() => close()", "Give `$client` the function that does the work: `$client(() => close())`."],
      ["SS1150", "return init();", "Keep the expression as a statement of its own and return after it: `{ init(); return; }`."],
      ["SS1150", "return (void init());", "Keep the expression as a statement of its own and return after it: `init(); return;`."],
      ["SS1150", "return void 0;", "Delete `return void 0;`, or write `return;` where the body has to end early."],
      ["SS1150", "return { a: init() };", "Keep the expression as a statement of its own and return after it: `({ a: init() }); return;`."],
      ["SS1150", "() => close()", "Give `$client` the function that does the work: `$client(() => close())`."],
      ["SS1150", "() => close()", "Give `$client` the function that does the work: `$client(() => close())`."],
      ["SS1150", "return (() => close()) as never;", "Delete `return (() => close()) as never;`."],
    ]);
  });

  test("only a ref client code reads marks its element, and the root is -1", () => {
    const { component, slice } = boxOf("refs");
    assert.deepEqual(component.refs.map((r) => [r.name, r.all, r.elements, r.reads.map(({ range, shorthand }) => [slice(range), shorthand])]), [
      ["root", false, [-1], [["root", false]]],
      ["one", false, [0], [["one", true]]],
      ["many", true, [1, 2], [["many", false]]],
      ["unread", false, [], []],
    ]);
    assert.equal(component.elements.length, 3);
  });

  test("a ref on two elements is SS1110 at the second", () => {
    const { diagnostics } = boxOf("ref-twice");
    assert.deepEqual(diagnostics.map((d) => [d.code, d.start]), [["SS1110", (files["lifecycle/ref-twice.tsx"] as string).lastIndexOf("ref=")]]);
  });

  test("a ref read by the build is SS1111, in a static component and through a client function the build calls", () => {
    assert.deepEqual(boxOf("ref-static-read").diagnostics.map((d) => d.code), ["SS1111"]);
    const { diagnostics } = boxOf("ref-called");
    assert.deepEqual(diagnostics.map((d) => [d.code, d.start]), [["SS1111", (files["lifecycle/ref-called.tsx"] as string).indexOf("wide();\n")]]);
    assert.deepEqual(boxOf("ref-named").diagnostics.map((d) => [d.code, d.start]), [["SS1111", (files["lifecycle/ref-named.tsx"] as string).indexOf("all();\n")]]);
  });

  test("client code that reads module-scope JSX is SS1134", () => {
    const { diagnostics } = boxOf("jsx");
    assert.deepEqual(diagnostics.map((d) => d.code), ["SS1134"]);
    assert.match(diagnostics[0]?.message ?? "", /`icon`, a module-scope declaration that holds JSX/);
    assert.match(diagnostics[0]?.fix ?? "", /client code cannot create HTML/);
  });
});

describe("branches", () => {
  const boxOf = (name: string) => {
    const { model, diagnostics } = analyse(inputOf(`branches/${name}.tsx`));
    assert.deepEqual(diagnostics, []);
    const component = model.components.find((c) => c.name === "Box");
    assert.ok(component);
    return component;
  };

  for (const [name, , marker, what] of branchRefusals) {
    test(`refuses ${name}`, () => {
      const file = `branches/refuse-${name}.tsx`;
      assert.throws(() => refuse(inputOf(file)), { message: `${at(file, marker)}: ${what} ${endings.none}` });
    });
  }

  knownCases.forEach(([child, state, constant], index) => {
    test(`the case of ${child} with ${state} is ${constant}`, () => {
      assert.deepEqual(boxOf(`known-${index}`).conditionals.map((c) => c.constant), [constant]);
    });
  });

  test("a branch records its sides, its mask, the side around it and how many copies there are", () => {
    const { conditionals, elements, refs } = boxOf("nested");
    assert.deepEqual(
      conditionals.map((c) => [c.sides.map((side) => [side.marker, side.component]), c.mask, c.scope, c.each, c.constant]),
      [
        [[[0, undefined]], 1, undefined, "one", 0],
        [[[1, undefined], [2, "Card"]], 2, 0, "one", 1],
        [[[4, undefined]], 4, undefined, "many", undefined],
      ],
    );
    assert.deepEqual(elements.map((e) => [e.marker, e.scope, e.each, e.count]), [
      [0, undefined, "one", "one"],
      [1, 0, "one", "one"],
      [2, 0, "one", "one"],
      [3, 0, "one", "one"],
      [4, undefined, "many", "many"],
      [5, undefined, "one", "one"],
    ]);
    assert.deepEqual(refs.map((ref) => ref.elements), [[3]]);
  });

  test("a conditional that is the whole body of a `.map()` callback is a branch with one copy for each row", () => {
    const { conditionals, elements, captures } = boxOf("map-body");
    const text = files["branches/map-body.tsx"] as string;
    assert.deepEqual(
      conditionals.map((c) => [text.slice(c.site.start, c.site.end), c.sides.map((side) => side.marker), c.mask, c.scope, c.each, c.constant]),
      [
        ["(n === x ? <li>{n}</li> : <li title={String(i)}>no</li>)", [0, 1], 1, undefined, "many", undefined],
        ["n > 0 && (n > x.length ? <li>a</li> : <li>b</li>)", [2, 3], 1, undefined, "many", -1],
        ["n === x && <li>c</li>", [4], 1, undefined, "many", undefined],
        ["n > x && <li>d</li>", [5], 1, undefined, "many", undefined],
      ],
    );
    assert.deepEqual(elements.map((e) => [e.marker, e.count]), [0, 1, 2, 3, 4, 5].map((marker) => [marker, "many"]));
    assert.deepEqual(captures.map((c) => [c.scope, c.element]), [["iteration", 0], ["iteration", 2], ["iteration", 4], ["iteration", 5]]);
  });

  test("the flush plan keeps document order and puts what a side holds inside its block", () => {
    const { flush } = boxOf("nested");
    assert.equal(flush.reentrant, true);
    assert.deepEqual(flush.blocks, [
      {
        mask: 1,
        conditional: 0,
        sides: [
          [
            { mask: 4, bindings: [0] },
            { mask: 2, conditional: 1, sides: [[{ mask: 4, bindings: [1] }], []] },
          ],
        ],
      },
      { mask: 4, conditional: 2, sides: [[{ mask: undefined, bindings: [2] }]] },
      { mask: 4, bindings: [3] },
    ]);
  });

  reentrantCases.forEach(([name, , expected], index) => {
    test(`the flush ${expected ? "is" : "is not"} guarded with ${name}`, () => {
      assert.equal(boxOf(`reentrant-${index}`).flush.reentrant, expected);
    });
  });

  test("a side whose bindings read what its condition reads needs no mask", () => {
    assert.deepEqual(boxOf("uniform").flush, {
      blocks: [
        { mask: undefined, conditional: 0, sides: [[{ mask: undefined, bindings: [0] }]] },
        { mask: undefined, bindings: [1] },
      ],
      reentrant: false,
    });
  });
});
