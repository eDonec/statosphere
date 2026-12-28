import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { build } from "../src/build/index.ts";
import { main } from "../src/cli/main.ts";
import { blocks, libraryFiles } from "./helpers/library.ts";
import { copySite, removeSite, repoRoot, writeSite } from "./helpers/site.ts";

const tsconfig = readFileSync(join(repoRoot, "examples", "site", "tsconfig.json"), "utf8");
const config = 'import { defineConfig } from "statosphere";\nexport default defineConfig({ site: "https://example.com" });\n';
const layout = 'import type { Children } from "statosphere";\nexport default function Layout({ children }: { children: Children }) {\n  return <html lang="en"><head><title>x</title></head><body>{children}</body></html>;\n}\n';
const page = 'export default function Page() {\n  return <main>x</main>;\n}\n';
const mutating = "export function Cart() {\n  let items = $state<string[]>([]);\n  return <button onClick={() => items.push(\"x\")}>{items.length}</button>;\n}\n";
const counter = (name: string): string => `export function ${name}() {\n  let n = $state(0);\n  return <button onClick={() => n++}>{n}</button>;\n}\n`;

interface Entry {
  code: string | null;
  severity: string;
  file: string | null;
  line: number | null;
  column: number | null;
  endLine: number | null;
  endColumn: number | null;
  message: string;
  fix: string | null;
  guide: string | null;
  docs: string | null;
}

