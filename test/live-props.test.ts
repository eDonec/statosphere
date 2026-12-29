import assert from "node:assert/strict";
import { after, describe, test } from "node:test";
import { build } from "../src/build/index.ts";
import { refusedBuild } from "./helpers/refusal.ts";
import { openEmitter } from "./helpers/emit.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const none = "is not supported.";
const user = (given = "n={count}", type = "number", start = "0"): string =>
  `export function User() {\n  let count = $state<${type}>(${start});\n  return <p><button onClick={() => (count = ${start})}>+</button><Child ${given} /></p>;\n}\n`;
const child = (parameter: string, body = "<b>{n}</b>", given?: string, type?: string, start?: string): string =>
  `export function Child(${parameter}) {\n  return ${body};\n}\n\n${user(given, type, start)}`;
const parent = (inside: string, before = ""): string =>
  `function Child({ n }: { n: number; load?: string }) {\n  return <b>{n}</b>;\n}\n\nexport function Box({ rest }: { rest: { n: number } }) {\n  let count = $state(0);\n  ${before}\n  return <p><button onClick={() => count++}>+</button>${inside}</p>;\n}\n`;

const refused: readonly (readonly [string, string, string])[] = [
  ["a default of the whole props", child("{ n }: { n: number } = { n: 1 }"), "A default for the whole props of a component with a live prop"],
  ["the rest of the props used whole", child("{ ...all }: { n: number }", "<b>{Object.keys(all).length + all.n}</b>"), "A use of `all` other than `all.name` and `{...all}` in a component with a live prop or a handler"],
  ["a pattern under a live prop", child("{ n: { a } }: { n: { a: string } }", "<b>{a}</b>", "n={count}", "{ a: string }", '{ a: "" }'), "A pattern in place of the name of the live prop `n`"],
  ["a computed default", child("{ n = Date.now() }: { n?: number }"), "A default of the live prop `n` that is not a literal"],
  ["the props object used whole", child("props: { n: number }", "<b>{Object.keys(props).length + props.n}</b>"), "A use of `props` other than `props.name` and `{...props}` in a component with a live prop or a handler"],
  ["a root chosen by one", child("{ n }: { n: number }", "n > 1 ? <b>{n}</b> : <i>{n}</i>"), "A root that `Child` chooses by `n`"],
  ["state in a `key` of a component", parent("<Child key={count} n={1} />"), "State read in the `key` attribute, which only the build evaluates,"],
  ["a tag in a variable", parent("<Any n={count} />", "const Any = [Child][0]!;"), "State passed to `<Any>`, a tag whose component the compiler cannot find,"],
  ["a spread beside a live value", parent("<Child {...rest} n={count} />"), "A spread beside a prop that follows state"],
];

const reported: readonly (readonly [string, string, string])[] = [
  ["a constant made from it with `let`", "export function Child({ n }: { n: number }) {\n  let twice = n * 2;\n  return <b>{twice}</b>;\n}\n", "SS1105"],
  ["a statement that reads it", "export function Child({ n }: { n: number }) {\n  console.log(n);\n  return <b>{n}</b>;\n}\n", "SS1104"],
  ["no host element at its root", "export function Child({ n }: { n: number }) {\n  return <><b>{n}</b></>;\n}\n", "SS1001"],
];

