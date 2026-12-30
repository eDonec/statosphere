import assert from "node:assert/strict";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { build } from "../src/build/index.ts";
import type { SiteInfo } from "../src/build/protocol.ts";
import { idOf } from "../src/compiler/analyse/ids.ts";
import { format } from "../src/compiler/diagnostics/index.ts";
import { $b, $c, $get, $h, $k, $o, $p, $t, $x, createContext, finish, type Html, type Part, type RenderContext, write } from "../src/render/index.ts";
import { type Emitter, openEmitter } from "./helpers/emit.ts";
import { copySite, removeSite, repoRoot } from "./helpers/site.ts";

const site: SiteInfo = { site: "https://example.com", base: "/", urls: "directory", assetsDir: "_stato", routes: [] };

describe("a context in the render", () => {
  const Theme = $x("Theme", undefined);
  const Config = $x("Config", "qwerty");
  const get = (ctx: RenderContext, context: unknown): unknown => $get(ctx, context, "src/a.tsx", 10, 20, "2:3");
  const Read = ({ of }: { of: unknown }, ctx: RenderContext) => $h("<i>", $t(get(ctx, of)), "</i>");
  const read = (of: unknown) => $k(Read, { of });
  const render = async (html: Html, ctx = createContext(site)): Promise<string> => write(html.html, ctx);
  const provided = (value: unknown, ...children: readonly Part[]) => {
    const Provider = (_: object, ctx: RenderContext) => $p(ctx, Theme, value, $h(...children), "src/a.tsx", "1:2");
    return $k((props: object, ctx: RenderContext) => $h(Provider(props, ctx)), {});
  };
  const missing = (message: RegExp) => (error: Error & { diagnostic?: { code: string; file: string; start: number; end: number } }) => {
    const { code, file, start, end } = error.diagnostic ?? {};
    assert.deepEqual([code, file, start, end], ["SS2050", "src/a.tsx", 10, 20]);
    assert.match(error.message, message);
    return true;
  };

  test("the nearest provider wins, and its value ends where it does", async () => {
    assert.equal(await render($h(provided("a", read(Theme), provided("b", read(Theme)), read(Theme)))), "<i>a</i><i>b</i><i>a</i>");
    const Default = $x("Default", undefined, undefined);
    const Zero = $x("Zero", undefined, 0);
    assert.equal(await render($h(read(Default), read(Zero))), "<i></i><i>0</i>");
  });

  test("async components inside providers side by side each keep their own value", async () => {
    const Late = async ({ ms }: { ms: number }, ctx: RenderContext) => {
      await new Promise((done) => setTimeout(done, ms));
      return $h($t(get(ctx, Theme)), read(Theme));
    };
    assert.equal(await render($h(provided("a", $k(Late, { ms: 10 })), provided("b", $k(Late, { ms: 1 })))), "a<i>a</i>b<i>b</i>");
  });

  test("children written twice read the providers of each place, with the props of the place where they were written", async () => {
    const Twice = ({ children }: { children: Html }) => $h(provided("a", $t(children)), provided("b", $t(children)));
    let count = 0;
    const rows = [1, 2].map(() => {
      count += 1;
      return $h($t(count), read(Theme));
    });
    assert.equal(await render($h($k(Twice, { children: $h($t(rows)) }))), "1<i>a</i>2<i>a</i>1<i>b</i>2<i>b</i>");
  });

  test("with no provider SS2050 lists the components down to the call, in a branch that is not shown too", async () => {
    const Card = ({ children }: { children: Html }) => $h("<p>", $t(children), "</p>");
    const page = $h($k(Card, { children: $h(read(Theme)) }));
    await assert.rejects(render(page), missing(/^`Read` uses the context `Theme`, and no `<Theme\.Provider>` is around it\.\nThe components down to it, outermost first: `Card > Read`\.$/));
    const ctx = createContext(site);
    const side = { marker: "abcd1", last: 1, name: "Read", start: 0, end: 1, html: () => $h(read(Theme)) };
    await assert.rejects(render($h($b(ctx, "src/a.tsx", "1:1", -1, [side])), ctx), missing(/`Read`\.$/));
  });

  const Provider = ({ children, before }: { children: Html; before?: Html }, ctx: RenderContext) => {
    const own = before === undefined ? "" : $h("<b>", $t((get(ctx, Config) as { n: number }).n), "</b>");
    return $o([Config], $h("<form>", $t(own), $t(before), $p(ctx, Config, { n: 2 }, $h($t(children)), "src/a.tsx", "1:2"), "</form>"));
  };
  const Size = (_: object, ctx: RenderContext) => $h("<i>", $t((get(ctx, Config) as { n: number }).n), "</i>");

  test("a live context has no provider between the root of its provider and the Provider element, and the component itself reads the outer one", async () => {
    const nested = (before: Html) => $h($k(Provider, { children: $h($k(Size, {}), $k(Provider, { before, children: $h($k(Size, {})) })) }));
    assert.equal(await render(nested($h("x"))), "<form><i>2</i><form><b>2</b>x<i>2</i></form></form>");
    await assert.rejects(render(nested($h($k(Size, {})))), missing(/\nIt is inside the component that provides `Config`, but not inside its `<Config\.Provider>`\.\n/));
  });

  test("a reader waits for a late provider, and SS2030 is reported once where only a row reads it", async () => {
    const live = (id: string) => ({ children }: { children?: Html }, ctx: RenderContext, load?: string) => $h("<p", $c(ctx, id, "src/a.tsx", [], [], load), ">", $t(children), "</p>");
    const Late = ({ children }: { children: Html }, ctx: RenderContext, load?: string) =>
      $h("<form", $c(ctx, "late", "src/a.tsx", [], [], load), ">", $p(ctx, Config, { n: 2 }, $h($t(children)), "src/a.tsx", "1:2"), "</form>");
    const Reader = (_: object, ctx: RenderContext) => {
      const { n } = get(ctx, Config) as { n: number };
      return $h("<i", $c(ctx, "read", "src/a.tsx", [], []), ">", $t(n), "</i>");
    };
    const done = async (children: Html, load?: string) => {
      const ctx = createContext(site);
      const html = await render($h($k(Late, { children }, load)), ctx);
      return { html, codes: finish(ctx, "").usage.diagnostics.map(({ code, message }) => `${code} ${message.split("\n")[0]}`) };
    };
    const reader = '<i data-c="read" data-w="late">2</i>';
    assert.deepEqual(await done($h($k(Reader, {}), $k(live("side"), {})), "idle"), { html: `<form data-c="late" data-l="idle">${reader}<p data-c="side"></p></form>`, codes: [] });
    assert.deepEqual(await done($h($k(Reader, {}))), { html: '<form data-c="late"><i data-c="read">2</i></form>', codes: [] });
    const row = $k(Size, {}, undefined, "");
    const List = (_: object, ctx: RenderContext) => $h("<ul", $c(ctx, "list", "src/a.tsx", [], []), ">", row, row, "</ul>");
    assert.deepEqual((await done($h($k(List, {})), "idle")).codes, ["SS2030 `Size` reads the live context `Config` in a row of a client list, and the component that provides it starts later than the list."]);
    assert.deepEqual((await done($h($k(List, {})))).codes, []);
  });

  test("what is not a context is refused with its place", () => {
    const ctx = createContext(site);
    assert.throws(() => $p(ctx, undefined, 1, $h(), "src/a.tsx", "4:5"), /^Error: src\/a\.tsx:4:5: What stands before `\.Provider` is undefined, not a context\./);
    assert.throws(() => get(ctx, {}), /^Error: src\/a\.tsx:2:3: The argument of `\$use` is object, not a context\./);
  });
});

