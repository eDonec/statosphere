import { deepEqual, equal, match } from "node:assert/strict";
import { describe, it } from "node:test";
import { build } from "../src/build/index.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { writeSite } from "./helpers/site.ts";
import { items, page } from "./helpers/unknown-props.ts";

const from: Record<string, string> = { Field: "holder", Holder: "holder", Reader: "holder", Hearing: "holder", Counted: "counted", Listed: "listed", Told: "told", Over: "over", Item: "item", Pair: "pair", Keyed: "keyed", Shown: "shown", Loose: "loose", Through: "through", Made: "made", Saying: "made", Around: "made" };
const built = async (name: string, files: Record<string, string>) => {
  const result = await build({ root: writeSite(`unknown-${name}`, { ...devFiles, ...items, ...files }) });
  return result.diagnostics.map(({ code, file, message }) => ({ at: `${code} ${file}`, message }));
};
const only = (setup: string, body: string): Record<string, string> => ({
  "src/pages/index.tsx": `${Object.keys(from).filter((one) => new RegExp(`<${one}\\b`).test(body)).map((one) => `import { ${one} } from "../${from[one]}";`).join("\n")}
class Point { x = 1; }
const anything = (one: unknown): unknown => one;
function Example() { ${setup} return <div><button type="button" onClick={() => (n += 1)}>{n}</button>${body}</div>; }\nexport default () => <main><Example /></main>;\n`,
});
const n = "let n = $state(0);";

