import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const files = {
  "src/list.tsx": `type Shape = (props: { index: number }) => JSX.Element;
export const List = ({ rows, shape }: { rows: { name: string }[]; shape: Shape }) => <ul>{rows.map((row, index) => <Item key={row.name} index={index} shape={shape} />)}</ul>;
const Item = ({ index, shape }: { key?: string; index: number; shape: Shape }) => <li>{shape({ index })}</li>;
`,
  "src/pages/calls.tsx": `import { List } from "../list.tsx";
export default function Calls() {
  let rows = $state([{ name: "a" }]);
  return <main><button type="button" onClick={() => (rows = [{ name: "c" }, ...rows, { name: "b" }])}>Add</button><List rows={rows} shape={({ index }) => <u>{index}</u>} /><List rows={[{ name: "a" }, { name: "b" }]} shape={({ index }) => (index === 1 ? <b>second</b> : <i>other</i>)} /></main>;
}
`,
  "src/pages/calls-fixed.tsx": `import { List } from "../list.tsx";
export default () => <main><List rows={[{ name: "a" }, { name: "b" }]} shape={({ index }) => (index === 1 ? <b>second</b> : <i>other</i>)} /></main>;
`,
  "src/pages/derived.tsx": `const Item = ({ size, on }: { key?: number; size: number; on: boolean }) => <li hidden={!on}>{size}</li>;
function Sizes({ rows, active }: { rows: readonly number[]; active: number }) {
  const sizes = $derived(rows.map((row) => row * 2));
  return <ul title={String(sizes.length)}>{sizes.map((size, i) => <Item key={i} size={size} on={active === i} />)}{sizes.map((size, i) => <li key={i} hidden={active === i}>{\`\${size} \${active}\`}</li>)}</ul>;
}
export default function Derived() {
  let active = $state(0);
  return <main><button type="button" onClick={() => active++}>Next</button><Sizes rows={[1, 2]} active={active} /></main>;
}
`,
  "src/pages/row-tags.tsx": `const Star = () => <u>star</u>;
type Row = { key: string; Icon?: () => JSX.Element };
function List({ rows }: { rows: Row[] }) {
  let count = $state(0);
  return <ul onClick={() => count++}>{rows.map(({ key, Icon }) => <li>{Icon ? <Icon /> : <b>{key}</b>}<i>{count}</i></li>)}</ul>;
}
export default () => <main><List rows={[{ key: "a", Icon: Star }, { key: "b" }]} /></main>;
`,
};
const steps = {
  calls: { press: "button", from: ["0", "other", "second"], to: ["0", "1", "2", "other", "second"] },
  derived: { press: "button", from: ["2", "4 0"], to: ["4", "2 1"] },
  "row-tags": { press: "ul", from: ["star0", "b0"], to: ["star1", "b1"] },
} as const;
const site = `fixed-beside-live-${process.pid}`;
let root: string;
let server: StaticServer;

test.beforeAll(async () => {
  root = writeSite(site, { ...devFiles, ...files });
  expect((await build({ root })).diagnostics).toEqual([]);
  server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
});

test.afterAll(async () => {
  await server?.close();
  removeSite(site);
});

for (const [name, { press, from, to }] of Object.entries(steps)) {
  test(`what is fixed stays beside what follows state, ${name}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", ({ message }) => errors.push(message));
    await page.goto(`${server.url.replace(/\/$/, "")}/${name}/`);
    const shown = page.locator("li:visible");
    await expect(shown).toHaveText([...from]);
    await page.locator(`main ${press}`).first().click();
    await expect(shown).toHaveText([...to]);
    expect(errors).toEqual([]);
  });
}

test("a use without state has no script because of a live one", () => {
  const html = readFileSync(`${root}/dist/calls-fixed/index.html`, "utf8");
  expect(html).toContain("<main><ul><li><i>other</i></li><li><b>second</b></li></ul></main>");
  expect(html).not.toContain("<script");
});
