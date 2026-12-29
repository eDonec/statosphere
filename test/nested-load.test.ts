import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { build } from "../src/build/index.ts";
import { pageEntry } from "../src/build/entry.ts";
import { defaults } from "../src/config/defaults.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const months = (scope = "", first = "", second = ""): string => `import { label } from "../label";
${scope}
export function Day({ day, onPick }: { day: number; onPick?: (day: number) => void }) {
  let seen = $state(false);
  return <button type="button" data-seen={seen} onPointerEnter={() => (seen = true)} onClick={() => { ${first} onPick?.(day); }}>{day}</button>;
}
export function Month() {
  let picked = $state(1);
  return <div><Day day={1} onPick={(day) => (picked = day)} /><output onClick={() => { ${second} picked = 0; }}>{label(picked)}</output></div>;
}
export function Today() {
  let on = $state(false);
  return <b onClick={() => (on = !on)}>{on ? "today" : "now"}</b>;
}
`;
const page = (jsx: string): string => `import { Day, Month, Today } from "../components/month";\nvoid [Day, Month, Today];\nexport default () => <main>${jsx}</main>;\n`;
const label = 'export const label = (day: number): string => "day ".concat(String(day));\n';

describe("what stands in a late component", () => {
  const names: string[] = [];
  after(() => names.forEach((name) => void removeSite(name)));
  const built = async (name: string, module: string, pages: Readonly<Record<string, string>>) => {
    names.push(name);
    const root = writeSite(name, { ...devFiles, "src/label.ts": label, "src/components/month.tsx": module, ...pages });
    const { diagnostics, report } = await build({ root, workers: 1 });
    assert.deepEqual(diagnostics, []);
    const read = (path: string): string => readFileSync(join(root, "dist", path), "utf8");
    const files = (html: string) => {
      const entry = /<script type="module">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? "";
      const first = [...entry.matchAll(/from"\/([^"]+)"/g)].map(([, path]) => path as string);
      const reach = (path: string): string[] => [path, ...[...read(path).matchAll(/from"\.\/([^"]+)"/g)].flatMap(([, next]) => reach(`_stato/${next}`))];
      const table: string[] = JSON.parse(/U=(\[[^\]]*\])/.exec(entry)?.[1] ?? "[]");
      const late = [...entry.matchAll(/[a-z]{4}:(?:"(\/_stato[^"]+)"|\[(\d+))/g)].map(([, url, at]) => (url ?? table[Number(at)] ?? "").slice(1));
      const later = Object.fromEntries(late.map((path) => [/_stato\/(.*)-[^-]*$/.exec(path)?.[1] ?? "", [...new Set(reach(path))].map(read).join("\n")]));
      return { entry, first: [...new Set(first.flatMap(reach))].map(read).join("\n"), later };
    };
    return { report, html: read("index.html"), ...files(read("index.html")) };
  };

  test("is in no script that the page starts with", async () => {
    const { html, first, entry, later, report } = await built("nested-load-report", months(), { "src/pages/index.tsx": page('<Month load="visible" />') });
    const [, month] = /<div data-c="([a-z]+)" data-l="visible">/.exec(html) ?? [];
    assert.match(html, new RegExp(`<button type="button"[^>]* data-w="${month}"[^>]*>1</button>`));
    assert.equal(first, "");
    assert.doesNotMatch(entry, /import [a-z]/);
    assert.deepEqual(Object.keys(later).sort(), ["month_day", "month_month"]);
    assert.equal(report.pages[0]?.scriptBytes, Buffer.byteLength(entry));
  });

  test("is not there because another component of its module is", async () => {
    const { first, later } = await built("nested-load-split", months("const log: string[] = [];", "log.push('a');", "log.push('b');"), { "src/pages/index.tsx": page('<Today /><Month load="visible" />') });
    assert.match(first, /today/);
    assert.doesNotMatch(first, /pointerenter|"day "|log|\.push/);
    assert.match(later["month_month"] ?? "", /"day "/);
    assert.doesNotMatch(later["month_month"] ?? "", /pointerenter|today/);
    const [array] = /[A-Za-z_$]+=\[\]/.exec(later["month_day"] ?? "") ?? [];
    assert.ok(array !== undefined && later["month_month"]?.includes(array), "both use the one array of the module");
  });

  test("is not there because an eager component of another module reads a constant beside it", async () => {
    const { first, later } = await built("nested-load-reader", `${months('export const names = ["mon", "tue"];\nexport default function days() { return 7; }', "names.push('a');", "")}`, {
      "src/components/reader.tsx": 'import days, { names } from "./month";\nexport function Reader() {\n  let n = $state(0);\n  return <i onClick={() => (n = (n + 1) % names.length % days())}>{names[n]}</i>;\n}\n',
      "src/pages/index.tsx": 'import { Reader } from "../components/reader";\nimport { Month } from "../components/month";\nexport default () => <main><Reader /><Month load="visible" /></main>;\n',
    });
    assert.match(first, /"mon"/);
    assert.doesNotMatch(first, /pointerenter|"day "|today/);
    assert.deepEqual(Object.keys(later).sort(), ["month_day", "month_month"]);
  });

  test("leaves no empty file where a component reads its default export and a plain module its scope", async () => {
    const { html, entry } = await built("nested-load-scope", months(), {
      "src/twice.ts": 'import { base } from "./components/shop";\nexport const twice = (n: number): number => n * 2 + base;\n',
      "src/components/shop.tsx": `import { twice } from "../twice";
