import { deepEqual, equal, match, doesNotMatch } from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, describe, it } from "node:test";
import { build } from "../src/build/index.ts";
import { removeSite, writeSite } from "./helpers/site.ts";
import { devFiles } from "./helpers/dev-site.ts";

let count = 0;
const made: string[] = [];

async function run(pages: Record<string, string>, parts: string, more: Record<string, string> = {}) {
  const site = `providers-around-${process.pid}-${count++}`;
  made.push(site);
  const root = writeSite(site, { ...devFiles, "src/parts.tsx": parts, ...more, ...Object.fromEntries(Object.entries(pages).map(([name, text]) => [`src/pages/${name}.tsx`, text])) });
  const { diagnostics } = await build({ root });
  const html = (name: string): string => /<main.*<\/main>/s.exec(readFileSync(`${root}/dist/${name}/index.html`, "utf8"))?.[0] ?? "";
  return { codes: diagnostics.map(({ code, file }) => `${code} ${file}`), diagnostics, html };
}

after(() => {
  for (const site of made) removeSite(site);
});

const head = `type Draw = (props: { row: string; at: number }) => JSX.Element;
const Rows = $context<{ rows: readonly string[] }>();
export const Data = ({ rows, children }: { rows: readonly string[]; children: JSX.Element }) => <Rows.Provider value={{ rows }}><div>{children}</div></Rows.Provider>;
`;
const list = `export const List = ({ active, draw }: { active?: number; draw?: Draw }) => {
  const { rows } = $use(Rows);
  return <ol>{rows.map((row, at) => <li key={row} title={at === active ? "on" : "off"}>{draw ? draw({ row, at }) : <i>{row}</i>}</li>)}</ol>;
};
`;
const drawn = "draw={({ row, at }) => <b>{`${row}${at}`}</b>}";
const value = (inside: string): string => `import { Data, List } from "../parts.tsx";
export default function Page() {
  let active = $state(0);
  return <main><button type="button" onClick={() => (active = 1)}>Next</button><Data rows={["a", "b"]}>${inside}</Data></main>;
}
`;
const rows = (inside: string): string => `import { Data, List } from "../parts.tsx";
export default function Page() {
  let rows = $state(["a", "b"]);
  return <main><button type="button" onClick={() => (rows = ["c"])}>Next</button><Data rows={rows}>${inside}</Data></main>;
}
`;

