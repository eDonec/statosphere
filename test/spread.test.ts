import assert from "node:assert/strict";
import { after, describe, test } from "node:test";
import type { SiteInfo } from "../src/build/protocol.ts";
import { $c, $given, $h, $island, $s, $t, $w, $without, createContext, write } from "../src/render/index.ts";
import { RenderProblem, stateOf } from "../src/render/context.ts";
import { openEmitter } from "./helpers/emit.ts";

const site: SiteInfo = { site: "https://example.com", base: "/docs/", urls: "directory", assetsDir: "_stato", routes: [] };
const spread = (tag: string, given: object, ctx = createContext(site)): string => $s(tag, given as Record<string, unknown>, ctx, "a.tsx", 9, "2:3");
const whole = (tag: string, given: object, own?: Parameters<typeof $w>[6]): unknown => {
  const ctx = createContext(site);
  return write($w(tag, given as Record<string, unknown>, ctx, "a.tsx", 9, "2:3", own), ctx);
};

describe("the attributes of a spread", () => {
  for (const [name, tag, given, expected] of [
    ["may have the name of a member of every object", "div", { Constructor: "x" }, ' Constructor="x"'],
    ["follow the table of 7.3", "div", { hidden: true, inert: false, "aria-busy": false, "data-a": true, "data-b": false, id: null, title: undefined, tabindex: 0 }, ' hidden aria-busy="false" data-a="" tabindex="0"'],
    ["take the forms of class and style", "div", { class: ["a", { b: true, c: false }], style: { color: "red" } }, ' class="a b" style="color:red"'],
    ["are escaped", "div", { title: '"><script>' }, ' title="&quot;&gt;&lt;script&gt;"'],
    ["pass safeUrl", "a", { href: "javascript:alert(1)" }, ' href="#"'],
    ["pass safeUrl whatever the case of the name", "a", { HREF: "javascript:alert(1)" }, ' href="#"'],
    ["take the base", "a", { href: "/x/" }, ' href="/docs/x/"'],
    ["leave key and children out", "div", { key: 1, children: "x", id: "a" }, ' id="a"'],
    ["leave out a handler that the browser is given", "button", { onClick: $given, type: "button" }, ' type="button"'],
    ["leave a handler that is not given out", "button", { onClick: undefined, onFocus: false, type: "button" }, ' type="button"'],
  ] as const) {
    test(name, () => assert.equal(spread(tag, given), expected));
  }

  test("record an internal link at the place of the spread", () => {
    const ctx = createContext(site);
    spread("a", { href: "/x/" }, ctx);
    assert.deepEqual(stateOf(ctx).links, [{ href: "/x/", attribute: "href", file: "a.tsx", start: 9 }]);
  });

  test("refuse a name that state writes before them", () => {
    const given = { id: "a" };
    assert.equal($without(given, "div", ["title"], "a.tsx", "2:3"), given);
    assert.equal($without(undefined, "div", ["title"], "a.tsx", "2:3"), undefined);
    for (const name of ["title", "Title"]) {
      assert.throws(() => $without({ [name]: "x" }, "div", ["title"], "a.tsx", "2:3"), new RegExp(`^Error: a\\.tsx:2:3: The spread on this \`<div>\` holds the attribute \`${name}\`\\. The element binds that attribute to state before the spread`));
    }
    assert.throws(() => $without({ title: "x" }, "div", ["title"], "a.tsx", "2:3", "Card"), /^Error: a\.tsx:2:3: `Card` is given the attribute `title`\. Its `<div>` takes .* Leave `title` out where `<Card>` is used, or write it after the spread in `Card`\.$/);
  });

  for (const [name, tag, given, expected] of [
    ["a React name", "div", { className: "a" }, "The spread on this `<div>` holds the attribute `className`. The name in HTML is `class`."],
    ["a handler as text", "div", { onclick: "go()" }, "holds the attribute `onclick`. A handler"],
    ["a ref", "div", { ref: {} }, "holds the attribute `ref`. It is read by the compiler"],
    ["a name of the compiler", "div", { "data-C": "x" }, "holds the attribute `data-C`. The compiler owns this name."],
    ["a name that would end the tag", "div", { "x><script": "a" }, "No attribute can have this name."],
    ["a name with a space", "div", { "a onclick": "a" }, "No attribute can have this name."],
    ["one attribute under two names", "a", { HREF: "/a/", href: undefined }, "holds the attribute `HREF`. The element has `href` too, which is the same attribute in HTML."],
    ["two spellings of one name", "a", { HREF: "/a/", Href: "/b/" }, "holds the attribute `Href`. The element has `href` too"],
    ["an empty name", "div", { "": "a" }, "No attribute can have this name."],
  ] as const) {
    test(`refuse ${name}`, () => {
      assert.throws(() => spread(tag, given), (error: Error) => error.message.startsWith("a.tsx:2:3: ") && error.message.includes(expected));
    });
  }
});

