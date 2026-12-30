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
    "function Timer() {",
    "  $client(() => console.log(1));",
    "  return <b>timer</b>;",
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
const none = "is not supported.";
const pair = (body: string): string => `function Pair({ a, b, children }: { a: string; b?: JSX.Element; children?: JSX.Element }) {\n  return ${body};\n}`;

const offChain = "A `.map()` over state that goes through anything but property reads, `.filter()`, `.toSorted()`, `.toReversed()` and `.slice()`";

const onScript = "A binding on a `<script>` element";

const refused: readonly (readonly [string, string, string, string, string])[] = [
  ["a branch in `<svg>` in a row", box(row("<svg>{p.done && <circle />}</svg>")), "{p.done", "A branch inside `<svg>` or `<math>`", none],
  ["a branch in a text element in a row", box(row("<textarea>{p.done && <b>x</b>}</textarea>")), "{p.done", "A branch as a child of `<textarea>`", none],
  ["a `ref` in a side", box(row("{p.done && <input ref={field} />}"), "const field = $ref<HTMLInputElement>();"), "ref={field}", "A `ref` attribute in a client-list row", none],
  ["a third parameter", box("<ul>{items.map((p, i, all) => <li key={p.id}>{all.length}</li>)}</ul>"), "all)", "The callback of a client list with a third parameter", none],
  ["a default value", box("<ul>{items.map((p, i = 1) => <li key={p.id}>{i}</li>)}</ul>"), "i = 1", "A default value or a rest parameter in the callback of a client list", none],
  ["a rest parameter", box("<ul>{items.map((...all) => <li key={all[0].id}>x</li>)}</ul>"), "...all", "A default value or a rest parameter in the callback of a client list", none],
  ["a statement before the `return`", box("<ul>{items.map((p) => { const n = p.name; return <li key={p.id}>{n}</li>; })}</ul>"), "const n", "A statement beside the `return` in the callback of a client list", none],
  ["a `ref`", box(row("<input ref={field} />"), "const field = $ref<HTMLInputElement>();"), "ref={field}", "A `ref` attribute in a client-list row", none],
  ["`value` bound to a state variable alone", box(row("<input value={q} />")), "value={q}", "`value` bound to a state variable alone in a client-list row", none],
  ["a `key` that reads state", box("<ul>{items.map((p) => <li key={p.id + q}>x</li>)}</ul>"), "q}>x", "State read in a `key`", none],
  ["text of another type", box(row("{p.when}")), "p.when", "A text binding whose type is not `string` or `number`", none],
  ["a list in a loop", box("{start.map((o) => <ol>{items.map((p) => <li key={p.id}>x</li>)}</ol>)}"), "", "A client list inside a loop", none],
  ["a list in `<svg>`", box("<svg>{items.map((p) => <circle key={p.id} />)}</svg>"), "", "A client list inside `<svg>` or `<math>`", none],
  ["a source that leaves the chain", box(row("x", "", "items.concat(items)")), "items.concat", offChain, none],
  ["a source through `.flatMap()`", box(row("x", "", "items.flatMap((x) => [x])")), "items.flatMap", offChain, none],
  ["a source through an index", box(row("x", "", "groups[0]!"), "let groups = $state<Item[][]>([[]]);"), "groups[0]", offChain, none],
  ["a source with a fallback for `null`", box(row("x", "", "(items ?? [])")), "(items", offChain, none],
  ["a copy of the source that is reversed", box(row("x", "", "[...items].reverse()")), "[...items]", offChain, none],
  ["a source read from an object in state", box(row("x", "", "Object.values(byId)"), "let byId = $state<Record<string, Item>>({});"), "Object.values", offChain, none],
  ["the text of a `<script>`", box(row("<script>{p.name}</script>")), "{p.name}</script>", onScript, none],
  ["a part of the text of a `<script>`", box(row("<script>let a = {p.name};</script>")), "{p.name};</script>", onScript, none],
  ["the `src` of a `<script>`", box(row("<script src={p.image} />")), "src=", onScript, none],
  ["the `href` of a `<script>` in `<svg>`", box(row("<svg><script href={p.image} /></svg>")), "href=", onScript, none],
  ["the `xlink:href` of a `<script>` in `<svg>`", box(row("<svg><script xlink:href={p.image} /></svg>")), "xlink:href=", onScript, none],
  ["a spread of the item on a component in a row", box(row("<Pair {...p} a={p.name} />"), "", pair("<b>{a}</b>")), "{...p}", "A spread on `<Pair>` that reads the row or state", none],
  ["a `load` on a component in a row", box(row('<Pair a={p.name} load="idle">x</Pair>'), "", pair("<b>{a}</b>")), "load=", "A `load` attribute on `<Pair>` in a client-list row", none],
  ["a `key` on a component inside a row", box(row("<Pair key={p.id} a={p.name}>x</Pair>"), "", pair("<b>{a}</b>")), "key={p.id} a", "A `key` attribute on `<Pair>` in a client-list row", none],
  ["a provider in a row", box(row("<Tone.Provider value=\"b\"><b>x</b></Tone.Provider>"), "", "const Tone = $context(\"a\");"), "Tone.Provider", "`<Tone.Provider>` in a client-list row, a tag whose component the compiler cannot find,", none],
  ["a tag read from the item", box(row("<p.tag>x</p.tag>")), "p.tag", "A tag read from the item of a client-list row", none],
  ["a component read from the item of a constant list in a row", box(row("{parts.map((part) => <b key={part.name}><part.icon /></b>)}"), "", "const Icon = () => <i>x</i>;\nconst parts = [{ name: \"a\", icon: Icon }];"), "part.icon", "A tag read from the item of a client-list row", none],
];

