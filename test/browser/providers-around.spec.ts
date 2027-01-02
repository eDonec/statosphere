import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const parts = `type Draw = (props: { row: string; at: number }) => JSX.Element;
const Rows = $context<{ rows: readonly string[] }>();
export const Data = ({ rows, children }: { rows: readonly string[]; children: JSX.Element }) => <Rows.Provider value={{ rows }}><div>{children}</div></Rows.Provider>;
type Given = { active?: number; draw?: Draw };
const List = ({ active, draw }: Given) => { const { rows } = $use(Rows); return <ol>{rows.map((row, at) => <li key={row} title={at === active ? "on" : "off"}>{draw ? draw({ row, at }) : <i>{row}</i>}</li>)}</ol>; };
export const Near = ({ active, draw }: Given) => <Rows.Provider value={{ rows: ["x", "y"] }}><section><List active={active} draw={draw} /></section></Rows.Provider>;
type Row = Given & { key?: string; row: string; at: number };
const Plain = ({ row, at, active, draw }: Row) => <li title={at === active ? "on" : "off"}>{draw ? draw({ row, at }) : \`\${row}\${active ?? ""}\`}</li>;
const Chosen = ({ row, at, active, draw }: Row) => <li title={at === active ? "on" : "off"}>{typeof draw === "function" ? draw({ row, at: at + (active ?? 0) }) : active === at ? row : at}</li>;
export const Texts = ({ active, draw }: Given) => { const { rows } = $use(Rows); return <ol>{rows.map((row, at) => <Plain key={row} row={row} at={at} active={active} draw={draw} />)}</ol>; };
export const Picks = ({ active, draw }: Given) => { const { rows } = $use(Rows); return <ol>{rows.map((row, at) => <Chosen key={row} row={row} at={at} active={active} draw={draw} />)}</ol>; };
export const Side = ({ active, draw }: Given) => { const { rows } = $use(Rows); return <div title={String(active)}>{rows.length > 1 ? <p>{draw ? draw({ row: "x", at: 0 }) : <i>many</i>}</p> : <b>one</b>}</div>; };
const Marked = ({ row, at, active, draw }: Row) => <li title={at === active ? "on" : "off"}>{draw ? draw({ row, at }) : <i>{row}</i>}</li>;
const Held = ({ row, at, active, draw }: Row) => <b title={at === active ? "on" : "off"}>{draw ? draw({ row, at }) : <i>{row}</i>}</b>;
const Outer = ({ row, at, active, draw }: Row) => <li title={at === active ? "on" : "off"}><Inner word={\`<\${row}>\`} at={at} active={active} draw={draw} /></li>;
const Inner = ({ word, at, active, draw }: { word: string; at: number; active?: number; draw?: Draw }) => <b hidden={active === 9}>{draw ? draw({ row: word, at }) : <i>{word}</i>}</b>;
const Rest = ({ children }: { children: JSX.Element }) => { const { rows } = $use(Rows); return <Rows.Provider value={{ rows: [...rows, "z"] }}><ol>{children}</ol></Rows.Provider>; };
const Shown = ({ active }: Given) => { const { rows } = $use(Rows); return <li title={active === 1 ? "on" : "off"}>{rows.join("")}</li>; };
export const Below = ({ active }: Given) => <Rest><Shown active={active} /></Rest>;
const Frame = ({ children }: { children: JSX.Element }) => { const { rows } = $use(Rows); return <div><b>{rows.join("")}</b><ol>{children}</ol></div>; };
export const Framed = ({ active }: Given) => <Frame><li title={active === 1 ? "on" : "off"}>x</li></Frame>;
SIDES
export const Constant = ({ active, draw }: Given) => { const { rows } = $use(Rows); return <div>{active === 0 ? <em>none</em> : <ul>{rows.map((row) => <li key={row}>{row}<Held row="k" at={7} active={active} draw={draw} /></li>)}</ul>}</div>; };
`.replace("SIDES", ["Marked", "Plain", "Outer"].map((name) => `export const Sides${name} = ({ active, draw }: Given) => { const { rows } = $use(Rows); return <div>{active === 0 ? <ol>{rows.map((row, at) => <${name} key={row} row={row} at={at} active={active} draw={draw} />)}</ol> : <ul>{rows.map((row, at) => <${name} key={row} row={row} at={at} active={active} draw={draw} />)}</ul>}</div>; };`).join("\n"));
const given = "draw={({ row, at }) => <u>{`${row}:${at}`}</u>}";
const page = (state: string, next: string, inside: string): string => `import { Below, Constant, Data, Framed, Near, Picks, Side, SidesMarked, SidesOuter, SidesPlain, Texts } from "NAME/parts.tsx";
export default function Page() {
  let value = $state(${state});
  return <main><button type="button" onClick={() => (value = ${next})}>Next</button>${inside}</main>;
}
`;
const value = (name: string, draw = given): string => page("0", "1", `<Data rows={["a", "b"]}><${name} active={value} ${draw} /></Data>`);
const rows = (name: string, more = "", start = '["a", "b"]', next = '["b", "c", "d"]'): string => page(start, next, `<Data rows={value}><${name} ${more} /></Data>`);
const layout = `import type { LayoutProps } from "statosphere";
import { Data } from "../../parts.tsx";
const Frame = ({ children }: { children: JSX.Element }) => { let rows = $state(["a", "b"]); return <div><button id="frame" type="button" onClick={() => (rows = ["c"])}>Rows</button><Data rows={rows}>{children}</Data></div>; };
export default ({ children }: LayoutProps) => <Frame>{children}</Frame>;
`;