test("a handler in a spread is a diagnostic with the place of the element", () => {
  assert.throws(() => spread("div", { onClick: () => {} }), (error) => {
    assert.ok(error instanceof RenderProblem);
    const { code, file, message, fix } = error.diagnostic;
    assert.deepEqual([code, file, message.split("\n")[0], fix], ["SS2020", "a.tsx", "The prop `onClick` holds a function the build cannot send to the browser.", "Write the handler in the component that passes it, such as `onClick={() => …}`."]);
    return true;
  });
});

describe("the children of a spread", () => {
  test("are written, escaped, where the element has none", () => {
    assert.equal(whole("p", { id: "a", children: ["x < y", $t(1)] }), ' id="a">x &lt; y1');
    assert.equal(whole("p", {}), ">");
    assert.equal(whole("br", { children: undefined }), ">");
    assert.equal(whole("textarea", { children: "\na" }), ">\n\na");
  });

  test("follow the value written on a select, and cannot stand beside that of a textarea", () => {
    const options = $h("<option>a</option><option>b</option>");
    assert.equal(whole("select", { children: options }, { value: "b" }), "><option>a</option><option selected>b</option>");
    assert.equal(whole("textarea", {}, { value: "a < b" }), ">a &lt; b");
    assert.equal(whole("textarea", {}, { value: null }), ">");
    assert.equal(whole("select", { value: "b", children: options }), "><option>a</option><option selected>b</option>");
    assert.equal(whole("select", { value: "b", id: "s" }, { children: options }), ' id="s"><option>a</option><option selected>b</option>');
    assert.equal(whole("select", { value: undefined }, { children: $h("<option selected>a</option>") }), "><option selected>a</option>");
    assert.equal(whole("select", { value: "a", children: options }, { value: undefined }), "><option>a</option><option>b</option>");
    assert.equal(whole("textarea", { value: "a < b" }), ">a &lt; b");
    assert.equal(whole("textarea", { value: null, children: "kept" }), ">kept");
    assert.throws(() => whole("textarea", { value: "a" }, { children: "x" }), /holds the attribute `value`\. A `<textarea>` takes its text from `value` or from its children, not from both\./);
    assert.throws(() => whole("textarea", { children: "x" }, { value: "a" }), /holds `children`\. A `<textarea>` takes its text from `value` or from its children, not from both\./);
  });

  test("follow the place of the head's own entries", () => {
    assert.equal(whole("head", { children: $h("<title>a</title>") }, { before: "[token]" }), ">[token]<title>a</title>");
  });

  test("may be a promise", async () => {
    assert.equal(await whole("p", { children: Promise.resolve("late") }), ">late");
  });

  test("are refused where they cannot be written", () => {
    assert.throws(() => whole("br", { children: "x" }), /a\.tsx:2:3: The spread on this `<br>` holds `children`\. This element has no children\./);
    assert.throws(() => whole("style", { children: "p{}" }), /holds `children`\. Its text is written inside it\./);
  });

  test("stand before the island of a root", () => {
    const ctx = createContext(site);
    const data = $island("always");
    const mark = $c(ctx, "abcd", "a.tsx", ["v"], [0], undefined, data);
    assert.equal(write($w("p", { children: "x" }, ctx, "a.tsx", 9, "2:3", { data }, mark), ctx), ' data-c="abcd">x<script type="application/json" data-d>["v"]</script>');
  });
});

