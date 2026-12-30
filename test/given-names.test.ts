import assert from "node:assert/strict";
import { after, describe, test } from "node:test";
import { openEmitter } from "./helpers/emit.ts";
import { removeSite } from "./helpers/site.ts";

const popup =
  'import type { Children } from "statosphere";\nfunction Popup({ children }: { children: (given: { mark: string }) => Children }) {\n  let mark = $state("a");\n  return <div><b onClick={() => (mark = "b")}>b</b><section>{children({ mark })}</section></div>;\n}\n';

const leaves: Readonly<Record<string, string>> = {
  handler: 'function Leaf({ textOf }: { textOf: (n: number) => string }) {\n  let said = $state("");\n  return <button type="button" onClick={() => (said = textOf(1))}>{said}</button>;\n}\n',
  text: "function Leaf({ textOf }: { textOf: (n: number) => string }) {\n  return <i>{textOf(1)}</i>;\n}\n",
  effect: "function Leaf({ textOf }: { textOf: (n: number) => string }) {\n  $effect(() => { document.title = textOf(1); });\n  return <i>x</i>;\n}\n",
};

const props: Readonly<Record<string, readonly [parameter: string, read: string]>> = {
  "a name": ["{ mark, all }: { mark: string; all: string[] }", "mark"],
  "a default": ['{ mark = "z", all }: { mark?: string; all: string[] }', "mark"],
  "another name": ["{ mark: own, all }: { mark: string; all: string[] }", "own"],
  "the whole": ["props: { mark: string; all: string[] }", "props.mark"],
  "the rest": ["{ all, ...rest }: { mark: string; all: string[] }", "rest.mark"],
};

const functions: Readonly<Record<string, (read: string) => readonly [body: string, value: string]>> = {
  "in place": (read) => ["", `(n) => ${read} + n`],
  "by name": (read) => [`const told = (n: number) => ${read} + n;`, "told"],
  "from a constant": (read) => [`const kept = ${read} + "!";`, "(n) => kept + n"],
  "from a derived value": (read) => [`const kept = $derived(${read} + "!");`, "(n) => kept + n"],
};

const roots: Readonly<Record<string, (leaf: string, read: string) => string>> = {
  alone: (leaf) => `<p>${leaf}</p>`,
  "a title": (leaf, read) => `<p title={${read}}>${leaf}</p>`,
  "a text": (leaf, read) => `<p>${leaf}<b>{${read}}</b></p>`,
  "a side": (leaf, read) => `<p>{${read} !== "" && ${leaf}}</p>`,
  "rows of the build": (leaf) => `<p>{["a", "b"].map((one) => <u key={one}>${leaf}</u>)}</p>`,
  "a handler": (leaf) => `<p onClick={() => console.log("p")}>${leaf}</p>`,
};

const uses: readonly string[] = [
  'function App() {\n  let mark = $state("a");\n  return <main><b onClick={() => (mark = "b")}>b</b><Holder mark={mark} all={[]} /></main>;\n}\nexport default () => <App />;\n',
  "export default () => <Popup>{({ mark }) => <div><Holder mark={mark} all={[]} /></div>}</Popup>;\n",
];

const pick = <Value>(values: readonly Value[], at: number): Value => values[at % values.length] as Value;

// Each prop with each function and each root. Who calls the function and who gives the state take turns.
const cases = Object.entries(props)
  .flatMap(([prop, [parameter, read]]) => Object.entries(functions).flatMap(([made, make]) => Object.entries(roots).map(([root, write]) => ({ prop, parameter, read, made, make, root, write }))))
  .map(({ prop, parameter, read, made, make, root, write }, at) => {
    const [leaf, called] = pick(Object.entries(leaves), at + Math.floor(at / 6));
    const [body, value] = make(read);
    const holder = `function Holder(${parameter}) {\n  ${body}\n  return ${write(`<Leaf textOf={${value}} />`, read)};\n}\n`;
    return { name: `${leaf}, ${prop}, ${made}, ${root}`, source: `${popup}${called}${holder}${pick(uses, Math.floor(at / 3))}` };
  });

describe("a function that reads a live prop", () => {
  const emitter = openEmitter("given-names", Object.fromEntries(cases.map(({ source }, at) => [`case-${at}.tsx`, source])));
  after(() => {
    removeSite("given-names");
    emitter.close();
  });

  test("finds all it reads in the script, whatever the component has beside it", () => {
    const refused = cases.flatMap(({ name }, at) => emitter.emit(`case-${at}.tsx`).diagnostics.map(({ code, message }) => `${name}: ${code} ${message}`));
    assert.deepEqual(refused, []);
  });
});
