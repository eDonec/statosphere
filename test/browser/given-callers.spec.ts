import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const source = `import { type Children, Slot } from "statosphere";
type Rest = { children?: Children } & Omit<JSX.IntrinsicElements["button"], "children">;
function Shown({ value, textOf, children, ...rest }: { value: number; textOf: (value: number) => string } & Rest) { return <button type="button" data-text={textOf(value)} {...rest}>{children}</button>; }
function Asked({ textOf, children, ...rest }: { textOf: (value: number) => string } & Rest) { let said = $state(""); return <button type="button" {...rest} data-text={said} onDblClick={() => (said = textOf(7))}>{children}</button>; }
function Goes({ href, children, ...rest }: { href?: string } & Omit<JSX.IntrinsicElements["a"], "children" | "href"> & { children?: Children }) {
  if (href !== undefined) return <a href={href} {...rest}>{children}</a>;
  return <span {...rest}>{children}</span>;
}
const Unit = $context<{ write: (value: number) => string }>();
function Units({ write, children }: { write: (value: number) => string; children?: Children }) { return <Unit.Provider value={{ write }}><p>{children}</p></Unit.Provider>; }
function Reader({ value }: { value: number }) { const { write } = $use(Unit); return <b>{write(value)}</b>; }
function Trigger({ render, children, ...rest }: { render?: JSX.Element } & Rest) {
  let open = $state(false);
  return <Slot of={render ?? <button type="button" />} {...rest} aria-expanded={open} onClick={(event) => { rest.onClick?.(event); open = !open; }}>{children}</Slot>;
}
function Outer({ render, children, ...rest }: { render?: JSX.Element } & Rest) { return <Trigger render={render} {...rest}>{children}</Trigger>; }
const plain = (value: number) => "plain " + value;
function Demo() {
  let n = $state(1);
  let unit = $state("px");
  return <section>
    <button id="more" type="button" onClick={() => (n += 1)}>more</button><button id="unit" type="button" onClick={() => (unit = "em")}>unit</button>
    <Trigger render={<Shown id="reads" value={n} textOf={(value) => value + unit} />}>reads</Trigger>
    <Outer render={<Shown id="far" value={3} textOf={(value) => value + unit} />}>far</Outer>
    <Trigger render={<Shown id="fixed" value={4} textOf={plain} />}>fixed</Trigger>
    <Outer render={<Asked id="asked" textOf={(value) => value + unit} />}>asked</Outer>
    <Trigger render={<Goes id="link" href="#x" title={"n " + n} />}>link</Trigger>
    <Outer render={<Goes id="text" title={"n " + n} />}>text</Outer>
    <Units write={(value) => value + unit}><Trigger render={<Shown id="within" value={n} textOf={(value) => value + unit} />}><Reader value={5} /></Trigger></Units>
  </section>;
}
export default () => <main><Demo /></main>;
`;

for (const kind of ["build", "dev"] as const) {
  test(`a given element with functions, and one that chooses its tag (${kind})`, async ({ page }) => {
    const site = `given-callers-${kind}-${process.pid}-${test.info().project.name}`;
    const root = writeSite(site, { ...devFiles, "src/pages/index.tsx": source });
    const errors: string[] = [];
    page.on("pageerror", ({ message }) => {
      if (!message.endsWith("/_stato/events due to access control checks.")) errors.push(message);
    });
    if (kind === "build") expect((await build({ root })).diagnostics).toEqual([]);
    const server = kind === "dev" ? await openDev(root) : await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
    const text = (id: string, value: string) => expect(page.locator(`#${id}`)).toHaveAttribute("data-text", value);
    try {
      await page.goto(new URL("/", server.url).href);
      await text("reads", "1px");
      await text("far", "3px");
      await text("fixed", "plain 4");
      await expect(page.locator("a#link")).toHaveAttribute("title", "n 1");
      await expect(page.locator("span#text")).toHaveAttribute("title", "n 1");
      await expect(page.locator("section")).toHaveAttribute("data-enhanced", "");
      await page.click("#more");
      await page.click("#unit");
      await text("reads", "2em");
      await text("far", "3em");
      await text("within", "2em");
      await expect(page.locator("b")).toHaveText("5em");
      await expect(page.locator("#link")).toHaveAttribute("title", "n 2");
      await expect(page.locator("#text")).toHaveAttribute("title", "n 2");
      await page.dblclick("#asked");
      await text("asked", "7em");
      for (const id of ["reads", "far", "fixed", "link", "text", "within"]) {
        await page.click(`#${id}`);
        await expect(page.locator(`#${id}`)).toHaveAttribute("aria-expanded", "true");
      }
      await text("fixed", "plain 4");
      expect(errors).toEqual([]);
    } finally {
      await server.close();
      removeSite(site);
    }
  });
}
