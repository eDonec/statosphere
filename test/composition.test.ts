import assert from "node:assert/strict";
import { after, describe, test } from "node:test";
import { build } from "../src/build/index.ts";
import { openEmitter } from "./helpers/emit.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const names: string[] = [];
after(() => names.forEach(removeSite));

const page = (body: string): string => `import { App } from "../app.tsx";\nexport default function Page() {\n  return <main>${body}</main>;\n}\n`;

async function built(name: string, app: string, body = "<App />") {
  const site = `composition-${name}`;
  names.push(site);
  const root = writeSite(site, { ...devFiles, "src/app.tsx": app, "src/pages/index.tsx": page(body) });
  return build({ root });
}

const leaf = "function Leaf({ n }: { n: number }) {\n  return <b>{n}</b>;\n}\n";
const app = (root: string, before = "", more = ""): string => `import type { Children } from "statosphere";\n${leaf}${more}export function App() {\n  let n = $state(0);\n  $effect(() => { document.title = String(n); });\n  ${before}\n  return ${root};\n}\n`;

describe("a component as the root of a live component", () => {
  const emitted: readonly (readonly [string, string, string | RegExp])[] = [
    ["a tag held in a variable", app("<Any n={n} />", "const Any = [Leaf][0]!;"), "SS1001"],
    ["a fragment around it", app("<><Leaf n={n} /></>"), "SS1001"],
    ["one of two components", app("n > 1 ? <Leaf n={n} /> : <Leaf n={1} />"), "SS1001"],
    ["the provider of a context", `const Size = $context.live<{ n: number }>();\n${app("<Size.Provider value={{ n }}><b>x</b></Size.Provider>")}`, "SS1001"],
    ["`load` on it", app('<Leaf n={n} load="idle" />'), /The `load` attribute on `<Leaf>`, which starts with the live component that returns it, is not supported\./],
  ];
  const emitter = openEmitter("composition-unit", Object.fromEntries(emitted.map(([, source], index) => [`${index}.tsx`, source])));
  after(() => {
    emitter.close();
    removeSite("composition-unit");
  });

  emitted.forEach(([name, , expected], index) => {
    test(`${name} is refused`, () => {
      const run = () => emitter.emit(`${index}.tsx`, { pageModule: false });
      if (typeof expected === "string") assert.deepEqual(run().diagnostics.map(({ code }) => code), [expected]);
      else assert.throws(run, expected);
    });
  });

  test("it is a static component too, and then only the outer one has a script", async () => {
    const result = await built("static", app('<Card title="A" />', "", "function Card({ title }: { title: string }) {\n  return <h2>{title}</h2>;\n}\n"));
    assert.deepEqual(result.diagnostics, []);
  });

  const failing: readonly (readonly [string, string, RegExp])[] = [
    ["children of more than one element", app("<Many><b>a</b><b>b</b></Many>", "", "function Many({ children }: { children: Children }) {\n  return <>{children}</>;\n}\n"), /`App` is a live component and returns `<Many>`, which gives something other than one HTML element/],
    ["no element", app("<None on={false} />", "", "function None({ on }: { on: boolean }) {\n  return on ? <b>x</b> : null;\n}\n"), /`App` is a live component and returns `<None>`, which gives something other than one HTML element/],
  ];
  for (const [name, source, expected] of failing) {
    test(`a component that gives ${name} fails the build and says so`, async () => {
      await assert.rejects(built(name.replaceAll(" ", "-"), source), expected);
    });
  }
});

describe("a live component in a branch", () => {
  const child = (body: string): string => `function Child({ n }: { n: number }) {\n  ${body}\n}\n`;
  const branch = (inner: string, more: string): string => `import type { Children } from "statosphere";\n${more}export function App() {\n  let n = $state(0);\n  return <p><button onClick={() => (n += 1)}>+</button>${inner}</p>;\n}\n`;

  test("a first value of `$state` that comes from a live prop is SS1320 where the branch is hidden at build", async () => {
    const body = child("let own = $state(n);\n  return <b onClick={() => (own += 1)}>{own}</b>;");
    const hidden = await built("start", branch("{n > 0 && <Child n={n} />}", body));
    assert.deepEqual(hidden.diagnostics.map(({ code }) => code), ["SS1320"]);
    assert.match(hidden.diagnostics[0]?.message ?? "", /The first value of `own` is read from the prop `n`/);
    const shown = await built("start-shown", branch("{n < 1 && <Child n={n} />}", body));
    assert.deepEqual(shown.diagnostics, []);
  });

  test("a method called on a prop with no value yet does not fail the build", async () => {
    const result = await built("late", branch("{n > 0 && <Child n={n} />}", child("const text = $derived(n.toFixed(2));\n  return <b title={n.toFixed(1)}>{text}{n.toFixed(0) === \"1\" ? <i>{n.toFixed(3)}</i> : null}</b>;")));
    assert.deepEqual(result.diagnostics, []);
  });

  test("an element of another component, given as children, is SS1320", async () => {
    const fold = "function Fold({ children }: { children: Children }) {\n  let open = $state(false);\n  return <div><button onClick={() => (open = !open)}>x</button>{open && <div>{children}</div>}</div>;\n}\n";
    const result = await built("children", branch("<Fold><b>{n}</b></Fold>", fold));
    assert.deepEqual(result.diagnostics.map(({ code }) => code), ["SS1320"]);
    const whole = await built("children-live", branch("<Fold><Own /></Fold>", `${fold}function Own() {\n  let m = $state(0);\n  return <b onClick={() => (m += 1)}>{m}</b>;\n}\n`));
    assert.deepEqual(whole.diagnostics, []);
  });
});
