import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

// What a provider gives as `shown`, where nothing but the parts of the value say that it is a new object at each read.
const fields: Readonly<Record<string, string>> = {
  otherwise: "shown: items ?? []",
  either: "shown: items || []",
  both: "shown: items !== undefined && { a: items.length }",
  choice: "shown: min > 1 ? { a: min } : { a: -min }",
  choices: "shown: min > 1 ? items : min > 0 ? kept : [min]",
  wrapped: "shown: (items ?? ([] as string[]))!",
  comma: "shown: (0, [min])",
  pattern: "shown: min > 1 ? /a/ : /b/",
  literal: "shown: [min]",
  call: "shown: [min].map((n) => n + 1)",
  derived: "shown: all",
  constant: "shown: plain",
  named: "shown: items",
  member: "shown: held.list",
  index: "shown: lists[min]",
  filter: "shown: filtered",
  map: "shown: mapped",
  spread: "shown: copied",
  chain: "shown: chained",
  picked: "shown: min > 0 ? filtered : plain",
  made: "shown: box",
  part: "shown: box.all",
  taken: "shown: taken",
  reading: "shown: textOf",
  getter: "shown: model.all",
};

// It assigns state in an effect, so its flush goes round until nothing has changed.
const reader = `function Reader() {
  const given = $use(Given);
  const seen = $ref<HTMLElement>();
  let last = $state(0);
  $effect(() => {
    if (given.shown !== 1) seen.title += "+";
  });
  $effect(() => {
    last = given.min;
  });
  return <output data-min={last} data-shown={JSON.stringify(given.shown)}><i ref={seen} /></output>;
}
`;

const page = (context: string): string => `import type { Children } from "statosphere";
const make = (a: number, all: string[] | undefined) => ({ a, all: all ?? [], taken: all ?? [] });
const modelOf = (parts: string[]) => ({ parts, get all() { return [...this.parts]; } });
${Object.entries(fields).map(([name, field]) => {
    const own = `${reader.replaceAll("Reader", `Reader_${name}`).replaceAll("Given", `Given_${name}`)}`;
    return `const Given_${name} = ${context}<{ shown: unknown; min: number }>(${context === "$context" ? "{ shown: 0, min: 0 }" : ""});
${own}function Around_${name}({ items, min, children }: { items?: string[] | undefined; min: number; children: Children }) {
  let kept = $state(["k"]);
  let held = $state({ list: ["h"] });
  let lists = $state([["l"], ["m"], ["n"]]);
  const all = $derived(items ?? []);
  const plain = items ?? [];
  const filtered = $derived((items ?? []).filter((item) => item.length >= min));
  const mapped = $derived((items ?? []).map((item) => item + min));
  const copied = $derived([...(items ?? [])]);
  const chained = $derived(filtered);
  const box = $derived(make(min, items));
  const { taken } = $derived(make(min, items));
  const textOf = $derived((item: string) => item + min);
  let model = $state(modelOf(["g"]));
  return <section id="${name}"><button type="button" onClick={() => { kept = ["q"]; held = { list: ["i"] }; lists = [["o"], ["p"], ["r"]]; model = modelOf(["x"]); }}>{all.length + plain.length + kept.length + held.list.length + lists.length}</button><Given_${name}.Provider value={{ ${field}, min }}>{children}</Given_${name}.Provider></section>;
}`;
  }).join("\n")}
const Given_again = ${context}<{ shown: unknown; min: number }>(${context === "$context" ? "{ shown: 0, min: 0 }" : ""});
${reader.replaceAll("Reader", "Reader_again").replaceAll("Given", "Given_again")}function Between({ children }: { children: Children }) {
  const outer = $use(Given_filter);
  return <section id="again"><Given_again.Provider value={{ shown: outer.shown, min: outer.min }}>{children}</Given_again.Provider></section>;
}
function App() {
  let items = $state<string[] | undefined>(undefined);
  let min = $state(1);
  return <main><button type="button" id="more" onClick={() => (min += 1)}>{min}</button><button type="button" id="give" onClick={() => (items = items === undefined ? ["a"] : undefined)}>{items === undefined ? "none" : "some"}</button>${Object.keys(fields).map((name) => `<Around_${name} items={items} min={min}><Reader_${name} /></Around_${name}>`).join("")}<Around_filter items={items} min={min}><Between><Reader_again /></Between></Around_filter></main>;
}
export default () => <App />;
`;

