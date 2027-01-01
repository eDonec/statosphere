import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { after, describe, test } from "node:test";
import { build } from "../src/build/index.ts";
import { openEmitter } from "./helpers/emit.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { throwRefusal } from "./helpers/refusal.ts";
import { removeSite, repoRoot, writeSite } from "./helpers/site.ts";

const names: string[] = [];
after(() => names.forEach(removeSite));

const kept = (returns: string): string => `type Rest = JSX.IntrinsicElements["button"] & { tip?: string };\nconst Plain = (props: Rest) => <button {...props} />;\nfunction Tipped({ tip, ...rest }: Rest) {\n  const button = <Plain {...rest} />;\n  ${returns}\n}\nexport function App() {\n  let n = $state(0);\n  return <div>{n}<Tipped onClick={() => (n += 1)} /></div>;\n}\n`;

const page = (body: string): string => `import { App } from "../app.tsx";\nexport default function Page() {\n  return <main>${body}</main>;\n}\n`;

async function built(name: string, app: string, body = "<App />") {
  const site = `composition-${name}`;
  names.push(site);
  const root = writeSite(site, { ...devFiles, "src/app.tsx": app, "src/pages/index.tsx": page(body) });
  return build({ root });
}

const htmlOf = (name: string): string => readFileSync(`${repoRoot}/.tmp/composition-${name}/dist/index.html`, "utf8");

const script = (name: string): string => readdirSync(`${repoRoot}/.tmp/composition-${name}/dist/_stato`).filter((file) => file.endsWith(".js")).map((file) => readFileSync(`${repoRoot}/.tmp/composition-${name}/dist/_stato/${file}`, "utf8")).join("\n");

const leaf = "function Leaf({ n }: { n: number }) {\n  return <b>{n}</b>;\n}\n";
const app = (root: string, before = "", more = ""): string => `import type { Children } from "statosphere";\n${leaf}${more}export function App() {\n  let n = $state(0);\n  $effect(() => { document.title = String(n); });\n  ${before}\n  return ${root};\n}\n`;