export const base = 1;
export default function sum(a: number, b: number): number {
  return a + b;
}
export function Early() {
  let n = $state(0);
  return <b onClick={() => (n = sum(n, 1))}>{n}</b>;
}
export function Late() {
  let n = $state(0);
  return <u onClick={() => (n = twice(n))}>{n}</u>;
}
`,
      "src/components/reader.tsx": 'import sum from "./shop";\nexport function Reader() {\n  let n = $state(0);\n  return <i onClick={() => (n = sum(n, 1))}>{n}</i>;\n}\n',
      "src/pages/index.tsx": 'import { Early, Late } from "../components/shop";\nimport { Reader } from "../components/reader";\nexport default () => <main><Early /><Reader /><Late load="visible" /></main>;\n',
    });
    const root = join(import.meta.dirname, "..", ".tmp", "nested-load-scope", "dist", "_stato");
    assert.deepEqual(readdirSync(root).filter((name) => name.endsWith(".js") && readFileSync(join(root, name), "utf8").trim() === ""), []);
    assert.equal(html.match(/rel="modulepreload"/g)?.length, 1);
    assert.match(entry, /L=\{[a-z]{4}:"[^"]+"\}/, "the late one asks for one file");
  });

  test("is not there because an eager component of another module returns one beside it", async () => {
    const { first, later } = await built("nested-load-core", months(), {
      "src/components/titled.tsx": 'import { Today } from "./month";\nexport function Titled() {\n  $effect(() => console.log("titled"));\n  return <Today />;\n}\n',
      "src/pages/index.tsx": 'import { Titled } from "../components/titled";\nimport { Month } from "../components/month";\nexport default () => <main><Titled /><Month load="visible" /></main>;\n',
    });
    assert.match(first, /titled/);
    assert.match(first, /today/);
    assert.doesNotMatch(first, /pointerenter|"day "/);
    assert.deepEqual(Object.keys(later).sort(), ["month_day", "month_month"]);
  });

  test("shares the script of its module where the module assigns a name of its own", async () => {
    const { first, entry } = await built("nested-load-whole", months("let times = 0;", "times += 1;", "times += 2;"), { "src/pages/index.tsx": page('<Today /><Month load="visible" />') });
    assert.match(first, /today/);
    assert.match(first, /pointerenter/);
    assert.match(entry, /^import \{\w+ as a\} from"|^import\{\w+ as a\}from"/);
    assert.match(entry, /H=\{[a-z]{4}:"\w+"/);
    const files = readdirSync(join(import.meta.dirname, "..", ".tmp", "nested-load-whole", "dist", "_stato"));
    assert.equal(files.filter((name) => name.endsWith(".js")).length, 1, "no file that only names an export of another");
  });

  test("leaves no file that only names an export where a package in CommonJS adds a chunk of helpers", async () => {
    const { first, entry } = await built("nested-load-helpers", months("let times = 0;", "times += 1;", "times += 2;"), {
      "src/old.cjs": "exports.double = (value) => value * 2;\n",
      ...Object.fromEntries(["one", "two"].map((name) => [`src/components/${name}.tsx`, `import { double } from "../old.cjs";\nexport function ${name === "one" ? "One" : "Two"}() {\n  let n = $state(1);\n  return <i onClick={() => (n = double(n))}>{n}</i>;\n}\n`])),
      "src/old.d.cts": "export declare const double: (value: number) => number;\n",
      "src/pages/index.tsx": page("<Month />"),
      "src/pages/old.tsx": 'import { One } from "../components/one";\nimport { Two } from "../components/two";\nexport default () => <main><One /><Two /></main>;\n',
    });
    assert.doesNotMatch(first, /as default/);
    assert.doesNotMatch(first, /__esModule/);
    assert.equal(new Set([...entry.matchAll(/from"([^"]+)"/g)].map(([, url]) => url)).size, 1);
  });

  const command = `import mark from "../mark.client";