const many = 'const Many = ({ children }: { children: (one: string) => JSX.Element }) => <p>{["a"].map((one) => children(one))}</p>;';

const reported: readonly (readonly [string, string, string, string])[] = [
  ["a row that is a fragment", box("<ul>{items.map((p) => <>{p.name}</>)}</ul>"), "SS1300", "<>{p.name}"],
  ["a row that is a condition with nothing on one side", box("<ul>{items.map((p) => p.done && <li key={p.id}>a</li>)}</ul>"), "SS1300", "p.done"],
  ["a row that is a condition with a side that has no key", box("<ul>{items.map((p) => p.done ? <li key={p.id}>a</li> : <li>b</li>)}</ul>"), "SS1301", "li>b"],
  ["a list in a row with no key", box(row("{p.tags.map((t) => <b>{t}</b>)}")), "SS1301", "b>{t}"],
  ["a child of a JSX type in a list in a row", box(row("{items.map((t) => <b key={t.id}>{t.icon}</b>)}")), "SS1310", "t.icon"],
  ["a row that is a component held in a member", box("<ul>{items.map((p) => <kit.Plain key={p.id} />)}</ul>", "", "const kit = { Plain };"), "SS1300", "<kit.Plain"],
  ["a row that is a component with no key", box("<ul>{items.map((p) => <Plain />)}</ul>"), "SS1301", "Plain />"],
  ["a row with no key", box("<ul>{items.map((p) => <li>{p.name}</li>)}</ul>"), "SS1301", "li>{p.name}"],
  ["a child of a JSX type", box(row("{p.icon}")), "SS1310", "p.icon"],
  ["a child of type `any`", box(row("{p.loose}")), "SS1310", "p.loose"],
  ["a child of type `unknown`", box(row("{p.hidden}")), "SS1310", "p.hidden"],
  ["JSX in an expression that is no branch", box(row("{[<b>x</b>]}")), "SS1310", "[<b>"],
  ["a function between the tags of a component that reads the item", box(row("<Many>{(one) => <b>{one}{p.name}</b>}</Many>"), "", many), "SS1310", "p.name}</b>"],
  ["a function in an attribute that reads the item", box(row("<Many children={(one) => <b>{one}{p.name}</b>} />"), "", many), "SS1310", "p.name}</b>"],
  ["`await`", box("<ul>{items.map(async (p) => <li key={p.id}>{await Promise.resolve(p.name)}</li>)}</ul>"), "SS1310", "await Promise"],
  ["a side that is text", box(row('{p.done ? <b>x</b> : "none"}')), "SS1310", "p.done"],
  ["a side of a type nothing is known of", box(row("{p.done && <b>{p.loose}</b>}")), "SS1310", "p.loose"],
  ["`await` in a condition", box("<ul>{items.map(async (p) => <li key={p.id}>{(await Promise.resolve(p.done)) && <b>x</b>}</li>)}</ul>"), "SS1310", "await Promise"],
  ["a state array sorted in place", box(row("x", "", "items.sort()")), "SS1102", "items.sort"],
];

