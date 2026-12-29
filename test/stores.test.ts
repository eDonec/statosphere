import assert from "node:assert/strict";
import { after, describe, test } from "node:test";
import { runInNewContext } from "node:vm";
import { finalisePage } from "../src/build/finalise.ts";
import { reflectScript } from "../src/build/reflect.ts";
import { headToken } from "../src/render/tokens.ts";
import { createContext, finish } from "../src/render/context.ts";
import { $reflects, $store } from "../src/render/store.ts";
import { openEmitter } from "./helpers/emit.ts";
import { removeSite } from "./helpers/site.ts";

const none = "is not supported.";
const shape = "A `$store` that is not `export const name = $store(initial, { … })` at module scope, with literal options,";

const refused: readonly (readonly [string, string, string])[] = [
  ["a store inside a function", "export function make() {\n  const s = $store({ a: 1 });\n  return s;\n}\n", shape],
  ["options in a variable", 'const options = { persist: "local", key: "a" } as const;\nexport const s = $store({ a: 1 }, options);\n', shape],
  ["a computed key", 'export const s = $store({ a: 1 }, { persist: "local", key: "a" + 1 });\n', shape],
  ["a `migrate` method", 'export const s = $store({ a: 1 }, { persist: "local", key: "a", migrate(old) { return old as { a: number }; } });\n', "A `migrate` written as a method, where `migrate: (old, version) => …` is compiled,"],
  ["a `reflect` attribute that is no `data-` name", 'export const s = $store({ a: "x" }, { reflect: { a: "class" } });\n', "A `reflect` attribute that is not a literal `data-` name in lower case"],
  ["a store used whole in a component", "export const s = $store({ a: 1 });\nexport function Box() {\n  return <b title={String(s.a)}>{JSON.stringify(s)}</b>;\n}\n", "A use of the store `s` other than `s.field` in a component"],
];

const emitter = openEmitter("stores-unit", {
  ...Object.fromEntries(refused.map(([, source], index) => [`refused/${index}.tsx`, source])),
  "cart.ts": 'export const cart = $store({ items: [] as string[] }, { persist: "session", key: "cart" });\nexport const theme = $store({ mode: "light" }, { reflect: { mode: "data-theme" } });\nexport const add = (item: string): void => {\n  cart.items = [...cart.items, item];\n};\n',
  "index.ts": 'export * from "./cart.ts";\n',
  "count.tsx": 'import { cart as basket } from "./index.ts";\n\nexport function Count() {\n  return <b hidden={basket.items.length === 0}>{basket.items.length}</b>;\n}\n\nexport function Still() {\n  return <p>x</p>;\n}\n',
  "theme.tsx": 'import { theme } from "./cart.ts";\n\nexport function Dark() {\n  return <button onClick={() => (theme.mode = "dark")}>Dark</button>;\n}\n',
});
after(() => {
  emitter.close();
  removeSite("stores-unit");
});

describe("what a store refuses", () => {
  refused.forEach(([name, , what], index) => {
    test(name, () => {
      assert.throws(
        () => emitter.refuse(`refused/${index}.tsx`, { pageModule: false }),
        (error: Error) => {
          assert.equal(error.message.slice(error.message.indexOf(": ") + 2), `${what} ${none}`);
          return true;
        },
      );
    });
  });
});

describe("a store in the compiler", () => {
  test("a module of stores keeps its code, with the helper in place of each call", () => {
    const { client, server } = emitter.emit("cart.ts", { pageModule: false });
    assert.match(client?.code ?? "", /export const cart = \$persist\(\{ items: \[\] as string\[\] \}, \(\) => sessionStorage, "cart", 1\);/);
    assert.match(client?.code ?? "", /export const theme = \$reflect\(\$store\(\{ mode: "light" \}\), \{"mode":"data-theme"\}\);/);
    assert.match(server.code, /import \{ \$store \} from "statosphere\/render";/);
  });

  test("a component that reads one is live through a re-export and another name, and its neighbour stays static", () => {
    const { model, client } = emitter.emit("count.tsx", { pageModule: false });
    assert.deepEqual(model?.components.map(({ name, live }) => [name, live]), [["Count", true], ["Still", false]]);
    assert.match(client?.code ?? "", /const \[, \$y0\] = basket\.\$;/);
  });

  test("only a component that names a store with reflect asks for the script", () => {
    assert.match(emitter.emit("theme.tsx", { pageModule: false }).server.code, /\$reflects\(\$ctx, theme\)/);
    assert.doesNotMatch(emitter.emit("count.tsx", { pageModule: false }).server.code, /\$reflects/);
  });
});

