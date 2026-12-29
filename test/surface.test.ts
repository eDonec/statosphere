import assert from "node:assert/strict";
import type { ChildProcess } from "node:child_process";
import { once } from "node:events";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { sameSurface, surfaceOf } from "../src/compiler/analyse/surface.ts";
import { openSession, type Session, startApi } from "../src/compiler/ts/session.ts";
import { createDevSite, type DevSite } from "../src/dev/site.ts";
import { createSurfaces } from "../src/dev/surfaces.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const tsconfig = JSON.stringify({
  compilerOptions: { jsx: "preserve", jsxImportSource: "statosphere", types: ["statosphere"], module: "esnext", moduleResolution: "bundler", strict: true },
});

const component = (body: string, head = "export function Card({ name }: { name: string })"): string => `${head} {\n${body}\n}\n`;

const same: Readonly<Record<string, readonly [string, string]>> = {
  "the markup of a component": [component("  return <p>one</p>;"), component("  return <p class=\"a\">two</p>;")],
  "a handler and a state variable": [
    component("  let n = $state(0);\n  return <p onClick={() => (n += 1)}>{n}</p>;"),
    component("  let n = $state(1);\n  let m = $state(2);\n  return <p onClick={() => (n -= 1)}>{n + m}</p>;"),
  ],
  "a component written as an arrow": ["export const Card = () => <p>one</p>;\n", "export const Card = () => (<p>two</p>);\n"],
  "a default export written as an arrow": ["export default () => <p>one</p>;\n", "export default () => <p>two</p>;\n"],
  "a nested function that returns something else": [component("  const f = () => { return 1; };\n  return <p>{f()}</p>;"), component("  const f = () => { return \"1\"; };\n  return <p>{f()}</p>;")],
  "the body of a function with a written result": ["export function f(): number | string { return 1; }\n", "export function f(): number | string { return \"1\"; }\n"],
  "a local whose name is a prop's": [component("  return <p>{[1].map((name) => name)}</p>;"), component("  return <p>{[2].map((name) => name)}</p>;")],
};

const different: Readonly<Record<string, readonly [string, string]>> = {
  "a prop type": [component("  return <p>one</p>;"), component("  return <p>one</p>;", "export function Card({ name }: { name: number })")],
  "the body of a function with no written result": ["export function f() { return 1; }\n", "export function f() { return \"1\"; }\n"],
  "a constant": ["export const n = 1;\n", "export const n = 2;\n"],
  "a component that may give null": [component("  return <p>one</p>;"), component("  if (name) return null;\n  return <p>one</p>;")],
  "a component whose end can be reached": [component("  if (name) return <p>one</p>;\n  return <p>two</p>;"), component("  if (name) return <p>one</p>;")],
  "JSX behind a cast": ["export const Card = () => <p>one</p>;\n", "export const Card = () => <p>one</p> as unknown as string;\n"],
  "a component that turns live": [component("  return <p>one</p>;"), component("  let n = $state(0);\n  return <p>{n}</p>;")],
  "a component that renders another": ["export function Inner() { return <i>i</i>; }\nexport function Card() { return <p>one</p>; }\n", "export function Inner() { return <i>i</i>; }\nexport function Card() { return <p><Inner /></p>; }\n"],
  "a function that starts to hold JSX": ["export function Card(): string { return \"\"; }\n", "export function Card(): string { const x = <p>one</p>; return String(x); }\n"],
  "an early return of JSX": [component("  if (name) return <b>x</b>;\n  return <p>one</p>;"), component("  return <p>one</p>;")],
  "an import": ["export const Card = () => <p>one</p>;\n", "import \"./b.css\";\nexport const Card = () => <p>one</p>;\n"],
  "an import type inside a body": [component("  return <p>one</p>;"), component("  const x: import(\"./other.ts\").X | undefined = undefined;\n  return <p>{String(x)}</p>;")],
  "a result type that names a constant of the body": ["export function f(): typeof x { const x = 1; return x; }\n", "export function f(): typeof x { const x = \"1\"; return x; }\n"],
  "a constant of the body that hides one the result type names": ["const x = 1;\nexport function f(): typeof x { return x; }\n", "const x = 1;\nexport function f(): typeof x { const x = \"1\"; return x; }\n"],
  "a function of the body that a default value calls": ["const h = () => 1;\nexport function f(p = h()): void {}\n", "const h = () => 1;\nexport function f(p = h()): void { function h() { return \"1\"; } }\n"],
  "a function of the body that the default of a prop calls": [`const h = () => 1;\n${component("  return <p>{p}</p>;", "export function Card({ p = h() })")}`, `const h = () => 1;\n${component("  function h() { return \"1\"; }\n  return <p>{p}</p>;", "export function Card({ p = h() })")}`],
  "a function of the body that a parameter's type names": ["const h = () => 1;\nexport function f(p: typeof h): void {}\n", "const h = () => 1;\nexport function f(p: typeof h): void { function h() { return \"1\"; } }\n"],
  "an assignment to a parameter that a default value narrows": ["export function f(a: string | number, g = typeof a === \"string\" ? () => a.length : null): void {}\n", "export function f(a: string | number, g = typeof a === \"string\" ? () => a.length : null): void { a = 1; }\n"],
  "a generator": ["export function* f() { yield 1; return <p>one</p>; }\n", "export function* f() { yield \"1\"; return <p>one</p>; }\n"],
  "the constructor of a class": ["export class A { x; constructor() { this.x = 1; } }\n", "export class A { x; constructor() { this.x = \"1\"; } }\n"],
  "a body, in a module that keeps a variable": [`let last: string | number = 0;\nexport const read = last;\n${component("  return <p>one</p>;")}`, `let last: string | number = 0;\nexport const read = last;\n${component("  last = name;\n  return <p>one</p>;")}`],
};

