import assert from "node:assert/strict";
import { after, describe, test } from "node:test";
import { transformSync } from "esbuild";
import { openEmitter } from "./helpers/emit.ts";
import { removeSite } from "./helpers/site.ts";

const box = (handler: string, before: readonly string[] = []): string =>
  ["export function Box() {", "  let n = $state(0);", '  let s = $state("");', ...before.map((line) => `  ${line}`), `  return <button onClick={${handler}}>{n}{s}</button>;`, "}", ""].join("\n");
const effect = "$effect(() => { console.log(n); });";
const bump = "const bump = () => { n += 1; return n; };";

const loaded = (handler: string): string => box("() => (n = 2)").replace("{n}{s}", `<img src="/a.png" onLoad={${handler}} />{n}{s}`);

const cases: readonly (readonly [string, string, readonly string[]])[] = [
  ["a run nothing follows has no try", box("() => { if (s) n = 1; else n = 2; }"), ["else ($dirty |= 1, n = 2);\n    $flush();\n"]],
  ["a run followed only by assignments of plain values has no try", box("() => { n = 1; s = 'a'; }"), ["($dirty |= 1, n = 1); ($dirty |= 2, s = 'a');\n    $flush();\n"]],
  ["a run something follows flushes in finally", box("() => { n = 1; console.log(n); }"), ["try {\n      ($dirty |= 1, n = 1); console.log(n);\n    } finally {\n      $flush();\n    }"]],
  ["a call that assigns and then goes on is guarded in its caller", box("() => { bump(); }", ["const bump = () => { n = 1; console.log(2); };"]), ["try {\n      bump();\n    } finally {"]],
  ["a `finally` that assigns after a `return`", box("async () => { try { return await fetch('/'); } finally { n = 2; } }"), ["{ try { try { return await fetch('/'); } finally { ($dirty |= 1, n = 2); } } finally { $flush(); } }"]],
  ["a `finally` that assigns after a throw", box("() => { try { s.at(0); } finally { n = 2; } }"), ["try {\n      try { s.at(0); } finally { ($dirty |= 1, n = 2); }\n    } finally {\n      $flush();\n    }"]],
  ["a call whose own `finally` assigns is guarded in its caller", box("() => { end(); }", ["const end = () => { try { s.at(0); } finally { n = 2; } };"]), ["try {\n      end();\n    } finally {"]],
  ["a `catch` that assigns, with nothing after it", box("() => { try { s.at(0); } catch { n = 2; } }"), ["catch { ($dirty |= 1, n = 2); }\n    $flush();\n"]],
  ["a nested block", box("() => [1].forEach((x) => { n += x })"), ["{ ($dirty |= 1, n += x); $flush(); }"]],
  ["a nested expression whose value is used", box("() => fetch('/').then((r) => (n = r.status))"), ["(r) => $flush((($dirty |= 1, n = r.status)))", "return $v;"]],
  ["a nested expression that goes on", box("() => { const f = () => String(n = 1); f(); }"), ["() => { try { return String(($dirty |= 1, n = 1)); } finally { $flush(); } }"]],
  ["an `await` with nothing assigned before it", box("async () => { await 0; n = 1; }"), ["{ await 0; ($dirty |= 1, n = 1); $flush(); }"]],
  ["an `await` in a loop that assigns", box("async () => { while (s) { await 0; n += 1; } }"), ["await $flush(0);"]],
  ["an `await` inside the assignment", box("async () => { n = await 1; }"), ["(n = await 1, $dirty |= 1)"]],
  ["a wrapper is one object at every use", box("() => { addEventListener('x', bump); removeEventListener('x', bump); }", [bump]), ["const $w_bump = () => ", "addEventListener('x', $w_bump); removeEventListener('x', $w_bump)"]],
  ["a wrapper named by a shorthand property", box("() => { console.log({ bump }); }", [bump]), ["{ bump: $w_bump }"]],
  ["an already-fired handler written in a wrapper needs no `this`", loaded("async function () { this.title; n = 1; }"), ["const $f1 = ($ev) => {\n    (async function", "naturalWidth > 0) $f1();"]],
  ["an already-fired handler that reads `arguments` gets the event", loaded("function () { console.log(arguments[0]); }"), ['$fire($e0, "load", $f1);']],
  ["an already-fired handler that destructures the event gets it", loaded("({ type }) => console.log(type)"), ['$fire($e0, "load", $f1);']],
  ["a wrapper keeps `this`", box("() => addEventListener('x', on)", ["function on() { n += 1; console.log(this); }"]), ["const $w_on = function () { try { return on.call(this); } finally { $flush(); } };"]],
  ["a wrapper keeps the `this` an arrow reads", box("() => addEventListener('x', on)", ["function on() { n += 1; [1].map(() => console.log(this)); }"]), ["return on.call(this); }"]],
  ["a wrapper leaves out the `this` of another function", box("() => addEventListener('x', on)", ["function on() { n += 1; [1].map(function () { console.log(this); }); }"]), ["return on(); }"]],
  ["state no effect reads is not compared", box("() => { s = 'a'; }", [effect]), ["($dirty |= 2, s = 'a')"]],
  ["state an effect reads is compared", box("() => { n = 1; }", [effect]), ["(Object.is(n, n = 1) || ($dirty |= 1))"]],
  ["`x = !x` always changes the state, so it is not compared", box("() => { n = (!(n)); }", [effect]), ["($dirty |= 1, n = (!(n)))"]],
  ["any other negation is compared", box("() => { n = !s; n = !!n; n ||= !n; }", [effect]), ["Object.is(n, n = !s)", "Object.is(n, n = !!n)", "Object.is(n, n ||= !n)"]],
  ["a postfix form whose value is used", box("() => { console.log(n++, ++n); }", [effect]), ["($old = n++, Object.is($old, n) || ($dirty |= 1), $old), (Object.is(n, ++n) || ($dirty |= 1), n)"]],
  ["a right side that assigns the same state", box("() => { n += bump(); }", [bump, effect]), ["($old = n + (bump()), Object.is(n, n = $old) || ($dirty |= 1))"]],
  ["a pattern and a loop head always set the bit", box("() => { [n] = [1]; for (n of [2]) s = 'b'; }", [effect]), ["($dirty |= 1, [n] = [1])", "for (n of [2]) { $dirty |= 1; ($dirty |= 2, s = 'b'); }"]],
  ["an effect with no call and no assignment has no loop", box("() => { n = 1; }", ["$effect(() => { document.title = n > 1 ? 'b' : 'a'; });"]), ["const $flush = () => {\n    const $mask = $dirty;"]],
  ["an effect reads what a client function named as a value reads", box("() => { n = 1; }", ["const show = () => console.log(n);", "$effect(() => { [1].forEach(show); });"]), ["(Object.is(n, n = 1) || ($dirty |= 1))", "if ($mask & 5) {"]],
];
const cleanup = box("() => { n += 1; }", ["let last = $state(0);", "$effect(() => { document.title = n > last ? 'b' : 'a'; return () => { document.title = ''; last = n; }; });"]).replace("{s}", "{last}");