const box = (body: string, before = ""): string => `${before}export const Site = $context<{ a: string }>();\n\nexport function Box() {\n  ${body}\n}\n`;

const refused: readonly (readonly [name: string, source: string, message: string])[] = [
  ["in-function", box("const c = $context();\n  return <p>{String(c)}</p>;"), "4:13: A call of `$context` that is not the whole initialiser of a `const` at module scope"],
  ["let", box("return <p />;", "export let Other = $context(1);\n"), "1:20: A call of `$context` that is not the whole initialiser of a `const` at module scope"],
  ["live-wrapped", box("return <p />;", "export const Other = [$context.live<string>()];\n"), "1:23: A call of `$context.live` that is not the whole initialiser of a `const` at module scope"],
  ["live-argument", box("return <p />;", "export const Other = $context.live(1);\n"), "1:22: A call of `$context.live` with an argument"],
  ["other-member", box("return <p />;", "export const Other = $context.of(1);\n"), "1:22: A call of `$context.of`"],
  ["use-call", box("const a = $use(Site).a.trim();\n  return <p>{a}</p>;"), "4:13: A call of `$use` that is not the whole initialiser of a `const` at the top level of a component"],
  ["use-let", box("let a = $use(Site);\n  return <p>{a.a}</p>;"), "4:11: A call of `$use` that is not the whole initialiser of a `const` at the top level of a component"],
  ["use-statement", box("$use(Site);\n  return <p />;"), "4:3: A call of `$use` that is not the whole initialiser of a `const` at the top level of a component"],
  ["use-nested", box("const f = () => {\n    const a = $use(Site);\n    return a.a;\n  };\n  return <p>{f()}</p>;"), "5:15: A call of `$use` that is not the whole initialiser of a `const` at the top level of a component"],
  ["use-outside", box("return <p />;", "export function useSite() {\n  const a = $use(Site);\n  return a;\n}\n"), "2:13: A call of `$use` that is not the whole initialiser of a `const` at the top level of a component"],
  ["use-expression", box("const a = $use(pick(Site));\n  return <p>{a.a}</p>;", "const pick = <T,>(value: T): T => value;\n"), "5:13: A call of `$use` whose argument is not the name of a context"],
  ["provider-path", box('return <all.Site.Provider value={{ a: "" }} />;', "const all = { get Site() { return Site; } };\n"), "5:11: The tag `<all.Site.Provider>`, a provider that is not written `<Name.Provider>`,"],
  ["provider-key", box('return <Site.Provider key="a" value={{ a: "" }} />;'), "4:25: The `key` attribute on `<Site.Provider>`, which takes `value` and children only,"],
  ["provider-spread", box('return <Site.Provider {...{ value: { a: "" } }} />;'), "4:25: A spread attribute on `<Site.Provider>`, which takes `value` and children only,"],
  ["provider-empty", box("return <Site.Provider>x</Site.Provider>;"), "4:11: `<Site.Provider>` with no `value`"],
  ["read-only", 'const Menu = $context.live<{ open: boolean }>();\nexport const Root = ({ open }: { open: boolean }) => <div><Menu.Provider value={{ open }}><Trigger /></Menu.Provider></div>;\nfunction Trigger() {\n  const menu = $use(Menu);\n  return <button type="button" onClick={() => (menu.open = !menu.open)}>Menu</button>;\n}\n', "5:48: An assignment to `menu.open`, a field that is read-only,"],
  ["read-only-built", 'const Bar = $context<{ value: number }>({ value: 0 });\nexport function Root() {\n  let value = $state(1);\n  return <div onClick={() => (value += 1)}><Bar.Provider value={{ value }}><Reset /></Bar.Provider></div>;\n}\nfunction Reset() {\n  const bar = $use(Bar);\n  return <button type="button" onClick={() => (bar.value = 0)}>Reset</button>;\n}\n', "8:48: An assignment to `bar.value`, a field that is read-only,"],
];

