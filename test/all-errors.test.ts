import assert from "node:assert/strict";
import { after, describe, test } from "node:test";
import { build } from "../src/build/index.ts";
import type { Diagnostic } from "../src/compiler/diagnostics/index.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { type Emitter, openEmitter } from "./helpers/emit.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const five = `export function Todo() {
  let items = $state<{ id: number; text: string }[]>([]);
  let user = $state({ name: "Ada" });
  const { name } = user;
  function log() {
    console.log(items.length);
  }
  $effect(log, [items]);
  return (
    <div className="todo">
      <p>{name}</p>
      <button onClick={() => items.push({ id: 1, text: "x" })}>Add</button>
      <ul>{items.map((item) => <li><button onClick={() => (items = items.filter((other) => other !== item))}>{item.text}</button></li>)}</ul>
    </div>
  );
}
`;

const list = (type: string, item = "item", text = "x"): string =>
  `export function Rows() {\n  let rows = $state<(${type})[]>([]);\n  return <ul onClick={() => (rows = [])}>{rows.map((${item}) => <li>{${JSON.stringify(text)}}</li>)}</ul>;\n}\n`;

const keys: readonly (readonly [name: string, source: string, fix: RegExp])[] = [
  ["text", list("string"), /^<li key=\{item\}>, if no two rows have the same `item`\.$/],
  ["number", list("number", "n"), /^<li key=\{n\}>, /],
  ["text or number", list('"a" | "b" | 3', "one"), /^<li key=\{one\}>, /],
  ["an `id`", list("{ name: string; id: number }", "row"), /^<li key=\{row\.id\}>$/],
  ["a field of a union", list('{ kind: "a"; slug: string } | { kind: "b"; slug: number }'), /^<li key=\{item\.slug\}>$/],
  ["a function with an `id`", list("{ (): void; id: number | string }"), /^Give `<li>` a `key`|^<li key=\{item\.id\}>$/],
  ["a `key`", list("{ name: string; key: string | number; id: { n: number } }"), /^<li key=\{item\.key\}>$/],
  ["a `slug`", list("{ slug: string; name: string }"), /^<li key=\{item\.slug\}>$/],
  ["a `name`", list("{ name: string }"), /^<li key=\{item\.name\}>$/],
  ["a name in a pattern", list("{ id: number; name: string }", "{ name, id: at }"), /^<li key=\{at\}>$/],
  ["nothing to name it by", list("{ width: number; id?: number }"), /^Give `<li>` a `key` that is a string or a number, taken from `item`, that no other row has\.$/],
  ["a projection", 'const posts = [{ slug: "a" }];\nexport function Rows() {\n  let q = $state("");\n  return <ul onClick={() => (q = "a")}>{posts.filter((post) => post.slug.includes(q)).map((post) => <li>{post.slug}</li>)}</ul>;\n}\n', /^<li key=\{post\.slug\}>$/],
];

const box = (body: string, before = "", root = "<button onClick={() => (n += 1)}>{n}</button>"): string => `${before}export function Box() {\n  let n = $state(0);\n  ${body}\n  return ${root};\n}\n`;

const lifecycle: readonly (readonly [name: string, body: string, at: string, message: RegExp, fix: string])[] = [
  ["a list", "$effect(() => console.log(n), [n]);", "[n]", /^`\$effect` takes one function and no list of dependencies\.\nThe compiler finds the state the function reads/, "$effect(() => console.log(n));"],
  ["a name", "const log = () => console.log(n);\n  $effect(log);", "log);", /^`\$effect` takes one function, written in place\.\n/, "$effect(() => log());"],
  ["nothing", "$client();", "$client", /^`\$client` takes one function, written in place, and nothing else\.\n/, "$client(() => { … });"],
  ["a list for `$client`", "$client(() => console.log(1), []);", "[]", /^`\$client` takes one function and no list of dependencies\.\nThe function runs once/, "$client(() => console.log(1));"],
];

