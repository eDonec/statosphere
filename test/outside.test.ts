import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { build } from "../src/build/index.ts";
import { type Emitter, openEmitter } from "./helpers/emit.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const tsconfig = JSON.stringify({ compilerOptions: { jsx: "preserve", jsxImportSource: "statosphere", types: ["statosphere"], module: "esnext", moduleResolution: "bundler", strict: true }, include: ["src"] });
const layout = `export default ({ children }: { children: unknown }) => <html><head><meta charset="utf-8" /></head><body>{children as never}</body></html>;\n`;

const names: string[] = [];

async function pageOf(name: string, files: Readonly<Record<string, string>>, config = ""): Promise<string> {
  names.push(`outside-${name}`);
  const root = writeSite(`outside-${name}`, {
    "tsconfig.json": tsconfig,
    "stato.config.ts": `export default { site: "https://example.com", csp: false, links: "off", ${config} };\n`,
    "src/pages/_layout.tsx": layout,
    ...files,
  });
  const { ok, diagnostics } = await build({ root, workers: 1 });
  assert.ok(ok, JSON.stringify(diagnostics));
  return readFileSync(join(root, "dist", "index.html"), "utf8");
}

const bodyOf = (html: string): string => /<body>([\s\S]*)<\/body>/.exec(html)?.[1] ?? "";

after(() => {
  for (const name of names) removeSite(name);
});