describe("what the importers of a module see", () => {
  let session: Session;
  let root = "";
  const cases = [...Object.entries(same).map(([what, pair]) => ({ what, pair, equal: true })), ...Object.entries(different).map(([what, pair]) => ({ what, pair, equal: false }))];
  before(() => {
    root = writeSite("surface", {
      "tsconfig.json": tsconfig,
      ...Object.fromEntries(cases.flatMap(({ pair }, index) => pair.map((text, side) => [`src/c${index}_${side}.tsx`, text]))),
    });
    session = openSession(join(root, "tsconfig.json"));
  });
  after(() => {
    session.close();
    removeSite("surface");
  });
  cases.forEach(({ what, equal }, index) => {
    test(`${what} ${equal ? "is hidden from" : "shows to"} them`, () => {
      const [one, two] = [0, 1].map((side) => surfaceOf(session.tree(join(root, `src/c${index}_${side}.tsx`))));
      assert.ok(one !== undefined && two !== undefined);
      assert.equal(sameSurface(one, two), equal);
      assert.ok(sameSurface(one, one));
    });
  });
});

const childOf = (api: ReturnType<typeof startApi>): ChildProcess => (api as unknown as { client: { channel: { child: ChildProcess } } }).client.channel.child;

const end = async (child: ChildProcess): Promise<void> => {
  child.ref();
  const gone = once(child, "exit");
  child.kill("SIGKILL");
  await gone;
};

test("a compiler process that starts again between two notices hides nothing until each file had one of its own", async () => {
  const root = writeSite("surface-restart", { "tsconfig.json": tsconfig, "src/a.ts": "export const a = 1;\n", "src/b.ts": "export const b = 1;\n" });
  const [a, b] = [join(root, "src/a.ts"), join(root, "src/b.ts")];
  let child: ChildProcess | undefined;
  const session = openSession(join(root, "tsconfig.json"), {
    createApi: (cwd) => {
      const api = startApi(cwd);
      child = childOf(api);
      return api;
    },
  });
  try {
    const surfaces = createSurfaces(session);
    session.syntaxErrors(a);
    assert.ok(child !== undefined);
    writeFileSync(a, "export const a = 2;\n");
    await end(child);
    session.syntaxErrors(b);
    assert.deepEqual([...surfaces.change([b], [], false)], []);
    assert.deepEqual([...surfaces.change([a], [], false)], []);
    assert.deepEqual([...surfaces.change([a, b], [], false)], [a, b]);
  } finally {
    session.close();
    removeSite("surface-restart");
  }
});