const numbers: readonly (readonly [name: string, type: string, read: string, codes: readonly string[]])[] = [
  ["an array", "string[]", "values[n]", []],
  ["an array that may be absent", "string[] | null", "values?.[n] ?? \"\"", []],
  ["a tuple", "readonly [string, string]", "values[n]", []],
  ["an array of an object", "{ of: string[]; secret: Date }", "values.of[n]", []],
  ["an array of what JSON cannot hold", "Date[]", "values[n]?.getTime()", ["SS1131"]],
  ["an object", "Record<number, string>", "values[n]", ["SS1130"]],
  ["an array or an object", "string[] | Record<number, string>", "values[n]", ["SS1130"]],
];

const handlers: readonly (readonly [name: string, value: string, codes: readonly string[]])[] = [
  ["an import", "undo", []],
  ["a function of the module", "local", []],
  ["a constant of the module that a call made", "made", []],
  ["a `let` of the module", "last", ["SS1200"]],
  ["a member of an import", "actions.undo", ["SS1200"]],
  ["a call", "make()", ["SS1200"]],
];

const hooks: readonly (readonly [name: string, source: string, first: string, fix: string])[] = [
  ["useState", "const [items, setItems] = useState([]);", "`useState` is `$state`.", "let items = $state([]);\nThen `items = …` replaces `setItems(…)`."],
  ["useState", "const [items, setItems] = useState<string[]>(() => []);", "`useState` is `$state`.", "let items = $state<string[]>([]);\nThen `items = …` replaces `setItems(…)`."],
  ["useReducer", "const [state, send] = useReducer(reduce, { n: 0 });", "`useReducer` is `$state` and a function.", "let state = $state({ n: 0 });\nThen `state = reduce(state, action)` replaces `send(action)`."],
  ["useEffect", "useEffect(() => { console.log(1); }, [n]);", "`useEffect` is `$effect`.", "$effect(() => { console.log(1); });"],
  ["useEffect", "useEffect(() => { console.log(1); }, []);", "`useEffect` is `$effect`.", "$client(() => { console.log(1); });\n`$client` runs once, when the component starts, as an empty list asked for."],
  ["useEffect", "useEffect(() => { return () => {}; }, []);", "`useEffect` is `$effect`.", "$effect(() => { return () => {}; });"],
  ["useLayoutEffect", "useLayoutEffect(() => {});", "`useLayoutEffect` is `$effect`.", "$effect(() => {});"],
  ["useInsertionEffect", "useInsertionEffect(() => {});", "`useInsertionEffect` is `$effect`.", "$effect(() => {});"],
  ["useMemo", "const twice = useMemo(() => n * 2, [n]);", "`useMemo` is `$derived`.", "const twice = $derived(n * 2);"],
  ["useCallback", "const add = useCallback(() => (n += 1), []);", "`useCallback` is a plain function.", "const add = () => (n += 1);"],
  ["useRef", "const timer = useRef<number>(0);", "`useRef` is `$ref` for an element, and `$state` for a value.", "let timer = $state<number>(0);\nRead and assign `timer` where the code has `timer.current`. A value that one `$effect` alone uses can be a `let` inside its function."],
  ["useRef", "const field = useRef<HTMLInputElement>(null);", "`useRef` is `$ref` for an element, and `$state` for a value.", "const field = $ref<HTMLInputElement>();\nKeep `ref={field}` on the element, and read `field` where the code reads `field.current`."],
  ["useContext", "const theme = useContext(Theme);", "`useContext` is `$use`.", "const theme = $use(Theme);"],
  ["useId", "const id = useId();", "`useId` is `$id`.", "const id = $id();"],
];