describe("JSX outside a component", () => {
  test("a helper function and a function that makes a component use components", async () => {
    const html = await pageOf("spec", {
      "src/pages/index.tsx": `
const Icon = ({ name }: { name: string }) => <i class={name}></i>;
const entry = (item: { icon: string }) => <li><Icon name={item.icon} /></li>;
const slotOf = (nodes: { icon: string }[]) =>
  function Slot({ class: name }: { class?: string }) {
    return <div class={name}>{nodes.map(entry)}</div>;
  };
export default function Page() {
  const Slot = slotOf([{ icon: "a" }, { icon: "b" }]);
  return <main><Slot class="s" /></main>;
}
`,
    });
    assert.equal(bodyOf(html), '<main><div class="s"><li><i class="a"></i></li><li><i class="b"></i></li></div></main>');
  });

  test("its expressions run where they are written, and its components when the HTML around them is", async () => {
    const html = await pageOf("order", {
      "src/pages/index.tsx": `
const log: string[] = [];
const say = (text: string) => { log.push(text); return text; };
const Child = ({ id }: { id: string }) => <b>{say("render " + id)}</b>;
const both = (id: string) => <p><a href={say("/" + id)} {...{ title: say("title " + id) }}>{say("text " + id)}</a><Child id={say("prop " + id)} /></p>;
export default function Page() {
  const first = both("1");
  log.push("between");
  return <main>{first}<Log /></main>;
}
const Log = () => <pre>x{log.join(",")}</pre>;
`,
    });
    assert.match(bodyOf(html), /<pre>x\/1,title 1,text 1,prop 1,between,render prop 1<\/pre>/);
  });

  test("everything that needs the page works in it", async () => {
    const html = await pageOf("uses", {
      "src/logo.client.ts": "export default (root: HTMLElement) => { root.title = 'on'; };\n",
      "src/pages/index.tsx": `
import { Head } from "statosphere";
import logo from "../logo.client";
const Theme = $context("light");
const Shown = () => { const theme = $use(Theme); return <u>{theme}</u>; };
const parts = (tag: "h2" | "h3", url: string) => {
  const Tag = tag;
  return (
    <>
      <Head><title>From a helper</title></Head>
      <Tag class="t"><a href={url}>go</a></Tag>
      <a {...{ href: url, id: "x" }} />
      <div use={logo}></div>
      <style>{"a > b {}"}</style>
      <Theme.Provider value="dark"><Shown /></Theme.Provider>
      <Shown />
    </>
  );
};
export default function Page() {
  return <Theme.Provider value="page">{parts("h3", "/x")}</Theme.Provider>;
}
`,
    }, 'base: "/docs/"');
    assert.match(html, /<title>From a helper<\/title>/);
    assert.match(bodyOf(html), /^<h3 class="t"><a href="\/docs\/x">go<\/a><\/h3><a href="\/docs\/x" id="x"><\/a><div data-c="[a-z]{4}"><\/div><style>a > b \{\}<\/style><u>dark<\/u><u>page<\/u>$/);
    assert.match(html, /<script type="module">/);
  });

  test("a constant may hold it, and it may be written twice", async () => {
    const html = await pageOf("constant", {
      "src/pages/index.tsx": `
const Dot = () => <i></i>;
const dots = <b><Dot /></b>;
export default () => <main>{dots}{dots}</main>;
`,
    });
    assert.equal(bodyOf(html), "<main><b><i></i></b><b><i></i></b></main>");
  });

  test("a function expression that is called or passed on where it is written is no component, whatever its name", async () => {
    const html = await pageOf("callback", {
      "src/pages/index.tsx": `
const list = (items: string[]) => <ul>{items.map(function Item(x, index) { return <li>{x}{index}</li>; })}</ul>;
const made = (function Make() { return { row: () => <i>r</i> }; })();
export default () => <main>{["a"].map(function Item(x, index) { return <b>{x}{index}</b>; })}{list(["c"])}{made.row()}</main>;
`,
    });
    assert.equal(bodyOf(html), "<main><b>a0</b><ul><li>c0</li></ul><i>r</i></main>");
  });

  test("a live component works there with values of the build, and load too", async () => {
    const html = await pageOf("live", {
      "src/counter.tsx": `export function Counter({ start }: { start: number }) { let n = $state(start); return <button onClick={() => n++}>{n}</button>; }\n`,
      "src/pages/index.tsx": `
import { Counter } from "../counter";
const counters = (from: number[]) => from.map((start) => <Counter start={start} load="idle" />);
export default () => <main>{counters([1, 2])}</main>;
`,
    });
    assert.match(bodyOf(html), /^<main><button data-c="([a-z]{4})" data-p="\[1\]" data-l="idle">1<\/button><button data-c="\1" data-p="\[2\]" data-l="idle">2<\/button><\/main>$/);
  });

  test("the stylesheet of a module that also holds components comes with its helper", async () => {
    const html = await pageOf("css", {
      "src/list.css": "li { color: red }\n",
      "src/list.tsx": `import "./list.css";\nexport const Unused = () => <hr />;\nexport const item = (text: string) => <li>{text}</li>;\n`,
      "src/pages/index.tsx": `import { item } from "../list";\nexport default () => <ul>{item("a")}</ul>;\n`,
    });
    assert.match(html, /<link rel="stylesheet" href="\/_stato\/list-[A-Z0-9]{8}\.css">/);
  });
});

describe("what stays refused outside a component", () => {
  const refused: Readonly<Record<string, readonly [code: string, message: RegExp]>> = {
    id: ["const f = () => <p id={$id()}></p>;", /`\$id\(\)` needs the render context/],
    use: ["const C = $context(1);\nconst f = () => <p>{$use(C)}</p>;", /\$use/],
    state: ["const f = () => { let n = $state(0); return <p>{n}</p>; };", /SS1100/],
    handler: ["const f = () => <p onClick={() => {}}></p>;", /An `onClick` handler outside a component function/],
    ref: ["const f = () => { const r = $ref(); return <p ref={r}></p>; };", /\$ref/],
    nested: ["const f = () => function Live() { let n = $state(0); return <p onClick={() => n++}>{n}</p>; };", /A live component declared inside another function/],
  };
  let emitter: Emitter;
  before(() => {
    emitter = openEmitter("outside-refused", Object.fromEntries(Object.entries(refused).map(([name, [code]]) => [`${name}.tsx`, `${code}\nexport { f };\n`])));
  });
  after(() => {
    emitter.close();
    removeSite("outside-refused");
  });
  for (const [name, [, message]] of Object.entries(refused)) {
    test(name, () => {
      let found: string;
      try {
        found = emitter.emit(`${name}.tsx`, { pageModule: false }).diagnostics.map((d) => `${d.code} ${d.message}`).join("\n");
      } catch (error) {
        found = (error as Error).message;
      }
      assert.match(found, message);
    });
  }
});