describe("a reader of a context whose nearest provider is fixed", () => {
  const cut = (inner: string): string => `${head}${list.replace("export const List", "const Inner")}export const List = ({ active, draw }: { active?: number; draw?: Draw }) => ${inner};\n`;
  const near = '<Rows.Provider value={{ rows: ["x", "y"] }}><section><Inner active={active} draw={draw} /></section></Rows.Provider>';

  it("is no list in state where another page gives the outer provider state", async () => {
    const { codes, html } = await run({ value: value(`<List active={active} ${drawn} />`), rows: rows("<List />") }, cut(near));
    deepEqual(codes, []);
    match(html("value"), /<b[^>]*>x0<\/b>/);
    match(html("rows"), /<i>x<\/i>/);
    doesNotMatch(html("rows"), /<i>a<\/i>/);
  });

  for (const [name, inner, ...others] of [
    ["there is a second use outside of it", `<div>${near}<Inner active={active} draw={draw} /></div>`],
    ["the part is held in a constant that stands in both places", '{ const part = <Inner active={active} draw={draw} />; return <div><Rows.Provider value={{ rows: ["x", "y"] }}><section>{part}</section></Rows.Provider>{part}</div>; }', "SS1900 src/parts.tsx"],
  ] as const) {
    it(`is one where ${name}`, async () => {
      const { codes } = await run({ value: value(`<List active={active} ${drawn} />`), rows: rows("<List />") }, cut(inner));
      deepEqual(codes, ["SS1310 src/parts.tsx", ...others]);
    });
  }

  const wrap = (inside: string): string => `<Rows.Provider value={{ rows: ["x", "y"] }}><section>${inside}</section></Rows.Provider>`;
  const again = 'const Again = ({ children, side, make, as: As }: { children?: JSX.Element; side?: JSX.Element; make?: () => JSX.Element; as?: (props: { draw?: Draw }) => JSX.Element }) => { let more = $state(["m"]); return <Rows.Provider value={{ rows: more }}><button type="button" onClick={() => (more = ["n"])}>More</button>{children}{side}{make?.()}{As && <As />}</Rows.Provider>; };\n';
  for (const [name, inside] of [
    ["around its children", "<Again><Inner active={active} draw={draw} /></Again>"],
    ["around its children, deeper", "<Again><p><Inner active={active} draw={draw} /></p></Again>"],
    ["around an element that it is given", "<Again side={<Inner active={active} draw={draw} />} />"],
    ["around what a function makes", "<Again make={() => <Inner active={active} draw={draw} />} />"],
    ["around a component that it is given", "<Again as={Inner} />"],
    ["around a part of a part", "<Again><Between /></Again>"],
  ] as const) {
    it(`is one where a part between them puts a provider in state ${name}`, async () => {
      const { codes } = await run({ rows: rows("<List />") }, `${cut(wrap(inside))}${again}const Between = () => <p><Inner /></p>;\n`);
      deepEqual([...new Set(codes)], ["SS1310 src/parts.tsx"]);
    });
  }

  it("is no list in state where the fixed provider stands inside of that part", async () => {
    const { codes, html } = await run({ rows: rows("<List />") }, `${cut(`<Again>${wrap("<Inner active={active} draw={draw} />")}</Again>`)}${again}`);
    deepEqual(codes, []);
    match(html("rows"), /<i>x<\/i>/);
  });

  it("is one where one of two ways to it has no nearer provider", async () => {
    const inner = `{ const part = <Inner />; const near = ${wrap("{part}")}; const far = <p>{part}</p>; const both = <div>{near}{far}</div>; return <Again>{both}</Again>; }`;
    const { codes } = await run({ rows: rows("<List />") }, `${cut(inner)}${again}`);
    deepEqual([...new Set(codes)], ["SS1310 src/parts.tsx"]);
  });

  it("is one where the reader is handed on as a value", async () => {
    const parts = `${cut('<Rows.Provider value={{ rows: ["x", "y"] }}><section><Inner active={active} draw={draw} /></section></Rows.Provider>')}export const parts = { Inner };\n`;
    const { codes } = await run({ rows: rows("<List />") }, parts);
    deepEqual(codes, ["SS1310 src/parts.tsx"]);
  });

  it("is no list in state where each part stands in a module of its own", async () => {
    const [context = "", parts = ""] = cut(near).split(/(?=^export const Data)/m);
    const shared = `export ${context.slice(context.indexOf("const Rows"))}`;
    const draw = context.slice(0, context.indexOf("const Rows"));
    const [inner = "", outer = ""] = parts.slice(parts.indexOf("const Inner")).split(/(?=^export const List)/m);
    const more = {
      "src/rows.ts": shared,
      "src/inner.tsx": `import { Rows } from "./rows.ts";\nexport ${draw}export ${inner}`,
    };
    const { codes, html } = await run({ value: value(`<List active={active} ${drawn} />`), rows: rows("<List />") }, `import { Rows } from "./rows.ts";\nimport { Inner, type Draw } from "./inner.tsx";\n${parts.slice(0, parts.indexOf("const Inner"))}${outer}`, more);
    deepEqual(codes, []);
    match(html("rows"), /<i>x<\/i>/);
  });

  it("may give the whole context to a function of the build", async () => {
    const parts = `${head}const first = (all: { rows: readonly string[] }): string => all.rows[0] ?? "";
const Inner = ({ active }: { active?: number }) => { const all = $use(Rows); const one = first(all); return <p title={active === 1 ? "on" : "off"}>{one}</p>; };
export const List = ({ active }: { active?: number }) => <Rows.Provider value={{ rows: ["x", "y"] }}><section><Inner active={active} /></section></Rows.Provider>;
`;
    const { codes, html } = await run({ value: value("<List active={active} />"), rows: rows("<List />") }, parts);
    deepEqual(codes, []);
    match(html("rows"), /<p[^>]*>x<\/p>/);
  });

  const layout = `import type { LayoutProps } from "statosphere";
import { Data } from "../../parts.tsx";
const Frame = ({ children }: { children: JSX.Element }) => { let rows = $state(["a", "b"]); return <div><button type="button" onClick={() => (rows = ["c"])}>Next</button><Data rows={rows}>{children}</Data></div>; };
export default ({ children }: LayoutProps) => <Frame>{children}</Frame>;
`;
  const page = `import { List } from "../../parts.tsx";
export default function Page() { let active = $state(0); return <main><button type="button" onClick={() => (active = 1)}>Next</button><List active={active} ${drawn} /></main>; }
`;
  it("is no list in state below a layout that gives the outer provider state", async () => {
    const { codes } = await run({}, cut(near), { "src/pages/in/_layout.tsx": layout, "src/pages/in/one.tsx": page });
    deepEqual(codes, []);
  });

  it("is one where the layout has the nearest provider", async () => {
    const { codes } = await run({}, `${head}${list}`, { "src/pages/in/_layout.tsx": layout, "src/pages/in/one.tsx": page });
    deepEqual(codes, ["SS1310 src/parts.tsx"]);
  });
});

