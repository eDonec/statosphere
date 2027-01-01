import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const parts = `import { count, Hue } from "./shared.ts";
type Text = (row: string) => string;
const Rows = $context<{ rows: readonly string[] }>();
const Tone = $context<{ tone: string }>();
export const Data = ({ rows, children }: { rows: readonly string[]; children: JSX.Element }) => <Rows.Provider value={{ rows }}><section>{children}</section></Rows.Provider>;
export const Wrap = ({ rows, children }: { rows: readonly string[]; children: JSX.Element }) => <Data rows={rows}><div>{children}</div></Data>;
export const Rest = ({ children }: { children: JSX.Element }) => { const { rows } = $use(Rows); return <Rows.Provider value={{ rows: rows.slice(1) }}><section>{children}</section></Rows.Provider>; };
export const Direct = ({ rows, children }: { rows: readonly string[]; children: JSX.Element }) => <Rows.Provider value={{ rows }}><Rest><div>{children}</div></Rest></Rows.Provider>;
export const Deep = ({ children }: { children: JSX.Element }) => <Rest><div>{children}</div></Rest>;
export const Shade = ({ tone, children }: { tone: string; children: JSX.Element }) => <Tone.Provider value={{ tone }}><div>{children}</div></Tone.Provider>;
export const Tint = ({ hue, children }: { hue: string; children: JSX.Element }) => <Hue.Provider value={{ hue }}><div>{children}</div></Hue.Provider>;
type Given = { textOf?: Text; tone?: string; onPick?: () => void };
export const Text = ({ textOf }: Given) => { const { rows } = $use(Rows); return <p>{textOf ? textOf(rows.join()) : rows.join()}</p>; };
export const Title = ({ textOf }: Given) => { const { rows } = $use(Rows); return <p title={textOf ? textOf(rows.join()) : rows.join()}>{rows.length}</p>; };
export const Derived = ({ textOf }: Given) => { const { rows } = $use(Rows); const all = $derived(rows.join()); return <p>{textOf ? textOf(all) : all}</p>; };
export const Own = ({ textOf }: Given) => { const { rows } = $use(Rows); let open = $state(false); return <p class="press" title={String(open)} onClick={() => (open = !open)}>{textOf ? textOf(rows.join()) : rows.join()}</p>; };
export const Picked = ({ textOf, onPick }: Given) => { const { rows } = $use(Rows); return <p class="press" onClick={onPick}>{textOf ? textOf(rows.join()) : rows.join()}</p>; };
export const Toned = ({ textOf, tone }: Given) => { const { rows } = $use(Rows); return <p title={tone}>{textOf ? textOf(rows.join()) : rows.join()}</p>; };
export const Shaded = ({ textOf }: Given) => { const { rows } = $use(Rows); const { tone } = $use(Tone); return <p title={tone}>{textOf ? textOf(rows.join()) : rows.join()}</p>; };
export const Hued = ({ textOf }: Given) => { const { rows } = $use(Rows); const { hue } = $use(Hue); return <p title={hue}>{textOf ? textOf(rows.join()) : rows.join()}</p>; };
export const Counted = ({ textOf }: Given) => { const { rows } = $use(Rows); return <p title={String(count.n)}>{textOf ? textOf(rows.join()) : rows.join()}</p>; };
export const Started = ({ textOf }: Given) => { const { rows } = $use(Rows); const root = $ref<HTMLParagraphElement>(); $effect(() => { root.title = "on"; }); return <p ref={root}>{textOf ? textOf(rows.join()) : rows.join()}</p>; };
export const Mid = (props: Given) => <div><Text {...props} /></div>;
const Cell = ({ row, tone, textOf }: Given & { row: string }) => <b title={tone}>{textOf ? textOf(row) : row}</b>;
export const Hands = ({ textOf }: Given) => { const { rows } = $use(Rows); return <div><Cell row={rows.join()} textOf={textOf} /></div>; };
export const HandsShaded = ({ textOf }: Given) => { const { rows } = $use(Rows); const { tone } = $use(Tone); return <div><Cell row={rows.join()} tone={tone} textOf={textOf} /></div>; };
export const HandsOwn = ({ textOf }: Given) => { const { rows } = $use(Rows); let tone = $state("a"); return <div class="press" onClick={() => (tone = "b")}><Cell row={rows.join()} tone={tone} textOf={textOf} /></div>; };
export const Listed = ({ textOf }: Given) => { const { rows } = $use(Rows); return <ul>{rows.map((row) => <li key={row}>{textOf ? textOf(row) : row}</li>)}</ul>; };
export const Late = ({ textOf }: Given) => { const { rows } = $use(Rows); let open = $state(false); return <div class="press" onClick={() => (open = true)}>{open ? <p>{textOf ? textOf(rows.join()) : rows.join()}</p> : <i>closed</i>}</div>; };
`;
const shared = `export const count = $store({ n: 0 });
export const Hue = $context<{ hue: string }>();
`;
const names = ["Text", "Title", "Derived", "Own", "Picked", "Toned", "Shaded", "Hued", "Counted", "Started", "Mid", "Hands", "HandsShaded", "HandsOwn", "Listed", "Late"];
const imports = `import { count } from "../shared.ts";\nimport { Data, Deep, Direct, Rest, Shade, Tint, Wrap, ${names.join(", ")} } from "../parts.tsx";\n`;
const given = "textOf={(row) => `${row}!`}";
const all = (more: Readonly<Record<string, string>> = {}): string => names.map((name) => `<${name} ${given} ${more[name] ?? ""} />`).join("");
const page = (state: string, next: string, inside: string): string => `${imports}export default function Page() {
  let value = $state(${state});
  return <main><button type="button" onClick={() => { value = ${next}; count.n += 1; }}>Next</button>${inside}</main>;
}
`;
const around = (rows: string, tone: string, inside: string, by = "Data"): string => `<Shade tone={${tone}}><Tint hue={${tone}}><${by} rows={${rows}}>${inside}</${by}></Tint></Shade>`;
const fixed = '["a", "b"]';
const live: string[] = ["a", "b"];
const pages: Record<string, { source: string; before: readonly string[]; after: readonly string[] }> = {
  plain: { source: page("0", "value + 1", `<i>{value}</i>${around(fixed, '"t"', all())}`), before: live, after: live },
  handler: { source: page("0", "value + 1", `<i>{value}</i>${around(fixed, '"t"', all({ Picked: "onPick={() => (value += 1)}" }))}`), before: live, after: live },
  prop: { source: page("0", "value + 1", `<i>{value}</i>${around(fixed, '"t"', all({ Toned: "tone={String(value)}" }))}`), before: live, after: live },
  tone: { source: page('"t"', '"u"', `<i>{value}</i>${around(fixed, "value", all())}`), before: live, after: live },
  rows: { source: page(fixed, '["b", "c", "d"]', `<i>{value.length}</i>${around("value", '"t"', all())}`), before: live, after: ["b", "c", "d"] },
  inner: { source: page(fixed, '["b", "c", "d"]', `<i>{value.length}</i>${around("value", '"t"', `<Data rows={${fixed}}>${all()}</Data>`)}`), before: live, after: live },
  wrapped: { source: page(fixed, '["b", "c", "d"]', `<i>{value.length}</i>${around("value", '"t"', `<Wrap rows={${fixed}}>${all()}</Wrap>`)}`), before: live, after: live },
  outer: { source: page(fixed, '["b", "c", "d"]', `<i>{value.length}</i>${around(fixed, '"t"', `<Wrap rows={value}>${all()}</Wrap>`)}`), before: live, after: ["b", "c", "d"] },
};
for (const [name, tag] of [["rest", "Rest"], ["deep", "Deep"]] as const) {
  pages[name] = { source: page(fixed, '["b", "c", "d"]', `<i>{value.length}</i>${around("value", '"t"', `<${tag}>${all()}</${tag}>`)}`), before: ["b"], after: ["c", "d"] };
  pages[`${name}-fixed`] = { source: page(fixed, '["b", "c", "d"]', `<i>{value.length}</i>${around("value", '"t"', `<Data rows={${fixed}}><${tag}>${all()}</${tag}></Data>`)}`), before: ["b"], after: ["b"] };
}
pages.direct = { source: page(fixed, '["b", "c", "d"]', `<i>{value.length}</i>${around(fixed, '"t"', all(), "Direct").replace(`rows={${fixed}}`, "rows={value}")}`), before: ["b"], after: ["c", "d"] };
const shown = (rows: readonly string[], late: string): string[] => names.map((name) => (name === "Title" ? `${rows.length}|${rows.join()}!` : name === "Listed" ? rows.map((row) => `${row}!`).join("") : name === "Late" ? late : `${rows.join()}!`));