describe("a context in the compiler", () => {
  let emitter: Emitter | undefined;
  const files = Object.fromEntries(refused.map(([name, source]) => [`refuse/${name}.tsx`, source]));
  const emit: Emitter["emit"] = (path, options) => {
    emitter ??= openEmitter("contexts", {
      ...files,
      "live.tsx": [
        "const Config = $context.live<{ size: string }>();",
        "export { Config as Settings };",
        "",
        "export function Configurator() {",
        "  const outer = $use(Config);",
        "  let open = $state(true);",
        '  let size = $state("m");',
        "  return (",
        "    <form onClick={() => (open = !open)}>",
        "      {outer.size}",
        '      <Config.Provider value={{ size }}><b>x</b></Config.Provider>',
        "    </form>",
        "  );",
        "}",
        "",
      ].join("\n"),
      "imported.tsx": 'import { Theme } from "./theme.ts";\n\nexport function Shell() {\n  return <Theme.Provider value={1} />;\n}\n',
      "theme.ts": "export const Theme = $context(0);\n",
    });
    return emitter.emit(path, options);
  };
  const refuse = (path: string): void => {
    emit(path);
    emitter?.refuse(path);
  };
  after(() => emitter?.close());

  for (const [name, , message] of refused) {
    test(`refuses ${name}`, () => {
      assert.throws(() => refuse(`refuse/${name}.tsx`), { message: `refuse/${name}.tsx:${message} is not supported.` });
    });
  }

  test("a live context gets a six-letter id from its path and export name, and the root of its provider lists it last", () => {
    const id = idOf("live.tsx#Settings", 6);
    const { server, model, diagnostics } = emit("live.tsx");
    assert.deepEqual(diagnostics, []);
    assert.ok(server.code.includes(`const Config = $x("Config", "${id}");`), server.code);
    assert.ok(server.code.includes('$h("<form", $c($ctx, "'), server.code);
    assert.match(server.code, new RegExp(`\\$o\\(\\[Config\\], \\$h\\("<form", \\$c\\([^\\n]*\\$load\\), " data-x=\\\\"${id}\\\\">`));
    assert.match(server.code, /\$p\(\$ctx, Config, \{ size \}, \$h\("<b>x<\/b>"\), \$file, "11:8"\)/);
    assert.deepEqual(model?.components.map(({ channels }) => channels.filter(({ kind }) => kind === "provider").map(({ id, name }) => [id, name])), [[[id, "Config"]]]);
    assert.ok(emit("live.tsx", { dev: true }).server.code.includes(`$x("Config", "Settings_${id}")`));
  });

  test("a tag named X.Provider is a provider when X is imported", () => {
    assert.match(emit("imported.tsx").server.code, /\$h\(\$p\(\$ctx, Theme, 1, \$h\(\), \$file, "4:11"\)\)/);
  });
});

