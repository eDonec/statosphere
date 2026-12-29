import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, describe, test } from "node:test";
import { build } from "../src/build/index.ts";
import { openEmitter } from "./helpers/emit.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { throwRefusal } from "./helpers/refusal.ts";
import { removeSite, repoRoot, writeSite } from "./helpers/site.ts";

const names: string[] = [];
after(() => names.forEach(removeSite));

const page = (body: string): string => `import { App } from "../app.tsx";\nexport default function Page() {\n  return <main>${body}</main>;\n}\n`;

async function built(name: string, app: string, body = "<App />") {
  const site = `composition-${name}`;
  names.push(site);
  const root = writeSite(site, { ...devFiles, "src/app.tsx": app, "src/pages/index.tsx": page(body) });
  return build({ root });
}

const htmlOf = (name: string): string => readFileSync(`${repoRoot}/.tmp/composition-${name}/dist/index.html`, "utf8");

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
      if (typeof expected === "string") assert.deepEqual(emitter.emit(`${index}.tsx`, { pageModule: false }).diagnostics.map(({ code }) => code), [expected]);
      else assert.throws(() => emitter.refuse(`${index}.tsx`, { pageModule: false }), expected);
    });
  });

  test("it is a static component too, and then only the outer one has a script", async () => {
    const result = await built("static", app('<Card title="A" />', "", "function Card({ title }: { title: string }) {\n  return <h2>{title}</h2>;\n}\n"));
    assert.deepEqual(result.diagnostics, []);
  });

  // `Watch` writes its captures after its children, and takes them apart from what its parent gives.
  const watch = (takes: string, own: string, given: string, after = "<hr />") =>
    `import type { Children } from "statosphere";\nfunction Watch({ children, name${takes} }: { children: Children; name: string; count?: number; onSend?: () => void }) {\n  return <form onChange={() => console.log(name)}${own}>{children}${after}</form>;\n}\nfunction Chip({ onPress }: { onPress?: () => void }) {\n  return <b onClick={onPress}>x</b>;\n}\nexport function App() {\n  let n = $state(3);\n  return <Watch name="it's"${given}><Chip onPress={() => n++} /></Watch>;\n}\n`;
  for (const [name, source, own, after] of [
    ["neither", watch("", "", ""), "", "<hr>"],
    ["neither, with nothing after the children", watch("", "", "", ""), "", ""],
    ["a live prop", watch(", count", " tabindex={count}", " count={n}"), ' tabindex="3"', "<hr>"],
    ["a handler", watch(", onSend", " onSubmit={onSend}", " onSend={() => n++}"), "", "<hr>"],
    ["a live prop it does not read", watch("", "", " count={n}"), "", "<hr>"],
  ] as const) {
    test(`it keeps its captures where it is given ${name}`, async () => {
      const result = await built(`given-${name.replaceAll(/\W+/g, "-")}`, source);
      assert.ok(result.ok, JSON.stringify(result));
      const [, form = "", inside = ""] = /<form([^>]*)>(.*)<\/form>/s.exec(htmlOf(`given-${name.replaceAll(/\W+/g, "-")}`)) ?? [];
      assert.equal(form, `${own} data-p-sobc="[&quot;it's&quot;]" data-c="cbfi" data-b="sobc"`);
      assert.equal(inside, `<b data-c="rtzt" data-o="cbfi0">x</b>${after}`);
    });
  }

  test("a page or a component returns one with a captured prop and markup before its children", async () => {
    const parts = 'import type { Children } from "statosphere";\nexport function Box({ children, name = "" }: { children: Children; name?: string }) {\n  return <form onChange={() => console.log(name)}><p>Before</p>{children}</form>;\n}\nexport function Item(props: { onClick?: () => void; onMouseDown?: (event: MouseEvent) => void }) {\n  return <button type="button" {...props} />;\n}\n';
    const site = "composition-before";
    names.push(site);
    const root = writeSite(site, {
      ...devFiles,
      "src/parts.tsx": parts,
      "src/pages/index.tsx": 'import { Box, Item } from "../parts.tsx";\nexport default function Page() {\n  return <Box name="a"><Item onClick={() => console.log(1)} /></Box>;\n}\n',
      "src/pages/chips.tsx": 'import { Box, Item } from "../parts.tsx";\nconst Chips = () => <Box><Item onMouseDown={(event) => event.preventDefault()} /></Box>;\nexport default function Page() {\n  return <main><Chips /></main>;\n}\n',
    });
    const result = await build({ root });
    assert.ok(result.ok, JSON.stringify(result));
    for (const [path, name] of [["index.html", "a"], ["chips/index.html", ""]]) {
      const html = readFileSync(`${root}/dist/${path}`, "utf8");
      assert.match(html, new RegExp(`<form data-p-\\w+="\\[&quot;${name}&quot;\\]" data-c="\\w+" data-b="\\w+"><p>Before</p><button type="button" data-c="\\w+" data-o="\\w+">`));
    }
  });

  test("the report gives the captures of each of the two under its own name", async () => {
    const inner = "function Count({ from }: { from: number }) {\n  let own = $state(from);\n  return <b onClick={() => (own += 1)}>{own}</b>;\n}\n";
    const result = await built("captures", `${inner}export function App({ first = "one" }: { first?: string }) {\n  let text = $state(first);\n  $effect(() => { document.title = text; });\n  $client(() => { text += "!"; });\n  return <Count from={12} />;\n}\n`);
    assert.ok(result.ok);
    const captures = result.report.pages.find(({ url }) => url === "/")?.captures.map(({ component, fields, bytes }) => [component, fields, bytes]);
    assert.deepEqual(captures?.sort(), [["App", ["first"], '["one"]'.length], ["Count", ["from"], "[12]".length]]);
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

describe("effects of a component in a branch", () => {
  const lock = (name: string): string => `export function ${name}() {\n  $effect(() => { document.title = "in"; return () => { document.title = "out"; }; });\n  return <i>x</i>;\n}\n`;
  const parts = 'import type { Children } from "statosphere";\nfunction Lock() {\n  $effect(() => { document.title = "in"; return () => { document.title = "out"; }; });\n  return <i>x</i>;\n}\nfunction Fold({ children }: { children?: Children }) {\n  let open = $state(false);\n  return <div><button onClick={() => (open = !open)}>x</button>{open && <div>{children}</div>}</div>;\n}\nfunction Plain({ children }: { children?: Children }) {\n  return <div>{children}</div>;\n}\n';
  const app = (inner: string, before = ""): string => `${parts}export function App({ user = "a" }: { user?: string }) {\n  let on = $state(false);\n  let rows = $state([{ id: "a", on: false }]);\n  ${before}\n  return <main><button onClick={() => { on = !on; rows = []; }}>{user}{rows.length}</button>${inner}</main>;\n}\n`;
  const cases: readonly (readonly [string, string, boolean])[] = [
    ["in a side", app("{on && <Lock />}"), true],
    ["deep in a side", app("{on ? <p><Plain><Lock /></Plain></p> : null}"), true],
    ["in a variable that a side shows", app("{on && <p>{kept}</p>}", "const kept = <Lock />;"), true],
    ["as children that a component shows in a side", app("<Fold><Lock /></Fold>"), true],
    ["in a component that is in a side", `${app("{on && <Held />}")}function Held() {\n  return <p><Lock /></p>;\n}\n`, true],
    ["held in a tag", app("{on && <Any />}", "const Any = [Lock][0]!;"), true],
    ["held by destructuring", app("{on && <p>{kept}</p>}", "const [kept] = [<Lock />];"), true],
    ["assigned later", app("{on && <p>{kept}</p>}", "let kept = <b>x</b>;\n  if (user) kept = <Lock />;"), true],
    ["added to an array", app("{on && <p>{kept}</p>}", "const kept: JSX.Element[] = [];\n  kept.push(<Lock />);"), true],
    ["in a constant of the module", `${app("{on && <p>{kept}</p>}")}const kept = <Lock />;\n`, true],
    ["in a function of the module", `${app("{on && <p>{row()}</p>}")}function row() {\n  return <Lock />;\n}\n`, true],
    ["in no side", app("<Lock />"), false],
    ["under a condition of the build", app('{user === "a" && <Lock />}'), false],
    ["as children that a component always shows", app("<Plain><Lock /></Plain>{on && <Plain />}"), false],
    ["beside a tag the compiler cannot follow", app("<Lock />{on && <Any />}", 'const Any = ["b" as const][0]!;'), false],
  ];
  const emitter = openEmitter("branch-effects", {
    ...Object.fromEntries(cases.map(([, source], index) => [`${index}.tsx`, source])),
    "space/ui.tsx": lock("Lock"),
    "space/app.tsx": 'import * as ui from "./ui.tsx";\nexport function App() {\n  let on = $state(false);\n  return <main><button onClick={() => (on = !on)}>x</button>{on && <ui.Lock />}</main>;\n}\n',
  });
  const paged = openEmitter("branch-effects-layout", {
    "src/pages/_layout.tsx": `${parts}export default function Layout({ children }: { children: Children }) {\n  return <html lang="en"><body><Fold>{children}</Fold></body></html>;\n}\n`,
    "src/pages/index.tsx": `${lock("Lock")}export default function Page() {\n  return <main><Lock /></main>;\n}\n`,
  });
  after(() => {
    emitter.close();
    paged.close();
    removeSite("branch-effects");
    removeSite("branch-effects-layout");
  });
  test("stop with it: named through all of a module", () => {
    assert.match(emitter.emit("space/ui.tsx", { pageModule: false }).client?.code ?? "", /\$pause\(/);
  });
  test("stop with it: in a page whose layout gives its children to a component that shows them in a side", () => {
    assert.match(paged.emit("src/pages/index.tsx", { pageModule: true }).client?.code ?? "", /\$pause\(/);
  });
  cases.forEach(([name, , expected], index) => {
    test(`${expected ? "stop with it" : "carry no code to stop"}: ${name}`, () => {
      const { client, diagnostics } = emitter.emit(`${index}.tsx`, { pageModule: false });
      assert.deepEqual(diagnostics, []);
      assert.equal(client?.code.includes("$pause("), expected);
    });
  });
});

describe("a live component in a branch", () => {
  const child = (body: string): string => `function Child({ n }: { n: number }) {\n  ${body}\n}\n`;
  const branch = (inner: string, more: string): string => `import type { Children } from "statosphere";\n${more}export function App() {\n  let n = $state(0);\n  return <p><button onClick={() => (n += 1)}>+</button>${inner}</p>;\n}\n`;

  test("a first value of `$state` that comes from a live prop is left to the browser where the branch is hidden at build", async () => {
    const body = child("let own = $state(n * 2);\n  return <b onClick={() => (own += 1)}>{own}</b>;");
    const hidden = await built("start", branch("{n > 0 && <Child n={n} />}", body));
    assert.deepEqual(hidden.diagnostics, []);
    assert.match(htmlOf("start"), /<template data-t="[^"]+"><b [^>]*data-p="\[null\]"[^>]*><\/b><\/template>/);
    const shown = await built("start-shown", branch("{n < 1 && <Child n={n} />}", body));
    assert.deepEqual(shown.diagnostics, []);
    assert.match(htmlOf("start-shown"), /<b [^>]*data-p="\[\[0\]\]"[^>]*>0<\/b>/);
  });

  test("an `await` in such a first value is refused", async () => {
    const body = "async function Child({ n }: { n: number }) {\n  let own = $state(await Promise.resolve(n));\n  return <b onClick={() => (own += 1)}>{own}</b>;\n}\n";
    const { diagnostics } = await built("start-await", branch("{n > 0 && <Child n={n} />}", body));
    assert.throws(() => throwRefusal(diagnostics, `${repoRoot}/.tmp/composition-start-await`), /An `await` in a first value that reads a live prop/);
  });

  test("a value of the build is written whatever else waits", async () => {
    const badge = "function Badge({ value, kind }: { value: number; kind: string }) {\n  return <b class={kind}>{value}</b>;\n}\n";
    const card = `${badge}function Card({ n }: { n: number }) {\n  let own = $state(7);\n  return <div><i>{n}</i><Badge value={own} kind="own" /><Badge value={3} kind="const" /><button onClick={() => (own += 1)}>x</button></div>;\n}\n`;
    const result = await built("known", branch("{n > 0 && <Card n={n} />}{n > 1 && <Badge value={4} kind=\"off\" />}{n > 2 && <Badge value={n} kind=\"live\" />}", card));
    assert.deepEqual(result.diagnostics, []);
    const html = htmlOf("known");
    assert.match(html, /<b class="own"[^>]*>7<\/b>/);
    assert.match(html, /<b class="const"[^>]*>3<\/b>/);
    assert.match(html, /<b class="off"[^>]*>4<\/b>/);
    assert.match(html, /<b class="live"[^>]*><\/b>/);
  });

  test("a component that gives back a bound element as the root is refused", async () => {
    const scope = "function Scope({ children }: { children: Children }) {\n  return <>{children}</>;\n}\n";
    await assert.rejects(built("given-back", app('<Scope><div onClick={() => (n += 1)}>{n}</div></Scope>', "", scope)), /which gives back an element that a component on it already binds/);
  });

  test("a method called on a prop with no value yet does not fail the build", async () => {
    const result = await built("late", branch("{n > 0 && <Child n={n} />}", child("const text = $derived(n.toFixed(2));\n  return <b title={n.toFixed(1)}>{text}{n.toFixed(0) === \"1\" ? <i>{n.toFixed(3)}</i> : null}</b>;")));
    assert.deepEqual(result.diagnostics, []);
  });

  test("an element of another component, given as children, is found in the template", async () => {
    const fold = "function Fold({ children }: { children: Children }) {\n  let open = $state(false);\n  return <div><button onClick={() => (open = !open)}>x</button>{open && <div>{children}</div>}</div>;\n}\n";
    const result = await built("children", branch("<Fold><b>{n}</b></Fold>", fold));
    assert.deepEqual(result.diagnostics, []);
    const whole = await built("children-live", branch("<Fold><Own /></Fold>", `${fold}function Own() {\n  let m = $state(0);\n  return <b onClick={() => (m += 1)}>{m}</b>;\n}\n`));
    assert.deepEqual(whole.diagnostics, []);
  });
});
