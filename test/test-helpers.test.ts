import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { build } from "../src/build/index.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const tsconfig = JSON.stringify({
  compilerOptions: { jsx: "preserve", jsxImportSource: "statosphere", types: ["statosphere"], module: "esnext", moduleResolution: "bundler", strict: true },
});

const files: Readonly<Record<string, string>> = {
  "stato.config.ts": 'export default { site: "https://example.com" };\n',
  "tsconfig.json": tsconfig,
  "package.json": '{ "type": "module" }\n',
  "src/pages/_layout.tsx": 'export default function Layout({ children }: { children: unknown }) {\n  return <html><head><meta charset="utf-8" /></head><body>{children}</body></html>;\n}\n',
  "src/pages/index.tsx": 'import { Counter } from "../components/counter";\nexport default function Home() {\n  return <main><Counter start={5} /></main>;\n}\n',
  "src/components/counter.css": ".counter { color: red; }\n",
  "src/components/dot.svg": '<svg xmlns="http://www.w3.org/2000/svg"/>\n',
  "src/components/names.json": '{ "up": "Increase" }\n',
  "src/components/counter.tsx": `import "./counter.css";
import dot from "./dot.svg";
import names from "./names.json";

export function Counter({ start = 0, step = 1 }: { start?: number; step?: number }) {
  let count = $state(start);
  return (
    <div class="counter">
      <output>{count}</output>
      <button aria-label={names.up} onClick={() => (count += step)}><img src={dot} alt="" /></button>
    </div>
  );
}
`,
  "src/stores/cart.ts": "export const cart = $store({ units: 2 });\n",
  "src/components/units.tsx": 'import { cart } from "../stores/cart";\nexport function Units() {\n  return <b>{cart.units}</b>;\n}\nexport function Buy() {\n  return <button onClick={() => (cart.units += 1)}>Buy</button>;\n}\n',
  "src/components/late.tsx": 'import { Counter } from "./counter";\nexport async function Late() {\n  const start = await Promise.resolve(7);\n  return <section><Counter start={start} /><p>{"<b>"}</p></section>;\n}\n',
  "src/components/slow.tsx": 'export async function Slow({ name }: { name: string }) {\n  const id = $id();\n  if (name === "slow") await new Promise((done) => setTimeout(done, 20));\n  let last = $state("");\n  return <button id={id} onClick={() => (last = name + id)}>{last}</button>;\n}\n',
  "src/components/keys.tsx": "export function Keys({ ids }: { ids: string[] }) {\n  return <ul>{ids.map((id) => <li key={id}>{id}</li>)}</ul>;\n}\n",
  "src/components/theme.tsx": 'export const Theme = $context<string>();\nexport function Themed() {\n  const theme = $use(Theme);\n  return <p>{theme}</p>;\n}\n',
  "src/components/wrong.tsx": "export function Wrong() {\n  let items = $state<string[]>([]);\n  return <button onClick={() => items.push(\"x\")}>Add</button>;\n}\n",
  "src/components/api.tsx": "export const api = { save: () => 1 };\nexport function Save() {\n  let n = $state(0);\n  return <button onClick={() => (n = api.save())}>{n}</button>;\n}\n",
  "src/components/throws.tsx": 'export function Throws({ on }: { on: boolean }) {\n\n  if (on) throw new Error("thrown on line 3");\n  return <p>fine</p>;\n}\n',
  "src/dom.ts": `type Listener = (event: { target: unknown }) => void;

export class FakeElement {
  childNodes: readonly unknown[] = [];
  dataset: Record<string, string> = {};
  textContent: unknown = "";
  parts = new Map<string, FakeElement>();
  listeners: Listener[] = [];
  getAttribute(name: string): string | null {
    return this.dataset[name.slice(5)] ?? null;
  }
  querySelector(selector: string): FakeElement | null {
    return this.parts.get(selector.replace(/^\\[data-r="?|"?\\]$/g, "")) ?? null;
  }
  closest(selector: string): FakeElement | null {
    return selector.includes(String(this.dataset.r)) ? this : null;
  }
  addEventListener(_type: string, listener: Listener): void {
    this.listeners.push(listener);
  }
  click(target: FakeElement): void {
    for (const listener of new Set([...target.listeners, ...this.listeners])) listener({ target });
  }
}

const unescape = (text: string): string => text.replaceAll("&quot;", '"');

export function parse(html: string): FakeElement {
  const root = new FakeElement();
  for (const [, name = "", value = ""] of (/^<[^>]*>/.exec(html)?.[0] ?? "").matchAll(/data-([a-z]+)="([^"]*)"/g)) root.dataset[name] = unescape(value);
  for (const [, marker = "", text = ""] of html.matchAll(/data-r="([^"]*)"[^>]*>([^<]*)/g)) {
    const part = new FakeElement();
    part.dataset.r = marker;
    part.textContent = text;
    root.parts.set(marker, part);
  }
  return root;
}
`,
  "src/passing.test.tsx": `import assert from "node:assert/strict";
import { test } from "node:test";
import { writeFileSync } from "node:fs";
import { attach, render } from "statosphere/test";
import { Counter } from "./components/counter";
import { Keys } from "./components/keys";
import { Late } from "./components/late";
import { api, Save } from "./components/api";
import { Slow } from "./components/slow";
import { Theme, Themed } from "./components/theme";
import { Buy, Units } from "./components/units";
import { cart } from "./stores/cart";
import { parse } from "./dom";

test("render gives the HTML, the live components and the captures", async () => {
  const { html, live, captures } = await render(<Counter start={5} />);
  writeFileSync("rendered.html", html);
  assert.match(html, /<output data-r="[a-z]{4}\\d">5<\\/output>/);
  assert.match(html, /aria-label="Increase"/);
  assert.deepEqual(live, ["Counter"]);
  assert.deepEqual(captures, [{ component: "Counter", values: [5, 1] }]);
});

test("two renders do not share anything", async () => {
  assert.deepEqual(await render(<Counter />), await render(<Counter />));
});

test("a static component is not live", async () => {
  assert.deepEqual(await render(<Keys ids={["a", "b"]} />), { html: "<ul><li>a</li><li>b</li></ul>", live: [], captures: [] });
});

test("an async component is awaited and text is escaped", async () => {
  const { html, live, captures } = await render(<Late />);
  assert.match(html, /<p>&lt;b&gt;<\\/p>/);
  assert.deepEqual(live, ["Counter"]);
  assert.deepEqual(captures, [{ component: "Counter", values: [7, 1] }]);
});

test("captures are in document order, whichever component is ready first, and hold the ids of the page", async () => {
  const { html, captures } = await render(<div><Slow name="slow" /><Slow name="fast" /></div>);
  const ids = [...html.matchAll(/ id="([^"]*)"/g)].map(([, id]) => id);
  assert.deepEqual(captures, [{ component: "Slow", values: ["slow", ids[0]] }, { component: "Slow", values: ["fast", ids[1]] }]);
});

test("a function that the test puts in the place of one that a handler calls stops nothing", async () => {
  api.save = () => 2;
  assert.deepEqual((await render(<Save />)).live, ["Save"]);
});

test("a context reaches what its provider is around", async () => {
  assert.equal((await render(<Theme.Provider value="dark"><Themed /></Theme.Provider>)).html, "<p>dark</p>");
});

test("a diagnostic of the render rejects as a build prints it", async () => {
  await assert.rejects(render(<Counter start={0 / 0} />), /^Error: SS2020 {2}src\\/components\\/counter\\.tsx:6:[\\s\\S]*Docs: /);
  await assert.rejects(render(<Themed />), /SS2050 {2}src\\/components\\/theme\\.tsx:3:/);
});

test("attach runs the component", async () => {
  const root = parse((await render(<Counter start={5} step={2} />)).html);
  await attach(root, Counter);
  const [output, button] = [...root.parts.values()] as [ReturnType<typeof parse>, ReturnType<typeof parse>];
  root.click(button);
  root.click(button);
  assert.equal(String(output.textContent), "9");
});

test("components that share a store share it when attached, and the test's copy is the build's", async () => {
  const units = parse((await render(<Units />)).html);
  const buy = parse((await render(<Buy />)).html);
  await attach(units, Units);
  await attach(buy, Buy);
  buy.click(buy);
  const shown = [units, ...units.parts.values()].map((part) => String(part.textContent));
  assert.ok(shown.includes("3"), shown.join());
  assert.equal(cart.units, 2);
});

test("attach refuses what is not a live component and what is not its root", async () => {
  const root = parse((await render(<Counter />)).html);
  await assert.rejects(attach(root, Keys), /\`Keys\` is not a live component/);
  await assert.rejects(attach(parse("<p></p>"), Counter), /not the root of a \`Counter\`/);
});

test("render refuses what is not JSX", async () => {
  await assert.rejects(render("<p>" as never), /takes one piece of JSX/);
});
`,
  "src/plain.test.ts": 'import assert from "node:assert/strict";\nimport { test } from "node:test";\nimport { cart } from "./stores/cart";\n\ntest("a .ts test reaches a store", () => assert.equal(cart.units, 2));\n',
  "src/wrong.test.tsx": 'import "./components/wrong";\n',
  "src/throws.test.tsx": 'import { test } from "node:test";\nimport { render } from "statosphere/test";\nimport { Throws } from "./components/throws";\ntest("throws", async () => {\n  await render(<Throws on={true} />);\n});\n',
  "src/syntax.test.tsx": "const a = ;\n",
  "src/awaited.test.tsx": `import assert from "node:assert/strict";
import { test } from "node:test";
import { render } from "statosphere/test";

function Own() {
  let n = $state(1);
  return <button onClick={() => (n += 1)}>{n}</button>;
}

await test("a live component of the test file itself", async () => assert.deepEqual((await render(<Own />)).live, ["Own"]));
`,
};