const files: Readonly<Record<string, string>> = {
  "stato.config.ts": 'export default { site: "https://example.com" };\n',
  "tsconfig.json": tsconfig,
  "src/pages/index.tsx": [
    'import { Card } from "../card";',
    'import { List } from "../list";',
    'import { Total } from "../total";',
    "export default function Index() {",
    '  return <main><Card name="a" /><List /><Total /></main>;',
    "}",
    "",
  ].join("\n"),
  "src/card.tsx": 'import { label } from "./label";\nexport function Card({ name }: { name: string }) {\n  let n = $state(0);\n  return <p onClick={() => (n += 1)}>{label(name)}{n}</p>;\n}\n',
  "src/label.ts": "export function label(name: string): string {\n  return \"card \" + name;\n}\nexport const first = { id: 1 };\n",
  "src/row.tsx": "export function Row({ text }: { text: string }) {\n  return <li class=\"row\"><b>{text}</b></li>;\n}\n",
  "src/list.tsx": [
    'import { Row } from "./row";',
    'import { first } from "./label";',
    'import "./watch";',
    "export function List() {",
    "  let rows = $state([{ id: 1, text: \"one\" }]);",
    "  let last = $state<string | number>(0);",
    "  return <section><ul>{rows.map((row) => <Row key={row.id} text={row.text} />)}</ul>{[first].map((item) => <button onClick={() => (last = item.id)}>x</button>)}<i onClick={() => (rows = [])}>{String(last)}</i></section>;",
    "}",
    "",
  ].join("\n"),
  "src/watch.ts": "export {};\n",
  "src/cart.ts": "export const cart = $store({ units: 1 });\nexport function add(): void {\n  cart.units += 1;\n}\n",
  "src/total.tsx": 'import { add, cart } from "./cart";\nexport function Total() {\n  return <output onClick={() => add()}>{cart.units}</output>;\n}\n',
};