const accepted: readonly (readonly [string, string, readonly string[]])[] = [
  ["a static component as a side", box(row("{p.done && <Plain />}")), ['$t2.before($e2) : $t2.content.append($e2)']],
  ["a direct handler in a side", box(row('{p.done && <input onFocus={() => (q = "a")} />}')), ['$e2.addEventListener("focus", () => {']],
  ["children of a component in a row", box(row("<Pair a={p.name}>x</Pair>"), "", pair("<b>{a}</b>")), ['$row.querySelector("[data-o=ocjm2]")', '$push($e2, [p.name]);']],
  ["JSX in an attribute of a component in a row", box(row("<Pair a={p.name} b={<i />} />"), "", pair("<b>{a}</b>")), ['$push($e2, [p.name]);']],
  ["a component in a row that returns a component", box(row("<Pair a={p.name} />"), "", pair("<Plain />")), ['$push($e2, [p.name]);']],
  ["a component in a row that holds a component", box(row("<Pair a={p.name} />"), "", pair("<b><Plain /></b>")), []],
  ["a component in a row that holds a branch", box(row("<Pair a={p.name} />"), "", pair("<b>{a && <i />}</b>")), ['$push($e2, [p.name]);']],
  ["a component in a row with text beside a value", box(row("<Pair a={p.name} />"), "", pair("<b>by {a}</b>")), []],
  ["a function that reads nothing, called in a statement of a component in a row", box(row('<Says of={(one) => one.trim()} />'), "", "function Says({ of }: { of: (one: string) => string }) {\n  const said = of('x');\n  if (!said) throw new Error();\n  return <b>{said}</b>;\n}"), []],
  ["a constant list with a component from its item, in a component in a row", box(row("<Parts at={p.name} />"), "", "const Icon = () => <i>x</i>;\nconst parts = [{ name: \"a\", icon: Icon }];\nfunction Parts({ at }: { at: string }) {\n  return <div>{parts.map((part) => <b key={part.name}><part.icon />{at}</b>)}</div>;\n}"), []],
  ["a component in a row with a statement", box(row("<Two a={p.name} />"), "", "function Two({ a }: { a: string }) {\n  const b = 'x'.padEnd(2);\n  return <b title={b}>{a}</b>;\n}"), []],
  ["a component in a row that calls `$id`", box(row("<Pair a={p.name} />"), "", pair("<b id={$id()}>{a}</b>")), ['$row.dataset.k ?? $fresh($row, ++$n1);']],
  ["a component with state as a side", box(row("{p.done && <Live />}")), []],
  ["a component with state that holds a branch", box(row("<Fold />"), "", "function Fold() {\n  let on = $state(false);\n  return <b onClick={() => (on = !on)}>{on && <i />}</b>;\n}"), []],
  ["a component with a `$ref`", box(row("<Reach />"), "", "function Reach() {\n  const at = $ref<HTMLElement>();\n  return <b ref={at} onClick={() => at?.focus()}>x</b>;\n}"), []],
  ["a handler of an event that does not bubble", box(row('<input onFocus={() => (q = "a")} />')), []],
  ["a `Capture` handler", box(row("x", ' onClickCapture={() => (q = "a")}')), ['$row.addEventListener("click", () => {', '}, true);']],
  ["a handler that names a client function", box(row("{q}", " onKeydown={clear}"), 'const clear = () => { q = "b"; };'), ['$row.addEventListener("keydown", ($ev) => {\n      clear($ev);']],
  ["a handler that stops the event", box(row("x", ' onKeydown={(e) => { e.stopPropagation(); q = "b"; }}')), ['$row.addEventListener("keydown", (e) => {\n      e.stopPropagation(); q = "b";']],
  ["a handler that passes the event on", box(row("x", " onKeydown={(e) => { q = String(e); }}")), []],
  ["nested handlers of one event", box(row('<b onKeydown={() => (q = "a")}>x</b>', ' onKeydown={() => (q = "b")}')), ['$row.addEventListener("keydown"', '$e3.addEventListener("keydown"']],
  ["a handler under one of the same event outside the row", box(`<div onKeydown={() => (q = "z")}>${row("x", ' onKeydown={() => (q = "b")}')}</div>`), ['$row.addEventListener("keydown"', '$e1.addEventListener("keydown"']],
  ["a row that is a ternary", box("<ul>{items.map((p) => p.done ? <li key={p.id}>a</li> : <li key={p.id}>b</li>)}</ul>"), ['const $n = (p.done) ? 0 : 1;', '[$fill1_0, $fill1_1][parseInt($key)]']],
  ["a row that is a component returning a component", box("<ul>{items.map((p) => <Pair key={p.id} a={p.name} />)}</ul>", "", pair("<Plain />")), ['$push($row, [p.name]);']],
  ["a row that is a component with a `$client` body", box("<ul>{items.map((p) => <Timer key={p.id} />)}</ul>"), []],
  ["a component with a `$client` body", box(row("<Timer />")), []],
  ["a component held in a member", box(row("<kit.Plain />"), "", "const kit = { Plain };"), ['$w1.delete($r), $drop($r)']],
  ["a list of the item", box(row("{p.tags.map((t) => <b key={t}>{t}</b>)}")), ['$reconcile($t2, () => p.tags, $k2, $fill2)', 'p = $1;']],
  ["a list over a build-time array", box(row("{start.map((t) => <b key={t.name}>{t.name}{q}</b>)}")), ['if ($now & 2) {\n        $list2();']],
  ["a component with a `$client` body as a side", box(row("{p.done && <Timer />}")), []],
  ["a component with a `$client` body inside a side", box(row("{p.done ? null : <b><Timer /></b>}")), []],
  ["a list inside a branch", box(row("{p.done && <b>{p.tags.map((t) => <i key={t}>{t}</i>)}</b>}")), ['if ($on2) {\n        $list3();']],
];

