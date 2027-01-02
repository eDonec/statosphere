import { deepEqual, equal, match } from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, describe, it } from "node:test";
import { build } from "../src/build/index.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const list = `type Shape = (props: { index: number }) => JSX.Element;
type P = { rows: { name: string }[]; shape: Shape };
export const List = ({ rows, shape }: P) => <ul>{rows.map((row, index) => <Item key={row.name} index={index} shape={shape} />)}</ul>;
const Item = ({ index, shape }: { key?: string; index: number; shape: Shape }) => <li>{shape({ index })}</li>;
export const Around = (props: P) => <div><List {...props} /></div>;
export const pick = (shape: Shape): Shape => shape;
export const choose: Shape = ({ index }) => (index === 1 ? <b>second</b> : <i>other</i>);
export const held = { shape: choose };
`;
const chooser = "({ index }) => (index === 1 ? <b>second</b> : <i>other</i>)";
const rows = '[{ name: "a" }, { name: "b" }]';
const fixed = (shape: string, tag = "List"): string => `import { Around, choose, held, List, pick } from "../list.tsx";\nexport default () => <main><${tag} rows={${rows}} shape={${shape}} /></main>;\n`;
const live = (shape: string, more = "", tag = "List"): string => `import { Around, choose, held, List, pick } from "../list.tsx";
export default function Live() {
  let rows = $state([{ name: "a" }]);
  return <main><button onClick={() => (rows = [...rows, { name: "b" }])}>Add</button><${tag} rows={rows} shape={${shape}} />${more}</main>;
}
`;
const plain = "({ index }) => <u>{index}</u>";

let count = 0;
async function run(pages: Readonly<Record<string, string>>, parts = list) {
  const site = `called-parts-${count++}-${process.pid}`;
  const root = writeSite(site, { ...devFiles, "src/list.tsx": parts, ...Object.fromEntries(Object.entries(pages).map(([name, source]) => [`src/pages/${name}.tsx`, source])) });
  after(() => removeSite(site));
  const { diagnostics } = await build({ root, workers: 1 });
  const textOf = (page: string): string => readFileSync(`${root}/dist/${page}`, "utf8");
  return { diagnostics, html: (page: string): string => /<main.*<\/main>/s.exec(textOf(page))?.[0] ?? "", scripts: (page: string): number => textOf(page).split("<script").length - 1 };
}

const written = "<main><ul><li><i>other</i></li><li><b>second</b></li></ul></main>";

describe("a function that a list calls for an element", () => {
  const statement = "({ index }) => { if (index === 1) return <b>second</b>; return <i>other</i>; }";
  for (const [name, shape, tag, html] of [
    ["in a condition", chooser, "List", written],
    ["by a statement", statement, "List", written],
    ["through a component around the list", chooser, "Around", written.replace("<main>", "<main><div>").replace("</main>", "</div></main>")],
  ] as const) {
    it(`may choose its element ${name} in a use without state, beside a use with state`, async () => {
      const { diagnostics, html: of, scripts } = await run({ index: fixed(shape, tag), live: live(plain, "", tag) });
      deepEqual(diagnostics, []);
      equal(of("index.html"), html);
      equal(scripts("index.html"), 0);
    });
  }

  it("may do so on the page of the live list", async () => {
    const { diagnostics, html } = await run({ index: live(plain, `<List rows={${rows}} shape={${chooser}} />`) });
    deepEqual(diagnostics, []);
    match(html("index.html"), /<i>other<\/i><\/li><li[^>]*><b>second<\/b>/);
  });

  for (const [name, pages] of [
    ["one use gives it state", { index: fixed(plain), live: live(chooser) }],
    ["one use may give it state", { index: fixed(plain), live: live(`globalThis.name === "x" ? ${plain} : ${chooser}`) }],
    ["a use with state gives the result of a call", { index: fixed("choose"), live: live("pick(choose)") }],
    ["a use with state gives a member of an object", { index: fixed("choose"), live: live("held.shape") }],
  ] as const) {
    it(`is refused where ${name}`, async () => {
      const { diagnostics } = await run(pages);
      equal(diagnostics[0]?.code, "SS1900");
    });
  }
});

const optional = `type Draw = (props: { index: number }) => JSX.Element;
export const List = ({ rows, draw }: { rows: readonly string[]; draw?: Draw }) => <ul>{rows.map((row, index) => <Item key={row} index={index} draw={draw} />)}</ul>;
const Item = ({ index, draw }: { key?: string; index: number; draw?: Draw }) => <li>{draw ? draw({ index }) : <i>{index}</i>}</li>;
export const Tagged = ({ rows, Draw }: { rows: readonly string[]; Draw?: Draw }) => <ul>{rows.map((row, index) => <Tag key={row} index={index} Draw={Draw} />)}</ul>;
const Tag = ({ index, Draw }: { key?: string; index: number; Draw?: Draw }) => <li>{Draw ? <Draw index={index} /> : <i>{index}</i>}</li>;
export const Picked = ({ active, draw }: { active: number; draw?: Draw }) => <ul>{[0, 1].map((index) => <Pick key={index} index={index} on={active === index} draw={draw} />)}</ul>;
const Pick = ({ index, on, draw }: { key?: number; index: number; on: boolean; draw?: Draw }) => <li hidden={!on}>{draw ? draw({ index }) : <i>{index}</i>}</li>;
`;

describe("a function that a use may leave out", () => {
  const bold = "({ index }) => <b>{index}</b>";
  const fixedOf = (tag: string, prop: string): string => `import { ${tag} } from "../list.tsx";\nexport default () => <main><${tag} rows={["a", "b"]} ${prop}={${bold}} /></main>;\n`;
  const liveOf = (tag: string, more = ""): string => `import { ${tag} } from "../list.tsx";
