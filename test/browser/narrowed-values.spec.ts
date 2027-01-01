import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const list = "<ol>{rows.map((row, at) => <li key={row}>{at === active ? `${row}!` : row}</li>)}</ol>";
const parts = `const Rows = $context<{ rows: readonly string[] }>();
type Given = { active?: number; box?: { word?: string } };
export const Data = ({ rows, children }: { rows: readonly string[]; children: JSX.Element }) => <Rows.Provider value={{ rows }}><section>{children}</section></Rows.Provider>;
export const Side = ({ active }: Given) => { const { rows } = $use(Rows); return <div>{active === undefined ? <b>none</b> : ${list}}</div>; };
export const Both = ({ active }: Given) => { const { rows } = $use(Rows); return <div>{active === undefined ? <b>none</b> : ${list}}<s>{\`\${rows.length} \${active}\`}</s></div>; };
export const Whole = (props: Given) => { const { rows } = $use(Rows); return <div>{props.active === undefined ? <b>none</b> : ${list.replaceAll("active", "props.active")}}<s>{\`\${rows.length} \${props.active}\`}</s></div>; };
export const Held = (props: Given) => { const { rows } = $use(Rows); const word = props.box?.word; return <div>{word === undefined ? <b>none</b> : <p>{rows.length > 2 ? word : "few"}</p>}</div>; };
`;
const cases = [
  ["Side", "", "none", "none"],
  ["Side", "active={1}", "ab!", "bc!d"],
  ["Both", "", "none2 undefined", "none3 undefined"],
  ["Both", "active={0}", "a!b2 0", "b!cd3 0"],
  ["Whole", "", "none2 undefined", "none3 undefined"],
  ["Whole", "active={0}", "a!b2 0", "b!cd3 0"],
  ["Held", "", "none", "none"],
  ["Held", 'box={{ word: "many" }}', "few", "many"],
] as const;
const root = `narrowed-values-${process.pid}`;
let server: StaticServer;

test.beforeAll(async () => {
  const pages = Object.fromEntries(cases.map(([name, given], index) => [`src/pages/c${index}.tsx`, `import { Data, ${name} } from "../parts.tsx";
export default function Page() { let rows = $state(["a", "b"]); return <main><button type="button" onClick={() => (rows = ["b", "c", "d"])}>Next</button><Data rows={rows}><${name} ${given} /></Data></main>; }
`]));
  const site = writeSite(root, { ...devFiles, "src/parts.tsx": parts, ...pages });
  expect((await build({ root: site })).diagnostics).toEqual([]);
  server = await startStaticServer({ root: `${site}/dist`, level: 1, port: 0 });
});

test.afterAll(async () => {
  await server?.close();
  removeSite(root);
});

for (const [index, [name, given, before, after]] of cases.entries()) {
  test(`${name} with ${given || "nothing"} shows its optional prop where a condition asks for it`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(String(error)));
    await page.goto(`${server.url}/c${index}/`);
    await expect(page.locator("section")).toHaveText(before);
    await page.getByRole("button").click();
    await expect(page.locator("section")).toHaveText(after);
    expect(errors).toEqual([]);
  });
}