const computed = (list: string, source = "all", before = ""): string => box(`<ul>{${source}.map((p) => <li key={p.id}>{p.name}</li>)}</ul>`, `const all = $derived(${list});`, before);
const people = "const people = [{ id: \"a\", name: \"A\" }];";

const written: readonly (readonly [string, string, readonly string[], readonly string[]])[] = [
  ["a `$derived` that a function makes from state", computed("only(items, q)", "all", "const only = (all: Item[], text: string) => all.filter(({ name }) => name === text);"), ["() => (only(items, q))"], []],
  ["a `$derived` that leaves the chain", computed("items.concat(items)"), ["() => (items.concat(items))"], []],
  ["a `$derived` with a fallback for `null`", computed("(items ?? []).filter((x) => x.done)"), ["(items ?? []).filter("], []],
  ["a `$derived` of a build-time array whose items state changes", computed("people.map((x) => ({ ...x, name: x.name + q }))", "all", people), ["$reconcile($t1, "], []],
  ["a chain on a `$derived` that a function makes", computed("[...items].reverse()", "all.filter((x) => x.name !== q)"), ["([...items].reverse()).filter((x) => x.name !== q)"], []],
  ["a field of a `$derived` object", computed("({ rows: items.slice(1), total: items.length })", "all.rows"), [".rows"], []],
  ["a row that is a component is filled through the row itself", box("<ul>{items.map((p) => <Pair key={p.id} a={p.name + q} />)}</ul>", "", pair("<li>{a}</li>")), ["($v0 = p.name + q)", "= { a: $v0 };", "= $Pair($row, $a"], ["querySelector(\"[data-r=ocjm2"]],
  ["a row that is a component given nothing has nothing to fill", box("<ul>{items.map((p) => <Plain key={p.id} />)}</ul>"), ["const $fill1 = ($row) => {\n    return (p) => {\n    };\n  };"], ["$Plain"]],
  ["a class entry in its short form is written as the long one", box(row("x", " class={{ on, label, q }}"), "const on = $derived(q === \"a\");"), ['let $v0 = $row.className;', 'if ($v0 !== ($v0 = [($d_on()) && "on", (label) && "label", (q) && "q"].filter(Boolean).join(" "))) $row.className = $v0;'], ["on: "]],
  ["literals stay in the skeleton", box(row('a{" "}<b title={"x"} tabindex={0} style={{ color: "red" }}>b</b>')), ["const $fill1 = ($row) => {\n    return (p, i) => {\n    };\n  };"], ["$row."]],
  ["a style writes the entries that are not literal", box(row("x", ' style={{ color: "red", width: p.name }}')), ['if ($v0 !== ($v0 = p.name)) $row.style.setProperty("width", $v0);'], ["color"]],
  ["a style entry in its short form is written as the long one", box(row("x", " title={color} style={{ color, width }}"), 'const color = $derived(q === "a" ? "red" : "blue");\nconst width = label;'), ['= $d_color())) $row.style.setProperty("color", $v', '= width)) $row.style.setProperty("width", $v'], ["color: ", "width: "]],
  ["a value of the instance is a capture", box(row("{label}")), ["if ($v0 !== ($v0 = label)) $text($row, $v0);"], []],
  ["a handler that reads nothing of the row has no lookup of the item", box(row("x", ' onKeydown={() => (q = "a")}')), ['"[data-r='], ["$at1", "$key"]],
  ["a handler that reads the index alone", box(row("x", " onKeydown={() => (q = String(i))}")), ["let [, i] = $it;"], []],
  ["a pattern beside the parameter of the handler", box("<ul>{items.map(({ id, name: e }) => <li key={id} onKeydown={(e) => (q = id + e.key)}>x</li>)}</ul>"), ["let [{ id, name: e }] = $it;\n        {\n          const e = $ev;"], []],
  ["a handler that leaves a blurred row makes the flush reentrant", box(row("x", " onFocusout={() => (q = p.id)}")), ["$busy = 1;"], []],
  ["a derived source is written once where one place reads it", box(row("x", "", "left"), "const left = $derived(items.filter((p) => p.done));"), ["$reconcile($t1, () => (items.filter((p) => p.done)), "], ["$d_left"]],
  ["a derived constant read in a row stays a function", box("<ul>{items.map((q2) => <li key={q2.id}>{more}</li>)}</ul>", "const more = $derived(q + label);"), ["= $d_more())) $text($row, $v0)"], []],
  ["a key that is a string literal is the value the build writes", box('<ul>{items.map((p) => <li key="a&amp;b">x</li>)}</ul>'), ['const $k1 = () => "a&b";'], ["&amp;"]],
  ["a literal key with a tab", box('<ul>{items.map((p) => <li key="a\tb">x</li>)}</ul>'), ['const $k1 = () => "a\\tb";'], []],
  ["a literal key with a line break", box('<ul>{items.map((p) => <li key="a\nb">x</li>)}</ul>'), ['const $k1 = () => "a\\nb";'], []],
  ["a key that is a string in braces is code", box('<ul>{items.map((p) => <li key={"a&amp;b"}>x</li>)}</ul>'), ['const $k1 = () => ("a&amp;b");'], []],
  ["a key that reads the place alone keeps the place of its parameter", box("<ul>{items.map((p, i) => <li key={i}>{p.name}</li>)}</ul>"), ["const $k1 = ($x, i) => i;"], []],
  ["a `<script>` with literal content, and an attribute that loads nothing", box(row('<script type={p.tag}>{"let a = 1;"}</script>')), ['= p.tag)) $e2.setAttribute("type", $v0)'], ["let a"]],
  ["a key that is an object is wrapped", box("<ul>{items.map((p) => <li key={p.id + label}>x</li>)}</ul>"), ["const $k1 = (p) => (p.id + label);"], []],
  ["a component that holds one with no other component inside finds its template plainly", box(`<Plain />${row("{p.name}")}`), ['const $t1 = $root.querySelector("[data-t='], ["$own"]],
  ["a component that holds one that may hold it looks its own template up", box(`<Holds />${row("{p.name}")}`, "", "function Holds() {\n  return <div><Plain /></div>;\n}"), ['const $t1 = [...$root.querySelectorAll("[data-t='], []],
  ["a side with several bindings of its own is written through its local", box(row("{p.done && <b title={q}>{p.name}</b>}")), ['if ($on2) {\n        if ($now & 2) {\n          if ($v0 !== ($v0 = q)) $e2.setAttribute("title", $v0);\n        }\n        if ($now < 0) {\n          if ($v1 !== ($v1 = p.name)) $text($e2, $v1);\n        }\n      }'], ["$r("]],
  ["a side with nothing to write only moves", box(row("{p.done && <b>x</b>}")), ["$t2.content.append($e2);\n    };"], ["if ($on2) {"]],
  ["the second of two sides is written through its local once it is in", box(row("{p.done ? <b>x</b> : <i>{p.name}</i>}")), ["$s2[$i2 = $n2]?.[1].before($s2[$i2][0]);\n      }\n      if ($i2 === 1) {\n        if ($v0 !== ($v0 = p.name)) $text($e3, $v0);"], []],
  ["a side in a side is looked up in its element", box(row("{p.done && <b>{q && <i>{p.name}</i>}</b>}")), ['const $t3 = $e2.querySelector("[data-t=ocjm3]");', "if ($on2) {\n        if ($now & 2) {\n          if (!!(q) !== $on3) ($now = -1, $on3 = !$on3)"], []],
  ["what stands inside a side is looked up in its element", box(row("{p.done && <b><i>{p.name}</i></b>}")), ['const $e3 = $e2.querySelector("[data-r=ocjm3]");', "$text($e3, $v0);"], []],
  ["the value of a `<select>` is written after a branch inside it", box(row("<select value={p.tag}>{p.done && <option>b</option>}</select>")), ["$t3.content.append($e3);\n      $e2.value = p.tag;"], []],
  ["an element written in two places is looked up once", box(row("<select title={p.name} value={p.tag}><option>{p.name}</option></select>")), ['$e2.setAttribute("title", $v0);\n      if ($v1 !== ($v1 = p.name)) $text($e3, $v1);\n      $e2.value = p.tag;'], []],
  ["a handler in a side gets the item of its row", box(row("{p.done && <b onClick={() => (q = p.id)}>x</b>}")), ["$at1($hit)"], []],
  ["a source that a handler and the flush read is written once", box(row("x", " onKeydown={() => (q = p.id)}", "items.filter((x) => x.name !== q)")), ["const $s1 = () => items.filter((x) => x.name !== q);", "$s1().some(($x, $n) => ", "$reconcile($t1, $s1, $k1, $fill1)"], []],
  ["a source that is a name is written where it is read", box(row("x", " onKeydown={() => (q = p.id)}", "items?")), ["((items) ?? []).some(", "$reconcile($t1, () => (items) ?? [], "], ["$s1"]],
  ["a source with a method and a fallback is written once with both", box(row("x", " onKeydown={() => (q = p.id)}", "items?.slice(1)")), ["const $s1 = () => (items?.slice(1)) ?? [];"], []],
  ["a derived source that is a function is called in both places", box(row("x", " onKeydown={() => (q = p.id + left.length)}", "left"), "const left = $derived(items.slice(1));"), ["$d_left().some(", "$reconcile($t1, () => $d_left(), "], ["$s1"]],
  ["two URL attributes of a row share one function", box(row("<a href={p.name}><img src={p.image} /></a>")), ['= p.name)) $url($e2, "href", $v0, 0);', '= p.image)) $url($e3, "src", $v1, 1);'], ["let $u"]],
  ["a pass that leaves the source alone visits only what follows the state that changed", box(row("{p.name}", " title={q}")), ["return (p, i, $now) => {\n      if ($now & 2) {\n        if ($v0 !== ($v0 = q)) $row.setAttribute(\"title\", $v0);\n      }\n      if ($now < 0) {", "$list1($mask & 2, $mask & 1);"], []],
  ["a row that reads its index, or holds a control, is looked at in every pass", box(row("{i}", " title={q}")), ["$list1($mask & 1 ? -1 : $mask, $mask & 1);"], []],
  ["a row that reads the state of its source is looked at whole when that changes", 'export function Box() {\n  let items = $state(["a"]);\n  let q = $state("");\n  return <ul onClick={() => { items = []; q = "b"; }}>{items.filter((p) => p !== q).map((p) => <li key={p} title={q}>{p}</li>)}</ul>;\n}\n', ["$reconcile("], ["$list0(0)"]],
  ["a list in a custom element is told to leave it where it is", 'export function Box() {\n  let items = $state([{ id: "a" }]);\n  return <div onClick={() => (items = [])}><my-list>{items.map((p) => <i key={p.id}>{p.id}</i>)}</my-list></div>;\n}\n', ["$fill0, 1);", "$list0(0);"], []],
  ["an `aria-*` attribute outside the table is looked up once", box(row("<b aria-foo={p.done}>x</b>")), ["const $e2 = $row.querySelector", '$e2.removeAttribute("aria-foo")'], []],
  ["an attribute that keeps `false` is set to it", box(row("<b draggable={p.done}>x</b>")), ['$e2.setAttribute("draggable", $v0)'], ["toggleAttribute"]],
  ["a list with no assignment to its state", "export function Box() {\n  let items = $state([{ id: 1 }]);\n  return <ul>{items.map((p) => <li key={p.id} onClick={() => console.log(p.id)}>x</li>)}</ul>;\n}\n", ["const $at0"], ["$reconcile", "$fill0", "$flush", "$t0"]],
];

