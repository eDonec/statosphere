import assert from "node:assert/strict";
import { after, describe, test } from "node:test";
import { openEmitter } from "./helpers/emit.ts";
import { removeSite } from "./helpers/site.ts";

const row = "{ id: number; name: string; team: { title: string; size: number }; when: Date; tags: string[] }";
const list = (chain: string, before = "", rest = ""): string =>
  [
    `interface Row ${row}`,
    "export function Box({ rows, label }: { rows: Row[]; label: string }) {",
    '  let q = $state("");',
    "  let n = $state(0);",
    `  ${before}`,
    `  return <ul onClick={() => { q = "a"; n += 1; }}>{${chain}.map((row) => <li key={row.id}>{row.name}</li>)}${rest}</ul>;`,
    "}",
    "",
  ].join("\n");
const itemRow = (key = "row.id", attribute = ""): string =>
  `${list("rows.slice(n)").replace("<li key={row.id}>{row.name}</li>", `<Item key={${key}} row={row} />`)}function Item({ row }: { row: Row }) {\n  return <li${attribute}>{row.name}</li>;\n}\n`;
const control = (body: string, before = ""): string =>
  ["export function Box() {", '  let s = $state("");', "  let n = $state(0);", `  ${before}`, `  return <form>${body}</form>;`, "}", ""].join("\n");
const input = "<input value={s} onInput={(e) => (s = e.currentTarget.value)} />";

const narrowed: readonly (readonly [string, string, object | undefined])[] = [
  ["the fields the callbacks read", list("rows.filter((r) => r.name.includes(q) && r.team.size > n)"), { name: true, team: { size: true } }],
  ["an array read by its number", list("rows.filter((r) => r.tags[n] === q)"), { tags: true }],
  ["a destructured callback", list("rows.filter(({ name, id: key }) => name === q || key === n)"), { name: true, id: true }],
  ["a nested pattern", list("rows.filter(({ team: { title } }) => title === q)"), { team: { title: true } }],
  ["the whole item for a pattern it cannot follow", list("rows.filter(({ name, ...rest }) => name === q)").replace("when: Date; ", ""), undefined],
  ["a field named like a member of every object", list("rows.filter((r) => r.constructor.title === q)").replace("when: Date", "constructor: { title: string }"), { constructor: { title: true } }],
  ["two derived constants the build alone evaluates", list("top.filter((r) => r.name === q)", "const mine = $derived(rows.filter((r) => r.id < 2)); const top = $derived(mine.slice(0, 9));"), { name: true }],
  ["an array that is only cut", list("rows.slice(0, n)"), {}],
  ["the whole item when it is given away", list("rows.filter((r) => String(r) === q)").replace("when: Date; ", ""), undefined],
  ["a derived projection and its length", list("shown", "const shown = $derived(rows.filter((r) => r.name === q));", "<b>{shown.length}</b>"), { name: true }],
];

