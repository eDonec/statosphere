import assert from "node:assert/strict";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { type Liveness, linkFacts, moduleFacts } from "../src/compiler/analyse/facts.ts";
import { openEmitter } from "./helpers/emit.ts";
import { repoRoot } from "./helpers/site.ts";

const live = "return <button onClick={() => {}}>Go</button>;";
const page = (imports: string, jsx: string): string => `${imports}\nexport default function Page() {\n  return <main>${jsx}</main>;\n}\n`;

const files: Record<string, string> = {
  "parts/live.tsx": [
    `export function Handler() { ${live} }`,
    "export const State = () => { let n = $state(0); return <p>{n}</p>; };",
    "export function Effect() { $effect(() => {}); return <p />; }",
    "export function Client() { $client(() => {}); return <p />; }",
    "function Local() { let n = $state(0); return <p>{n}</p>; }",
    "export { Local as Renamed };",
    `export default function Main() { ${live} }`,
  ].join("\n"),
  "parts/static.tsx": [
    "export function Card() { return <p>Hi</p>; }",
    "export const Derived = () => { const two = $derived(2); return <p>{two}</p>; };",
    "export function Outer() { return <Inner onClick={() => {}} />; }",
    `function Inner(props: { onClick: () => void }) { void props; ${live} }`,
    "export function helper() { return 1; }",
    "export type Card2 = string;",
    "export default Card;",
  ].join("\n"),
  "parts/held.tsx": 'const Tag = "button";\nexport function Held({ to }: { to: { go(): void } }) { return <Tag onClick={to.go}>Go</Tag>; }\nexport function Both() { return <div onClick={() => {}}><Tag onClick={() => {}} /></div>; }\n',
  "parts/arrow.tsx": `const Arrow = () => { ${live} };\nexport default Arrow;\n`,
  "parts/names.ts": 'export { Handler as First, default as Main, default } from "./live.tsx";\nexport { type Card2 } from "./static.tsx";\n',
  "parts/stars.ts": 'export * from "./live.tsx";\nexport * from "./static.tsx";\nexport * from "./stars.ts";\n',
  "parts/clash.tsx": 'export * from "./live.tsx";\nexport * from "./other.tsx";\n',
  "parts/other.tsx": "export function Handler() { return <p />; }\nexport function Only() { return <p />; }\n",
  "parts/same.tsx": 'export * from "./live.tsx";\nexport * from "./names.ts";\nexport { Handler } from "./live.tsx";\n',
  "parts/shadow.tsx": 'export * from "./live.tsx";\nexport function Handler() { return <p />; }\n',
  "named.tsx": page('import { Handler } from "./parts/live.tsx";', '<Handler load="idle" />'),
  "renamed.tsx": page('import { Handler as Go } from "./parts/live.tsx";', '<Go load="idle" />'),
  "default.tsx": page('import Go from "./parts/arrow.tsx";', '<Go load="idle" />'),
  "default-specifier.tsx": page('import { default as Go } from "./parts/live.tsx";', '<Go load="idle" />'),
  "through.tsx": page('import { First } from "./parts/names.ts";', '<First load="idle" />'),
  "star.tsx": page('import { State } from "./parts/stars.ts";', '<State load="idle" />'),
  "inside.tsx": page(`import type { Url } from "node:url";\nconst Here = () => { ${live} };`, '<Here load="idle" />'),
  "static-import.tsx": page('import Card from "./parts/static.tsx";', '<Card load="idle" />'),
  "static-star.tsx": page('import { Card } from "./parts/stars.ts";', '<Card load="idle" />'),
  "host.tsx": page("", '<p load="idle">x</p>'),
  "host-variable.tsx": page('const Tag = "p";', '<Tag load="idle">x</Tag>'),
  "held.tsx": page('import { Held } from "./parts/held.tsx";', '<Held to={{ go() {} }} load="idle" />'),
  "member.tsx": page('import * as parts from "./parts/live.tsx";', '<parts.Handler load="idle" />'),
  "alias.tsx": page('import { Handler } from "./parts/live.tsx";\nconst Go = Handler;', '<Go load="idle" />'),
  "package.tsx": page('import { Head } from "statosphere";', '<Head load="idle"><title>x</title></Head>'),
  "shadowed.tsx": [
    'import { Handler } from "./parts/live.tsx";',
    "export function Wrap({ Handler }: { Handler: () => never }) { return <Handler load=\"idle\" />; }",
    "export default function Page() { return <main><Handler /></main>; }",
  ].join("\n"),
  "use-component.tsx": page('import { Handler } from "./parts/live.tsx";\nimport go from "./go.client.ts";', "<Handler use={go} />"),
  "use-root-variable.tsx": [
    'import go from "./go.client.ts";',
    'const Tag = "button";',
    "export function Box() { let n = $state(0); return <Tag use={go} onClick={() => (n += 1)}>{n}</Tag>; }",
  ].join("\n"),
  "use-state.tsx": 'import go from "./go.client.ts";\nexport function Box() { let n = $state(0); return <div><button onClick={() => (n += 1)}>{n}</button><p use={go.with({ n })} /></div>; }\n',
  "load-state.tsx": 'import go from "./go.client.ts";\nexport function Box() { let n = $state(0); return <div><button onClick={() => (n += 1)}>{n}</button><p use={go} load={n > 1 ? "idle" : "eager"} /></div>; }\n',
  "use-outside.tsx": 'import go from "./go.client.ts";\nconst note = <p use={go} />;\nexport default function Page() { return <main>{note}</main>; }\n',
  "go.client.ts": "export default (root: HTMLElement, props?: { n: number }) => { root.title = String(props?.n); };\n",
};