// What `Leaf` follows, for each way its parent can write `n`.
const leaf = "export function Leaf({ n }: { n: unknown }) {\n  return <b>{String(n)}</b>;\n}\n";
const shared = 'export const cart = $store({ size: 1 });\nexport const Size = $context.live<{ size: number }>();\nexport const Site = $context("here");\nexport const plain = { size: 1 };\n';
const from = 'import type { Children } from "statosphere";\nimport { cart, plain, Site, Size } from "./shared.ts";\nimport * as all from "./parts.ts";\nimport { Leaf } from "./parts.ts";\n';
const box = (inside: string, before = "", props = ""): string => `${from}function Wrap({ icon }: { icon: Children }) {\n  return <p>{icon}</p>;\n}\nexport function Box(${props}) {\n  let count = $state(0);\n  let rows = $state([{ id: 1 }]);\n  ${before}\n  return <div><button onClick={() => { count++; rows = []; }}>{count + rows.length}</button>${inside}</div>;\n}\n`;
const ways: readonly (readonly [string, string, boolean])[] = [
  ["state", box("<Leaf n={count} />"), true],
  ["an expression over state", box("<Leaf n={String(count + 1) + 1} />"), true],
  ["a derived constant", box("<Leaf n={twice} />", "const twice = $derived(count * 2);"), true],
  ["a derived constant of a derived constant", box("<Leaf n={more} />", "const twice = $derived(count * 2);\n  const more = $derived(twice + 1);"), true],
  ["a derived constant that also tells whether a handler is given", box("<Leaf n={shown} />", "const chosen = $derived(onPick ? count : rows.length);\n  const shown = $derived(chosen + 1);", "{ onPick }: { onPick?: () => void }").concat("export function User() {\n  let n = $state(0);\n  return <p><Box onPick={() => (n += 1)} />{n}</p>;\n}\n"), true],
  ["the result of a function that reads state", box("<Leaf n={read()} />", "const read = () => count;"), true],
  ["the result of a function declared below", box("<Leaf n={read()} />", "function read() { return more(); }\n  function more() { return count; }"), true],
  ["a member of a resource", box("<Leaf n={r.loading} />", 'const r = $resource(async () => count, { initial: 0 });'), true],
  ["a field of a store", box("<Leaf n={cart.size} />"), true],
  ["a field of a live context", box("<Leaf n={size.size} />", "const size = $use(Size);"), true],
  ["state inside a `.map()` over a build-time array", box("{[1, 2].map((i) => <Leaf n={i + count} />)}"), true],
  ["state in a row of a projection", box("<ul>{list.filter((i) => i > count).map((i) => <li key={i}><Leaf n={count} /></li>)}</ul>", "", "{ list }: { list: number[] }"), true],
  ["state in an element given to another prop", box("<Wrap icon={<Leaf n={count} />} />"), true],
  ["an element that reads state", box("<Leaf n={<i title={String(count)}>x</i>} />"), false],
  ["a value of the build", box("<Leaf n={3} />"), false],
  ["a build-time context", box("<Leaf n={site} />", "const site = $use(Site);"), false],
  ["a constant of another module", box("<Leaf n={plain.size} />"), false],
  ["a constant made from a prop nobody passes state to", box("<Leaf n={start} />", "const more = start + 1;", "{ start }: { start: number }"), false],
  ["a prop nobody passes state to", box("<Leaf n={start} />", "", "{ start }: { start: number }"), false],
  ["a parameter with the name of state", box("{[1, 2].map((count) => <Leaf n={count} />)}"), false],
  ["state in a row of a client list", box("<ul>{rows.map((row) => <li key={row.id}><Leaf n={row.id + count} /></li>)}</ul>"), false],
  ["state in a row of a derived client list", box("<ul>{shown.map((row) => <li key={row.id}><Leaf n={row.id + count} /></li>)}</ul>", "const shown = $derived(rows.filter((row) => row.id > 0));"), false],
];

const wayFiles = Object.fromEntries(
  ways.flatMap(([, source], index) => [
    [`ways/${index}/box.tsx`, source],
    [`ways/${index}/parts.ts`, 'export { Leaf } from "./leaf.tsx";\n'],
    [`ways/${index}/leaf.tsx`, leaf],
    [`ways/${index}/shared.ts`, shared],
  ]),
);

const emitter = openEmitter("live-props-unit", {
  ...Object.fromEntries(refused.map(([, source], index) => [`refused/${index}.tsx`, source])),
  ...Object.fromEntries(reported.map(([, source], index) => [`reported/${index}/child.tsx`, source])),
  ...Object.fromEntries(reported.map((_, index) => [`reported/${index}/user.tsx`, `import { Child } from "./child.tsx";\n${user()}`])),
  ...wayFiles,
  "text-type.tsx": child("{ on }: { on: boolean }", "<b>{on}</b>", "on={count > 0}"),
  "order.tsx": child('{ a, "b-c": b, d }: { a: number; "b-c": string; d: number }', "<b title={b}>{a + d}</b>", "b-c={String(count)} a={count} d={1}"),
  "two.tsx": `export function Child({ a, n = Date.now() }: { a: number; n?: number }) {\n  return <b>{a + n}</b>;\n}\n\n${user("a={count}")}${user("n={count} a={1}").replace("User", "Other")}`,
  "own.tsx": 'import { Child as Leaf } from "./chain/leaf.tsx";\nexport const own = $store({ n: 0 });\nexport function Box() {\n  return <div><Leaf n={own.n} /></div>;\n}\n',
  "unread.tsx": child("{ n }: { n: number; m: number }", "<b>{n}</b>", "m={count} n={count}"),
  "fallback.tsx": child('{ n = "a" }: { n?: string }', "<b>{n}</b>", "n={String(count)}"),
  "handler.tsx": child("{ n }: { n: number }", "<button onClick={() => console.log(n)}>x</button>"),
  "start.tsx": child("{ n }: { n: number }", "<b onClick={() => (own += 1)}>{own}</b>").replace("  return <b", "  let own = $state(n);\n  return <b"),
  "chain/leaf.tsx": "export function Child({ n }: { n: number }) {\n  return <b>{n}</b>;\n}\n",
  "chain/index.ts": 'export { Child as Leaf } from "./leaf.tsx";\n',
  "chain/middle.tsx": 'import { Leaf } from "./index.ts";\n\nexport function Middle({ v: size }: { v: number }) {\n  const twice = $derived(size * 2);\n  return <p><Leaf n={twice} /></p>;\n}\n',
  "chain/top.tsx": 'import { Middle } from "./middle.tsx";\n\nexport default function Top(props: { a: number }) {\n  return <div><Middle v={props.a} /></div>;\n}\n',
  "chain/user.tsx": `import Child from "./top.tsx";\n${user("a={count}")}`,
  "loop.tsx": `export function One({ n, deep }: { n: number; deep: boolean }) {\n  return <div>{n}{deep ? null : <p><Two m={n} /></p>}</div>;\n}\n\nexport function Two({ m }: { m: number }) {\n  return <div><One n={m} deep /></div>;\n}\n\nexport function Child({ n }: { n: number }) {\n  return <div><Two m={n} /></div>;\n}\n\n${user()}`,
});
after(() => {
  emitter.close();
  removeSite("live-props-unit");
});

