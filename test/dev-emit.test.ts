import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { findSourceMap, SourceMap } from "node:module";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { sourceMap } from "../src/compiler/sourcemap.ts";
import { openEmitter } from "./helpers/emit.ts";
import { removeSite, repoRoot } from "./helpers/site.ts";

const counter = readFileSync(join(repoRoot, "fixtures", "counter", "input.tsx"), "utf8");
const tabs = readFileSync(join(repoRoot, "fixtures", "tabs", "input.tsx"), "utf8");
const panel = `export function Panel() {
  let open = $state(false);
  let rows = $state<string[]>([]);
  return (
    <div>
      <button onClickCapture={() => { open = !open; rows = [...rows, "x"]; }}>Toggle</button>
      <p hidden={!open}>Text</p>
      <output>{rows.length}</output>
    </div>
  );
}
`;

const effects = `export function Watch() {
  let n = $state(0);
  $client(() => {
    setInterval(() => (n += 1), 1000);
  });
  $client(async () => {
    await 0;
  });
  $effect(() => {
    document.title = String(n);
    return () => console.log("clean");
  });
  return <output>{n}</output>;
}
`;

const events = readFileSync(join(repoRoot, "fixtures", "events", "input.tsx"), "utf8");

const branches = `export function Panels({ rows }: { rows: string[] }) {
  let open = $state(false);
  let n = $state(0);
  return (
    <section>
      <button onClick={() => { open = !open; n += 1; }}>Toggle</button>
      {open && <p title="t">{n}</p>}
      <ul>{rows.map((row) => <li>{row}{open ? <b>{n}</b> : <i>shut</i>}</li>)}</ul>
    </section>
  );
}
`;

const list = `export function List() {
  let names = $state<string[] | null>(null);
  return <ul onClick={() => (names = ["a"])}>{names?.map((name) => <li key={name}>{name}</li>)}</ul>;
}
`;

const links = `export function Link() {
  let to = $state<string | null>("/a/");
  let face = $state("/a.png");
  return (
    <p onClick={() => { to = null; face = "/b.png"; }}>
      <a href={to}>A</a>
      <img src={face} alt="" />
    </p>
  );
}
`;

const waits = `export function Late() {
  let n = $state(0);
  const poll = async () => {
    try {await fetch("/a");} catch {n = 1;} finally { setTimeout(poll, 5); }
  };
  return (
    <p>
      <button onClick={async () => { n = await fetch("/b").then((r) => r.status); setInterval(poll, 9); }}>B</button>
      <button onClickCapture={async () => (n = n + (await fetch("/c")).status)}>C</button>
      <button onClickCapture={async () => await fetch(await 0)}>D</button>
      <button onClickCapture={async () => { for await (const x of []) { await 0; } }}>E</button>
      {n}
    </p>
  );
}
export function Quiet() {
  $client(async () => { await 0; setInterval(() => {}, 9); });
  return <p />;
}
`;

const emitter = openEmitter("dev-emit", {
  "report.ts": "export function report(line: string): void {\n  console.log(line);\n}\n",
  "events.tsx": events,
  "branches.tsx": branches,
  "waits.tsx": waits,
  "links.tsx": links,
  "shared.tsx": 'export const cart = $store({ lines: [] as string[] });\nexport function Size() {\n  return <b>{cart.lines.length}</b>;\n}\nexport function Clear() {\n  return <button onClick={() => (cart.lines = [])}>{cart.lines.length}</button>;\n}\n',
  "list.tsx": list,
  "texts.tsx": 'export function Texts() {\n  let open = $state(true);\n  let word = $state("a");\n  return <p onClick={() => { open = !open; word += "b"; }}>{[0, 1].map((at) => <b>{open && <i>{word + String(at)}</i>}<u>{word}</u></b>)}</p>;\n}\n',
  "effects.tsx": effects, "counter.tsx": counter, "tabs.tsx": tabs, "panel.tsx": panel });
after(() => {
  emitter.close();
  removeSite("dev-emit");
});

const code = (file: string): string => emitter.emit(file, { dev: true }).client?.code ?? "";

