import assert from "node:assert/strict";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { findComponents } from "../src/compiler/analyse/components.ts";
import { idOf, setIds } from "../src/compiler/analyse/ids.ts";
import { type AnalyseInput, analyse, type Work } from "../src/compiler/analyse/index.ts";
import { createQueries } from "../src/compiler/ts/queries.ts";
import { openSession } from "../src/compiler/ts/session.ts";
import { emitterTsconfig } from "./helpers/emit.ts";
import { writeSite } from "./helpers/site.ts";

const refusals: readonly (readonly [string, string, string])[] = [
  ["effect", "  $effect(() => {});", "2:3: A call of `$effect` is not compiled in Milestone 1; it arrives in Milestone 3."],
  ["client", "  $client(() => {});", "2:3: A call of `$client` is not compiled in Milestone 1; it arrives in Milestone 3."],
  ["ref-rune", "  const r = $ref();", "2:13: A call of `$ref` is not compiled in Milestone 1; it arrives in Milestone 3."],
  ["use-rune", "  $use(() => {});", "2:3: A call of `$use` is not compiled in Milestone 1; it arrives in Milestone 3."],
  ["resource", "  const r = $resource(() => 1);", "2:13: A call of `$resource` is not compiled in Milestone 1; it arrives in Milestone 5."],
  ["context", "  const c = $context();", "2:13: A call of `$context` is not compiled in Milestone 1; it arrives in Milestone 6."],
  ["store", "  const s = $store(0);", "2:13: A call of `$store` is not compiled in Milestone 1; it arrives in Milestone 6."],
];

const attributeRefusals: readonly (readonly [string, string, string])[] = [
  ["ref", "<div ref={undefined} />", "3:15: The `ref` attribute is not compiled in Milestone 1; it arrives in Milestone 3."],
  ["use", "<div use={undefined} />", "3:15: The `use` attribute is not compiled in Milestone 1; it arrives in Milestone 3."],
  ["load", '<div load="idle" />', "3:15: The `load` attribute is not compiled in Milestone 1; it arrives in Milestone 3."],
  ["key", '<ul><li key="a">A</li></ul>', "3:18: The `key` attribute is not compiled in Milestone 1; it arrives in Milestone 4."],
  ["spread", "<div {...props} />", "3:15: A spread attribute on a host element is not compiled in Milestone 1; no milestone builds it yet."],
];

const files: Record<string, string> = { "tsconfig.json": emitterTsconfig };
for (const [name, line] of refusals) {
  files[`refuse/${name}.tsx`] = `export function Box() {\n${line}\n  return <div />;\n}\n`;
}
for (const [name, jsx] of attributeRefusals) {
  files[`refuse/${name}.tsx`] = `export function Box(props: object) {\n  void props;\n  return ${jsx};\n}\n`;
}
Object.assign(files, {
  "refuse/component-spread.tsx": [
    "function Inner(props: object) {",
    "  return <p>{String(props)}</p>;",
    "}",
    "",
    "export function Box(props: object) {",
    "  return <Inner {...props} />;",
    "}",
    "",
  ].join("\n"),
  "refuse/state.tsx": "export function Box() {\n  let n = $state(0);\n  return <p>{n}</p>;\n}\n",
  "refuse/derived.tsx": "export function Box() {\n  const n = $derived(1);\n  return <p>{n}</p>;\n}\n",
  "refuse/handler.tsx": "export function Box() {\n  return <button onclick={() => {}}>Go</button>;\n}\n",
  "found/static.tsx": "export function Card() {\n  return <p>Hi</p>;\n}\n",
  "found/state.tsx": "export function Counter() {\n  let count = $state(0);\n  return <p>{count}</p>;\n}\n",
  "found/handler.tsx": "export const Button = () => <button onClick={() => {}}>Go</button>;\n",
  "found/derived.tsx": "function Double() {\n  const two = $derived(2);\n  return <p>{two}</p>;\n}\n\nexport { Double as Twice };\n",
  "found/prop-handler.tsx": [
    "function Inner(props: { onClick: () => void }) {",
    "  return <p>{String(props)}</p>;",
    "}",
    "",
    "export function Outer() {",
    "  return <Inner onClick={() => {}} />;",
    "}",
    "",
  ].join("\n"),
  "found/page.tsx": "export default () => <main />;\n",
});

const root = writeSite("analyse-unit", files);
const session = openSession(join(root, "tsconfig.json"));
const queries = createQueries(session);
after(() => session.close());

function inputOf(file: string, pageModule = false): AnalyseInput {
  return { file, root, srcDir: root, tree: session.tree(join(root, file)), session, queries, pageModule };
}