describe("a warm dev site after an edit", () => {
  let root = "";
  let warm: DevSite;
  let compiler: ChildProcess;
  const createApi = (cwd: string) => {
    const api = startApi(cwd);
    compiler = childOf(api);
    return api;
  };
  const open = (name: string, session = {}): DevSite => createDevSite({ root, cacheDir: join(root, "node_modules", ".cache", name), log: () => undefined, session });
  const build = async (site: DevSite, changed: readonly string[] = []) => {
    await site.update({ added: [], changed: changed.map((file) => join(root, file)), removed: [] });
    assert.deepEqual(site.errors(), []);
    const good = site.build();
    assert.ok(good !== undefined);
    return good;
  };
  before(async () => {
    root = writeSite("surface-site", files);
    warm = open("warm", { createApi });
    await build(warm);
  });
  after(async () => {
    await warm.close();
    removeSite("surface-site");
  });

  test("a .json file nothing imports keeps the build, and an imported module makes a new one", async () => {
    const site = open("unread");
    try {
      const first = await build(site);
      assert.equal(await build(site, ["content/data.json"]), first);
      assert.notEqual(await build(site, ["src/cart.ts"]), first);
    } finally {
      await site.close();
    }
  });

  const edits: readonly { what: string; file: string; from: string; to: string; kept: readonly string[]; dropped: readonly string[] }[] = [
    { what: "a handler", file: "src/card.tsx", from: "n += 1", to: "n += 2", kept: ["src/pages/index.tsx"], dropped: ["src/card.tsx"] },
    { what: "the body of a function with a written result", file: "src/label.ts", from: '"card "', to: '"Card "', kept: ["src/card.tsx", "src/list.tsx"], dropped: ["src/label.ts"] },
    { what: "the type of a constant", file: "src/label.ts", from: "id: 1", to: 'id: "1"', kept: [], dropped: ["src/list.tsx", "src/card.tsx"] },
    { what: "the markup of a component a row uses", file: "src/row.tsx", from: "<b>{text}</b>", to: '<i>-</i><b title="t">{text}</b>', kept: ["src/card.tsx"], dropped: ["src/list.tsx"] },
    { what: "a component a row uses that starts to keep state", file: "src/row.tsx", from: "  return <li", to: '  let on = $state(false);\n  return <li onClick={() => (on = !on)} hidden={on}', kept: ["src/card.tsx"], dropped: ["src/list.tsx"] },
    { what: "a store", file: "src/cart.ts", from: "units: 1", to: "units: 1, name: \"x\"", kept: ["src/card.tsx"], dropped: ["src/total.tsx"] },
    { what: "a function that assigns a store", file: "src/cart.ts", from: "+= 1", to: "+= 2", kept: ["src/total.tsx"], dropped: ["src/cart.ts"] },
    { what: "a component that turns static", file: "src/card.tsx", from: '  let n = $state(0);\n  return <p onClick={() => (n += 2)}>{label(name)}{n}</p>', to: "  return <p>{label(name)}</p>", kept: ["src/total.tsx"], dropped: ["src/card.tsx"] },
  ];
  for (const { what, file, from, to, kept, dropped } of edits) {
    test(`${what}: gives what a new one gives, and compiles no more than it must`, async () => {
      const models = warm.build()?.server.models;
      const text = readFileSync(join(root, file), "utf8");
      assert.ok(text.includes(from));
      writeFileSync(join(root, file), text.replace(from, () => to));
      const after = await build(warm, [file]);
      for (const other of kept) assert.equal(after.server.models.get(other), models?.get(other), `${other} is kept`);
      for (const other of dropped) assert.notEqual(after.server.models.get(other), models?.get(other), `${other} is compiled again`);
      const cold = open("cold");
      try {
        const fresh = await build(cold);
        assert.deepEqual(after.server.models, fresh.server.models);
        assert.deepEqual(after.server.codes, fresh.server.codes);
        assert.deepEqual(after.client.codes, fresh.client.codes);
        assert.deepEqual([...after.server.modules], [...fresh.server.modules]);
      } finally {
        await cold.close();
      }
    });
  }

  const unnoticed = async (what: string, notice: () => Promise<unknown>): Promise<void> => {
    const file = join(root, "src/label.ts");
    const before = warm.build()?.server.models.get("src/list.tsx");
    writeFileSync(file, readFileSync(file, "utf8").replace(/id: [^ ]+/, () => `id: ${what}`));
    await notice();
    const after = await build(warm, ["src/label.ts"]);
    assert.notEqual(after.server.models.get("src/list.tsx"), before);
    const cold = open("cold");
    try {
      assert.deepEqual(after.client.codes, (await build(cold)).client.codes);
    } finally {
      await cold.close();
    }
  };

  test("a new compiler process that read an edit before its notice hides nothing", () =>
    unnoticed("7", async () => {
      await end(compiler);
      writeFileSync(join(root, "src/watch.ts"), "export const seen = 1;\n");
      await build(warm, ["src/watch.ts"]);
    }));

  test("a file that comes, which makes the compiler read all files again, hides nothing", () =>
    unnoticed('"7"', async () => {
      const added = join(root, "src/data.json");
      writeFileSync(added, "{}\n");
      await warm.update({ added: [added], changed: [], removed: [] });
    }));
});

const carrying = (registration: string): string => `import { readFileSync } from "node:fs";
let width = "";
const carrier = {
  name: "carrier",
  setup(build) {
    ${registration}
    build.onLoad({ filter: /site\\.css$/ }, () => ({ contents: ".w { width: " + width + "px; }", loader: "css" }));
  },
};
export default { site: "https://example.com", esbuildPlugins: [carrier] };
`;

