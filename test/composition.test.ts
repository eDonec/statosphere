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
    ["one of two components", app("n > 1 ? <Leaf n={n} /> : <Leaf n={1} />"), /A root that `App` chooses by `n`, which follows state, is not supported\./],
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

describe("a root chosen in the build", () => {
  const parts = 'import type { Children } from "statosphere";\ntype Part = (props: any) => JSX.Element;\nconst Loud = ({ children, ...rest }: any) => <b {...rest}>{children}</b>;\nconst Calm = ({ children }: any) => <i>{children}</i>;\nfunction Tag({ as: Held = Loud, children, ...rest }: { as?: Part | "a" | "input"; children?: Children; [name: string]: unknown }) {\n  let n = $state(0);\n  return <Held {...rest} title={String(n)} onClick={() => (n += 1)}>{children}</Held>;\n}\nfunction Still({ as, children, ...rest }: { as?: Part | "a" | "input" | "select"; children?: Children; [name: string]: unknown }) {\n  const Held = as ?? Loud;\n  return <Held {...rest}>{children}</Held>;\n}\n';
  const app = (root: string, more = ""): string => `${parts}${more}export function App() {\n  return <p>${root}</p>;\n}\n`;

  test("a value the compiler did not see is an error that names the tag, the value and those it knows", async () => {
    await assert.rejects(built("form-unknown", app("<Tag as={pick()}>x</Tag>", "const pick = (): Part => Calm;\n")), /app\.tsx:7:10: This tag holds a component that no page or component of the site gives it by name, `Calm`\. .* It has seen `Loud`\./);
    await assert.rejects(built("form-name", app('<Tag as={String("xmp") as "a"}>x</Tag><Tag as="a">y</Tag>', "")), /This tag holds "xmp"\./);
  });

  test("a name in a static component is written as that element, with every value escaped", async () => {
    const result = await built("form-still", app('<Still as="a" href={"javascript:x"} title={bad}>{bad}</Still><Still as="input" value={bad} disabled /><Still as="select" value="2"><option value="2">two</option></Still><Still>{bad}</Still>', "const bad = '\"><script>alert(1)</script>';\n"));
    assert.ok(result.ok);
    const html = htmlOf("form-still");
    assert.doesNotMatch(html, /<script>|javascript:/);
    assert.match(html, /<input [^>]*value="&quot;&gt;&lt;script&gt;/);
    assert.match(html, /disabled/);
    assert.doesNotMatch(html, /<\/input>/);
    assert.match(html, /<option value="2" selected[^>]*>two<\/option><\/select>/);
    assert.match(html, /<b>&quot;&gt;&lt;script|<b>"&gt;&lt;script/);
  });

  test("an element in one form and a provider of several children in another is refused", async () => {
    const { diagnostics } = await built("form-mixed", "const Menu = $context.live<{ n: number }>();\nexport function App({ on = true }: { on?: boolean }) {\n  let n = $state(0);\n  return on ? <Menu.Provider value={{ n }}><b /><i /></Menu.Provider> : <p onClick={() => (n += 1)}>{n}</p>;\n}\n");
    assert.deepEqual(diagnostics.map(({ code }) => code), ["SS1900"]);
  });
});

describe("an only child", () => {
  const hostile = '</p><script>alert(1)</script><img src=x onerror=alert(1)> &amp; "';
  const escaped = "&lt;/p&gt;&lt;script&gt;alert(1)&lt;/script&gt;&lt;img src=x onerror=alert(1)&gt; &amp;amp; \"";
  const parts = `import { type Children, raw } from "statosphere";\nconst bad = ${JSON.stringify(hostile)};\nfunction Show({ children }: { children?: Children }) {\n  return <p>{children}</p>;\n}\nfunction Through({ children }: { children?: Children }) {\n  return <Show>{children}</Show>;\n}\nfunction Titled({ children }: { children?: Children }) {\n  return <i title={typeof children === "string" ? children : "markup"}>x</i>;\n}\nfunction Call({ children }: { children: (text: string) => Children }) {\n  return <p>{children(bad)}</p>;\n}\n`;

  test("is escaped once, where it is written, however far it is passed", async () => {
    const result = await built("child-hostile", `${parts}export function App() {\n  return <div><Show>{bad}</Show><Through>{bad}</Through><Show>{[bad, <b>{bad}</b>]}</Show><Call>{(text) => text}</Call><Call>{(text) => <b>{text}</b>}</Call><Show>{raw("<u>raw</u>")}</Show><Titled>{bad}</Titled></div>;\n}\n`);
    assert.deepEqual(result.diagnostics, []);
    const html = htmlOf("child-hostile");
    assert.ok(html.includes(`<div><p>${escaped}</p><p>${escaped}</p><p>${escaped}<b>${escaped}</b></p><p>${escaped}</p><p><b>${escaped}</b></p><p><u>raw</u></p><i title="${escaped.replaceAll('"', "&quot;")}">x</i></div>`), html);
    assert.doesNotMatch(html, /<script|<img/);
  });

  test("a function that reads state is refused between the tags, with the form that works", async () => {
    const { diagnostics } = await built("child-function", 'function Value({ children }: { children: (n: number) => string }) {\n  return <p>{children(5)}</p>;\n}\nexport function App() {\n  let n = $state(0);\n  return <div onClick={() => (n += 1)}><Value>{(v) => v + "," + n}</Value><Value children={(v) => v + "," + n} /></div>;\n}\n');
    assert.deepEqual(diagnostics.map(({ code, message }) => [code, message.split("\n")[0]]), [["SS1900", "A function that reads state, written between the tags, is not supported."]]);
  });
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

describe("what a caller gives a component", () => {
  const imported = 'import type { Children } from "statosphere";\n';

  test("reaches it in its place, beside the data that the component keeps itself", async () => {
    const box = `${imported}function Box({ children, name }: { children: Children; name: string }) {\n  return <form onChange={() => console.log(name)}><p>Before</p>{children}</form>;\n}\nfunction Item(props: { onClick?: () => void }) {\n  return <button type="button" {...props} />;\n}\nexport function App() {\n  return <Box name="a"><Item onClick={() => console.log(1)} /></Box>;\n}\n`;
    assert.deepEqual((await built("own-data", box)).diagnostics, []);
    assert.match(htmlOf("own-data"), /<form data-p-\w+="\[&quot;a&quot;\]" data-c="\w+" data-b="\w+"><p>Before<\/p><button type="button" data-c="\w+" data-o="\w+"><\/button><\/form>/);
  });

  test("is not taken for the answer that nothing it follows can change", async () => {
    const said = `${imported}const Size = $context({ size: "none" });\nexport function Group({ children }: { children?: Children }) {\n  let size = $state("s");\n  return <div onClick={() => (size = "l")}><Size.Provider value={{ size }}>{children}</Size.Provider></div>;\n}\nfunction Said() {\n  const { size } = { size: "x" };\n  const group = $use(Size);\n  return <b title={size}>{group.size}</b>;\n}\nfunction Outer() {\n  $effect(() => { document.title = "on"; });\n  return <Said />;\n}\nexport const App = () => <Group><Outer /></Group>;\n`;
    assert.deepEqual((await built("own-still", said)).diagnostics, []);
    assert.match(htmlOf("own-still"), /<b title="x" data-c="\w+" data-b="\w+">s<\/b>/);
  });
});

describe("the parts of a library in the rows of a list held in state", () => {
  const list = (row: string, parts: string): string => `import type { Children } from "statosphere";\n${parts}\nexport function App() {\n  let items = $state([{ id: "a" }]);\n  return <ul onClick={() => (items = [])}>{${row}}</ul>;\n}\n`;
  const provider = "const Row = $context.live<{ id: string }>();\nfunction Fold({ id, children }: { id: string; children?: Children }) {\n  return <Row.Provider value={{ id }}>{children}</Row.Provider>;\n}\n";
  const given = (rows: string): string =>
    `import type { Children } from "statosphere";\nfunction List({ items, children }: { items: { id: string }[]; children: (item: { id: string }) => Children }) {\n  return <ul>{items.map((item) => ${rows})}</ul>;\n}\nexport function App() {\n  let items = $state([{ id: "a" }]);\n  return <main onClick={() => (items = [])}><List items={items}>{(item) => <li key={item.id}>{item.id}</li>}</List></main>;\n}\n`;
  const codesOf = async (name: string, source: string): Promise<string[]> => (await built(name, source)).diagnostics.map(({ code, message }) => `${code} ${message.split("\n")[0]}`);

  test("a component with no element of its own is refused as the row, and may stand in it", async () => {
    assert.deepEqual(await codesOf("row-provider", list("items.map((item) => <Fold key={item.id} id={item.id}><li>{item.id}</li></Fold>)", provider)), ["SS1300 A row of this list is the component `<Fold>`, and the compiler cannot see that it always returns one host element."]);
    assert.deepEqual(await codesOf("row-in-provider", list("items.map((item) => <li key={item.id}><Fold id={item.id}><b>{item.id}</b></Fold></li>)", provider)), []);
  });

  test("a component that is the row and gives back several elements is an error of the build", async () => {
    const wrap = "const Wrap = ({ children }: { children?: Children }) => <>{children}</>;\n";
    await assert.rejects(built("row-several", list("items.map((item) => <Wrap key={item.id}><li>{item.id}</li><li>2</li></Wrap>)", wrap)), /has rows that are 2 elements, given by the component that is the row\. The browser shows and moves a row as one element/);
    assert.deepEqual(await codesOf("row-one", list("items.map((item) => <Wrap key={item.id}><li>{item.id}</li></Wrap>)", wrap)), []);
  });

  for (const [name, rows] of [["in", "<li key={item.id}>{children(item)}</li>"], ["as", "children(item)"]] as const) {
    test(`a function of the parent called ${name} the row is one error, with the form that works`, async () => {
      const { diagnostics } = await built(`row-function-${name}`, given(rows));
      assert.deepEqual(diagnostics.map(({ code }) => code), ["SS1310"]);
      assert.match(diagnostics[0]?.message ?? "", /^`children\(item\)` in a row of this list calls a function that the parent gives/);
      assert.match(diagnostics[0]?.fix ?? "", /Let the parent make the rows and give them as the children/);
    });
  }

  test("a reader of a context that follows state is let go with its row", () => {
    const source = `import type { Children } from "statosphere";\nconst Size = $context({ size: "none" });\nfunction Group({ children }: { children?: Children }) {\n  let size = $state("s");\n  return <div onClick={() => (size = "l")}><Size.Provider value={{ size }}>{children}</Size.Provider></div>;\n}\nfunction Sized({ id }: { id: string }) {\n  const group = $use(Size);\n  return <i data-size={group.size}>{id}</i>;\n}\nexport function App() {\n  let items = $state([{ id: "a" }]);\n  return <main><Group><ul>{items.map((item) => <li key={item.id}><Sized id={item.id} /></li>)}</ul></Group><button onClick={() => (items = [])}>x</button></main>;\n}\n`;
    const emitter = openEmitter("composition-ends", { "index.tsx": source });
    try {
      const { client } = emitter.emit("index.tsx", { pageModule: false });
      assert.match(client?.code ?? "", /\$root\.\$end = \(\) => \{\n {4}\$y\d\.delete\(\$flush\);/);
      assert.match(client?.code ?? "", /\$r\.parentNode \|\| \(\$w0\.delete\(\$r\), \$drop\(\$r\)\)/);
    } finally {
      emitter.close();
      removeSite("composition-ends");
    }
  });
});
