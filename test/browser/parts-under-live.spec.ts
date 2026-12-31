import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const parts = `type Draw = (props: { name: string; at: number }) => JSX.Element;
const Rows = $context<{ rows: readonly string[] }>();
const Other = $context<{ word: string }>();
export const Data = ({ rows, children }: { rows: readonly string[]; children: JSX.Element }) => <Rows.Provider value={{ rows }}><div>{children}</div></Rows.Provider>;
export const Names = ({ draw }: { draw?: Draw }) => {
  const { rows } = $use(Rows);
  return <ul>{rows.map((name, at) => <Name key={name} name={name} at={at} draw={draw} />)}</ul>;
};
const Name = ({ name, at, draw }: { key?: string; name: string; at: number; draw?: Draw }) => <li>{draw ? draw({ name, at }) : <i>{name}</i>}</li>;
export const Pie = ({ label, rows }: { label?: boolean | Draw; rows?: readonly string[] }) => {
  const outer = $use(Rows);
  return <Rows.Provider value={{ rows: rows ?? outer.rows }}><section>{label && <Names draw={typeof label === "function" ? label : undefined} />}</section></Rows.Provider>;
};
export function Own({ children }: { children: JSX.Element }) {
  let rows = $state(["a"]);
  return <div><button type="button" onClick={() => (rows = ["a", "b"])}>Add</button><Data rows={rows}>{children}</Data></div>;
}
export const Frame = ({ head, rows }: { head: JSX.Element; rows: readonly string[] }) => <Data rows={rows}><header>{head}</header></Data>;
export const Word = ({ word, children }: { word: string; children: JSX.Element }) => <Other.Provider value={{ word }}><div>{children}</div></Other.Provider>;
export const Worded = ({ children }: { children: JSX.Element }) => {
  const { word } = $use(Other);
  return <Rows.Provider value={{ rows: ["a", word] }}><div>{children}</div></Rows.Provider>;
};
`;
const slices = `type Shape = (props: { size: number; on: boolean }) => JSX.Element;
const Sizes = $context<{ rows: readonly { size: number }[] }>();
const given = (item: { size: number }) => ({ size: item.size * 2 });
export const Chart = ({ rows, children }: { rows: readonly { size: number }[]; children: JSX.Element }) => <Sizes.Provider value={{ rows }}><div>{children}</div></Sizes.Provider>;
export const Slices = ({ active, shape }: { active?: number; shape?: Shape }) => {
  const { rows } = $use(Sizes);
  return <ul>{rows.map((item, i) => <Slice key={i} item={item} on={active === i} shape={shape} />)}</ul>;
};
export const Turned = ({ active, shape }: { active?: number; shape?: Shape }) => {
  const { rows } = $use(Sizes);
  return <div>{active === undefined ? <ul>{rows.map((item, i) => <Slice key={i} item={item} on={false} shape={shape} />)}</ul> : <ol>{rows.map((item, i) => <Slice key={i} item={item} on={active === i} shape={shape} />)}</ol>}</div>;
};
export const Half = ({ active }: { active?: number }) => {
  const { rows } = $use(Sizes);
  return <Sizes.Provider value={{ rows: rows.slice(0, 2) }}><Count active={active} /></Sizes.Provider>;
};
const Count = ({ active }: { active?: number }) => {
  const { rows } = $use(Sizes);
  return <p>{active === undefined ? "none" : \`\${active} of \${rows.length}\`}</p>;
};
const Slice = ({ item, on, shape }: { key?: number; item: { size: number }; on: boolean; shape?: Shape }) => <li><b hidden={on}>{shape ? shape({ ...given(item), on: false }) : <i>{item?.size}</i>}</b><b hidden={!on}>{shape ? shape({ ...given(item), on: true }) : <i>on</i>}</b></li>;
`;
const imports = 'import { Data, Frame, Names, Own, Pie, Word, Worded } from "../parts.tsx";\n';
const live = (inside: string, before = ""): string => `${imports}${before}
export default function Page() {
  let rows = $state(["a"]);
  return <main><button type="button" onClick={() => (rows = ["a", "b"])}>Add</button>${inside}</main>;
}
`;
const draw = (tag: string): string => `({ name, at }) => <${tag}>{\`\${name}\${at}\`}</${tag}>`;