describe("a component as the root of a live component", () => {
  const emitted: readonly (readonly [string, string, string | RegExp])[] = [
    ["a tag held in a variable", app("<Any n={n} />", "const Any = [Leaf][0]!;"), "SS1001"],
    ["a fragment around it", app("<><Leaf n={n} /></>"), "SS1001"],
    ["one of two components", app("n > 1 ? <Leaf n={n} /> : <Leaf n={1} />"), /A root that `App` chooses by `n`, which follows state, is not supported\./],
    ["`load` on it", app('<Leaf n={n} load="idle" />'), /The `load` attribute on `<Leaf>`, which starts with the live component that returns it, is not supported\./],
    ["a name that holds an element, after an early return", kept("if (!tip) return button;\n  return <span>{button}<i>{tip}</i></span>;"), "SS1001"],
    ["a name that holds an element, on one side", kept("return tip ? <span>{button}<i>{tip}</i></span> : button;"), "SS1001"],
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

  const apart: readonly (readonly [string, string, RegExp])[] = [
    ["children of more than one element", app("<Many><b>a</b><b>b</b></Many>", "", "function Many({ children }: { children: Children }) {\n  return <>{children}</>;\n}\n"), /<template data-c="\w+"[^>]*><\/template><b>a<\/b><b>b<\/b>/],
    ["no element at times", app("<None on={false} />", "", "function None({ on }: { on: boolean }) {\n  return on ? <b>x</b> : null;\n}\n"), /<template data-c="\w+"[^>]*><\/template>/],
    ["an element that the live one binds", app("<Scope><div onClick={() => (n += 1)}>{n}</div></Scope>", "", "function Scope({ children }: { children: Children }) {\n  return <>{children}</>;\n}\n"), /<template data-c="\w+"[^>]*><\/template><div data-r="\w+">/],
  ];
  for (const [name, source, html] of apart) {
    test(`around a component that gives ${name}, it has a template of its own`, async () => {
      const place = name.replaceAll(" ", "-");
      assert.deepEqual((await built(place, source)).diagnostics, []);
      assert.match(htmlOf(place), html);
    });
  }

  test("a component that gives several elements which its text does not show fails the build and says so", async () => {
    const given = "function Given({ render }: { render: () => JSX.Element }) {\n  return <>{render()}</>;\n}\n";
    await assert.rejects(built("given", app("<Given render={() => <><b>a</b><b>b</b></>} />", "", given)), /`App` is a live component and returns `<Given>`, which gives something other than one HTML element/);
  });
});

describe("a component that a live one returns, where only what it returns is live", () => {
  const button = "const Button = ({ off }: { off?: boolean }) => <button disabled={off}>a</button>;\n";
  const shown = '<i title={own ? "off" : "on"}>x</i>';
  for (const [name, pick] of [
    ["a prop under another name with a default", `function Pick({ off: own = false, wide }: { off?: boolean; wide?: boolean }) { return wide ? <Button /> : ${shown}; }`],
    ["a field of a context", `const Kind = $context({ off: false });\nfunction Pick({ wide }: { wide?: boolean }) { const { off: own } = $use(Kind); return wide ? <Button /> : ${shown}; }`],
    ["the rest of its props", 'function Pick({ wide, ...own }: { wide?: boolean; title?: string }) { return wide ? <Button /> : <i title="on" {...own}>x</i>; }'],
  ] as const) {
    test(`is written with ${name}`, async () => {
      const source = `${button}${pick}
function Out({ wide }: { wide?: boolean }) { $effect(() => void document.title); return <Pick wide={wide} />; }
function Lit() { let off = $state(false); return <p onClick={() => (off = !off)}><Button off={off} /></p>; }
export const App = () => <div><Out wide /><Out /><Pick wide /><Pick /><Lit /></div>;
`;
      const site = `chosen-${name.replaceAll(" ", "-")}`;
      assert.deepEqual((await built(site, source)).diagnostics, []);
      assert.match(htmlOf(site), /<div><button data-c="\w+" data-b="\w+ \w+">a<\/button><i title="on" data-c="\w+">x<\/i><button>a<\/button><i title="on">x<\/i><p /);
    });
  }
});

describe("a function that gives the root", () => {
  const parts = 'import type { Children } from "statosphere";\ntype Rest = JSX.IntrinsicElements["button"];\ntype Render = (props: Rest) => JSX.Element;\nexport function Trigger({ render, children, ...rest }: { render: Render; children?: Children; title?: string }) {\n  let open = $state(false);\n  return render({ ...rest, "aria-expanded": open, onClick: () => (open = !open), children });\n}\n';
  const box = (use: string, before = "", more = ""): string => `${parts}${more}export function App({ label = "x" }: { label?: string }) {\n  let busy = $state(false);\n  ${before}\n  return <div>${use}<b onClick={() => (busy = !busy)}>{busy ? 1 : 2}</b></div>;\n}\n`;

  test("a component of a library that no use gives a function is built", async () => {
    const result = await built("render-unused", box("<i>x</i>"));
    assert.deepEqual(result.diagnostics, []);
  });

  test("a function that the compiler did not see is an error of the render, which names those it knows", async () => {
    const { diagnostics } = await built("render-spread", box("<Trigger {...made}>x</Trigger><Trigger render={(props) => <button {...props} />}>y</Trigger>", "", "const made = { render: ((n: number) => (props: Rest) => <a {...(props as object)} data-n={n} />)(1) };\n"));
    assert.deepEqual(diagnostics.map(({ code }) => code), ["SS1001"]);
    assert.match(diagnostics[0]?.message ?? "", /returns what `render` makes, and the compiler cannot find a function that is given for it[\s\S]* It has seen `App\$render`\./);
  });

  test("a spread in a default function gives what that function is given, in a row too", async () => {
    const result = await built("render-row", `${parts.replace("{ render, children", "{ render = (props) => <button {...props} />, children").replace("render: Render", "render?: Render")}export function App() {\n  let rows = $state(["a"]);\n  return <ul onClick={() => (rows = [...rows, "b"])}>{rows.map((row) => <li key={row}><Trigger title={row}>x</Trigger></li>)}</ul>;\n}\n`);
    assert.deepEqual(result.diagnostics, []);
    assert.match(htmlOf("render-row"), /<li data-k="a"><button title="a" aria-expanded="false" data-c=/);
  });

  test("one that is given to nothing live stays a function", async () => {
    const result = await built("render-still", `${parts}function Still({ render }: { render: Render }) {\n  return render({ title: "t" });\n}\nexport function App() {\n  return <Still render={(props) => <button {...props} />} />;\n}\n`);
    assert.deepEqual(result.diagnostics, []);
    assert.match(htmlOf("render-still"), /<main><button title="t"><\/button><\/main>/);
  });

  test("a function that reads what is known around it sends that to the browser", async () => {
    const result = await built("render-around", box('<Trigger render={(props) => <button {...props} onFocus={() => alert(up)} />}>x</Trigger>', "const up = label.toUpperCase();"));
    assert.deepEqual(result.diagnostics, []);
    assert.match(htmlOf("render-around"), /data-p-[a-z]+="\[&quot;X&quot;\]"/);
  });

  test("a choice of two functions is called by a name or a default, and the advice for the choice itself is that name", async () => {
    const choice = (name: string, takes: string, body: string) =>
      built(name, `${parts}const plain = (given: Rest) => <button class="plain" {...given} />;\nfunction Pick({ ${takes} }: { render?: Render }) {\n  let n = $state(0);\n  ${body}({ title: "t" + n, onClick: () => (n += 1) });\n}\nexport const App = () => <p><Pick /><Pick render={(given) => <a {...given} />} /></p>;\n`);
    const refusal = (await choice("render-choice", "render", "return (render ?? plain)")).diagnostics.map(({ code, fix }) => `${code} ${fix}`).join("\n");
    assert.match(refusal, /^SS1001 .*`const show = render \?\? plain;`, then `return show\(\{ … \}\)`/);
    for (const [name, takes, body] of [["render-choice-name", "render", "const show = render ?? plain;\n  return show"], ["render-choice-default", "render = plain", "return render"]] as const) {
      assert.deepEqual((await choice(name, takes, body)).diagnostics, []);
      assert.match(htmlOf(name), /<p><button class="plain" title="t0"[^>]*><\/button><a title="t0"/);
    }
  });

  const refused: readonly (readonly [string, string, RegExp])[] = [
    ["state of the component around it", box("<Trigger render={(props) => <button {...props} disabled={busy} />}>x</Trigger>"), /SS1900.*`busy` of `App`, read in a function that another component calls/],
    ["a function that assigns that state", box("<Trigger render={(props) => <button {...props} onFocus={go} />}>x</Trigger>", "const go = () => { busy = true; };"), /SS1900.*`go` of `App`, read in a function/],
    ["the item of a row of a client list", box("<ul>{rows.map((row) => <li key={row}><Trigger render={(props) => <button {...props} title={row} />}>x</Trigger></li>)}</ul><u onClick={() => (rows = [])} />", 'let rows = $state(["a"]);'), /SS1310.*The function given as `render` in a row of this list reads `row`/],
    ["a function that a call made", box("<Trigger render={made}>x</Trigger>", "", "const made = ((n: number) => (props: Rest) => <a {...(props as object)} data-n={n} />)(1);\n"), /SS1001.*`Trigger` is a live component and returns what `render` makes, and the compiler cannot find a function/],
    ["what follows state before a spread that another use gives state too", box("<Late render={(props) => <button {...props} />} aria-expanded={busy} />", "", "export function Late({ render, ...rest }: { render: Render } & Rest) {\n  let open = $state(false);\n  return render({ \"aria-expanded\": open, onClick: () => (open = !open), ...rest });\n}\nexport const used = <Late render={(props) => <button {...props} />} title=\"t\" />;\n"), /SS1900.*`aria-expanded`, written before a spread/],
  ];
  refused.forEach(([name, source, expected], index) => {
    test(`${name} is refused`, async () => {
      const result = await built(`render-refused-${index}`, source);
      const text = result.diagnostics.map(({ code, message, fix }) => `${code} ${message} | ${fix}`).join("\n");
      assert.match(text, expected);
    });
  });
});

describe("a root chosen in the build", () => {
  const parts = 'import type { Children } from "statosphere";\ntype Part = (props: any) => JSX.Element;\nconst Loud = ({ children, ...rest }: any) => <b {...rest}>{children}</b>;\nconst Calm = ({ children }: any) => <i>{children}</i>;\nfunction Tag({ as: Held = Loud, children, ...rest }: { as?: Part | "a" | "input"; children?: Children; [name: string]: unknown }) {\n  let n = $state(0);\n  return <Held {...rest} title={String(n)} onClick={() => (n += 1)}>{children}</Held>;\n}\nfunction Still({ as, children, ...rest }: { as?: Part | "a" | "input" | "select"; children?: Children; [name: string]: unknown }) {\n  const Held = as ?? Loud;\n  return <Held {...rest}>{children}</Held>;\n}\n';
  const app = (root: string, more = ""): string => `${parts}${more}export function App() {\n  return <p>${root}</p>;\n}\n`;

  test("a value the compiler did not see is an error that names the tag, the value and those it knows", async () => {
    await assert.rejects(built("form-unknown", app("<Tag as={pick()}>x</Tag>", "const pick = (): Part => Calm;\n")), /app\.tsx:7:10: This tag holds a component that no page or component of the site gives it by name, `Calm`\. .* It has seen `Loud`\./);
    await assert.rejects(built("form-name", app('<Tag as={String("xmp") as "a"}>x</Tag><Tag as="a">y</Tag>', "")), /This tag holds "xmp"\./);
  });

  test("a name that is not in lower case, and one that is given what its element refuses, are errors at the tag", async () => {
    for (const [index, [name, attributes, expected]] of ([
      ["Object", 'data="javascript:x"', /app\.tsx:11:10: This tag holds "Object", and takes a component or the name of an HTML element in lower case\./],
      ["SCRIPT", "", /app\.tsx:11:10: This tag holds "SCRIPT"/],
      ["script", "", /app\.tsx:11:10: This tag is written as `<script>` and is given `children`\. Its text is written inside it\./],
      ["b", 'onclick="x"', /app\.tsx:11:10: This tag is written as `<b>` and is given the attribute `onclick`\./],
    ] as const).entries()) {
      await assert.rejects(built(`form-upper-${index}`, app(`<Still as={String("${name}") as "a"} ${attributes}>x</Still>`)), expected);
    }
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

  test("an element in one form and a provider of several children in another compiles", async () => {
    const { diagnostics } = await built("form-mixed", "const Menu = $context.live<{ n: number }>();\nexport function App({ on = true }: { on?: boolean }) {\n  let n = $state(0);\n  return on ? <Menu.Provider value={{ n }}><b /><i /></Menu.Provider> : <p onClick={() => (n += 1)}>{n}</p>;\n}\n");
    assert.deepEqual(diagnostics, []);
  });

  const several = (uses: string, count = 16): string => {
    const names = ["Root", "Icon", "Third"].flatMap((name) => Array.from({ length: count }, (_, at) => `${name}${at}`));
    return `import type { Children } from "statosphere";\ntype P = { children?: Children; class?: string; title?: string; onClick?: () => void };\ntype C = (props: P) => JSX.Element;\n${names.map((name) => `function ${name}(props: P) {\n  return <b data-name="${name}" {...props} />;\n}\n`).join("")}function Item({ as: Tag = Root0, icon: Icon = Icon0, third: Third = Third0, children }: { as?: C; icon?: C; third?: C; children?: Children }) {\n  let on = $state(false);\n  return <Tag title={on ? "on" : "off"} onClick={() => (on = !on)}><Icon class={on ? "a" : "b"} /><Third class={on ? "c" : "d"} />{children}</Tag>;\n}\nfunction Outer({ look, ...rest }: { look?: C; icon?: C; children?: Children }) {\n  return <Item as={look} {...rest} />;\n}\nconst pick = (tag: C): C => tag;\nexport function App() {\n  return <p>${uses}</p>;\n}\n`;
  };
  const formsIn = (name: string): number => {
    const folder = `${repoRoot}/.tmp/composition-${name}/dist/_stato`;
    const code = readdirSync(folder).filter((file) => file.endsWith(".js")).map((file) => readFileSync(`${folder}/${file}`, "utf8")).join("");
    return code.split('"on"').length - 1;
  };

  test("three tags make a form for each use and not for each combination", async () => {
    const uses = ["as", "icon", "third"].flatMap((prop, at) => Array.from({ length: 16 }, (_, index) => `<Item ${prop}={${["Root", "Icon", "Third"][at]}${index}} />`));
    const result = await built("form-many", several(uses.join("")));
    assert.deepEqual(result.diagnostics, []);
    assert.equal(formsIn("form-many"), 46);
  });

  test("values that a component between passes on make the forms of its own uses", async () => {
    const result = await built("form-between", several("<Outer look={Root1} icon={Icon1} /><Outer icon={Icon2} /><Item as={Root2} icon={Icon1} />", 3));
    assert.deepEqual(result.diagnostics, []);
    assert.deepEqual([...htmlOf("form-between").matchAll(/data-name="(\w+)"/g)].map(([, name]) => name), ["Root1", "Icon1", "Third0", "Root0", "Icon2", "Third0", "Root2", "Icon1", "Third0"]);
  });

  test("two known values that no use was seen to give together are an error that names both", async () => {
    await assert.rejects(built("form-apart", several("<Item as={Root1} /><Item as={Root0} icon={Icon1} /><Item as={pick(Root1)} icon={Icon1} />", 2)), /app\.tsx:\d+:10: `Tag` holds `Root1` and `Icon` holds `Icon1` and `Third` holds `Third0`, and the compiler has seen no use that gives them together\./);
  });
});

describe("a test of a handler prop", () => {
  for (const [name, side] of [["and", 'onPick && <button type="button" onClick={() => onPick(value + "!")}>{value}</button>'], ["undefined", 'onPick !== undefined && <button type="button" onClick={() => onPick(value + "!")}>{value}</button>'], ["choice", 'onPick ? <button type="button" onClick={() => onPick(value + "!")}>{value}</button> : <b>{value}</b>']] as const) {
    test(`is fixed for each use, though its element reads state: ${name}`, async () => {
      const result = await built(`given-${name}`, `function Pick({ value, onPick }: { value: string; onPick?: (next: string) => void }) {\n  return <div>{${side}}</div>;\n}\nexport function App() {\n  let value = $state("a");\n  return <p><Pick value={value} onPick={(next) => (value = next)} /><Pick value="b" /></p>;\n}\n`);
      assert.deepEqual(result.diagnostics, []);
      assert.match(htmlOf(`given-${name}`), name === "choice" ? /<button[^>]*>a<\/button><\/div><div[^>]*><b[^>]*>b<\/b><\/div>/ : /<button[^>]*>a<\/button><\/div><div[^>]*><\/div>/);
    });
  }
});

describe("a build-time context that a reader only tests", () => {
  const source = (value: string): string => `import type { Children } from "statosphere";
const Ctx = $context<{ id: string } | null>(null);
function Root({ children }: { children: Children }) {
  let on = $state(false);
  return <div onClick={() => (on = !on)}><Ctx.Provider value={${value}}>{children}</Ctx.Provider></div>;
}
function Reader() {
  const c = $use(Ctx);
  return <span>{c ? "yes" : "no"}</span>;
}
export function App() {
  return <Root><Reader /></Root>;
}
`;

  test("refuses a provider whose value may come and go, because it is no object literal", async () => {
    const { diagnostics } = await built("tested-whole", source('on ? { id: "x" } : null'));
    assert.deepEqual(diagnostics.map(({ code }) => code), ["SS1400"]);
  });

  for (const value of ["{ id: String(on) }", "{ ...{ id: String(on) } }", '{ id: "x" }', "null"]) {
    test(`stays as it is where the provider gives ${value}`, async () => {
      const id = `tested-${value.length}`;
      const result = await built(id, source(value));
      assert.deepEqual(result.diagnostics, []);
      assert.match(htmlOf(id), value === "null" ? /<span>no<\/span>/ : /<span>yes<\/span>/);
    });
  }
});

describe("a build-time context, field by field", () => {
  const parts = `import type { Children } from "statosphere";
const Bar = $context<{ value: number; label: string }>({ value: 0, label: "none" });
const Slot = $context<{ attributes: { id?: string } } | null>(null);
function Part({ attributes, children }: { attributes: { id?: string }; children?: Children }) {
  return <Slot.Provider value={{ attributes }}>{children}</Slot.Provider>;
}
function Label({ children }: { children?: Children }) {
  const bar = $use(Bar);
  return <Part attributes={{ id: bar.label }}>{children}</Part>;
}
function Title({ children, ...props }: { children?: Children; class?: string }) {
  const slot = $use(Slot);
  return <h3 {...slot?.attributes} {...props}>{slot ? "in " : "out of "}{children}</h3>;
}
function Named() {
  const { label } = $use(Bar);
  return <i>{label}</i>;
}
function Progress({ value, children }: { value: number; children?: Children }) {
  return <div role="progressbar" aria-valuenow={value}><Bar.Provider value={{ value, ...{ label: "bar" } }}>{children}</Bar.Provider></div>;
}
`;
  const demo = "export function App() {\n  let value = $state(1);\n  return <div onClick={() => (value += 1)}><Progress value={value}><Label><Title>a slot</Title></Label><Named /></Progress><Title class=\"plain\">it</Title></div>;\n}\n";

  test("a reader of a field that no provider makes follow stays static, and so does what it provides", async () => {
    const result = await built("fields", `${parts.replace('...{ label: "bar" }', 'label: "bar"')}${demo}`);
    assert.deepEqual(result.diagnostics, []);
    assert.match(htmlOf("fields"), /<h3 id="bar">in a slot<\/h3><i>bar<\/i><\/div><h3 class="plain">out of it<\/h3>/);
  });

  const read = (name: string, reader: string) => built(`fields-${name.replaceAll(" ", "-")}`, `${parts.replace('...{ label: "bar" }', 'label: "bar"')}function Reader() {\n  ${reader}\n}\n${demo.replace("<Named />", "<Reader />")}`);
  const origin = /`<Bar\.Provider value=\{…\}>` in src\/app\.tsx:20:\d+, which takes state from `<Progress value=\{…\}>` in src\/app\.tsx:\d+/;

  test("a name in a pattern follows its field, and one that follows nothing is a value of the build", async () => {
    const result = await read("pattern", 'const { value, label } = $use(Bar);\n  const twice = value * 2;\n  return <i title={label} onClick={() => console.log({ value })}>{value}, {twice}</i>;');
    assert.deepEqual(result.diagnostics, []);
    assert.match(htmlOf("fields-pattern"), /<i title="bar" data-c="[^>]*>.*1.*2.*<\/i>/);
  });

  for (const [name, reader, code, first] of [
    ["a default that is no literal", "const { value = Math.max(1, 2) } = $use(Bar);\n  return <i>{value}</i>;", "SS1900", "`value = Math.max(1, 2)` in a pattern on `$use(Bar)`, where `value` follows state"],
    ["a field that is taken twice with a default", "const { value: a = 4, value: b = 5 } = $use(Bar);\n  return <i>{a}{b}</i>;", "SS1900", "`value: b = 5` in a pattern on `$use(Bar)`, where `value` follows state"],
    ["a pattern inside the pattern", "const { value: { length } } = $use(Bar) as unknown as { value: string };\n  return <i>{length}</i>;", "SS1900", "`value: { length }` in a pattern on `$use(Bar)`, where `value` follows state"],
    ["a rest", "const { label, ...rest } = $use(Bar);\n  return <i title={label}>{rest.value}</i>;", "SS1900", "`...rest` in a pattern on `$use(Bar)`, where a field follows state"],
    ["the whole value", "const bar = $use(Bar);\n  return <i>{Object.keys(bar).length}</i>;", "SS1900", "A use of the context `bar` other than `bar.field`"],
    ["a statement", 'const { value } = $use(Bar);\n  if (value > 1) console.log("big");\n  return <i>{value}</i>;', "SS1104", "This statement reads state `Bar.value`"],
  ] as const) {
    test(`${name} is refused where the field follows, and the message names the provider and the use that passes state`, async () => {
      const { diagnostics } = await read(name, reader);
      assert.deepEqual(diagnostics.map((found) => found.code), [code]);
      assert.ok(diagnostics[0]?.message.startsWith(first), diagnostics[0]?.message);
      assert.match(diagnostics[0]?.message ?? "", origin);
    });
  }

  test("a statement that reads a field that follows nothing runs in the build, and so does one that reads a first value", async () => {
    const result = await read("statements", 'const { value, label } = $use(Bar);\n  let first = $state(value);\n  if (!label || first > 100) throw new Error("no");\n  return <i title={label}>{value}</i>;');
    assert.deepEqual(result.diagnostics, []);
  });

  test("a provider may be given state in a field that nobody reads", async () => {
    const result = await built("fields-unread", `${parts.replace('...{ label: "bar" }', 'label: "bar"').replace("value: number; label", "value: number; more?: number; label")}function Own({ children }: { children?: Children }) {\n  let more = $state(1);\n  return <div onClick={() => (more += 1)}>{more}<Bar.Provider value={{ value: 1, more, label: "own" }}>{children}</Bar.Provider></div>;\n}\nexport function App() {\n  return <Own><Named /></Own>;\n}\n`);
    assert.deepEqual(result.diagnostics, []);
    assert.match(htmlOf("fields-unread"), /<i>own<\/i>/);
  });
});

describe("a form that only some uses of a component reach", () => {
  const parts = `import type { Children } from "statosphere";
type Given = { title?: string | undefined; "data-active"?: boolean };
const Slot = $context<{ attributes: Given } | null>(null);
function Part({ attributes, children }: { attributes: Given; children?: Children }) {
  return <Slot.Provider value={{ attributes }}>{children}</Slot.Provider>;
}
function Press({ render, active = false, children, ...props }: { render?: Children; active?: boolean; children?: Children; title?: string; onClick?: () => void }) {
  return render ? <Part attributes={{ title: props.title, "data-active": active }}><b>part</b>{render}</Part> : <button type="button" {...props} aria-pressed={active}>{children}</button>;
}
function Title({ children }: { children?: Children }) {
  const slot = $use(Slot);
  return <h3 {...slot?.attributes}>{children}</h3>;
}
`;
  const app = (uses: string, more = ""): string => `${parts}${more}export function App() {\n  let on = $state(false);\n  return <div>${uses}</div>;\n}\n`;

  test("takes no state from the uses that never reach it", async () => {
    const result = await built("reach-none", app('<Press active={on} onClick={() => (on = !on)}>x</Press><Press title="a" active render={<Title>in</Title>} />'));
    assert.deepEqual(result.diagnostics, []);
    assert.match(htmlOf("reach-none"), /<b>part<\/b><h3 title="a" data-active="">in<\/h3>/);
  });

  test("nor through a component between that passes its props on", async () => {
    const outer = "function Outer({ children, ...rest }: { render?: Children; active?: boolean; children?: Children; title?: string; onClick?: () => void }) {\n  return <Press {...rest}>{children}</Press>;\n}\n";
    const result = await built("reach-between", app('<Outer active={on} onClick={() => (on = !on)}>x</Outer><Outer title="a" active render={<Title>in</Title>} />', outer));
    assert.deepEqual(result.diagnostics, []);
    assert.match(htmlOf("reach-between"), /<b>part<\/b><h3 title="a" data-active="">in<\/h3>/);
  });

  test("is refused where one use reaches it with state and a reader spreads the field, and the message names that use", async () => {
    const { diagnostics } = await built("reach-both", app('<Press active={on} onClick={() => (on = !on)}>x</Press><Press active={on} render={<Title>in</Title>} />'));
    assert.deepEqual(diagnostics.map(({ code }) => code), ["SS1900"]);
    assert.match(diagnostics[0]?.message ?? "", /spread attribute that reads state[\s\S]*`<Slot\.Provider value=\{…\}>` in src\/app\.tsx:5:\d+, which takes state from `<P[a-z]+ [a-z]+=\{…\}>`/);
  });
});

describe("an error in a component that only a page makes live", () => {
  const app = (child: string): string => `import type { Children } from "statosphere";\ntype Props = { v: number; onPick?: () => void; children?: Children };\nconst Ctx = $context<{ x: number }>({ x: 0 });\nfunction Read() {\n  const c = $use(Ctx);\n  return <b>{c.x > 1}</b>;\n}\nfunction Child({ v, onPick }: Props) {\n  ${child}\n}\nfunction Mid({ w }: { w: number }) {\n  return <p><Child v={w} /></p>;\n}\nexport function App() {\n  let n = $state(1);\n  return <main onClick={() => (n += 1)}><Mid w={n} /></main>;\n}\n`;
  const chain = "`<Child v={…}>` in src/app.tsx:12:13, which takes state from `<Mid w={…}>` in src/app.tsx:16:41";
  const cases: readonly (readonly [string, string, string, string])[] = [
    ["a text of another type", "return <b>{v > 1}</b>;", "SS1900", `because it follows \`v\`, to which ${chain}, passes state,`],
    ["a style of another form", "return <b style={Object.assign({}, { width: v })}>x</b>;", "SS1900", ` The prop \`v\` follows state, because ${chain}, passes it.`],
    ["a text from a constant", "const more = v + 1; return <b>{more > 1}</b>;", "SS1900", `because it follows \`v\`, to which ${chain}, passes state,`],
    ["JSX in a function", "const f = () => <i>{v}</i>; return <b title={String(v)}>{f()}</b>;", "SS1900", ` The prop \`v\` follows state, because ${chain}, passes it.`],
    ["a statement", "if (v > 1) console.log(1); return <b>{v}</b>;", "SS1104", ` The prop \`v\` follows state, because ${chain}, passes it.`],
    ["a root chosen by it", "return v > 1 ? <b>a</b> : <i>b</i>;", "SS1900", `, to which ${chain}, passes state,`],
    ["a field of a context that a constant of its page makes follow", "return <div><Ctx.Provider value={{ x: v }}><Read /></Ctx.Provider></div>;", "SS1900", ` The field \`x\` follows state because of \`<Ctx.Provider value={…}>\` in src/app.tsx:9:15, which takes state from ${chain}.`],
  ];
  for (const [name, child, code, expected] of cases) {
    test(`names each use up to the one that holds the state: ${name}`, async () => {
      const { diagnostics } = await built(`origin-${name.split(" ").slice(0, 4).join("-").toLowerCase()}`, app(child));
      assert.equal(diagnostics[0]?.code, code);
      assert.ok(diagnostics[0]?.message.includes(expected), diagnostics[0]?.message);
    });
  }

  test("says nothing of a page where the component has the state itself", async () => {
    const { diagnostics } = await built("origin-own", app("let own = $state(1);\n  return <b title={String(v)} onClick={() => (own += 1)}>{own > 1}</b>;"));
    assert.deepEqual(diagnostics.map(({ code }) => code), ["SS1900"]);
    assert.doesNotMatch(diagnostics[0]?.message ?? "", /Child|Mid/);
  });
});

describe("a function that a use gives and only the build can call", () => {
  const shown = (body: string, uses: string): string => `import type { Children } from "statosphere";\nconst Bar = $context<{ value: number }>({ value: 0 });\nexport function Progress({ value, children }: { value: number; children?: Children }) {\n  return <Bar.Provider value={{ value }}><div aria-valuenow={value}>{children}</div></Bar.Provider>;\n}\nexport function Value({ children }: { children?: (value: number) => Children }) {\n  const { value } = $use(Bar);\n  ${body}\n}\nfunction Direct({ value, onPick, children }: { value: number; onPick?: () => void; children?: (value: number) => Children }) {\n  return <p onClick={onPick}>{children ? children(value) : value}</p>;\n}\nexport function Moving() {\n  let value = $state(50);\n  return <main onClick={() => (value = 77)}>${uses}</main>;\n}\nexport function Still() {\n  return <Progress value={3}><Value>{(v) => <b>{v} of 10</b>}</Value></Progress>;\n}\nexport function App() {\n  return <section><Moving /><Still /></section>;\n}\n`;
  const inside = "return <span>{children ? children(value) : value}</span>;";
  const text = "<Progress value={value}><Value /></Progress>";
  const cases: readonly (readonly [string, string])[] = [
    ["a condition in the element", inside],
    ["a condition with the sides the other way", "return <span>{!children ? value : children(value)}</span>;"],
    ["two returns", "return children ? <span>{children(value)}</span> : <span>{value}</span>;"],
    ["an early return", "if (children) return <span>{children(value)}</span>;\n  return <span>{value}</span>;"],
  ];
  for (const [name, body] of cases) {
    test(`does not stop the build because another page changes the value: ${name}`, async () => {
      const root = `built-call-${name.split(" ").slice(0, 5).join("-")}`;
      const { diagnostics } = await built(root, shown(body, text));
      assert.deepEqual(diagnostics, []);
      const html = htmlOf(root);
      assert.ok(html.includes("<div aria-valuenow=\"3\"><span><b>3 of 10</b></span></div>"), html);
      assert.match(html, /<span data-c="\w+"[^>]*>50<\/span>/);
      assert.doesNotMatch(script(root), /of 10/);
    });
  }

  test("takes the value from a prop, also beside a handler", async () => {
    const { diagnostics } = await built("built-call-prop", shown(inside, "<Direct value={value} /><Direct value={4} onPick={() => (value = 1)}>{(v) => <b>{v} of 10</b>}</Direct>"));
    assert.deepEqual(diagnostics, []);
    assert.match(htmlOf("built-call-prop"), /<p data-c[^>]*><b>4 of 10<\/b><\/p>/);
  });

  test("builds where no use gives the function", async () => {
    const { diagnostics } = await built("built-call-none", 'import type { Children } from "statosphere";\nconst Bar = $context<{ value: number }>({ value: 0 });\nfunction Value({ children }: { children?: (value: number) => Children }) {\n  const bar = $use(Bar);\n  return <span>{children ? children(bar.value) : bar.value}</span>;\n}\nexport function App() {\n  let count = $state(1);\n  return <div><button type="button" onClick={() => (count += 1)}>More</button><Bar.Provider value={{ value: count }}><Value /></Bar.Provider></div>;\n}\n');
    assert.deepEqual(diagnostics, []);
    assert.match(script("built-call-none"), /textContent=\w+\.value/);
  });

  test("leaves a function that reads state to the browser, which gets it", async () => {
    const { diagnostics } = await built("built-call-sent", 'function Value({ value, children }: { value: number; children: (n: number) => string }) {\n  return <p>{children(value)}</p>;\n}\nexport function App() {\n  let n = $state(0);\n  return <div onClick={() => (n += 1)}><Value value={5} children={(v) => v + "," + n} /><Value value={n} children={(v) => v + "."} /></div>;\n}\n');
    assert.deepEqual(diagnostics, []);
    const html = htmlOf("built-call-sent");
    assert.ok(html.includes(">5,0</p>") && html.includes(">0.</p>"), html);
    assert.match(script("built-call-sent"), /textContent=(\w+)\(\w+\)/);
  });

  test("stops the build where one use has both, and names it", async () => {
    const stopped = async (name: string, source: string): Promise<string> => (await built(name, source)).diagnostics.map(({ code, file, message }) => `${code} ${file} ${message}`).join("\n");
    const context = await stopped("built-call-both", shown(inside, "<Progress value={value}><Value>{(v) => <b>{v}</b>}</Value></Progress>"));
    assert.match(context, /^SS2070 src\/app\.tsx `<Value>` is given `children`, a function that the build calls with `value`, which follows state here\./);
    assert.match(context, /`Layout` > `Page` > `App` > `Moving` > `Progress` > `Value`\.$/);
    assert.match(await stopped("built-call-both-prop", shown(inside, "<Direct value={value}>{(v) => <b>{v}</b>}</Direct>")), /^SS2070 [^`]*`<Direct>` is given `children`, a function that the build calls with `value`[\s\S]*`Moving` > `Direct`\.$/);
  });

  test("is called with a first value that a provider maps, beside a row that takes it", async () => {
    const page = (inRow: string): string => `import type { Children } from "statosphere";
const Held = $context<{ picked: readonly string[]; stored: readonly string[] }>();
function Root({ value, children }: { value: string; children?: Children }) {
  let picked = $state([value]);
  return <Held.Provider value={{ picked, stored: picked.map((one) => one + "!") }}><div>{children}</div></Held.Provider>;
}
function Shown({ children }: { children?: (stored: readonly string[]) => JSX.Element }) {
  const { stored } = $use(Held);
  return <b>{children ? children(stored) : stored.join()}</b>;
}
export function App() {
  let rows = $state([{ id: 1, pick: "b" }]);
  return <main onClick={() => (rows = [])}><Root value="z"><Shown>{(stored) => <i>{stored.join()}</i>}</Shown></Root><ul>{rows.map((row) => <li key={row.id}><Root value={row.pick}>${inRow}</Root></li>)}</ul></main>;
}
`;
    assert.deepEqual((await built("built-call-first", page("<Shown />"))).diagnostics, []);
    assert.match(htmlOf("built-call-first"), /<b><i>z!<\/i><\/b>/);
    const { diagnostics } = await built("built-call-first-row", page("<Shown>{(stored) => <i>{stored.join()}</i>}</Shown>"));
    assert.deepEqual(diagnostics.map(({ code }) => code), ["SS2070"]);
  });

  test("is still refused where it reads state of its own component", async () => {
    const { diagnostics } = await built("built-call-own", shown("let n = $state(value);\n  return <span onClick={() => (n += 1)}>{children ? children(n) : n}</span>;", text));
    assert.ok(diagnostics.some(({ code }) => code === "SS1131" || code === "SS1900"), String(diagnostics.length));
  });
});

describe("what stands between the tags of a use", () => {
  const parts = `import type { Children } from "statosphere";
function Box({ children, value }: { children?: Children; value: number }) {
  return children ? <div data-val={value}>{children}</div> : <span data-val={value} />;
}
function Badge({ n }: { n: number }) {
  return <b>{n}</b>;
}
function Item({ children, count }: { children?: Children; count: number }) {
  return <li>{children && <Badge n={count} />}<i>{count}</i></li>;
}
`;
  const app = (uses: string, more = ""): string => `${parts}${more}export function App() {\n  let n = $state(1);\n  return <div onClick={() => (n += 1)}>${uses}</div>;\n}\n`;

  test("counts as the prop that it is, so the form that it leads to gets the state of the use", async () => {
    const result = await built("between-form", app("<Box value={n}>kids</Box>"));
    assert.deepEqual(result.diagnostics, []);
    assert.match(htmlOf("between-form"), /<div data-val="1" data-c="\w+" data-o="\w+">kids<\/div>/);
  });

  test("counts where the component tests it in its JSX", async () => {
    const result = await built("between-test", app("<Item count={n}>x</Item><Item count={n} />"));
    assert.deepEqual(result.diagnostics, []);
    assert.match(htmlOf("between-test"), /<li[^>]*><b[^>]*>1<\/b><i[^>]*>1<\/i><\/li><li[^>]*><i[^>]*>1<\/i><\/li>/);
  });

  test("counts through a component that spreads its props", async () => {
    const result = await built("between-spread", app("<Outer value={n}>kids</Outer>", "function Outer(props: { children?: Children; value: number }) {\n  return <Box {...props} />;\n}\n"));
    assert.deepEqual(result.diagnostics, []);
    assert.match(htmlOf("between-spread"), /<div data-val="1" data-c=/);
  });
});

describe("a test for whether a prop is given", () => {
  const popup = `import type { Children } from "statosphere";
const Pop = $context<{ begins: boolean }>();
function Follow({ open, begin = false }: { open?: boolean | undefined; begin?: boolean }) {
  $effect(() => { document.title = String(open); });
  return <span hidden data-begin={begin} />;
}
function Popup({ open, defaultOpen = false, children }: { open?: boolean | undefined; defaultOpen?: boolean; children?: Children }) {
  return <Pop.Provider value={{ begins: open === undefined && defaultOpen }}>{children}{(open !== undefined || defaultOpen) && <Follow open={open} begin={open === undefined && defaultOpen} />}</Pop.Provider>;
}
function Shown() {
  const pop = $use(Pop);
  return <i>{String(pop.begins)}</i>;
}
`;
  const app = (state: string, value = "open"): string => `${popup}function Inner({ open }: { open?: boolean }) {\n  return <p><Popup open={open} defaultOpen><Shown /></Popup></p>;\n}\nexport function App() {\n  let open = ${state};\n  let other = $state(1);\n  const shut = $derived(!open);\n  return <div onClick={() => { open = !open; other += 1; }}>{other}<Popup open={${value}} defaultOpen><Shown /></Popup><Popup defaultOpen><Shown /></Popup><Inner open={shut} /></div>;\n}\n`;
  const shown = (name: string): string[] => [...htmlOf(name).matchAll(/<i[^>]*>\w+<\/i>/g)].map(([text]) => text);

  for (const [index, value] of ["open", "!open", "open && other > 1", "shut", "open ? other === 1 : shut"].entries()) {
    test(`is fixed for a use whose state is never undefined: ${value}`, async () => {
      const result = await built(`absent-${index}`, app("$state(false)", value));
      assert.deepEqual(result.diagnostics, []);
      assert.deepEqual(shown(`absent-${index}`), ["<i>false</i>", "<i>true</i>", "<i>false</i>"]);
      assert.doesNotMatch(htmlOf(`absent-${index}`), /<template data-t/);
    });
  }

  for (const [index, state] of ["$state<boolean | undefined>(undefined)", "$state<boolean | undefined>(true)", "$state<boolean>()", "$state(true as boolean | undefined)"].entries()) {
    test(`follows state that may be undefined: ${state}`, async () => {
      const result = await built(`absent-maybe-${index}`, app(state));
      assert.deepEqual(result.diagnostics, []);
      assert.match(shown(`absent-maybe-${index}`)[0] ?? "", /<i data-c=/);
    });
  }

  test("follows where one of the uses may give undefined", async () => {
    const result = await built("absent-one", app("$state(false)").replace('<Popup defaultOpen>', '<Popup open={maybe} defaultOpen>').replace("let other", "let maybe = $state<boolean | undefined>(undefined);\n  let other").replace("other += 1;", "other += 1; maybe = true;"));
    assert.deepEqual(result.diagnostics, []);
    assert.ok(shown("absent-one").every((text) => text.startsWith("<i data-c=")), shown("absent-one").join());
  });
});

describe("a first value that nothing assigns", () => {
  const box = (body: string, use = '<Box value="zzz" />', outer = ""): string => `function Box({ value, start = "a" }: { value?: string; start?: string }) {\n  let first = $state(value ?? start);\n  let n = $state(0);\n  ${body}\n}\nfunction Show({ text }: { text: string }) {\n  return <i>{text}</i>;\n}\nexport function App() {\n  ${outer}return <main>${use}</main>;\n}\n`;
  const count = "<button onClick={() => (n += 1)}>{n}</button>";
  const props = (name: string): string[] => [...htmlOf(name).matchAll(/ data-p="([^"]*)"/g)].map(([, text = ""]) => text.replaceAll("&quot;", '"'));

  test("is not in the page's data where no client code reads it", async () => {
    const result = await built("still", box(`return <p title={first} class={[first === "a" && "x"]}>{first}<b>{first.length}</b>${count}</p>;`));
    assert.deepEqual(result.diagnostics, []);
    assert.match(htmlOf("still"), /<p title="zzz"[^>]* data-c="\w+">zzz<b/);
    assert.deepEqual(props("still"), []);
  });

  test("makes nothing live", async () => {
    const result = await built("still-alone", box("void n;\n  return <p title={first}>{first}</p>;").replace("  let n = $state(0);\n  void n;\n", ""));
    assert.deepEqual(result.diagnostics, []);
    assert.match(htmlOf("still-alone"), /<p title="zzz">zzz<\/p>/);
    assert.doesNotMatch(htmlOf("still-alone"), /<script|data-c/);
  });

  test("keeps the value of the build where the page passes state", async () => {
    const result = await built("still-followed", box(`return <p title={first} lang={value}>${count}</p>;`, "<Box value={at} /><button onClick={() => (at = \"b\")}>b</button>", 'let at = $state("q");\n  '));
    assert.deepEqual(result.diagnostics, []);
    assert.match(htmlOf("still-followed"), /<p title="q" lang="q"/);
    assert.ok(props("still-followed").every((text) => text === '[["q"]]'), props("still-followed").join());
  });

  for (const [name, inside, html] of [
    ["list", "{[...first].map((one, at) => <i key={at} title={first}>{one}</i>)}", /<i title="zzz">z<\/i><i title="zzz">z<\/i>/],
    ["branch", "{first ? <i>{first}</i> : <u>none</u>}", /<p><i>zzz<\/i><\/p>/],
    ["choice", '<select>{[first].map((one) => <option key={one} value={one} selected={one === "zzz"} />)}</select>', /<option value="zzz" selected><\/option>/],
  ] as const) {
    test(`makes nothing live in a ${name}`, async () => {
      const result = await built(`still-${name}`, box(`void n;\n  return <p>${inside}</p>;`).replace("  let n = $state(0);\n  void n;\n", ""));
      assert.deepEqual(result.diagnostics, []);
      assert.match(htmlOf(`still-${name}`), html);
      assert.doesNotMatch(htmlOf(`still-${name}`), /<script|data-[a-z]+=|<template/);
    });
  }

  for (const [name, body, data] of [
    ["stays state in the control of a list", `let all = $state([start]);\n  return <p>{all.map((one) => <input key={one} value={one} />)}${count}</p>;`, '["zzz",["a"]]'],
    ["is captured once where client code reads it", `return <p title={first} onClick={() => console.log(first, first)}>${count}</p>;`, '["zzz"]'],
    ["stays state in a control, which the browser may restore", `return <p><input value={first} />${count}</p>;`, '["zzz"]'],
  ] as const) {
    test(name, async () => {
      const id = `still-${name.split(" ")[1]}`;
      const result = await built(id, box(body));
      assert.deepEqual(result.diagnostics, []);
      assert.deepEqual(props(id), [data]);
    });
  }

  test("may be read by a statement and by a constant, which makes nothing live", async () => {
    const source = box("const label = `tab-${first}`;\n  if (first === \"never\") throw new Error(label);\n  return <p title={label}>{first}</p>;").replace("  let n = $state(0);\n", "");
    const result = await built("still-statement", source);
    assert.deepEqual(result.diagnostics, []);
    assert.match(htmlOf("still-statement"), /<p title="tab-zzz">zzz<\/p>/);
    assert.doesNotMatch(htmlOf("still-statement"), /<script|data-c/);
  });

  const hidden = (body: string): string => box(body, "<button onClick={() => (at = \"b\")}>b</button>{at && <Box value={at} />}", 'let at = $state("");\n  ');
  const row = (body: string): string => `function Row({ value }: { value: string }) {\n  let first = $state(value);\n  ${body}\n}\nexport function App() {\n  let rows = $state(["a"]);\n  return <ul onClick={() => (rows = [...rows, "b"])}>{rows.map((value) => <Row key={value} value={value} />)}</ul>;\n}\n`;
  for (const [name, source] of [
    ["a side that the build hides", hidden(`const loud = first.length * 2;\n  return <p title={String(loud)}>${count}</p>;`)],
    ["a row of a list in state", row("const loud = first.toUpperCase();\n  return <li title={loud}>{value}</li>;")],
  ] as const) {
    test(`is not worked out from nothing by a constant in ${name}`, async () => {
      const { diagnostics } = await built(`still-constant-${name.split(" ")[1]}`, source);
      assert.deepEqual(diagnostics.map(({ code }) => code), ["SS1105"]);
      assert.match(diagnostics[0]?.fix ?? "", /\$derived\(first\./);
    });
  }

  test("is a value of the build in a hidden side too, where what it comes from never follows state", async () => {
    const source = `function Box({ value, seen }: { value: string; seen: string }) {\n  let first = $state(value);\n  const loud = first.toUpperCase();\n  return <p title={loud}>{seen}</p>;\n}\nexport function App() {\n  let at = $state("");\n  return <div onClick={() => (at = "b")}>{at && <Box value="k" seen={at} />}</div>;\n}\n`;
    const result = await built("still-known", source);
    assert.deepEqual(result.diagnostics, []);
    assert.match(htmlOf("still-known"), /<p title="K"/);
  });

  test("goes to the readers of a context of the build in such a side, where the build has no value for it", async () => {
    const source = 'import type { Children } from "statosphere";\nconst Ctx = $context<{ first: string }>({ first: "" });\nfunction Root({ value, children }: { value: string; children: Children }) {\n  let first = $state(value);\n  return <Ctx.Provider value={{ first }}>{children}</Ctx.Provider>;\n}\nfunction Read() {\n  const { first } = $use(Ctx);\n  return <i>{first}</i>;\n}\nexport function App() {\n  let at = $state("");\n  return <div onClick={() => (at = "b")}>{at && <p><Root value={at}><Read /></Root></p>}</div>;\n}\n';
    const result = await built("still-provided", source);
    assert.deepEqual(result.diagnostics, []);
    assert.match(htmlOf("still-provided"), /<template [^>]*>.*<i data-c="[a-z]+"><\/i>.*<\/template>/);
  });

  test("gives a component a constant that is made from it with `$derived`", async () => {
    const result = await built("still-derived", box(`const loud = $derived(first + "!");\n  return <p><Show text={loud} />${count}</p>;`));
    assert.deepEqual(result.diagnostics, []);
    assert.match(htmlOf("still-derived"), /<i[^>]*>zzz!<\/i>/);
  });

  test("is given to another component as before", async () => {
    const result = await built("still-given", box(`return <p><Show text={first} />${count}</p>;`));
    assert.deepEqual(result.diagnostics, []);
    assert.match(htmlOf("still-given"), /<i[^>]*>zzz<\/i>/);
  });

  test("waits for its value in a side that the build hides", async () => {
    const result = await built("still-late", box(`return <p title={first}>${count}</p>;`, "<button onClick={() => (at = \"b\")}>b</button>{at && <Box value={at} />}", 'let at = $state("");\n  '));
    assert.deepEqual(result.diagnostics, []);
    assert.deepEqual(props("still-late"), ['[null,"a"]']);
  });
});

describe("a value taken into `$state` and changed in place", () => {
  const changes = ["rows.push(1)", "rows.sort()", "rows[0] = 1", "rows[0]++", "rows[0]! += 1", "delete rows[0]", "rows!.push(1)", "(rows as number[]).push(1)", "rows.length = 0"];
  const sources: readonly (readonly [string, string])[] = [
    ["a prop", "function Box({ start }: { start: number[] }) {\n  let rows = $state(start);"],
    ["the props object", "function Box(props: { start: number[] }) {\n  let rows = $state(props.start);"],
    ["a context", "function Box(_: { start: number[] }) {\n  const { start } = $use(Ctx);\n  let rows = $state(start);"],
  ];
  for (const [name, head] of sources) {
    test(`is refused where it comes from ${name}`, async () => {
      for (const change of changes) {
        for (const place of [`<p onClick={() => { ${change}; }}>{rows.join()}</p>`, ...(change === changes[0] ? [`<p title={rows.join()} onClick={() => { const run = () => { ${change}; }; run(); }}>x</p>`] : [])]) {
          const { diagnostics } = await built("in-place", `const Ctx = $context<{ start: number[] }>({ start: [] });\n${head}\n  return ${place};\n}\nexport function App() {\n  return <main><Ctx.Provider value={{ start: [1] }}><Box start={[1]} /></Ctx.Provider></main>;\n}\n`);
          assert.deepEqual(diagnostics.map(({ code }) => code), ["SS1102"], change);
        }
      }
    });
  }
});

describe("an error in a component that a page makes live", () => {
  const ctx = "const Ctx = $context<{ open: boolean; rows: number[] }>({ open: false, rows: [] });\nfunction Around({ open, children }: { open: boolean; children: JSX.Element }) {\n  return <Ctx.Provider value={{ open, rows: open ? [1] : [2] }}><div>{children}</div></Ctx.Provider>;\n}\n";
  const page = (box: string, use = "<Around open={on}><div><Box /></div></Around>"): string => `${ctx}${box}\nexport function App() {\n  let on = $state(false);\n  return <main onClick={() => (on = !on)}>${use}</main>;\n}\n`;
  const messages = async (name: string, source: string): Promise<string[]> => (await built(name, source)).diagnostics.map(({ code, message, fix }) => `${code} ${message} | ${fix}`);

  test("names the page where only a context brings the state", async () => {
    const chain = /because of `<Ctx\.Provider value=\{…\}>` in src\/app\.tsx:\d+:\d+, which takes state from `<Around open=\{…\}>` in src\/app\.tsx/;
    for (const [name, box] of [
      ["fragment", "function Box() {\n  const { open } = $use(Ctx);\n  return <><b>{open ? 1 : 2}</b><i /></>;\n}"],
      ["row", "function Box() {\n  const { rows } = $use(Ctx);\n  const more = { title: \"x\" };\n  return <ul>{rows.map((row) => <li {...more}>{row}</li>)}</ul>;\n}"],
    ] as const) {
      const found = await messages(`origin-${name}`, page(box));
      assert.ok(found.length > 0);
      for (const text of found) assert.match(text, chain);
    }
  });

  test("says which use may have no value, and advises only what works there", async () => {
    const constant = "function Box({ on }: { on: boolean }) {\n  let first = $state(on);\n  const text = String(first);\n  return <b title={text}>{on ? 1 : 2}</b>;\n}";
    assert.match((await messages("late-side", page(constant, "{on && <Box on={on} />}")))[0] ?? "", /^SS1105 .*`<Box on=\{…\}>` in src\/app\.tsx:\d+:\d+, which stands in a branch that may be hidden/s);
    const row = constant.replaceAll("on: boolean", "on: number").replace("{on ? 1 : 2}", "{on}");
    const list = page(row, "x").replace("  let on = $state(false);", "  let on = $state(false);\n  let items = $state([1]);").replace(">x</main>", "><i onClick={() => (items = [...items, 2])}>+</i><ul>{items.map((item) => <Box key={item} on={item} />)}</ul></main>");
    assert.match((await messages("late-row", list))[0] ?? "", /^SS1105 .*which stands in a row that the browser makes/s);
    const statement = (await messages("late-statement", page("function Box({ on }: { on: boolean }) {\n  if (on) throw new Error();\n  return <b>{on ? 1 : 2}</b>;\n}", "{on && <Box on={on} />}")))[0] ?? "";
    assert.match(statement, /^SS1104/);
    assert.doesNotMatch(statement, /\$state\(/);
  });
});

describe("a constant that follows a prop", () => {
  const field = (constant: string, body: string): string => `let count = 0;\nconst next = () => "id-" + count++;\nfunction Field({ id, other = "" }: { id?: string; other?: string }) {\n  ${constant}\n  return ${body};\n}\nexport function App() {\n  let id = $state<string>();\n  return <main onClick={() => (id = "given")}><Field id={id} other="x" /></main>;\n}\n`;
  const calls = async (name: string, source: string): Promise<number> => {
    const result = await built(name, source);
    assert.deepEqual(result.diagnostics, []);
    return [...script(name).matchAll(/\?\?\w+\(\)|\?\?"id-"/g)].length;
  };

  test("calls what it calls once for all that read it", async () => {
    assert.equal(await calls("constant-twice", field("const own = id ?? next();", "<label for={own}>a<input id={own} /></label>")), 1);
  });

  test("and once for a handler and the markup", async () => {
    assert.equal(await calls("constant-handler", field("const own = id ?? next();", "<b title={own} onClick={() => console.log(own)}>a</b>")), 1);
    assert.match(script("constant-handler"), /Object\.is\(\w+,\w+=\w+\)&&\w+\|\|\(\w+=\[/);
  });

  test("is written in place where it calls nothing", async () => {
    await built("constant-plain", field("const own = id ?? other;", "<label for={own}>a<input id={own} /></label>"));
    assert.doesNotMatch(script("constant-plain"), /\|\|\(\w+=\[/);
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

  test("a function that reads state, between the tags, is the attribute `children`", async () => {
    const { diagnostics } = await built("child-function", 'function Value({ children }: { children: (n: number) => string }) {\n  return <p>{children(5)}</p>;\n}\nexport function App() {\n  let n = $state(0);\n  return <div onClick={() => (n += 1)}><Value>{(v) => v + "," + n}</Value><Value children={(v) => v + "," + n} /></div>;\n}\n');
    assert.deepEqual(diagnostics, []);
    assert.equal(htmlOf("child-function").match(/>5,0<\/p>/g)?.length, 2);
  });

  test("one that reads state and makes JSX is refused there", async () => {
    const { diagnostics } = await built("child-function-jsx", 'function Value({ children }: { children: (n: number) => JSX.Element }) {\n  return <p>{children(5)}</p>;\n}\nexport function App() {\n  let n = $state(0);\n  return <div onClick={() => (n += 1)}><Value>{(v) => <b>{v + n}</b>}</Value></div>;\n}\n');
    assert.deepEqual(diagnostics.map(({ code }) => code), ["SS1900"]);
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

  test("a function of the parent that makes a text is not blamed for the element beside it", async () => {
    const source = given("<li key={item.id}>{name ? name(item) : item.icon}</li>").replaceAll("children: (item: { id: string }) => Children", "name?: (item: { id: string }) => string").replaceAll("items: { id: string }[]", "items: { id: string; icon?: JSX.Element }[]").replace("{ items, children }", "{ items, name }").replace("$state([", "$state<{ id: string; icon?: JSX.Element }[]>([").replace(/<List items=\{items\}>.*<\/List>/, "<List items={items} name={(item) => item.id} />");
    const { diagnostics } = await built("row-function-text", source);
    assert.deepEqual(diagnostics.map(({ code }) => code), ["SS1003", "SS1310"]);
    assert.match(diagnostics[1]?.message ?? "", /^`name \? name\(item\) : item\.icon` in a row of this list has the type/);
    assert.match(diagnostics[1]?.fix ?? "", /^Give the field a type/);
  });

  for (const [name, rows] of [["in", "<li key={item.id}>{children(item)}</li>"], ["as", "children(item)"], ["in a condition in", "<li key={item.id}>{children ? children(item) : item.id}</li>"], ["behind a test in", "<li key={item.id}>{children && children(item)}</li>"]] as const) {
    test(`a function of the parent called ${name} the row is one error, with the form that works`, async () => {
      const { diagnostics } = await built(`row-function-${name.replaceAll(" ", "-")}`, given(rows));
      assert.deepEqual(diagnostics.map(({ code }) => code), ["SS1310"]);
      assert.match(diagnostics[0]?.message ?? "", /^`children\(item\)` in a row of this list calls a function that the parent gives/);
      assert.match(diagnostics[0]?.fix ?? "", /Let the parent make the rows and give them as the children.*put the row into a component of its own/s);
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

describe("a value of the build in a part that is shown later", () => {
  const source = (leaf: string, use: string, more = ""): string =>
    `const Menu = $context<{ open: boolean; text?: string }>({ open: false });\n${more}function Leaf({ given }: { given?: boolean }) {\n  const menu = $use(Menu);\n  ${leaf}\n}\nexport function App() {\n  let open = $state(false);\n  let ids = $state([1]);\n  return <Menu.Provider value={{ open }}><section><button type="button" onClick={() => { open = !open; ids = [...ids, ids.length + 1]; }}>x</button>${use}</section></Menu.Provider>;\n}\n`;
  const kept = "let first = $state(menu.open);\n  return <p title={String(menu.open)}>{String(first)}</p>;";
  const late: readonly (readonly [string, string])[] = [
    ["a hidden branch", source(kept, "{open && <div><Leaf /></div>}")],
    ["a row that the browser makes", source(kept, "<ul>{ids.map((id) => <li key={id}><Leaf /></li>)}</ul>")],
    ["a branch that hands the field on as a prop", source("let first = $state(given);\n  return <p title={String(given)}>{String(first)}</p>;", "{open && <div><Mid /></div>}", "function Mid() {\n  const menu = $use(Menu);\n  return <div><Leaf given={menu.open} /></div>;\n}\n")],
  ];
  for (const [name, text] of late.slice(0, 2)) {
    test(`a first value of a context field is refused in ${name}`, async () => {
      const { diagnostics } = await built(`late-first-${name.replaceAll(" ", "-")}`, text);
      assert.deepEqual(diagnostics.map(({ code }) => code), ["SS1900"]);
      assert.match(diagnostics[0]?.message ?? "", /^A first value of `first` that reads the field `open`, in a component that may stand in a branch or a row that is shown later, is not supported\./);
      assert.match(diagnostics[0]?.fix ?? "", /`const first = \$derived\(menu\.open\);`[\s\S]*`<div hidden=\{!open\}>`/);
    });
  }

  test("that of a prop which a component in the branch gives the field is not", async () => {
    const [, text] = late[2] as readonly [string, string];
    const { diagnostics } = await built("late-first-prop", text);
    assert.deepEqual(diagnostics.map(({ code }) => code), []);
  });

  for (const [name, use] of [["is hidden by an attribute", "<div hidden={!open}><Leaf /></div>"], ["is always there", "<Leaf />"]] as const) {
    test(`it is the value of the build where the part ${name}`, async () => {
      const site = `late-first-${name.replaceAll(" ", "-")}`;
      assert.deepEqual((await built(site, source(kept, use))).diagnostics, []);
      assert.match(htmlOf(site), /<p title="false"[^>]*>false<\/p>/);
    });
  }
});

describe("a function in a context that follows", () => {
  const leaf = (read: string): string => `const Ctx = $context<{ look?: string; textOf: (n: number) => string }>({ textOf: () => "none" });\nfunction Leaf() {\n  const { look, textOf } = $use(Ctx);\n  let n = $state(0);\n  return <button type="button" title={look} onClick={() => (n += 1)}>{${read}}</button>;\n}\nexport function App() {\n  let look = $state("a");\n  return <section onClick={() => (look += "b")}><Ctx.Provider value={{ look, textOf: (n) => look + n }}><Leaf /></Ctx.Provider><Leaf /></section>;\n}\n`;

  test("where nothing around a use follows, SS2020 names the provider that does", async () => {
    const { diagnostics } = await built("field-still", leaf("textOf(n)"));
    assert.deepEqual(diagnostics.map(({ code }) => code), ["SS2020"]);
    assert.match(diagnostics[0]?.message ?? "", /^The field `textOf` of `Ctx` holds a function in this use of `<Leaf>`, which is not JSON\.\nNothing around this use follows state, but another provider does, on this page or another: `<Ctx\.Provider value=\{…\}>` in src\/app\.tsx:9:\d+\./);
  });

  test("beside a prop that follows, where the function comes from the build too, SS2020 names the provider", async () => {
    const source = leaf("textOf(1)").replace("function Leaf() {", "function Leaf({ n }: { n: number }) {").replace("  let n = $state(0);\n", "").replace(" onClick={() => (n += 1)}", " tabindex={n}").replaceAll("<Leaf />", "<Leaf n={look.length} />");
    assert.deepEqual((await built("field-beside", source)).diagnostics.map(({ code }) => code), ["SS2020"]);
  });

  test("a component that reads it and has no script of its own is one of the build there", async () => {
    const { diagnostics } = await built("field-passive", leaf("textOf(1)").replace("  let n = $state(0);\n", "").replace(" onClick={() => (n += 1)}", ""));
    assert.deepEqual(diagnostics, []);
    assert.match(htmlOf("field-passive"), /<button type="button">none<\/button>/);
  });
});

describe("a handler in the value of a provider that no reader takes", () => {
  const source = (use: string, value = "{ size, grow: () => { size += 1; } }"): string =>
    `import type { Children } from "statosphere";\nconst Box = $context<{ size: number; grow?: () => void }>({ size: 0 });\nfunction Size() {\n  const box = $use(Box);\n  return <b>{box.size}</b>;\n}\nfunction Grow() {\n  const box = $use(Box);\n  return <button type="button" onClick={() => box.grow?.()}>grow</button>;\n}\nfunction Root({ children }: { children: Children }) {\n  let size = $state(1);\n  return <div onDoubleClick={() => (size = 1)}><Box.Provider value={${value}}>{children}</Box.Provider></div>;\n}\nexport const App = () => <main>${use}</main>;\n`;
  const uses: readonly (readonly [name: string, source: string])[] = [
    ["one use without it and one with it", source("<Root><Size /></Root><Root><Grow /></Root>")],
    ["no use with it", source("<Root><Size /></Root>").replace(/function Grow[\s\S]*?\n}\n/, "")],
    ["a name for it", source("<Root><Size /></Root>", "{ size, grow }").replace(/function Grow[\s\S]*?\n}\n/, "").replace("let size = $state(1);", "let size = $state(1);\n  const grow = () => { size += 1; };")],
  ];
  for (const [name, text] of uses) {
    test(`is left out where there is ${name}`, async () => {
      const { diagnostics } = await built(`idle-handler-${name.replaceAll(" ", "-")}`, text);
      assert.deepEqual(diagnostics.map(({ code, message }) => `${code} ${message}`), []);
    });
  }
});

describe("a live component that returns itself", () => {
  const counted = `import type { Children } from "statosphere";
export function App({ first = 5, depth, children }: { first?: number; depth: number; children?: Children }) {
  let n = $state(first);
  return depth > 0 ? <App first={first + 1} depth={depth - 1}><button type="button" onClick={() => (n += 1)}>{n}</button>{children}</App> : <div><button type="button" onClick={() => (n += 1)}>{n}</button>{children}</div>;
}
`;

  test("may have state and elements of its own in each result that is there once", async () => {
    assert.deepEqual((await built("itself-once", counted, "<App depth={1} />")).diagnostics, []);
    assert.match(htmlOf("itself-once"), /<div data-p-(\w+)="\[6\]" data-c="(\w+)" data-p="\[5\]" data-b="\1"><button type="button" data-r="\w+">6<\/button><button type="button" data-r="\w+">5<\/button><\/div>/);
  });

  test("stops the build where a result with those is on one element twice", async () => {
    await assert.rejects(built("itself-twice", counted, "<App depth={2} />"), /src\/app\.tsx: `App` stands on one element 3 times, and has first values or elements of its own there\./);
  });

  test("costs a component that returns another one nothing", async () => {
    await built("itself-not", app("<Leaf n={n} />"));
    assert.doesNotMatch(script("itself-not"), /dataset\.b/);
  });
});
