import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { after, describe, test } from "node:test";
import { pathToFileURL } from "node:url";
import { pageEntry } from "../src/build/entry.ts";
import { finalisePage } from "../src/build/finalise.ts";
import { inlineHashes } from "../src/build/hash.ts";
import type { SiteInfo } from "../src/build/protocol.ts";
import { behaviourOf } from "../src/compiler/analyse/ids.ts";
import type { ModuleModel } from "../src/compiler/analyse/model.ts";
import { behaviourStub, isBehaviour } from "../src/compiler/plugin.ts";
import { createSplice } from "../src/compiler/splice.ts";
import { defaults } from "../src/config/defaults.ts";
import type * as Render from "../src/render/index.ts";
import { openEmitter } from "./helpers/emit.ts";
import { repoRoot, writeSite } from "./helpers/site.ts";

const update = process.env.UPDATE_FIXTURES === "1";
const fixturesRoot = join(repoRoot, "fixtures");

const folders = readdirSync(fixturesRoot)
  .filter((name) => name !== "diagnostics" && statSync(join(fixturesRoot, name)).isDirectory())
  .sort();

const expectedFiles = new Set(["server.ts", "client.ts", "parts.ts", "layout.server.ts"]);
const helpersOf = (name: string): string[] =>
  readdirSync(join(fixturesRoot, name)).filter((file) => file.endsWith(".ts") && !expectedFiles.has(file)).sort();

const helperOf = (name: string, file: string): string =>
  isBehaviour(file) ? behaviourStub(behaviourOf({ file, root: "/", srcDir: "/" }).id, file) : (sources[`${name}/${file}`] as string).includes("$store") ? emitter.emit(`${name}/${file}`, { file }).server.code : (sources[`${name}/${file}`] as string);

const sources: Record<string, string> = {};
for (const name of folders) {
  for (const file of ["input.tsx", "layout.tsx", ...helpersOf(name)]) {
    const path = join(fixturesRoot, name, file);
    if (existsSync(path)) sources[`${name}/${file}`] = readFileSync(path, "utf8");
  }
}

