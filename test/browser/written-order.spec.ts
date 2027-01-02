import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const parts = `type Draw = (props: { n: number }) => JSX.Element;
export type P = { rows?: readonly number[]; label?: boolean | string | Draw };
const Rows = $context<{ rows: readonly number[] }>();
export const Data = ({ rows, children }: { rows: readonly number[]; children: JSX.Element }) => <Rows.Provider value={{ rows }}><div>{children}</div></Rows.Provider>;
const Item = ({ n, draw }: { key?: number; n: number; draw?: Draw }) => <li>{draw ? draw({ n }) : <u>{n}</u>}</li>;
const Items = ({ rows, draw }: { rows: readonly number[]; draw?: Draw }) => <ul>{rows.map((n, i) => <Item key={i} n={n} draw={draw} />)}</ul>;
export const List = ({ label }: P) => {
  const { rows } = $use(Rows);
  return <Items rows={rows} draw={typeof label === "function" ? label : undefined} />;
};
`;

const written: Readonly<Record<string, { text: string; tag: string }>> = {
  function: { text: "label={({ n }) => <b>{n}</b>}", tag: "b" },
  bare: { text: "label", tag: "u" },
  word: { text: 'label="visitors"', tag: "u" },
  false: { text: "label={false}", tag: "u" },
  undefined: { text: "label={undefined}", tag: "u" },
  chosen: { text: "label={yes ? ({ n }) => <b>{n}</b> : false}", tag: "b" },
  "not-chosen": { text: "label={yes ? false : ({ n }) => <b>{n}</b>}", tag: "u" },
};
const brought: Readonly<Record<string, { text: string; tag?: string }>> = {
  function: { text: "label={({ n }) => <i>{n}</i>}", tag: "i" },
  nothing: { text: "" },
  maybe: { text: "label={yes ? ({ n }) => <i>{n}</i> : undefined}", tag: "i" },
  false: { text: "label={false}", tag: "u" },
};
const orders: Readonly<Record<string, { text: (label: string) => string; isLast: boolean }>> = {
  before: { text: (label) => `${label} {...props}`, isLast: false },
  after: { text: (label) => `{...props} ${label}`, isLast: true },
  between: { text: (label) => `{...box} ${label} {...props}`, isLast: false },
};

interface Case {
  name: string;
  tag: string;
  source: string;
}

const cases: Case[] = Object.entries(orders).flatMap(([order, { text, isLast }]) => Object.entries(written).flatMap(([value, own]) => Object.entries(brought).map(([bring, given]) => ({
  name: `${order}-${value}-${bring}`,
  tag: isLast ? own.tag : (given.tag ?? own.tag),
  source: `import { type P, Data, List } from "../parts.tsx";
const yes = true;
const box = { rows: [0] };
const Wrap = (props: P) => <List ${text(own.text)} />;
export default function Page() {
  let rows = $state([1]);
  return <main><button type="button" onClick={() => (rows = [2, 3])}>Change</button><Data rows={rows}><Wrap ${given.text} /></Data><Data rows={[7]}><Wrap ${given.text} /></Data></main>;
}
`,
}))));

const fixed = 'import { Data, List } from "../parts.tsx";\nexport default () => <main><Data rows={[8, 9]}><List label={({ n }) => <em>{n}</em>} /></Data></main>;\n';
const site = `written-order-${process.pid}`;
let root: string;
let server: StaticServer;

test.beforeAll(async () => {
  root = writeSite(site, { ...devFiles, "src/parts.tsx": parts, "src/pages/a-fixed.tsx": fixed, "src/pages/z-fixed.tsx": fixed, ...Object.fromEntries(cases.map(({ name, source }) => [`src/pages/${name}.tsx`, source])) });
  expect((await build({ root })).diagnostics).toEqual([]);
  server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
});

test.afterAll(async () => {
  await server?.close();
  removeSite(site);
});

const drawn = (tag: string, numbers: readonly number[]): string[] => numbers.map((n) => `<${tag}>${n}</${tag}>`);

for (const order of Object.keys(orders)) {
  test(`of an attribute and a spread of the props the later one counts, with the attribute ${order}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", ({ message }) => errors.push(message));
    const shown = (): Promise<string[]> => page.locator("main li").evaluateAll((items) => items.map((item) => [...item.children].filter(({ localName }) => localName !== "template").map(({ localName, textContent }) => `<${localName}>${textContent}</${localName}>`).join("")));
    for (const { name, tag } of cases.filter(({ name }) => name.startsWith(`${order}-`))) {
      await page.goto(`${server.url.replace(/\/$/, "")}/${name}/`);
      expect(await shown(), name).toEqual(drawn(tag, [1, 7]));
      await page.getByRole("button").click();
      await expect.poll(shown, { message: name }).toEqual(drawn(tag, [2, 3, 7]));
    }
    expect(errors).toEqual([]);
  });
}

test("the fixed use beside them keeps its function and ships no script", () => {
  for (const name of ["a-fixed", "z-fixed"]) {
    const html = readFileSync(`${root}/dist/${name}/index.html`, "utf8");
    expect(html).toContain("<ul><li><em>8</em></li><li><em>9</em></li></ul>");
    expect(html).not.toContain("<script");
  }
});