describe("what a live prop refuses", () => {
  refused.forEach(([name, , what], index) => {
    test(name, () => {
      assert.throws(
        () => emitter.refuse(`refused/${index}.tsx`, { pageModule: false }),
        (error: Error) => {
          const place = /, to which `<Child n={…}>` in refused\/\d+\.tsx:\d+:\d+ passes state,/;
          assert.equal(place.test(error.message), index < 6, error.message);
          assert.equal(error.message.slice(error.message.indexOf(": ") + 2).replace(place, ""), `${what} ${none}`);
          return true;
        },
      );
    });
  });

  reported.forEach(([name, , code], index) => {
    test(`${name} names the parent that passes state`, () => {
      const { diagnostics } = emitter.emit(`reported/${index}/child.tsx`, { pageModule: false });
      assert.deepEqual(diagnostics.map((found) => found.code), [code]);
      if (code !== "SS1001") assert.match(diagnostics[0]?.fix ?? "", /\nWhere the first value is enough, keep it and read that: `let first = \$state\(n\);`\.$/);
      assert.match(diagnostics[0]?.message ?? "", new RegExp(` The prop \`n\` follows state, because \`<Child n={…}>\` in reported/${index}/user\\.tsx:4:\\d+ passes it\\.$`));
    });
  });
});

test("a refusal names the parent that passes the prop it is about", () => {
  assert.throws(() => emitter.refuse("two.tsx", { pageModule: false }), /A default of the live prop `n` that is not a literal, to which `<Child n={…}>` in two\.tsx/);
});

describe("a prop follows what its parent passes", () => {
  ways.forEach(([name, , follows], index) => {
    test(`${name}: ${follows ? "live" : "plain"}`, () => {
      const parentModule = emitter.emit(`ways/${index}/box.tsx`, { pageModule: false });
      assert.deepEqual(parentModule.diagnostics, []);
      const { model, diagnostics } = emitter.emit(`ways/${index}/leaf.tsx`, { pageModule: false });
      assert.deepEqual(diagnostics, []);
      assert.deepEqual(model?.components.map(({ live, receives }) => [live, receives.map(({ prop }) => prop)]), [[follows, follows ? ["n"] : []]]);
      assert.equal(parentModule.client?.code.includes("$push("), follows);
    });
  });
});

test("a text of another type names the prop that it follows, and the parent that passes state", () => {
  const { diagnostics } = emitter.emit("text-type.tsx", { pageModule: false });
  assert.deepEqual(diagnostics.map(({ code }) => code), ["SS1900"]);
  assert.match(diagnostics[0]?.message ?? "", /because it follows `on`, to which `<Child on=\{…\}>` in text-type\.tsx:7:\d+ passes state, and `on` has the type `boolean`\.$/);
});