describe("a prop declared unknown", () => {
  it("takes state of any type that can travel, and anything at all in a use that follows nothing", async () => {
    deepEqual(await built("page", { "src/pages/index.tsx": page }), []);
  });

  it("is refused at the use whose value cannot travel, with the prop named", async () => {
    const refused: readonly [string, string, string, RegExp][] = [
      ["unknown", `${n} const own = $derived(anything(n));`, "<Told value={own} />", /`unknown`/],
      ["any", `${n} const own = $derived(JSON.parse(String(n)));`, "<Told value={own} />", /`any`/],
      ["class", `${n} const own = $derived(new Point());`, "<Told value={n > 1 ? own : null} />", /`Point/],
      ["date", `${n} const own = $derived(new Date(n));`, "<Told value={own} />", /`Date/],
      ["passed-on", `${n} const own = $derived(new Date(n));`, "<Over value={own} />", /`Date/],
      ["beside", n, "<Counted value={new Date(0)} count={n} /><Counted value={n} count={n} />", /`Date`/],
      ["computed", `${n} const own = $derived(new Date(n));`, "<Made value={own} />", /`Date/],
      ["called", `${n} const own = $derived(new Date(n));`, "<Saying value={own} />", /`Date/],
      ["computed-inside", `${n} const own = $derived(new Date(n));`, "<Around value={own} />", /`Date/],
      ["array", `${n} const own = $derived([new Date(n)]);`, "<Listed values={own} />", /`Date/],
      ["field", `${n} const own = $derived(new Date(n));`, "<Holder value={own}><Hearing /></Holder>", /`Date/],
      ["field-read", `${n} const own = $derived(new Date(n));`, "<Holder value={own}><Reader /></Holder>", /`Date/],
    ];
    for (const [name, setup, body, type] of refused) {
      const found = await built(name, only(setup, body));
      deepEqual(found.map(({ at }) => at), ["SS1131 src/pages/index.tsx"], `${name} ${JSON.stringify(found)}`);
      match(found[0]?.message ?? "", /^The prop `(?:value|values)` of `<\w+>` is given /, name);
      match(found[0]?.message ?? "", type, name);
    }
  });

  it("takes any value where no script reads it, since the parent passes it before it is written", async () => {
    const taken = ["<Item value={own} />", "<Item value={new Point()} />", "<Through value={own} />", "<Pair value={new Date(0)} count={n} /><Pair value={n} count={n} />", "<Keyed values={[n, own, /x/, anything]} />"];
    for (const [index, body] of taken.entries()) deepEqual(await built(`taken-${index}`, only(`${n} const own = $derived(new Date(n));`, body)), [], body);
  });

  it("may hold anything in a field of a context that the browser makes itself", async () => {
    const found = await built("provider", only(`${n} const own = $derived(new Date(n));`, "<Field.Provider value={{ held: own }}><Reader /></Field.Provider>"));
    deepEqual(found, []);
  });

  it("stays unknown inside the component", async () => {
    const found = await built("text", only(n, "<Shown value={n} />"));
    deepEqual(found.map(({ at }) => at), ["SS1900 src/shown.tsx"]);
  });

  it("is refused in the component where it is declared any", async () => {
    const found = await built("loose", only(n, "<Loose value={n} />"));
    deepEqual(found.map(({ at }) => at), ["SS1131 src/loose.tsx"]);
  });

  it("is judged the same way in a package", async () => {
    const kit = {
      "node_modules/kit/package.json": '{ "name": "kit", "type": "module", "statosphere": true, "exports": { "./*": "./src/*.tsx" } }',
      "node_modules/kit/src/item.tsx": items["src/item.tsx"] as string,
      "node_modules/kit/src/told.tsx": items["src/told.tsx"] as string,
      "node_modules/kit/src/bad.tsx": 'import { Told } from "./told";\nexport function Bad() { let at = $state(new Date(0).getTime()); const own = $derived(new Date(at)); return <div><button type="button" onClick={() => (at += 1)}>x</button><Told value={own} /></div>; }',
    };
    const at = async (name: string, page: string) => (await built(name, { ...kit, "src/pages/index.tsx": page })).map((one) => one.at);
    const live = 'import { Item } from "kit/item";\nfunction Example() { let n = $state(0); return <div><button type="button" onClick={() => (n += 1)}>x</button><Item value={VALUE} /></div>; }\nexport default () => <main><Example /><Item value={new Date(0)} /></main>;';
    deepEqual(await at("package", live.replace("VALUE", "n")), []);
    deepEqual(await at("package-page", live.replace("VALUE", "new Date(n)")), []);
    deepEqual(await at("package-script", live.replaceAll("Item value={new Date(0)}", "Item value={0}").replaceAll("Item", "Told").replace("kit/item", "kit/told").replace("VALUE", "new Date(n)")), ["SS1131 src/pages/index.tsx"]);
    const [own = ""] = await at("package-own", 'import { Bad } from "kit/bad";\nexport default () => <main><Bad /></main>;');
    match(own, /^SS1131 .*kit\/src\/bad\.tsx$/);
  });

  it("stops the build where a use without state gives a script what it cannot hold", async () => {
    const found = await built("own-script", { "src/pages/index.tsx": 'import { Told } from "../told";\nfunction Example() { let n = $state(0); return <div><button type="button" onClick={() => (n += 1)}>x</button><Told value={n} /></div>; }\nexport default () => <main><Example /><Told value={new Date(0)} /></main>;' });
    deepEqual(found.map(({ at }) => at.split(" ")[0]), ["SS2020"]);
    match(found[0]?.message ?? "", /^The prop `value` of a use of `<Told>` holds a Date, which is not JSON\.\nThis use passes no state, but another does: `<Told value=\{…\}>` in src\/pages\/index\.tsx:2:\d+ makes `value` follow state on every page\./);
  });

  it("is judged by the value too where no use passes state, and names the use", async () => {
    const using = (value: string) => ({ "src/pages/index.tsx": `import { Told } from "../told";\nexport default () => <main><Told value={3} /><Told value={${value}} /></main>;` });
    deepEqual(await built("still", using('{ code: "US" }')), []);
    const [found, ...others] = await built("still-date", using("new Date(0)"));
    equal(others.length, 0);
    equal(found?.at, "SS2020 src/pages/index.tsx");
    match(found?.message ?? "", /^The prop `value` of a use of `<Told>` holds a Date, which is not JSON\.\nThe script of `Told` reads `value`, so it takes the first value of each use from the page/);
  });

  it("is passed on by a component whose type parameter each use fills", async () => {
    const wrappers = {
      told: "export const Gen = <T,>({ value }: { value: T }) => <section><Told value={value} /></section>;",
      own: 'export const Gen = <T,>({ value }: { value: T }) => { let told = $state(""); return <button type="button" onClick={() => (told = JSON.stringify(value))}>{told}</button>; };',
      named: "interface Given<V> { value?: V }\nexport const Gen = <T,>({ value }: Given<T>) => <section><Told value={value} /></section>;",
      limit: "export const Gen = <T extends unknown>({ value }: { value: T }) => <section><Told value={value} /></section>;",
    };
    const at = async (name: string, wrapper: string, setup: string, value: string) => (await built(name, { "src/pages/index.tsx": `import { Told } from "../told";\nvoid Told;\n${wrapper}\nfunction Example() { ${setup} return <div><button type="button" onClick={() => (n += 1)}>{n}</button><Gen value={${value}} /></div>; }\nexport default () => <main><Example /></main>;` })).map((one) => one.at);
    for (const [name, wrapper] of Object.entries(wrappers)) {
      deepEqual(await at(`generic-${name}`, wrapper, n, "n"), [], name);
      deepEqual(await at(`generic-${name}-still`, wrapper, n, "3"), [], name);
      deepEqual(await at(`generic-${name}-date`, wrapper, n, "n > 0 ? new Date(0) : null"), ["SS1131 src/pages/index.tsx"], name);
      deepEqual(await at(`generic-${name}-still-date`, wrapper, n, "new Date(0)"), ["SS2020 src/pages/index.tsx"], name);
    }
  });
});
