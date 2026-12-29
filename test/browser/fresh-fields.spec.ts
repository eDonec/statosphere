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

// Fields with a primitive value that is another one at each read. `calls` counts what each provider asks for.
const drawn: Readonly<Record<string, string>> = {
  template: `made: \`f-\${value}-\${next("template")}\``,
  sum: 'made: value + Math.random() + 0 * next("sum")',
  derived: "made: direct",
  chain: "made: chained",
  constant: "made: plain",
  choice: 'made: value > 0 ? value + next("choice") : -value',
  tagged: `made: mark\`tagged \${value}\``,
  created: 'made: +new Date(performance.now()) + value + next("created")',
  clock: 'made: performance.now() + value + 0 * next("clock")',
};

const drawnPage = (context: string): string => `import type { Children } from "statosphere";
const count = globalThis as unknown as { calls?: Record<string, number>; at?: number };
const next = (name: string): number => {
  if (typeof document !== "undefined") (count.calls ??= {})[name] = (count.calls[name] ?? 0) + 1;
  return (count.at = (count.at ?? 0) + 1);
};
const mark = (parts: TemplateStringsArray, value: number): string => parts[0] + String(value) + next("tagged");
${Object.entries(drawn).map(([name, field]) => `const Ctx_${name} = ${context}<{ n: number; made: string | number; once: number }>();
function Part_${name}() {
  const c = $use(Ctx_${name});
  let seen = $state("-");
  $effect(() => { seen = "seen" + c.n; });
  return <p id={String(c.made).slice(0, 1)} data-made={c.made}>{seen}</p>;
}
function Told_${name}() {
  const c = $use(Ctx_${name});
  let seen = $state("-");
  $effect(() => { seen = String(c.made); });
  return <p data-made={c.made} data-once={c.once}>{seen}</p>;
}
function Around_${name}({ value, children }: { value: number; children: Children }) {
  const direct = $derived(\`d-\${value}-\${next("derived")}\`);
  const base = $derived(value + next("chain"));
  const chained = $derived(base + "!");
  const plain = \`p-\${value}-\${next("constant")}\`;
  return <div id="${name}" data-all={[direct, chained, plain].length}><Ctx_${name}.Provider value={{ n: value, ${field}, once: next("once") }}>{children}</Ctx_${name}.Provider></div>;
}`).join("\n")}
function App() {
  let at = $state(1);
  let other = $state(0);
  return <main><button type="button" id="more" onClick={() => (at += 1)}>{at}</button><button type="button" id="other" onClick={() => (other += 1)}>{other}</button>${Object.keys(drawn).map((name) => `<Around_${name} value={at}><Part_${name} /><Told_${name} /></Around_${name}>`).join("")}</main>;
}
export default () => <App />;
`;

for (const kind of ["build", "dev"] as const) {
  for (const context of ["$context", "$context.live"]) {
    test(`a field that is another string or number at each read is made once for a change in ${context} (${kind})`, async ({ page: tab }) => {
      const site = `drawn-fields-${context.length}-${kind}-${process.pid}-${test.info().project.name}`;
      const root = writeSite(site, { ...devFiles, "src/pages/index.tsx": drawnPage(context) });
      const errors: string[] = [];
      tab.on("pageerror", ({ message }) => errors.push(message));
      if (kind === "build") expect((await build({ root })).diagnostics).toEqual([]);
      const server = kind === "dev" ? await openDev(root) : await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
      const read = (): Promise<string[][]> => tab.evaluate('[...document.querySelectorAll("main > div")].map((node) => { const [one, two] = node.querySelectorAll("p"); return [node.id, one.textContent, one.dataset.made, two.dataset.made, two.textContent, two.dataset.once]; })');
      const agree = (all: string[][], n: number): void => {
        for (const [name, seen, one, two, told] of all) expect([name, seen, two, told]).toEqual([name, `seen${n}`, one, one]);
      };
      try {
        await tab.goto(new URL("/", server.url).href, { timeout: 8000 });
        await atRest(tab);
        await expect.poll(async () => (await read()).filter(([, seen]) => seen !== "seen1")).toEqual([]);
        const first = await read();
        agree(first, 1);
        await tab.evaluate("globalThis.calls = {}");
        await tab.locator("#more").click();
        await atRest(tab);
        const second = await read();
        agree(second, 2);
        for (const [at, [name, , made, , , once]] of second.entries()) expect([name, made === first[at]?.[2], once]).toEqual([name, false, first[at]?.[5]]);
        const calls = (await tab.evaluate("calls")) as Record<string, number>;
        expect(calls).toMatchObject({ template: 1, sum: 1, choice: 1, tagged: 1, created: 1, clock: 1 });
        expect(calls.once).toBeUndefined();
        await tab.locator("#other").click();
        await atRest(tab);
        expect(await read()).toEqual(second);
        expect((await tab.evaluate("calls")) as Record<string, number>).toEqual(calls);
        expect(errors).toEqual([]);
      } finally {
        await server.close();
        removeSite(site);
      }
    });
  }
}

// What a provider makes of a store that only another component changes. Each reads `cart` or `kit`, the store of a package.
const stored: Readonly<Record<string, readonly [field: string, body?: string]>> = {
  call: ["String(cart.items)"],
  object: ["[cart.items, value]"],
  otherwise: ["cart.list ?? []"],
  derived: ["shown", "const shown = $derived([cart.items, value].map((n) => n * 2));"],
  number: ["shown", "const shown = $derived(String(value + kit.items));"],
  both: ["{ a: cart.items, b: kit.items }"],
  packaged: ["[kit.items]"],
  choice: ["value > 0 ? `n${cart.items}` : []"],
  own: ["[cart.items, mark]", "let mark = $state(\"m\");\n  $client(() => { mark = \"k\"; });"],
};

const storedPage = (context: string): string => `import type { Children } from "statosphere";
import { kit } from "kit";
import { cart } from "../cart.ts";
${Object.entries(stored).map(([name, [field, body = ""]]) => `const Ctx_${name} = ${context}<{ n: number; made: string | (string | number)[] | { a: number; b: number } }>();
function Part_${name}() {
  const c = $use(Ctx_${name});
  let seen = $state("-");
  $effect(() => { seen = JSON.stringify(c.made); });
  return <p class="${name}" title={JSON.stringify(c.made)}>{seen}</p>;
}
function Around_${name}({ value, children }: { value: number; children: Children }) {
  ${body}
  return <div><Ctx_${name}.Provider value={{ n: value, made: ${field} }}>{children}</Ctx_${name}.Provider></div>;
}`).join("\n")}
function Row({ value }: { value: number }) {
  return <li>${Object.keys(stored).map((name) => `<Around_${name} value={value}><Part_${name} /></Around_${name}>`).join("")}</li>;
}
function Bump() {
  return <button type="button" id="bump" onClick={() => { cart.items += 1; cart.list = [...(cart.list ?? []), "l"]; kit.items += 10; }}>{cart.items}</button>;
}
function App() {
  let at = $state(1);
  let open = $state(false);
  let rows = $state([1]);
  return <main><Bump /><button type="button" id="more" onClick={() => (at += 1)}>{at}</button><button type="button" id="open" onClick={() => { open = true; rows = [...rows, rows.length + 1]; }}>open</button><section id="here">${Object.keys(stored).map((name) => `<Around_${name} value={at}><Part_${name} /></Around_${name}>`).join("")}</section>{open && <section id="late">${Object.keys(stored).map((name) => `<Around_${name} value={at}><Part_${name} /></Around_${name}>`).join("")}</section>}<ul>{rows.map((row) => <Row key={row} value={at} />)}</ul></main>;
}
export default () => <App />;
`;

for (const kind of ["build", "dev"] as const) {
  for (const context of ["$context", "$context.live"]) {
    test(`a field made of a store that another component changes follows it in ${context} (${kind})`, async ({ page: tab }) => {
      const site = `stored-fields-${context.length}-${kind}-${process.pid}-${test.info().project.name}`;
      const root = writeSite(site, {
        ...devFiles,
        "node_modules/kit/package.json": '{ "name": "kit", "version": "1.0.0", "type": "module", "statosphere": true, "exports": "./index.ts", "peerDependencies": { "statosphere": "*" } }',
        "node_modules/kit/index.ts": "export const kit = $store({ items: 0 });\n",
        "src/cart.ts": "export const cart = $store<{ items: number; list: string[] | undefined }>({ items: 0, list: undefined });\n",
        "src/pages/index.tsx": storedPage(context),
      });
      const errors: string[] = [];
      tab.on("pageerror", ({ message }) => errors.push(message));
      if (kind === "build") expect((await build({ root })).diagnostics).toEqual([]);
      const server = kind === "dev" ? await openDev(root) : await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
      const wanted = (at: number, n: number): Record<string, unknown> => ({
        call: String(n), object: [n, at], otherwise: Array(n).fill("l"), derived: [n * 2, at * 2], number: String(at + n * 10), both: { a: n, b: n * 10 }, packaged: [n * 10], choice: `n${n}`, own: [n, "k"],
      });
      const agree = async (places: string[], at: number, n: number): Promise<void> => {
        await atRest(tab);
        for (const place of places) for (const [name, made] of Object.entries(wanted(at, n))) {
          await expect(tab.locator(`${place} .${name}`), `${place} ${name}`).toHaveText(JSON.stringify(made));
          await expect(tab.locator(`${place} .${name}`), `${place} ${name}`).toHaveAttribute("title", JSON.stringify(made));
        }
      };
      try {
        await tab.goto(new URL("/", server.url).href, { timeout: 8000 });
        await agree(["#here", "li:nth-of-type(1)"], 1, 0);
        await tab.locator("#bump").click();
        await agree(["#here", "li:nth-of-type(1)"], 1, 1);
        await tab.locator("#open").click();
        const all = ["#here", "#late", "li:nth-of-type(1)", "li:nth-of-type(2)"];
        await agree(all, 1, 1);
        await tab.locator("#more").click();
        await agree(all, 2, 1);
        await tab.locator("#bump").click();
        await agree(all, 2, 2);
        expect(errors).toEqual([]);
      } finally {
        await server.close();
        removeSite(site);
      }
    });
  }
}

// What a provider makes of a resource: its value, whether it is fetching, and its error, also through a constant.
const fetched: Readonly<Record<string, string>> = {
  otherwise: "data.value ?? []",
  object: "{ value: data.value }",
  loading: "[data.loading]",
  failed: "{ failed: data.error !== undefined }",
  through: "via",
  named: "all",
  call: "String(data.value)",
};

const fetchedPage = (context: string): string => `import type { Children } from "statosphere";
const Ctx = ${context}<{ ${Object.keys(fetched).map((name) => `${name}: unknown`).join("; ")}; again: () => void }>();
function Part() {
  const c = $use(Ctx);
  let seen = $state("-");
  $effect(() => { seen = JSON.stringify([${Object.keys(fetched).map((name) => `c.${name}`).join(", ")}]); });
  return <p title={JSON.stringify([${Object.keys(fetched).map((name) => `c.${name}`).join(", ")}])}><button type="button" onClick={() => c.again()}>again</button><output>{seen}</output></p>;
}
function Around({ start, children }: { start: number; children: Children }) {
  let turn = $state(start);
  const data = $resource(async () => {
    const at = turn;
    await new Promise((done) => setTimeout(done, 20));
    if (at === 2) throw new Error("two");
    return ["v" + at];
  }, { initial: undefined as string[] | undefined });
  const via = $derived([data.value, turn]);
  const all = $derived(data.value ?? ["none"]);
  return <div><Ctx.Provider value={{ ${Object.entries(fetched).map(([name, field]) => `${name}: ${field}`).join(", ")}, again: () => { turn += 1; } }}>{children}</Ctx.Provider></div>;
}
export default function Page() {
  let late = $state(false);
  let rows = $state([1]);
  return <main><button type="button" id="open" onClick={() => { late = true; rows = [...rows, 2]; }}>open</button><section><Around start={0}><Part /></Around></section>{late && <article><Around start={0}><Part /></Around></article>}<ul>{rows.map((row) => <li key={row}><Around start={0}><Part /></Around></li>)}</ul></main>;
}
`;

for (const kind of ["build", "dev"] as const) {
  for (const context of ["$context", "$context.live"]) {
    test(`a field made of a resource follows it in ${context} (${kind})`, async ({ page: tab }) => {
      const site = `fetched-fields-${context.length}-${kind}-${process.pid}-${test.info().project.name}`;
      const root = writeSite(site, { ...devFiles, "src/pages/index.tsx": fetchedPage(context) });
      const errors: string[] = [];
      tab.on("pageerror", ({ message }) => errors.push(message));
      if (kind === "build") expect((await build({ root })).diagnostics).toEqual([]);
      const server = kind === "dev" ? await openDev(root) : await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
      const wanted = (turn: number): string => {
        const value = turn === 2 ? ["v1"] : [`v${turn}`];
        return JSON.stringify([value, { value }, [false], { failed: turn === 2 }, [value, turn], value, String(value)]);
      };
      try {
        await tab.goto(new URL("/", server.url).href, { timeout: 8000 });
        await tab.locator("#open").click();
        for (const place of ["main section", "main article", "li:nth-of-type(1)", "li:nth-of-type(2)"]) {
          for (const turn of [0, 1, 2, 3]) {
            if (turn > 0) await tab.locator(`${place} button`).click();
            await expect(tab.locator(`${place} output`), `${place} ${turn}`).toHaveText(wanted(turn));
            await expect(tab.locator(`${place} p`), `${place} ${turn}`).toHaveAttribute("title", wanted(turn));
          }
        }
        expect(errors).toEqual([]);
      } finally {
        await server.close();
        removeSite(site);
      }
    });
  }
}
