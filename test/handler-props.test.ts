import assert from "node:assert/strict";
import { after, describe, test } from "node:test";
import { RenderProblem } from "../src/render/context.ts";
import { $given, $takes } from "../src/render/index.ts";
import { openEmitter } from "./helpers/emit.ts";

const button = 'import type { Children } from "statosphere";\nexport function Button({ children, ...rest }: { title?: string; href?: string; value?: string; class?: unknown; children?: Children; onClick?: () => void }) {\n  return <button type="button" {...rest}>{children}</button>;\n}\n';
const box = (inside: string, before = ""): string => `${button}export function Box({ items }: { items: string[] }) {\n  let count = $state(0);\n  let rows = $state([{ id: 1 }]);\n  ${before}\n  return <div><b onClick={() => { count++; rows = [...rows]; }}>{count}</b>${inside}</div>;\n}\n`;
const child = (parameter: string, body: string, given: string, before = ""): string =>
  `export function Child(${parameter}) {\n  ${before}\n  return ${body};\n}\nexport function Box() {\n  let text = $state("a");\n  return <div><b onClick={() => (text = "b")}>{text}</b><Child ${given} /></div>;\n}\n`;
const rest = "{ ...rest }: { title?: string; href?: string; srcdoc?: string; value?: string; class?: string[]; onClick?: () => void }";

const leaf = "export function Leaf({ onPick }: { onPick?: (() => void) | false }) {\n  return <p>{onPick && <button onClick={() => onPick()}>x</button>}</p>;\n}\n";

const press = "export const Press = ({ onPress }: { onPress?: () => void }) => <button onClick={onPress}>x</button>;\n";
const imports = 'import { undo, SALE } from "./shared-actions.ts";\nimport { redo as again } from "./shared-index.ts";\nimport leave from "./shared-actions.ts";\n';

