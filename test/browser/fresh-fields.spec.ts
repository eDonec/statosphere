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
${Object.entries(fields).map(([name, field]) => {
    const own = `${reader.replaceAll("Reader", `Reader_${name}`).replaceAll("Given", `Given_${name}`)}`;
    return `const Given_${name} = ${context}<{ shown: unknown; min: number }>(${context === "$context" ? "{ shown: 0, min: 0 }" : ""});
${own}function Around_${name}({ items, min, children }: { items?: string[] | undefined; min: number; children: Children }) {
  let kept = $state(["k"]);
  let held = $state({ list: ["h"] });
  let lists = $state([["l"], ["m"], ["n"]]);
  const all = $derived(items ?? []);
  const plain = items ?? [];
  return <section id="${name}"><button type="button" onClick={() => { kept = ["q"]; held = { list: ["i"] }; lists = [["o"], ["p"], ["r"]]; }}>{all.length + plain.length + kept.length + held.list.length + lists.length}</button><Given_${name}.Provider value={{ ${field}, min }}>{children}</Given_${name}.Provider></section>;
}`;
  }).join("\n")}
function App() {
  let items = $state<string[] | undefined>(undefined);
  let min = $state(1);
  return <main><button type="button" id="more" onClick={() => (min += 1)}>{min}</button><button type="button" id="give" onClick={() => (items = items === undefined ? ["a"] : undefined)}>{items === undefined ? "none" : "some"}</button>${Object.keys(fields).map((name) => `<Around_${name} items={items} min={min}><Reader_${name} /></Around_${name}>`).join("")}</main>;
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
        await tab.locator("#give").click();
        await atRest(tab);
        expect((await reads())[0]).toBe("otherwise [] 3");
        await tab.locator("#more").click();
        await atRest(tab);
        expect(await reads()).toEqual([
          "otherwise [] 3", "either [] 3", "both false 3", 'choice {"a":2} 2', "choices undefined 2", "wrapped [] 3", "comma [2] 2", "pattern {} 2", "literal [2] 2", "call [3] 2", "derived [] 3", "constant [] 3", "named undefined 3", 'member ["h"] 1', 'index ["n"] 2',
        ]);
        expect(errors).toEqual([]);
      } finally {
        await server.close();
        removeSite(site);
      }
    });
  }
}
