import assert from "node:assert/strict";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { build } from "../src/build/index.ts";
import { explain } from "../src/cli/commands/explain.ts";
import { main } from "../src/cli/main.ts";
import { copySite, removeSite, repoRoot, writeSite } from "./helpers/site.ts";

const counter = readFileSync(new URL("explain-counter.txt", import.meta.url), "utf8");
const tsconfig = readFileSync(join(repoRoot, "examples", "site", "tsconfig.json"), "utf8");
const config = 'import { defineConfig } from "statosphere";\nexport default defineConfig({ site: "https://example.com" });\n';

const panel = `export function Panel({ label, items }: { label: string; items: { id: string }[] }) {
  let open = $state(false);
  let last = $state(
    label
      .trim(),
  );
  const field = $ref<HTMLInputElement>();

  $effect(() => {
    if (open) field.focus();
  });

  return (
    <section onKeyDown={() => (open = false)}>
      <button aria-expanded={open} onClick={() => (open = !open)}>Open</button>
      <input ref={field} />
      <p>Last: {last}</p>
      {open && <em>{label}</em>}
      {open ? <Note<string> of="n" /> : <b onClick={() => (last = label)}>{last}</b>}
      <ul>{items.map((item) => <li onClick={() => (last = item.id)}>x</li>)}</ul>
    </section>
  );
}

function Note<T>({ of }: { of: T }) {
  return <small>{String(of)}</small>;
}
`;

const page = (imports: string, body: string): string => `${imports}\nexport default function Page() {\n  return <main>${body}</main>;\n}\n`;