describe("what a component may hold when a helper function gives it", () => {
  const live = `export function Inner() { let n = $state(0); return <button onClick={() => n++}>{n}</button>; }\n`;
  const outer = (child: string, before = "") => `${before}export function Outer() { let open = $state(false); return <div onClick={() => (open = !open)}><b hidden={open}>x</b>${child}</div>; }\n`;
  const files = {
    "inner.tsx": live,
    "give.tsx": `import { Inner } from "./inner.tsx";\nexport const give = () => <Inner />;\nexport const count = (n: number) => n + 1;\n`,
    "again.ts": `import { give } from "./give.tsx";\nexport const pass = () => give();\nexport const plain = (n: number) => n * 2;\n`,
    "card.tsx": `import { pass } from "./again.ts";\nexport const Card = () => <p>{pass()}</p>;\n`,
    "sum.tsx": `import { plain } from "./again.ts";\nexport const Sum = () => <p>{plain(2)}</p>;\n`,
    "namespace.tsx": `import * as again from "./again.ts";\nexport const Card = () => <p>{again.pass()}</p>;\n`,
    "imported.tsx": outer("<Card />", `import { Card } from "./card.tsx";\n`),
    "spaced.tsx": outer("<Card />", `import { Card } from "./namespace.tsx";\n`),
    "calls.tsx": `export const Calls = ({ r }: { r: () => JSX.Element }) => <p>{r()}</p>;\n`,
    "spaces.ts": `export * as again from "./again.ts";\n`,
    "through.tsx": `import { again } from "./spaces.ts";\nexport const Card = () => <p>{again.pass()}</p>;\n`,
    "later.tsx": `export const Card = async () => { const again = await import("./again.ts"); return <p>{again.pass()}</p>; };\n`,
    "prop.tsx": outer("<Calls r={() => pass()} />", `import { Calls } from "./calls.tsx";\nimport { pass } from "./again.ts";\n`),
    "prophandler.tsx": `import { Calls } from "./calls.tsx";\nimport { pass } from "./again.ts";\nexport function Outer() { return <div onClick={() => {}}><Calls r={() => pass()} /></div>; }\n`,
    "reexported.tsx": outer("<Card />", `import { Card } from "./through.tsx";\n`),
    "dynamic.tsx": outer("<Card />", `import { Card } from "./later.tsx";\n`),
    "leaf.tsx": outer("<Sum />", `import { Sum } from "./sum.tsx";\n`),
    "local.tsx": outer("<Card />", `import { pass } from "./again.ts";\nconst Card = () => <p>{pass()}</p>;\n`),
    "same.tsx": outer("<Card />", `import { Inner } from "./inner.tsx";\nconst give = () => <Inner />;\nconst Card = () => <p>{give()}</p>;\n`),
    "handler.tsx": `import { pass } from "./again.ts";\nconst Card = () => <p>{pass()}</p>;\nexport function Outer() { return <div onClick={() => {}}><Card /></div>; }\n`,
  };
  let emitter: Emitter;
  before(() => {
    emitter = openEmitter("outside-nested", files);
  });
  after(() => {
    emitter.close();
    removeSite("outside-nested");
  });
  for (const [file, nested] of [["imported", true], ["spaced", true], ["prop", true], ["prophandler", true], ["reexported", true], ["dynamic", true], ["leaf", false], ["local", true], ["same", true], ["handler", true]] as const) {
    test(`${file}.tsx ${nested ? "checks" : "does not check"} what it owns`, () => {
      const { model, diagnostics } = emitter.emit(`${file}.tsx`, { pageModule: false });
      assert.deepEqual(diagnostics, []);
      assert.equal(model?.components.find(({ name }) => name === "Outer")?.nested, nested);
    });
  }
});
