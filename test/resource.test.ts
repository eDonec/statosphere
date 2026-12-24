import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import type { ComponentModel } from "../src/compiler/analyse/model.ts";
import { build } from "../src/build/index.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { type Emitted, openEmitter } from "./helpers/emit.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const load = '({ signal }) => fetch("/api", { signal }).then((x) => x.json() as Promise<string[]>)';
const box = (body: string, jsx = "", top = ""): string =>
  [
    top,
    "function Card(props: { text?: string; onPick?: () => void }) {",
    "  return <p>{String(props)}</p>;",
    "}",
    "",
    "export function Box({ initial }: { initial: string[] }) {",
    '  let q = $state("");',
    ...body.split("\n").map((line) => `  ${line}`),
    `  return <section>${jsx}</section>;`,
    "}",
    "",
  ].join("\n");
const basic = `const r = $resource(${load}, { initial });`;
const empty = `const r = $resource(${load});`;
const none = "is not compiled yet; no milestone builds it yet.";
const form = "A `$resource` that is not `const name = $resource(fetcher, { initial, when })` at the top level of a component body, with an inline fetcher and literal options,";
const use = "A use of a resource other than `.value`, `.loading`, `.error` and `.refresh`";
const member = "An assignment to a member of a resource";
const named = "The `refresh` of a resource named as a value outside an `on*` attribute";

const offChain = "A `.map()` over state that goes through anything but property reads, `.filter()`, `.toSorted()`, `.toReversed()` and `.slice()`";

const refused: readonly (readonly [string, string, string, string])[] = [
  ["`let`", box(`let r = $resource(${load});`), "$resource(", form],
  ["a pattern", box(`const { value } = $resource(${load});`), "$resource(", form],
  ["a call inside a function", box(`const f = () => { const r = $resource(${load}); };`), "$resource(", form],
  ["a call that is part of an initialiser", box(`const r = $resource(${load}).value;`), "$resource(", form],
  ["a call outside a component", `const r = $resource(async () => 1);\n${box("")}`, "$resource(", form],
  ["a member of `$resource`", box("const r = $resource.all(async () => 1);"), "$resource.", form],
  ["no argument", box("const r = $resource();"), "$resource(", form],
  ["a third argument", box("const r = $resource(async () => 1, {}, 2);"), "2);", form],
  ["a fetcher held in a name", box("const r = $resource(load);", "", "const load = async () => 1;"), "load);", form],
  ["a generator", box("const r = $resource(function* () { yield 1; });"), "function*", form],
  ["options held in a name", box("const r = $resource(async () => 1, options);", "", 'const options = { when: "manual" } as const;'), "options);", form],
  ["a spread in the options", box("const r = $resource(async () => 1, { ...{} });"), "...{}", form],
  ["an unknown option", box("const r = $resource(async () => 1, { retry: 2 });"), "retry", form],
  ["an option that is a method", box("const r = $resource(async () => 1, { initial() { return 1; } });"), "initial() ", form],
  ["an option given twice", box("const r = $resource(async () => 1, { initial: 1, initial: 2 });"), "initial: 2", form],
  ["`when` that is not a string literal", box("const r = $resource(async () => 1, { when: q });"), "when: q", form],
  ["`when` of another value", box('const r = $resource(async () => 1, { when: "visible" });'), 'when: "v', form],
  ["the resource passed on", box(`${basic}\n$effect(() => console.log(r));`), "r));", use],
  ["the resource destructured", box(`${basic}\nconst { value } = r;`), "r;", use],
  ["another member", box(`${basic}\n$effect(() => console.log(r.toString()));`), "r.toString", use],
  ["a member by a computed key", box(`${basic}\n$effect(() => console.log(r["value"]));`), 'r["value"]', use],
  ["the resource in a shorthand", box(`${basic}\n$effect(() => console.log({ r }));`), "r }));", use],
  ["an assignment to a member", box(basic, "<button onClick={() => { r.value = []; }}>x</button>"), "r.value = []", member],
  ["`+=` on a member", box(basic, "<button onClick={() => { r.error += 1; }}>x</button>"), "r.error += 1", member],
  ["a member as the target of a pattern", box(basic, "<button onClick={() => { [r.value] = [[]]; }}>x</button>"), "[r.value] = ", member],
  ["`delete` on a member", box(basic, "<button onClick={() => { delete r.value; }}>x</button>"), "delete r.value", member],
  ["`refresh` passed to a function", box(`${basic}\n$client(() => { setInterval(r.refresh, 1000); });`), "r.refresh, 1000", named],
  ["`refresh` held in a constant", box(`${basic}\nconst again = r.refresh;`), "r.refresh;", named],
  ["`refresh` as a part of an `on*` value", box(basic, "<button onClick={q ? r.refresh : undefined}>x</button>"), "r.refresh :", named],
  ["`refresh` as another attribute of a component", box(basic, "<Card text={r.refresh} />"), "r.refresh}", named],
  ["`value` bound to a member alone", box('const r = $resource(async () => "a", { initial: "" });', "<input value={r.value} />"), "value={r.value}", "`value` bound to a member of a resource alone"],
  ["`checked` bound to a member alone", box(basic, '<input type="checkbox" checked={r.loading} />'), "checked={r.loading}", "`checked` bound to a member of a resource alone"],
  ["a list that starts at `error`", box(basic, "<ul>{(r.error as string[]).filter((x) => x !== q).map((x) => <li key={x}>{x}</li>)}</ul>"), "(r.error", offChain],
  ["a list that starts at `loading`", box(basic, "<ul>{(r.loading as unknown as string[]).map((x) => <li key={x}>{x}</li>)}</ul>"), "(r.loading", offChain],
  ["a list whose `$derived` source starts at `error`", box(`${basic}\nconst all = $derived(r.error as string[]);`, "<ul>{all.map((x) => <li key={x}>{x}</li>)}</ul>"), "all.map", offChain],
  ["`refresh` as a handler in a client-list row", box(basic, "<ul>{r.value.map((x) => <li key={x} onClick={r.refresh}>{x}</li>)}</ul>"), "onClick={r.refresh}", "An `onClick` handler in a client-list row that is attached to its element and not delegated on the root"],
];