describe("a text beside a function that no use with state gives", () => {
  const item = `const Item = ({ row, at, active, draw }: { key?: string; row: string; at: number; active?: number; draw?: Draw }) => <li title={at === active ? "on" : "off"}>{TEXT}</li>;
export const List = ({ active, draw }: { active?: number; draw?: Draw }) => {
  const { rows } = $use(Rows);
  return <ol>{rows.map((row, at) => <Item key={row} row={row} at={at} active={active} draw={draw} />)}</ol>;
};
`;
  for (const text of ["draw ? draw({ row, at }) : row", "draw ? draw({ row, at }) : `${row}!`", 'typeof draw === "function" ? draw({ row, at }) : at', "draw ? draw({ row, at }) : active === at ? row : at", "draw ? draw({ row, at: at + (active ?? 0) }) : row"]) {
    it(`is the text alone in \`{${text}}\``, async () => {
      const { codes, html } = await run({ value: value(`<List active={active} ${drawn} />`), rows: rows("<List />") }, `${head}${item.replace("TEXT", text)}`);
      deepEqual(codes, []);
      match(html("value"), /<b[^>]*>a0<\/b>/);
      doesNotMatch(html("rows"), /<b[ >]/);
    });
  }

  it("is judged as it is written where the test follows state", async () => {
    const { codes } = await run({ rows: rows("<List active={rows.length} />") }, `${head}${item.replace("TEXT", "active === 1 ? draw!({ row, at }) : row")}`);
    equal(codes.length > 0, true);
  });
});

describe("a call in a row of a list in state", () => {
  it("is refused at the row, and not at a page whose rows are fixed", async () => {
    const { codes, diagnostics } = await run({ value: value(`<List active={active} ${drawn} />`), rows: rows("<List />") }, `${head}${list}`);
    deepEqual(codes, ["SS1310 src/parts.tsx"]);
    match(diagnostics[0]?.fix ?? "", /component of its own/);
  });
});

describe("a side that a context chooses, with a call in it", () => {
  const side = `${head}export const List = ({ active, draw }: { active?: number; draw?: Draw }) => {
  const { rows } = $use(Rows);
  return <div title={String(active)}>{rows.length > 1 ? <p>{draw ? draw({ row: "x", at: 0 }) : <i>many</i>}</p> : <b>one</b>}</div>;
};
`;
  const fixed = `import { Data, List } from "../parts.tsx";\nexport default () => <main><Data rows={["a", "b"]}><List ${drawn.replaceAll("b>", "u>")} /></Data></main>;\n`;
  for (const [name, inside] of [["nothing", "<List />"], ["a number", "<List active={1} />"], ["state", "<List active={rows.length} />"]] as const) {
    it(`builds beside a fixed use where the use with state gives ${name} and no function`, async () => {
      const { codes, html } = await run({ fixed, rows: rows(inside) }, side);
      deepEqual(codes, []);
      equal(html("fixed"), '<main><div><div title="undefined"><p><u>x0</u></p></div></div></main>');
      match(html("rows"), /<i>many<\/i>/);
    });
  }
});

describe("a function inside an object that is spread", () => {
  const parts = `${head}const Item = ({ row, at, draw }: { key?: string; row: string; at: number; draw?: Draw }) => <li>{draw ? draw({ row, at }) : row}</li>;
export const List = ({ draw }: { active?: number; draw?: Draw }) => {
  const { rows } = $use(Rows);
  return <ol>{rows.map((row, at) => <Item key={row} row={row} at={at} draw={draw} />)}</ol>;
};
`;
  const held = (use: string): string => rows(use).replace("export default", "const held = { draw: (({ row, at }) => <b>{`${row}${at}`}</b>) as (props: { row: string; at: number }) => JSX.Element };\nexport default");

  it("is not found, and the message says to write it as an attribute as well", async () => {
    const { codes, diagnostics } = await run({ rows: held("<List {...held} />") }, parts);
    deepEqual(codes, ["SS1001 src/parts.tsx"]);
    match(diagnostics[0]?.fix ?? "", /\{\.\.\.held\} draw=\{held\.draw\}/);
  });

  it("is found where it is an attribute as well", async () => {
    const { codes, html } = await run({ rows: held("<List {...held} draw={held.draw} />") }, parts);
    deepEqual(codes, []);
    match(html("rows"), /<b[^>]*>a0<\/b>/);
  });
});

