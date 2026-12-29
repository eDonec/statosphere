import assert from "node:assert/strict";
import { after, describe, test } from "node:test";
import { isParenthesizedExpression, type Node, walk } from "../src/compiler/ts/nodes.ts";
import { openEmitter } from "./helpers/emit.ts";

const head = 'type Word = "a" | "b";\nenum Tone { Calm, Loud }\ndeclare const some: Word;\nfunction first<V>(value: V): V {\n  return value;\n}\ntype Id = string & { readonly __brand: "Id" };\ntype Px = number & { readonly __unit: "px" };\ndeclare const mark: Id;\ndeclare const wide: Px;\ndeclare function empty<V>(): V[];\ndeclare function boxed<V>(value?: V): { value: V | null };\ndeclare const pair: <A, B>(a: A, b: B) => [A, B];\n';

// The declaration, what is read, and the type of the read.
const reads: readonly (readonly [string, string, string])[] = [
  ["let x = $state(false)", "x", "boolean"],
  ["let x = $state(true)", '!x && "a"', '"a" | false'],
  ["let x: boolean = $state(false)", '!x && "a"', '"a" | false'],
  ["let x = $state<boolean>(false)", '!x && "a"', '"a" | false'],
  ["let x: string | null = $state(null)", "x", "string | null"],
  ["let x: string | null = $state(null)", "x && x.length", 'number | "" | null'],
  ["let x = $state<string | null>(null)", "x && x.length", 'number | "" | null'],
  ["let x: { a: number } | null = $state(null)", "x && x.a", "number | null"],
  ["let x: number | undefined = $state(1)", "x", "number | undefined"],
  ["let x = $state<string | undefined>()", "x", "string | undefined"],
  ["let x = $state<string>()", "x", "string | undefined"],
  ['let x: Word = $state("a")', 'x === "b"', "boolean"],
  ['let x: Word = $state("a")', "x", "Word"],
  ['let x = $state<Word>("a")', "x", "Word"],
  ["let x = $state(some)", "x", "Word"],
  ["let x = $state(Tone.Calm)", "x", "Tone"],
  ['let x = $state("")', "x", "string"],
  ["let x = $state(0)", "x", "number"],
  ["let x = $state(given)", "x", "boolean"],
  ["let x = $state({ open: false, name: null })", "x", "{ open: boolean; name: null; }"],
  ["let x: string[] = $state([])", "x", "string[]"],
  ["let x: (n: number) => number = $state((n) => n + 1)", "x", "(n: number) => number"],
  ["let x: T | null = $state(null)", "x", "T | null"],
  ["let x = $state(own)", "x", "T"],
  ["let x = $state<T | null>(null)", "x", "T | null"],
  ["let x = $state(null)", "x", "null"],
  ["let x = $state(undefined)", "x", "undefined"],
  ["let x = $state([])", "x", "never[]"],
  ["let x = $state({})", "x", "{}"],
  ["let x = $state(word ?? null)", "x", "string | null"],
  ['let x = $state(word ?? "b")', "x", "string"],
  ['let x: [number, Word] = $state([1, "a"])', "x", "[number, Word]"],
  ['let x = $state("a" as const)', "x", '"a"'],
  ["let x = $state(() => 1)", "x", "() => 1"],
  ["let x = $state(first(false))", "x", "boolean"],
  ["let x: boolean | undefined = $state(undefined)", "x", "boolean | undefined"],
  ['let x = $state(some === "a" ? 1 : false)', "x", "number | boolean"],
  ['let x = $state(some === "a" ? "x" : null)', "x", "string | null"],
  ["let x: string[] = $state(empty())", "x", "string[]"],
  ["let x = $state<string[]>(empty())", "x", "string[]"],
  ["let x: { value: number | null } = $state(boxed())", "x", "{ value: number | null; }"],
  ['let x: [string, number | null] = $state(pair("a", null))', "x", "[string, number | null]"],
  ["let x: string[] = $state(Array.from(new Set()))", "x", "string[]"],
  ["let x = $state(mark)", "x", "Id"],
  ["let x = $state(wide)", "x", "Px"],
  ["let x = $state<Id>(mark)", "x", "Id"],
  ["let x: Id | null = $state(null)", "x", "Id | null"],
  ["let x = $state(kept)", "x", "K"],
  ["let x = $state(kept)", "x.length", "number"],
  ["let x = $state(false);\n  const y = $derived(!x)", "y", "boolean"],
  ["let x = $state(false);\n  const y = $derived(!x)", 'y && "a"', '"a" | false'],
  ["let x = $state(false);\n  const y = $derived(x ? 1 : null)", "y", "1 | null"],
];