let root = "";
before(() => {
  root = writeSite("test-helpers", files);
});
after(() => removeSite("test-helpers"));

function run(cwd: string, ...args: string[]): { status: number | null; output: string } {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const { status, stdout, stderr } = spawnSync(process.execPath, args, { cwd, encoding: "utf8", env, timeout: 60_000 });
  return { status, output: `${stdout}\n${stderr}` };
}

const hook = ["--import", "statosphere/register", "--test"];

describe("statosphere/register and statosphere/test", () => {
  test("run a site's own tests", () => {
    const { status, output } = run(root, ...hook, "src/passing.test.tsx", "src/plain.test.ts");
    assert.equal(status, 0, output);
  });

  test("know a component of a test file that awaits its tests", () => {
    const { status, output } = run(root, ...hook, "src/awaited.test.tsx");
    assert.equal(status, 0, output);
  });

  for (const [name, config, said] of [
    ["ends the process", "process.exit(3);\n", /The compiler of statosphere\/register stopped with exit code 3/],
    ["rejects a promise nobody waits for", 'Promise.reject(new Error("late in the config"));\nawait new Promise((done) => setTimeout(done, 200));\n', /late in the config/],
  ] as const) {
    test(`say at once why the compiler stopped when the config ${name}`, () => {
      const site = `test-helpers-dead-${name.split(" ")[0]}`;
      const dead = writeSite(site, { ...files, "stato.config.ts": `${config}export default { site: "https://example.com" };\n` });
      try {
        const start = performance.now();
        const { status, output } = run(dead, ...hook, "src/plain.test.ts");
        assert.equal(status, 1);
        assert.match(output, said);
        assert.ok(performance.now() - start < 30_000);
      } finally {
        removeSite(site);
      }
    });
  }

  test("render writes the bytes a build writes", async () => {
    assert.equal((await build({ root })).ok, true);
    const page = readFileSync(join(root, "dist", "index.html"), "utf8");
    assert.ok(page.includes(`<main>${readFileSync(join(root, "rendered.html"), "utf8")}</main>`), page);
  });

  test("a diagnostic of the compiler fails the test file as a build prints it", () => {
    const { status, output } = run(root, ...hook, "src/wrong.test.tsx");
    assert.equal(status, 1);
    assert.match(output, /SS1102 {2}src\/components\/wrong\.tsx:3:33/);
    assert.match(output, /Fix: {2}items = \[\.\.\.items, "x"\]/);
  });

  test("a syntax error names its place", () => {
    assert.match(run(root, ...hook, "src/syntax.test.tsx").output, /src\/syntax\.test\.tsx:1:11/);
  });

  test("a stack trace names the line the author wrote", () => {
    assert.match(run(root, ...hook, "src/throws.test.tsx").output, /Throws.*throws\.tsx:3:17/);
  });

  test("a folder with no config file and no pages has its own tests", () => {
    const kit = writeSite("test-helpers-kit", {
      "package.json": '{ "name": "kit", "type": "module", "statosphere": true }\n',
      "tsconfig.json": tsconfig,
      "src/hello.tsx": "export function Hello() {\n  return <p>hello</p>;\n}\n",
      "src/hello.test.tsx": 'import assert from "node:assert/strict";\nimport { test } from "node:test";\nimport { render } from "statosphere/test";\nimport { Hello } from "./hello";\ntest("hello", async () => assert.equal((await render(<Hello />)).html, "<p>hello</p>"));\n',
    });
    const { status, output } = run(kit, ...hook, "src/hello.test.tsx");
    removeSite("test-helpers-kit");
    assert.equal(status, 0, output);
  });

  test("render without the hook says how to add it", () => {
    const { output } = run(root, "--input-type=module", "-e", 'import { render } from "statosphere/test"; await render(undefined);');
    assert.match(output, /--import statosphere\/register/);
  });
});

test("a site that a test removes has no script that reads a name nothing declares", () => {
  const chunk = (code: string): Record<string, string> => ({ "dist/_stato/chunk-a.js": code, "node_modules/kit/_stato/b.js": "lost();" });
  writeSite("names-lost", chunk("const kept=1;export const a=()=>kept+lost;"));
  assert.throws(() => removeSite("names-lost"), /chunk-a\.js: lost/);
  writeSite("names-kept", chunk("const kept=1;export const a=()=>kept;"));
  removeSite("names-kept");
});
