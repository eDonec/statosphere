import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { pathToFileURL } from "node:url";
import { type BuildResult, build } from "../src/build/index.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const base: Readonly<Record<string, string>> = {
  "tsconfig.json": JSON.stringify({
    compilerOptions: {
      jsx: "preserve",
      jsxImportSource: "statosphere",
      types: ["statosphere"],
      noEmit: true,
      module: "nodenext",
      moduleResolution: "nodenext",
      allowImportingTsExtensions: true,
      strict: true,
    },
    include: ["src"],
  }),
  "stato.config.ts": 'export default { site: "https://example.com" };\n',
  "src/pages/_layout.tsx":
    'export default function Layout({ children }: { children: unknown }) {\n  return <html><head><meta charset="utf-8" /></head><body>{children}</body></html>;\n}\n',
};

const carousel = [
  'import { tick } from "./tick.ts";',
  'import "./carousel.css";',
  "",
  "export const speed = 2;",
  "export default (root: HTMLElement, props?: { interval: number }) => {",
  "  const timer = setInterval(() => tick(root), props?.interval ?? 1000);",
  "  return () => clearInterval(timer);",
  "};",
  "",
].join("\n");
const page = (imports: string, jsx: string): string => `${imports}\nexport default function Page() {\n  return <main>${jsx}</main>;\n}\n`;
const names: string[] = [];

function siteOf(name: string, files: Readonly<Record<string, string>>): string {
  names.push(name);
  return writeSite(name, { ...base, ...files });
}

after(() => names.forEach(removeSite));