const live = (inside: string, before = ""): string => `import { Head } from "statosphere";\nvoid Head;\nfunction Item(rest: { id?: string }) {\n  return <li {...rest}>x</li>;\n}\nexport function Box({ list, ...rest }: { list: { id: string }[]; class?: string }) {\n  let n = $state(0);\n  let rows = $state([{ id: "a" }]);\n  ${before}\n  return <div onClick={() => { n++; rows = []; }}>${inside}</div>;\n}\n`;
const refused: readonly (readonly [string, string, string])[] = [
  ["a spread that reads state", live("<p {...{ title: String(n) }} />"), "A spread attribute that reads state"],
  ["a spread that reads state through a function", live("<p {...given()} />", "const given = () => ({ title: String(n) });"), "A spread attribute that reads state"],
  ["a spread that reads a derived constant", live("<p {...given} />", "const given = $derived({ title: String(n) });"), "A spread attribute that reads state"],
  ["a behaviour that reads state, in a spread", live("<p {...{ use: given(n) }} />", "const given = (at: number) => at as never;"), "A spread attribute that reads state"],
  ["a URL bound before a spread", live("<a href={n + \"/\"} {...rest} />"), "A URL, a `value` or a `checked` bound to state before a spread, which could replace it,"],
  ["a control bound before a spread", live("<input value={String(n)} {...rest} />"), "A URL, a `value` or a `checked` bound to state before a spread, which could replace it,"],
  ["a spread in a client-list row", live("<ul>{rows.map((row) => <li key={row.id}><b {...row}>x</b></li>)}</ul>"), "A spread attribute in a client-list row"],
  ["a spread on the row of a projection", live("<ul>{list.filter((i) => i.id !== String(n)).map((i) => <li key={i.id} {...i}>x</li>)}</ul>"), "A spread attribute on the row of a projection"],
  ["a spread on an entry of the head", 'import { Head } from "statosphere";\nexport function Box(rest: { name?: string }) {\n  return <Head><meta {...rest} /></Head>;\n}\n', "A spread attribute on an entry of `<Head>`, whose name decides what it replaces,"],
];

const emitter = openEmitter("spread-unit", {
  ...Object.fromEntries(refused.map(([, source], index) => [`refused/${index}.tsx`, source])),
  "row.tsx": live("<ul>{rows.map((row) => <Item key={row.id} id={row.id} />)}</ul>"),
  "before.tsx": live("<p data-n={n} {...list[0]} title={String(n)} {...rest}>x</p>"),
  "react.tsx": 'export function Box(rest: object) {\n  return <p className="a" {...rest} htmlFor="b" />;\n}\n',
  "outside.tsx": "const rest = { id: \"a\" };\nexport const top = <p {...rest} />;\n",
  "held.tsx": 'export function Select({ value, ...rest }: { value: string; name?: string }) {\n  return <select value={value} {...rest} />;\n}\n',
  "live-held.tsx": 'export function Select(rest: { name?: string }) {\n  let picked = $state("b");\n  return <select {...rest} value={picked} onChange={(e) => (picked = e.currentTarget.value)} />;\n}\n',
  "head.tsx": 'import type { Children } from "statosphere";\nexport default function Root(rest: { children?: Children }) {\n  return <html><head {...rest} /><body /></html>;\n}\n',
  "case.tsx": 'export function Box(rest: { href?: string }) {\n  return <a {...rest} HREF="/ok/">x</a>;\n}\n',
  "index.tsx": 'export function Box({ start, ...rest }: { start: string; [name: string]: string }) {\n  let n = $state(0);\n  return <div onClick={() => n++}><b>{n}</b><i {...rest} /></div>;\n}\n',
  "closed.tsx": 'export function Box(rest: { id?: string }) {\n  let n = $state(0);\n  return <div onClick={() => n++}><b>{n}</b><i {...rest}>x</i><img {...rest} /></div>;\n}\n',
  "projection.tsx": live("<ul>{list.filter((i) => i.id !== String(n)).map((i) => <li key={i.id}><b {...i}>x</b></li>)}</ul>"),
  "nested.tsx": 'import type { Children } from "statosphere";\ninterface Given {\n  children?: Children;\n}\nexport function Box(given: Given) {\n  let n = $state(0);\n  return <div onClick={() => n++}><b>{n}</b><i {...given} /></div>;\n}\n',
});
after(() => emitter.close());