const rows = [
  "export function Box({ rows }: { rows: { id: string }[] }) {",
  "  let n = $state(0);",
  "  let m = $state(0);",
  "  return <ul onClick={() => { n += 1; m = n; }}>{rows.map((row, i) => <li>",
  "    {n > i && <b title={String(i + m)}>{n > i + 1 && <i title={String(i + n)}>x</i>}{m > i && <u title={row.id + i + m}>y</u>}</b>}",
  "  </li>)}</ul>;",
  "}",
  "",
].join("\n");

const emitter = openEmitter("runs", {
  "rows.tsx": rows,
  "cleanup.tsx": cleanup,
  ...Object.fromEntries(cases.map(([, source], index) => [`${index}.tsx`, source])),
});
after(() => {
  emitter.close();
  removeSite("runs");
});

describe("runs in emit-client", () => {
  cases.forEach(([name, , parts], index) => {
    test(name, () => {
      const { client, diagnostics } = emitter.emit(`${index}.tsx`, { pageModule: false });
      assert.deepEqual(diagnostics, []);
      for (const part of parts) assert.ok(client?.code.includes(part), `${part}\nis not in\n${client?.code}`);
    });
  });

  test("the conditions of a branch and its side read each loop value of an element once between them", () => {
    const { client } = emitter.emit("rows.tsx", { pageModule: false });
    const code = client?.code ?? "";
    transformSync(code, { loader: "ts" });
    const reads = [...code.matchAll(/\+?\$e\d+\.dataset\.[iv]/g)].map(([read]) => read);
    assert.deepEqual(reads, ["+$e0.dataset.i", "+$e1.dataset.i", "+$e2.dataset.i", "$e2.dataset.v"]);
  });

  test("a cleanup that assigns state does not re-enter the flush: each run has its cleanup", () => {
    const { client } = emitter.emit("cleanup.tsx", { pageModule: false });
    const { code } = transformSync(client?.code ?? "", { loader: "ts" });
    const elements = new Map<string, { textContent?: unknown; childNodes: readonly unknown[]; lastChild: unknown; querySelector: () => null }>();
    let press = (): void => {};
    const root = {
      querySelector(selector: string) {
        const element = elements.get(selector) ?? {
          childNodes: [],
          querySelector: () => null,
          get lastChild() {
            return this;
          },
        };
        elements.set(selector, element);
        return element;
      },
      addEventListener(_type: string, listener: () => void) {
        press = listener;
      },
    };
    const titles: string[] = [];
    const document = {
      set title(value: string) {
        titles.push(value);
      },
    };
    const attach = new Function("document", `${code.replace(/export (?=function)|export \{[^}]*\};?/g, "")}\nreturn $Box;`)(document) as (root: unknown) => void;
    attach(root);
    assert.deepEqual(titles.splice(0), ["a"]);
    press();
    assert.deepEqual(titles.splice(0), ["", "a", "", "a"]);
    assert.deepEqual([...elements.values()].map((element) => element.textContent), [1, 1]);
    press();
    assert.deepEqual(titles.splice(0), ["", "a", "", "a"]);
    assert.deepEqual([...elements.values()].map((element) => element.textContent), [2, 2]);
  });
});
