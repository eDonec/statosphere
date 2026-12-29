import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, posix } from "node:path";
import { after, describe, test } from "node:test";
import { transform } from "esbuild";
import { type Node, type SourceFile, SyntaxKind, walk } from "../src/compiler/ts/nodes.ts";
import { openEmitter } from "./helpers/emit.ts";
import { repoRoot } from "./helpers/site.ts";

const cases: Record<string, string> = {
  "assignments.tsx": `export function Box() {
  let a = $state(1);
  let b = $state(1);
  let c = $state<number[]>([]);
  let on = $state(false);
  const all = () => {
    a = 2;
    b = 2;
    a += 1;
    b++;
    ++a;
    [a, b] = [b, a];
    ({ a, b } = { a: b, b: a });
    on = !on;
    c.length;
    c = [...c, a];
    let local = a;
    let log = 0;
    b = local;
    const next = log;
    a = next;
    log = b;
    [c] = [[]];
  };
  const chosen = (way: number) => {
    if (way === 1) a = 2;
    else b = 3;
    b = 4;
    if (way === 2) a = 3;
    b = 5;
    for (const n of c) a = n;
    b = 6;
    for (a of c) way = a;
    b = 7;
    while (a < 3) a += 1;
    b = 8;
    do a += 1;
    while (a < 9);
    (way);
    do a += 1;
    while (a < 9);
    b = 9;
    outer: for (;;) {
      a = 1;
      if (way) break outer;
      b = 1;
      continue;
    }
    switch (way) {
      case 1:
        a = 1;
        b = 1;
        break;
      default:
        b = 2;
        a = 2;
    }
    if (way === 3) return;
    a = 1;
    if (way === 4) return a;
    b = 1;
    if (way === 5) throw way;
    a = 1;
    debugger;
    b = 1;
    return b;
  };
  return <p onClick={() => { a = 1; b = 1; }} onFocus={() => chosen(1)}><button type="button" onClick={all}>Go</button>{a}{b}{c.length}{String(on)}</p>;
}
`,
  "waits.tsx": `async function get(n: number) {
  return n;
}
export function Box() {
  let a = $state(1);
  let b = $state(1);
  const go = async () => {
    a = 2;
    await get(a);
    b = 2;
    a = await get(1);
    try {
      b = 1;
      a = 1;
    } catch {
      a = 2;
      b = 3;
    } finally {
      a = 4;
      b = 4;
    }
    (await get(2)).toFixed();
    b = 5;
  };
  return <p><button type="button" onClick={go}>Go</button><i onClick={async () => { a = 1; await get(1); b = 2; }}>{a}</i>{b}</p>;
}
`,
  "effects.tsx": `import { note } from "./note.ts";
export function Box() {
  let a = $state(1);
  let b = $state(1);
  const twice = $derived(a * 2);
  const field = $ref<HTMLInputElement>();
  $effect(() => {
    a;
    b = 1;
    twice;
    b = twice;
    note(b);
    return () => {
      a = 1;
      b = 1;
    };
  });
  $client(() => {
    note(1);
    a = 5;
    field.focus();
    b = 5;
    field.value = "";
    (field as HTMLElement).blur();
  });
  return <p><input ref={field} /><button type="button" onClick={() => { a++; twice; b++; }}>Go</button>{a}{b}{twice}</p>;
}
`,
  "removed.tsx": `import { note } from "./note.ts";
import { shape } from "./shape.ts";
const words = ["a"];
type Pair = [number, number];
[1].forEach((n) => words.push(String(n)));
export function Box({ list }: { list: string[] }) {
  const kept: string[] = [];
  let a = $state(1);
  (list[0] ?? "").trim();
  kept.push("a");
  $effect(() => {
    note(a);
  });
  (list[1] ?? "").trim();
  kept.push("b");
  $client(() => note(2));
  [1, 2].forEach((n) => kept.push(String(n)));
  const id = $id();
  \`\${id}\`.trim();
  return <p id={id} title={shape(kept)}><button type="button" onClick={() => a++}>{a}</button></p>;
}
`,
  "stores.tsx": `import { cart } from "./cart.ts";
export const own = $store({ n: 0, m: 0 });
[1].at(0);
export function Box() {
  let a = $state(1);
  const go = () => {
    cart.n = 1;
    a = cart.n;
    cart.m++;
    own.n += 1;
    a = 2;
    [cart.n, a] = [a, cart.n];
    own.m = 1;
  };
  return <p><button type="button" onClick={go}>Go</button>{cart.n}{cart.m}{own.n}{own.m}{a}</p>;
}
`,
  "cart.ts": "export const cart = $store({ n: 0, m: 0 });\n",
  "note.ts": "export function note(value: unknown) {\n  console.log(value);\n}\n",
  "shape.ts": "export const shape = (list: string[]) => list.join();\n",
  "props.tsx": `export function Box({ n, onPick }: { n: number; onPick?: (n: number) => void }) {
  let a = $state(n);
  let b = $state(0);
  const go = () => {
    onPick?.(a);
    a = 1;
    onPick;
    b = 2;
    let c = n;
    a = c;
  };
  return <button type="button" onClick={go}>{a}{b}{n}</button>;
}
export function Outer() {
  let a = $state(1);
  let b = $state(1);
  return <div><Box n={a} onPick={(n) => { a = n; b = n; }} />{b}</div>;
}
`,
  "rows.tsx": `function Row({ name }: { name: string }) {
  let open = $state(false);
  let count = $state(0);
  $effect(() => {
    open;
    count = 1;
    name;
    count = 2;
  });
  return <li><button type="button" onClick={() => { open = !open; count++; }}><b>{name}</b><i>{count}</i></button></li>;
}
export function List() {
  let names = $state(["a"]);
  let last = $state("");
  return <div><ul>{names.map((name) => <Row key={name} name={name} />)}</ul><ol>{names.map((name) => <li key={name} onClick={() => { last = name; names = [...names, name]; }}>{name}</li>)}</ol>{last}</div>;
}
`,
};