const others: readonly (readonly [name: string, source: string])[] = [
  ["useSyncExternalStore", box("const count = useSyncExternalStore(subscribe, read);", "const subscribe = () => () => {};\nconst read = () => 1;\n")],
  ["useTransition", box("const [busy, start] = useTransition();\n  const go = () => start(() => (n += 1));", "", "<button onClick={go} disabled={busy}>{n}</button>")],
  ["useDeferredValue", box("const later = useDeferredValue(n);", "", "<button onClick={() => (n += 1)} title={String(later)}>{n}{later}</button>")],
  ["useImperativeHandle", box("useImperativeHandle(null, () => ({ open() { n = 1; } }));")],
  ["forwardRef", "const Field = forwardRef<HTMLInputElement>((props, ref) => <input ref={ref} onInput={() => {}} />);\nexport function Form() {\n  let n = $state(0);\n  return <form onClick={() => (n += 1)}><Field value={n} /></form>;\n}\n"],
  ["memo", "const Row = memo(({ n }: { n: number }) => { return <li>{n}</li>; });\nexport function List() {\n  let rows = $state([1]);\n  return <ul onClick={() => (rows = [2])}>{rows.map((n) => <Row key={n} n={n} />)}</ul>;\n}\n"],
  ["lazy", box("", 'const Chart = lazy(() => import("./chart.tsx"));\n', '<div onClick={() => (n += 1)}><Chart n={n} load="visible" /></div>')],
  ["Suspense", box("", "", "<Suspense fallback={<p>{n}</p>}><button onClick={() => (n += 1)}>{n}</button></Suspense>")],
  ["Fragment", box("", "", "<Fragment><button onClick={() => (n += 1)}>{n}</button></Fragment>")],
  ["createPortal", box("", "", "<div onClick={() => (n += 1)}>{createPortal(<p>{n}</p>, document.body)}</div>")],
  ["StrictMode", box("", "", "<StrictMode><button onClick={() => (n += 1)}>{n}</button></StrictMode>")],
  ["createContext", box("const theme = $use(Theme);", 'const Theme = createContext("light");\n', "<Theme.Provider value={n}><button onClick={() => (n += 1)}>{n}{theme}</button></Theme.Provider>")],
];

const files: Record<string, string> = { "five.tsx": five, "chart.tsx": "export default function Chart() {\n  return <p>x</p>;\n}\n" };
keys.forEach(([, source], index) => {
  files[`keys/${index}.tsx`] = source;
});
lifecycle.forEach(([, body], index) => {
  files[`lifecycle/${index}.tsx`] = box(body);
});
const reduce = "const reduce = (state: { n: number }, action: number) => ({ n: state.n + action });\n";
const context = 'const Theme = $context("light");\n';
hooks.forEach(([, body], index) => {
  files[`hooks/${index}.tsx`] = box(body, `${body.includes("reduce") ? reduce : ""}${body.includes("Theme") ? context : ""}`);
});
others.forEach(([name, source], index) => {
  files[`others/${index}.tsx`] = `import { ${name} } from "${name === "createPortal" ? "react-dom" : "react"}";\n${source}`;
});
numbers.forEach(([, type, read], index) => {
  files[`numbers/${index}.tsx`] = `export function Box({ values }: { values: ${type} }) {\n  let n = $state(0);\n  return <button onClick={() => (n += 1)}>{${read}}</button>;\n}\n`;
});
handlers.forEach(([, value], index) => {
  files[`handlers/${index}.tsx`] = `import { undo } from "./actions.ts";\nimport * as actions from "./actions.ts";\nconst local = () => alert(1);\nconst make = () => local;\nconst made = make();\nlet last: () => void = local;\nexport const all = [undo, actions, local, make, made, (last = made)];\nexport const Box = () => <button onClick={${value}}>x</button>;\n`;
});
Object.assign(files, {
  "handlers/actions.ts": "export const undo = (): void => alert(1);\n",
  "react/namespace.tsx": 'import React from "react";\nexport function Box() {\n  const [n, setN] = React.useState(0);\n  return <React.Fragment><button onClick={() => setN(n + 1)}>{n}</button></React.Fragment>;\n}\n',
  "react/hook.tsx": 'import { useState } from "react";\nfunction useCount() {\n  const [n, setN] = useState(0);\n  return { n, add: () => setN(n + 1) };\n}\nexport function Box() {\n  const count = useCount();\n  let open = $state(false);\n  return <button onClick={() => { count.add(); open = true; }} hidden={open}>{count.n}</button>;\n}\n',
  "react/shared.tsx": 'import { memo, useState } from "react";\nexport const Row = memo(({ n }: { n: number }) => <li>{n}</li>);\nexport function useCount() {\n  const [n, setN] = useState(0);\n  return { n, setN };\n}\n',
  "react/uses.tsx": 'import { Row, useCount } from "./shared.tsx";\nexport function List() {\n  let rows = $state([1]);\n  const count = useCount();\n  return <ul onClick={() => { rows = [2]; count.setN(1); }}>{rows.map((n) => <Row key={n} n={n} />)}</ul>;\n}\n',
  "react/with-others.tsx": 'import { useState } from "react";\nexport function Box() {\n  const [n, setN] = useState(0);\n  let items = $state([1]);\n  return <button className="x" onClick={() => { items.push(n); setN(1); }}>{items.length}</button>;\n}\n',
  "client/handler.tsx": box("", "", "<button onClick={() => { n = 1; console.log(<b onClick={() => {}}>{n}</b>); }}>{n}</button>"),
  "client/effect.tsx": box("$effect(() => { console.log(n, <b>a</b>, <>x</>); });"),
  "client/function.tsx": box("const show = () => { console.log(<b>a</b>); n += 1; };", "", "<button onClick={show}>{n}</button>"),
  "client/given.tsx": `function Child({ onPick }: { onPick: () => void }) {\n  return <button onClick={onPick}>x</button>;\n}\n${box("", "", "<div><Child onPick={() => { n = 1; console.log(<b>a</b>); }} />{n}</div>")}`,
  "headless/null.tsx": "export function Track() {\n  $effect(() => { console.log(1); });\n  $client(() => { console.log(2); });\n  return null;\n}\n",
  "headless/text.tsx": 'export const Track = () => {\n  let n = $state(0);\n  $client(() => { n = 1; });\n  return "x";\n};\n',
  "headless/none.tsx": "export function Track() {\n  $effect(() => { console.log(1); });\n}\n",
  "headless/helper.tsx": "export function track() {\n  $effect(() => { console.log(1); });\n  return null;\n}\n",
  "checked.tsx": "export function Box() {\n  let q = $state<boolean | undefined>(undefined);\n  return <input type=\"checkbox\" checked={q} onChange={(e) => (q = e.currentTarget.checked)} />;\n}\n",
  "live/child.tsx": "export function Child({ open }: { open: boolean }) {\n  return <button onClick={() => { open = false; }}>{String(open)}</button>;\n}\n",
  "live/parent.tsx": 'import { Child } from "./child.tsx";\nexport function Parent() {\n  let open = $state(true);\n  return <div onClick={() => (open = !open)}><Child open={open} /></div>;\n}\n',
});