function textsOf(dist: string): Record<string, string> {
  const files = readdirSync(dist, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
  return Object.fromEntries(files.map((entry) => join(entry.parentPath, entry.name)).sort().map((path) => [path.slice(dist.length + 1).replaceAll("\\", "/"), readFileSync(path, "utf8")]));
}

describe("a site with behaviours and lazy components", () => {
  let root = "";
  let result: BuildResult;
  let texts: Record<string, string> = {};
  const parts = "src/components";

  before(async () => {
    root = siteOf("behaviour-site", {
      [`${parts}/one/carousel.client.ts`]: carousel,
      [`${parts}/one/tick.ts`]: 'import "./tick.css";\nexport const tick = (root: HTMLElement): void => root.scrollBy(1, 0);\n',
      [`${parts}/one/tick.css`]: ".tick { color: red; }\n",
      [`${parts}/one/carousel.css`]: ".carousel { overflow: auto; }\n",
      [`${parts}/two/carousel.client.ts`]: "export default (root: HTMLElement) => {\n  root.hidden = false;\n};\n",
      [`${parts}/three/carousel.client.ts`]: "export default (root: HTMLElement) => {\n  root.hidden = false;\n};\n",
      [`${parts}/toggle.tsx`]: "export function Toggle() {\n  let on = $state(false);\n  return <button aria-pressed={on} onClick={() => (on = !on)}>x</button>;\n}\n",
      [`${parts}/index.ts`]: 'export * from "./toggle.tsx";\n',
      "src/pages/index.tsx": page(
        `import one from "../components/one/carousel.client.ts";\nimport two from "../components/two/carousel.client.ts";\nimport three from "../components/three/carousel.client.ts";\nimport { Toggle } from "../components/index.ts";`,
        '<ul use={one.with({ interval: 40 })} load="visible" /><ul use={one} load="visible" /><ol use={two} /><ol use={three} /><Toggle load={{ media: "print" }} />',
      ),
      "src/pages/about.tsx": page('import one from "../components/one/carousel.client.ts";', "{String(typeof one)}"),
      "src/pages/lazy.tsx": page('import { Toggle } from "../components/index.ts";', '<Toggle load="idle" />'),
    });
    result = await build({ root, workers: 2 });
    texts = textsOf(join(root, "dist"));
  });

  test("the behaviours are roots, their props are written, and each has a chunk of its own", () => {
    assert.deepEqual(result.diagnostics, []);
    const html = texts["index.html"] ?? "";
    const [, one, two, three, toggle] =
      /<ul data-c="([a-z]{4,5})" data-p="\{&quot;interval&quot;:40\}" data-l="visible"><\/ul><ul data-c="\1" data-l="visible"><\/ul><ol data-c="([a-z]{4,5})"><\/ol><ol data-c="([a-z]{4,5})"><\/ol><button aria-pressed="false" data-c="([a-z]{4,5})" data-l="media:print">/.exec(html) ?? [];
    assert.ok(one !== undefined && two !== undefined && three !== undefined && toggle !== undefined, html);
    for (const id of [one, two, three]) assert.ok(Object.keys(texts).some((file) => new RegExp(`^_stato/carousel_client_${id}-[A-Z0-9]{8}\\.js$`).test(file)), id);
    assert.match(html, new RegExp(`[{,]${toggle}:"/_stato/toggle-`));
  });

  test("the chunk calls the default export with the root and the parsed props", async () => {
    const file = Object.keys(texts).find((path) => path.includes("carousel_client") && texts[path]?.includes("setInterval"));
    assert.ok(file !== undefined);
    const attach = ((await import(pathToFileURL(join(root, "dist", file)).href)) as { default: (root: unknown) => () => void }).default;
    const seen: unknown[] = [];
    const { setInterval: real } = globalThis;
    globalThis.setInterval = ((_: unknown, ms: number) => real(() => {}, seen.push(ms) * 1000)) as typeof setInterval;
    try {
      for (const dataset of [{ p: '{"interval":40}' }, {}]) attach({ dataset })();
    } finally {
      globalThis.setInterval = real;
    }
    assert.deepEqual(seen, [40, 1000]);
  });

  test("the stylesheets a behaviour's file reaches are linked where it is rendered and nowhere else", () => {
    const sheets = [...(texts["index.html"] ?? "").matchAll(/<link rel="stylesheet" href="\/([^"]+)"/g)].map((match) => texts[match[1] ?? ""] ?? "").join("");
    assert.match(sheets, /\.tick/);
    assert.match(sheets, /\.carousel/);
    assert.doesNotMatch(texts["about/index.html"] ?? "", /stylesheet|<script/);
    assert.match(texts["about/index.html"] ?? "", /<main>object<\/main>/);
  });

  test("a page whose components are all lazy preloads nothing, counts only its entry, and still lists the chunk", () => {
    const html = texts["lazy/index.html"] ?? "";
    assert.doesNotMatch(html, /modulepreload/);
    const entry = /<script type="module">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? "";
    const report = result.report.pages.find(({ url }) => url === "/lazy/");
    assert.equal(report?.scriptBytes, Buffer.byteLength(entry));
    assert.deepEqual(report?.chunks.map((chunk) => chunk.replace(/-[A-Z0-9]{8}/, "")), ["_stato/toggle.js"]);
  });

  test("two builds are byte-identical", async () => {
    assert.ok((await build({ root, workers: 1 })).ok);
    assert.deepEqual(textsOf(join(root, "dist")), texts);
  });
});

describe("a behaviour in a spread", () => {
  const parts = [
    'import type { Children } from "statosphere";',
    'import bar from "./bar.client.ts";',
    'type Given = JSX.IntrinsicElements["div"];',
    "export function Menubar({ render, ...props }: { render?: (props: Given) => Children } & Given) {",
    '  const attributes = { role: "menubar", ...props, use: bar.with({ loop: true }) } as Given;',
    "  return render ? <>{render(attributes)}</> : <div {...attributes} />;",
    "}",
    "export function Bare(props: Given) {",
    "  return <div {...props} />;",
    "}",
    "export function Button({ onClick, ...props }: { onClick?: () => void } & Given) {",
    "  return <div {...props} onClick={onClick} />;",
    "}",
    "export function Pressed(props: Given) {",
    "  let n = $state(0);",
    "  return <main><b>{n}</b><Button {...props} onClick={() => (n += 1)} /></main>;",
    "}",
    "export function Live(props: Given) {",
    "  let n = $state(0);",
    "  return <div {...props}><button onClick={() => (n += 1)}>{n}</button></div>;",
    "}",
    "",
  ].join("\n");
  const bar = 'import "./bar.css";\nexport default (root: HTMLElement, props?: { loop: boolean }) => {\n  root.title = String(props?.loop);\n};\n';
  const imports = 'import bar from "../bar.client.ts";\nimport { Bare, Button, Live, Menubar, Pressed } from "../parts.tsx";\nvoid [bar, Bare, Button, Live, Menubar, Pressed];';
  const built = async (name: string, jsx: string, more: Readonly<Record<string, string>> = {}) => {
    const root = siteOf(name, { "src/bar.client.ts": bar, "src/bar.css": ".bar { color: red; }\n", "src/parts.tsx": parts, "src/pages/index.tsx": page(imports, jsx), ...more });
    const result = await build({ root, workers: 1 });
    return { result, texts: result.ok ? textsOf(join(root, "dist")) : {} };
  };
  const failure = async (name: string, jsx: string): Promise<string> => {
    try {
      const { result } = await built(name, jsx);
      return result.diagnostics.map((d) => `${d.code} ${d.file} ${d.message}`).join("\n");
    } catch (error) {
      return (error as Error).message;
    }
  };

  test("starts on the element that is rendered, whoever renders it, and the last one written wins", async () => {
    const jsx = [
      "<Menubar />",
      "<Menubar render={(props) => <nav {...props} />} />",
      "<Menubar render={(props) => <p {...props}>x</p>} />",
      "<i use={bar.with({ loop: false })} {...{ use: bar }}>x</i>",
      "<b {...{ use: bar.with({ loop: false }) }} use={bar}>x</b>",
      '<s use={bar} load="idle" {...{ id: "s" }}>x</s>',
      '<em use={bar} load="idle" {...{ id: "em" }} />',
      "<u use={bar} {...{ use: undefined }}>x</u>",
      '<q use={bar} load="idle" {...{ id: "q" }} class="c" title="t">x</q>',
      '<a {...{ use: bar }} href="/about/" />',
    ].join("");
    const { result, texts } = await built("spread-use", jsx, { "src/pages/about.tsx": page(imports, "<Bare id=\"a\" />") });
    assert.deepEqual(result.diagnostics, []);
    const html = (texts["index.html"] ?? "").replace(/data-c="[a-z]{4,5}"/g, "data-c");
    const props = 'data-c data-p="{&quot;loop&quot;:true}"';
    assert.equal(
      /<main>(.*)<\/main>/s.exec(html)?.[1],
      `<div role="menubar" ${props}></div><nav role="menubar" ${props}></nav><p role="menubar" ${props}>x</p><i data-c>x</i><b data-c>x</b><s id="s" data-c data-l="idle">x</s><em id="em" data-c data-l="idle"></em><u>x</u><q id="q" class="c" title="t" data-c data-l="idle">x</q><a href="/about/" data-c></a>`,
    );
    assert.match(html, /<link rel="stylesheet"/);
    assert.match(html, /<script type="module">/);
    assert.match(texts["about/index.html"] ?? "", /<main><div id="a"><\/div><\/main>/);
    assert.doesNotMatch(texts["about/index.html"] ?? "", /<script|stylesheet/);
  });

  test("stands beside a live component on its root, with names of its own", async () => {
    const jsx = '<Live {...{ use: bar }} /><Pressed {...{ use: bar.with({ loop: true }) }} />';
    const { result, texts } = await built("spread-use-root", jsx);
    assert.deepEqual(result.diagnostics, []);
    const [, main = ""] = /<main>(.*)<\/main>/s.exec(texts["index.html"] ?? "") ?? [];
    assert.match(main, /^<div data-u="([a-z]{4,5})" data-c="[a-z]{4,5}">/);
    assert.match(main, /<div data-u="([a-z]{4,5})" data-p-\1="\{&quot;loop&quot;:true\}" data-c="[a-z]{4,5}" data-o="[^"]+">/);
  });

  test("is the only one on the root of a component that is given no handler, which starts no script", async () => {
    const { result, texts } = await built("spread-use-given", "<Button {...{ use: bar }} />");
    assert.deepEqual(result.diagnostics, []);
    assert.match(texts["index.html"] ?? "", /<main><div data-c="[a-z]{4,5}"><\/div><\/main>/);
    assert.doesNotMatch(texts["index.html"] ?? "", /data-u/);
  });

  test("must be a behaviour, and its props JSON", async () => {
    assert.match(await failure("spread-use-value", '<p {...{ use: "bar" }} />'), /src\/pages\/index\.tsx:\d+:\d+: The value of `use` is string, not a behaviour\./);
    assert.match(await failure("spread-use-props", "<p {...{ use: bar.with({ loop: undefined as never, n: Number.NaN } as never) }} />"), /^SS2020 src\/pages\/index\.tsx/);
  });

  test("takes the `load` of the element, which is SS1210 where no behaviour arrives", async () => {
    const jsx = '<p {...{ use: bar }} load="idle" /><b load="visible" {...{ use: bar }}>x</b><i load={undefined} {...{ id: "i" }}>x</i>';
    const { result, texts } = await built("spread-use-own-load", jsx);
    assert.deepEqual(result.diagnostics, []);
    assert.match((texts["index.html"] ?? "").replace(/data-c="[a-z]{4,5}"/g, "data-c"), /<main><p data-c data-l="idle"><\/p><b data-c data-l="visible">x<\/b><i id="i">x<\/i><\/main>/);
    for (const [name, none] of [["none", '<p load="idle" {...{ id: "x" }} />'], ["removed", '<p use={bar} load="idle" {...{ use: undefined }}>x</p>']] as const) {
      assert.match(await failure(`spread-load-${name}`, none), /^SS1210 src\/pages\/index\.tsx `load` is on the element `<p>`, and the spread beside it brought no `use` to this page/);
    }
  });

  test("a `load` in the spread is still refused", async () => {
    assert.match(await failure("spread-use-load", '<p {...{ use: bar, load: "idle" }} />'), /holds the attribute `load`\. It is read by the compiler/);
  });
});

describe("a live component that returns the element of a behaviour", () => {
  const parts = [
    'import note from "./note.client.ts";',
    'type Load = JSX.IntrinsicElements["p"]["load"];',
    "function Holder({ id, when, children }: { id: string; when?: Load; children?: unknown }) {",
    "  return <p id={id} use={note.with({ id })} load={when}>{children}</p>;",
    "}",
    "export function Outer({ id, when }: { id: string; when?: Load }) {",
    "  let n = $state(id.length);",
    "  return <Holder id={id} when={when}><button onClick={() => (n += 1)}>{n}</button></Holder>;",
    "}",
    "export function Around({ id }: { id: string }) {",
    "  let n = $state(0);",
    "  $effect(() => { document.title = String(n); });",
    "  return <Outer id={id} />;",
    "}",
    "",
  ].join("\n");
  const note = "export default (root: HTMLElement, { id }: { id: string }) => {\n  root.title = id;\n};\n";

  test("gives the behaviour other names, at any depth, and each its own load", async () => {
    const root = siteOf("use-returned", { "src/note.client.ts": note, "src/parts.tsx": parts, "src/pages/index.tsx": page('import { Around, Outer } from "../parts.tsx";', '<Outer id="a" when="idle" load="visible" /><Outer id="b" when={{ media: "(min-width: 1px)" }} /><Around id="c" />') });
    const result = await build({ root, workers: 1 });
    assert.deepEqual(result.diagnostics, []);
    const html = textsOf(join(root, "dist"))["index.html"] ?? "";
    const [, note1 = ""] = /data-u="([a-z]{4,5})"/.exec(html) ?? [];
    const tags = [...html.matchAll(/<p [^>]*>/g)].map(([tag]) => tag.replaceAll(note1, "N").replace(/data-c="[a-z]{4,5}"/, "data-c").replace(/data-b="[a-z]{4,5}"/, "data-b").replace(/data-p-[a-z]{4,5}=/, "data-p-B="));
    assert.deepEqual(tags, [
      '<p id="a" data-u="N" data-p-N="{&quot;id&quot;:&quot;a&quot;}" data-l-N="idle" data-c data-p="[1]" data-l="visible">',
      '<p id="b" data-u="N" data-p-N="{&quot;id&quot;:&quot;b&quot;}" data-l-N="media:(min-width: 1px)" data-c data-p="[1]">',
      '<p id="c" data-u="N" data-p-N="{&quot;id&quot;:&quot;c&quot;}" data-p-B="[1]" data-c data-b>',
    ]);
  });
});

describe("what a build refuses in use and load", () => {
  const spin = "export const speed = 2;\nexport default (root: HTMLElement, props?: { n: number }) => {\n  root.title = String(props?.n);\n};\n";
  const failure = async (name: string, imports: string, jsx: string): Promise<string> => {
    const root = siteOf(name, { "src/spin.client.ts": spin, "src/pages/index.tsx": page(imports, jsx) });
    try {
      const { diagnostics } = await build({ root, workers: 1 });
      return diagnostics.map((d) => `${d.code} ${d.file}`).join("\n");
    } catch (error) {
      return (error as Error).message;
    }
  };

  test("a named import from a .client.ts file", async () => {
    assert.match(await failure("behaviour-named", 'import { speed } from "../spin.client.ts";', "{speed}"), /No matching export in "[^"]*spin\.client\.ts" for import "speed"/);
  });

  test("a use value that is no behaviour, naming the usage", async () => {
    assert.match(await failure("behaviour-value", "const spin = (() => {}) as (root: never) => void;", "<p use={spin} />"), /src\/pages\/index\.tsx:3:19: The value of `use` is function, not a behaviour\./);
  });

  test("a load value that is no strategy, naming the usage", async () => {
    assert.match(
      await failure("behaviour-load", 'import spin from "../spin.client.ts";\nconst when = "later" as "idle";', "<p use={spin} load={when} />"),
      /src\/pages\/index\.tsx:4:30: The value of `load` is "later", which is not a load strategy\./,
    );
  });

  const first = (use: string, given: string): string => `import spin from "../spin.client.ts";\nfunction Leaf({ n }: { n: number }) {\n  let first = $state(n);\n  return <div title={String(n)}><p use={spin.with({ n: ${given} })}>x</p></div>;\n}\nfunction App() {\n  let n = $state(3);\n  return <section onClick={() => (n += 1)}>${use}</section>;\n}`;

  test("a field of a context, where no provider changes it once it has given it", async () => {
    const field = (given: string, more = ""): string => `import spin from "../spin.client.ts";
const Shared = $context<{ n: number }>();
function Give({ n }: { n: number }) {
  let first = $state(n);
  return <Shared.Provider value={{ n: ${given} }}><div><Leaf /></div></Shared.Provider>;
}
function Leaf() { const { n } = $use(Shared); return <p use={spin.with({ n })}>x</p>; }
function App() {
  let n = $state(1);
  return <div><button type="button" onClick={() => (n += 1)}>more</button>{n > 3 && <Give n={n} />}${more}</div>;
}`;
    assert.equal(await failure("behaviour-field-first", field("first"), "<App />"), "");
    assert.equal(await failure("behaviour-field-follows", field("n"), "<App />"), "SS1900 src/pages/index.tsx");
    assert.equal(await failure("behaviour-field-other", field("first", "<Shared.Provider value={{ n }}><p><Leaf /></p></Shared.Provider>"), "<App />"), "SS1900 src/pages/index.tsx");
  });

  test("a prop that follows state, where the first value of it is one of the build", async () => {
    assert.equal(await failure("behaviour-follows", first("<Leaf n={n} />", "n"), "<App />"), "SS1900 src/pages/index.tsx");
    assert.equal(await failure("behaviour-first", first("<Leaf n={n} />", "first"), "<App />"), "");
    assert.equal(await failure("behaviour-late", first("{n > 3 && <Leaf n={n} />}", "first"), "<App />"), "");
  });

  test("a first value that comes with a side of the page", async () => {
    const late = (given: string): string => first("{n > 3 && <Leaf n={n} />}", given);
    assert.equal(await failure("behaviour-late-type", late("new Date(first)"), "<App />"), "SS1131 src/pages/index.tsx");
    assert.equal(await failure("behaviour-late-any", late("first as any"), "<App />"), "SS1131 src/pages/index.tsx");
    assert.equal(await failure("behaviour-late-choice", late("first").replace("use={spin.with({ n: first })}", "use={first > 4 ? spin.with({ n: first }) : undefined}"), "<App />"), "SS1900 src/pages/index.tsx");
    assert.equal(await failure("behaviour-late-state", late("first + n"), "<App />"), "SS1900 src/pages/index.tsx");
  });

  test("props JSON cannot hold", async () => {
    assert.equal(await failure("behaviour-props", 'import spin from "../spin.client.ts";', "<p use={spin.with({ n: Number.NaN })} />"), "SS2020 src/pages/index.tsx");
  });
});