import type { Children } from "statosphere";
type Given = { load?: never; children?: Children; onPick?: (e: Event) => void; use?: typeof mark };
export function Command({ onPick, children }: Given) {
  return <div class="command" onClick={(event) => onPick?.(event)}><label hidden use={mark}>a</label>{children}</div>;
}
export function Plain({ onPick, children }: Given) {
  return <div class="plain" onClick={(event) => onPick?.(event)}><i>nothing</i>{children}</div>;
}
export function Outer({ onPick }: Given) {
  return <div class="outer" onClick={(event) => onPick?.(event)}><Plain load="idle" /><Command /></div>;
}
export function Now({ onPick }: Given) {
  return <div class="now" onClick={(event) => onPick?.(event)}><b use={mark} load="eager">at once</b></div>;
}
export function Itself({ onPick }: Given) {
  return <div class="itself" use={mark} onClick={(event) => onPick?.(event)}><i use={mark}>in it</i></div>;
}
export function Panel() {
  let n = $state(0);
  return <section onClick={() => (n += 1)}>{n}<Command load="visible" /></section>;
}
export function Shell() {
  let n = $state(0);
  return <section onClick={() => (n += 1)}>{n}<Command load="visible" onPick={() => (n = 0)} /></section>;
}
`;
  const uses = (from: string, jsx: string): string => `import { Today } from "../components/month";\nimport { Command, Itself, Now, Outer, Panel, Plain, Shell } from "${from}";\nvoid [Command, Itself, Now, Outer, Panel, Plain, Shell, Today];\nexport default () => <main>${jsx}</main>;\n`;
  const mark = { "src/mark.client.ts": "export default (root: HTMLElement) => { root.title = 'marked'; };\n", "src/components/command.tsx": command };
  const placed = async (name: string, jsx: string) => {
    const site = await built(name, months(), { ...mark, "src/pages/index.tsx": uses("../components/command", jsx) });
    return { ...site, tags: [...site.html.matchAll(/<(?:div|label|i|b|section)\b[^>]*>/g)].map(([tag]) => tag.replace(/data-(c|w)="(-?)[a-z]+"/g, 'data-$1="$2"')) };
  };

  test("waits for a component that has nothing to start itself in this use", async () => {
    const { tags, first, entry, later } = await placed("nested-load-place", '<Command load="visible" />');
    assert.deepEqual(tags, ['<div class="command" data-c="-" data-l="visible">', '<label hidden data-c="" data-w="-">']);
    assert.equal(first, "");
    assert.match(entry, /M=\{"-[a-z]+"\(\)\{\}\}/);
    assert.deepEqual(Object.keys(later), ["mark_client"]);
  });

  test("waits in a use with children, which do not", async () => {
    const { tags, later } = await placed("nested-load-children", '<Command load="visible"><Today /></Command>');
    assert.deepEqual(tags.slice(0, 2), ['<div class="command" data-c="-" data-l="visible">', '<label hidden data-c="" data-w="-">']);
    assert.match(tags[2] ?? "", /^<b data-c=""( data-r="[^"]*")?>$/);
    assert.deepEqual(Object.keys(later), ["mark_client"]);
  });

  test("leaves no trace of a `load` where nothing waits", async () => {
    for (const jsx of ['<Plain load="visible" />', '<Plain load="visible"><i>text</i></Plain>']) {
      const { tags, entry } = await placed("nested-load-nothing", jsx);
      assert.doesNotMatch(tags.join(""), /data-/);
      assert.equal(entry, "");
    }
    const { tags, entry } = await placed("nested-load-nothing", '<Now load="visible" /><Command load="eager" />');
    assert.deepEqual(tags, ['<div class="now">', '<b data-c="">', '<div class="command">', '<label hidden data-c="">']);
    assert.doesNotMatch(entry, /data-l/);
  });

  test("waits through others that have nothing to start", async () => {
    const { tags } = await placed("nested-load-through", '<Outer load="visible" />');
    assert.deepEqual(tags, ['<div class="outer" data-c="-" data-l="visible">', '<div class="plain">', "<i>", '<div class="command">', '<label hidden data-c="" data-w="-">']);
  });

  test("keeps its own `load` in a late component that starts another way", async () => {
    const { tags } = await placed("nested-load-inside", '<Panel load="idle" />');
    assert.match(tags[0] ?? "", /^<section data-c="" data-l="idle">$/);
    assert.deepEqual(tags.slice(1), ['<div class="command" data-c="-" data-l="visible" data-w="">', '<label hidden data-c="" data-w="-">']);
  });

  test("gives the `load` to a behaviour on the element of such a component", async () => {
    const { tags } = await placed("nested-load-itself", '<Itself load="visible" />');
    assert.deepEqual(tags, ['<div class="itself" data-c="" data-l="visible">', '<i data-c="" data-w="">']);
  });

  test("is there for a component that comes from a prop in any form", async () => {
    const none = "<i>none</i>";
    const forms: Readonly<Record<string, readonly [placed: string, before?: string, given?: string]>> = {
      call: ["{render?.(value)}"],
      props: ["{props.render?.(props.value)}"],
      fallback: [`{render?.(value) ?? ${none}}`],
      helper: ["{show(render, value)}"],
      branch: ["{value > 0 ? <b>{render?.(value)}</b> : null}"],
      each: ["{[value].map((one) => <b>{render?.(one)}</b>)}"],
      eachProps: ["{[value].map((one) => <b>{props.render?.(one)}</b>)}"],
      slot: ["{slots.head?.(value)}", "", "slots={{ head: made }}"],
      choice: [`{props.render ? props.render(props.value) : ${none}}`],
      before: ["{made}", "const made = render?.(value);"],
      beforeFallback: [`{made ?? ${none}}`, "const made = render?.(value);"],
      alias: [`{r ? r(value) : ${none}}`, "const r = render;"],
      rest: [`{rest.render ? rest.render(value) : ${none}}`],
      slotChoice: [`{slots.head ? slots.head(value) : ${none}}`, "", "slots={{ head: made }}"],
      mapped: [`{render ? [value].map(render) : ${none}}`],
      called: [`{render ? render.call(null, value) : ${none}}`],
      helperFallback: [`{show(render, value) ?? ${none}}`],
      context: [`{draw ? draw(value) : ${none}}`, "const draw = $use(Draw);", ""],
      object: ["{icons.head}", "", "icons={{ head: <Today /> }}"],
      objects: ["{parts.map((part) => <b>{part.body}</b>)}", "", "parts={[{ body: <Today /> }]}"],
    };
    const names = Object.keys(forms);
    const nameOf = (form: string): string => `F${form[0]?.toUpperCase()}${form.slice(1)}`;
    const parts = `import { Today } from "./month";
