import assert from "node:assert/strict";
import { after, describe, test } from "node:test";
import { openEmitter } from "./helpers/emit.ts";
import { removeSite } from "./helpers/site.ts";

const item = "{ id: string; name: string; image: string; done: boolean; tags: string[]; icon: JSX.Element; loose: any; hidden: unknown; when: Date; tag: \"b\" | \"i\" }";
const box = (body: string, before = "", top = ""): string =>
  [
    `interface Item ${item}`,
    top,
    "function Plain() {",
    "  return <b>plain</b>;",
    "}",
    "",
    "function Live() {",
    "  let on = $state(false);",
    '  return <button onClick={() => (on = !on)}>{on ? "on" : "off"}</button>;',
    "}",
    "",
    "export function Box({ start, label }: { start: { name: string }[]; label: string }) {",
    "  let items = $state<Item[]>([]);",
    '  let q = $state("");',
    `  ${before}`,
    `  return <section><button onClick={() => { items = []; q = "a"; }}>Go</button>${body}</section>;`,
    "}",
    "",
  ].join("\n");
const row = (inside: string, attributes = "", source = "items"): string => `<ul>{${source}.map((p, i) => <li key={p.id}${attributes}>${inside}</li>)}</ul>`;
const none = "is not compiled yet; no milestone builds it yet.";
const later = (milestone: number): string => `is not compiled yet; it arrives in Milestone ${milestone}.`;
const attached = (name: string): string => `An \`${name}\` handler in a client-list row that is attached to its element and not delegated on the root`;

const offChain = "A `.map()` over state that goes through anything but property reads, `.filter()`, `.toSorted()`, `.toReversed()` and `.slice()`";

const refused: readonly (readonly [string, string, string, string, string])[] = [
  ["a branch", box(row("{p.done && <b>x</b>}")), "p.done", "A branch in a client-list row", later(5)],
  ["a branch over the row itself reads as SS1300 does, so a branch beside text", box(row("a{p.done ? <b>x</b> : null}")), "p.done", "A branch in a client-list row", later(5)],
  ["a static component", box(row("<Plain />")), "<Plain", "A component in a client-list row that is not live", later(6)],
  ["a third parameter", box("<ul>{items.map((p, i, all) => <li key={p.id}>{all.length}</li>)}</ul>"), "all)", "The callback of a client list with a third parameter", none],
  ["a default value", box("<ul>{items.map((p, i = 1) => <li key={p.id}>{i}</li>)}</ul>"), "i = 1", "A default value or a rest parameter in the callback of a client list", none],
  ["a rest parameter", box("<ul>{items.map((...all) => <li key={all[0].id}>x</li>)}</ul>"), "...all", "A default value or a rest parameter in the callback of a client list", none],
  ["a statement before the `return`", box("<ul>{items.map((p) => { const n = p.name; return <li key={p.id}>{n}</li>; })}</ul>"), "const n", "A statement beside the `return` in the callback of a client list", none],
  ["a `ref`", box(row("<input ref={field} />"), "const field = $ref<HTMLInputElement>();"), "ref={field}", "A `ref` attribute in a client-list row", none],
  ["`value` bound to a state variable alone", box(row("<input value={q} />")), "value={q}", "`value` bound to a state variable alone in a client-list row", none],
  ["a handler of an event that does not bubble", box(row('<input onFocus={() => (q = "a")} />')), "onFocus", attached("onFocus"), none],
  ["a `Capture` handler", box(row("x", ' onClickCapture={() => (q = "a")}')), "onClickCapture", attached("onClickCapture"), none],
  ["a handler that names a client function", box(row("x", " onKeydown={clear}"), 'const clear = () => { q = "b"; };'), "onKeydown", attached("onKeydown"), none],
  ["a handler that stops the event", box(row("x", ' onKeydown={(e) => { e.stopPropagation(); q = "b"; }}')), "onKeydown", attached("onKeydown"), none],
  ["a handler that passes the event on", box(row("x", " onKeydown={(e) => { q = String(e); }}")), "onKeydown", attached("onKeydown"), none],
  ["nested handlers of one event", box(row('<b onKeydown={() => (q = "a")}>x</b>', ' onKeydown={() => (q = "b")}')), "onKeydown", attached("onKeydown"), none],
  ["a handler under one of the same event outside the row", box(`<div onKeydown={() => (q = "z")}>${row("x", ' onKeydown={() => (q = "b")}')}</div>`), 'onKeydown={() => (q = "b")}', attached("onKeydown"), none],
  ["a `key` that reads state", box("<ul>{items.map((p) => <li key={p.id + q}>x</li>)}</ul>"), "q}>x", "State read in a `key`", none],
  ["text of another type", box(row("{p.when}")), "p.when", "A text binding whose type is not `string` or `number`", none],
  ["a list in a loop", box("{start.map((o) => <ol>{items.map((p) => <li key={p.id}>x</li>)}</ol>)}"), "", "A client list inside a loop", none],
  ["a list in `<svg>`", box("<svg>{items.map((p) => <circle key={p.id} />)}</svg>"), "", "A client list inside `<svg>` or `<math>`", none],
  ["a source that leaves the chain", box(row("x", "", "items.concat(items)")), "items.concat", offChain, none],
  ["a source through `.flatMap()`", box(row("x", "", "items.flatMap((x) => [x])")), "items.flatMap", offChain, none],
  ["a source through an index", box(row("x", "", "groups[0]!"), "let groups = $state<Item[][]>([[]]);"), "groups[0]", offChain, none],
  ["a `$derived` source that leaves the chain", box(row("x", "", "all"), "const all = $derived(items.concat(items));"), "all.map", offChain, none],
  ["a tag read from the item", box(row("<p.tag>x</p.tag>")), "p.tag", "A tag read from the item of a client-list row", none],
];