describe("the dev form of the client variant", () => {
  test("a check on a binding inside a branch runs only while its side is in, and `$find` reports a side before it is used", () => {
    const text = code("branches.tsx");
    const id = emitter.emit("branches.tsx", { dev: true }).model?.components[0]?.id;
    assert.ok(text.includes(`  $find("${id}", [[1, $t1]]);\n  const $e1 = $t1.content.firstElementChild;\n`));
    assert.ok(text.includes(`  if ($on1) {\n    $same($e1, "${id}", 0, ($copy) => {\n      $text($copy, n);\n    });\n  }\n`));
    assert.ok(text.includes(`    if ($i2 === 0) {\n      $same($e2, "${id}", 1, ($copy) => {\n        $text($copy, n);\n      });\n    }\n    return ($mask) => {`));
    assert.ok(text.includes(`$find("${id}", [[0, $e0]]);`));
  });

  test("the function that writes the texts stands before the lookups, whose checks call it", () => {
    const text = code("texts.tsx");
    const [declared, check, flush] = ["const $text = ", "$text($copy, ", "const $flush = "].map((part) => text.indexOf(part)) as [number, number, number];
    assert.ok(declared !== -1 && declared < check && check < flush, text);
  });

  test("ids are the component name and the build id, and markers have a dot", () => {
    const build = emitter.emit("counter.tsx").model?.components[0]?.id;
    const { model, server } = emitter.emit("counter.tsx", { dev: true });
    const id = model?.components[0]?.id;
    assert.equal(id, `Counter_${build}`);
    assert.ok(server.code.includes(` data-r=\\"${id}.0\\"`));
    assert.ok(code("counter.tsx").includes(JSON.stringify(`[data-r="${id}.0"]`)));
  });

  test("what a component reads of a store is frozen by the name the author gave it", () => {
    const text = code("shared.tsx");
    assert.equal(text.split("$freeze([cart.lines]);").length - 1, 2);
    assert.doesNotMatch(text, /\$freeze\(\[\$/);
  });

  test("every listener has the signal, and the function returns a dispose function", () => {
    const text = code("panel.tsx");
    assert.match(text, /addEventListener\("click", \(\) => \{[\s\S]*?\}, \{ capture: true, signal: \$stop\.signal \}\)/);
    assert.match(text, /\n {2}return \(\) => \$stop\.abort\(\);\n\}\n$/);
    for (const file of ["counter.tsx", "tabs.tsx"]) {
      const all = code(file).split("addEventListener(").length - 1;
      assert.equal(code(file).split("signal: $stop.signal }").length - 1, all, file);
    }
  });

  test("a passive listener has the signal beside `passive`, after `capture`", () => {
    const text = code("events.tsx");
    assert.match(text, /addEventListener\("wheel", \(e\) => \{[\s\S]*?\n {2}\}, \{ passive: true, signal: \$stop\.signal \}\);/);
    assert.match(text, /addEventListener\("touchmove", \(\) => \{[\s\S]*?\n {2}\}, \{ capture: true, passive: true, signal: \$stop\.signal \}\);/);
    assert.match(text, /\$root\.addEventListener\("wheel", \(\$ev\) => \{[\s\S]*?\n {2}\}, \{ passive: false, signal: \$stop\.signal \}\);/);
    assert.ok(text.includes('$e0.addEventListener("load", $f0, { signal: $stop.signal });'));
    assert.ok(text.includes('$el.addEventListener("load", $f0, { signal: $stop.signal });'));
    assert.equal(text.split("signal: $stop.signal }").length, text.split("addEventListener(").length);
  });

  test("state is frozen after it is declared and at the start of the flush", () => {
    const text = code("panel.tsx");
    assert.equal(text.split("$freeze([open, rows]);").length - 1, 2);
    assert.ok(text.indexOf("$freeze([open, rows]);") < text.indexOf("const $flush"));
    assert.match(text, /const \$flush = \$me\.bind\(\(\) => \{\n {4}\$freeze/);
  });

  test("each binding is compared, each hidden binding is watched, and each single element is looked for", () => {
    const text = code("panel.tsx");
    assert.match(text, /\$find\("Panel_[a-z]{4}", \[\[0, \$e0\], \[1, \$e1\], \[2, \$e2\]\]\);/);
    assert.match(text, /\$same\(\$e1, "Panel_[a-z]{4}", 0, \(\$copy\) => \{\n\s+\$copy\.hidden = !open;/);
    assert.match(text, /\$same\(\$e2, "Panel_[a-z]{4}", 1, \(\$copy\) => \{\n\s+\(\$copy\.childNodes\[1\] \? \$copy : \$copy\.lastChild \|\| \$copy\)\.textContent = rows\.length;/);
    assert.equal(text.split("$shown($e1, ").length - 1, 2);
    assert.match(code("tabs.tsx"), /\.forEach\(\(\$el\) => \{\n\s+const i = \+\$el\.dataset\.i;\n\s+\$same\(\$el, /);
  });

  test("a URL attribute is compared through safeUrl, as the flush writes it", () => {
    const text = code("links.tsx");
    assert.match(text, /^import \{ \$find, .* \} from "stato:dev";\nimport \{ safeUrl as \$safeUrl \} from "stato:helper\/safe-url";\n/);
    assert.match(text, /\$same\(\$e1, "Link_[a-z]{4}", 1, \(\$copy\) => \{\n\s+\{ const \$u = \$safeUrl\(face, 1\); \$u === \$copy\.getAttribute\("src"\) \|\| \$copy\.setAttribute\("src", \$u\); \}/);
    assert.ok(text.includes('(to ?? false) === false ? $copy.removeAttribute("href") : $copy.setAttribute("href", $safeUrl('));
  });

  test("the keys of a list are checked before its rows are made, its template is looked for and its row is not compared", () => {
    const text = code("list.tsx");
    assert.match(text, /\{\n {6}\$items0 = \(names\) \?\? \[\];\n {6}\$keys\("List_[a-z]{4}", 0, \$items0\.map\(\$k0\)\);\n {6}\$list0\(0\);/);
    assert.match(text, /\$find\("List_[a-z]{4}", \[\[0, \$t0\]\]\);/);
    assert.match(text, /querySelector\("\[data-t=\\"List_[a-z]{4}\.0\\"\]"\)/);
    assert.doesNotMatch(text, /\$same\(/);
  });

  test("dispose ends the flush first and then runs the cleanups of the effects", () => {
    const text = code("effects.tsx");
    assert.match(
      text,
      /\n {2}return \(\) => \{\n {4}\$stop\.abort\(\);\n {4}\$busy = 1;\n {4}\$u0\?\.\(\$u0 = undefined\);\n {2}\};\n\}\n$/,
    );
    assert.doesNotMatch(text, /\$c\d/);
    const build = emitter.emit("effects.tsx").client?.code ?? "";
    assert.match(build, /\$u0 = \(\) => console\.log\("clean"\);/);
  });

  test("a flush with effects freezes state at each pass and ends after the last pass the dev checks allow", () => {
    const text = code("effects.tsx");
    assert.match(text, /do \{\n {8}\$by = undefined;\n {8}\$freeze\(\[n\]\);/);
    assert.match(text, /while \(\$dirty && !\$loop\("Watch_[a-z]{4}", \+\+\$pass, \$by\)\);/);
    assert.match(text, /if \(\$dirty\) \$by \?\?= 0;/);
  });

  test("the flush runs as the instance, and so does the code after each `await`, in a `catch` and a `finally` too", () => {
    const text = code("waits.tsx");
    assert.match(text, /import \{ \$find, \$freeze, \$instance, \$keys, \$loop, \$same, \$shown, \$signal \} from "stato:dev";/);
    assert.match(text, /export function \$Late\(\$root\) \{\n {2}const \$me = \$instance\(\);\n/);
    assert.match(text, /const \$flush = \$me\.bind\(\(\) => \{\n[\s\S]*?\n {2}\}\);\n/);
    const near = (needle: string): string => text.split("\n").find((line) => line.includes(needle)) ?? "";
    assert.equal(near("const poll").trim(), "const poll = async () => { const $run = $me.enter(); try { try {");
    assert.equal(near('"/a"').trim(), 'try {$run.back(await $run.leave(fetch("/a")));} catch { $run.back();n = 1;} finally { $run.back(); setTimeout(poll, 5); }');
    assert.equal(near("$flush(); } } finally").trim(), "} finally { $flush(); } } finally { $run.leave(); } };");
    assert.ok(text.includes('n = $run.back(await $run.leave(fetch("/b").then((r) => r.status))); setInterval(poll, 9);'));
    assert.ok(text.includes('{ const $run = $me.enter(); try { return $flush((n = n + ($run.back(await $run.leave(fetch("/c")))).status)); } finally { $run.leave(); } }'));
    assert.ok(text.includes("return $run.back(await $run.leave(fetch($run.back(await $run.leave(0)))));"));
    assert.ok(text.includes("async () => { for await (const x of []) { await 0; } }"));
    assert.ok(text.includes("(async () => { const $run = $me.enter(); try { $run.back(await $run.leave(0)); setInterval(() => {}, 9); } finally { $run.leave(); } })();"));
  });

  test("a build has none of it", () => {
    const text = emitter.emit("panel.tsx").client?.code ?? "";
    const waiting = emitter.emit("waits.tsx").client?.code ?? "";
    assert.match(waiting, /await fetch\("\/a"\)/);
    for (const code of [text, waiting]) assert.doesNotMatch(code, /\$stop|\$freeze|\$same|\$shown|\$find|\$me|\$run|\$instance|\$keys|\$signal|stato:dev/);
  });
});

describe("the source map of a client variant", () => {
  const at = (text: string, needle: string): { line: number; column: number } => {
    const before = text.slice(0, text.indexOf(needle)).split("\n");
    return { line: before.length - 1, column: before.at(-1)?.length ?? 0 };
  };

  test("copied code maps to its own line and column, generated code to the component", () => {
    assert.equal(findSourceMap("none"), undefined);
    const client = emitter.emit("panel.tsx", { dev: true }).client;
    assert.ok(client !== undefined);
    const map = new SourceMap(JSON.parse(sourceMap("panel.tsx", panel, client.code, client.ranges)));
    const original = (needle: string): unknown => {
      const { line, column } = at(client.code, needle);
      const found = map.findEntry(line, column) as { originalLine: number; originalColumn: number };
      return { line: found.originalLine, column: found.originalColumn };
    };
    assert.deepEqual(original("open = !open"), at(panel, "open = !open"));
    assert.deepEqual(original('[...rows, "x"]'), at(panel, '[...rows, "x"]'));
    const declaration = at(panel, "function Panel");
    assert.equal((original("const $flush") as { line: number }).line, declaration.line);
    assert.equal((original("return () => $stop") as { line: number }).line, declaration.line);
  });
});
