import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { build } from "../src/build/index.ts";
import { pageEntry } from "../src/build/entry.ts";
import { defaults } from "../src/config/defaults.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const months = (scope = "", first = "", second = ""): string => `import { label } from "../label";
${scope}
export function Day({ day, onPick }: { day: number; onPick?: (day: number) => void }) {
  let seen = $state(false);
  return <button type="button" data-seen={seen} onPointerEnter={() => (seen = true)} onClick={() => { ${first} onPick?.(day); }}>{day}</button>;
}
export function Month() {
  let picked = $state(1);
  return <div><Day day={1} onPick={(day) => (picked = day)} /><output onClick={() => { ${second} picked = 0; }}>{label(picked)}</output></div>;
}
export function Today() {
  let on = $state(false);
  return <b onClick={() => (on = !on)}>{on ? "today" : "now"}</b>;
}
`;
const page = (jsx: string): string => `import { Day, Month, Today } from "../components/month";\nvoid [Day, Month, Today];\nexport default () => <main>${jsx}</main>;\n`;
const label = 'export const label = (day: number): string => "day ".concat(String(day));\n';

describe("what stands in a late component", () => {
  const names: string[] = [];
  after(() => names.forEach((name) => void removeSite(name)));
  const built = async (name: string, module: string, pages: Readonly<Record<string, string>>) => {
    names.push(name);
    const root = writeSite(name, { ...devFiles, "src/label.ts": label, "src/components/month.tsx": module, ...pages });
    const { diagnostics, report } = await build({ root, workers: 1 });
    assert.deepEqual(diagnostics, []);
    const read = (path: string): string => readFileSync(join(root, "dist", path), "utf8");
    const files = (html: string) => {
      const entry = /<script type="module">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? "";
      const first = [...entry.matchAll(/from"\/([^"]+)"/g)].map(([, path]) => path as string);
      const reach = (path: string): string[] => [path, ...[...read(path).matchAll(/from"\.\/([^"]+)"/g)].flatMap(([, next]) => reach(`_stato/${next}`))];
      const table: string[] = JSON.parse(/U=(\[[^\]]*\])/.exec(entry)?.[1] ?? "[]");
      const late = [...entry.matchAll(/[a-z]{4}:(?:"(\/_stato[^"]+)"|\[(\d+))/g)].map(([, url, at]) => (url ?? table[Number(at)] ?? "").slice(1));
      const later = Object.fromEntries(late.map((path) => [/_stato\/(.*)-[^-]*$/.exec(path)?.[1] ?? "", [...new Set(reach(path))].map(read).join("\n")]));
      return { entry, first: [...new Set(first.flatMap(reach))].map(read).join("\n"), later };
    };
    return { report, html: read("index.html"), ...files(read("index.html")) };
  };

  test("is in no script that the page starts with", async () => {
    const { html, first, entry, later, report } = await built("nested-load-report", months(), { "src/pages/index.tsx": page('<Month load="visible" />') });
    const [, month] = /<div data-c="([a-z]+)" data-l="visible">/.exec(html) ?? [];
    assert.match(html, new RegExp(`<button type="button"[^>]* data-w="${month}"[^>]*>1</button>`));
    assert.equal(first, "");
    assert.doesNotMatch(entry, /import [a-z]/);
    assert.deepEqual(Object.keys(later).sort(), ["month_day", "month_month"]);
    assert.equal(report.pages[0]?.scriptBytes, Buffer.byteLength(entry));
  });

  test("is not there because another component of its module is", async () => {
    const { first, later } = await built("nested-load-split", months("const log: string[] = [];", "log.push('a');", "log.push('b');"), { "src/pages/index.tsx": page('<Today /><Month load="visible" />') });
    assert.match(first, /today/);
    assert.doesNotMatch(first, /pointerenter|"day "|log|\.push/);
    assert.match(later["month_month"] ?? "", /"day "/);
    assert.doesNotMatch(later["month_month"] ?? "", /pointerenter|today/);
    const [array] = /[A-Za-z_$]+=\[\]/.exec(later["month_day"] ?? "") ?? [];
    assert.ok(array !== undefined && later["month_month"]?.includes(array), "both use the one array of the module");
  });

  test("is not there because an eager component of another module reads a constant beside it", async () => {
    const { first, later } = await built("nested-load-reader", `${months('export const names = ["mon", "tue"];\nexport default function days() { return 7; }', "names.push('a');", "")}`, {
      "src/components/reader.tsx": 'import days, { names } from "./month";\nexport function Reader() {\n  let n = $state(0);\n  return <i onClick={() => (n = (n + 1) % names.length % days())}>{names[n]}</i>;\n}\n',
      "src/pages/index.tsx": 'import { Reader } from "../components/reader";\nimport { Month } from "../components/month";\nexport default () => <main><Reader /><Month load="visible" /></main>;\n',
    });
    assert.match(first, /"mon"/);
    assert.doesNotMatch(first, /pointerenter|"day "|today/);
    assert.deepEqual(Object.keys(later).sort(), ["month_day", "month_month"]);
  });

  test("is not there because an eager component of another module returns one beside it", async () => {
    const { first, later } = await built("nested-load-core", months(), {
      "src/components/titled.tsx": 'import { Today } from "./month";\nexport function Titled() {\n  $effect(() => console.log("titled"));\n  return <Today />;\n}\n',
      "src/pages/index.tsx": 'import { Titled } from "../components/titled";\nimport { Month } from "../components/month";\nexport default () => <main><Titled /><Month load="visible" /></main>;\n',
    });
    assert.match(first, /titled/);
    assert.match(first, /today/);
    assert.doesNotMatch(first, /pointerenter|"day "/);
    assert.deepEqual(Object.keys(later).sort(), ["month_day", "month_month"]);
  });

  test("shares the script of its module where the module assigns a name of its own", async () => {
    const { first, entry } = await built("nested-load-whole", months("let times = 0;", "times += 1;", "times += 2;"), { "src/pages/index.tsx": page('<Today /><Month load="visible" />') });
    assert.match(first, /today/);
    assert.match(first, /pointerenter/);
    assert.match(entry, /^import \{\w+ as a\} from"|^import\{\w+ as a\}from"/);
    assert.match(entry, /H=\{[a-z]{4}:"\w+"/);
    const files = readdirSync(join(import.meta.dirname, "..", ".tmp", "nested-load-whole", "dist", "_stato"));
    assert.equal(files.filter((name) => name.endsWith(".js")).length, 1, "no file that only names an export of another");
  });

  test("leaves no file that only names an export where a package in CommonJS adds a chunk of helpers", async () => {
    const { first, entry } = await built("nested-load-helpers", months("let times = 0;", "times += 1;", "times += 2;"), {
      "src/old.cjs": "exports.double = (value) => value * 2;\n",
      ...Object.fromEntries(["one", "two"].map((name) => [`src/components/${name}.tsx`, `import { double } from "../old.cjs";\nexport function ${name === "one" ? "One" : "Two"}() {\n  let n = $state(1);\n  return <i onClick={() => (n = double(n))}>{n}</i>;\n}\n`])),
      "src/old.d.cts": "export declare const double: (value: number) => number;\n",
      "src/pages/index.tsx": page("<Month />"),
      "src/pages/old.tsx": 'import { One } from "../components/one";\nimport { Two } from "../components/two";\nexport default () => <main><One /><Two /></main>;\n',
    });
    assert.doesNotMatch(first, /as default/);
    assert.doesNotMatch(first, /__esModule/);
    assert.equal(new Set([...entry.matchAll(/from"([^"]+)"/g)].map(([, url]) => url)).size, 1);
  });

  test("is fetched with all its chunks at once, for the bytes of their addresses and 50 more", () => {
    const { load } = defaults();
    const chunks = new Map([["aaaa", "/_stato/a.js"], ["bbbb", "/_stato/b.js"]]);
    const components = [{ id: "aaaa", load: "eager" }, { id: "bbbb", load: "idle" }];
    const entry = (needs: readonly string[], form = {}): string => pageEntry(components, chunks, load, { ...form, imports: new Map([["/_stato/a.js", ["/_stato/shared.js"]], ["/_stato/b.js", needs]]) }) ?? "";
    for (const form of [{}, { nested: true }, { shared: true }]) {
      const plain = pageEntry(components, chunks, load, form) ?? "";
      assert.equal(entry([], form), plain);
      assert.equal(entry(["/_stato/shared.js"], form), plain, "the first script has it");
      const deep = entry(["/_stato/c.js", "/_stato/shared.js"], form);
      assert.ok(deep.includes('U=["/_stato/b.js","/_stato/c.js"],L={bbbb:[0,1]},'), deep);
      const added = deep.length - plain.length - ',"/_stato/c.js"'.length;
      assert.ok(added <= 50, `${added} bytes`);
    }
  });

  test("adds to the entry only of a page that has it", () => {
    const { load } = defaults();
    const all = ["eager", "visible", "idle", "interact", "media", "within"].map((name, index) => ({ id: `aaa${index}`, load: name }));
    const chunks = new Map(all.map(({ id }) => [id, `/_stato/some_component-1A2B3C4${id.at(-1)}.js`]));
    const five = all.slice(0, 5);
    for (const shared of [false, true]) {
      const size = (components: typeof all, nested: boolean): number => (pageEntry(components, chunks, load, { shared, nested }) ?? "").length;
      const address = `,aaa5:"${chunks.get("aaa5")}"`.length;
      const added = size(all, true) - size(five, false) - address;
      assert.ok(added <= 550, `${added} bytes`);
    }
  });
});