const reported: readonly (readonly [string, string, string, string])[] = [
  ["a row that is a ternary", box("<ul>{items.map((p) => p.done ? <li key={p.id}>a</li> : <li key={p.id}>b</li>)}</ul>"), "SS1300", "p.done"],
  ["a row that is a component", box("<ul>{items.map((p) => <Plain key={p.id} />)}</ul>"), "SS1300", "<Plain"],
  ["a row with no key", box("<ul>{items.map((p) => <li>{p.name}</li>)}</ul>"), "SS1301", "li>{p.name}"],
  ["a child of a JSX type", box(row("{p.icon}")), "SS1310", "p.icon"],
  ["a child of type `any`", box(row("{p.loose}")), "SS1310", "p.loose"],
  ["a child of type `unknown`", box(row("{p.hidden}")), "SS1310", "p.hidden"],
  ["JSX in an expression that is no branch", box(row("{[<b>x</b>]}")), "SS1310", "[<b>"],
  ["`await`", box("<ul>{items.map(async (p) => <li key={p.id}>{await Promise.resolve(p.name)}</li>)}</ul>"), "SS1310", "await Promise"],
  ["a live component", box(row("<Live />")), "SS1311", "Live />"],
  ["a list of the item", box(row("{p.tags.map((t) => <b>{t}</b>)}")), "SS1312", "p.tags"],
  ["a list over a build-time array", box(row("{start.map((t) => <b>{t.name}</b>)}")), "SS1312", "start.map"],
  ["a list inside a branch", box(row("{p.done && <b>{p.tags.map((t) => <i>{t}</i>)}</b>}")), "SS1312", "p.tags"],
  ["a state array sorted in place", box(row("x", "", "items.sort()")), "SS1102", "items.sort"],
];

const written: readonly (readonly [string, string, readonly string[], readonly string[]])[] = [
  ["literals stay in the skeleton", box(row('a{" "}<b title={"x"} tabindex={0} style={{ color: "red" }}>b</b>')), ["const $fill1 = ($row, p, i) => {\n  };"], ["$row."]],
  ["a style writes the entries that are not literal", box(row("x", ' style={{ color: "red", width: p.name }}')), ['$row.style.setProperty("width", p.name)'], ["color"]],
  ["a value of the instance is a capture", box(row("{label}")), ["$row.textContent = label"], []],
  ["a handler that reads nothing of the row has no lookup of the item", box(row("x", ' onKeydown={() => (q = "a")}')), ['"[data-r='], ["$at1", "$key"]],
  ["a handler that reads the index alone", box(row("x", " onKeydown={() => (q = String(i))}")), ["let [, i] = $it;"], []],
  ["a pattern beside the parameter of the handler", box("<ul>{items.map(({ id, name: e }) => <li key={id} onKeydown={(e) => (q = id + e.key)}>x</li>)}</ul>"), ["let [{ id, name: e }] = $it;\n        {\n          const e = $ev;"], []],
  ["a handler that leaves a blurred row makes the flush reentrant", box(row("x", " onFocusout={() => (q = p.id)}")), ["$busy = 1;"], []],
  ["a derived source is written once where one place reads it", box(row("x", "", "left"), "const left = $derived(items.filter((p) => p.done));"), ["$reconcile($t1, (items.filter((p) => p.done)), "], ["$d_left"]],
  ["a derived constant read in a row stays a function", box("<ul>{items.map((q2) => <li key={q2.id}>{more}</li>)}</ul>", "const more = $derived(q + label);"), ["$row.textContent = $d_more()"], []],
  ["a key that is an object is wrapped", box("<ul>{items.map((p) => <li key={p.id + label}>x</li>)}</ul>"), ["const $k1 = (p) => (p.id + label);"], []],
  ["a component that holds another looks its own template up", box(`<Plain />${row("{p.name}")}`), ['const $t1 = [...$root.querySelectorAll("[data-t='], []],
  ["a list with no assignment to its state", "export function Box() {\n  let items = $state([{ id: 1 }]);\n  return <ul>{items.map((p) => <li key={p.id} onClick={() => console.log(p.id)}>x</li>)}</ul>;\n}\n", ["const $at0"], ["$reconcile", "$fill0", "$flush", "$t0"]],
];