const files = Object.fromEntries([...refused, ...reported, ...written, ...accepted].map(([, source], index) => [`${index}.tsx`, source]));
const far = (name: string, from: string): string =>
  `import { ${name} } from "./${from}.tsx";\nexport function Box() {\n  let items = $state(["a"]);\n  return <ul onClick={() => (items = [])}>{items.map((p) => <li key={p}><${name} /></li>)}</ul>;\n}\n`;

const emitter = openEmitter("client-lists", { ...files, "scope.tsx": [
  'const picked = new Set<string>();',
  "let ticks = 0;",
  'const labels = { a: "A" };',
  "const tick = (): void => {\n  ticks += 1;\n};",
  "export function Pick({ id }: { id: string }) {\n  return <b onClick={() => picked.add(id)}>x</b>;\n}",
  "export function Tick() {\n  return <b onClick={() => tick()}>x</b>;\n}",
  "export function Fine() {\n  let on = $state(false);\n  return <b onClick={() => (on = !on)}>{on ? labels.a : \"\"}</b>;\n}",
  'export function Env() {\n  let api = $state(process.env.PUBLIC_API ?? "none");\n  return <b onClick={() => (api = "")}>{api}</b>;\n}',
].join("\n"), "far.tsx": far("Badge", "badge"), "far-store.tsx": far("Total", "total"), "far-effect.tsx": far("Tick", "total"), "far-client.tsx": far("Watch", "total"), "far-site.tsx": far("Site", "total"), "store.ts": "export const cart = $store({ n: 1 });\nexport const Place = $context(\"here\");\n", "total.tsx": 'import { cart, Place } from "./store.ts";\nexport function Watch() {\n  $client(() => console.log(1));\n  return <b>x</b>;\n}\nexport function Site() {\n  const place = $use(Place);\n  return <b>{place}</b>;\n}\nexport function Total() {\n  return <b>{cart.n}</b>;\n}\nexport function Tick() {\n  let n = $state(0);\n  $effect(() => console.log(n));\n  return <b onClick={() => n++}>x</b>;\n}\n', "badge.tsx": "export function Badge() {\n  let on = $state(false);\n  return <button onClick={() => (on = !on)}>x</button>;\n}\n" });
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
  const source = box(`<p title={q}>{label}</p>{q === "" && <ol>${row("a<b>{p.name}</b>of {label}", ' class={p.id} onKeydown={() => (q = p.id + i)}', "items?.filter((x) => x.name !== q)")}</ol>}`);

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