async function atRest(page: Page): Promise<void> {
  expect(await Promise.race([page.evaluate(() => true), new Promise((done) => setTimeout(() => done("the page does not come to rest"), 5000))])).toBe(true);
}

for (const kind of ["build", "dev"] as const) {
  for (const context of ["$context", "$context.live"]) {
    test(`a field that makes a new object at each read comes to rest in ${context} (${kind})`, async ({ page: tab }) => {
      const site = `fresh-fields-${context.length}-${kind}-${process.pid}-${test.info().project.name}`;
      const root = writeSite(site, { ...devFiles, "src/pages/index.tsx": page(context) });
      const errors: string[] = [];
      tab.on("pageerror", ({ message }) => errors.push(message));
      tab.on("console", (message) => (message.text().includes("SS4002") ? errors.push(message.text()) : undefined));
      if (kind === "build") expect((await build({ root })).diagnostics).toEqual([]);
      const server = kind === "dev" ? await openDev(root) : await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
      try {
        await tab.goto(new URL("/", server.url).href, { timeout: 8000 });
        await atRest(tab);
        const reads = (): Promise<string[]> => tab.evaluate('[...document.querySelectorAll("output")].map((node) => [node.parentElement.id, node.dataset.shown, node.firstElementChild.title.length].join(" "))');
        await expect.poll(async () => (await reads()).filter((read) => read.endsWith(" 0"))).toEqual([]);
        const first = await reads();
        expect(first[0]).toBe("otherwise [] 1");
        await tab.locator("#give").click();
        await atRest(tab);
        expect((await reads()).slice(0, 3)).toEqual(['otherwise ["a"] 2', 'either ["a"] 2', 'both {"a":1} 2']);
        const shown = Object.fromEntries((await reads()).map((read) => [read.split(" ")[0], read.split(" ")[1]]));
        expect(shown).toMatchObject({ derived: '["a"]', constant: '["a"]', filter: '["a"]', map: '["a1"]', spread: '["a"]', chain: '["a"]', picked: '["a"]', made: '{"a":1,"all":["a"],"taken":["a"]}', part: '["a"]', taken: '["a"]', again: '["a"]' });
        await tab.locator("#give").click();
        await atRest(tab);
        expect((await reads())[0]).toBe("otherwise [] 3");
        await tab.locator("#more").click();
        await atRest(tab);
        expect(await reads()).toEqual([
          "otherwise [] 3", "either [] 3", "both false 3", 'choice {"a":2} 2', "choices undefined 2", "wrapped [] 3", "comma [2] 2", "pattern {} 2", "literal [2] 2", "call [3] 2", "derived [] 3", "constant [] 3", "named undefined 3", 'member ["h"] 1', 'index ["n"] 2',
          "filter [] 4", "map [] 4", "spread [] 3", "chain [] 4", "picked [] 4", 'made {"a":2,"all":[],"taken":[]} 4', "part [] 4", "taken [] 4", "reading undefined 2", 'getter ["g"] 1', "again [] 4",
        ]);
        for (const name of ["member", "index", "getter"]) await tab.locator(`#${name} > button`).click();
        await atRest(tab);
        expect((await reads()).filter((read) => /^(member|index|getter) /.test(read))).toEqual(['member ["i"] 2', 'index ["r"] 3', 'getter ["x"] 2']);
        expect(errors).toEqual([]);
      } finally {
        await server.close();
        removeSite(site);
      }
    });
  }
}
