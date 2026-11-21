import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { pathToFileURL } from "node:url";
import { finalisePage } from "../src/build/finalise.ts";
import type { SiteInfo } from "../src/build/protocol.ts";
import { createSplice } from "../src/compiler/splice.ts";
import type * as Render from "../src/render/index.ts";
import { openEmitter } from "./helpers/emit.ts";
import { repoRoot, writeSite } from "./helpers/site.ts";

const update = process.env.UPDATE_FIXTURES === "1";
const fixturesRoot = join(repoRoot, "fixtures");

const folders = readdirSync(fixturesRoot)
  .filter((name) => name !== "diagnostics" && statSync(join(fixturesRoot, name)).isDirectory())
  .sort();

const sources: Record<string, string> = {};
for (const name of folders) {
  for (const file of ["input.tsx", "layout.tsx"]) {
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
  "unit/rune.tsx": "export function Counter() {\n  let count = $state(0);\n  return <p>{count}</p>;\n}\n",
  "unit/handler.tsx": "export function Button() {\n  return <button onClick={() => {}}>Go</button>;\n}\n",
  "unit/key.tsx": "export function List() {\n  return <ul><li key=\"a\">A</li></ul>;\n}\n",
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
  "unit/outside-head.tsx":
    'import { Head } from "statosphere";\n\nexport const head = <Head><title>T</title></Head>;\n',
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

type Component = (props: unknown, ctx: Render.RenderContext) => Render.Html | Promise<Render.Html>;

async function importDefault(path: string): Promise<Component> {
  return ((await import(pathToFileURL(path).href)) as { default: Component }).default;
}

describe("feature fixtures", () => {
  for (const name of folders) {
    test(name, async () => {
      const folder = join(fixturesRoot, name);
      const page = emitter.emit(`${name}/input.tsx`, { file: "input.tsx" });
      assert.deepEqual(page.diagnostics, []);
      expectFile(join(folder, "server.ts"), page.code);
      const hasLayout = `${name}/layout.tsx` in sources;
      const layout = hasLayout
        ? emitter.emit(`${name}/layout.tsx`, { file: "layout.tsx", rootLayout: true })
        : undefined;
      if (layout !== undefined) {
        assert.deepEqual(layout.diagnostics, []);
        expectFile(join(folder, "layout.server.ts"), layout.code);
      }

      const root = writeSite(`fixture-${name}`, {
        "server.ts": page.code,
        ...(layout === undefined ? {} : { "layout.server.ts": layout.code }),
      });
      const render = (await import(pathToFileURL(join(repoRoot, "dist", "render", "index.js")).href)) as typeof Render;
      const ctx = render.createContext(site);
      const url = new URL("https://example.com/");
      let result = await (await importDefault(join(root, "server.ts")))({ params: {}, props: undefined, url }, ctx);
      if (layout !== undefined) {
        const Layout = await importDefault(join(root, "layout.server.ts"));
        result = await Layout({ children: result, params: {}, url }, ctx);
      }
      const done = render.finish(ctx, result.html);
      let html = done.html;
      if (layout !== undefined) {
        const finished = finalisePage(done.html, done.usage, { stylesheets: [] });
        assert.ok(finished.ok, "the page is finalised");
        html = finished.html;
      }
      expectFile(join(folder, "page.html"), `${html}\n`);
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

describe("emit-server", () => {
  test("a module that imports CSS records its use first in every component", () => {
    assert.equal(
      emitter.emit("unit/css.tsx", { file: "src/box.tsx", pageModule: false }).code,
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
    const { code } = emitter.emit("unit/head-open.tsx", { rootLayout: true });
    assert.ok(code.includes('$h("<html><head>\\uE000head\\uE001<title>Plain</title></head><body></body></html>")'), code);
  });

  test("a root layout with no <head> gets no head token, and only the root layout gets one", () => {
    assert.ok(!emitter.emit("unit/no-head.tsx", { rootLayout: true }).code.includes("\\uE000head"));
    assert.ok(!emitter.emit("unit/head-open.tsx", { rootLayout: false }).code.includes("\\uE000head"));
  });

  test("a string that becomes a JavaScript value decodes references as TypeScript's JSX does", () => {
    const { code } = emitter.emit("unit/references.tsx");
    const c = (point: number): string => String.fromCodePoint(point);
    const value = `${c(0xa9)} 2026 ${c(0x2665)} ${c(0xa9)} ${c(0xa9)} &bogus; &`;
    assert.ok(code.includes(`Note({ text: ${JSON.stringify(value)} }, $ctx)`), code);
    assert.ok(code.includes('$h("<p title=\\"&copy; &bogus;\\">", $t(text), " &copy;</p>")'), code);
  });

  for (const file of ["unit/outside-component.tsx", "unit/outside-id.tsx", "unit/outside-url.tsx", "unit/outside-head.tsx"]) {
    test(`refuses ${file}, which needs the render context outside a component function`, () => {
      assert.throws(
        () => emitter.emit(file),
        (error: unknown) => error instanceof Error && /must be inside a component function/.test(error.message),
      );
    });
  }

  test("JSX outside a component that needs no render context compiles, and so does JSX in a function inside one", () => {
    const { code } = emitter.emit("unit/outside-plain.tsx");
    assert.ok(code.includes('const plain = $h("<p class=\\"x\\">", $t(1), "</p>");'), code);
    assert.ok(code.includes('items.map((href) => $h("<li><a", $u("href", href, $ctx, $file, '), code);
  });

  test("refuses a component whose first parameter is a rest parameter", () => {
    assert.throws(
      () => emitter.emit("unit/rest.tsx"),
      (error: unknown) => error instanceof Error && /rest parameter/.test(error.message),
    );
  });

  for (const [file, feature] of [
    ["unit/rune.tsx", "$state"],
    ["unit/handler.tsx", "onClick"],
    ["unit/key.tsx", "key"],
    ["unit/ref.tsx", "ref"],
  ] as const) {
    test(`refuses ${feature} with an error naming a later milestone`, () => {
      assert.throws(
        () => emitter.emit(file),
        (error: unknown) =>
          error instanceof Error && error.message.includes(feature) && /later milestone/.test(error.message),
      );
    });
  }
});
