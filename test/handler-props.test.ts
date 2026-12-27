import assert from "node:assert/strict";
import { after, describe, test } from "node:test";
import { $given, $takes } from "../src/render/index.ts";
import { openEmitter } from "./helpers/emit.ts";

const button = 'import type { Children } from "statosphere";\nexport function Button({ children, ...rest }: { title?: string; href?: string; value?: string; class?: unknown; children?: Children; onClick?: () => void }) {\n  return <button type="button" {...rest}>{children}</button>;\n}\n';
const box = (inside: string, before = ""): string => `${button}export function Box({ items }: { items: string[] }) {\n  let count = $state(0);\n  let rows = $state([{ id: 1 }]);\n  ${before}\n  return <div><b onClick={() => { count++; rows = [...rows]; }}>{count}</b>${inside}</div>;\n}\n`;
const child = (parameter: string, body: string, given: string, before = ""): string =>
  `export function Child(${parameter}) {\n  ${before}\n  return ${body};\n}\nexport function Box() {\n  let text = $state("a");\n  return <div><b onClick={() => (text = "b")}>{text}</b><Child ${given} /></div>;\n}\n`;
const rest = "{ ...rest }: { title?: string; href?: string; srcdoc?: string; value?: string; class?: string[]; onClick?: () => void }";