const emitter = openEmitter("fixtures-parse", {
  ...sources,
  "unit/css.tsx": [
    'import "./box.css";',
    "",
    "export function Box() {",
    "  return <div />;",
    "}",
    "",
    "export const Tag = () => <b />;",
    "",
  ].join("\n"),
  "unit/no-css.tsx": 'import { tone } from "./tone.ts";\n\nexport const Chip = () => <i class={tone} />;\n',
  "unit/head-open.tsx": [
    "export default function Root() {",
    "  return (",
    "    <html>",
    "      <head>",
    "        <title>Plain</title>",
    "      </head>",
    "      <body />",
    "    </html>",
    "  );",
    "}",
    "",
  ].join("\n"),
  "unit/no-head.tsx": "export default function Root() {\n  return <html><body /></html>;\n}\n",
  "unit/key.tsx": "function Item({ name }: { name: string }) {\n  return <li>{name}</li>;\n}\n\nexport function List() {\n  return <ul><li key=\"a\">A</li><Item key=\"b\" name=\"B\" /></ul>;\n}\n",
  "unit/textarea-both.tsx": "export function Note() {\n  return <textarea value=\"a\">b</textarea>;\n}\n",
  "unit/ref.tsx": "export function Box() {\n  return <div ref={undefined} />;\n}\n",
  "unit/references.tsx": [
    "function Note({ text }: { text: string }) {",
    "  return <p title=\"&copy; &bogus;\">{text} &copy;</p>;",
    "}",
    "",
    "export default function Page() {",
    '  return <Note text="&copy; 2026 &hearts; &#169; &#xA9; &bogus; &amp;" />;',
    "}",
    "",
  ].join("\n"),
  "unit/outside-component.tsx": "function Note() {\n  return <p />;\n}\n\nexport const note = <Note />;\n",
  "unit/outside-id.tsx": "export const id = $id();\n",
  "unit/outside-url.tsx": "function link() {\n  return <a href=\"/\">Home</a>;\n}\n\nexport default function Page() {\n  return <nav>{link()}</nav>;\n}\n",
  "unit/outside-style.tsx": [
    'const css = <style>{"p > a { color: red }"}</style>;',
    "",
    "export default function Page() {",
    "  return <main>{css}</main>;",
    "}",
    "",
  ].join("\n"),
  "unit/outside-empty-style.tsx": [
    "const css = <style></style>;",
    "",
    "export default function Page() {",
    "  return <main>{css}</main>;",
    "}",
    "",
  ].join("\n"),
  "unit/outside-head.tsx":
    'import { Head } from "statosphere";\n\nexport const head = <Head><title>T</title></Head>;\n',
  "unit/outside-test.tsx": [
    'import { render } from "statosphere/test";',
    "function Note({ n }: { n: number }) {",
    "  return <p>{n}</p>;",
    "}",
    "export const one = () => render(<Note n={1} />);",
    "export const two = async () => render(<Note n={await Promise.resolve(2)} />);",
    "",
  ].join("\n"),
  "unit/outside-plain.tsx": [
    "const plain = <p class=\"x\">{1}</p>;",
    "",
    "export default function Page() {",
    '  const items = ["/a/"];',
    "  return <ul>{plain}{items.map((href) => <li><a href={href}>A</a></li>)}</ul>;",
    "}",
    "",
  ].join("\n"),
  "unit/rest.tsx": "export function List(...items: unknown[]) {\n  return <p>{items.length}</p>;\n}\n",
  "unit/url-case.tsx": [
    "export function Links({ u }: { u: string }) {",
    '  return <p><a HREF={u}>A</a><img Src="/a.png" /><form ACTION={u} /><svg><use xlink:href={u} /></svg></p>;',
    "}",
    "",
  ].join("\n"),
  "unit/url-outside.tsx": 'export const link = <a HREF="/">A</a>;\n',
  "unit/xlink-outside.tsx": 'export const use = <use xlink:href="#i" />;\n',
  "unit/and-return.tsx": [
    'import { Card } from "./card.tsx";',
    "",
    "export function Maybe({ ok }: { ok: boolean }) {",
    "  return ok && <main><Card /></main>;",
    "}",
    "",
  ].join("\n"),
  "unit/variable-return.tsx": [
    'import { Card } from "./card.tsx";',
    "",
    "export function Wrapped() {",
    "  const body = <main><Card /></main>;",
    "  return body;",
    "}",
    "",
  ].join("\n"),
  "unit/map-return.tsx": [
    "export function List({ items }: { items: string[] }) {",
    '  return items.map((item) => <li><a href={item}>{item}</a></li>);',
    "}",
    "",
  ].join("\n"),
  "unit/review-shorthand.tsx": [
    "export function Box({ step }: { step: number }) {",
    "  let n = $state(0);",
    "  const d = $derived(n + 1);",
    "  return <button onClick={() => console.log({ step, n, d })}>{n}</button>;",
    "}",
    "",
  ].join("\n"),
  "unit/review-loop-derived.tsx": [
    "export function Box({ rows, step }: { rows: number[]; step: number }) {",
    "  let count = $state(0);",
    "  const big = $derived(count > step);",
    "  return <ul onClick={() => (count += 1)}>{rows.map((step) => <li hidden={big && step > 0}>x</li>)}</ul>;",
    "}",
    "",
  ].join("\n"),
  "unit/review-non-null.tsx": [
    "export function Box() {",
    "  let n = $state(0);",
    "  return <button onClick={() => { n! += 1; }}>{n}</button>;",
    "}",
    "",
  ].join("\n"),
  "unit/base.ts": "export interface Shape {}\n\nexport class Base {\n  save() {\n    return 1;\n  }\n}\n",
  "unit/review-extends.tsx": [
    'import { Base } from "./base.ts";',
    'import type { Shape } from "./base.ts";',
    "",
    "interface Saved extends Shape {}",
    "class Store extends Base implements Saved {}",
    "",
    "export function Box() {",
    "  let n = $state(0);",
    "  return <button onClick={() => (n = new Store().save())}>{n}</button>;",
    "}",
    "",
  ].join("\n"),
  "unit/review-extends-node.tsx": [
    'import { EventEmitter } from "node:events";',
    "",
    "class Bus extends EventEmitter {}",
    "",
    "export function Box() {",
    "  let n = $state(0);",
    "  return <button onClick={() => (n = new Bus().listenerCount(\"x\"))}>{n}</button>;",
    "}",
    "",
  ].join("\n"),
  "unit/review-this-root.tsx": [
    "export function Box() {",
    "  let n = $state(0);",
    '  return <button onClick={function () { this.classList.toggle("on"); n += 1; }}>{n}</button>;',
    "}",
    "",
  ].join("\n"),
  "unit/review-this-direct.tsx": [
    "export function Box() {",
    "  let n = $state(0);",
    '  return <div><button onClick={async function () { this.classList.toggle("on"); n += 1; }}>+</button><output>{n}</output></div>;',
    "}",
    "",
  ].join("\n"),
  "unit/review-this-loop.tsx": [
    "export function Box({ items }: { items: string[] }) {",
    "  let n = $state(0);",
    '  return <div><ul>{items.map((item) => <li onClick={function () { this.classList.toggle("on"); n += 1; }}>{item}</li>)}</ul><output>{n}</output></div>;',
    "}",
    "",
  ].join("\n"),
  "unit/review-this-arrow.tsx": [
    "export function Box() {",
    "  let n = $state(0);",
    "  return <div><button onClick={async () => { n += 1; }}>+</button><output>{n}</output></div>;",
    "}",
    "",
  ].join("\n"),
  "unit/review-this-group.tsx": [
    "export function Box() {",
    "  let n = $state(0);",
    '  return <div><button onClick={function () { this.classList.toggle("on"); n += 1; }}><b>+</b></button><button onClick={() => (n -= 1)}>-</button><output>{n}</output></div>;',
    "}",
    "",
  ].join("\n"),
  "unit/review-this-comment.tsx": [
    "export function Box() {",
    "  let n = $state(0);",
    '  return <div><button onClick={async /* c */ function () { this.classList.toggle("on"); n += 1; }}>+</button><output>{n}</output></div>;',
    "}",
    "",
  ].join("\n"),
  "unit/review-this-plain.tsx": [
    "export function Box() {",
    '  return <button onClick={function () { this.classList.toggle("on"); }}>x</button>;',
    "}",
    "",
  ].join("\n"),
  "unit/tag-outside.tsx": 'const Tag = "p";\nexport const note = <Tag>x</Tag>;\n',
  "unit/tag-rules.tsx": [
    'export function Box({ as: Line, by: Block }: { as: "br" | "hr"; by: "p" | "div" }) {',
    "  return <Block className=\"x\"><Line>x</Line></Block>;",
    "}",
    "",
  ].join("\n"),
  "unit/tag-layout.tsx": [
    'import { Head } from "statosphere";',
    'const Top = "head";',
    'const Meta = "meta";',
    'const Title = "title";',
    'const Css = "style";',
    'const Pic = "img";',
    "export default function Root() {",
    "  return (",
    "    <html>",
    '      <Top><Meta charset="utf-8" /><Css>{"p > a {}"}</Css></Top>',
    '      <body><Head><Title>T</Title></Head><Pic src="data:image/png;base64,AA" /></body>',
    "    </html>",
    "  );",
    "}",
    "",
  ].join("\n"),
  "unit/not-component.tsx": [
    "export function Helper() {",
    "  return 1;",
    "}",
    "",
    "export function lower() {",
    "  return <p />;",
    "}",
    "",
  ].join("\n"),
});
after(() => emitter.close());

const site: SiteInfo = { site: "https://example.com", base: "/", urls: "directory", assetsDir: "_stato", routes: [] };