const refused: readonly (readonly [string, string, RegExp])[] = [
  ["a tag the compiler cannot follow", box("<Any onClick={() => count++} />", "const Any = [Button][0]!;"), /A handler passed to `<Any>`, a tag whose component the compiler cannot find,/],
  ["a prop of another name", child("{ pick }: { pick: () => void }", "<p>{String(pick)}</p>", "pick={go}").replace("return <div>", "const go = () => { text = \"c\"; };\n  return <div><i onClick={go} />"), /A client function passed as `pick`, a prop whose name does not start with `on`,/],
  ["a default", child("{ onPick = () => {} }: { onPick?: () => void }", "<p onClick={onPick}>x</p>", "onPick={() => {}}"), /A default of the handler `onPick`/],
  ["a default that no parent replaces", 'export function Child({ onPick = () => {} }: { onPick?: () => void }) {\n  return <p onClick={onPick}>x</p>;\n}\n', /A default of the handler `onPick` is not supported/],
  ["one passed on to a tag the compiler cannot follow", child("{ onPick }: { onPick?: () => void }", "<div><Any onClick={onPick} /></div>", "onPick={() => {}}", "const Any = [Button][0]!;") + button, /A handler passed to `<Any>`, a tag whose component the compiler cannot find,/],
  ["one held by a spread on such a tag", child(rest, "<div><Any {...rest} /></div>", "onClick={() => {}}", "const Any = [Button][0]!;") + button, /A handler passed to `<Any>`, a tag whose component/],
  ["a rest that holds one, used as a value", child(rest, "<p>{Object.keys(rest).length}</p>", "onClick={() => {}}"), /A use of `rest` other than `rest.name` and `{...rest}`/],
  ["a call by the build", child("{ onPick }: { onPick?: () => void }", "<p>x</p>", "onPick={() => {}}", "onPick?.();"), /A use of the handler `onPick` in a call that the build makes/],
  ["a call by the build that hands it on", child("props: { onPick: (n: number) => boolean }", "<p>{[1].filter(props.onPick).length}</p>", "onPick={() => true}"), /A use of the handler `onPick` in a call that the build makes/],
  ["a call by the build of one or another function", child("{ onPick }: { onPick?: (n: number) => string }", "<p>{(onPick ?? String)(1)}</p>", "onPick={() => ''}"), /A use of the handler `onPick` in a call that the build makes/],
  ["a call by the build behind an assertion", child("{ onPick }: { onPick?: (n: number) => string }", "<p>{onPick!(1)}{(onPick as () => string)()}</p>", "onPick={() => ''}"), /A use of the handler `onPick` in a call that the build makes/],
  ["a call by the build that hands one or another on", child("{ onPick }: { onPick?: (n: number) => boolean }", "<p>{[1].filter(onPick ?? Boolean).length}</p>", "onPick={() => true}"), /A use of the handler `onPick` in a call that the build makes/],
  ["an assignment", child("{ onPick }: { onPick?: () => void }", "<p onClick={() => { onPick = undefined; onPick?.(); }}>x</p>", "onPick={() => {}}"), /An assignment to the handler `onPick`/],
  ["the same attribute before the spread", child(rest, '<p title="own" {...rest} />', "title={text}"), /`title`, written before a spread that could replace it, to which `<Child title={…}>` in .* passes state,/],
  ["the same handler before the spread", child(rest, "<p onClick={() => {}} {...rest} />", "onClick={() => {}}"), /`onClick`, written before a spread that could replace it, to which .* passes a handler,/],
  ["a second spread after a live URL", child(rest, "<a {...rest} {...{ id: \"a\" }}>x</a>", "href={text}"), /A spread after one that holds a live prop, which it could replace,/],
  ["a second spread that holds the same name", child(rest, "<p {...rest} {...{ title: \"a\" }} />", "title={text}"), /A spread that holds `title`, which `\{\.\.\.rest\}` before it holds as a live prop, to which/],
  ["the source of a script in a spread", child("{ ...rest }: { src?: string }", "<p><script {...rest} /></p>", "src={text}"), /A spread that gives a `<script>` element the live prop `src`/],
  ["the value of a file input in a spread", child(rest, '<input type="file" {...rest} />', "value={text}"), /`value` bound to state on a file input/],
  ["`srcdoc` in a spread", child(rest, "<iframe {...rest} />", "srcdoc={text}"), /A spread that holds the live prop `srcdoc`/],
  ["text under the name of a handler", child("{ ...rest }: { onclick?: string }", "<p {...rest} />", "onclick={text}"), /A spread that holds the live prop `onclick` \(A handler is written on the element itself/],
  ["a React name in a spread", child("{ ...rest }: { className?: string }", "<p {...rest} />", "className={text}"), /A spread that holds the live prop `className` \(The name in HTML is `class`\)/],
  ["a name of the compiler in a spread", child('{ ...rest }: { "data-c"?: string }', "<p {...rest} />", "data-c={text}"), /A spread that holds the live prop `data-c` \(The compiler owns this name/],
  ["a class list in a spread", child(rest, "<p {...rest} />", "class={[text]}"), /A spread that holds the live prop `class`, whose type is not a string,/],
];

const optional = (handler: string): string => `export function Item({ onPick, id }: { id: string; onPick?: (...given: unknown[]) => void }) {\n  return <p onClick={${handler}}>{id}</p>;\n}\n`;
const only: readonly (readonly [string, string])[] = [
  ["a call of it", "() => onPick?.()"],
  ["a call with what it reads", "(event) => onPick?.(!event.currentTarget.hidden, event, id)"],
  ["a block with that call alone", "(event) => { onPick?.(event); }"],
  ["a function that returns it", "function (event) { return onPick?.(event); }"],
];
const more: readonly (readonly [string, string])[] = [
  ["another statement", "(event) => { event.preventDefault(); onPick?.(event); }"],
  ["a call around it", "() => alert(onPick?.())"],
  ["a parameter with a default", "(_: unknown, _at = alert(1)) => onPick?.()"],
  ["a parameter with a pattern", "({ currentTarget }) => onPick?.(currentTarget)"],
];

const emitter = openEmitter("handler-props-unit", {
  "shared-actions.ts": "export const undo = (): void => alert(1);\nexport function redo(): void {}\nexport const SALE = true;\nexport default function leave(): void {}\n",
  "shared-index.ts": 'export * from "./shared-actions.ts";\n',
  "imported.tsx": `${imports}${press}const local = () => alert(2);\nexport const Box = ({ busy }: { busy: boolean }) => <p><Press onPress={undo} /><Press onPress={again} /><Press onPress={leave} /><Press onPress={local} /><Press onPress={busy ? undefined : undo} /></p>;\nexport const all = SALE;\n`,
  "imported-value.tsx": `${imports}export const Tag = ({ onSale }: { onSale: boolean }) => <i>{onSale ? "sale" : ""}</i>;\nexport const Box = () => <p><Tag onSale={SALE} /></p>;\nexport const all = [undo, again, leave];\n`,
  "imported-above.tsx": 'import { Box } from "./imported.tsx";\nexport const Above = () => <div><Box busy={false} load="visible" /></div>;\n',
  "imported-through.tsx": `${imports}${press}export const Outer = ({ onGo }: { onGo?: () => void }) => <div><Press onPress={onGo} /></div>;\nexport const Box = () => <p><Outer onGo={undo} /></p>;\nexport const all = [SALE, again, leave];\n`,
  "imported-beside.tsx": `${imports}${press}const Bar = ({ label }: { label: string }) => <p><b>{label}</b><Press onPress={undo} /></p>;\nexport function Box() {\n  let text = $state("a");\n  return <div><b onClick={() => (text = "b")}>x</b><Bar label={text} /></div>;\n}\nexport const Still = () => <Bar label="fixed" />;\nexport const all = [SALE, again, leave];\n`,
  "imported-or.tsx": `${imports}${press}export const Wrap = ({ onPress }: { onPress?: () => void }) => <p><Press onPress={onPress ?? undo} /></p>;\nexport const Box = () => <div><Wrap /></div>;\nexport const all = [SALE, again, leave];\n`,
  "imported-row.tsx": `${imports}${press}export function Box() {\n  let rows = $state([1]);\n  return <ul onClick={() => (rows = [2])}>{rows.map((row) => <li key={row}><Press onPress={undo} /></li>)}</ul>;\n}\nexport const all = [SALE, again, leave];\n`,
  ...Object.fromEntries(refused.map(([, source], index) => [`refused/${index}.tsx`, source])),
  ...Object.fromEntries(only.map(([, handler], index) => [`only/${index}.tsx`, optional(handler)])),
  ...Object.fromEntries(more.map(([, handler], index) => [`more/${index}.tsx`, optional(handler)])),
  "known.tsx": `export function Box({ onPick }: { onPick?: () => void }) {\n  let n = $state(0);\n  return <div><b onClick={() => { n += 1; onPick?.(); }}>+</b>{onPick !== undefined ? <i>{n}</i> : <u>{n}</u>}{onPick && <s>{n}</s>}</div>;\n}\n`,
  "own.tsx": child(rest, '<p {...rest} title="own" onClick={() => {}} />', "title={text} onClick={() => {}}"),
  "url.tsx": child(rest, "<a {...rest}>x</a>", "href={text}"),
  "unused.tsx": child("props: { onPick?: () => void; n?: number }", "<p>{props.n}</p>", "onPick={() => {}}"),
  "two.tsx": child(rest, "<input {...rest} />", "title={text} value={text}"),
  "names.tsx": child('{ onPick: pick, "on-x": x }: { onPick?: (at: { pick: unknown }) => void; "on-x"?: () => void }', "<p onClick={() => pick?.({ pick })}>x</p>", "onPick={() => {}}"),
  "fallback.tsx": `${button}export function Bar({ onSave }: { onSave?: () => void }) {\n  return <div><Button onClick={onSave ?? (() => history.back())} /></div>;\n}\nexport default function Page() {\n  return <main><Bar /></main>;\n}\n`,
  "default.tsx": `export function Leaf({ tone = "plain", ...rest }: { tone?: string; hidden?: boolean }) {\n  return <b {...rest} title={tone}>x</b>;\n}\nexport function Card({ head, ...rest }: { head: string; tone?: string }) {\n  let n = $state(0);\n  return <div><i onClick={() => n++}>{head}</i><Leaf {...rest} hidden={n > 2} /></div>;\n}\nexport function Box() {\n  let text = $state("a");\n  return <div><b onClick={() => (text = "b")}>{text}</b><Card head="a" tone={text} /></div>;\n}\n`,
  "number.tsx": "export function Num(props: { value?: number }) {\n  return <input type=\"number\" {...props} />;\n}\nexport function Box() {\n  let n = $state(0);\n  return <div><b onClick={() => n++}>{n}</b><Num value={n} /></div>;\n}\n",
  "sale.tsx": 'function Badge({ onSale }: { onSale: boolean }) {\n  return <i>{onSale ? "sale" : ""}</i>;\n}\nexport function Product({ onSale }: { onSale: boolean }) {\n  let open = $state(false);\n  return <div><b onClick={() => { open = !open; if (onSale) console.log(1); }}>x</b><Badge onSale={onSale} /><p hidden={!open}>y</p></div>;\n}\n',
  "only.tsx": "function Few({ only }: { only: (n: number) => boolean }) {\n  return <i>{[1, 2].filter(only).length}</i>;\n}\nexport default function Page() {\n  return <main><Few only={(n) => n > 1} /></main>;\n}\n",
  "tag.tsx": 'const Tag = "button";\nexport function Child({ onClick }: { onClick?: () => void }) {\n  let n = $state(0);\n  return <div><Tag onClick={onClick}>x</Tag><b onClick={() => n++}>{n}</b></div>;\n}\n',
  "row.tsx": 'function Item({ text, onClick }: { text: string; onClick?: () => void }) {\n  return <button type="button" onClick={onClick}>{text}</button>;\n}\nexport function List() {\n  let rows = $state(["a"]);\n  return <div><b onClick={() => (rows = [...rows, "b"])}>+</b><ul>{rows.map((row) => <li key={row}><Item text={row} /></li>)}</ul></div>;\n}\n',
  "refresh.tsx": child("{ onClick }: { onClick?: () => void }", "<p onClick={onClick}>x</p>", "onClick={r.refresh}").replace("return <div>", 'const r = $resource(async () => text, { initial: "" });\n  return <div>{r.value}'),
  "guard.tsx": child("{ enabled, onPick }: { enabled: boolean; onPick?: () => void }", "<div><Leaf onPick={enabled && onPick} /></div>", "enabled onPick={() => (text = \"c\")}") + leaf,
  "value.tsx": child("{ onSale }: { onSale: boolean }", "<div><Tag onSale={onSale && text2} onTop={onSale || false} /></div>", 'onSale={text === "b"}', "const text2 = true;") + "export function Tag({ onSale, onTop }: { onSale: boolean; onTop: boolean }) {\n  return <i>{onSale ? \"sale\" : \"\"}{String(onTop)}</i>;\n}\n",
  "other.ts": "export const Shared = false;\n",
  "beside.tsx": child("{ onGo }: { onGo: () => void }", "<div><Leaf onPick={onGo || false} /></div>", "onGo={() => (text = \"c\")}") + leaf,
  "test-of.tsx": child("{ onGo }: { onGo?: () => void }", "<div><Tag onSale={onGo && n > 2} onTop /><button onClick={() => { n += 1; onGo?.(); }}>x</button></div>", "onGo={() => (text = \"c\")}", "let n = $state(0);") + "export function Tag({ onSale, onTop }: { onSale?: boolean; onTop: boolean }) {\n  return <i>{onSale ? \"sale\" : \"\"}{String(onTop)}</i>;\n}\n",
  "none.tsx": child("{ busy }: { busy: boolean }", "<div><Leaf onPick={busy ? undefined : () => (n += 1)} /><Leaf onPick={busy && (() => (n += 2))} /><Leaf onPick={n > 1 ? undefined : () => (n += 3)} />{n}</div>", "busy", "let n = $state(0);\n  const open = busy;").replace("{n}</div>", "<Leaf onPick={open || LOCKED ? undefined : () => (n += 4)} />{n}</div>") + leaf + "const LOCKED = true;\n",
  "changes.tsx": child("{ busy, onCheck }: { busy: boolean; onCheck: () => boolean }", `<div>${["busy", "twice > 1", "cart.open", "theme.dark", "r.loading", "isBusy()", "window.innerWidth > 600", "navigator.onLine", "locked", "onCheck()", "Shared"].map((test) => `<Leaf onPick={${test} ? undefined : () => (n += 1)} />`).join("")}</div>`, 'busy={text === "b"} onCheck={() => text === "b"}', "let n = $state(0);\n  const twice = $derived(n * 2);\n  const theme = $use(Theme);\n  const isBusy = () => n > 1;\n  const r = $resource(async () => 1);") + leaf + "import { Shared } from \"./other.ts\";\nlet locked = false;\nexport const lock = () => { locked = true; };\nexport const cart = $store({ open: false });\nexport const Theme = $context.live<{ dark: boolean }>();\n",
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
      assert.throws(() => emitter.refuse(`refused/${index}.tsx`, { pageModule: false }), message);
    });
  });
});