const refused: readonly (readonly [string, string, RegExp])[] = [
  ["a tag the compiler cannot follow", box("<Any onClick={() => count++} />", "const Any = Button;"), /A handler passed to `<Any>`, a tag whose component the compiler cannot find,/],
  ["a row of a client list", box("<ul>{rows.map((row) => <li key={row.id}><Button onClick={() => count++} /></li>)}</ul>"), /./],
  ["a prop of another name", child("{ pick }: { pick: () => void }", "<p>{String(pick)}</p>", "pick={go}").replace("return <div>", "const go = () => { text = \"c\"; };\n  return <div><i onClick={go} />"), /A client function passed as `pick`, a prop whose name does not start with `on`,/],
  ["a default", child("{ onPick = () => {} }: { onPick?: () => void }", "<p onClick={onPick}>x</p>", "onPick={() => {}}"), /A default of the handler `onPick`/],
  ["an assignment", child("{ onPick }: { onPick?: () => void }", "<p onClick={() => { onPick = undefined; onPick?.(); }}>x</p>", "onPick={() => {}}"), /An assignment to the handler `onPick`/],
  ["the same attribute before the spread", child(rest, '<p title="own" {...rest} />', "title={text}"), /`title`, which follows state here or in a parent, before a spread that could replace it,/],
  ["the same handler before the spread", child(rest, "<p onClick={() => {}} {...rest} />", "onClick={() => {}}"), /`onClick`, which follows state here or in a parent, before a spread/],
  ["a second spread after it", child(rest, "<p {...rest} {...{ id: \"a\" }} />", "title={text}"), /A spread after one that holds a live prop, which it could replace,/],
  ["the source of a script in a spread", child("{ ...rest }: { src?: string }", "<p><script {...rest} /></p>", "src={text}"), /A spread that gives a `<script>` element the live prop `src`/],
  ["the value of a file input in a spread", child(rest, '<input type="file" {...rest} />', "value={text}"), /`value` bound to state on a file input/],
  ["`srcdoc` in a spread", child(rest, "<iframe {...rest} />", "srcdoc={text}"), /A spread that holds the live prop `srcdoc`/],
  ["the value of a `<select>` in a spread", child(rest, "<select {...rest} />", "value={text}"), /A spread that holds the live prop `value` \(The `value` of a `<select>` is no attribute in HTML/],
  ["text under the name of a handler", child("{ ...rest }: { onclick?: string }", "<p {...rest} />", "onclick={text}"), /A spread that holds the live prop `onclick` \(A handler is written on the element itself/],
  ["a React name in a spread", child("{ ...rest }: { className?: string }", "<p {...rest} />", "className={text}"), /A spread that holds the live prop `className` \(The name in HTML is `class`\)/],
  ["a name of the compiler in a spread", child('{ ...rest }: { "data-c"?: string }', "<p {...rest} />", "data-c={text}"), /./],
  ["a class list in a spread", child(rest, "<p {...rest} />", "class={[text]}"), /A spread that holds the live prop `class`, whose type is not a string,/],
];

const emitter = openEmitter("handler-props-unit", {
  ...Object.fromEntries(refused.map(([, source], index) => [`refused/${index}.tsx`, source])),
  "own.tsx": child(rest, '<p {...rest} title="own" onClick={() => {}} />', "title={text} onClick={() => {}}"),
  "url.tsx": child(rest, "<a {...rest}>x</a>", "href={text}"),
  "unused.tsx": child("props: { onPick?: () => void; n?: number }", "<p>{props.n}</p>", "onPick={() => {}}"),
  "two.tsx": child(rest, "<input {...rest} />", "title={text} value={text}"),
  "names.tsx": child('{ onPick: pick, "on-x": x }: { onPick?: (at: { pick: unknown }) => void; "on-x"?: () => void }', "<p onClick={() => pick?.({ pick })}>x</p>", "onPick={() => {}}"),
  "refresh.tsx": child("{ onClick }: { onClick?: () => void }", "<p onClick={onClick}>x</p>", "onClick={r.refresh}").replace("return <div>", 'const r = $resource(async () => text, { initial: "" });\n  return <div>{r.value}'),
  "plain.tsx": `${button}export default function Page() {\n  return <Button title="a">x</Button>;\n}\n`,
});
after(() => emitter.close());

const codeOf = (file: string): { client: string; server: string } => {
  const { client, server, diagnostics } = emitter.emit(file, { pageModule: false });
  assert.deepEqual(diagnostics, []);
  return { client: client?.code ?? "", server: server.code };
};

describe("what a handler or a spread of live props refuses", () => {
  refused.forEach(([name, , message], index) => {
    test(name, () => {
      assert.throws(() => emitter.emit(`refused/${index}.tsx`, { pageModule: false }), message);
    });
  });
});

describe("a handler given to a component", () => {
  test("is read from the root under the name of its prop, wherever the child reads it", () => {
    assert.match(codeOf("names.tsx").client, /\$root\.\$given\?\.onPick\?\.\(\{ pick: \$root\.\$given\?\.onPick \}\)/);
  });

  test("may be one the child leaves alone", () => {
    assert.match(codeOf("unused.tsx").server, /\$takes|onPick: \$given/);
  });

  test("may be the `refresh` of a resource, which runs the flush", () => {
    assert.match(codeOf("refresh.tsx").client, /onClick: \(\) => \{\n\s+\$rf_r\(\);\n\s+\$flush\(\);\n\s+\},/);
  });

  test("is not attached where the element writes its own after the spread", () => {
    const { client } = codeOf("own.tsx");
    const attach = client.slice(client.indexOf("$Child"), client.indexOf("$Box"));
    assert.doesNotMatch(attach, /\$given|setAttribute/);
  });

  test("leaves a component that nobody gives one without client code", () => {
    assert.equal(codeOf("plain.tsx").client, "");
  });

  test("a control in a spread starts from what the page holds, and an absent value leaves it alone", () => {
    const { client, server } = codeOf("two.tsx");
    assert.match(client, /== null \|\| \(\$root\.value = /);
    assert.match(server, /rest\.value \?\? null/);
  });

  test("a live URL in a spread is checked on both sides", () => {
    const { client, server } = codeOf("url.tsx");
    assert.match(client, /safeUrl/);
    assert.match(server, /href: undefined[\s\S]*\$url\("href", rest\.href, "a"\)/);
  });
});

test("the build refuses a function that no component of the browser holds", () => {
  assert.doesNotThrow(() => $takes({ onPick: $given, onClose: undefined }, "a.tsx", "1:2"));
  assert.throws(() => $takes({ onPick: () => {} }, "a.tsx", "1:2"), /^Error: a\.tsx:1:2: The prop `onPick` holds a function the build cannot send to the browser\./);
});
