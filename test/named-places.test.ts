import assert from "node:assert/strict";
import { after, describe, test } from "node:test";
import { build } from "../src/build/index.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const head = 'import { Slot } from "statosphere";\nimport type { Children } from "statosphere";\ntype P = JSX.IntrinsicElements["button"];\n';
const button = '<button type="button" onClick={() => (n += "b")}>{n}</button>';
const page = (use: string): string => `export function Page() {\n  let n = $state("a");\n  return <div>${button}${use}</div>;\n}\n`;
const inner = `function Bad({ children, ...props }: P) {
  return <button {...props} {...{ title: "x" }}>{children}</button>;
}
function Inner({ render, ...props }: P & { render?: JSX.Element }) {
  return <Slot of={render ?? <button />} {...props} />;
}
function Outer({ render, ...props }: P & { render?: JSX.Element }) {
  return <Slot of={render ?? <button />} {...props} />;
}
`;
const plain = "function Plain() {\n  return <b>x</b>;\n}\n";
const kept = (body: string, params = ""): string => `${plain}export function Page(${params}) {\n  let n = $state("a");\n  $effect(() => { n = "c"; });\n${body}}\n`;
const context = "const Ctx = $context<{ item: number }>();\nfunction Show() {\n  const { item } = $use(Ctx);\n  return <b>{item}</b>;\n}\n";
const row = (made: string): string => `export function Page() {\n  let all = $state([1]);\n  return <div><button type="button" onClick={() => (all = [...all, all.length + 1])}>Add</button><ul>{all.map((item) => ${made})}</ul></div>;\n}\n`;
const stand = 'function Stand({ children, ...props }: P) {\n  let on = $state(false);\n  return <button title={on ? "a" : "b"} onClick={() => (on = !on)} {...props}>{children}</button>;\n}\n';

const placeOf = (source: string, text: string): string => {
  const before = (head + source).slice(0, (head + source).lastIndexOf(text)).split("\n");
  return `src/parts.tsx:${before.length}:${(before.at(-1) ?? "").length + 1}`;
};

let count = 0;
const compile = async (source: string): Promise<{ code: string; message: string; fix?: string | undefined }[]> => {
  const site = `named-places-${count++}-${process.pid}`;
  after(() => removeSite(site));
  const root = writeSite(site, { ...devFiles, "src/parts.tsx": head + source, "src/pages/index.tsx": 'import { Page } from "../parts.tsx";\nexport default () => <main><Page /></main>;\n' });
  return [...(await build({ root, workers: 1 })).diagnostics];
};

describe("a message names the element that has the attribute", () => {
  for (const [name, use, written] of [
    ["in an element given to a given one", "<Outer render={<Inner title={n} render={<Bad />} />} />", "<Inner title={n}"],
    ["in the last of three", "<Inner render={<Inner render={<Bad title={n} />} />} />", "<Bad title={n}"],
  ] as const) {
    test(name, async () => {
      const [found, ...others] = await compile(inner + page(use));
      assert.deepEqual(others, []);
      assert.equal(found?.code, "SS1900");
      assert.ok(found.message.includes(`\`${written.replace("{n}", "{…}")}>\` in ${placeOf(inner + page(use), written)}`), found.message);
      assert.doesNotMatch(found.message, /of=\{render\} of=/);
    });
  }

  test("and the <Slot> that adds one its element cannot take", async () => {
    const trigger = 'function Trigger({ render, children, ...props }: P & { render?: JSX.Element }) {\n  return <Slot of={render ?? <button />} title="x" {...props}>{children}</Slot>;\n}\n';
    const source = stand + trigger + page("<Trigger render={<Stand />}>A</Trigger>");
    await assert.rejects(compile(source), (error: Error) => error.message.includes(`\`Stand\` is given the attribute \`title\` by the \`<Slot>\` in ${placeOf(source, "<Slot")}.`) && error.message.includes("Leave `title` out on that `<Slot>`,"));
    await assert.rejects(compile(stand + page('<Stand title="y">A</Stand>')), /`Stand` is given the attribute `title`\. .* Leave `title` out where `<Stand>` is used,/);
  });
});