const emitter = openEmitter("load-analyse", files);
after(() => emitter.close());

const root = join(repoRoot, ".tmp", "load-analyse");
const facts = (file: string): Record<string, Liveness | undefined> =>
  Object.fromEntries(
    [...linkFacts(join(root, file), { factsOf: (path) => moduleFacts(emitter.session.tree(path)), fileOf: (specifier, from) => join(from, "..", specifier), followedOf: () => undefined })].flatMap(([name, fact]) => (fact.kind === "component" ? [[name, fact.liveness] as const] : [])).sort(),
  );

describe("the facts of a module", () => {
  test("a component is live by $state, $effect, $client or a handler on a lower-case tag, and only components are listed", () => {
    assert.deepEqual(facts("parts/live.tsx"), { Client: "live", Effect: "live", Handler: "live", Renamed: "live", State: "live", default: "live" });
    assert.deepEqual(facts("parts/static.tsx"), { Card: "static", Derived: "static", Outer: "live", default: "static" });
  });

  test("a handler on a tag held in a variable leaves the component unknown, unless something else makes it live", () => {
    assert.deepEqual(facts("parts/held.tsx"), { Both: "live", Held: "unknown" });
  });

  test("named re-exports are followed under their new name", () => {
    assert.deepEqual(facts("parts/names.ts"), { First: "live", Main: "live", default: "live" });
  });

  test("export * leaves default out, survives a cycle, and drops a name two modules give", () => {
    const { default: _, ...fromLive } = facts("parts/live.tsx");
    const { default: __, ...fromStatic } = facts("parts/static.tsx");
    assert.deepEqual(facts("parts/stars.ts"), Object.fromEntries(Object.entries({ ...fromLive, ...fromStatic }).sort()));
    const { Handler: ___, ...clash } = facts("parts/clash.tsx");
    assert.equal(___, undefined);
    assert.equal(clash.Only, "static");
  });

  test("one component reached by two ways is one export, and a module's own export wins over export *", () => {
    assert.equal(facts("parts/same.tsx").Handler, "live");
    assert.equal(facts("parts/shadow.tsx").Handler, "static");
  });
});

describe("load and use", () => {
  for (const name of ["named", "renamed", "default", "default-specifier", "through", "star", "inside"]) {
    test(`load on a live component, ${name}, is passed as the third argument and not as a prop`, () => {
      const { diagnostics, server } = emitter.emit(`${name}.tsx`);
      assert.deepEqual(diagnostics, []);
      assert.match(server.code, /\$k\(\w+, \{\}, \$l\("idle", \$file, "\d+:\d+"\), undefined, undefined, undefined, \[\$file, \d+, \d+\]\)/);
    });
  }

  for (const name of ["static-import", "static-star", "host", "host-variable"]) {
    test(`load is SS1210: ${name}`, () => {
      assert.deepEqual(emitter.emit(`${name}.tsx`).diagnostics.map((d) => d.code), ["SS1210"]);
    });
  }

  const none = "is not supported.";
  for (const [name, what] of [
    ["held", "The `load` attribute on `<Held>`, whose only client code may be on a tag held in a variable,"],
    ["member", "The `load` attribute on `<parts.Handler>`, a tag whose component the compiler cannot find,"],
    ["alias", "The `load` attribute on `<Go>`, a tag whose component the compiler cannot find,"],
    ["package", "The `load` attribute on `<Head>`, a tag whose component the compiler cannot find,"],
    ["shadowed", "The `load` attribute on `<Handler>`, a tag whose component the compiler cannot find,"],
    ["use-component", "The `use` attribute on a component"],
    ["use-state", "State read in the `use` attribute, which only the build evaluates,"],
    ["load-state", "State read in the `load` attribute, which only the build evaluates,"],
  ] as const) {
    test(`refused by position: ${name}`, () => {
      assert.throws(
        () => emitter.refuse(`${name}.tsx`),
        (error: Error) => error.message.startsWith(`${name}.tsx:`) && error.message.endsWith(`: ${what} ${none}`),
      );
    });
  }

  test("use on the root of a live component says so, when the root's tag is held in a variable too", () => {
    const { diagnostics, server } = emitter.emit("use-root-variable.tsx");
    assert.deepEqual(diagnostics, []);
    assert.match(server.code, /\$use\(\$ctx, go, \$file, \d+, "\d+:\d+", undefined, true\)/);
  });

  test("use outside a component waits for the page", () => {
    assert.ok(emitter.emit("use-outside.tsx").server.code.includes('$h($y($f, $at, $file), "<p", $y($use, $at, go, $file, '));
  });
});