type Make = (value: number) => JSX.Element;
interface Given { value: number; onPick?: () => void; render?: Make; slots?: { head?: Make }; icons?: { head?: JSX.Element }; parts?: { body: JSX.Element }[] }
const Draw = $context<Make | undefined>(undefined);
const show = (make: Make | undefined, value: number) => make?.(value);
const made = () => <Today />;
${names.map((form) => {
  const [placed, before = ""] = forms[form] ?? [""];
  const given = placed.includes("props.") ? "props: Given" : `{ value, onPick, ${form === "rest" ? "...rest" : "render, slots = {}, icons = {}, parts = []"} }: Given`;
  return `function ${nameOf(form)}(${given}) { ${before} return <p id="${form}" onClick={() => ${placed.includes("props.") ? "props." : ""}onPick?.()}>${placed.includes("props.") ? placed.replace("[value]", "[props.value]") : placed}</p>; }`;
}).join("\n")}
const Plain = ({ value, onPick, render }: Given) => <p id="plain" onClick={() => onPick?.()}>{value.toFixed(1)}{render?.(value)}</p>;
export const Page = () => <main><Draw.Provider value={made}>${names.map((form) => `<${nameOf(form)} value={1} load="visible" ${forms[form]?.[2] ?? "render={made}"} />`).join("")}</Draw.Provider><Plain value={1} load="visible" render={() => <i>text</i>} /></main>;
`;
    const { html } = await built("nested-load-function", months(), { "src/components/parts.tsx": parts, "src/pages/index.tsx": 'export { Page as default } from "../components/parts";\n' });
    const shown = Object.fromEntries([...html.matchAll(/<p id="(\w+)"([^>]*)>(?:<b>)?(<b[^>]*>)?/g)].map(([, id, own, inner = ""]) => [id, `${own} ${inner}`.replace(/data-(c|w)="(-?)[a-z]+"/g, 'data-$1="$2"')]));
    assert.deepEqual(shown, { ...Object.fromEntries(names.map((form) => [form, ' data-c="-" data-l="visible" <b data-c="" data-w="-">'])), plain: " " });
  });

  test("waits for the late one around a provider that has no element", async () => {
    const tones = `import type { Children } from "statosphere";