describe("stato explain", { concurrency: false }, () => {
  const sites: string[] = [];
  after(() => {
    for (const name of sites) removeSite(name);
  });

  const reference = (name: string): string => {
    sites.push(name);
    return copySite(name, join(repoRoot, "examples", "site"), ["node_modules", "dist", "package-lock.json"]);
  };

  const site = (name: string, files: Readonly<Record<string, string>>): string => {
    sites.push(name);
    return writeSite(name, { "tsconfig.json": tsconfig, "stato.config.ts": config, ...files });
  };

  const run = async (root: string, ...args: string[]): Promise<{ code: number; out: string; err: string }> => {
    const out: string[] = [];
    const err: string[] = [];
    const code = await main(["explain", ...args, "--config", join(root, "stato.config.ts")], {
      out: (line) => out.push(`${line}\n`),
      err: (line) => err.push(`${line}\n`),
    });
    return { code, out: out.join(""), err: err.join("") };
  };

  const part = (text: string, title: string): string | undefined => {
    const lines = text.split("\n");
    const from = lines.indexOf(`== ${title} ==`);
    if (from === -1) return undefined;
    const next = lines.findIndex((line, index) => index > from && /^== \w+ ==$/.test(line));
    return lines.slice(from + 1, next === -1 ? undefined : next).join("\n").trimEnd();
  };

  test("prints the five parts of a live component, the same on every run, and writes nothing", async () => {
    const root = reference("explain-counter");
    mkdirSync(join(root, "dist"));
    writeFileSync(join(root, "dist", "kept.txt"), "kept");
    const first = await run(root, "Counter");
    assert.equal(first.code, 0, first.err);
    assert.equal(first.err, "");
    assert.equal(first.out, counter);
    assert.equal((await run(root, "Counter")).out, first.out);
    assert.deepEqual(readdirSync(join(root, "dist")), ["kept.txt"]);
    assert.ok(!existsSync(join(root, "node_modules", ".cache", "statosphere")));
  });

  test("takes the current folder as the project without --config", async () => {
    const root = reference("explain-cwd");
    const out: string[] = [];
    const code = await explain(root, ["Counter"], {}, { out: (line) => out.push(`${line}\n`), err: (line) => out.push(line) });
    assert.equal(code, 0, out.join(""));
    assert.equal(out.join(""), counter);
  });

  test("prints a static component without an id or a client part", async () => {
    const { code, out, err } = await run(reference("explain-static"), "Heading");
    assert.equal(code, 0, err);
    assert.equal(part(out, "component"), "file: src/components/heading.tsx\nname: Heading\nid: none\nstatic");
    assert.equal(part(out, "markers"), "");
    assert.equal(part(out, "captures"), "");
    assert.match(part(out, "server") ?? "", /export function Heading\(/);
    assert.equal(part(out, "client"), undefined);
  });

  test("labels each marker with its uses and prints each capture on one line", async () => {
    const root = site("explain-panel", {
      "src/components/panel.tsx": panel,
      "src/pages/index.tsx": page('import { Panel } from "../components/panel.tsx";', '<Panel label="a" items={[]} />'),
    });
    const { code, out, err } = await run(root, "Panel");
    assert.equal(code, 0, err);
    assert.equal(
      part(out, "markers"),
      ["0 button binding handler", "1 input ref", "2 span binding", "3 em branch", "4 Note branch", "5 b binding handler branch", "6 li handler"].join("\n"),
    );
    assert.equal(part(out, "captures"), ["0 instance label .trim()", "1 instance label", "0 iteration item.id"].join("\n"));
    assert.match(part(out, "client") ?? "", /export function \$Panel\(\$root/);
    const note = await run(root, "Note");
    assert.equal(note.code, 0, note.err);
    assert.equal(part(note.out, "client"), undefined);
  });

  test("names a context that a provider may leave to the build, with the fields that are read", async () => {
    const root = site("explain-context", {
      "src/pages/_layout.tsx": 'import type { LayoutProps } from "statosphere";\nexport default function Layout({ children }: LayoutProps) {\n  return <html lang="en"><head><meta charset="utf-8" /></head><body>{children}</body></html>;\n}\n',
      "src/pages/index.tsx":
        'const Unit = $context<{ unit: string; label: string }>();\nfunction Row({ line }: { line: string }) {\n  const box = $use(Unit);\n  let open = $state(false);\n  return <li><button type="button" onClick={() => (open = line !== "")}>{line}</button><b hidden={!open}>{box.unit}</b></li>;\n}\nfunction List() {\n  let kept = $state(["a"]);\n  let unit = $state("kg");\n  return <Unit.Provider value={{ unit, label: "x" }}><ul onClick={() => ((kept = []), (unit = "g"))}>{kept.map((line) => <Row key={line} line={line} />)}</ul></Unit.Provider>;\n}\nexport default function Page() {\n  return <main><List /></main>;\n}\n',
    });
    const { code, out, err } = await run(root, "Row");
    assert.equal(code, 0, err);
    assert.equal(part(out, "captures"), "0 instance line\n1 instance box { unit }");
    const { report, diagnostics } = await build({ root });
    assert.deepEqual(diagnostics, []);
    assert.deepEqual(report?.pages[0]?.captures.find(({ component }) => component === "Row")?.fields, ["line", "box { unit }"]);
  });

  test("names the rows of a projection and the fields captured of its array", async () => {
    const { code, out, err } = await run(reference("explain-people"), "PeopleTable");
    assert.equal(code, 0, err);
    assert.match(part(out, "markers") ?? "", /^\d+ tr row$/m);
    assert.match(part(out, "captures") ?? "", /^0 instance people, of each item \{ .*name.* \}$/m);
  });

  test("names the template and the row of a client list among the markers", async () => {
    const root = site("explain-client-list", {
      "src/pages/index.tsx":
        'function Names() {\n  let names = $state(["a"]);\n  return <ul>{names.map((name) => <li key={name} onClick={() => (names = [name])}><b>{name}</b></li>)}</ul>;\n}\nexport default function Page() {\n  return <Names />;\n}\n',
    });
    const { code, out, err } = await run(root, "Names");
    assert.equal(code, 0, err);
    assert.equal(part(out, "markers"), "0 template\n1 li handler row\n2 b binding");
  });

  test("tells two components of one name apart by file, and renders nothing", async () => {
    const card = (text: string): string => `export function Card() {\n  return <p>${text}</p>;\n}\n`;
    const root = site("explain-shared", {
      "src/components/b.tsx": card("two"),
      "src/components/a.tsx": card("one"),
      "src/pages/index.tsx": 'import { Card } from "../components/b.tsx";\nimport { Card as Other } from "../components/a.tsx";\nexport default function Page() {\n  if (true) throw new Error("rendered");\n  return <main><Card /><Other /></main>;\n}\n',
    });
    const both = await run(root, "Card");
    assert.equal(both.code, 1);
    assert.equal(both.out, "");
    assert.equal(both.err, 'More than one component is named "Card". Name one of these:\n  src/components/a.tsx#Card\n  src/components/b.tsx#Card\n');
    const one = await run(root, "src/components/b.tsx#Card");
    assert.equal(one.code, 0, one.err);
    assert.match(part(one.out, "server") ?? "", /two/);
    const unknown = await run(root, "Cart");
    assert.equal(unknown.code, 1);
    assert.equal(unknown.out, "");
    assert.equal(
      unknown.err,
      'No component of a page is named "Cart". Name one of these:\n  src/components/a.tsx#Card\n  src/components/b.tsx#Card\n  src/pages/index.tsx#Page\n',
    );
  });

  test("lists two components of one name in one file once, explains the first and says the name is declared twice", async () => {
    const root = site("explain-twice", {
      "src/pages/index.tsx":
        "function Row() {\n  return <p>first</p>;\n}\nfunction List() {\n  const Row = () => <b>second</b>;\n  return <div><Row /></div>;\n}\nexport default function Page() {\n  return <main><Row /><List /></main>;\n}\n",
    });
    const unknown = await run(root, "Rows");
    assert.equal(unknown.code, 1);
    assert.equal(
      unknown.err,
      'No component of a page is named "Rows". Name one of these:\n  src/pages/index.tsx#Row\n  src/pages/index.tsx#List\n  src/pages/index.tsx#Page\n',
    );
    for (const name of ["Row", "src/pages/index.tsx#Row"]) {
      const { code, out, err } = await run(root, name);
      assert.equal(code, 0, err);
      assert.equal(part(out, "component"), "file: src/pages/index.tsx\nname: Row\nid: none\nstatic");
      assert.equal(err, '"Row" is declared 2 times in src/pages/index.tsx. This is the first; rename the other to explain it.\n');
    }
  });

  test("explains the live one of two components of one name when it is the first", async () => {
    const root = site("explain-twice-live", {
      "src/pages/index.tsx":
        "export function Row() {\n  let n = $state(0);\n  return <button onClick={() => (n += 1)}>{n}</button>;\n}\nfunction List() {\n  const Row = () => <b>second</b>;\n  return <div><Row /></div>;\n}\nexport default function Page() {\n  return <main><Row /><List /></main>;\n}\n",
    });
    const { code, out, err } = await run(root, "Row");
    assert.equal(code, 0, err);
    assert.match(part(out, "component") ?? "", /\nlive$/);
    assert.match(err, /^"Row" is declared 2 times/);
  });

  test("does not explain a behaviour", async () => {
    const root = reference("explain-behaviour");
    for (const name of ["carousel", "src/components/carousel.client.ts", "src/components/carousel.client.ts#default"]) {
      const { code, out, err } = await run(root, name);
      assert.equal(code, 1);
      assert.equal(out, "");
      assert.equal(err, "src/components/carousel.client.ts is a behaviour. A behaviour is not a component and is not explained.\n");
    }
  });

  test("prints a compile error as stato check does and exits with code 1", async () => {
    const root = site("explain-error", {
      "src/pages/index.tsx": 'export default function Page() {\n  let items = $state<string[]>([]);\n  return <button onClick={() => items.push("x")}>{items.length}</button>;\n}\n',
    });
    const { code, out, err } = await run(root, "Page");
    const checked: string[] = [];
    assert.equal(await main(["check", "--config", join(root, "stato.config.ts")], { out: () => {}, err: (line) => checked.push(`${line}\n`) }), 1);
    assert.equal(code, 1);
    assert.equal(out, "");
    assert.match(err, /^SS1102 {2}src\/pages\/index\.tsx:3:\d+$/m);
    assert.equal(err, checked.join(""));
  });

  test("prints a syntax error at its place", async () => {
    const root = site("explain-syntax", { "src/pages/index.tsx": "export default function Page() {\n  return <main>;\n}\n" });
    const { code, out, err } = await run(root, "Page");
    assert.equal(code, 1);
    assert.equal(out, "");
    assert.match(err, /^src\/pages\/index\.tsx:\d+:\d+/);
  });

  test("takes one name and --config only", async () => {
    const root = reference("explain-arguments");
    for (const args of [[], ["Counter", "Tabs"]]) {
      const { code, err } = await run(root, ...args);
      assert.equal(code, 1);
      assert.match(err, /^stato explain takes one name/);
    }
    const { code, err } = await run(root, "Counter", "--port", "1");
    assert.equal(code, 1);
    assert.match(err, /--port/);
  });
});