// What a condition around the read says of it still counts, and a wrong first value is still an error.
const narrowed: readonly (readonly [string, string, string])[] = [
  ["let x: string | null = $state(null)", "x !== null ? (x) : 0", "string"],
  ["let x = $state(false)", "x && (x)", "true"],
];
const wrong: readonly (readonly [string, string, string?])[] = [
  ["let x: string = $state<string>()", "Type 'string | undefined' is not assignable to type 'string'."],
  ["let x: string = $state(1)", "Type 'number' is not assignable to type 'string'."],
  ["let x = $state<string>(1)", "Argument of type 'number' is not assignable to parameter of type 'string'.", "string"],
  ['let x = $state<Word>("c")', "Argument of type '\"c\"' is not assignable to parameter of type 'Word'."],
  ['let x: { a: number } = $state({ a: "b" })', "Type '{ a: string; }' is not assignable to type '{ a: number; }'."],
  ["let x: string[] = $state([1])", "Type 'number[]' is not assignable to type 'string[]'."],
];

// What gives back the type of its argument beside `$state`: each has a type of its own that no first value narrows.
const others: readonly (readonly [string, string])[] = [
  ["cart.open", "boolean"],
  ["cart.word", "Word"],
  ["typed.name", "string | null"],
  ["flag", "boolean"],
  ["live.on", "boolean"],
  ["loaded.value", "boolean"],
  ["maybe.value", "string | null"],
  ["fromStore", "boolean"],
  ["chained", '"a" | false'],
];

const component = (declaration: string, read: string): string =>
  `${head}export function A<T extends object, K extends string>({ given = false, own, word, kept }: { given?: boolean; own: T; word?: string; kept: K }) {\n  ${declaration};\n  const handler = () => { x = x; };\n  return <p title={String((${read}))} onClick={handler}>a</p>;\n}\n`;
const fileOf = (kind: string, at: number): string => `${kind}${at}.tsx`;

describe("the type of a state variable is the declared one wherever it is read", () => {
  const all = { read: reads, narrowed, wrong: wrong.map(([declaration]) => [declaration, "x"] as const) };
  const files = Object.entries(all).flatMap(([kind, rows]) => rows.map(([declaration, read], at) => [fileOf(kind, at), component(declaration, read)]));
  const emitter = openEmitter("state-types", Object.fromEntries(files));
  after(() => emitter.close());
  const { session } = emitter;
  const named = session.files();
  const treeOf = (file: string) => session.tree(named.find((path) => path.endsWith(`/${file}`)) ?? file);
  const problems = session.diagnostics();
  const problemsOf = (file: string): string[] => problems.filter((found) => found.file.endsWith(`/${file}`)).map(({ message }) => message);

  const typeIn = (file: string): string | undefined => {
    const inner: Node[] = [];
    walk(treeOf(file), (node) => {
      if (isParenthesizedExpression(node)) inner.push(node);
    });
    const found = session.types(inner.slice(-1))[0];
    return found && session.typeToString(found);
  };

  for (const [kind, rows] of [["read", reads], ["narrowed", narrowed]] as const) {
    rows.forEach(([declaration, read, type], at) => {
      test(`\`${declaration}\`, read as \`${read}\``, () => {
        const file = fileOf(kind, at);
        assert.equal(typeIn(file), type);
        assert.deepEqual(problemsOf(file), []);
      });
    });
  }
  wrong.forEach(([declaration, message, type], at) => {
    test(`\`${declaration}\` is an error`, () => {
      assert.deepEqual(problemsOf(fileOf("wrong", at)), [message]);
      if (type !== undefined) assert.equal(typeIn(fileOf("wrong", at)), type);
    });
  });
});