const reported: readonly (readonly [string, string, string, string, string])[] = [
  ["`push` on `value`", box(basic, '<button onClick={() => r.value.push("x")}>x</button>'), "SS1102", 'r.value.push("x")', "State `r.value` is changed in place by `push`."],
  ["`sort` in the source of a list", box(basic, "<ul>{r.value.sort().map((x) => <li key={x}>{x}</li>)}</ul>"), "SS1102", "r.value.sort()", "State `r.value` is changed in place by `sort`."],
  ["an assignment inside `value`", box(basic, '<button onClick={() => (r.value[0] = "x")}>x</button>'), "SS1102", 'r.value[0] = "x"', "State `r.value` is changed in place by an assignment to `r.value[0]`."],
  ["`refresh()` in a binding", box(basic, "<p>{(r.refresh(), q)}</p>"), "SS1101", "r.refresh()", "State `r.loading` is assigned in code that runs at build time."],
  ["`refresh()` through a function the build calls", box(`${basic}\nconst go = () => { r.refresh(); return q; };`, "<p>{go()}</p>"), "SS1101", "go()}", "State `r.loading` is assigned in code that runs at build time."],
  ["a member read in a plain declaration", box(`${basic}\nconst first = r.value[0];`), "SS1105", "first = ", ""],
  ["a member read in a statement", box(`${basic}\nif (r.loading) console.log(1);`), "SS1104", "if (r", ""],
  ["`refresh` passed to a component as a handler", box(basic, "<Card onPick={r.refresh} />"), "SS1201", "onPick=", ""],
  ["`initial` that JSON cannot hold", box("const r = $resource(async () => new Map([[1, 2]]), { initial: new Map([[1, 2]]) });", "{r.value.size}"), "SS1131", "new Map([[1, 2]]) }", ""],
  ["a 32nd state variable", box(`${Array.from({ length: 28 }, (_, i) => `let s${i} = $state(0);`).join("\n")}\n${basic}`), "SS1103", "r = $resource", ""],
];