describe("the live props of a component", () => {
  const componentOf = (file: string, name?: string) => {
    const { model, diagnostics, client } = emitter.emit(file, { pageModule: false });
    assert.deepEqual(diagnostics, []);
    const component = name === undefined ? model?.components[0] : model?.components.find((found) => found.name === name);
    assert.ok(component);
    return { component, code: client?.code ?? "" };
  };

  test("are those that receive state, in the order of their names", () => {
    const { component, code } = componentOf("order.tsx");
    assert.deepEqual(component.receives.map(({ prop }) => prop), ["a", "b-c"]);
    assert.match(code, /Object\.is\(a, a = \$n0\)[\s\S]*Object\.is\(b, b = \$n1\)/);
    assert.match(code, /const \[d\] = JSON\.parse/);
    assert.equal(component.passive, true);
  });

  test("one the component never names keeps its place in the push", () => {
    const { component, code } = componentOf("unread.tsx");
    assert.equal(component.receives.length, 2);
    assert.match(code, /\$receive\(\$root, \(\[, n/);
  });

  test("a default applies to a value that is not passed", () => {
    assert.match(componentOf("fallback.tsx").code, /\(\[n = "a"\]\)/);
  });

  test("one a handler reads is captured and makes every instance live", () => {
    const { component } = componentOf("handler.tsx");
    assert.equal(component.passive, false);
    assert.equal(component.captures.length, 1);
  });

  test("one that starts a `$state` gives it its first value", () => {
    const { component } = componentOf("start.tsx");
    assert.deepEqual(component.states.map(({ name, origin }) => [name, origin]), [["n", "live"], ["own", undefined]]);
  });

  test("go down through every component between, and through a re-export under another name", () => {
    assert.deepEqual(componentOf("chain/top.tsx").component.receives.map(({ prop }) => prop), ["a"]);
    assert.deepEqual(componentOf("chain/leaf.tsx").component.receives.map(({ prop }) => prop), ["n"]);
    const { component, code } = componentOf("chain/middle.tsx");
    assert.equal(component.passive, true);
    assert.match(code, /\$push\(\$e0, \[\(?\$?\w+ \* 2\)?\]\)/);
  });

  test("go round components that render each other", () => {
    for (const name of ["One", "Two", "Child"]) assert.equal(componentOf("loop.tsx", name).component.receives.length, 1, name);
  });
});

const control = 'export function Field({ value, busy }: { value?: string; busy?: boolean }) {\n  return <input value={value} disabled={busy} />;\n}\n';
const spreadField = 'export function Field(props: { value?: string | null; busy?: boolean }) {\n  return <textarea {...props} />;\n}\n';
const giving = (value: string, type = "string", start = '""', before = ""): string =>
  `${before}export function User({ fixed }: { fixed?: string }) {\n  let text = $state<${type}>(${start});\n  let busy = $state(false);\n  void fixed;\n  return <p><button onClick={() => { text = ${start}; busy = !busy; }}>+</button><Field value={${value}} busy={busy} /><Field busy={busy} /></p>;\n}\n`;
const middle = 'export function Middle({ text, busy }: { text?: string; busy?: boolean }) {\n  return <p><Field value={text} busy={busy} /></p>;\n}\n';
const throughMiddle = giving("text", "string | undefined", '"a"').replace(/<Field value=\{text\}/, "<Middle text={text}");
const inRow = (item: string, value: string): string => `export function User() {\n  let rows = $state<{ id: number; text${item}: string }[]>([]);\n  return <div><button onClick={() => (rows = [...rows, { id: rows.length, text: "" }])}>+</button><ul>{rows.map((row) => <li key={row.id}><Field value={${value}} /></li>)}</ul></div>;\n}\n`;

const toned = 'export function Field(props: { value?: string; class?: string; style?: string }) {\n  return <input {...props} />;\n}\n';
const givingTone = 'export function User() {\n  let text = $state<string>("");\n  let tone = $state<string>();\n  return <p><button onClick={() => { text = "a"; tone = tone ? undefined : "a"; }}>+</button><Field value={text} class={tone} style={tone ? "width:" + tone : undefined} /><Field /></p>;\n}\n';
const optional: readonly (readonly [string, string, readonly string[]])[] = [
  ["a string", control + giving("text"), []],
  ["a string, held in a spread", spreadField + giving("text"), []],
  ["a fixed value that may be missing", control + giving("fixed"), []],
  ["a condition made a string", control + giving('(busy ? text : undefined) ?? ""'), []],
  ["state that may be undefined", control + giving("text", "string | undefined", '"a"'), []],
  ["state that may be null, held in a spread", spreadField + giving("text", "string | null", "null"), []],
  ["a value that a condition takes away", control + giving("busy ? text : undefined"), []],
  ["an optional prop of a component between", control + middle + giving("text"), []],
  ["state that may be undefined, through a component between", control + middle + throughMiddle, []],
  ["a value that a condition takes away, to a prop with a default", control.replace("{ value,", '{ value = "",') + giving("busy ? text : undefined"), []],
  ["the text of a row", control + inRow("", "row.text"), []],
  ["the text of a row that may have none", control + inRow("?", "row.text"), []],
  ["a `style` and a `class` that may be undefined, held in a spread", toned + givingTone, []],
  ["a `style` that may be undefined beside state that may be, held in a spread", toned + givingTone.replace('<string>("")', "<string | undefined>()"), []],
  ["a type no control holds", control.replace("value?: string", "value?: string | number") + giving("text"), ["SS1142"]],
  ["a prop that is an attribute of another element", "export function Field({ value, busy }: { value?: string; busy?: boolean }) {\n  return <button value={value} disabled={busy} />;\n}\n" + giving("busy ? text : undefined"), []],
];

describe("a control that some uses give no value", () => {
  const controls = openEmitter("live-props-optional", {
    ...Object.fromEntries(optional.map(([, source], index) => [`${index}.tsx`, source])),
    "null.tsx": control.replace("value?: string", "value?: string | null") + giving("text"),
    "tick.tsx": 'export function Field({ checked }: { checked?: boolean | null }) {\n  return <input type="checkbox" checked={checked} />;\n}\nexport function User() {\n  let on = $state(false);\n  return <p><button onClick={() => (on = !on)}>+</button><Field checked={on} /><Field /></p>;\n}\n',
    "state.tsx": 'export function Field() {\n  let text = $state<string | null>(null);\n  return <input value={text} onInput={(event) => (text = event.currentTarget.value)} />;\n}\n',
  });
  after(() => controls.close());
  optional.forEach(([name, , codes], index) => {
    test(`given ${name}: ${codes[0] ?? "compiles"}`, () => {
      const { diagnostics } = controls.emit(`${index}.tsx`, { pageModule: false });
      assert.deepEqual(diagnostics.map(({ code }) => code), codes, diagnostics.map(({ message }) => message).join("\n"));
    });
  });

  test("the advice for a prop is on the type of the prop, and for state on its first value", () => {
    const fixes = (path: string): string[] => controls.emit(path, { pageModule: false }).diagnostics.map(({ fix }) => fix ?? "");
    assert.deepEqual(fixes("null.tsx"), ["Give the prop `value` a type that is a `string` or a `number`, without `null`, such as `value?: string`. A use that has no value passes `undefined`, and the control stays as it is."]);
    assert.deepEqual(fixes("tick.tsx"), ["Give the prop `checked` the type `boolean`, such as `checked?: boolean`. A use that has no value passes `undefined`, and the control stays as it is."]);
    assert.deepEqual(fixes("state.tsx"), ['Bind a `string` or a `number`: give the state a first value of that type, such as `$state(initial ?? "")`.']);
  });

  test("the browser tests for the value before it writes one", () => {
    const { client, server } = controls.emit("0.tsx", { pageModule: false });
    assert.match(client?.code ?? "", /value == null \|\| \(\$root\.value = value\)/);
    assert.match(server.code, /\[value \?\? null\]/);
  });
});

const lists = (row: string, before = ""): string =>
  `${before}export function List({ items, onPick }: { items: string[]; onPick?: (item: string) => void }) {\n  void onPick;\n  return <ul>{items.map((item) => ${row})}</ul>;\n}\nexport function User() {\n  let items = $state<string[]>([]);\n  return <div><button onClick={() => (items = ["a"])}>+</button><List items={items} /></div>;\n}\n`;
const kept: readonly (readonly [string, string, boolean])[] = [
  ["of text", lists("<li key={item}>{item}</li>"), true],
  ["of a condition", lists('<li key={item}>{item === "a" ? <b>a</b> : <i>b</i>}</li>'), true],
  ["of components with text", lists("<li key={item}><Item text={item} /></li>", "function Item({ text }: { text: string }) {\n  return <b>{text}</b>;\n}\n"), true],
  ["of components with children", lists("<Item key={item}><i>{item}</i></Item>", 'import type { Children } from "statosphere";\nfunction Item({ children }: { children: Children }) {\n  return <li>{children}</li>;\n}\n'), true],
  ["with a handler that calls the one it may be given", lists("<li key={item} onClick={() => onPick?.(item)}>{item}<b>{item.length}</b></li>"), true],
  ["with a condition on a handler that no use gives", lists("<li key={item}>{onPick !== undefined ? <b>{item}</b> : <i>{item}</i>}</li>"), true],
  ["with a condition on a handler that some uses give", lists("<li key={item}>{onPick !== undefined ? <b>{item}</b> : <i>{item}</i>}</li>").replace("items={items}", "items={items} onPick={() => (items = [])}"), true],
  ["with a handler of its own", lists("<li key={item} onClick={() => console.log(item)}>{item}</li>"), false],
  ["of components with a handler", lists("<li key={item}><Item text={item} /></li>", "function Item({ text }: { text: string }) {\n  return <b onClick={() => console.log(1)}>{text}</b>;\n}\n"), false],
  ["of components with state", lists("<li key={item}><Item text={item} /></li>", "function Item({ text }: { text: string }) {\n  let n = $state(0);\n  return <b onClick={() => n++}>{text + n}</b>;\n}\n"), false],
  ["of a projection", lists("<li key={item}>{item}</li>").replace("items.map", "items.filter((item) => item !== \"\").map"), true],
];

describe("a component with a list", () => {
  const emitted = openEmitter("live-props-lists", Object.fromEntries(kept.map(([, source], index) => [`${index}.tsx`, source])));
  after(() => emitted.close());
  kept.forEach(([name, , passive], index) => {
    test(`${name} ${passive ? "is plain HTML where the list is fixed" : "always attaches"}`, () => {
      const { model, diagnostics } = emitted.emit(`${index}.tsx`, { pageModule: false });
      assert.deepEqual(diagnostics, []);
      assert.equal(model?.components.find((component) => component.name === "List")?.passive, passive);
    });
  });
});

const imported = 'import type { Children, JSX } from "statosphere";\n';
const passing = imported + 'function Row({ class: look, children, ...props }: { children?: Children } & Omit<JSX.IntrinsicElements["tr"], "children">) {\n  return <tr class={["row", look]} {...props}>{children}</tr>;\n}\nfunction Body({ children }: { children?: Children }) {\n  return <table><tbody>{children}</tbody></table>;\n}\n';
const names = (row: string, open = "<Body>", close = "</Body>"): string => `export function Names({ names, more }: { names: string[]; more: { id?: string } }) {\n  let query = $state("");\n  void more;\n  return <div><input value={query} onInput={(event) => (query = event.currentTarget.value)} />${open}{names.filter((name) => name.includes(query)).map((name) => ${row})}${close}</div>;\n}\n`;
const hiding = "export function Other() {\n  let shut = $state(false);\n  return <div><button onClick={() => (shut = !shut)}>x</button><table><tbody><Row hidden={shut} /></tbody></table></div>;\n}\n";
const projected: readonly (readonly [string, string, string | undefined])[] = [
  ["passes its props on", passing + names("<Row key={name}><td>{name}</td></Row>", "<table><tbody>", "</tbody></table>"), undefined],
  ["passes its props on, in the children of a component", passing + names("<Row key={name} id={name}><td>{name}</td></Row>"), undefined],
  ["follows state in what it passes on", passing + names('<Row key={name} data-state={query === name ? "selected" : undefined}><td>{name}</td></Row>'), undefined],
  ["takes `hidden` out of its props", passing.replace("{ class: look,", "{ hidden: gone, class: look,").replace("return <tr", "void gone;\n  return <tr") + names("<Row key={name} hidden><td>{name}</td></Row>"), undefined],
  ["is given `hidden`", passing + names("<Row key={name} hidden={name === \"\"}><td>{name}</td></Row>"), "A `hidden` attribute on the row of a projection, which sets it,"],
  ["is given an object", passing + names("<Row key={name} {...more}><td>{name}</td></Row>"), "A spread attribute on the row of a projection"],
  ["spreads another object", passing.replace("return <tr", 'const more = { id: "a" };\n  return <tr {...more}') + names("<Row key={name}><td>{name}</td></Row>"), "A spread attribute on the element of `<Row>` as the row of a projection"],
  ["hides with state elsewhere", passing + names("<Row key={name}><td>{name}</td></Row>") + hiding, undefined],
  ["hides with state elsewhere and passes state itself", passing + names("<Row key={name} title={query}><td>{name}</td></Row>") + hiding, undefined],
  ["hides with state elsewhere and reads `hidden`", passing.replace("return <tr", "return <tr data-shut={String(props.hidden)}") + names("<Row key={name}><td>{name}</td></Row>") + hiding, undefined],
  ["hides with state elsewhere, reads `hidden` and passes state itself", passing.replace("return <tr", "return <tr data-shut={String(props.hidden)}") + names("<Row key={name} title={query}><td>{name}</td></Row>") + hiding, "`<Row>` as the row of a projection, where `<Row hidden={…}>` in 10.tsx:15:78 passes it a `hidden` that follows state,"],
];

describe("a component as the row of a projection", () => {
  const rows = openEmitter("live-props-rows", Object.fromEntries(projected.map(([, source], index) => [`${index}.tsx`, source])));
  after(() => rows.close());
  projected.forEach(([name, , what], index) => {
    test(`that ${name}: ${what === undefined ? "compiles" : "refused"}`, () => {
      const { diagnostics } = rows.emit(`${index}.tsx`, { pageModule: false });
      assert.deepEqual(diagnostics.map(({ code, message }) => [code, message.split("\n")[0]]), what === undefined ? [] : [["SS1900", `${what} is not supported.`]]);
    });
  });
});

const layout = 'import type { LayoutProps } from "statosphere";\nexport default ({ children }: LayoutProps) => <html lang="en"><head><title>x</title></head><body>{children}</body></html>;\n';
const partSite = (config: string, href: string, name: string): string =>
  writeSite(name, {
    "tsconfig.json": JSON.stringify({ compilerOptions: { jsx: "preserve", jsxImportSource: "statosphere", types: ["statosphere"], module: "esnext", moduleResolution: "bundler", strict: true, allowImportingTsExtensions: true, noEmit: true } }),
    "stato.config.ts": `import { defineConfig } from "statosphere";\nexport default defineConfig({ site: "https://example.com", ${config} });\n`,
    "src/pages/_layout.tsx": layout,
    "src/components/tag.tsx": `import "./tag.css";\nimport { shout } from "../shout.ts";\nexport function Tag({ text }: { text: string }) {\n  return <i class="tag"${href}><b>{shout(text)}</b></i>;\n}\n`.replace(/<i(.*)<\/i>/, href === "" ? "<i$1</i>" : "<a$1</a>"),
    "src/components/tag.css": ".tag { color: red }\n",
    "src/shout.ts": 'export const shout = (text: string): string => text + "!";\n',
    "src/components/tags.tsx": 'import { Tag } from "./tag.tsx";\nexport function Tags() {\n  let tags = $state<string[]>([]);\n  return <div><button type="button" onClick={() => (tags = [...tags, "t" + tags.length])}>Add</button><ul>{tags.map((tag) => <li key={tag}><Tag text={tag} /></li>)}</ul></div>;\n}\n',
    "src/pages/index.tsx": 'import { Tags } from "../components/tags.tsx";\nexport default () => <main><Tags /></main>;\n',
  });

describe("what marks props at the start", () => {
  const props = "{ theme, look }: { theme: string; look: string }";
  const both = "title={theme + look}";
  const rows = '{items.map((item) => <p key={item.id} title={look}>{item.parts.map((part) => <b key={part}>{part}</b>)}</p>)}';
  const items = "let items = $state([{ id: 1, parts: [1] }]);";
  const outer = 'export function Outer() {\n  let a = $state("");\n  return <div onClick={() => (a += 1)}><Box theme={a} look={a} /></div>;\n}\n';
  const side = 'export function Outer() {\n  let a = $state("");\n  return <div onClick={() => (a += 1)}>{a !== "none" && <Box theme={a} look={a} />}</div>;\n}\n';
  const box = (attribute: string, inside: string, before = "", after = outer): string => `export function Box(${props}) {\n  let n = $state(0);\n  ${before}\n  return <div ${attribute}><button onClick={() => { n += look.length; }}>{n}</button>${inside}</div>;\n}\n${after}`;
  const cases: readonly (readonly [string, string, readonly RegExp[]])[] = [
    ["the first pass of rows has a bit of its own beside an attribute of a prop with no value", box(both, rows, items), [/let theme = \$root;/, /if \(\$mask & 3\) \{\n\s+\$root\.setAttribute\("title"/, /if \(\$mask & 41\) \$list/, /\$dirty \|= 32;\n {2}\$flush\(\);/]],
    ["and marks its state and props where there is none", box("title={look}", rows, items), [/if \(\$mask & 9\) \$list/, /\$dirty \|= 9;\n {2}\$flush\(\);/]],
    ["a control has a bit of its own too", box(both, "<input value={look} />"), [/if \(\$mask & 17\) \{/, /\$sync = \(\) => \{\n {4}\$dirty \|= 16;/]],
    ["and marks its prop where there is none", box("title={look}", "<input value={look} />"), [/\$sync = \(\) => \{\n {4}\$dirty \|= 1;/]],
    ["a component in a side starts clean when nothing was waiting", box(both, "", "", side), [/let \$dirty = 1;/, /\n {2}\}\);\n {2}\$dirty = 0;\n/]],
    ["and keeps its bits where there is none", box("title={look}", "", "", side), [/let \$dirty = 1;/, /^(?![\s\S]*\n {2}\$dirty = 0;)/]],
  ];
  const emitter = openEmitter("live-props-start", Object.fromEntries(cases.map(([, source], index) => [`${index}.tsx`, source])));
  after(() => {
    emitter.close();
    removeSite("live-props-start");
  });
  for (const [index, [name, , expected]] of cases.entries()) {
    test(name, () => {
      const { client, diagnostics } = emitter.emit(`${index}.tsx`, { pageModule: false });
      assert.deepEqual(diagnostics, []);
      const code = client?.code.slice(client.code.indexOf("export function $Box"), client.code.indexOf("export function $Outer")) ?? "";
      for (const pattern of expected) assert.match(code, pattern);
    });
  }
});

describe("how a build finds the parents", () => {
  test("through a script, a dynamic import and a store of the parent's own module", async () => {
    const root = writeSite("live-props-found", {
      "tsconfig.json": JSON.stringify({ compilerOptions: { jsx: "preserve", jsxImportSource: "statosphere", types: ["statosphere"], module: "esnext", moduleResolution: "bundler", strict: true, allowJs: true, allowImportingTsExtensions: true, noEmit: true, paths: { "@/*": ["./src/*"] } } }),
      "stato.config.ts": 'import { defineConfig } from "statosphere";\nexport default defineConfig({ site: "https://example.com" });\n',
      "src/pages/_layout.tsx": layout,
      "src/leaf.tsx": "export function Leaf({ n }: { n: number }) {\n  return <b>{n}</b>;\n}\n",
      "src/box.tsx": 'import { Leaf } from "@/leaf";\nexport function Box() {\n  let count = $state(0);\n  return <p><button type="button" onClick={() => count++}>+</button><Leaf n={count} /></p>;\n}\n',
      "src/own.tsx": 'import { Leaf } from "@/leaf";\nexport const own = $store({ n: 5 });\nexport function Own() {\n  return <p><button type="button" onClick={() => own.n++}>+</button><Leaf n={own.n} /></p>;\n}\n',
      "src/late.tsx": 'import { Leaf } from "@/leaf";\nexport function Late() {\n  let more = $state(7);\n  return <p><button type="button" onClick={() => more++}>+</button><Leaf n={more} /></p>;\n}\n',
      "src/again.js": 'export { Box } from "./box.tsx";\n',
      "src/pages/index.tsx": 'import { Box } from "../again.js";\nimport { Own } from "../own.tsx";\nconst { Late } = await import ("../late.tsx");\nexport default () => <main><Box /><Own /><Late /></main>;\n',
    });
    try {
      const { ok, diagnostics } = await build({ root });
      assert.deepEqual([ok, diagnostics], [true, []]);
      const { readFileSync } = await import("node:fs");
      assert.match(readFileSync(`${root}/dist/index.html`, "utf8"), /(<b data-c="\w+" data-o="\w+">\d<\/b>.*){3}/);
    } finally {
      removeSite("live-props-found");
    }
  });
});

describe("a static component in a client-list row, in a build", () => {
  test("the page holds its element in the template and links its stylesheet, and the chunk holds its fill function", async () => {
    const root = partSite("", "", "live-props-part");
    try {
      const { ok, diagnostics } = await build({ root });
      assert.deepEqual([ok, diagnostics], [true, []]);
      const { readFileSync, readdirSync } = await import("node:fs");
      const html = readFileSync(`${root}/dist/index.html`, "utf8");
      assert.match(html, /<template data-t="\w+"><li><i data-r="\w+" class="tag"><b> <\/b><\/i><\/li><\/template>/);
      assert.match(html, /<link rel="stylesheet"/);
      const chunk = readdirSync(`${root}/dist/_stato`).filter((file) => file.endsWith(".js")).map((file) => readFileSync(`${root}/dist/_stato/${file}`, "utf8")).join("");
      assert.match(html + chunk, /\.firstElementChild\b/);
    } finally {
      removeSite("live-props-part");
    }
  });

  test("a URL it fills is refused on a site with a base, where the build and the browser would write different ones", async () => {
    const root = partSite('base: "/docs/"', " href={text}", "live-props-base");
    try {
      await assert.rejects(refusedBuild(root), /src\/components\/tag\.tsx:4:\d+: A URL that a client-list row fills in the component `Tag`, on a site with a `base`/);
    } finally {
      removeSite("live-props-base");
    }
  });
});

test("a live prop that a handler or a handler passed on reads is kept, not only received", () => {
  const user = (props: string): string => `export function User() {\n  let id = $state("a");\n  return <div><button onClick={() => (id += "b")}>+</button><Item ${props} /></div>;\n}\n`;
  const files = {
    "call.tsx": `export function Item({ id, onPick }: { id: string; onPick?: (id: string) => void }) {\n  return <button onClick={() => onPick?.(id)}>{id}</button>;\n}\n${user("id={id} onPick={(value) => console.log(value)}")}`,
    "passed.tsx": `function Leaf({ onPick }: { onPick?: () => void }) {\n  return <b onClick={onPick}>x</b>;\n}\nexport function Item({ id, onPick }: { id: string; onPick?: () => void }) {\n  return <p title={id}><Leaf onPick={id === "" ? undefined : onPick} /></p>;\n}\n${user("id={id} onPick={() => console.log(1)}")}`,
  };
  const kept = openEmitter("live-props-kept", files);
  after(() => kept.close());
  for (const file of Object.keys(files)) assert.match(kept.emit(file, { pageModule: false }).client?.code ?? "", /let id = \$p0;[\s\S]*\bid = \$n0;/, file);
});

test("in dev, a component that reads its live prop only in a handler calls no flush, since it has none", () => {
  const user = `export function User() {\n  let id = $state("a");\n  return <div><button onClick={() => (id += "b")}>+</button><Watch id={id} /><b>{id}</b></div>;\n}\n`;
  const handler = openEmitter("live-props-handler", { "watch.tsx": `export function Watch({ id }: { id: string }) {\n  return <form onChange={() => console.log(id)}><input /></form>;\n}\n${user}` });
  after(() => handler.close());
  const code = handler.emit("watch.tsx", { pageModule: false, dev: true }).client?.code ?? "";
  const [watch = "", parent = ""] = code.split("export function $User");
  assert.match(watch, /\$receive\(\$root, \(\[\$n0\]\) => \{\n\s+id = \$n0;\n\s+\}\);/);
  assert.doesNotMatch(watch, /\$flush/);
  assert.match(parent, /const \$flush = /);
});