describe("a function of two elements in a use where nothing follows", () => {
  const shapes = {
    "in the component": 'export const List = ({ draw }: { draw?: Draw }) => { const { rows } = $use(Rows); return <p>{draw ? draw({ row: rows.join(), at: 0 }) : <i>{rows.join()}</i>}</p>; };\n',
    "in a row of its own": 'const Item = ({ row, at, draw }: { key?: string; row: string; at: number; draw?: Draw }) => <li>{draw ? draw({ row, at }) : row}</li>;\nexport const List = ({ draw }: { draw?: Draw }) => { const { rows } = $use(Rows); return <ol>{rows.map((row, at) => <Item key={row} row={row} at={at} draw={draw} />)}</ol>; };\n',
    "in a part between": 'const Inner = ({ draw }: { draw?: Draw }) => { const { rows } = $use(Rows); return <p>{draw ? draw({ row: rows.join(), at: 0 }) : <i>{rows.length}</i>}</p>; };\nexport const List = ({ draw }: { draw?: Draw }) => <div><Inner draw={draw} /></div>;\n',
    "in a component that is given the rows": null,
  };
  const two = "draw={({ row, at }) => <><b>{row}</b><u>{at}</u></>}";
  for (const [name, shape] of Object.entries(shapes)) {
    it(`builds ${name}, whatever another page passes`, async () => {
      const parts = shape ?? 'export const List = ({ rows = [], draw }: { rows?: readonly string[]; draw?: Draw }) => <p>{draw ? draw({ row: rows.join(), at: 0 }) : <i>{rows.join()}</i>}</p>;\n';
      const fixed = `import { Data, List } from "../parts.tsx";\nexport default () => <main><Data rows={["a", "b"]}><List ${shape === null ? 'rows={["a"]} ' : ""}${two} /></Data></main>;\n`;
      const { codes, html } = await run({ fixed, rows: rows(shape === null ? "<List rows={rows} />" : "<List />") }, `${head}${parts}`);
      deepEqual(codes, []);
      match(html("fixed"), /<b>a(,b)?<\/b><u>0<\/u>/);
      doesNotMatch(html("fixed"), /data-/);
    });
  }

  it("is refused where the rows follow state in the use that gives it", async () => {
    const { codes } = await run({ rows: rows(`<List ${two} />`) }, `${head}${shapes["in the component"]}`);
    deepEqual(codes, ["SS1001 src/pages/rows.tsx"]);
  });
});