const pages: Record<string, string> = {
  direct: live(`<Data rows={rows}><Names draw={${draw("b")}} /></Data>`),
  deeper: live(`<Data rows={rows}><p>x</p><Pie label={${draw("em")}} /></Data>`),
  own: `${imports}export default () => <main><Own><Names draw={${draw("u")}} /></Own></main>;\n`,
  attribute: live(`<Frame rows={rows} head={<Names draw={${draw("s")}} />} />`),
  given: live(`<Data rows={["z"]}><Pie rows={rows} label={${draw("q")}} /></Data>`),
  held: `${imports}const Inner = () => <Names draw={${draw("kbd")}} />;\nexport default () => <main><Own><Inner /></Own></main>;\n`,
  value: `${imports}const Inner = () => <Names draw={${draw("dfn")}} />;\nconst Hold = ({ As }: { As: () => JSX.Element }) => <Own><As /></Own>;\nexport default () => <main><Hold As={Inner} /></main>;\n`,
  nested: `${imports}export default function Page() {
  let groups = $state([{ id: 1, rows: ["a"] }]);
  return <main><button type="button" onClick={() => (groups = [{ id: 1, rows: ["a", "b"] }])}>Add</button>{groups.map(({ id, rows }) => <section key={id}><Data rows={rows}><Names draw={${draw("ins")}} /></Data></section>)}</main>;
}
`,
  named: live(`<Data rows={rows}>{inner}</Data>`).replace("  return <main>", `  const inner = <Names draw={${draw("var")}} />;\n  return <main>`),
};
const other = live(`<Word word={rows.length === 1 ? "x" : "y"}><Worded><Names draw={${draw("samp")}} /></Worded></Word>`);
const still = `${imports}export default () => <main><Data rows={["a", "b"]}><Pie label={({ name, ...rest }) => <cite title={String(rest.at)}>{name}</cite>} /><Names /></Data></main>;\n`;

const sliced = (inside: string, state: string, next: string): string => `import { Chart, Half, Slices, Turned } from "../slices.tsx";
export default function Page() {
  let value = $state(${state});
  return <main><button type="button" onClick={() => (value = ${next})}>Next</button>${inside}</main>;
}
`;
const pair = "<Chart rows={[{ size: 1 }, { size: 2 }]}>";
const shape = "shape={({ size, on }) => <u>{`${size}${on}`}</u>}";
const turned = (first: string, next: string, given = shape): string => sliced(`${pair}<Turned active={value} ${given} /></Chart>`, `${first} as number | undefined`, `value === ${first} ? ${next} : ${first}`);
const slicePages = {
  "src/slices.tsx": slices,
  "src/pages/grows.tsx": sliced("<Chart rows={value}><Slices /></Chart>", "[{ size: 1 }]", "[{ size: 1 }, { size: 5 }]"),
  "src/pages/picked.tsx": sliced("<Chart rows={[{ size: 1 }, { size: 2 }]}><Slices active={value} shape={({ size, on }) => <u>{`${size}${on}`}</u>} /></Chart>", "0", "1"),
  "src/pages/half.tsx": sliced("<Chart rows={value}><Half /><Turned /></Chart>", "[{ size: 1 }]", "[{ size: 1 }, { size: 5 }]"),
  "src/pages/handed.tsx": sliced(`${pair}<Half active={value} /></Chart>`, "1", "0"),
  "src/pages/off.tsx": turned("1", "undefined"),
  "src/pages/on.tsx": turned("undefined", "1"),
  "src/pages/whole.tsx": 'import { Chart, Slices } from "../slices.tsx";\nexport default () => <main><Chart rows={[{ size: 1 }, { size: 2 }]}><Slices shape={({ size, ...rest }) => <u title={String(rest.on)}>{size}</u>} /></Chart></main>;\n',
};

const sites: { root: string; server: StaticServer }[] = [];
const open = async (name: string, files: Readonly<Record<string, string>>): Promise<string> => {
  const root = writeSite(`${name}-${process.pid}`, { ...devFiles, "src/parts.tsx": parts, ...files });
  expect((await build({ root })).diagnostics).toEqual([]);
  const server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
  sites.push({ root, server });
  return server.url;
};
let url: string;

test.beforeAll(async () => {
  url = await open("parts-under-live", { ...slicePages, ...Object.fromEntries(Object.entries({ ...pages, other, still }).map(([name, source]) => [`src/pages/${name}.tsx`, source])) });
});