const inline = (body: string): string => list("rows").replace(/return .*;/, () => `return <div onClick={() => (n += 1)}>${body}</div>;`);
const texts: readonly (readonly [string, string, readonly string[], readonly string[]])[] = [
  ["a projection whose rows can lose focus makes the flush reentrant", list("rows.slice(n)").replace("<li ", "<li onBlur={() => (n += 1)} "), ["$busy = 1;"], []],
  ["a projection looks its data up in the island", list("rows.slice(n)"), [ 'querySelectorAll("[data-d]")].at(-1).textContent'], ["dataset.p", "$busy"]],
  ["a derived projection read twice is computed once in a pass", list("shown", "const shown = $derived(rows.slice(n));", "<b>{shown.length}</b>"), ["$c_shown = 0;", "const $d_shown = () => ($c_shown ||= rows.slice(n));", "$d_shown().length"], []],
  ["a first link that reads no state stays in the build", list("rows.filter((r) => r.tags.length > 0).slice(n)"), [".slice(n)"], ["tags"]],
  ["a function only a first link calls stays in the build", list("rows.filter((r) => allowed(r)).slice(n)", "const allowed = (r: Row): boolean => r.name !== label;"), [], ["allowed", "label"]],
  ["a list written with `?.` may be missing", list("shown?", "const shown = $derived(rows?.slice(n));"), ["?.map(($i)"], []],
  ["a chain after an optional one is skipped with it", list("data?.rows.slice(n)", "const data = rows.length > 0 ? { rows } : null;").replace("data?.rows.slice(n).map", "data?.rows.slice(n).map"), ["$p0?.slice(n)?.map(($i)"], []],
  ["a chain after an optional one on the next line", list("data?.rows\n  .slice(n)\n  ", "const data = rows.length > 0 ? { rows } : null;"), ["$p0?.slice(n)?.map(($i)"], []],
  ["a computed key after an optional chain", control("<b title={data?.labels[lang]} onClick={() => (lang = 'b')}>x</b>", "let lang = $state<'a' | 'b'>('a'); const data = globalThis.name ? { labels: { a: '1', b: '2' } } : null;"), ["$p0?.[lang]"], []],
  ["a void root written with a closing tag keeps data-p", control("").replace(/return .*;/, "return <input onClick={() => console.log(label)}></input>;").replace("Box()", "Box({ label }: { label: string })"), ["$root.dataset.p"], ["data-d"]],
  ["a control is read before a listener or a `$client` body can run", control(input, "$client(() => { n = 1; }); $effect(() => { document.title = s; });"), ["$live", "$sync();\n  addEventListener(\"pageshow\", $sync);\n  $e0.addEventListener"], []],
  ["state alone is read back and synced", control(input), ["if (s !== (s = $e0.value)) $flush();", 'addEventListener("pageshow", $sync);'], []],
  ["a control that is only written has its own bit beside an effect", control(`${input}<input type="checkbox" checked={s === "a"} /><b onClick={() => (n += 1)}>{n}</b>`, "$effect(() => { document.title = s; });"), ["$dirty |= 8;", "$dirty = $live = 4;"], []],
  ["a number is written only when it differs", control('<input type="number" value={n} onInput={(e) => (n = +e.currentTarget.value)} />'), ["n !== (n = +$e0.value)", "Object.is(+$e0.value, n) ||"], []],
  ["a row that is a component is found by the marker on its element", itemRow(), ["$root.querySelectorAll(\"[data-r=", "$el.hidden = !"], []],
  ["a constant in the callback of a loop", inline("{rows.map((r) => { const k = n + r.id; return <b title={String(k)}>{r.name}</b>; })}"), ["const $p0_0 = +$el.dataset.v;\n      const k = n + $p0_0;"], ["$d_"]],
  ["a constant of a loop that no client code reads is not written", inline("{rows.map((r) => { const k = n + r.id; return <b title={String(n)}>x</b>; })}"), [], ["const k"]],
  ["a comment in a chain after an optional one", list("data?.rows // all\n  /* cut */.slice(n)", "const data = rows.length > 0 ? { rows } : null;"), ["$p0?.slice(n)?.map(($i)"], []],
  ["a key after an optional chain on the next line", control("<b title={data?.labels /* by */\n  [lang]} onClick={() => (lang = 'b')}>x</b>", "let lang = $state<'a' | 'b'>('a'); const data = globalThis.name ? { labels: { a: '1', b: '2' } } : null;"), ["$p0?. /* by */\n  [lang]"], []],
  ["a chain after an optional one and a `!`", list("data?.rows! // all\n  .slice(n)", "const data = rows.length > 0 ? { rows } : null;"), ["$p0?.slice(n)?.map(($i)"], ["$p0!"]],
  ["a key after an optional chain and a `!`", control("<b title={data?.labels![lang]} onClick={() => (lang = 'b')}>x</b>", "let lang = $state<'a' | 'b'>('a'); const data = globalThis.name ? { labels: { a: '1', b: '2' } } : null;"), ["$p0?.[lang]"], []],
  ["a comparison after an optional chain", control("<b title={data?.labels !== undefined && lang} onClick={() => (lang = 'b')}>x</b>", "let lang = $state<'a' | 'b'>('a'); const data = globalThis.name ? { labels: { a: '1', b: '2' } } : null;"), ["$p0 !== undefined"], []],
];