function expectFile(path: string, actual: string): void {
  if (update) {
    writeFileSync(path, actual);
    return;
  }
  assert.equal(actual, readFileSync(path, "utf8"), path);
}

type Component = (props: unknown, ctx: Render.RenderContext) => unknown;

async function importDefault(path: string): Promise<Component> {
  return ((await import(pathToFileURL(path).href)) as { default: Component }).default;
}

function withLookups(client: string): string {
  return client.split(/(?=export function)/).map((code) => {
    const id = /const \$(?:one|q) = \(\$n\) => \$(?:root|row)\.querySelector\("\[data-r=([a-z]+)" \+ \$n \+ "\]"\);/.exec(code)?.[1];
    const event = /const \$in = \(\$n\) => \$ev\.target\.closest\("\[data-r=([a-z]+)"/.exec(code)?.[1];
    return code.replace(/\$in\((\d+)\)/g, (_whole, marker: string) => `$ev.target.closest("[data-r=${event}${marker}]")`).replace(/\$(?:one|q)\((\d+)\)/g, (_whole, marker: string) => `$root.querySelector("[data-r=${id}${marker}]")`);
  }).join("");
}

function unmatchedMarkers(html: string, code: string): string[] {
  const client = withLookups(code);
  const wrappers = new Set([...html.matchAll(/<span data-r="([^"]+)">/g)].map((match) => match[1]));
  return [...html.matchAll(/ data-r="([^"]+)"/g)]
    .map((match) => match[1] as string)
    .filter((marker) => !wrappers.has(marker) && !new RegExp(`[",]\\[data-[rt]=${marker}\\][",]`).test(client));
}

function slotDisagreements(model: ModuleModel, server: string, client: string): string[] {
  const found: string[] = [];
  for (const component of model.components.filter((c) => c.live)) {
    const instance = component.captures.filter((c) => c.scope === "instance").sort((a, b) => a.slot - b.slot);
    const call = new RegExp(`\\$[cq]\\(\\$ctx, "${component.id}", \\$file, \\[[\\s\\S]*?\\], \\[([0-9, ]*)\\], \\$load(?:, \\$data)?(?:, "[^"]*")?${component.island === "late" ? '(?:, \\$own|, "")?, \\$data' : "(?:, \\$own)?"}\\)`).exec(server);
    const written = call?.[1] === undefined || call[1] === "" ? [] : call[1].split(", ").map(Number);
    if (written.join() !== instance.map((c) => c.offset).join()) found.push(`${component.name}: $c writes offsets [${written}]`);
    const read = new RegExp(`export function \\$${component.name.replaceAll("$", "\\$")}\\(\\$root(?:, \\$link = \\$root)?\\) \\{\\n(?:  const \\$core = \\{\\};\\n)?  const \\[(.*)\\] = JSON\\.parse\\((.*)\\);`).exec(client);
    const locals = read?.[1] === undefined ? 0 : read[1].split(", ").length;
    const slots = instance.length + component.projections.length;
    if (locals !== slots) found.push(`${component.name}: client.ts reads ${locals} of ${slots} instance slots`);
    if (slots > 0 && read?.[2]?.includes("[data-d]") !== (component.island === "auto" || component.island === "always")) found.push(`${component.name}: client.ts looks for an island where server.ts writes none, or the reverse`);
    const perElement = component.elements
      .map((element) => component.captures.filter((c) => c.scope === "iteration" && c.element === element.marker).sort((a, b) => a.slot - b.slot))
      .filter((captures) => captures.length > 0);
    const vOffsets = [...server.matchAll(/\$v\(\$ctx, "[snj]", \$file, \[[\s\S]*?\], \[([0-9, ]*)\]\)/g)].map((m) => m[1]);
    for (const captures of perElement) {
      if (!vOffsets.includes(captures.map((c) => c.offset).join(", "))) found.push(`${component.name}: no $v writes the slots at ${captures[0]?.offset}`);
    }
    const arities = perElement.filter((captures) => captures.length > 1 || captures[0]?.shape !== "string" && captures[0]?.shape !== "number").map((c) => c.length);
    const own = client.split(/(?=^export )/m).filter((code) => code.startsWith(`export function $${component.name}(`)).join("");
    for (const match of own.matchAll(/const \[(.*)\] = JSON\.parse\(\$\w+\.dataset\.v\);/g)) {
      const arity = (match[1] ?? "").split(", ").length;
      if (!arities.includes(arity)) found.push(`${component.name}: client.ts reads ${arity} data-v slots where no element writes that many`);
    }
  }
  return found;
}

describe("feature fixtures", () => {
  for (const name of folders) {
    test(name, async () => {
      const folder = join(fixturesRoot, name);
      const page = emitter.emit(`${name}/input.tsx`, { file: "input.tsx" });
      assert.deepEqual(page.diagnostics, []);
      expectFile(join(folder, "server.ts"), page.server.code);
      const clientPath = join(folder, "client.ts");
      if (page.client === undefined) {
        assert.ok(!existsSync(clientPath), `${clientPath} exists, but input.tsx has no live component`);
      } else {
        assert.ok(update || existsSync(clientPath), `${clientPath} is missing, but input.tsx has a live component`);
        expectFile(clientPath, page.client.code);
        assert.deepEqual(slotDisagreements(page.model as ModuleModel, page.server.code, page.client.code), [], "capture slots agree between server.ts and client.ts");
      }
      const parts = [...new Set((page.model as ModuleModel).components.flatMap(({ lists }) => lists).flatMap((list) => list.parts).filter(({ file }) => file === "input.tsx").map((part) => part.name))];
      if (parts.length > 0) {
        const emitted = parts.map((part) => emitter.part(`${name}/input.tsx`, part));
        assert.deepEqual(emitted.flatMap(({ diagnostics }) => diagnostics), []);
        expectFile(join(folder, "parts.ts"), emitted.map(({ code }) => code).join("\n"));
      }
      const hasLayout = `${name}/layout.tsx` in sources;
      const layout = hasLayout
        ? emitter.emit(`${name}/layout.tsx`, { file: "layout.tsx", rootLayout: true })
        : undefined;
      if (layout !== undefined) {
        assert.deepEqual(layout.diagnostics, []);
        expectFile(join(folder, "layout.server.ts"), layout.server.code);
      }

      const root = writeSite(`fixture-${name}`, {
        "server.ts": page.server.code,
        ...(layout === undefined ? {} : { "layout.server.ts": layout.server.code }),
        ...Object.fromEntries(helpersOf(name).map((file) => [file, helperOf(name, file)])),
      });
      const render = (await import(pathToFileURL(join(repoRoot, "dist", "render", "index.js")).href)) as typeof Render;
      const ctx = render.createContext(site);
      const url = new URL("https://example.com/");
      let result = render.$k(await importDefault(join(root, "server.ts")), { params: {}, props: undefined, url });
      if (layout !== undefined) {
        const Layout = await importDefault(join(root, "layout.server.ts"));
        result = render.$k(Layout, { children: new render.Html(result), params: {}, url });
      }
      const done = render.finish(ctx, await render.write(result, ctx));
      let html = done.html;
      if (layout !== undefined) {
        const finished = finalisePage(done.html, { ...done.usage, inline: inlineHashes(done.inline) }, {
          stylesheets: [],
          layout: "layout.tsx",
          file: "input.tsx",
          expectedLayout: "layout.tsx",
          preloads: [],
          entry: undefined,
        });
        assert.ok(finished.ok, "the page is finalised");
        html = finished.html;
      }
      expectFile(join(folder, "page.html"), `${html}\n`);
      const entryPath = join(folder, "entry.js");
      if (existsSync(entryPath)) {
        const chunks = new Map(done.usage.components.map(({ id }) => [id, `/_stato/${id}.js`]));
        expectFile(entryPath, `${pageEntry(done.usage.components, chunks, defaults().load, { branches: done.usage.branches, shared: done.usage.shared })}\n`);
      }
      assert.deepEqual(unmatchedMarkers(html, page.client?.code ?? ""), [], "every data-r of page.html, or its template, is looked up in client.ts");
    });
  }
});

describe("splice", () => {
  test("records each copied range with its output offset", () => {
    const splice = createSplice("abcdefgh");
    splice.insert("<<");
    splice.copy(1, 3);
    splice.insert("-");
    splice.copy(4, 4);
    splice.copy(5, 8);
    assert.deepEqual(splice.finish(), {
      text: "<<bc-fgh",
      ranges: [
        { sourceStart: 1, sourceEnd: 3, outputStart: 2 },
        { sourceStart: 5, sourceEnd: 8, outputStart: 5 },
      ],
    });
  });

  test("records inserted text attributed to a source offset as an empty range", () => {
    const splice = createSplice("abc");
    splice.copy(0, 1);
    splice.insert("xyz", 2);
    assert.deepEqual(splice.finish().ranges, [
      { sourceStart: 0, sourceEnd: 1, outputStart: 0 },
      { sourceStart: 2, sourceEnd: 2, outputStart: 1 },
    ]);
  });

  test("refuses a range outside the source", () => {
    const splice = createSplice("abc");
    assert.throws(() => splice.copy(2, 4));
    assert.throws(() => splice.copy(2, 1));
  });
});

describe("JSX types", () => {
  const authorConfig = JSON.stringify({
    compilerOptions: {
      jsx: "preserve",
      jsxImportSource: "statosphere",
      types: ["statosphere"],
      module: "esnext",
      moduleResolution: "bundler",
      strict: true,
    },
    include: ["src"],
  });

  const typeCheck = (name: string, files: Readonly<Record<string, string>>): string[] => {
    const root = writeSite(name, { "tsconfig.json": authorConfig, ...files });
    const tsc = join(repoRoot, "node_modules", "typescript", "bin", "tsc");
    const run = spawnSync(process.execPath, [tsc, "-p", join(root, "tsconfig.json"), "--noEmit", "--pretty", "false"], {
      cwd: root,
      encoding: "utf8",
    });
    const errors: string[] = [];
    for (const line of `${run.stdout}${run.stderr}`.split(/\r?\n/)) {
      if (line.trim() === "") continue;
      if (/^\s/.test(line) && errors.length > 0) errors[errors.length - 1] += `\n${line.trim()}`;
      else errors.push(line.replaceAll("\\", "/"));
    }
    return errors;
  };

  const behaviours = {
    "src/spin.client.ts": "export default (root: HTMLElement, props: { ms: number; label?: string }) => {\n  root.title = props.label ?? String(props.ms);\n  return () => root.remove();\n};\n",
    "src/plain.client.ts": "export default (root: HTMLElement) => {\n  root.hidden = false;\n};\n",
  };
  const using = (jsx: string): string =>
    `import plain from "./plain.client.js";\nimport spin from "./spin.client.js";\n\nfunction Card({ title }: { title: string }) {\n  return <p>{title}</p>;\n}\n\nexport default function Page() {\n  void plain, spin, Card;\n  return ${jsx};\n}\n`;

  test("use takes a behaviour or the result of with, whose argument is the behaviour's second parameter", () => {
    assert.deepEqual(
      typeCheck("jsx-types-behaviour", {
        ...behaviours,
        "src/page.tsx": using('<p use={plain}><b use={spin.with({ ms: 1 })} load="visible" /><i use={spin.with({ ms: 1, label: "x" })} load={{ media: "print" }} /><Card title="a" load="visible" /><Card title="b" load={{ media: "print" }} /></p>'),
      }),
      [],
    );
  });

  for (const [name, jsx, code] of [
    ["a prop of the wrong type", '<p use={spin.with({ ms: "1" })} />', "TS2322"],
    ["a missing prop", "<p use={spin.with({})} />", "TS2741"],
    ["a prop the behaviour does not take", "<p use={spin.with({ ms: 1, mss: 2 })} />", "TS2353"],
    ["a with on a function that is no behaviour", "<p use={((a: string, b: number, c: number) => a + b + c).with(1)} />", "TS2684"],
    ["a use that is no behaviour", '<p use="spin" />', "TS2322"],
    ["a load that is no strategy on a component", '<Card title="a" load="lazy" />', "TS2322"],
    ["a load that is no strategy", '<p use={plain} load="lazy" />', "TS2322"],
  ] as const) {
    test(`${name} is a type error`, () => {
      const errors = typeCheck("jsx-types-behaviour", { ...behaviours, "src/page.tsx": using(jsx) });
      assert.equal(errors.length, 1, errors.join("\n"));
      assert.match(errors[0] ?? "", new RegExp(`^src/page\\.tsx.*${code}`));
    });
  }

  test("an author's file type-checks with HTML attribute names, aria-*, data-*, the runes and every child SPEC 7.4 allows", () => {
    const errors = typeCheck("jsx-types-pass", {
      "src/page.tsx": [
        'import { type Children, Head } from "statosphere";',
        "",
        "function Card({ children }: { children?: Children }) {",
        '  return <section class={["card", false && "off", { wide: true }]}>{children}</section>;',
        "}",
        "",
        "async function Late({ text }: { text: string }) {",
        "  await Promise.resolve();",
        "  return <p>{text}</p>;",
        "}",
        "",
        "export default function Page() {",
        "  const id = $id();",
        "  return (",
        "    <html lang=\"en\">",
        "      <head>",
        '        <meta charset="utf-8" />',
        '        <meta http-equiv="refresh" content="5" />',
        "        <Head>",
        "          <title>Types</title>",
        "        </Head>",
        "      </head>",
        '      <body style={{ "--progress": 0.5, color: "red" }}>',
        '        <label for={id} aria-label="Name" data-note="x">Name</label>',
        "        <input id={id} tabindex={0} maxlength={20} disabled={false} hidden={null} />",
        '        <video playsinline muted src="/a.mp4" />',
        "        <Card>Text, {1}, {true}, {null}, {undefined}, {[<b>a</b>, \"b\"]}, {Promise.resolve(\"c\")}</Card>",
        "        <Card>",
        '          <Late text="later" />',
        "        </Card>",
        "        <>",
        '          <svg viewBox="0 0 10 10" />',
        "        </>",
        "      </body>",
        "    </html>",
        "  );",
        "}",
        "",
      ].join("\n"),
      "src/runes.tsx": [
        "export const Site = $context<{ locale: string }>();",
        'export const cart = $store({ items: [] as string[] }, { persist: "local", key: "cart", reflect: { items: "data-items" } });',
        "",
        "export function Counter() {",
        "  let count = $state(0);",
        "  const double = $derived(count * 2);",
        "  const box = $ref<HTMLDivElement>();",
        "  const rows = $ref.all<HTMLLIElement>();",
        "  const { locale } = $use(Site);",
        '  const products = $resource(({ signal }) => fetch("/api", { signal }).then((r) => r.json() as Promise<string[]>), { initial: [] });',
        "  $effect(() => {",
        "    box.hidden = $dev && double > 2;",
        "  });",
        "  $client(async () => {",
        "    rows.length;",
        "  });",
        "  return (",
        "    <div ref={box} lang={locale} aria-busy={products.loading}>",
        "      <button onClick={() => (count += 1)}>{count}</button>",
        "      <button onClick={products.refresh}>{products.value.length}</button>",
        "      <ul>{cart.items.map((item) => <li key={item} ref={rows}>{item}</li>)}</ul>",
        "    </div>",
        "  );",
        "}",
        "",
        "export function Root() {",
        '  return <Site.Provider value={{ locale: "en" }}><Counter /></Site.Provider>;',
        "}",
        "",
      ].join("\n"),
    });
    assert.deepEqual(errors, []);
  });

  test("attributes and events that TypeScript's DOM library does not know yet are known", () => {
    const errors = typeCheck("jsx-types-recent", {
      "src/page.tsx": `export const page = () => (
  <main headingoffset={1} headingreset exportparts="a" containertiming="x" elementtiming="y" virtualkeyboardpolicy="manual" is="my-main">
    <button interestfor="tip" command="request-close" commandfor="box" popovertarget="tip">x</button>
    <a href="/" interestfor="tip">x</a>
    <div id="tip" popover="hint" onInterest={(e) => e.source?.id} onLoseInterest={(e: InterestEvent) => e.source} onContentVisibilityAutoStateChange={(e) => e.skipped} onScrollSnapChange={(e) => e.type} />
    <dialog id="box" closedby="any" onInterestCapture={(e) => e.currentTarget.returnValue} />
    <input type="color" alpha colorspace="display-p3" />
    <input type="checkbox" switch />
    <video loading="lazy" controlslist="nodownload" src="/a.mp4" />
    <canvas onWebGLContextLost={(e) => e.statusMessage} />
    <iframe title="x" credentialless csp="default-src 'self'" />
    <template for="x" shadowrootslotassignment="manual" />
  </main>
);
`,
    });
    assert.deepEqual(errors, []);
  });

  test("a handler's event and its currentTarget have their own types with no annotation", () => {
    const errors = typeCheck("jsx-types-events", {
      "src/custom.d.ts": "declare namespace JSX {\n  interface HandlerEvents {\n    onCartAdd: CustomEvent<{ sku: string }>;\n  }\n}\n",
      "src/page.tsx": `type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
function is<Expected>() {
  return <Actual,>(_: Actual, same: Same<Expected, Actual>) => void same;
}
function submit(e: SubmitEvent) {
  e.preventDefault();
}
function anyEvent(e: Event) {
  void e.type;
}
export const page = (big: boolean) => {
  const Tag = big ? "h1" : "h2";
  return (
    <main>
      <button
        onClick={(e) => is<EventTarget & HTMLButtonElement>()(e.currentTarget, true)}
        onMouseUp={(e) => is<number>()(e.clientX, true)}
        onKeyDownCapture={(e) => is<string>()(e.key, true)}
        onBlur={(e) => is<EventTarget | null>()(e.relatedTarget, true)}
        onGotPointerCapture={(e) => is<number>()(e.pointerId, true)}
        onLostPointerCaptureCapture={(e) => is<number>()(e.pointerId, true)}
        onWheel={anyEvent}
        onPointerRawUpdate={(e: PointerEvent) => e.pointerId}
        onCartAdd={(e) => is<string>()(e.detail.sku, true)}
      />
      <form onSubmit={submit} onSubmitCapture={(e) => is<HTMLElement | null>()(e.submitter, true)} />
      <input onInput={(e) => is<string>()(e.currentTarget.value, true)} onChange={(e) => is<boolean>()(e.currentTarget.checked, true)} />
      <select onChange={(e) => is<number>()(e.currentTarget.selectedIndex, true)} />
      <video onTimeUpdate={(e) => is<number>()(e.currentTarget.currentTime, true)} onEncrypted={(e) => is<string>()(e.initDataType, true)} />
      <b onDblClick={(e) => is<EventTarget & HTMLElement>()(e.currentTarget, true)} onFocusIn={undefined} onDragOver={(e) => e.dataTransfer} />
      <dialog onCommand={(e: CommandEvent) => is<string>()(e.command, true)} onCommandCapture={(e) => e.source} />
      <div contenteditable="true" onInput={(e: InputEvent) => e.data} />
      <video onResize={(e) => e.currentTarget.videoWidth} />
      <form onChange={(e: Event & { target: HTMLInputElement; currentTarget: HTMLFormElement }) => e.target.value} />
      <svg onPointerMove={(e) => is<EventTarget & SVGSVGElement>()(e.currentTarget, true)}>
        <circle r="1" onClick={(e) => is<EventTarget & SVGCircleElement>()(e.currentTarget, true)} />
      </svg>
      <Tag onClick={(e) => e.clientX + e.currentTarget.offsetTop}>x</Tag>
    </main>
  );
};
`,
    });
    assert.deepEqual(errors, []);
  });

  for (const [name, jsx, code] of [
    ["a misspelt event", "<p onClik={() => {}} />", "TS2322"],
    ["React's name for dblclick", "<p onDoubleClick={() => {}} />", "TS2322"],
    ["an event only the window gets", "<body onHashChange={() => {}} />", "TS2322"],
    ["resize on an element that is no video", "<p onResize={() => {}} />", "TS2322"],
    ["a narrower event that leaves currentTarget out", "<form onChange={(e: Event & { target: HTMLInputElement }) => e.target.value} />", "TS2322"],
    ["a media event on another element", "<p onEncrypted={() => {}} />", "TS2322"],
    ["an event of a canvas on another element", "<p onWebGLContextLost={() => {}} />", "TS2322"],
    ["interestfor on an element that takes none", '<p interestfor="x" />', "TS2322"],
    ["a field the event does not have", "<p onClick={(e) => e.key} />", "TS2339"],
    ["the message of an image's error, which is a plain Event", "<img onError={(e) => e.message} />", "TS2339"],
    ["a handler for another event", "<p onClick={(e: KeyboardEvent) => e.key} />", "TS2322"],
    ["a handler that is no function", '<p onClick="go()" />', "TS2322"],
  ] as const) {
    test(`${name} is a type error on a handler`, () => {
      const errors = typeCheck("jsx-types-events-refuse", { "src/page.tsx": `export const page = () => ${jsx};\n` });
      assert.equal(errors.length, 1, errors.join("\n"));
      assert.match(errors[0] ?? "", new RegExp(`^src/page\\.tsx.*${code}`));
    });
  }

  test("className, htmlFor and an unknown element are type errors", () => {
    const errors = typeCheck("jsx-types-refuse", {
      "src/class-name.tsx": 'export const a = () => <div className="x" />;\n',
      "src/html-for.tsx": 'export const b = () => <label htmlFor="x" />;\n',
      "src/unknown.tsx": "export const c = () => <blinky />;\n",
    });
    const of = (file: string): string => errors.filter((error) => error.startsWith(`src/${file}(`)).join("\n");
    assert.deepEqual(
      errors.filter((error) => !/^src\/(class-name|html-for|unknown)\.tsx\(/.test(error)),
      [],
      "no other file has an error",
    );
    assert.match(of("class-name.tsx"), /error TS2322: [\s\S]*Property 'className' does not exist on type 'HTMLDivElementAttributes & Handlers<HTMLDivElement/);
    assert.match(of("html-for.tsx"), /error TS2322: [\s\S]*Property 'htmlFor' does not exist on type 'HTMLLabelElementAttributes & Handlers<HTMLLabelElement/);
    assert.match(of("unknown.tsx"), /error TS2339: Property 'blinky' does not exist on type 'JSX\.IntrinsicElements'/);
  });

  test("src/types/jsx.d.ts is what the generator writes", () => {
    const out = join(repoRoot, ".tmp", "jsx-types-generated", "jsx.d.ts");
    rmSync(dirname(out), { recursive: true, force: true });
    const run = spawnSync(process.execPath, [join(repoRoot, "scripts", "gen-jsx-types.ts"), out], { encoding: "utf8" });
    assert.equal(run.status, 0, run.stderr);
    assert.ok(
      readFileSync(out).equals(readFileSync(join(repoRoot, "src", "types", "jsx.d.ts"))),
      "src/types/jsx.d.ts differs from a fresh run of scripts/gen-jsx-types.ts",
    );
  });
});

describe("emit-server", () => {
  test("a module that imports no CSS still records its use in every component", () => {
    assert.equal(
      emitter.emit("unit/no-css.tsx", { file: "src/chip.tsx", pageModule: false }).server.code,
      [
        'import { $a, $h, type RenderContext } from "statosphere/render";',
        'import { tone } from "./tone.ts";',
        'const $file = "src/chip.tsx";',
        "",
        'export const Chip = ($props: unknown, $ctx: RenderContext) => ($ctx.used($file), $h("<i", $a("class", tone), "></i>"));',
        "",
      ].join("\n"),
    );
  });

  test("a module that imports CSS records its use first in every component", () => {
    assert.equal(
      emitter.emit("unit/css.tsx", { file: "src/box.tsx", pageModule: false }).server.code,
      [
        'import { $h, type RenderContext } from "statosphere/render";',
        'import "./box.css";',
        'const $file = "src/box.tsx";',
        "",
        "export function Box($props: unknown, $ctx: RenderContext) {",
        "  $ctx.used($file);",
        '  return $h("<div></div>");',
        "}",
        "",
        'export const Tag = ($props: unknown, $ctx: RenderContext) => ($ctx.used($file), $h("<b></b>"));',
        "",
      ].join("\n"),
    );
  });

  test("the head token follows the opening <head> tag when there is no charset or viewport tag", () => {
    const { code } = emitter.emit("unit/head-open.tsx", { rootLayout: true }).server;
    assert.ok(code.includes('$h("<html><head><!--stato-head--><title>Plain</title></head><body></body></html>")'), code);
  });

  test("a root layout with no <head> gets no head token, and only the root layout gets one", () => {
    assert.ok(!emitter.emit("unit/no-head.tsx", { rootLayout: true }).server.code.includes("stato-head"));
    assert.ok(!emitter.emit("unit/head-open.tsx", { rootLayout: false }).server.code.includes("stato-head"));
  });

  test("a string that becomes a JavaScript value decodes references as TypeScript's JSX does", () => {
    const { code } = emitter.emit("unit/references.tsx").server;
    const c = (point: number): string => String.fromCodePoint(point);
    const value = `${c(0xa9)} 2026 ${c(0x2665)} ${c(0xa9)} ${c(0xa9)} &bogus; &`;
    assert.ok(code.includes(`$k(Note, { text: ${JSON.stringify(value)} })`), code);
    assert.ok(code.includes('$h("<p title=\\"&copy; &bogus;\\">", $t(text), " &copy;</p>")'), code);
  });

  test("refuses `$id()` outside a component function", () => {
    assert.throws(() => emitter.refuse("unit/outside-id.tsx"), /A call of `\$id\(\)` outside a component function/);
  });

  for (const [file, call] of [
    ["unit/outside-component.tsx", "$k("],
    ["unit/outside-url.tsx", '$y($u, "href", '],
    ["unit/outside-head.tsx", "$y($head, $at, ["],
    ["unit/outside-style.tsx", '$y($r, $at, "style", $file, '],
  ] as const) {
    test(`${file}: a helper outside a component waits for the render context, and its values do not`, () => {
      const { code } = emitter.emit(file).server;
      assert.ok(code.includes(call), code);
      assert.ok(!code.split("\n").some((line) => line.includes(call) && line.includes("$ctx")), code);
    });
  }

  test("JSX outside a component of a module that imports the test helpers waits for the render context", () => {
    const { code } = emitter.emit("unit/outside-test.tsx").server;
    assert.ok(code.includes("render($j(($ctx: RenderContext) => $h($k(Note, { n: 1 }))));"), code);
    assert.ok(code.includes("render($j(async ($ctx: RenderContext) => $h($k(Note, { n: await Promise.resolve(2) }))));"), code);
  });

  test("an empty <style> outside a component needs no render context and compiles", () => {
    assert.ok(emitter.emit("unit/outside-empty-style.tsx").server.code.includes('const css = $h("<style></style>");'));
  });

  test("JSX outside a component that needs no render context compiles, and so does JSX in a function inside one", () => {
    const { code } = emitter.emit("unit/outside-plain.tsx").server;
    assert.ok(code.includes('const plain = $h("<p class=\\"x\\">", $t(1), "</p>");'), code);
    assert.ok(code.includes('items.map((href) => $h("<li><a", $u("href", href, $ctx, $file, '), code);
  });

  test("a URL attribute on an HTML element goes through $u whatever its case, written in lower case, and so does xlink:href", () => {
    const { code } = emitter.emit("unit/url-case.tsx", { pageModule: false }).server;
    assert.ok(code.includes('$u("href", u, $ctx, $file, '), code);
    assert.ok(code.includes('$u("src", "/a.png", $ctx, $file, '), code);
    assert.ok(code.includes('$u("action", u, $ctx, $file, '), code);
    assert.ok(code.includes('$u("xlink:href", u, $ctx, $file, '), code);
    assert.ok(!code.includes("$a("), code);
    assert.ok(!/HREF|Src|ACTION/.test(code), code);
  });

  test("a URL attribute in any case is checked outside a component, and xlink:href too", () => {
    assert.ok(emitter.emit("unit/url-outside.tsx").server.code.includes('$y($u, "href", '));
    assert.ok(emitter.emit("unit/xlink-outside.tsx").server.code.includes('$y($u, "xlink:href", '));
  });

  for (const [file, name] of [
    ["unit/and-return.tsx", "Maybe"],
    ["unit/variable-return.tsx", "Wrapped"],
    ["unit/map-return.tsx", "List"],
  ] as const) {
    test(`${file}: a component whose return is not literally JSX is still a component`, () => {
      const { code } = emitter.emit(file, { pageModule: false }).server;
      assert.match(code, new RegExp(`export function ${name}\\([^)]*\\$ctx: RenderContext\\) \\{\\n  \\$ctx\\.used\\(\\$file\\);`));
    });
  }

  test("a function with no JSX in its body, or with a lower-case name, is not a component", () => {
    const { code } = emitter.emit("unit/not-component.tsx", { pageModule: false }).server;
    assert.ok(!code.includes("$ctx"), code);
  });

  test("refuses a component whose first parameter is a rest parameter", () => {
    assert.throws(
      () => emitter.refuse("unit/rest.tsx"),
      (error: unknown) => error instanceof Error && /rest parameter/.test(error.message),
    );
  });

  test("removes `key` from a host element and from the props of a component", () => {
    const { code } = emitter.emit("unit/key.tsx", { pageModule: false }).server;
    assert.ok(code.includes('$h("<ul><li>A</li>", $k(Item, { name: "B" }), "</ul>")'), code);
  });

  test("refuses a <textarea> with both a value and children", () => {
    assert.throws(() => emitter.refuse("unit/textarea-both.tsx"), { message: "unit/textarea-both.tsx:2:30: A `<textarea>` with both `value` and children is not supported." });
  });

  for (const [file, feature, ending] of [
    ["unit/ref.tsx", "ref", /is not supported\.$/],
  ] as const) {
    test(`refuses ${feature} with an error naming what builds it`, () => {
      assert.throws(
        () => emitter.refuse(file),
        (error: unknown) => error instanceof Error && error.message.includes(feature) && ending.test(error.message),
      );
    });
  }
});

describe("emit-client after the review", () => {
  const clientOf = (file: string): string => {
    const { client, diagnostics } = emitter.emit(file, { pageModule: false });
    assert.deepEqual(diagnostics, []);
    return client?.code ?? "";
  };

  test("a shorthand property keeps a capture and a state local, and names a derived read", () => {
    const code = clientOf("unit/review-shorthand.tsx");
    assert.ok(code.includes("const [step] = JSON.parse($root.dataset.p);"), code);
    assert.ok(code.includes("console.log({ step, n, d: $d_d() })"), code);
  });

  test("a derived read on a many element with loop locals calls its function instead of pasting the initialiser", () => {
    const code = clientOf("unit/review-loop-derived.tsx");
    assert.ok(code.includes("const $d_big = () => (count > step);"), code);
    assert.ok(code.includes("$el.toggleAttribute(\"hidden\", !!($d_big() && step > 0));"), code);
  });

  test("an assignment through ! flushes", () => {
    const code = clientOf("unit/review-non-null.tsx");
    assert.ok(code.includes("$flush();"), code);
  });

  test("a kept class keeps the import its extends clause reads, and not what implements names", () => {
    const code = clientOf("unit/review-extends.tsx");
    assert.ok(code.startsWith('import { Base } from "./base.ts";\n'), code);
    assert.ok(code.includes("class Store extends Base implements Saved {}"), code);
    assert.ok(!code.includes("Shape"), code);
  });

  test("a kept function expression is called with its element as this, direct or delegated, and a kept arrow is not", () => {
    const toggle = 'this.classList.toggle("on"); n += 1; }';
    assert.ok(clientOf("unit/review-this-root.tsx").includes(`(function () { ${toggle}).call($root, $ev);`));
    const direct = clientOf("unit/review-this-direct.tsx");
    assert.match(direct, /\(async function \(\) \{ [^\n]*\}\)\.call\(\$e0, \$ev\);/, direct);
    const loop = clientOf("unit/review-this-loop.tsx");
    assert.match(loop, /\(function \(\) \{ [^\n]*\}\)\.call\(\$hit, \$ev\);/, loop);
    const arrow = clientOf("unit/review-this-arrow.tsx");
    assert.ok(arrow.includes("})($ev);") && !arrow.includes(".call("), arrow);
  });

  test("a kept function expression in a delegated group finds its own element, so this is never the click target", () => {
    const code = clientOf("unit/review-this-group.tsx");
    assert.ok(code.includes("    let $hit;\n"), code);
    assert.ok(!code.includes("const $hit = $ev.target;"), code);
    assert.match(code, /if \(\(\$hit = \$ev\.target\.closest\("\[data-r=\w+0\]"\)\)\) \{\n\s+\(function \(\) \{ [^\n]*\}\)\.call\(\$hit, \$ev\);/, code);
  });

  test("a kept async function with a comment before function is called with its element as this", () => {
    const code = clientOf("unit/review-this-comment.tsx");
    assert.ok(code.includes("(async /* c */ function () {"), code);
    assert.match(code, /\}\)\.call\(\$e0, \$ev\);/, code);
  });

  test("a kept function expression with no flush is passed straight to addEventListener, with no .call", () => {
    const code = clientOf("unit/review-this-plain.tsx");
    assert.ok(code.includes('$root.addEventListener("click", function () { this.classList.toggle("on"); });'), code);
    assert.ok(!code.includes(".call("), code);
  });

  test("a kept class that extends a Node class is SS1134", () => {
    const { diagnostics } = emitter.emit("unit/review-extends-node.tsx", { pageModule: false });
    assert.deepEqual(diagnostics.map((d) => d.code), ["SS1134"]);
  });
});

describe("a tag held in a variable in emit-server", () => {
  test("outside a component it is checked by $n as inside one", () => {
    assert.ok(emitter.emit("unit/tag-outside.tsx").server.code.includes("$e($n(Tag, "));
  });

  test("SS1010 and SS1011 name the tag as written", () => {
    const { diagnostics } = emitter.emit("unit/tag-rules.tsx");
    assert.deepEqual(diagnostics.map((d) => d.code), ["SS1010", "SS1011"]);
    assert.match(diagnostics[1]?.message ?? "", /`<Line>` is a void element/);
  });

  test("the head token, a head key, raw text and a media URL follow the element's name", () => {
    const { server, diagnostics } = emitter.emit("unit/tag-layout.tsx", { rootLayout: true });
    assert.deepEqual(diagnostics, []);
    assert.match(server.code, /" charset=\\"utf-8\\"><!--stato-head-->"/);
    assert.match(server.code, /\$head\(\$ctx, \[\["title", /);
    assert.match(server.code, /\$r\(\$ctx, "style", /);
    assert.match(server.code, /\$u\("src", "data:image\/png;base64,AA", \$ctx, \$file, \d+, "img"\)/);
  });
});