describe("a function that only the build can call, given where nothing follows", () => {
  const secret = { "src/secret.ts": 'import { readFileSync } from "node:fs";\nexport const secret = (): string => (typeof readFileSync === "function" ? "s" : "t");\n' };
  const text = "textOf={(row) => row + secret()}";
  const parts = `${head}type Given = { textOf?: (row: string) => string };
const Tone = $context<{ tone: string }>();
export const Shade = ({ tone, children }: { tone: string; children: JSX.Element }) => <Tone.Provider value={{ tone }}><div>{children}</div></Tone.Provider>;
export const Wrap = ({ rows, children }: { rows: readonly string[]; children: JSX.Element }) => <Data rows={rows}><section>{children}</section></Data>;
export const Loose = ({ rows, children }: { rows?: readonly string[]; children: JSX.Element }) => (rows ? <Data rows={rows}>{children}</Data> : <section>{children}</section>);
export const Text = ({ textOf }: Given) => { const { rows } = $use(Rows); return <p>{textOf ? textOf(rows.join()) : rows.join()}</p>; };
export const Mid = (props: Given) => <div><Text {...props} /></div>;
const Cell = ({ row, textOf }: Given & { row: string }) => <b>{textOf ? textOf(row) : row}</b>;
export const Hands = ({ textOf }: Given) => { const { rows } = $use(Rows); return <div><Cell row={rows.join()} textOf={textOf} /></div>; };
export const Listed = ({ textOf }: Given) => { const { rows } = $use(Rows); return <ul>{rows.map((row) => <li key={row}>{textOf ? textOf(row) : row}</li>)}</ul>; };
export const Shaded = ({ textOf }: Given) => { const { rows } = $use(Rows); const { tone } = $use(Tone); return <p title={tone}>{textOf ? textOf(rows.join()) : rows.join()}</p>; };
export const Own = ({ textOf }: Given) => { const { rows } = $use(Rows); let n = $state(0); return <p title={String(n)} onClick={() => (n += 1)}>{textOf ? textOf(rows.join()) : rows.join()}</p>; };
`;
  const names = ["Text", "Mid", "Hands", "Listed", "Shaded", "Own"];
  const source = (state: string, inside: string): string => `import { secret } from "../secret.ts";
import { Data, Loose, Shade, Wrap, ${names.join(", ")} } from "../parts.tsx";
export default function Page() {
  let value = $state(${state});
  return <main><button type="button" onClick={() => (value = ${state})}>{value.length}</button>${inside}</main>;
}
`;
  const live = source('["c"]', `<Shade tone="t"><Data rows={value}>${names.map((name) => `<${name} />`).join("")}</Data></Shade>`);
  const fixed = 'rows={["a", "b"]}';

  for (const name of ["Text", "Mid", "Hands", "Listed", "Shaded"]) {
    it(`stays in the build for ${name} on a page with a script of its own`, async () => {
      const { codes, html } = await run({ live, fixed: source('"x"', `<Shade tone="t"><Data ${fixed}><${name} ${text} /></Data></Shade>`) }, parts, secret);
      deepEqual(codes, []);
      equal(html("fixed").match(/data-c=/g)?.length, 1);
    });
  }

  for (const [name, inside] of Object.entries({ "a provider of its own": `<Data rows={value}><Data ${fixed}><Text ${text} /></Data></Data>`, "a provider two components deep": `<Data rows={value}><Wrap ${fixed}><Text ${text} /></Wrap></Data>` })) {
    it(`stays in the build inside ${name}, in one that follows state`, async () => {
      const { codes } = await run({ page: source('["c"]', inside) }, parts, secret);
      deepEqual(codes, []);
    });
  }

  for (const [name, inside] of Object.entries({
    "the rows follow": `<Data rows={value}><Text ${text} /></Data>`,
    "another context that it reads follows": `<Shade tone={value.join()}><Data ${fixed}><Shaded ${text} /></Data></Shade>`,
    "the component has state of its own": `<Data ${fixed}><Own ${text} /></Data>`,
    "the component around it may provide or not": `<Data rows={value}><Loose ${fixed}><Text ${text} /></Loose></Data>`,
  })) {
    it(`goes to the browser where ${name}`, async () => {
      const { codes } = await run({ live, page: source('["c"]', inside) }, parts, secret);
      deepEqual(codes, ["SS1134 src/secret.ts"]);
    });
  }
});

describe("a component that returns what a function makes, with state beside fixed rows", () => {
  const parts = `${head}export const List = ({ active, draw }: { active?: number; draw?: Draw }) => { const { rows } = $use(Rows); return draw ? draw({ row: rows.join(), at: 0 }) : <i title={String(active)}>{rows.join()}</i>; };\n`;
  for (const [name, draw] of Object.entries({ "one element": "draw={({ row, at }) => <b>{row}{at}</b>}", "two elements": "draw={({ row, at }) => <><b>{row}</b><u>{at}</u></>}" })) {
    it(`builds with ${name}, whatever another page passes`, async () => {
      const { codes, diagnostics, html } = await run({ value: value(`<List active={active} ${draw} />`), rows: rows("<List />") }, parts);
      deepEqual(codes, [], diagnostics[0]?.message);
      match(html("value"), /<b[^>]*>a,b/);
    });
  }
});

describe("a component that gives on the context it reads", () => {
  const parts = `${head}const Rest = ({ children }: { children: JSX.Element }) => { const { rows } = $use(Rows); return <Rows.Provider value={{ rows: [...rows, "z"] }}><section>{children}</section></Rows.Provider>; };
const Deep = ({ draw }: { draw?: Draw }) => { const { rows } = $use(Rows); return <p>{draw ? draw({ row: rows.join(), at: 0 }) : <i>{rows.join()}</i>}</p>; };
export const List = ({ draw }: { draw?: Draw }) => <Rest><Deep draw={draw} /></Rest>;
`;
  it("takes a function of two elements where nothing follows around it", async () => {
    const fixed = 'import { Data, List } from "../parts.tsx";\nexport default () => <main><Data rows={["a"]}><List draw={({ row, at }) => <><b>{row}</b><u>{at}</u></>} /></Data></main>;\n';
    const { codes, html } = await run({ fixed, rows: rows("<List />") }, parts);
    deepEqual(codes, []);
    match(html("fixed"), /<b>a,z<\/b><u>0<\/u>/);
  });
});