const sourcesIn = (folder: string): string[] =>
  readdirSync(join(repoRoot, folder), { withFileTypes: true }).flatMap((entry) => {
    const path = `${folder}/${entry.name}`;
    if (entry.isDirectory()) return /^(?:node_modules|dist|\..+)$/.test(entry.name) || path === "fixtures/diagnostics" ? [] : sourcesIn(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
const found: Record<string, string> = Object.fromEntries([
  ...["fixtures", "examples"].flatMap((folder) =>
    sourcesIn(folder)
      .filter((path) => folder === "examples" || !/(?:server|client|parts)\.ts$/.test(path))
      .map((path) => [path, readFileSync(join(repoRoot, path), "utf8").replaceAll("\r\n", "\n")] as const),
  ),
  ...Object.entries(cases).map(([name, text]) => [`cases/${name}`, text] as const),
]);

const endings = ["", ".tsx", ".ts", "/index.tsx", "/index.ts"];
const inputs = Object.fromEntries(
  Object.entries(found).map(([path, text]) => [
    path,
    text.replace(/(from |import )"(\.\.?\/[^"]*)"/g, (whole, before: string, specifier: string) => {
      const ending = endings.find((end) => posix.join(posix.dirname(path), specifier) + end in found);
      return ending === undefined ? whole : `${before}"${specifier}${ending}"`;
    }),
  ]),
);

const under = (folder: string, files: Readonly<Record<string, string>>): [string, string][] => Object.entries(files).map(([path, text]) => [`${folder}/${path}`, text]);

interface Holder {
  statements?: readonly Node[];
  thenStatement?: Node;
  elseStatement?: Node;
  statement?: Node;
}

const isEmpty = (node: Node): boolean => node.end - node.getStart() === 1;

// A space keeps every offset, and a semicolon that JavaScript needs goes to the line it protects.
function withoutSemicolons(tree: SourceFile): string {
  const text = tree.text.split("");
  walk(tree, (node) => {
    const { statements = [], thenStatement, elseStatement, statement } = node as Holder;
    for (const { end } of [...statements, thenStatement, elseStatement, statement].filter((found) => found !== undefined && !isEmpty(found) && !holdsBody(found)) as Node[]) {
      if (tree.text[end - 1] !== ";") continue;
      const rest = tree.text.slice(end);
      const gap = /^(?:\s|\/\/.*|\/\*[\s\S]*?\*\/)*/.exec(rest)?.[0] ?? "";
      const next = rest.slice(gap.length);
      const joins = /^(?:[([`/]|\+(?!\+)|-(?!-))/.test(next);
      if (next !== "" && !next.startsWith("}") && !gap.includes("\n")) continue;
      text[end - 1] = " ";
      if (joins) text[end + gap.length - 1] = ";";
    }
    return undefined;
  });
  return text.join("");
}

function holdsBody(node: Node): boolean {
  const { thenStatement, statement } = node as Holder;
  return thenStatement !== undefined || (statement !== undefined && node.kind !== SyntaxKind.DoStatement);
}

const plain = openEmitter("line-breaks-plain", inputs);
const stripped = Object.fromEntries(Object.keys(inputs).map((path) => [path, withoutSemicolons(plain.session.tree(join(repoRoot, ".tmp/line-breaks-plain", path)))]));
plain.close();
const emitter = openEmitter("line-breaks", Object.fromEntries([...under("a", inputs), ...under("b", stripped)]));

after(() => emitter.close());

const minified = async (code: string): Promise<string> => {
  const same = code.replace(/\b[ab]\/(?=(?:fixtures|examples|cases)\/)/g, "").replace(/\$me\.keep\("(?:\\.|[^"\\])*"/g, '$me.keep(""');
  return (await transform(same, { loader: "tsx", jsx: "preserve", minify: true })).code;
};

async function outputs(folder: string, path: string): Promise<Record<string, string>> {
  const options = { file: path, pageModule: /pages\/|input\.tsx$/.test(path), rootLayout: /layout\.tsx$/i.test(path) };
  const { server, client, model, diagnostics } = emitter.emit(`${folder}/${path}`, options);
  const { client: dev } = emitter.emit(`${folder}/${path}`, { ...options, dev: true });
  const result: Record<string, string> = { diagnostics: diagnostics.map(({ code, start }) => `${code} ${start}`).join(), server: await minified(server.code) };
  if (client !== undefined) result.client = await minified(client.code);
  if (dev !== undefined) result.dev = await minified(dev.code);
  for (const { file, name } of (model?.components ?? []).flatMap(({ lists }) => lists).flatMap(({ parts }) => parts)) {
    result[`part ${name}`] = await minified(emitter.part(file.startsWith(`${folder}/`) ? file : `${folder}/${file}`, name).code);
  }
  return result;
}

describe("a line break ends a statement", () => {
  test("the inputs are compiled, and lose their semicolons", () => {
    assert.equal(stripped["cases/assignments.tsx"]?.match(/;$/gm), null);
    assert.ok(Object.keys(inputs).length > 150);
  });
  for (const path of Object.keys(inputs)) {
    test(`${path} compiles to the same code without its semicolons`, async () => {
      const [one, other] = [await outputs("a", path), await outputs("b", path)];
      if (path.startsWith("cases/")) assert.equal(one.diagnostics, "");
      assert.deepEqual(other, one);
    });
  }
});
