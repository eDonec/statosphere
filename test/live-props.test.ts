import assert from "node:assert/strict";
import { after, describe, test } from "node:test";
import { build } from "../src/build/index.ts";
import { openEmitter } from "./helpers/emit.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const none = "is not compiled yet; no milestone builds it yet.";
const top = 'import type { Live } from "statosphere";\n\n';
const child = (parameter: string, body = "<b>{n}</b>", before = ""): string => `${top}${before}export function Child(${parameter}) {\n  return ${body};\n}\n`;
const parent = (inside: string, before = "", declared = "function Child({ n }: { n: Live<number>; load?: string }) {\n  return <b>{n}</b>;\n}\n"): string =>
  `${top}${declared}\nexport function Box({ rest }: { rest: { n: number } }) {\n  let count = $state(0);\n  ${before}\n  return <p><button onClick={() => count++}>+</button>${inside}</p>;\n}\n`;

const refused: readonly (readonly [string, string, string])[] = [
  ["`Live` inside a larger type", child("{ n }: { n: Live<number>[] }", "<b>{n.length}</b>"), "`Live` inside a larger type of a prop, where it must be the whole type of the prop,"],
  ["a default of the whole props", child("{ n }: { n: Live<number> } = { n: 1 }"), "A default for the whole props of a component with a live prop"],
  ["a rest element that holds a live prop", child("{ ...all }: { n: Live<number> }", "<b>{all.n}</b>"), "A rest element that holds the live prop `n`"],
  ["a pattern under a live prop", child("{ n: { a } }: { n: Live<{ a: string }> }", "<b>{a}</b>"), "A pattern in place of the name of the live prop `n`"],
  ["a computed default", child("{ n = Date.now() }: { n?: Live<number> }"), "A default of the live prop `n` that is not a literal"],
  ["the props object used whole", child("props: { n: Live<number> }", "<b>{Object.keys(props).length + props.n}</b>"), "A use of `props` other than `props.name` in a component with a live prop"],
  ["state in a `key` of a component", parent("<Child key={count} n={1} />"), "State read in the `key` attribute, which only the build evaluates,"],
  ["a tag in a variable", parent("<Any n={count} />", "const Any = Child;"), "State passed to `<Any>`, a tag whose component the compiler cannot find,"],
  ["a spread beside a live value", parent("<Child {...rest} n={count} />"), "A spread beside a prop that follows state"],
];

const emitter = openEmitter("live-props-unit", {
  ...Object.fromEntries(refused.map(([, source], index) => [`refused/${index}.tsx`, source])),
  "types.tsx": `${top}type Base = { a: Live<number> };\ninterface More {\n  "b-c": Live<string>;\n}\n\nexport function Child({ a, ["b-c"]: b, d }: Base & More & { d: number }) {\n  return <b title={b}>{a + d}</b>;\n}\n`.replace('["b-c"]', '"b-c"'),
  "unread.tsx": child("{ n }: { n: Live<number>; m: Live<number> }"),
  "fallback.tsx": child('{ n = "a" }: { n?: Live<string> }'),
  "handler.tsx": child("{ n }: { n: Live<number> }", "<button onClick={() => console.log(n)}>x</button>"),
  "chain/leaf.tsx": child("{ n }: { n: Live<number> }"),
  "chain/index.ts": 'export { Child as Leaf } from "./leaf.tsx";\n',
  "chain/middle.tsx": 'import type { Live } from "statosphere";\nimport { Leaf } from "./index.ts";\n\nexport function Middle({ v }: { v: Live<number> }) {\n  return <p><Leaf n={v * 2} /></p>;\n}\n',
});
after(() => {
  emitter.close();
  removeSite("live-props-unit");
});

describe("what a live prop refuses", () => {
  refused.forEach(([name, , what], index) => {
    test(name, () => {
      assert.throws(
        () => emitter.emit(`refused/${index}.tsx`, { pageModule: false }),
        (error: Error) => {
          assert.equal(error.message.slice(error.message.indexOf(": ") + 2), `${what} ${none}`);
          return true;
        },
      );
    });
  });
});