test.afterAll(async () => {
  for (const { root, server } of sites) {
    await server.close();
    removeSite(root.split("/").at(-1) as string);
  }
});

for (const name of Object.keys(pages)) {
  test(`a function given to a reader inside a live provider follows it: ${name}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`${url}/${name}/`);
    await expect(page.locator("li")).toHaveText(["a0"]);
    await page.getByRole("button").click();
    await expect(page.locator("li")).toHaveText(["a0", "b1"]);
    expect(errors).toEqual([]);
  });
}

test("a provider whose value reads another live context is live for its readers", async ({ page }) => {
  await page.goto(`${url}/other/`);
  await expect(page.locator("li")).toHaveText(["a0", "x1"]);
  await page.getByRole("button").click();
  await expect(page.locator("li")).toHaveText(["a0", "y1"]);
});

test("a function given only inside fixed providers stays with the build", async ({ page }) => {
  await page.goto(`${url}/still/`);
  await expect(page.locator("li")).toHaveText(["a", "b", "a", "b"]);
  await expect(page.locator("cite").nth(1)).toHaveAttribute("title", "1");
  await expect(page.locator("script")).toHaveCount(0);
});

test("a function whose blank row cannot be made is called by the build alone", async ({ page }) => {
  await page.goto(`${url}/whole/`);
  await expect(page.locator("b:not([hidden]) u")).toHaveText(["2", "4"]);
  await expect(page.locator("script")).toHaveCount(0);
  await page.goto(`${url}/picked/`);
  await expect(page.locator("b:not([hidden])")).toHaveText(["2true", "4false"]);
  await page.getByRole("button").click();
  await expect(page.locator("b:not([hidden])")).toHaveText(["2false", "4true"]);
  await page.goto(`${url}/grows/`);
  await page.getByRole("button").click();
  await expect(page.locator("b:not([hidden])")).toHaveText(["1", "5"]);
});

test("a page inside a layout that provides live rows follows them", async ({ page }) => {
  const layout = devFiles["src/pages/_layout.tsx"] as string;
  const inside = layout.replace("{children}", "<Own>{children}</Own>");
  expect(inside).not.toBe(layout);
  const at = await open("parts-in-layout", {
    "src/pages/_layout.tsx": `import { Own } from "../parts.tsx";\n${inside}`,
    "src/pages/index.tsx": `${imports}export default () => <main><Names draw={${draw("b")}} /></main>;\n`,
  });
  await page.goto(`${at}/`);
  await expect(page.locator("li")).toHaveText(["a0"]);
  await page.getByRole("button").click();
  await expect(page.locator("li")).toHaveText(["a0", "b1"]);
});

test("a prop that is only handed on is not sent before it has come", async ({ page }) => {
  await page.goto(`${url}/handed/`);
  await expect(page.locator("p")).toHaveText("1 of 2");
  await expect(page.locator("[data-c]:not([data-enhanced])")).toHaveCount(0);
  await expect(page.locator("p")).toHaveText("1 of 2");
  await page.getByRole("button").click();
  await expect(page.locator("p")).toHaveText("0 of 2");
});

for (const [name, first, next] of [["off", ["2false", "4true"], ["2false", "4false"]], ["on", ["2false", "4false"], ["2false", "4true"]]] as const) {
  test(`a side whose rows the build alone can make is shown with them: ${name}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`${url}/${name}/`);
    for (const texts of [first, next, first, next]) {
      await expect(page.locator("b:not([hidden])")).toHaveText([...texts]);
      await page.getByRole("button").click();
    }
    expect(errors).toEqual([]);
  });
}

test("rows of a side that the build cannot make stop it", async () => {
  const root = writeSite(`parts-under-live-stop-${process.pid}`, { ...devFiles, "src/slices.tsx": slices.replace("on={false} shape", "on={(item as unknown as { of: { on: boolean } }).of.on} shape"), "src/pages/index.tsx": turned("1", "undefined"), "src/pages/live.tsx": sliced("<Chart rows={value}><Turned active={1} /></Chart>", "[{ size: 1 }]", "[{ size: 1 }, { size: 5 }]") });
  await expect(build({ root })).rejects.toThrow(/SS2080[\s\S]*'on'/);
  removeSite(root.split("/").at(-1) as string);
});