const none = "is not supported";
const keyless = list("rows.slice(n)").replace(" key={row.id}", "");
const reported: (readonly [string, string, readonly string[]])[] = [
  ["a row with no key beside a client function", keyless.replace("{ q = \"a\"; n += 1; }", "bump()").replace("  return", "  const bump = () => { n += 1; };\n  return"), ["SS1301"]],
  ["a row with no key before another component", `${keyless}export function Other() {\n  let on = $state(false);\n  function toggle() { on = !on; }\n  return <button onClick={toggle}>{on ? "on" : "off"}</button>;\n}\n`, ["SS1301"]],
  ["`.sort()` in a derived chain", list("shown", "const shown = $derived(rows.slice(n).sort((a, b) => a.id - b.id));"), ["SS1102"]],
  ["a PUBLIC_ variable taken from `process.env` at module scope", `const { PUBLIC_ROWS } = process.env;\nconst ALL = JSON.parse(PUBLIC_ROWS ?? "[]") as Row[];\n${list("ALL.filter((r) => r.id > n)")}`, []],
  ["another variable taken the same way", `const { ROWS } = process.env;\nconst ALL = JSON.parse(ROWS ?? "[]") as Row[];\n${list("ALL.filter((r) => r.id > n)")}`, ["SS1132"]],
];
const secret = "process.env.SECRET";
const tainted: readonly (readonly [string, string])[] = [
  ["a derived source", list("mine.filter((r) => r.name === q)", `const mine = $derived(JSON.parse(${secret} ?? "[]") as Row[]);`)],
  ["a derived constant its first link reads", list("rows.filter((r) => r.name !== key).filter((r) => r.name === q)", `const key = $derived(${secret} ?? "");`)],
  ["a derived constant over another", list("top.slice(n)", `const all = JSON.parse(${secret} ?? "[]") as Row[]; const mine = $derived(all.slice(1)); const top = $derived(mine.slice(1));`)],
  ["a module-scope source", `const ALL = JSON.parse(${secret} ?? "[]") as Row[];\n${list("ALL.slice(n)")}`],
  ["a module-scope source over another", `const RAW = ${secret} ?? "[]";\nconst ALL = JSON.parse(RAW) as Row[];\n${list("ALL.filter((r) => r.id > 1).slice(n)")}`],
];
const early = (body: string): string => itemRow().replace("  return <li>{row.name}</li>;", () => body);
reported.push(
  ["a row component that may return nothing", early('  if (row.name === "") return;\n  return <li>{row.name}</li>;'), ["SS1300"]],
  ["a row component whose `return` may not be reached", early("  if (row.id > 1) {\n    return <li>{row.name}</li>;\n  }"), ["SS1300"]],
);
const refused: readonly (readonly [string, string, RegExp])[] = [
  ["a list that is not a chain", inline("<ul>{rows.flatMap((r) => (n ? [r] : [])).map((r) => <li key={r.id}>x</li>)}</ul>"), /not a chain/],
  ["a projection in a loop", inline("{rows.map((o) => <ul>{rows.slice(n).map((r) => <li key={r.id}>x</li>)}</ul>)}"), /inside a loop/],
  ["a projection in `<svg>`", inline("<svg>{rows.slice(n).map((r) => <circle key={r.id} />)}</svg>"), /inside `<svg>` or `<math>`/],
  ["`hidden` on a row", list("rows.slice(n)").replace("<li ", "<li hidden "), /`hidden` attribute on the row/],
  ["`hidden` on the element of a component that is a row", itemRow("row.id", " hidden={row.id > 1}"), /`hidden` attribute on the element of `<Item>`/],
  ["a `key` that reads state on a component", itemRow("row.id + n"), /key/],
  ["a `key` that reads state", list("rows.slice(n)").replace("key={row.id}", "key={row.id + n}"), /key/],
  ["the whole array read beside a source the build cuts", list("rows.filter((r) => r.id > 1).filter((r) => rows.indexOf(r) >= n)"), /whole of `rows`/],
  ["an item by its number beside a source the build cuts", list("rows.filter((r) => r.id > 1).filter((r) => rows[n] !== r)"), /whole of `rows`/],
  ["a `$derived` source with no state that is read elsewhere", list("some.slice(n)", "const some = $derived(rows.filter((r) => r.id > 1));", "<b>{some.length - n}</b>"), /plain `const`/],
  ["a constant of an outer loop, made from its index, in an inner one", inline("{rows.map((o, at) => { const k = n + at; return <ul>{rows.map((r) => <li>{k}</li>)}</ul>; })}"), /outer loop's callback/],
  ["a `let` that reads state in the callback of a list", inline("{rows.map((r) => { let k = n + r.id; return <b>{k}</b>; })}"), /reads state and holds JSX/],
  ["a function that reads state in the callback of a list", inline("{rows.map((r) => { const k = () => n + r.id; return <b>{k()}</b>; })}"), /reads state and holds JSX/],
  ["a constant beside the row of a client list", inline("<ul>{[n].map((r) => { const k = r + n; return <li key={r}>{k}</li>; })}</ul>").replace("[n].map", "some.map").replace("  return", "  const some = $derived([n]);\n  return"), /beside the `return`/],
  ["`value` on a file input", control('<input type="file" value={s} onClick={() => (s = "a")} />'), /file input/],
];

const passed = itemRow().replace("row={row} />", "row={row} n={n} />").replace("{ row }: { row: Row }", "{ row, n }: { row: Row; n: number }").replace("{row.name}</li>", "{row.name}<b>{n}</b></li>");
const emitter = openEmitter("lists", {
  ...Object.fromEntries([...narrowed, ...texts, ...refused, ...tainted, ...reported].map(([, source], index) => [`${index}.tsx`, source])),
  "own.tsx": itemRow(),
  "passed.tsx": passed,
});
after(() => {
  emitter.close();
  removeSite("lists");
});

describe("the fields captured of a projected array", () => {
  narrowed.forEach(([name, , fields], index) => {
    test(name, () => {
      const { model, diagnostics } = emitter.emit(`${index}.tsx`, { pageModule: false });
      assert.deepEqual(diagnostics, []);
      const component = model?.components[0];
      const [source] = component?.captures ?? [];
      assert.ok(source);
      assert.equal(JSON.stringify(source.pick?.fields), JSON.stringify(fields));
    });
  });
});

describe("what lists and controls refuse by position", () => {
  refused.forEach(([name, , message], index) => {
    test(name, () => {
      assert.throws(() => emitter.refuse(`${narrowed.length + texts.length + index}.tsx`, { pageModule: false }), (error: Error) => {
        assert.match(error.message, message);
        assert.ok(error.message.includes("Milestone 5") || error.message.includes(none), error.message);
        return true;
      });
    });
  });
});

describe("SS1132 on what a projection starts from", () => {
  tainted.forEach(([name], index) => {
    test(name, () => {
      const file = `${narrowed.length + texts.length + refused.length + index}.tsx`;
      assert.deepEqual(emitter.emit(file, { pageModule: false }).diagnostics.map(({ code }) => code), ["SS1132"]);
    });
  });
});

describe("the codes a list reports", () => {
  reported.forEach(([name, , codes], index) => {
    test(name, () => {
      const file = `${narrowed.length + texts.length + refused.length + tainted.length + index}.tsx`;
      assert.deepEqual(emitter.emit(file, { pageModule: false }).diagnostics.map(({ code }) => code), codes);
    });
  });
});

describe("the client code of lists and controls", () => {
  texts.forEach(([name, , present, absent], index) => {
    test(name, () => {
      const { client, diagnostics } = emitter.emit(`${narrowed.length + index}.tsx`, { pageModule: false });
      assert.deepEqual(diagnostics, []);
      for (const part of present) assert.ok(client?.code.includes(part), `${part}\nis not in\n${client?.code}`);
      for (const part of absent) assert.ok(!client?.code.includes(part), `${part}\nis in\n${client?.code}`);
    });
  });

  test("a projected row that is a component has one marker, `data-o` when it is given a live prop", () => {
    for (const [file, own, other] of [["own.tsx", "data-r", "data-o"], ["passed.tsx", "data-o", "data-r"]] as const) {
      const row = emitter.emit(file, { pageModule: false }).server.code;
      const code = row.slice(row.indexOf("$list("), row.indexOf("function Item("));
      assert.ok(code.includes(` ${own}=`), code);
      assert.ok(!code.includes(` ${other}=`), code);
    }
  });

  test("in dev, `pageshow` stops with the instance", () => {
    const { client } = emitter.emit(`${narrowed.length + 11}.tsx`, { pageModule: false, dev: true });
    assert.ok(client?.code.includes('addEventListener("pageshow", $sync, { signal: $stop.signal });'));
  });
});