describe("the model of a branch in a row", () => {
  test("is a conditional of the list and not of the component", () => {
    const source = box(`{q && <p>x</p>}{q && <ol>${row("{p.done && <b title={p.id}>{q === p.id ? <i>1</i> : <s>{p.name}</s>}</b>}")}</ol>}`);
    const own = openEmitter("client-lists-branch", { "box.tsx": source });
    const component = own.emit("box.tsx", { pageModule: false }).model?.components.find(({ name }) => name === "Box");
    own.close();
    removeSite("client-lists-branch");
    const [list] = component?.lists ?? [];
    assert.ok(component !== undefined && list !== undefined);
    assert.deepEqual([list.marker, list.scope, list.mask], [3, 2, 3]);
    assert.deepEqual(component.conditionals.map(({ sides }) => sides.map(({ marker }) => marker)), [[1], [2]]);
    assert.deepEqual(list.conditionals.map(({ sides, mask, scope, each }) => [sides.map(({ marker }) => marker), mask, scope, each]), [
      [[4], 0, undefined, "one"],
      [[5, 6], 2, 4, "one"],
    ]);
    assert.deepEqual(list.elements.map(({ marker, scope }) => [marker, scope]), [[4, undefined], [5, 4], [6, 4]]);
    assert.deepEqual(component.elements.map(({ marker }) => marker), [0, 1, 2]);
  });
});