const written: readonly (readonly [string, string, readonly string[], readonly string[]])[] = [
  ["the first request starts after the flush function, and its writes mark what shows them", box(basic, "<p>{r.value.length}</p><p hidden={!r.error} aria-busy={r.loading}>x</p>"), [
    "($dirty |= 8, $re_r = $error);",
    "  $rf_r();\n  $flush();\n}",
    ".textContent = $rv_r.length;",
    ".hidden = !$re_r;",
  ], ["Object.is"]],
  ["`initial` that is a literal is in the chunk", box(`const r = $resource(${load}, { initial: ["a"] });`, "<p>{r.value.length}</p>"), ['let $rv_r = ["a"];'], ["$p0"]],
  ["`manual` starts nothing at attach, nor when what the fetcher reads changes", box('const r = $resource(async () => q, { when: "manual" });', '<p>{String(r.value)}</p><button onClick={() => (q = "a")}>x</button><button onClick={r.refresh}>y</button>'), ['"click", () => {\n    $rf_r();\n    $flush();\n  });'], ["$rf_r();\n  $flush();\n}", "$mask & 1"]],
  ["the state a fetcher reads refreshes it, in source order among the effects", box("$effect(() => { console.log(1); });\nconst r = $resource(async () => q, {});\n$effect(() => { console.log(2); });", '<p>{String(r.value)}</p><button onClick={() => (q = "a")}>x</button>'), [
    "if ($mask & 16) {\n          console.log(1);\n        }\n        if ($mask & 17) {\n          $rf_r();\n        }\n        if ($mask & 16) {\n          console.log(2);",
    '(Object.is(q, q = "a") || ($dirty |= 1))',
  ], []],
  ["a member of its own that a fetcher reads does not refresh it", box(`const r = $resource(async () => [...(r.value ?? []), "x"]);`, "<p>{String(r.value)}</p>"), ["  $rf_r();\n  $flush();\n}", '[...($rv_r ?? []), "x"]'], ["$mask & 16"]],
  ["an effect that reads a member makes its writes check the value", box(`${empty}\n$effect(() => console.log(r.loading));`, "<p>{String(r.value)}</p>"), ["(Object.is($rl_r, $rl_r = true) || ($dirty |= 4));", "($dirty |= 2, $rv_r = $x)"], []],
  ["an effect that calls `refresh()` does not depend on it", box(`const r = $resource(async () => q, { when: "manual" });\nlet n = $state(0);\n$effect(() => { if (n > 1) r.refresh(); });`, "<button onClick={() => (n += 1)}>{n}</button><p>{String(r.value)}</p>"), ["if ($mask & 48) {\n          if (n > 1) void $rf_r();"], []],
  ["`refresh()` in a handler flushes", box(empty, "<p>{String(r.value)}</p><button onClick={() => r.refresh()}>x</button>"), ["() => {\n    void $rf_r();\n    $flush();\n  }"], []],
  ["`refresh()` before other work flushes when that throws too", box(empty, "<p>{String(r.value)}</p><button onClick={() => { r.refresh(); console.log(1); }}>x</button>"), ["try {\n      void $rf_r(); console.log(1);\n    } finally {\n      $flush();"], []],
  ["`refresh()` in a callback flushes", box(`${empty}\n$client(() => { setInterval(() => r.refresh(), 1000); });`, "<p>{String(r.value)}</p>"), ["setInterval(() => $flush(void $rf_r()), 1000)"], []],
  ["`refresh()` in a client function named as a value gets a wrapper", box(`${empty}\nconst go = () => { r.refresh(); };\n$client(() => { addEventListener("online", go); });`, "<p>{String(r.value)}</p>"), ['addEventListener("online", $w_go)'], []],
  ["`refresh()` before an `await` flushes there", box(empty, "<p>{String(r.value)}</p><button onClick={async () => { r.refresh(); await 0; console.log(1); }}>x</button>"), ["void $rf_r(); await $flush(0);"], []],
  ["a call of `refresh()` has no value where something reads one", box(`${empty}\nlet n = $state(0);`, "<p>{String(r.value)}{n}</p><button onClick={async () => { await r.refresh(); n++; }}>x</button><button onClick={() => { Promise.resolve().then(() => (r.refresh)()).then(() => n++); }}>y</button>"), ["await $flush(void $rf_r());", "=> $flush(void ($rf_r)())"], []],
  ["a component that shows no member has no flush, no flag and no error", box(empty), ["if ($c === $rc_r) $rv_r = $x;\n    } catch {\n      await 0;\n    }", "  $rf_r();\n}"], ["$flush", "$dirty", "$rl_r", "$re_r", "$error"]],
  ["an error nothing reads is not kept, and the bits stay where they are", box(`${empty}\nlet z = $state(0);`, "<p aria-busy={r.loading}>{z}</p><button onClick={() => (z += 1)}>x</button>"), ["($dirty |= 4, $rl_r = false);", "($dirty |= 16, z += 1)"], ["$re_r", "$error"]],
  ["a flag nothing reads is not kept", box(empty, "<p>{String(r.error)}</p>"), ["$re_r = $error"], ["$rl_r"]],
  ["a list starts at `value`", box(basic, "<ul>{r.value.filter((x) => x !== q).map((x) => <li key={x}>{x}</li>)}</ul>"), ['$reconcile($t0, () => $rv_r.filter((x) => x !== q), $k0, $fill0);'], []],
  ["a list in a branch on `value`", box(empty, "{r.value && <ul>{r.value.map((x) => <li key={x}>{x}</li>)}</ul>}"), ["!!($rv_r)", "$reconcile($t1, () => $rv_r, $k1, $fill1);", "let $on0 = false;"], []],
  ["a derived constant and a function read a member", box(`${basic}\nconst first = $derived(r.value[0] ?? "");\nconst count = () => r.value.length;`, "<p>{first}</p><p title={first}>{count()}</p>"), ['const $d_first = () => ($rv_r[0] ?? "");', "const count = () => $rv_r.length;"], []],
  ["state a fetcher assigns before it waits is flushed by the code that calls it", box("let n = $state(0);\nconst r = $resource(() => { n += 1; return fetch(q); }, { when: \"manual\" });", "<p aria-busy={r.loading}>{n}</p><button onClick={r.refresh}>x</button>"), ["await (() => { ($dirty |= 2, n += 1); return fetch(q); })({ signal: $c.signal })"], ["n += 1; $flush"]],
];

