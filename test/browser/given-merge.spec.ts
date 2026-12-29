import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const files: Readonly<Record<string, string>> = {
  ...devFiles,
  "src/components/part.tsx": `import { type Children, Slot } from "statosphere";
type Rest = { children?: Children } & Omit<JSX.IntrinsicElements["button"], "children">;
export function Part({ render, children, ...rest }: { render?: JSX.Element } & Rest) {
  let on = $state(false);
  return <Slot of={render ?? <button type="button" />} {...rest} class="part" title={on ? "on" : "off"} data-part="part" style="color: red" onClick={(event) => { rest.onClick?.(event); on = !on; }}>{children}</Slot>;
}
export function Bare({ render, children, ...rest }: { render?: JSX.Element } & Rest) {
  return <Slot of={render ?? <b />} {...rest}>{children}</Slot>;
}
export function Lone({ render, children, ...rest }: { render?: JSX.Element } & Rest) {
  return <Slot of={render ?? <b />} {...rest}>{children}</Slot>;
}
export function Around({ render, children, ...rest }: { render?: JSX.Element; class?: string } & Omit<Rest, "class">) {
  let over = $state(0);
  return <Slot of={render ?? <i />} {...rest} class={"around " + (over > 0 ? "over " : "") + (rest.class ?? "")} data-over={over} onClick={() => (over += 1)}>{children}</Slot>;
}
export function Fixed({ render = <span />, children, ...rest }: { render?: JSX.Element } & Rest) {
  return <Slot of={render} class="fixed" data-part="part" {...rest}>{children}</Slot>;
}
`,
  "src/components/demo.tsx": `import { Around, Bare, Fixed, Lone, Part } from "./part.tsx";
export function Demo() {
  let n = $state(0);
  return (
    <section>
      <p class="default"><Part>default</Part></p>
      <p class="fixed-own"><Part render={<a href="#a" class="own" title="mine" data-part="own" style="top: 1px; color: blue" />}>fixed</Part></p>
      <p class="live-own"><Part render={<a href="#b" class={n > 0 ? "hot" : "cold"} title={n > 0 ? "own" : undefined} />}>live</Part></p>
      <p class="prevented"><Part render={<a href="#c" onClick={(event: MouseEvent) => { event.preventDefault(); n += 1; }} />}>prevented</Part></p>
      <p class="children"><Part render={<a href="#d"><b>own</b></a>}>added</Part></p>
      <p class="nested"><Around render={<Part render={<a href="#e" class="in" />} />}>nested</Around></p>
      <p class="around"><Around class="use" render={<Bare render={<u class={n > 0 ? "hot" : "cold"} />} />}>rest</Around></p>
      <p class="alone"><Lone render={<a href="#f" class={n > 0 ? "hot" : "cold"} />}>alone</Lone></p>
      <p class="live-fixed"><Fixed render={<i title={\`n \${n}\`} />}>on a part without state</Fixed></p>
      <output>{n}</output>
    </section>
  );
}
`,
  "src/pages/index.tsx": `import { Demo } from "../components/demo.tsx";
export default () => <main><Demo /></main>;
`,
  "src/pages/still.tsx": `import { Fixed } from "../components/part.tsx";
export default () => <main><Fixed>a</Fixed><Fixed render={<a href="#x" class="own" data-part="own" />}>b</Fixed><Fixed class="use" render={<Fixed render={<em id="in" />} />}>c</Fixed></main>;
`,
};

const site = `given-merge-${process.pid}`;
let server: StaticServer;
let root = "";
let problems: string[] = [];

test.beforeAll(async () => {
  root = writeSite(site, files);
  const result = await build({ root });
  expect(result.diagnostics).toEqual([]);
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

const at = (page: Page, place: string) => page.locator(`.${place} > *`);

test("the default element stands where none is given", async ({ page }) => {
  await expect(at(page, "default")).toHaveAttribute("type", "button");
  await at(page, "default").click();
  await expect(at(page, "default")).toHaveAttribute("title", "on");
});

test("a fixed attribute of the element wins over one of the part that follows state", async ({ page }) => {
  const link = at(page, "fixed-own");
  await expect(link).toHaveClass("own part");
  await expect(link).toHaveAttribute("data-part", "own");
  await expect(link).not.toHaveAttribute("type", "button");
  await expect(link).toHaveCSS("color", "rgb(0, 0, 255)");
  await link.click();
  await expect(link).toHaveAttribute("title", "mine");
});

test("an attribute of the element that follows state wins, and gives way while it is undefined", async ({ page }) => {
  const link = at(page, "live-own");
  await expect(link).toHaveClass("cold part");
  await expect(link).toHaveAttribute("title", "off");
  await link.click();
  await expect(link).toHaveAttribute("title", "on");
  await at(page, "prevented").click();
  await expect(link).toHaveClass("hot part");
  await expect(link).toHaveAttribute("title", "own");
});

test("the handler of the element runs first and can keep that of the part from running", async ({ page }) => {
  await at(page, "prevented").click();
  await expect(page.locator("output")).toHaveText("1");
  await expect(at(page, "prevented")).toHaveAttribute("title", "off");
});

test("children of the element stand in place of those of the part", async ({ page }) => {
  await expect(at(page, "children")).toHaveText("own");
  await expect(page.locator(".children b")).toHaveCount(1);
});

test("a part given to a part writes one element", async ({ page }) => {
  const link = at(page, "nested");
  await expect(link).toHaveJSProperty("tagName", "A");
  await expect(link).toHaveClass("in part");
  await expect(link).toHaveText("nested");
  await link.click();
  await expect(link).toHaveAttribute("title", "on");
  await expect(link).toHaveAttribute("data-over", "1");
  await expect(link).toHaveClass("in part");
});

test("a class that a part hands on stands beside those that it adds", async ({ page }) => {
  const line = at(page, "around");
  await expect(line).toHaveClass("cold around use");
  await line.click();
  await expect(line).toHaveClass("cold around over use");
  await at(page, "prevented").click();
  await expect(line).toHaveClass("hot around over use");
});

test("a class that the element alone has is written once", async ({ page }) => {
  await at(page, "prevented").click();
  await expect(at(page, "alone")).toHaveClass("hot");
});

test("state of the element binds it in a part that has none", async ({ page }) => {
  await expect(at(page, "live-fixed")).toHaveClass("fixed");
  await at(page, "prevented").click();
  await expect(at(page, "live-fixed")).toHaveAttribute("title", "n 1");
});

test("a page where all is fixed holds the element alone and no script", async ({ page }) => {
  await page.goto(`${server.url}/still/`);
  const html = await page.locator("main").innerHTML();
  expect(html).toBe('<span class="fixed" data-part="part">a</span><a class="own fixed" data-part="own" href="#x">b</a><em class="use" data-part="part" id="in">c</em>');
  await expect(page.locator("script")).toHaveCount(0);
});