const Tone = $context.live<{ tone: string }>();
 function Tones({ children }: { children?: Children }) {
  let tone = $state("low");
  return <Tone.Provider value={{ tone }}>{children}</Tone.Provider>;
}
 function Read({ id }: { id: string }) {
  const shared = $use(Tone);
  return <button type="button" id={id} onClick={() => (shared.tone += "+")}>{shared.tone}</button>;
}
function Ends() {
  let tone = $state("own");
  return <Tone.Provider value={{ tone }}><Read id="ends" /></Tone.Provider>;
}
export function Toned() {
  let n = $state(0);
  return <section id="toned"><i onClick={() => (n += 1)}>{n}</i><Tones><Read id="toned-read" /></Tones><Ends /></section>;
}
`;
    const { html } = await built("nested-load-rootless", months(), { "src/components/tones.tsx": tones, "src/pages/index.tsx": 'import { Toned } from "../components/tones";\nexport default () => <main><Toned load="visible" /></main>;\n' });
    const [late] = /(?<=<section id="toned" data-c=")[a-z]+/.exec(html) ?? [];
    assert.deepEqual([...html.matchAll(/data-w="([^"]*)"/g)].map(([, id]) => id), [late, late, late, late]);
    assert.equal(html.match(/<template data-c="[a-z]+" data-w=/g)?.length, 2);
  });

  test("gives the `load` to a behaviour that a spread brings to the element of such a component", async () => {
    const bar = `import mark from "../mark.client";