for (const [what, registration] of [
  ["loads", 'build.onLoad({ filter: /\\.note$/ }, ({ path }) => { width = readFileSync(path, "utf8").trim(); return { contents: "export default 1;", loader: "js" }; });'],
  ["reads at the end of the server build", 'if (build.initialOptions.platform === "node") build.onEnd(() => { width = readFileSync("ROOT/src/a.note", "utf8").trim(); });\n    build.onLoad({ filter: /\\.note$/ }, () => ({ contents: "export default 1;", loader: "js" }));'],
] as const) {
  test(`CSS made from what a plugin ${what} is of the same edit`, async () => {
    const name = `surface-carry-${what.split(" ")[0]}`;
    const root = writeSite(name, {
      "tsconfig.json": tsconfig,
      "src/site.css": "",
      "src/a.note": "1\n",
      "src/note.d.ts": 'declare module "*.note" { const value: number; export default value; }\n',
      "src/pages/index.tsx": 'import "../site.css";\nimport note from "../a.note";\nexport default function Index() {\n  return <main class="w">{note}</main>;\n}\n',
    });
    writeFileSync(join(root, "stato.config.ts"), carrying(registration.replace("ROOT", root.replaceAll("\\", "/"))));
    const site = createDevSite({ root, cacheDir: join(root, "node_modules", ".cache", "carry"), log: () => undefined });
    const css = (): string => (site.build()?.css.files ?? []).map(({ contents }) => new TextDecoder().decode(contents)).join("");
    try {
      for (const width of ["1", "2", "3"]) {
        writeFileSync(join(root, "src/a.note"), `${width}\n`);
        await site.update({ added: [], changed: [join(root, "src/a.note")], removed: [] });
        assert.deepEqual(site.errors(), []);
        assert.match(css(), new RegExp(`width: ?${width}px`));
      }
    } finally {
      await site.close();
      removeSite(name);
    }
  });
}

for (const [what, asks] of [
  ["a page", { "src/pages/index.tsx": 'import "../site.css";\nimport width from "width:1";\nexport default function Index() {\n  return <main class="w">{width}</main>;\n}\n' }],
  ["a script no one compiles", { "src/pages/index.tsx": 'import "../site.css";\nimport width from "../width.js";\nexport default function Index() {\n  return <main class="w">{width}</main>;\n}\n', "src/width.js": 'export { default } from "width:1";\n' }],
] as const) {
  test(`CSS made from an import that ${what} asks a plugin for is of the same edit`, async () => {
    const name = `surface-asked-${what.length}`;
    const root = writeSite(name, {
      "tsconfig.json": tsconfig,
      "src/site.css": "",
      "src/one.js": "export default 1;\n",
      "src/width.d.ts": 'declare module "width:*" { const value: number; export default value; }\ndeclare module "*/width.js" { const value: number; export default value; }\n',
      ...asks,
    });
    const resolver = 'build.onResolve({ filter: /^width:/ }, ({ path }) => { width = path.slice(6); return { path: join(build.initialOptions.absWorkingDir, "src", "one.js") }; });';
    writeFileSync(join(root, "stato.config.ts"), `import { join } from "node:path";\n${carrying(resolver)}`);
    const site = createDevSite({ root, cacheDir: join(root, "node_modules", ".cache", "asked"), log: () => undefined });
    const css = (): string => (site.build()?.css.files ?? []).map(({ contents }) => new TextDecoder().decode(contents)).join("");
    const file = join(root, Object.keys(asks).at(-1) ?? "");
    try {
      for (const width of ["1", "2", "1", "3"]) {
        writeFileSync(file, readFileSync(file, "utf8").replace(/width:\d/, `width:${width}`));
        await site.update({ added: [], changed: [file], removed: [] });
        assert.deepEqual(site.errors(), []);
        assert.match(css(), new RegExp(`width: ?${width}px`));
      }
    } finally {
      await site.close();
      removeSite(name);
    }
  });
}