type Case = readonly [name: string, source: string, before: string, after: string, titles?: readonly [string, string]];
const cases: readonly Case[] = [
  ["near-value", value("Near"), "x:0y:1", "x:0y:1", ["on,off", "off,on"]],
  ["near-rows", rows("Near"), "xy", "xy", ["off,off", "off,off"]],
  ["texts-value", value("Texts"), "a:0b:1", "a:0b:1", ["on,off", "off,on"]],
  ["texts-plain", value("Texts", ""), "a0b0", "a1b1", ["on,off", "off,on"]],
  ["texts-rows", rows("Texts"), "ab", "bcd", ["off,off", "off,off,off"]],
  ["texts-both", rows("Texts", "active={value.length}"), "a2b2", "b3c3d3"],
  ["texts-given", rows("Texts", given), "a:0b:1", "b:0c:1d:2"],
  ["picks-value", value("Picks"), "a:0b:1", "a:1b:2", ["on,off", "off,on"]],
  ["picks-plain", value("Picks", ""), "a1", "0b", ["on,off", "off,on"]],
  ["picks-rows", rows("Picks", "active={value.length - 1}"), "0b", "01d"],
  ["side-fixed", page("0", "1", `<Data rows={["a", "b"]}><Side ${given} /></Data><q>{value}</q>`), "x:00", "x:01"],
  ["side-rows", rows("Side", "", '["a", "b"]', '["c"]'), "many", "one"],
  ["marked-value", value("SidesMarked"), "a:0b:1", "a:0b:1", ["on,off", "off,on"]],
  ["marked-back", value("SidesMarked").replace("$state(0)", "$state(1)").replace("value = 1", "value = 0"), "a:0b:1", "a:0b:1", ["off,on", "on,off"]],
  ["marked-rows", rows("SidesMarked"), "ab", "bcd"],
  ["plain-value", value("SidesPlain"), "a:0b:1", "a:0b:1", ["on,off", "off,on"]],
  ["plain-rows", rows("SidesPlain", "active={value.length - 2}"), "a0b0", "b1c1d1"],
  ["outer-value", value("SidesOuter"), "<a>:0<b>:1", "<a>:0<b>:1", ["on,off", "off,on"]],
  ["outer-rows", rows("SidesOuter", "active={value.length - 2}"), "<a><b>", "<b><c><d>"],
  ["constant-value", value("Constant"), "none", "ak:7bk:7"],
  ["constant-rows", rows("Constant", "active={value.length - 2}"), "none", "bkckdk"],
  ["constant-given", rows("Constant", `active={value.length - 2} ${given}`), "none", "bk:7ck:7dk:7"],
  ["below-value", value("Below", ""), "abz", "abz", ["off", "on"]],
  ["below-rows", rows("Below"), "abz", "bcdz"],
  ["framed-value", value("Framed", ""), "abx", "abx", ["off", "on"]],
  ["framed-rows", rows("Framed"), "abx", "bcdx"],
  ["side-back", rows("Side", "active={value.length}", '["c"]', '["a", "b"]'), "one", "many"],
];

const root = `providers-around-${process.pid}`;
let server: StaticServer;

test.beforeAll(async () => {
  const files = Object.fromEntries(cases.map(([name, source]) => [`src/pages/${name}.tsx`, source.replace("NAME", "..")]));
  const inside = value("Near").replace("NAME", "../..").replace("<Data rows={[\"a\", \"b\"]}>", "").replace("</Data>", "");
  const site = writeSite(root, { ...devFiles, "src/parts.tsx": parts, "src/pages/in/_layout.tsx": layout, "src/pages/in/one.tsx": inside, ...files });
  expect((await build({ root: site })).diagnostics).toEqual([]);
  server = await startStaticServer({ root: `${site}/dist`, level: 1, port: 0 });
});

test.afterAll(async () => {
  await server?.close();
  removeSite(root);
});

for (const [name, , before, after, titles] of cases) {
  test(`${name} shows what its nearest provider gives, before a press and after`, async ({ page: tab }) => {
    const errors: string[] = [];
    tab.on("pageerror", (error) => errors.push(String(error)));
    await tab.goto(`${server.url}/${name}/`);
    const text = (): Promise<string> => tab.locator("main").evaluate((main) => [...main.children].slice(1).map((one) => (one as unknown as { innerText: string }).innerText.replace(/\s/g, "")).join(""));
    const marks = (): Promise<string> => tab.locator("main li").evaluateAll((all) => all.map((one) => one.getAttribute("title")).join());
    await expect.poll(text).toBe(before);
    if (titles !== undefined) expect(await marks()).toBe(titles[0]);
    await tab.locator("main > button").click();
    await expect.poll(text).toBe(after);
    if (titles !== undefined) await expect.poll(marks).toBe(titles[1]);
    expect(errors).toEqual([]);
  });
}

test("a fixed provider below a layout with state keeps its rows", async ({ page: tab }) => {
  await tab.goto(`${server.url}/in/one/`);
  await tab.locator("#frame").click();
  await tab.locator("main > button").click();
  await expect(tab.locator("main li").nth(1)).toHaveAttribute("title", "on");
  await expect(tab.locator("main li")).toHaveText(["x:0", "y:1"]);
});