describe("a spread in the compiler", () => {
  for (const [index, [name, , what]] of refused.entries()) {
    test(`refuses ${name}`, () => {
      assert.throws(() => emitter.refuse(`refused/${index}.tsx`), (error: Error) => error.message.includes(`: ${what} is not supported.`) || assert.fail(error.message));
    });
  }

  test("may stand in a component of a client-list row, which passes it each name", () => {
    const { client, diagnostics } = emitter.emit("row.tsx");
    assert.deepEqual(diagnostics, []);
    assert.match(client?.code ?? "", /\$push\(\$row, \[row\.id\]\)/);
  });

  test("may follow an attribute bound to state, whose name the build then looks for in it", () => {
    const { client, diagnostics, server } = emitter.emit("before.tsx");
    assert.deepEqual(diagnostics, []);
    assert.match(server.code, /"data-n": n, \.\.\.\$without\(list\[0\], "p", \["data-n"\], \$file, "\d+:\d+"\), title: String\(n\), \.\.\.\$without\(rest, "p", \["data-n", "title"\]/);
    assert.match(client?.code ?? "", /setAttribute\("data-n", n\)/);
  });

  test("reports a React name written beside it, before or after", () => {
    assert.deepEqual(emitter.emit("react.tsx").diagnostics.map(({ code }) => code), ["SS1010", "SS1010"]);
  });

  test("waits for the page outside a component", () => {
    assert.ok(emitter.emit("outside.tsx").server.code.includes('$y($w, "p", { ...rest }, $at, $file, '));
  });

  test("may stand inside the row of a projection", () => {
    assert.deepEqual(emitter.emit("projection.tsx").diagnostics, []);
  });

  test("its children may hold another instance, so the component checks what it owns", () => {
    assert.equal(emitter.emit("nested.tsx").model?.components[0]?.nested, true);
    const { hosts, nested } = emitter.emit("index.tsx").model?.components[0] ?? {};
    assert.deepEqual([hosts, nested], [true, true], "whatever the type of the object says");
    assert.equal(emitter.emit("closed.tsx").model?.components[0]?.nested, false, "not where the object gives no children");
  });

  test("a written `value`, and the place of the head's entries, go with the children of the object", () => {
    assert.match(emitter.emit("held.tsx").server.code, /\$w\("select", \{ value: value, \.\.\.rest \}, .*, undefined\)/);
    assert.match(emitter.emit("live-held.tsx").server.code, /\$w\("select", \{ \.\.\.rest, value: undefined, onChange: undefined \}, .*, \{ value: picked, root: true \}, \$c\(/);
    assert.match(emitter.emit("head.tsx", { rootLayout: true }).server.code, /\$w\("head", .*, \{ before: "<!--stato-head-->" \}\)/);
  });

  test("a name written after it in another case still replaces it", () => {
    assert.match(emitter.emit("case.tsx").server.code, /\.\.\.rest, HREF: undefined, href: undefined \}/);
  });
});