const files = Object.fromEntries([...refused, ...reported, ...written].map(([, source], index) => [`${index}.tsx`, source]));
const emitter = openEmitter("client-lists", { ...files, "far.tsx": 'import { Badge } from "./badge.tsx";\nexport function Box() {\n  let items = $state(["a"]);\n  return <ul onClick={() => (items = [])}>{items.map((p) => <li key={p}><Badge /></li>)}</ul>;\n}\n', "badge.tsx": "export function Badge() {\n  let on = $state(false);\n  return <button onClick={() => (on = !on)}>x</button>;\n}\n" });
after(() => {
  emitter.close();
  removeSite("client-lists");
});

function placeOf(file: string, source: string, marker: string): string {
  const from = source.indexOf("export function Box");
  const before = source.slice(0, source.indexOf(marker, from)).split("\n");
  return `${file}:${before.length}:${(before.at(-1) ?? "").length + 1}: `;
}

describe("the model of a client list", () => {
  const source = box(`<p title={q}>{label}</p>{q === "" && <ol>${row("a<b>{p.name}</b>{label}", ' class={p.id} onKeydown={() => (q = p.id + i)}', "items?.filter((x) => x.name !== q)")}</ol>}`);

  test("is a record of its own, and nothing of its row is in the lists of the component", () => {
    const own = openEmitter("client-lists-model", { "box.tsx": source });
    const component = own.emit("box.tsx", { pageModule: false }).model?.components.find(({ name }) => name === "Box");
    own.close();
    removeSite("client-lists-model");
    const textOf = ({ start, end }: { start: number; end: number }): string => source.slice(start, end);
    assert.ok(component);
    const [list] = component.lists;
    assert.ok(list);
    assert.equal(component.lists.length, 1);
    assert.deepEqual([list.marker, list.root, list.scope, list.optional, list.mask], [3, 4, 2, true, 3]);
    assert.equal(textOf(list.source), "items?.filter((x) => x.name !== q)");
    assert.ok(textOf(list.site).startsWith("items?.filter") && textOf(list.site).endsWith("</li>)"));
    assert.equal(textOf(list.key), "p.id");
    assert.ok(textOf(list.row).startsWith("<li key"));
    assert.deepEqual(list.parameters.map(({ pattern, reads }) => [textOf(pattern), reads.map(textOf)]), [["p", ["p", "p", "p", "p"]], ["i", ["i"]]]);
    assert.deepEqual(list.elements.map(({ marker, wrapper }) => [marker, wrapper]), [[4, false], [5, false], [6, true]]);
    assert.deepEqual(list.bindings.map(({ element, target, expression, mask }) => [element, target.kind, textOf(expression), mask]), [
      [4, "class", "p.id", 0],
      [5, "text", "p.name", 0],
      [6, "text", "label", 0],
    ]);
    assert.deepEqual(list.conditionals, []);
    assert.deepEqual(component.elements.map(({ marker }) => marker), [0, 1, 2]);
    assert.deepEqual(component.bindings.map(({ element }) => element), [1]);
    assert.deepEqual(component.handlers.map(({ element, list: of, delegated }) => [element, of, delegated]), [[0, undefined, false], [4, 3, true]]);
    assert.deepEqual(component.captures.map(({ expression, scope }) => [textOf(expression), scope]), [["label", "instance"]]);
    assert.deepEqual(component.flush.blocks, [
      { mask: 2, bindings: [0] },
      { mask: 2, conditional: 0, sides: [[{ mask: 3, list: 0 }]] },
    ]);
  });
});

describe("what a client list refuses by position", () => {
  refused.forEach(([name, source, marker, what, ending], index) => {
    test(name, () => {
      const file = `${index}.tsx`;
      assert.throws(() => emitter.emit(file, { pageModule: false }), (error: Error) => {
        assert.equal(error.message.slice(error.message.indexOf(": ") + 2), `${what} ${ending}`);
        if (marker !== "") assert.ok(error.message.startsWith(placeOf(file, source, marker)), `${error.message} at ${placeOf(file, source, marker)}`);
        return true;
      });
    });
  });
});

describe("the codes a client list reports", () => {
  reported.forEach(([name, source, code, marker], index) => {
    test(name, () => {
      const { diagnostics } = emitter.emit(`${refused.length + index}.tsx`, { pageModule: false });
      assert.deepEqual(diagnostics.map((found) => found.code), [code]);
      assert.equal(diagnostics[0]?.start, source.indexOf(marker, source.indexOf("export function Box")));
    });
  });

  test("a live component of another module", () => {
    assert.deepEqual(emitter.emit("far.tsx", { pageModule: false }).diagnostics.map(({ code }) => code), ["SS1311"]);
  });
});

describe("what the client code of a list holds", () => {
  written.forEach(([name, , present, absent], index) => {
    test(name, () => {
      const { client, diagnostics } = emitter.emit(`${refused.length + reported.length + index}.tsx`, { pageModule: false });
      assert.deepEqual(diagnostics, []);
      const code = client?.code.slice(client.code.indexOf("export function $Box")) ?? "";
      for (const text of present) assert.ok(code.includes(text), `${text}\nin\n${code}`);
      for (const text of absent) assert.ok(!code.includes(text), `no ${text}\nin\n${code}`);
    });
  });
});
