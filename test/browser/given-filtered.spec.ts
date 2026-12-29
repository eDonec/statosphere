import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const site = `given-filtered-${process.pid}`;
const files = {
  ...devFiles,
  "src/components/badge.tsx": `import { type Children, Slot } from "statosphere";
type P = JSX.IntrinsicElements["span"] & { value?: string; render?: JSX.Element; children?: Children };
export function Badge({ render, value, children, ...rest }: P) {
  return <Slot of={render ?? <span />} {...rest} class="badge" aria-disabled={value === "a"}>{children}</Slot>;
}
export function Item({ render = <p title="t" />, children, ...rest }: P) {
  let n = $state(0);
  return <Slot of={render} {...rest} data-n={n} onClick={() => (n += 1)}>{children}</Slot>;
}
`,
  "src/pages/index.tsx": `import { Badge, Item } from "../components/badge";
const all = [{ id: 1, label: "b" }, { id: 2, label: "ab" }, { id: 3, label: "a" }];
function Example() {
  let text = $state("");
  let up = $state(false);
  const shown = $derived(all.filter((one) => one.label.includes(text)).toSorted((x, y) => up ? x.label.localeCompare(y.label) : 0));
  return <div><button type="button" id="add" onClick={() => (text += "a")}>Add</button><button type="button" id="off" onClick={() => (text = "")}>Off</button><button type="button" id="up" onClick={() => (up = true)}>Up</button>
    <Badge id="other" hidden={up}>o</Badge>
    <div id="l1">{shown.map((one) => <Badge key={one.id}>{one.label}</Badge>)}</div>
    <div id="l2">{shown.map((one) => <Badge key={one.id} render={<a href={\`#\${one.id}\`} title="x" />}>{one.label}</Badge>)}</div>
    <div id="l3">{shown.map((one) => <Item key={one.id}>{one.label}</Item>)}</div>
    <div id="l4">{shown.map((one) => <Item key={one.id} render={<b class="g" />} id={\`i\${one.id}\`}>{one.label}</Item>)}</div>
  </div>;
}
export default () => <main><Example /></main>;
`,
};

let server: StaticServer;

test.beforeAll(async () => {
  const root = writeSite(site, files);
  const { diagnostics } = await build({ root });
  expect(diagnostics).toEqual([]);
  server = await startStaticServer({ root: `${root}/dist`, port: 0, level: 1 });
});

test.afterAll(async () => {
  await server.close();
  removeSite(site);
});

test("rows written by a `<Slot>` are hidden, shown and moved with their state", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(server.url);
  const rows = (id: string) => page.locator(`#${id} > :not([hidden])`).evaluateAll((all) => all.map((row) => `${row.localName} ${row.textContent}${row.getAttribute("data-n") ?? ""}`));
  await page.locator("#l3 > :nth-child(2)").click();
  await page.locator("#l4 > :nth-child(3)").click();
  await page.locator("#add").click();
  await expect.poll(() => rows("l1")).toEqual(["span ab", "span a"]);
  expect(await rows("l2")).toEqual(["a ab", "a a"]);
  expect(await rows("l3")).toEqual(["p ab1", "p a0"]);
  expect(await rows("l4")).toEqual(["b ab0", "b a1"]);
  await page.locator("#l1 > *").evaluateAll((all) => { for (const row of all) row.setAttribute("data-was", row.textContent ?? ""); });
  await page.locator("#up").click();
  await expect.poll(() => rows("l1")).toEqual(["span a", "span ab"]);
  await page.locator("#off").click();
  await expect.poll(() => rows("l1")).toEqual(["span a", "span ab", "span b"]);
  expect(await page.locator("#l1 > *").evaluateAll((all) => all.every((row) => row.getAttribute("data-was") === row.textContent))).toBe(true);
  expect(await rows("l3")).toEqual(["p a0", "p ab1", "p b0"]);
  await page.locator("#l4 > :nth-child(1)").click();
  await expect.poll(() => rows("l4")).toEqual(["b a2", "b ab0", "b b0"]);
  await expect(page.locator("#other")).toBeHidden();
  expect(errors).toEqual([]);
});