describe("a constant that holds an element, as the root", () => {
  for (const [name, refused, applied] of [
    ["in the one return", kept("  const button = <Plain />;\n  return button;\n"), kept("  return <Plain />;\n")],
    ["in one of two", kept("  const button = <Plain />;\n  if (a) return button;\n  return <p>{button}{n}</p>;\n", "{ a }: { a?: boolean }"), kept("  if (a) return <Plain />;\n  return <p><Plain />{n}</p>;\n", "{ a }: { a?: boolean }")],
  ] as const) {
    test(name, async () => {
      const [found] = await compile(refused);
      assert.equal(found?.code, "SS1001");
      assert.equal(found.fix, "Write the element out in each `return`, `return <Plain />;`, in place of the constant that holds it.");
      assert.deepEqual(await compile(applied), []);
    });
  }
});

describe("<Slot> around an element that is written there", () => {
  test("says to write the element, for state and for a handler", async () => {
    for (const [given, what] of [["title={n}", "State"], ['onClick={() => (n += "b")}', "A handler"]] as const) {
      const [found, ...others] = await compile(page(`<Slot of={<b />} ${given} />`));
      assert.deepEqual(others, []);
      assert.match(found?.message ?? "", new RegExp(`^${what} passed to a \`<Slot>\` whose \`of\` is an element written there is not supported`));
      assert.ok(found?.fix?.includes(`\`<b ${given} … />\``), found?.fix);
      assert.deepEqual(await compile(page(`<b ${given} />`)), []);
    }
  });

  test("gives one message for an `of` that it cannot take", async () => {
    const found = await compile(page("<Slot of={String(n)} title={n} />"));
    assert.deepEqual(found.map(({ message }) => message.split("\n")[0]), ["`String(n)` in the `of` of `<Slot>` is not supported."]);
  });
});

test("a provider in the callback of a client list is told to go into a component of the row", async () => {
  const [found, ...others] = await compile(context + row("<li key={item}><Ctx.Provider value={{ item }}><Show /></Ctx.Provider></li>"));
  assert.deepEqual(others, []);
  assert.match(found?.message ?? "", /^`<Ctx\.Provider>` written in the callback of a client list is not supported/);
  const [, component] = /`(function Row.*?\})`, and/.exec(found?.fix ?? "") ?? [];
  assert.equal(component, "function Row({ item, children }) { return <li><Ctx.Provider value={{ item }}>{children}</Ctx.Provider></li>; }");
  assert.deepEqual(await compile(context + component.replace("children })", "children }: { item: number; children?: Children })") + "\n" + row("<Row key={item} item={item}><Show /></Row>")), []);
});

describe("a part that writes nothing", () => {
  const held = "const Held = $context<{ names: string[] }>({ names: [] });\n";
  const using = (body: string): string => `${held}function Note({ name }: { name: string }) {\n${body}}\nexport const Page = () => <Note name="a" />;\n`;
  for (const [rune, line] of [["$use", "  $use(Held);\n"], ["$use", "  const { names } = $use(Held);\n  names.push(name);\n"], ["$id", "  const id = $id();\n"], ["$ref", "  const el = $ref<HTMLElement>();\n"], ["$derived", "  const all = $derived(name);\n"]] as const) {
    test(`is told that it holds no JSX, where it has \`${line.trim().split("\n")[0]}\``, async () => {
      const [found, ...others] = await compile(using(`${line}  return null;\n`));
      assert.deepEqual(others, []);
      assert.equal(found?.code, "SS1900");
      assert.ok(found.message.startsWith(`A component that holds no JSX, \`Note\`, and calls \`${rune}\``), found.message);
      assert.equal(found.fix, "Return an empty fragment: `return <></>;`.");
    });
  }

  test("builds as the message says", async () => {
    assert.deepEqual(await compile(using("  const { names } = $use(Held);\n  names.push(name);\n  return <></>;\n")), []);
  });

  test("is told to put a text in a fragment", async () => {
    const [found, ...others] = await compile(using("  const { names } = $use(Held);\n  return names[0] ?? name;\n"));
    assert.deepEqual(others, []);
    assert.match(found?.fix ?? "", /^Return the value in a fragment: `return <>\{names\[0\] \?\? name\}<\/>;`/);
  });
});