describe("a store in the build", () => {
  const site = { site: "https://example.com", base: "/", urls: "directory" as const, assetsDir: "_stato", routes: [] };

  test("holds its initial values, and nothing may assign it", () => {
    const initial = { items: [] as string[] };
    const store = $store(initial, { persist: "local", key: "a" });
    assert.deepEqual(store, initial);
    assert.throws(() => {
      store.items = ["a"];
    }, TypeError);
  });

  test("a page lists each store it mirrors once, and one with no reflect not at all", () => {
    const theme = $store({ mode: "light" }, { persist: "local", key: "theme", version: 3, reflect: { mode: "data-theme" } });
    const plain = $store({ a: 1 });
    const ctx = createContext(site);
    $reflects(ctx, theme, plain);
    $reflects(ctx, theme);
    assert.deepEqual(finish(ctx, "").usage.reflected, ['["localStorage","theme",3,[["mode","data-theme","light"]]]']);
  });

  test("the script stands after the head's own entries and before the stylesheets, and cannot be closed by a value", () => {
    const usage = { ...finish(createContext(site), "").usage, inline: { scripts: [], styles: [] }, head: "<title>x</title>", reflected: ['[null,"",1,[["a","data-a","</script>"]]]'] };
    const page = finalisePage(`<html><head>${headToken}</head><body></body></html>`, usage, { stylesheets: ["/a.css"], layout: "l", file: "f", expectedLayout: "l", preloads: [], entry: undefined });
    assert.ok(page.ok);
    assert.match(page.html, /<title>x<\/title><script>.*<\/script><link rel="stylesheet"/);
    assert.equal(page.html.match(/<\/script>/g)?.length, 1);
  });

  const run = (reflected: string[], stored: Record<string, string>, throws = false): Record<string, string> => {
    const set: Record<string, string> = {};
    const localStorage = {
      getItem(key: string) {
        if (throws) throw new Error("denied");
        return stored[key] ?? null;
      },
    };
    const self = { localStorage };
    const code = reflectScript(reflected);
    runInNewContext(code, { self, JSON, document: { documentElement: { setAttribute: (name: string, value: string) => (set[name] = value) } } });
    return set;
  };
  const theme = ['["localStorage","theme",2,[["mode","data-theme","light"],["dense","data-dense",false],["wide","data-wide",true]]]'];

  test("the script writes what is stored, and the first value where nothing usable is", () => {
    assert.deepEqual(run(theme, { theme: '[2,{"mode":"dark","dense":true,"wide":false}]' }), { "data-theme": "dark", "data-dense": "" });
    const first = { "data-theme": "light", "data-wide": "" };
    assert.deepEqual(run(theme, {}), first);
    assert.deepEqual(run(theme, { theme: "{not json" }), first);
    assert.deepEqual(run(theme, { theme: '[1,{"mode":"dark"}]' }), first);
    assert.deepEqual(run(theme, { theme: "[2,null]" }), first);
    assert.deepEqual(run(theme, {}, true), first);
  });

  test("a stored object is not written, and does not stop the attributes after it", () => {
    const reflected = ['["localStorage","t",1,[["a","data-a","x"],["b","data-b","y"]]]'];
    assert.deepEqual(run(reflected, { t: '[1,{"a":{"toString":1},"b":"z"}]' }), { "data-b": "z" });
  });

  test("on a page that is drawn ahead the script runs again when the page is shown, and takes away what no longer holds", () => {
    const stored: Record<string, string> = { theme: '[2,{"mode":"dark","dense":true}]' };
    const set: Record<string, string> = {};
    let shown = (): void => assert.fail("nothing waits");
    const documentElement = { setAttribute: (name: string, value: string) => (set[name] = value), removeAttribute: (name: string) => delete set[name] };
    const addEventListener = (event: string, listener: () => void): void => {
      if (event === "prerenderingchange") shown = listener;
    };
    const document = { documentElement, addEventListener };
    runInNewContext(reflectScript(theme, true), { self: { localStorage: { getItem: (key: string) => stored[key] ?? null } }, JSON, document });
    assert.deepEqual(set, { "data-theme": "dark", "data-dense": "", "data-wide": "" });
    stored.theme = '[2,{"mode":"blue","dense":false,"wide":false}]';
    shown();
    assert.deepEqual(set, { "data-theme": "blue" });
  });

  test("a page that mirrors nothing gets no script", () => assert.equal(reflectScript([]), ""));
});