const emitter: Emitter = openEmitter("all-errors", files);
after(() => {
  // Not `close`, which reads the output for names: these modules stand beside ones that are refused.
  emitter.session.close();
  removeSite("all-errors");
});
const found = (file: string): readonly Diagnostic[] => emitter.emit(file, { pageModule: false }).diagnostics;
const codes = (file: string): string[] => found(file).map(({ code }) => code).sort();

describe("one run reports every error", () => {
  test("of one component", () => {
    assert.deepEqual(codes("five.tsx"), ["SS1010", "SS1102", "SS1105", "SS1151", "SS1301"]);
  });

  test("of two modules that each hold a form that is not compiled", async () => {
    const effect = (name: string): string => `export function ${name}() {\n  $effect(async () => {});\n  return <p>x</p>;\n}\n`;
    const root = writeSite("all-errors-build", {
      ...devFiles,
      "src/a.tsx": effect("A"),
      "src/b.tsx": effect("B"),
      "src/pages/index.tsx": 'import { A } from "../a.tsx";\nimport { B } from "../b.tsx";\nexport default function Page() {\n  return <main><A /><B /></main>;\n}\n',
    });
    try {
      const { ok, diagnostics } = await build({ root });
      assert.equal(ok, false);
      assert.deepEqual(diagnostics.map(({ code, file }) => [code, file]).sort(), [["SS1900", "src/a.tsx"], ["SS1900", "src/b.tsx"]]);
    } finally {
      removeSite("all-errors-build");
    }
  });
});

describe("the key SS1301 suggests follows the type of the item", () => {
  keys.forEach(([name, , fix], index) => {
    test(name, () => {
      const [first, ...more] = found(`keys/${index}.tsx`);
      assert.deepEqual([first?.code, more], ["SS1301", []]);
      assert.match(first?.fix ?? "", fix);
    });
  });
});