export default function Live() {
  let rows = $state(["a"]);
  return <main><button onClick={() => (rows = ["a", "b"])}>Add</button><${tag} rows={rows} ${more} /></main>;
}
`;
  for (const [tag, prop] of [["List", "draw"], ["Tagged", "Draw"]] as const) {
    it(`is called by the build in a fixed ${tag} beside a live one without it`, async () => {
      const { diagnostics, html, scripts } = await run({ index: fixedOf(tag, prop), live: liveOf(tag) }, optional);
      deepEqual(diagnostics, []);
      equal(html("index.html"), "<main><ul><li><b>0</b></li><li><b>1</b></li></ul></main>");
      equal(scripts("index.html"), 0);
      match(html("live/index.html"), /<i[^>]*>0<\/i>/);
    });

    it(`may be given to a live ${tag} too`, async () => {
      const { diagnostics, html } = await run({ index: liveOf(tag, `${prop}={${bold}}`), live: liveOf(tag) }, optional);
      deepEqual(diagnostics, []);
      match(html("index.html"), /<b[^>]*>0<\/b>/);
    });
  }

  it("is found in a live row that gives it nothing that follows state", async () => {
    const { diagnostics, html } = await run({ index: `import { Picked } from "../list.tsx";
export default function Page() {
  let active = $state(0);
  return <main><button onClick={() => (active = 1)}>Next</button><Picked active={active} draw={${bold}} /></main>;
}
` }, optional);
    deepEqual(diagnostics, []);
    match(html("index.html"), /<b>0<\/b>.*<b>1<\/b>/);
  });
});

const readers = `type Draw = (props: { index: number; value: string }) => JSX.Element;
const Rows = $context<{ rows: readonly string[] }>();
export const Data = ({ rows, children }: { rows: readonly string[]; children: JSX.Element }) => <Rows.Provider value={{ rows }}><div>{children}</div></Rows.Provider>;
export function Around({ draw }: { draw?: Draw }) {
  const { rows } = $use(Rows);
  const ticks = $derived(rows.map((row) => ({ text: draw ? row : \`\${row}!\` })));
  return <ul>{ticks.map((tick, index) => <Tick key={index} index={index} text={tick.text} draw={draw} />)}</ul>;
}
const Tick = ({ index, text, draw }: { key?: number; index: number; text: string; draw?: Draw }) => <li>{draw ? draw({ index, value: text }) : <i>{text}</i>}</li>;
`;

describe("a function given to a reader of a context", () => {
  const reads = (rows: string, inside: string, state = "", button = ""): string => `import { Around, Data } from "../list.tsx";\nexport default function Page() {\n  ${state}return <main>${button}<Data rows={${rows}}>${inside}</Data></main>;\n}\n`;

  it("may be tested by a constant of it that follows state, where nothing there can change", async () => {
    const { diagnostics, html, scripts } = await run({
      index: reads('["a", "b"]', "<Around draw={({ value }) => <b>{value}</b>} />"),
      live: reads("rows", "<Around />", 'let rows = $state(["a"]);\n  ', '<button onClick={() => (rows = ["a", "b"])}>Add</button>'),
    }, readers);
    deepEqual(diagnostics, []);
    equal(html("index.html"), "<main><div><ul><li><b>a</b></li><li><b>b</b></li></ul></div></main>");
    equal(scripts("index.html"), 0);
    match(html("live/index.html"), /<i[^>]*>a!<\/i>/);
  });
});

describe("a function that a component picks out of a prop", () => {
  const picks = `type Draw = (props: { n: number; end: string }) => JSX.Element;
const given = (n: number) => ({ n });
const Item = ({ n, draw }: { key?: number; n: number; draw?: Draw }) => <li>{draw ? draw({ ...given(n), end: "." }) : <u>{n}</u>}</li>;
const Items = ({ rows, draw }: { rows: readonly number[]; draw?: Draw }) => <ul>{rows.map((n, i) => <Item key={i} n={n} draw={draw} />)}</ul>;
export const List = ({ rows, label }: { rows: readonly number[]; label?: boolean | string | null | Draw }) => <Items rows={rows} draw={typeof label === "function" ? label : undefined} />;
`;
  for (const label of ["label", "label={true}", "label={false}", "label={null}", "label={undefined}", 'label="visitors"', 'label="Visitors"', ""]) {
    it(`stays with the build beside a live list with ${label === "" ? "nothing" : `\`${label}\``}`, async () => {
      const { diagnostics, html, scripts } = await run({
        index: 'import { List } from "../list.tsx";\nexport default () => <main><List rows={[1, 2]} label={({ n }) => <b>{n}</b>} /></main>;\n',
        live: `import { List } from "../list.tsx";\nexport default function Page() {\n  let rows = $state([1, 2]);\n  return <main><button onClick={() => (rows = [3])}>Change</button><List rows={rows} ${label} /></main>;\n}\n`,
      }, picks);
      deepEqual(diagnostics, []);
      equal(html("index.html"), "<main><ul><li><b>1</b></li><li><b>2</b></li></ul></main>");
      equal(scripts("index.html"), 0);
      match(html("live/index.html"), /<u[^>]*>1<\/u>/);
    });
  }
});

describe("a function written beside a spread of an object", () => {
  const spreads = (tag: string): string => `type Shape = (props: { index: number }) => JSX.Element;
const Data = $context<{ data: readonly number[] }>();
export const Chart = ({ data, children }: { data: readonly number[]; children: JSX.Element }) => <Data.Provider value={{ data }}><div>{children}</div></Data.Provider>;
const band = (at: number): { at: number } => ({ at });
export const Bar = ({ shape }: { shape?: Shape }) => <section>{shape ? ${tag} : <u>plain</u>}</section>;
const Bars = ({ at, shape }: { at: number; shape: Shape }) => {
  const { data } = $use(Data);
  return <ul title={String(at)}>{data.map((value, index) => <Slot key={value} index={index} shape={shape} />)}</ul>;
};
const Slot = ({ index, shape }: { key?: number; index: number; shape: Shape }) => <li>{shape({ index })}</li>;
`;
  const pages = {
    index: `import { Bar, Chart } from "../list.tsx";\nexport default () => <main><Chart data={[1, 2]}><Bar shape={${chooser}} /></Chart></main>;\n`,
    live: 'import { Bar, Chart } from "../list.tsx";\nexport default function Page() {\n  let data = $state([1]);\n  return <main><button onClick={() => (data = [2])}>Change</button><Chart data={data}><Bar /></Chart></main>;\n}\n',
  };

  it("is the one that is written after the spread", async () => {
    const { diagnostics, html, scripts } = await run(pages, spreads("<Bars {...band(1)} shape={shape} />"));
    deepEqual(diagnostics, []);
    equal(html("index.html"), '<main><div><section><ul title="1"><li><i>other</i></li><li><b>second</b></li></ul></section></div></main>');
    equal(scripts("index.html"), 0);
  });

  it("may be another one where the spread comes later", async () => {
    const { diagnostics } = await run(pages, spreads("<Bars shape={shape} {...band(1)} />"));
    deepEqual([...new Set(diagnostics.map(({ code }) => code))], ["SS1900"]);
  });
});