// `close` of the emitter reads what each of these gives for names that nothing declares.
describe("a provider that a reader or a fetch moves, and that assigns nothing itself", () => {
  const parts: Readonly<Record<string, readonly [body: string, outer: string, inner: string]>> = {
    "resource": ["const data = $resource(async () => 1, { initial: undefined as number | undefined });", "{ open }", "{ shown: data.value ?? [] }"],
    "resource-derived": ["const data = $resource(async () => 1, { initial: 0 });\n  const all = $derived([data.value]);", "{ open }", "{ shown: { all, busy: data.loading, bad: data.error } }"],
    "two": ["", "{ open }", "{ shown: open }"],
    "two-made": ["", "{ open }", "{ shown: [open] }"],
    "two-derived": ["const all = $derived([open]);", "{ open }", "{ shown: all }"],
    "two-effect": ["$effect(() => { document.title = String(open); });", "{ open }", "{ shown: open }"],
  };
  const source = ([body, outer, inner]: readonly [string, string, string], around: string): string => `import type { Children } from "statosphere";
const Outer = $context.live<{ open: boolean }>();
const Inner = $context<{ shown: unknown }>();
export function Root({ children }: { children: Children }) {
  let open = $state(false);
  ${body}
  return <div${around}><Outer.Provider value={${outer}}><Inner.Provider value={${inner}}>{children}</Inner.Provider></Outer.Provider></div>;
}
export function Turn() {
  const outer = $use(Outer);
  return <button type="button" onClick={() => { outer.open = !outer.open; }}>{String(outer.open)}</button>;
}
export function Look() {
  const inner = $use(Inner);
  return <p title={JSON.stringify(inner.shown)} />;
}
export default () => <Root><Turn /><Look /></Root>;
`;
  const arounds = { still: "", bound: " title={String(open)}" };
  const emitter = openEmitter("contexts-given", Object.fromEntries(Object.entries(parts).flatMap(([name, given]) => Object.entries(arounds).map(([kind, around]) => [`${name}-${kind}.tsx`, source(given, around)]))));
  after(() => {
    emitter.close();
    removeSite("contexts-given");
  });

  for (const name of Object.keys(parts)) for (const kind of Object.keys(arounds)) {
    test(`${name}, ${kind}`, () => {
      for (const dev of [false, true]) {
        const { client, diagnostics } = emitter.emit(`${name}-${kind}.tsx`, { pageModule: false, dev });
        assert.deepEqual(diagnostics, []);
        const code = client?.code ?? "";
        if (name.startsWith("two")) assert.deepEqual([/set open\(\$v\) \{.*\$out \|= 2\b/, /if \(\$out & 2\)/, /new Set\(\[\$flush\]\)/].filter((part) => !part.test(code)), [], code);
        else assert.ok(code.includes("$rv_data") && !code.includes("data.value"), code);
      }
    });
  }
});

describe("a context in a build", () => {
  test("a page with no provider fails with SS2050 alone, whose frame is the call of $use and whose stack starts at the root layout", async () => {
    const root = copySite("contexts-missing", join(repoRoot, "fixtures", "diagnostics", "ss2050", "trigger"));
    try {
      const { ok, diagnostics } = await build({ root });
      assert.equal(ok, false);
      assert.deepEqual(diagnostics.map(({ code }) => code), ["SS2050"]);
      const [found] = diagnostics;
      assert.ok(found);
      assert.equal(found.file, "src/components/footer.tsx");
      assert.ok(found.message.endsWith("The components down to it, outermost first: `Root > Index > Footer`."), found.message);
      assert.ok(format(found, 'export const Site = $context<{ copyright: string }>();\n\nexport function Footer() {\n  const { copyright } = $use(Site);\n').includes("^^^^^^^^^^\n"));
    } finally {
      removeSite("contexts-missing");
    }
  });
});
