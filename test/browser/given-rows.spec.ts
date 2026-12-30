import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

// The rows of a menu or a sidebar: the component that has the `<Slot>` stands in the row, and the element it is given reads the item.
const files: Readonly<Record<string, string>> = {
  ...devFiles,
  "src/components/item.tsx": `import { type Children, Slot } from "statosphere";
type Props = { render?: JSX.Element; children?: Children } & Omit<JSX.IntrinsicElements["button"], "children">;
export function Item({ render, children, ...rest }: Props) {
  return <Slot of={render ?? <button type="button" />} {...rest} data-part="item">{children}</Slot>;
}
export function Press({ render, children, ...rest }: Props) {
  let on = $state(false);
  return <Slot of={render ?? <button type="button" />} {...rest} class={on ? "on" : "off"} onClick={(event) => { rest.onClick?.(event); on = !on; }}>{children}</Slot>;
}
`,
  "src/components/menu.tsx": `import { Item, Press } from "./item.tsx";
export function Menu() {
  let items = $state([{ id: 1, url: "#one", name: "One" }, { id: 2, url: "#two", name: "Two" }]);
  let picked = $state("");
  return (
    <section>
      <button type="button" id="add" onClick={() => (items = [...items, { id: 3, url: "#three", name: "Three" }])}>add</button>
      <button type="button" id="change" onClick={() => (items = items.map((item) => (item.id === 1 ? { ...item, url: "#new", name: "New" } : item)))}>change</button>
      <button type="button" id="turn" onClick={() => (items = [...items].reverse())}>turn</button>
      <button type="button" id="bad" onClick={() => (items = [{ id: 4, url: "javascript:alert(1)", name: "Bad" }])}>bad</button>
      <ul id="plain">{items.map((item) => <li key={item.id}><Item render={<a href={item.url} />}>{item.name}</Item></li>)}</ul>
      <ul id="live">{items.map((item) => <li key={item.id}><Press render={<a href={item.url} class={"row " + item.name} onClick={() => (picked = item.name)} />}>{item.name}</Press></li>)}</ul>
      <output>{picked}</output>
    </section>
  );
}
`,
  "src/pages/index.tsx": `import { Menu } from "../components/menu.tsx";
export default () => <main><Menu /></main>;
`,
};

const site = `given-rows-${process.pid}`;
let server: StaticServer;
let problems: string[] = [];

test.beforeAll(async () => {
  const root = writeSite(site, files);
  expect((await build({ root })).diagnostics).toEqual([]);
  server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
});
test.afterAll(async () => {
  await server?.close();
  removeSite(site);
});
test.beforeEach(async ({ page }) => {
  problems = [];
  page.on("pageerror", ({ message }) => problems.push(message));
  await page.goto(server.url);
});
test.afterEach(() => expect(problems).toEqual([]));

for (const list of ["plain", "live"]) {
  test(`an element that reads the item is written in each row, ${list}`, async ({ page }) => {
    const links = page.locator(`#${list} > li > a`);
    const rows = (): Promise<string[]> => links.evaluateAll((all) => all.map((one) => `${one.getAttribute("href")} ${one.textContent}`));
    await expect.poll(rows).toEqual(["#one One", "#two Two"]);
    await page.locator("#add").click();
    await expect.poll(rows).toEqual(["#one One", "#two Two", "#three Three"]);
    await page.locator("#change").click();
    await expect.poll(rows).toEqual(["#new New", "#two Two", "#three Three"]);
    await page.locator("#turn").click();
    await expect.poll(rows).toEqual(["#three Three", "#two Two", "#new New"]);
    await page.locator("#bad").click();
    await expect(links).toHaveCount(1);
    expect(await links.getAttribute("href")).not.toContain("javascript");
  });
}

test("each row keeps its own state beside what its element reads of the item", async ({ page }) => {
  const links = page.locator("#live > li > a");
  await expect(links.first()).toHaveClass("row One off");
  await page.locator("#add").click();
  await links.nth(2).click();
  await expect(links.nth(2)).toHaveClass("row Three on");
  await expect(page.locator("output")).toHaveText("Three");
  await links.first().click();
  await page.locator("#change").click();
  await expect(links.first()).toHaveClass("row New on");
  await expect(links.nth(1)).toHaveClass("row Two off");
  await links.first().click();
  await expect(links.first()).toHaveClass("row New off");
  await expect(page.locator("output")).toHaveText("New");
});