type Given = { load?: never; name: string; label: string; onPick?: (e: Event) => void; use?: typeof mark; children?: string };
export function Bar({ name, label, onPick, ...rest }: Given) {
  return <nav id={name} onClick={(event) => onPick?.(event)} {...rest}><b>{label}</b><i use={mark}>in it</i></nav>;
}
export function Panel() {
  let n = $state(0);
  return <section onClick={() => (n += 1)}>{n}<Bar name="inner" label="x" {...{ use: mark }} load="idle" /></section>;
}
`;
    const { html, later } = await built("nested-load-spread", months(), {
      ...mark,
      "src/components/bar.tsx": bar,
      "src/pages/index.tsx": 'import mark from "../mark.client";\nimport { Bar, Panel } from "../components/bar";\nexport default () => <main><Bar name="outer" label="x" {...{ use: mark }} load="visible" /><Bar name="plain" label="x" load="visible" /><Panel load="visible" /></main>;\n',
    });
    const tags = [...html.matchAll(/<(?:nav|i)\b[^>]*>/g)].map(([tag]) => tag.replace(/data-(c|w)="(-?)[a-z]+"/g, 'data-$1="$2"'));
    assert.deepEqual(tags, [
      '<nav id="outer" data-c="" data-l="visible">', '<i data-c="" data-w="">',
      '<nav id="plain" data-c="-" data-l="visible">', '<i data-c="" data-w="-">',
      '<nav id="inner" data-c="" data-l="idle" data-w="">', '<i data-c="" data-w="">',
    ]);
    assert.ok("mark_client" in later);
  });

  test("keeps the root and the script of a use that has something to start", async () => {
    const { tags, later } = await placed("nested-load-given", "<Shell />");
    assert.match(tags[1] ?? "", /^<div class="command" data-c="" data-l="visible" data-o="[^"]*">$/);
    assert.ok(Object.keys(later).some((name) => name.startsWith("command")));
  });

  test("waits in a component of a package", async () => {
    const { tags } = await built("nested-load-package", months(), {
      ...mark,
      "node_modules/kit/package.json": JSON.stringify({ name: "kit", type: "module", statosphere: true, exports: "./command.tsx" }),
      "node_modules/kit/command.tsx": command.replace("../mark.client", "./mark.client"),
      "node_modules/kit/mark.client.ts": "export default (root: HTMLElement) => { root.title = 'marked'; };\n",
      "src/pages/index.tsx": uses("kit", '<Command load="visible" />'),
    }).then(({ html }) => ({ tags: [...html.matchAll(/<(?:div|label)\b[^>]*>/g)].map(([tag]) => tag.replace(/data-(c|w)="(-?)[a-z]+"/g, 'data-$1="$2"')) }));
    assert.deepEqual(tags, ['<div class="command" data-c="-" data-l="visible">', '<label hidden data-c="" data-w="-">']);
  });

  test("is fetched with all its chunks at once, for the bytes of their addresses and 50 more", () => {
    const { load } = defaults();
    const chunks = new Map([["aaaa", "/_stato/a.js"], ["bbbb", "/_stato/b.js"]]);
    const components = [{ id: "aaaa", load: "eager" }, { id: "bbbb", load: "idle" }];
    const entry = (needs: readonly string[], form = {}): string => pageEntry(components, chunks, load, { ...form, imports: new Map([["/_stato/a.js", ["/_stato/shared.js"]], ["/_stato/b.js", needs]]) }) ?? "";
    for (const form of [{}, { nested: true }, { shared: true }]) {
      const plain = pageEntry(components, chunks, load, form) ?? "";
      assert.equal(entry([], form), plain);
      assert.equal(entry(["/_stato/shared.js"], form), plain, "the first script has it");
      const deep = entry(["/_stato/c.js", "/_stato/shared.js"], form);
      assert.ok(deep.includes('U=["/_stato/b.js","/_stato/c.js"],L={bbbb:[0,1]},'), deep);
      const added = deep.length - plain.length - ',"/_stato/c.js"'.length;
      assert.ok(added <= 50, `${added} bytes`);
    }
  });

  test("adds to the entry only of a page that has it", () => {
    const { load } = defaults();
    const all = ["eager", "visible", "idle", "interact", "media", "within"].map((name, index) => ({ id: `aaa${index}`, load: name }));
    const chunks = new Map(all.map(({ id }) => [id, `/_stato/some_component-1A2B3C4${id.at(-1)}.js`]));
    const five = all.slice(0, 5);
    for (const shared of [false, true]) {
      const size = (components: typeof all, nested: boolean): number => (pageEntry(components, chunks, load, { shared, nested }) ?? "").length;
      const address = `,aaa5:"${chunks.get("aaa5")}"`.length;
      const added = size(all, true) - size(five, false) - address;
      assert.ok(added <= 550, `${added} bytes`);
    }
  });
});