const all = [...refused, ...reported, ...written];
const row = 'import { Only } from "./only.tsx";\nexport function Box() {\n  const r = $resource(async () => ["a"], { initial: ["a"] });\n  return <ul>{r.value.map((p) => <li key={p}><Only /></li>)}</ul>;\n}\n';
const only = "export function Only() {\n  const r = $resource(async () => 1);\n  return <p>{String(r.value)}</p>;\n}\n";
const emitter = openEmitter("resource", {
  ...Object.fromEntries(all.map(([, source], index) => [`${index}.tsx`, source])),
  "model.tsx": box(`let n = $state(0);\n${basic}\nlet z = $state(0);\n$effect(() => console.log(z));\nconst m = $resource(async () => n, { when: "manual" });`, "<p aria-busy={r.loading}>{r.value.length}{z}</p><button onClick={r.refresh}>x</button>"),
  "server.tsx": box(`${basic}\nconst s = $resource(async () => node.x);`, "<p aria-busy={r.loading}>{r.value.length}</p>{s.value && <b>x</b>}", 'import node from "./node.ts";'),
  "node.ts": "export default { x: 1 };\n",
  "dev.tsx": box(`${basic}\nconst m = $resource(async () => q);`, "<p>{r.value.length}{String(m.value)}</p>"),
  "row.tsx": row,
  "only.tsx": only,
});
after(() => {
  emitter.close();
  removeSite("resource");
  removeSite("resource-row");
});

const emit = (file: string, dev = false): Emitted => emitter.emit(file, { pageModule: false, dev });
const boxOf = ({ model }: Emitted): ComponentModel => {
  const found = model?.components.find(({ name }) => name === "Box");
  assert.ok(found);
  return found;
};

describe("the model of a resource", () => {
  test("is three state variables in declaration order, a record and an effect", () => {
    const component = boxOf(emit("model.tsx"));
    assert.deepEqual(component.states.map(({ name, bit }) => [name, bit]), [
      ["q", 0],
      ["n", 1],
      ["r.value", 2],
      ["r.loading", 3],
      ["r.error", 4],
      ["z", 5],
      ["m.value", 6],
      ["m.loading", 7],
      ["m.error", 8],
    ]);
    assert.deepEqual(component.resources.map(({ name, bit }) => [name, bit]), [["r", 2], ["m", 6]]);
    assert.deepEqual(component.effects.map(({ resource, mask }) => [resource, mask]), [[0, 0], [undefined, 32]]);
    assert.deepEqual(component.bindings.map(({ mask }) => mask), [8, 4, 32]);
    assert.deepEqual(component.captures.map(({ slot }) => slot), [0]);
    assert.deepEqual(component.handlers.map(({ source, delegated, assignsMask }) => [source, delegated, assignsMask]), [[{ kind: "refresh", resource: "r" }, false, 8]]);
  });

  test("makes its component live, for the module that imports it too", () => {
    assert.equal(emit("only.tsx").model?.components[0]?.live, true);
    const { model, diagnostics } = emit("row.tsx");
    assert.deepEqual(diagnostics, []);
    assert.deepEqual(model?.components.flatMap(({ lists }) => lists).flatMap(({ parts }) => parts).map(({ started }) => started), [true]);
  });

  test("makes a build read the facts of what its rows hold, with no `$state` in the module", async () => {
    const page = 'import { Box } from "../components/row.tsx";\nexport default function Page() {\n  return <Box />;\n}\n';
    const root = writeSite("resource-row", { ...devFiles, "src/components/row.tsx": row, "src/components/only.tsx": only, "src/pages/index.tsx": page });
    const { ok, diagnostics } = await build({ root });
    assert.deepEqual(diagnostics, []);
    assert.equal(ok, true);
    const chunks = readdirSync(join(root, "dist", "_stato"), { recursive: true, encoding: "utf8" }).filter((name) => name.endsWith(".js"));
    assert.ok(chunks.some((name) => readFileSync(join(root, "dist", "_stato", name), "utf8").includes("new AbortController")), "the row's request is in a chunk");
  });
});