test("a store, a context, a resource and a derived constant of them are read with the declared type", () => {
  const source = `type Word = "a" | "b";
interface Cart { open: boolean; word: Word; name: string | null }
export const cart = $store({ open: false, word: "a" as Word });
export const typed: Cart = $store({ open: false, word: "a", name: null });
export const Flag = $context(false);
export const Live = $context.live<{ on: boolean }>();
export function A() {
  const flag = $use(Flag);
  const live = $use(Live);
  const loaded = $resource(async () => true, { initial: false });
  const maybe = $resource<string | null>(async () => "a", { initial: null });
  const fromStore = $derived(!cart.open);
  const chained = $derived(fromStore && "a");
  return <p>{String([${others.map(([read]) => `(${read})`).join(", ")}])}</p>;
}
`;
  const emitter = openEmitter("state-types-others", { "all.tsx": source });
  after(() => emitter.close());
  const { session } = emitter;
  const inner: Node[] = [];
  walk(session.tree(session.files().find((path) => path.endsWith("/all.tsx")) ?? "all.tsx"), (node) => {
    if (isParenthesizedExpression(node)) inner.push(node);
  });
  assert.deepEqual(session.types(inner).map((type) => session.typeToString(type)), others.map(([, type]) => type));
  assert.deepEqual(session.diagnostics().filter(({ file }) => file.endsWith("/all.tsx")), []);
});

test("a `style` may follow state and be `false`, `null` or `undefined`, for the types as for the compiler", () => {
  const styled = openEmitter("state-types-style", { "style.tsx": 'export function A() {\n  let on = $state(false);\n  return <p onClick={() => (on = !on)} style={on && "color: red"}><b style={on ? "color: red" : null}>a</b><i style={on ? "color: red" : undefined}>b</i></p>;\n}\n', "camel.tsx": 'const look = { backgroundColor: "red" };\nexport const B = () => <p style={look}>a</p>;\n' });
  after(() => styled.close());
  const found = styled.session.diagnostics().map(({ file, message }) => [file.split("/").at(-1), message.split("\n")[0]]);
  assert.deepEqual(found.map(([file]) => file), ["camel.tsx"]);
  assert.deepEqual(styled.emit("style.tsx", { pageModule: false }).diagnostics, []);
});

test("a binding writes what each value of the state needs, and not only its first", () => {
  const box = (attribute: string): string => `export function A() {\n  let on = $state(false);\n  let name: string | null = $state(null);\n  const off = $derived(!on);\n  return <a onClick={() => { on = !on; name = "x"; }} ${attribute}>a</a>;\n}\n`;
  const cases: Readonly<Record<string, readonly [string, RegExp]>> = {
    "title.tsx": ['title={!on && "a"}', /removeAttribute\("title"\)/],
    "derived.tsx": ['title={off && "a"}', /removeAttribute\("title"\)/],
    "href.tsx": ['href={!on && "/a"}', /removeAttribute\("href"\)/],
    "length.tsx": ["data-size={name && name.length}", /removeAttribute\("data-size"\)/],
    "both.tsx": ['title={!on ? "a" : "b"}', /setAttribute\("title", !on \? "a" : "b"\)/],
  };
  const emitter = openEmitter("state-types-emit", Object.fromEntries(Object.entries(cases).map(([file, [attribute]]) => [file, box(attribute)])));
  after(() => emitter.close());
  for (const [file, [, code]] of Object.entries(cases)) assert.match(emitter.emit(file, { pageModule: false }).client?.code ?? "", code, file);
  const shown = openEmitter("state-types-text", { "text.tsx": 'export function A() {\n  let on = $state(false);\n  return <p onClick={() => (on = !on)}>{!on && "a"}</p>;\n}\n', "held.tsx": "export function A() {\n  let name: string | null = $state(null);\n  return <div onClick={() => (name = \"x\")}>{name && <b>{name}</b>}</div>;\n}\n" });
  after(() => shown.close());
  assert.throws(() => shown.refuse("text.tsx", { pageModule: false }), /whose type is not `string` or `number`/);
  assert.deepEqual(shown.emit("held.tsx", { pageModule: false }).diagnostics, []);
});