describe("stato check", { concurrency: false }, () => {
  const made = new Set<string>();
  after(() => made.forEach(removeSite));

  const site = (name: string, files: Readonly<Record<string, string>>): string => {
    made.add(name);
    return writeSite(name, { "tsconfig.json": tsconfig, "stato.config.ts": config, "src/pages/_layout.tsx": layout, "src/pages/index.tsx": page, ...files });
  };

  const run = async (root: string, ...args: string[]): Promise<{ code: number; out: string; err: string }> => {
    const out: string[] = [];
    const err: string[] = [];
    const [command = "check", ...rest] = args;
    const code = await main([command, "--config", join(root, "stato.config.ts"), ...rest], { out: (line) => out.push(line), err: (line) => err.push(line) });
    return { code, out: out.join("\n"), err: err.join("\n") };
  };

  const json = async (root: string): Promise<{ code: number; ok: boolean; diagnostics: Entry[] }> => {
    const { code, out, err } = await run(root, "check", "--report", "json");
    assert.equal(err, "");
    return { code, ...(JSON.parse(out) as { ok: boolean; diagnostics: Entry[] }) };
  };

  describe("a module no page uses", () => {
    test("is refused as one that is used, and the build does not read it", async () => {
      const root = site("check-unused", { "src/components/cart.tsx": mutating });
      const { code, err } = await run(root);
      assert.equal(code, 1);
      assert.match(err, /^SS1102 {2}src\/components\/cart\.tsx:3:/);
      assert.deepEqual((await build({ root, workers: 1 })).diagnostics, []);
      assert.match((await run(root, "explain", "Cart")).err, /No component of a page is named "Cart"/);
    });

    test("goes through the client build", async () => {
      const root = site("check-unused-client", {
        "src/lib/base.ts": 'import { basename } from "node:path";\nexport const base = (path: string): string => basename(path);\n',
        "src/components/name.tsx": 'import { base } from "../lib/base";\nexport function Name() {\n  let n = $state("a/b");\n  return <button onClick={() => (n = base(n))}>{n}</button>;\n}\n',
      });
      writeFileSync(join(root, "tsconfig.json"), tsconfig.replace('"types": [', '"types": ["node", '));
      const { err } = await run(root);
      assert.match(err, /^SS1134 {2}src\/lib\/base\.ts:1:1/m);
    });

    test("may be a behaviour, and one with no default export is a module other behaviours share", async () => {
      const root = site("check-unused-behaviour", {
        "src/focus.client.ts": 'import { first } from "./shared.client.ts";\nimport { basename } from "node:path";\nexport default function focus(root: HTMLElement) {\n  first(root).title = basename("a/b");\n}\n',
        "src/shared.client.ts": "export const first = (root: HTMLElement): HTMLElement => root.firstElementChild as HTMLElement;\n",
        "src/node.d.ts": 'declare module "node:path" {\n  export function basename(path: string): string;\n}\n',
      });
      writeFileSync(join(root, "tsconfig.json"), tsconfig.replace('"strict": true', '"strict": true, "allowImportingTsExtensions": true, "noEmit": true'));
      const { err } = await run(root);
      assert.equal(err.match(/SS\d{4}/)?.[0], "SS1134", err);
      assert.doesNotMatch(err, /shared|default/);
    });

    test("has a live prop of its own, and passes state to a component a page uses", async () => {
      const root = site("check-unused-passes", {
        "src/pages/index.tsx": 'import { Label } from "../components/label";\nexport default function Page() {\n  return <main><Label text="x" /></main>;\n}\n',
        "src/components/label.tsx": "export function Label({ text }: { text: string }) {\n  return <b>{text}</b>;\n}\n",
        "src/components/form.tsx": 'import { Label } from "./label";\nexport function Form() {\n  let text = $state("a");\n  return <button onClick={() => (text = "b")}><Label text={text} /></button>;\n}\n',
      });
      assert.deepEqual(await run(root), { code: 0, out: "", err: "" });
    });

    test("is not held to the rules of a page", async () => {
      const root = site("check-unused-not-page", {
        "src/pages/_draft.tsx": "export const paths = 3;\nexport default function Draft() {\n  return <p>draft</p>;\n}\n",
        "src/lib/text.ts": "export const upper = (text: string): string => text.toUpperCase();\n",
      });
      assert.deepEqual(await run(root), { code: 0, out: "", err: "" });
    });

    test("takes a longer id where its own is taken", async () => {
      const root = site("check-unused-ids", {
        "src/pages/index.tsx": 'import { C1000 } from "../components/c1000";\nexport default function Page() {\n  return <main><C1000 /></main>;\n}\n',
        "src/components/c1000.tsx": counter("C1000"),
        "src/components/c1583.tsx": counter("C1583"),
      });
      assert.deepEqual(await run(root), { code: 0, out: "", err: "" });
    });

    test("is left to TypeScript when it is a test, a declaration or outside the project", async () => {
      const root = site("check-unused-tests", {
        "tsconfig.json": JSON.stringify({ ...JSON.parse(tsconfig), exclude: ["src/old"] }),
        "src/components/box.test.tsx": mutating,
        "src/old/cart.tsx": mutating,
        "src/env.d.ts": "declare const release: string;\n",
      });
      assert.deepEqual(await run(root), { code: 0, out: "", err: "" });
    });

    test("is found when only its test imports it", async () => {
      const root = site("check-unused-tested", {
        "src/components/cart.tsx": mutating,
        "src/components/cart.test.tsx": 'import { Cart } from "./cart";\nexport const used = Cart;\n',
        "src/test/env.ts": 'import { readFileSync } from "node:fs";\nexport const read = () => readFileSync(process.argv[1] ?? "", "utf8");\n',
      });
      const { err } = await run(root);
      assert.deepEqual(err.match(/^SS.*$/gm), ["SS1102  src/components/cart.tsx:3:33"]);
    });

    test("is found beside the entries of a library", async () => {
      const name = "check-unused-library";
      made.add(name);
      const root = writeSite(name, { ...libraryFiles(blocks), "src/later/cart.tsx": mutating });
      const { code, err } = await run(root);
      assert.equal(code, 1);
      assert.match(err, /^SS1102 {2}src\/later\/cart\.tsx:3:/);
      assert.equal((await build({ root, workers: 1 })).ok, true);
    });
  });

  for (const [name, skip] of [["site", []], ["todomvc", []], ["block-kit", ["editor"]], ["edge-cases", []]] as const) {
    test(`passes on examples/${name}`, async () => {
      const from = join(repoRoot, "examples", name);
      made.add(`check-${name}`);
      const root = copySite(`check-${name}`, from, ["node_modules", "dist", "package-lock.json", ...skip]);
      const { code, err } = await run(root);
      assert.equal(code, 0, err);
      assert.doesNotMatch(err, /SS1/);
    });
  }

  describe("--report json", () => {
    test("is one object with ok and no diagnostics on a clean site", async () => {
      assert.deepEqual(await json(site("check-json-clean", {})), { code: 0, ok: true, diagnostics: [] });
    });

    test("holds compiler and type errors in one list", async () => {
      const root = site("check-json", { "src/components/cart.tsx": mutating, "src/lib/a.ts": "export const a: string = 5;\n" });
      const { code, ok, diagnostics } = await json(root);
      assert.deepEqual([code, ok], [1, false]);
      const [type, state] = diagnostics;
      assert.equal(diagnostics.length, 2);
      assert.deepEqual({ ...type, message: "" }, { code: "TS2322", severity: "error", file: "src/lib/a.ts", line: 1, column: 14, endLine: 1, endColumn: 15, message: "", fix: null, guide: null, docs: null });
      assert.deepEqual({ ...state, message: "" }, {
        code: "SS1102", severity: "error", file: "src/components/cart.tsx", line: 3, column: 33, endLine: 3, endColumn: 48, message: "",
        fix: 'items = [...items, "x"];', guide: "npx statosphere guide SS1102", docs: "https://statosphere.dev/diagnostics/ss1102",
      });
      assert.match(state?.message ?? "", /^State `items` is changed in place by `push`\.\n/);
    });

    test("gives an error with no code its place when that is known", async () => {
      const syntax = await json(site("check-json-syntax", { "stato.config.ts": "export default {\n  site: ;\n};\n" }));
      const located = syntax.diagnostics.find(({ code }) => code === null);
      assert.deepEqual([syntax.code, located?.file, located?.line, located?.column], [1, "stato.config.ts", 2, 9]);

      const option = await json(site("check-json-config", { "stato.config.ts": 'export default { site: "https://example.com", sit: 1 };\n' }));
      assert.deepEqual([option.code, option.diagnostics.length], [1, 1]);
      assert.deepEqual({ ...option.diagnostics[0], message: "" }, { code: null, severity: "error", file: "stato.config.ts", line: null, column: null, endLine: null, endColumn: null, message: "", fix: null, guide: null, docs: null });
      assert.match(option.diagnostics[0]?.message ?? "", /sit/);

      const root = site("check-json-tsconfig", {});
      rmSync(join(root, "tsconfig.json"));
      const { diagnostics } = await json(root);
      assert.deepEqual(diagnostics.map(({ code, file }) => [code, file]), [[null, null]]);
    });
  });

  test("an error in the config is printed before the type errors", async () => {
    const root = site("check-config-first", { "stato.config.ts": 'export default { site: "https://example.com", sit: 1 };\n', "src/a.ts": "export const a: string = 5;\n" });
    const { code, err } = await run(root);
    assert.equal(code, 1);
    assert.match(err, /^[^\n]*stato\.config\.ts: [^\n]*sit[\s\S]*\nsrc\/a\.ts:1:14: TS2322/);
  });

  test("a row component stands in one file with a list component that uses every rune", async () => {
    const root = site("check-row-beside-runes", {
      "src/store.ts": 'export const saved = $store({ rows: [] as { id: string; name: string }[] }, { persist: "local", key: "k" });\nexport const Size = $context.live<{ size: string }>();\n',
      "src/components/list.tsx": `import { saved, Size } from "../store";

function Row({ name }: { name: string }) {
  let open = $state(false);
  return <li><button type="button" onClick={() => (open = !open)}>{name}</button><p hidden={!open}>More</p></li>;
}

export function List({ labels }: { labels: string[] }) {
  const list = $ref<HTMLUListElement>();
  const inputs = $ref.all<HTMLInputElement>();
  const config = $use(Size);
  const id = $id();
  let before = $state(0);
  const rows = $derived(saved.rows.filter(({ name }) => name !== ""));
  const more = $resource(async ({ signal }) => (await fetch("/more.json", { signal })).status, { initial: 0 });

  function refocus() {
    if (rows.length > 0) list.focus();
    else inputs[0]?.focus();
  }

  $client(() => {
    before = list.childElementCount;
  });
  $effect(() => {
    if (rows.length < before) refocus();
    before = rows.length;
    return () => list.blur();
  });

  return (
    <div id={id}>
      <ul ref={list}>{rows.map((row) => <Row key={row.id} name={row.name} />)}</ul>
      {labels.map((label) => <input ref={inputs} aria-label={label} />)}
      <button type="button" onClick={() => { config.size = "m"; list.focus(); more.refresh(); }}>{more.value}</button>
    </div>
  );
}

export function Sizes() {
  let size = $state("s");
  return <form><Size.Provider value={{ size }}><List labels={["a"]} /></Size.Provider></form>;
}
`,
    });
    assert.deepEqual(await run(root), { code: 0, out: "", err: "" });
  });

  test("the script of a row is the same beside its list as in a file of its own", async () => {
    const row = `function Row({ name }: { name: string }) {
  return <li><b>{name}</b></li>;
}
`;
    const list = `export function List() {
  const list = $ref<HTMLUListElement>();
  let rows = $state<string[]>([]);
  $effect(() => {
    if (rows.length > 0) list.focus();
  });
  return <div><button type="button" onClick={() => (rows = [...rows, "a"])}>Add</button><ul ref={list}>{rows.map((row) => <Row key={row} name={row} />)}</ul></div>;
}
`;
    const script = async (name: string, files: Readonly<Record<string, string>>): Promise<string> => {
      const root = site(name, { ...files, "src/pages/index.tsx": 'import { List } from "../components/list";\nexport default function Page() {\n  return <main><List /></main>;\n}\n' });
      assert.deepEqual((await run(root, "build")).code, 0);
      const folder = join(root, "dist", "_stato");
      return readdirSync(folder).filter((file) => file.endsWith(".js")).map((file) => readFileSync(join(folder, file), "utf8")).join("\n");
    };
    const apart = await script("check-row-apart", { "src/components/row.tsx": `export ${row}`, "src/components/list.tsx": `import { Row } from "./row";\n${list}` });
    assert.equal(await script("check-row-beside", { "src/components/list.tsx": `${row}\n${list}` }), apart);
  });

  test("an error that only the script of a row shows is the one error", async () => {
    const root = site("check-row-error", {
      "src/lib/base.ts": 'import { basename } from "node:path";\nexport const base = (path: string): string => basename(path);\n',
      "src/components/list.tsx": `import { base } from "../lib/base";
function Row({ name }: { name: string }) {
  return <li onClick={() => console.log(base(name))}>{name}</li>;
}
export function List() {
  let rows = $state<string[]>([]);
  return <div><button onClick={() => (rows = [...rows, "a/b"])}>Add</button><ul>{rows.map((row) => <Row key={row} name={row} />)}</ul></div>;
}
`,
    });
    writeFileSync(join(root, "tsconfig.json"), tsconfig.replace('"types": [', '"types": ["node", '));
    const { err } = await run(root);
    assert.match(err, /SS1134/);
    assert.doesNotMatch(err, /No matching export/);
  });

  test("a missing install is the one error of check, build and dev", async () => {
    const root = mkdtempSync(join(tmpdir(), "stato-missing-"));
    try {
      mkdirSync(join(root, "src", "pages"), { recursive: true });
      for (const [path, text] of [["tsconfig.json", tsconfig], ["stato.config.ts", config], ["src/pages/index.tsx", page]] as const) writeFileSync(join(root, path), text);
      const text = `The package statosphere is not installed in ${root}. Run npm install there.`;
      for (const command of ["check", "build", "dev"]) assert.deepEqual(await run(root, command), { code: 1, out: "", err: text });
      const { diagnostics } = await json(root);
      assert.deepEqual(diagnostics.map(({ code, message }) => [code, message]), [[null, text]]);
    } finally {
      rmSync(root, { recursive: true, force: true, maxRetries: 5 });
    }
  });
});