const placeOf = (source: string, marker: string): string => {
  const from = source.indexOf("export function Box");
  const at = source.indexOf(marker, source.startsWith("const r") ? 0 : from);
  assert.notEqual(at, -1, marker);
  const before = source.slice(0, at).split("\n");
  return `:${before.length}:${(before.at(-1) ?? "").length + 1}: `;
};

describe("what a resource refuses by position", () => {
  refused.forEach(([name, source, marker, what], index) => {
    test(name, () => {
      assert.throws(() => emit(`${index}.tsx`), { message: `${index}.tsx${placeOf(source, marker)}${what} ${none}` });
    });
  });
});

describe("the codes a resource reports", () => {
  reported.forEach(([name, source, code, marker, message], index) => {
    test(name, () => {
      const { diagnostics } = emit(`${refused.length + index}.tsx`);
      assert.deepEqual(diagnostics.map((found) => found.code), [code]);
      assert.equal(diagnostics[0]?.start, source.indexOf(marker, source.indexOf("export function Box")));
      if (message !== "") assert.equal(diagnostics[0]?.message.split("\n")[0], message);
    });
  });
});

describe("what the client code of a resource holds", () => {
  written.forEach(([name, , present, absent], index) => {
    test(name, () => {
      const { client, diagnostics } = emit(`${refused.length + reported.length + index}.tsx`);
      assert.deepEqual(diagnostics, []);
      const code = client?.code.slice(client.code.indexOf("export function $Box")) ?? "";
      for (const text of present) assert.ok(code.includes(text), `${text}\nin\n${code}`);
      for (const text of absent) assert.ok(!code.includes(text), `no ${text}\nin\n${code}`);
    });
  });
});

describe("a resource at build", () => {
  test("is its initial value, and neither the fetcher nor what only it imports is there", () => {
    const { server } = emit("server.tsx");
    assert.ok(server.code.includes("const r = { value: initial, loading: false, error: undefined, refresh() {} };"), server.code);
    assert.ok(server.code.includes("const s = { value: undefined, loading: false, error: undefined, refresh() {} };"));
    assert.ok(server.code.includes("[r.value]"));
    assert.doesNotMatch(server.code, /fetch|node\.ts/);
  });
});

describe("a resource in dev", () => {
  test("gives the fetcher the object that watches `signal`, and drops the request when the instance goes", () => {
    const code = emit("dev.tsx", true).client?.code ?? "";
    assert.match(code, /import \{ [^}]*\$signal[^}]* \} from "stato:dev";/);
    assert.match(code, /\)\(\$signal\("Box_[a-z]{4}", 0, \$c\.signal\)\);/);
    assert.match(code, /\)\(\$signal\("Box_[a-z]{4}", 1, \$c\.signal\)\);/);
    assert.match(code, /return \(\) => \{\n {4}\$stop\.abort\(\);\n {4}\$busy = 1;\n {4}\$rc_r = \$rc_r\?\.abort\(\);\n {4}\$rc_m = \$rc_m\?\.abort\(\);\n {2}\};/);
    assert.match(code, /\$freeze\(\[q, \$rv_r, \$rv_m\]\);/);
    assert.doesNotMatch(emit("dev.tsx").client?.code ?? "", /\$signal/);
  });
});