describe("what a client list refuses by position", () => {
  refused.forEach(([name, source, marker, what, ending], index) => {
    test(name, () => {
      const file = `${index}.tsx`;
      assert.throws(() => emitter.refuse(file, { pageModule: false }), (error: Error) => {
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

  test("a module-scope value that is changed cannot be shared with a row", () => {
    for (const [name, value] of [["Pick", "picked"], ["Tick", "ticks"]] as const) {
      assert.throws(() => emitter.refusePart("scope.tsx", name), new RegExp(`A change of \`${value}\`, .* move to a module of its own`));
    }
    assert.deepEqual(emitter.part("scope.tsx", "Fine").diagnostics, []);
  });

  test("a value of the build in a row's component names the row and a fix that works", () => {
    const [found] = emitter.part("scope.tsx", "Env").diagnostics;
    assert.equal(found?.code, "SS1134");
    assert.match(found?.message ?? "", /^The component `Env`, which runs in the browser because a client-list row uses it, reaches `process`/);
    assert.match(found?.fix ?? "", /pass it to `Env` as a prop/);
  });

  test("a component of another module, by what it does", () => {
    const codes = (name: string): string[] => emitter.emit(name, { pageModule: false }).diagnostics.map(({ message }) => message.split("\n")[0] as string);
    assert.deepEqual(codes("far.tsx"), []);
    assert.deepEqual(codes("far-store.tsx"), []);
    assert.deepEqual(codes("far-effect.tsx"), []);
    assert.deepEqual(codes("far-client.tsx"), []);
    assert.deepEqual(codes("far-site.tsx"), []);
  });
});

describe("what the client code of a list holds", () => {
  written.forEach(([name, , present, absent], index) => {
    test(name, () => {
      const { client, diagnostics } = emitter.emit(`${refused.length + reported.length + index}.tsx`, { pageModule: false });
      assert.deepEqual(diagnostics, []);
      const code = client?.code.slice(client.code.indexOf("export function $Box")).replace(/(data-[rt]=)[a-z]+/g, "$1ocjm") ?? "";
      for (const text of present) assert.ok(code.includes(text), `${text}\nin\n${code}`);
      for (const text of absent) assert.ok(!code.includes(text), `no ${text}\nin\n${code}`);
    });
  });
});

describe("what a row takes since it may hold whole components, lists and direct handlers", () => {
  accepted.forEach(([name, , present], index) => {
    test(name, () => {
      const { client, diagnostics } = emitter.emit(`${refused.length + reported.length + written.length + index}.tsx`, { pageModule: false });
      assert.deepEqual(diagnostics, []);
      const code = client?.code.slice(client.code.indexOf("export function $Box")).replace(/(data-[rto]=)[a-z]+/g, "$1ocjm") ?? "";
      for (const text of present) assert.ok(code.includes(text), `${text}\nin\n${code}`);
    });
  });
});