describe("SS1151", () => {
  lifecycle.forEach(([name, , at, message, fix], index) => {
    test(name, () => {
      const file = `lifecycle/${index}.tsx`;
      const [first, ...more] = found(file);
      assert.deepEqual([first?.code, more], ["SS1151", []]);
      assert.match(first?.message ?? "", message);
      assert.equal(first?.fix, fix);
      assert.ok((files[file] as string).slice(first?.start).startsWith(at));
    });
  });
});

describe("a number as a key", () => {
  numbers.forEach(([name, , , expected], index) => {
    test(`of ${name}`, () => assert.deepEqual(codes(`numbers/${index}.tsx`), expected));
  });
});

describe("a handler of an element by name", () => {
  handlers.forEach(([name, , expected], index) => {
    test(name, () => assert.deepEqual(codes(`handlers/${index}.tsx`), expected));
  });
});

describe("SS1020", () => {
  hooks.forEach(([name, , first, fix], index) => {
    test(`${name}, which nothing declares (${index})`, () => {
      const [only, ...more] = found(`hooks/${index}.tsx`);
      assert.deepEqual([only?.code, more], ["SS1020", []]);
      assert.equal(only?.message.split("\n")[0], first);
      assert.equal(only?.fix, fix);
    });
  });

  others.forEach(([name], index) => {
    test(`${name}, imported, and nothing that follows from it`, () => {
      const [only, ...more] = found(`others/${index}.tsx`);
      assert.deepEqual([only?.code, more], ["SS1020", []]);
      assert.ok(only?.message.startsWith(`\`${name}\` is `), only?.message);
      assert.equal(only?.start, "import { ".length);
    });
  });

  test("a member of a default import, once for each name", () => {
    assert.deepEqual(found("react/namespace.tsx").map(({ code, message }) => [code, message.slice(0, message.indexOf(" is "))]), [["SS1020", "`useState`"], ["SS1020", "`Fragment`"]]);
  });

  test("a function of the module that calls a hook takes its callers with it", () => {
    assert.deepEqual(codes("react/hook.tsx"), ["SS1020"]);
  });

  test("a module that uses what another one made with React says nothing of it", () => {
    assert.deepEqual(codes("react/shared.tsx"), ["SS1020", "SS1020"]);
    assert.deepEqual(codes("react/uses.tsx"), []);
  });

  test("the errors that do not follow from it are reported beside it", () => {
    assert.deepEqual(codes("react/with-others.tsx"), ["SS1010", "SS1020", "SS1102"]);
  });
});

describe("JSX in client code is SS1134 where it stands", () => {
  for (const [name, at] of [["handler", ["<b onClick"]], ["effect", ["<b>a", "<>x"]], ["function", ["<b>a"]], ["given", ["<b>a"]]] as const) {
    test(name, () => {
      const file = `client/${name}.tsx`;
      const diagnostics = found(file);
      assert.deepEqual(diagnostics.map(({ code }) => code), at.map(() => "SS1134"));
      diagnostics.forEach(({ start, fix }, index) => {
        assert.ok((files[file] as string).slice(start).startsWith(at[index] as string));
        assert.match(fix ?? "", /client code cannot create HTML/);
      });
    });
  }
});

describe("a component that starts something and returns no element", () => {
  for (const [name, at] of [["null", "null"], ["text", '"x"'], ["none", "Track"]] as const) {
    test(`is SS1001 (${name})`, () => {
      const file = `headless/${name}.tsx`;
      const [only, ...more] = found(file);
      assert.deepEqual([only?.code, more], ["SS1001", []]);
      assert.equal((files[file] as string).slice(only?.start, only?.end), at);
    });
  }

  test("a function with another name is no component", () => {
    assert.deepEqual(codes("headless/helper.tsx"), ["SS1900"]);
  });
});

test("a control of the wrong type is SS1142 alone", () => {
  assert.deepEqual(codes("checked.tsx"), ["SS1142"]);
});

test("the fix of SS1141 names a handler of the parent first", () => {
  const [only] = found("live/child.tsx");
  assert.equal(only?.code, "SS1141");
  assert.match(only?.fix ?? "", /^Take a handler from the parent, call it with the new value, such as `onOpenChange\(…\)`/);
});
