import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const parts = `const Rows = $context<{ rows: readonly string[] }>();
export const Data = ({ rows, children }: { rows: readonly string[]; children: JSX.Element }) => <Rows.Provider value={{ rows }}><section>{children}</section></Rows.Provider>;
const half = (rows: readonly string[]) => rows.slice(0, 2);
export const Root = ({ active }: { active?: number }) => {
  const { rows } = $use(Rows);
  return <Rows.Provider value={{ rows: half(rows) }}><Text active={active} /></Rows.Provider>;
};
export const Inside = ({ active }: { active?: number }) => {
  const { rows } = $use(Rows);
  return <div><Rows.Provider value={{ rows: half(rows) }}><Text active={active} /></Rows.Provider></div>;
};
export const Listed = ({ active }: { active?: number }) => {
  const { rows } = $use(Rows);
  return <Rows.Provider value={{ rows: half(rows) }}><List active={active} /></Rows.Provider>;
};
export const Twice = ({ active, word }: { active?: number; word?: string }) => {
  const { rows } = $use(Rows);
  return <Rows.Provider value={{ rows: half(rows) }}><Text active={active} /><b title={word}>{word}</b></Rows.Provider>;
};
const Text = ({ active }: { active?: number }) => {
  const { rows } = $use(Rows);
  return <p>{active === undefined ? "none" : \`\${active} of \${rows.length}\`}</p>;
};
const List = ({ active }: { active?: number }) => {
  const { rows } = $use(Rows);
  return <p>{active === undefined ? <span>{rows.map((row) => <i key={row}>{row}</i>)}</span> : <em>{rows.map((row, at) => <i key={row}>{at === active ? \`\${row}!\` : row}</i>)}</em>}</p>;
};
`;
const page = (state: string, next: string, inside: string): string => `import { Data, Inside, Listed, Root, Twice } from "../parts.tsx";
export default function Page() {
  let value = $state<${state.startsWith("[") ? "string[]" : "number | undefined"}>(${state});
  return <main><button type="button" onClick={() => (value = value === ${state} ? ${next} : ${state})}>Next</button>${inside}</main>;
}
`;
const names = ["Root", "Inside", "Listed", "Twice"] as const;
const texts = { Listed: { 1: "ab!", 0: "a!b", undefined: "ab" }, other: { 1: "1 of 2", 0: "0 of 2", undefined: "none" } };
const steps = [["1", "0"], ["1", "undefined"], ["undefined", "1"]] as const;
const word = (name: string): string => (name === "Twice" ? ' word="w"' : "");
const files = Object.fromEntries(names.flatMap((name) => steps.map(([from, to]) => [`src/pages/${name.toLowerCase()}-${from}-${to}.tsx`, page(from, to, `<Data rows={["a", "b"]}><${name} active={value}${word(name)} /></Data>`)])));
const changing = `import { Data, Inside, Listed, Root, Twice } from "../parts.tsx";
export default function Page() {
  let rows = $state(["a"]);
  return <main><button type="button" onClick={() => (rows = ["a", "b", "c"])}>Next</button><Data rows={rows}><Root /><Inside active={1} /><Listed active={1} /><Twice /></Data></main>;
}
`;

const root = `handed-on-${process.pid}`;
let server: StaticServer;

test.beforeAll(async () => {
  const site = writeSite(root, { ...devFiles, "src/parts.tsx": parts, "src/pages/changing.tsx": changing, ...files });
  expect((await build({ root: site })).diagnostics).toEqual([]);
  server = await startStaticServer({ root: `${site}/dist`, level: 1, port: 0 });
});

test.afterAll(async () => {
  await server.close();
  removeSite(root);
});

for (const name of names) {
  for (const [from, to] of steps) {
    test(`a prop that <${name}> only hands on keeps its first value where another page changes the context: ${from} to ${to}`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(`${server.url}/${name.toLowerCase()}-${from}-${to}/`);
      await expect(page.locator("[data-c]").first()).toHaveAttribute("data-enhanced", "");
      const told = name === "Listed" ? texts.Listed : texts.other;
      for (const value of [from, to, from]) {
        await expect(page.locator("p")).toHaveText(told[value]);
        await page.getByRole("button").click();
      }
      expect(errors).toEqual([]);
    });
  }
}

test("the page that changes the context changes every part", async ({ page }) => {
  await page.goto(`${server.url}/changing/`);
  await expect(page.locator("p")).toHaveText(["none", "1 of 1", "a", "none"]);
  await page.getByRole("button").click();
  await expect(page.locator("p")).toHaveText(["none", "1 of 2", "ab!", "none"]);
});
