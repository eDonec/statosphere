import assert from "node:assert/strict";
import { after, describe, test } from "node:test";
import { openEmitter } from "./helpers/emit.ts";

const parts = `function Part({ n }: { n: number }) {
  const id = $id();
  return <i id={id}>{n}</i>;
}
function Own({ n }: { n: number }) {
  let s = $state($id());
  return <b id={$id()} onClick={() => (s = s + 1)}>{s}{n}</b>;
}
const Ids = $context<{ id: string | undefined }>({ id: undefined });
function Named({ id }: { id?: string }) {
  const own = id ?? $id();
  return <label for={own}><input id={own} /></label>;
}
function Reader() {
  const { id } = $use(Ids);
  const own = id ?? $id();
  return <label for={own}><input id={own} /></label>;
}
function Early({ id, none }: { id?: string; none?: boolean }) {
  if (none) return <i title={id}>none</i>;
  const own = id ?? $id();
  return <label for={own}><input id={own} /></label>;
}
function Called({ id }: { id?: string }) {
  const own = id ?? ["x"].map((x) => $id() + x).join("");
  return <input id={own} />;
}
function Derived({ id }: { id?: string }) {
  const own = $derived(id ?? $id());
  return <input id={own} />;
}
function Row({ id, n }: { id: string; n: number }) {
  return <p id={id}>{n}</p>;
}
`;
const box = (jsx: string, body = ""): string =>
  `${parts}export function Box() {\n  let items = $state([{ id: 1, parts: [1] }]);\n  let on = $state(false);\n  ${body}\n  return <div><button onClick={() => { items = [...items, { id: 2, parts: [] }]; on = !on; }}>a</button>${jsx}</div>;\n}\n`;
const row = (jsx: string): string => box(`{items.map((item) => ${jsx})}`);
const component = /Make the row, or the element that needs the id, a component of its own/;
const constant = /Write `const id = \$id\(\);` in the body of the component/;

const cases: readonly (readonly [string, string, RegExp | undefined, string?])[] = [
  ["in an element of a row", row("<p key={item.id}><label for={$id()}>l</label>{item.id}</p>"), component],
  ["on the root of a row", row('<p key={item.id} id={"x" + $id()}>{item.id}</p>'), component],
  ["as the text of a row", row("<p key={item.id}>{$id()}</p>"), component],
  ["in a row of a list in a row", row("<p key={item.id}>{item.parts.map((part) => <b key={part} id={$id()}>{part}</b>)}</p>"), component],
  ["in a condition of a row", row("<p key={item.id}>{item.id > 1 && <b id={$id()}>x</b>}</p>"), component],
  ["in a handler of a row", row("<p key={item.id} onClick={() => console.log($id())}>{item.id}</p>"), component],
  ["as a prop of the component of a row", row("<Row key={item.id} id={$id()} n={item.id} />"), component],
  ["beside state in an attribute", box("<b id={$id() + (on ? 1 : 2)}>x</b>"), constant],
  ["in a derived constant that follows state", box("<b>{d}</b>", "const d = $derived($id() + on);"), constant],
  ["in a handler", box("<b onClick={() => console.log($id())}>x</b>"), constant],
  ["in a function that a handler calls", box("<b onClick={go}>x</b>", "const go = () => console.log($id());"), constant],
  ["in an effect", box("<b>x</b>", "$effect(() => { console.log($id(), on); });"), constant],
  ["in the component of a row", row("<Part key={item.id} n={item.id} />"), undefined],
  ["in a component in a row, with state of its own", row("<p key={item.id}><Own n={item.id} /></p>"), undefined],
  ["in a constant that rows and handlers read", box("{items.map((item) => <p key={item.id} class={id} onClick={() => console.log(id)}>{item.id}</p>)}", "const id = $id();"), undefined],
  ["in a condition", box("{on && <b id={$id()}>x</b>}"), undefined],
  ["in a list of the build", box('{["a"].map((x) => <p id={$id()}>{x}</p>)}'), undefined],
  ["in a constant that follows a prop", box("<Named id={on ? \"a\" : undefined} />"), undefined],
  ["in a constant that follows a field of a context", box("<Ids.Provider value={{ id: on ? \"a\" : undefined }}><Reader /></Ids.Provider>"), undefined],
  ["in a constant after a `return` that comes first", box("<Early id={on ? \"a\" : undefined} /><Early id={on ? \"b\" : undefined} none />"), undefined],
  ["in a function in a constant that follows a prop", box("<Called id={on ? \"a\" : undefined} />"), constant],
  ["in a `$derived` that follows a prop", box("<Derived id={on ? \"a\" : undefined} />"), constant],
  ["in a constant that follows a prop, in a row", row("<Named key={item.id} id={on ? \"a\" : undefined} />"), /const made = \$id\(\);\nconst own = \$derived\(id \?\? made\);/, "SS1105"],
  ["as the first value of state", box("<b id={s}>{on ? 1 : 2}</b>", "let s = $state($id());"), undefined],
];

describe("`$id()`", () => {
  const emitter = openEmitter("client-ids", Object.fromEntries(cases.map(([, source], index) => [`${index}.tsx`, source])));
  after(() => emitter.close());
  cases.forEach(([name, , fix, code = "SS1900"], index) => {
    test(`${name} ${fix === undefined ? "compiles, and stays out of the script" : "is refused"}`, () => {
      const { diagnostics, client } = emitter.emit(`${index}.tsx`, { pageModule: false });
      assert.deepEqual(diagnostics.map(({ code }) => code), fix === undefined ? [] : [code], diagnostics.map(({ message }) => message).join("\n"));
      if (fix !== undefined) assert.match(diagnostics[0]?.fix ?? "", fix);
      assert.doesNotMatch(client?.code ?? "", /\$id\(/);
    });
  });
});