const root = `functions-around-${process.pid}`;
let server: StaticServer;

test.beforeAll(async () => {
  const site = writeSite(root, { ...devFiles, "src/parts.tsx": parts, "src/shared.ts": shared, ...Object.fromEntries(Object.entries(pages).map(([name, { source }]) => [`src/pages/${name}.tsx`, source])) });
  expect((await build({ root: site })).diagnostics).toEqual([]);
  server = await startStaticServer({ root: `${site}/dist`, level: 1, port: 0 });
});

test.afterAll(async () => {
  await server?.close();
  removeSite(root);
});

for (const [name, { before, after }] of Object.entries(pages)) {
  test(`${name} shows what the function makes, whatever gives the component a script`, async ({ page: tab }) => {
    const errors: string[] = [];
    tab.on("pageerror", (error) => errors.push(String(error)));
    await tab.goto(`${server.url}/${name}/`);
    const see = (): Promise<string[]> =>
      tab.locator("main section").last().evaluate((section) => {
        const [first] = section.children;
        return [...(section.children.length === 1 && first?.tagName === "DIV" ? first.children : section.children)].map((one) => (/!$/.test(one.getAttribute("title") ?? "") ? `${one.textContent}|${one.getAttribute("title")}` : (one.textContent ?? "")));
      });
    await expect.poll(see).toEqual(shown(before, "closed"));
    await tab.locator("main > button").click();
    await expect(tab.locator("main > i")).not.toHaveText(["plain", "handler", "prop"].includes(name) ? "0" : name === "tone" ? "t" : "2");
    await expect.poll(see).toEqual(shown(after, "closed"));
    for (const one of await tab.locator(".press").all()) await one.click();
    await expect.poll(see).toEqual(shown(after, `${after.join()}!`));
    expect(errors).toEqual([]);
  });
}