function workOf(file: string, pageModule = false): Work {
  return { input: inputOf(file, pageModule), components: [], diagnostics: [] };
}

describe("named refusals 1 to 6", () => {
  for (const [name, , message] of [...refusals, ...attributeRefusals]) {
    test(`refuses ${name} with its milestone`, () => {
      const file = `refuse/${name}.tsx`;
      assert.throws(() => analyse(inputOf(file)), { message: `${file}:${message}` });
    });
  }

  test("a spread attribute on a component is not refused", () => {
    const analysis = analyse(inputOf("refuse/component-spread.tsx"));
    assert.deepEqual(
      analysis.model.components.map((c) => c.name),
      ["Inner", "Box"],
    );
  });

  for (const [name, what] of [
    ["state", "2:11: A call of `$state`"],
    ["derived", "2:13: A call of `$derived`"],
    ["handler", "2:18: The `onclick` handler"],
  ] as const) {
    test(`refuses ${name} until a later task of this milestone`, () => {
      const file = `refuse/${name}.tsx`;
      assert.throws(() => analyse(inputOf(file)), {
        message: `${file}:${what} is not compiled yet; a later task of this milestone builds it.`,
      });
    });
  }
});

describe("component discovery", () => {
  const found = (file: string, pageModule = false) => {
    const work = workOf(file, pageModule);
    findComponents(work);
    return work.components.map(({ name, exportName, live }) => ({ name, exportName, live }));
  };

  test("a static component", () => {
    assert.deepEqual(found("found/static.tsx"), [{ name: "Card", exportName: "Card", live: false }]);
  });

  test("a component that declares $state is live", () => {
    assert.deepEqual(found("found/state.tsx"), [{ name: "Counter", exportName: "Counter", live: true }]);
  });

  test("a component with an onClick on a host element is live", () => {
    assert.deepEqual(found("found/handler.tsx"), [{ name: "Button", exportName: "Button", live: true }]);
  });

  test("$derived alone does not make a component live", () => {
    assert.deepEqual(found("found/derived.tsx"), [{ name: "Double", exportName: "Twice", live: false }]);
  });

  test("an onClick passed to a component does not make the caller live", () => {
    assert.deepEqual(found("found/prop-handler.tsx"), [
      { name: "Inner", exportName: undefined, live: false },
      { name: "Outer", exportName: "Outer", live: false },
    ]);
  });

  test("the anonymous default export of a page module", () => {
    assert.deepEqual(found("found/page.tsx", true), [{ name: "default", exportName: "default", live: false }]);
    assert.deepEqual(found("found/page.tsx", false), []);
  });

  test("analyse fills the model of a static module", () => {
    const { model, diagnostics } = analyse(inputOf("found/static.tsx"));
    assert.deepEqual(diagnostics, []);
    const text = session.tree(join(root, "found/static.tsx")).text;
    assert.equal(model.file, "found/static.tsx");
    assert.deepEqual(model.clientImports, []);
    const [card] = model.components;
    assert.ok(card !== undefined);
    assert.equal(text.slice(card.fn.start, card.fn.end), text.trimEnd());
    assert.equal(card.id, "");
    assert.equal(card.nested, false);
    assert.deepEqual(card.flush, { blocks: [] });
  });
});

describe("ids", () => {
  test("idOf gives four letters, or five after a collision", () => {
    assert.equal(idOf("components/counter.tsx#Counter", 4), "uhwz");
    assert.equal(idOf("components/c1000.tsx#C1000", 4), "nzpr");
    assert.equal(idOf("components/c1583.tsx#C1583", 4), "nzpr");
    assert.equal(idOf("components/c1000.tsx#C1000", 5), "nzprg");
    assert.equal(idOf("components/c1583.tsx#C1583", 5), "nzprc");
  });

  test("setIds hashes the path relative to srcDir and takes a five-letter id from input.ids", () => {
    const work = workOf("found/state.tsx");
    findComponents(work);
    setIds(work);
    assert.equal(work.components[0]?.id, idOf("found/state.tsx#Counter", 4));

    const nested = workOf("found/handler.tsx");
    nested.input = { ...nested.input, srcDir: join(root, "found"), ids: new Map([["handler.tsx#Button", "nzprg"]]) };
    findComponents(nested);
    setIds(nested);
    assert.equal(nested.components[0]?.id, "nzprg");
  });

  test("a static component has no id", () => {
    const work = workOf("found/static.tsx");
    findComponents(work);
    setIds(work);
    assert.equal(work.components[0]?.id, "");
  });
});