describe("the live props of a component", () => {
  const componentOf = (file: string) => {
    const { model, diagnostics, client } = emitter.emit(file, { pageModule: false });
    assert.deepEqual(diagnostics, []);
    const component = model?.components[0];
    assert.ok(component);
    return { component, code: client?.code ?? "" };
  };

  test("are read through an alias, an interface and an intersection of the same module, in order", () => {
    const { component, code } = componentOf("types.tsx");
    assert.equal(component.receives.length, 2);
    assert.match(code, /Object\.is\(a, a = \$n0\)[\s\S]*Object\.is\(b, b = \$n1\)/);
    assert.match(code, /const \[d\] = JSON\.parse/);
    assert.equal(component.passive, true);
  });

  test("one the component never names keeps its place in the push", () => {
    const { component, code } = componentOf("unread.tsx");
    assert.equal(component.receives.length, 2);
    assert.match(code, /\$receive\(\$root, \(\[n/);
  });

  test("a default applies to a value that is not passed", () => {
    assert.match(componentOf("fallback.tsx").code, /\(\[n = "a"\]\)/);
  });

  test("one a handler reads is captured and makes every instance live", () => {
    const { component } = componentOf("handler.tsx");
    assert.equal(component.passive, false);
    assert.equal(component.captures.length, 1);
  });

  test("go down through a component between, and through a re-export under another name", () => {
    const { component, code } = componentOf("chain/middle.tsx");
    assert.equal(component.passive, false);
    assert.match(code, /\$push\(\$e0, \[\$?\w+ \* 2\]\)/);
  });
});

const layout = 'import type { LayoutProps } from "statosphere";\nexport default ({ children }: LayoutProps) => <html lang="en"><head><title>x</title></head><body>{children}</body></html>;\n';
const partSite = (config: string, href: string, name: string): string =>
  writeSite(name, {
    "tsconfig.json": JSON.stringify({ compilerOptions: { jsx: "preserve", jsxImportSource: "statosphere", types: ["statosphere"], module: "esnext", moduleResolution: "bundler", strict: true, allowImportingTsExtensions: true, noEmit: true } }),
    "stato.config.ts": `import { defineConfig } from "statosphere";\nexport default defineConfig({ site: "https://example.com", ${config} });\n`,
    "src/pages/_layout.tsx": layout,
    "src/components/tag.tsx": `import "./tag.css";\nimport { shout } from "../shout.ts";\nexport function Tag({ text }: { text: string }) {\n  return <i class="tag"${href}><b>{shout(text)}</b></i>;\n}\n`.replace(/<i(.*)<\/i>/, href === "" ? "<i$1</i>" : "<a$1</a>"),
    "src/components/tag.css": ".tag { color: red }\n",
    "src/shout.ts": 'export const shout = (text: string): string => text + "!";\n',
    "src/components/tags.tsx": 'import { Tag } from "./tag.tsx";\nexport function Tags() {\n  let tags = $state<string[]>([]);\n  return <div><button type="button" onClick={() => (tags = [...tags, "t" + tags.length])}>Add</button><ul>{tags.map((tag) => <li key={tag}><Tag text={tag} /></li>)}</ul></div>;\n}\n',
    "src/pages/index.tsx": 'import { Tags } from "../components/tags.tsx";\nexport default () => <main><Tags /></main>;\n',
  });

describe("a static component in a client-list row, in a build", () => {
  test("the page holds its element in the template and links its stylesheet, and the chunk holds its fill function", async () => {
    const root = partSite("", "", "live-props-part");
    try {
      const { ok, diagnostics } = await build({ root });
      assert.deepEqual([ok, diagnostics], [true, []]);
      const { readFileSync, readdirSync } = await import("node:fs");
      const html = readFileSync(`${root}/dist/index.html`, "utf8");
      assert.match(html, /<template data-t="\w+"><li><i data-r="\w+" class="tag"><b><\/b><\/i><\/li><\/template>/);
      assert.match(html, /<link rel="stylesheet"/);
      const chunk = readdirSync(`${root}/dist/_stato`).filter((file) => file.endsWith(".js")).map((file) => readFileSync(`${root}/dist/_stato/${file}`, "utf8")).join("");
      assert.match(html + chunk, /\.children\[0\]\.textContent=/);
    } finally {
      removeSite("live-props-part");
    }
  });

  test("a URL it fills is refused on a site with a base, where the build and the browser would write different ones", async () => {
    const root = partSite('base: "/docs/"', " href={text}", "live-props-base");
    try {
      await assert.rejects(build({ root }), /src\/components\/tag\.tsx:4:\d+: A URL that a client-list row fills in the component `Tag`, on a site with a `base`/);
    } finally {
      removeSite("live-props-base");
    }
  });
});