describe("a handler given to a component", () => {
  test("is read from the root under the name of its prop, wherever the child reads it", () => {
    assert.match(codeOf("names.tsx").client, /\$root\.\$given\?\.onPick\?\.\(\{ pick: \$root\.\$given\?\.onPick \}\)/);
  });

  test("may be one the child leaves alone", () => {
    const { client, server } = codeOf("unused.tsx");
    assert.doesNotMatch(server, /\$takes/);
    assert.match(client, /\$given = \{\n\s+onPick: \(\) => \{\}/);
  });

  test("keeps a component live that writes one in a condition, though no parent gives it any", () => {
    assert.doesNotMatch(codeOf("fallback.tsx").server, /function Bar[\s\S]*\$own === undefined \? "" : \$c/);
  });

  test("may be attached to a tag held in a variable", () => {
    assert.match(codeOf("tag.tsx").client, /\$given\?\.onClick\?\.\(\$ev\)/);
  });

  test("is absent in a client-list row, so a component that takes one can stand there", () => {
    codeOf("row.tsx");
    const { code, diagnostics } = emitter.part("row.tsx", "Item");
    assert.deepEqual(diagnostics, []);
    assert.doesNotMatch(code, /addEventListener|\$given/);
  });

  test("is not what a value of the build under such a name is, nor a function under another name", () => {
    assert.doesNotMatch(codeOf("sale.tsx").client, /\$given/);
    const only = codeOf("only.tsx");
    assert.equal(only.client, "");
    assert.match(only.server, /only: \(n\) => n > 1/);
  });

  test("may be a function of the module or an import, also when the parent has no other client code", () => {
    const { client, server } = codeOf("imported.tsx");
    for (const name of ["undo", "again", "leave", "local"]) assert.match(client, new RegExp(`onPress: ${name},`));
    assert.match(client, /get onPress\(\) \{ return .* \? undefined : undo; \}/);
    assert.equal(server.match(/onPress: \$given/g)?.length, 4);
    assert.match(server, /onPress: busy \? undefined : \$given/);
  });

  test("that is imported works where a parent passes state and another passes none", () => {
    for (const [file, name] of [["imported-beside.tsx", "Bar"], ["imported-or.tsx", "Wrap"]] as const) {
      const { model, diagnostics } = emitter.emit(file, { pageModule: false });
      assert.deepEqual(diagnostics, []);
      assert.equal(model?.components.find((component) => component.name === name)?.passive, false);
    }
  });

  test("that is imported may stand in for one that no parent gives", () => {
    const { client, server } = codeOf("imported-or.tsx");
    assert.match(client, /get onPress\(\) \{ return \$root\.\$given\?\.onPress \?\? undo; \}/);
    assert.match(server, /\$c\(/);
  });

  test("that is imported goes through a component", () => {
    const { client } = codeOf("imported-through.tsx");
    assert.match(client, /onGo: undo,/);
    assert.match(client, /onPress\(\) \{ return \$root\.\$given\?\.onGo; \}/);
  });

  test("that is imported makes its component live for the modules that use it", () => {
    assert.deepEqual(emitter.emit("imported-above.tsx", { pageModule: false }).diagnostics, []);
  });

  test("is not what an imported value under such a name is", () => {
    const { client, server } = codeOf("imported-value.tsx");
    assert.equal(client, "");
    assert.match(server, /onSale: SALE/);
  });

  test("that is imported works in a row of a client list, like any other", () => {
    assert.match(codeOf("imported-row.tsx").client, /const \$e1 = \$row\.querySelector\("\[data-o=\w+1\]"\);\n\s+\$e1\.\$given = \{\n\s+onPress: undo,/);
  });

  test("reaches the child when a prop that is no handler guards it", () => {
    assert.match(codeOf("guard.tsx").client, /get onPick\(\) \{ return .*enabled.* && \$root\.\$given\?\.onPick; \}/);
  });

  test("leaves a value of the build under such a name to follow the state of its parent", () => {
    const { client } = codeOf("value.tsx");
    assert.doesNotMatch(client, /\$given/);
    assert.equal(client.match(/\$push\(/g)?.length, 2);
  });

  test("beside a value still reaches the child", () => {
    assert.match(codeOf("beside.tsx").client, /get onPick\(\) \{ return \$root\.\$given\?\.onGo \|\| false; \}/);
  });

  test("that only a value tests leaves that value to follow state", () => {
    const { client } = codeOf("test-of.tsx");
    assert.match(client, /\$push\(/);
    assert.doesNotMatch(client, /onSale\(\)/);
  });

  test("is absent in the build when a condition that the build knows gives none", () => {
    const { server } = codeOf("none.tsx");
    assert.match(server, /onPick: busy \? undefined : \$given \}/);
    assert.match(server, /onPick: open \|\| LOCKED \? undefined : \$given \}/);
    assert.match(server, /onPick: busy && \(\$given\) \}/);
    assert.match(server, /onPick: \$given \}/);
  });

  test("is there in the build when the condition can change in the browser", () => {
    assert.equal(codeOf("changes.tsx").server.match(/onPick: \$given \}/g)?.length, 11);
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
    assert.match(client, /== null \|\| .*\(\$root\.value = /);
    assert.match(server, /rest\.value \?\? null/);
  });

  test("a number in a spread is written only when it differs from what the control holds", () => {
    assert.match(codeOf("number.tsx").client, /== null \|\| Object\.is\(\+\$root\.value, \$l_value\) \|\| \(\$root\.value = /);
  });

  test("a prop that is not given goes on as `undefined`, so its default applies", () => {
    assert.match(codeOf("default.tsx").client, /let \$l_tone = \$p\d \?\? void 0;/);
  });

  test("a live URL in a spread is checked on both sides", () => {
    const { client, server } = codeOf("url.tsx");
    assert.match(client, /safeUrl/);
    assert.match(server, /href: undefined[\s\S]*\$url\("href", rest\.href, "a"\)/);
  });
});

describe("a host handler that only calls an optional handler", () => {
  const passive = (path: string): boolean | undefined => {
    const { model, diagnostics } = emitter.emit(path, { pageModule: false });
    assert.deepEqual(diagnostics, []);
    return model?.components[0]?.passive;
  };
  only.forEach(([name], index) => {
    test(`${name} is nothing where no parent gives it`, () => assert.equal(passive(`only/${index}.tsx`), true));
  });
  more.forEach(([name], index) => {
    test(`${name} keeps the script`, () => assert.equal(passive(`more/${index}.tsx`), false));
  });
});

test("a condition that reads a handler alone is one of the build", () => {
  const { model, diagnostics } = emitter.emit("known.tsx", { pageModule: false });
  assert.deepEqual(diagnostics, []);
  assert.deepEqual(model?.components.map(({ conditionals, bindings }) => [conditionals.length, bindings.length]), [[0, 3]]);
});

test("the build stops where it calls a handler that a component is given", () => {
  assert.throws(() => $given(), /^Error: The build called a handler that a component is given\./);
});

test("the build refuses a function that no component of the browser holds", () => {
  assert.doesNotThrow(() => $takes({ onPick: $given, onClose: undefined }, "a.tsx", 12, "Leaf"));
  const refused = (prop: string, message: RegExp, fix: RegExp): void =>
    assert.throws(() => $takes({ [prop]: () => {} }, "a.tsx", 12, "Leaf"), (error) => {
      assert.ok(error instanceof RenderProblem);
      const { code, file, start } = error.diagnostic;
      assert.deepEqual([code, file, start], ["SS2025", "a.tsx", 12]);
      assert.match(error.diagnostic.message, message);
      assert.match(error.diagnostic.fix ?? "", fix);
      return true;
    });
  refused("onPick", /^The prop `onPick` of this use of `<Leaf>` holds a function the build cannot send to the browser\./, /^Write the handler in .* such as `onPick=\{\(\) => …\}`\.$/);
  refused("textOf", /^The prop `textOf` of this use of `<Leaf>` holds a function/, /such as `textOf=\{\(…\) => …\}`\.$/);
  refused("children", /^The function between the tags of this use of `<Leaf>` cannot be sent/, /such as `textOf=\{…\}`/);
});

const given = 'export function List({ items, onPick, tone }: { items: string[]; onPick?: (item: string) => void; tone: string }) {\n  return <ul>{items.map((item) => <li key={item} title={tone}>{onPick !== undefined ? <b>{item}</b> : <i>{item}</i>}</li>)}</ul>;\n}\n';
const user = (props: string): string => `export function User() {\n  let items = $state<string[]>([]);\n  return <div><button onClick={() => (items = ["a"])}>+</button><List items={items} tone="t" ${props} /></div>;\n}\n`;

describe("a handler that no parent gives, in a row the browser makes", () => {
  const rows = openEmitter("handler-props-absent", {
    "named.tsx": given + user(""),
    "object.tsx": given.replace("{ items, onPick, tone }:", "props:").replace("items.map", "props.items.map").replace("onPick !==", "props.onPick !==").replace("{tone}", "{props.tone}") + user(""),
    "handed.tsx": `const show = (part: { onPick?: unknown }) => console.log(part);\n${given.replace("<li ", "<li onClick={() => show({ onPick })} ")}${user("")}`,
    "value.tsx": given.replace("onPick?: (item: string) => void", "onPick?: boolean").replace("onPick !== undefined", "onPick === true") + user("onPick"),
    "either.tsx": given.replace("(item: string) => void", "string | (() => void)") + user(""),
    "default.tsx": given.replace("onPick, tone }", "onPick = () => {}, tone }") + user(""),
  });
  after(() => rows.close());
  const emit = (file: string) => rows.emit(file, { pageModule: false });

  test("is absent there as it is in the build, and is not written into the page", () => {
    for (const file of ["named.tsx", "object.tsx"]) {
      const { client, server, diagnostics } = emit(file);
      assert.deepEqual(diagnostics, [], file);
      assert.match(client?.code ?? "", /\(\$root\.\$given\?\.onPick !== undefined\) \? 0 : 1/);
      assert.match(client?.code ?? "", /const \[\$p0, (tone|\$p1)\] = JSON\.parse/);
      assert.match(server.code, /\$takes\(\{ onPick: (props\.)?onPick \}/);
    }
  });

  test("keeps its name in an object", () => assert.match(emit("handed.tsx").client?.code ?? "", /show\(\{ onPick: \$root\.\$given\?\.onPick \}\)/));

  test("is told from a value by its type, and refused with a default", () => {
    assert.doesNotMatch(emit("value.tsx").client?.code ?? "", /\$given/);
    for (const file of ["either.tsx", "default.tsx"]) assert.deepEqual(emit(file).diagnostics.map(({ code }) => code), ["SS1131"], file);
  });
});
