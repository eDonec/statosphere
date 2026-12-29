import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const files: Readonly<Record<string, string>> = {
  ...devFiles,
  "src/components/menu.tsx": `import type { Children } from "statosphere";
type Rest = { children?: Children } & Omit<JSX.IntrinsicElements["button"], "children">;
type Part = (props: any) => JSX.Element;
export const Menu = $context.live<{ active: string; pick: (id: string) => void }>();
export const Size = $context({ size: "none" });
export function Root({ size = "s", children }: { size?: string; children?: Children }) {
  let active = $state("a");
  return <Menu.Provider value={{ active, pick: (id) => (active = id) }}><Size.Provider value={{ size }}>{children}</Size.Provider></Menu.Provider>;
}
function Button({ children, ...rest }: Rest) { return <button type="button" {...rest}>{children}</button>; }
export function Link({ children, ...rest }: { children?: Children } & Omit<JSX.IntrinsicElements["a"], "children">) { return <a href="#x" {...rest}>{children}</a>; }
export function Item({ id, as: Tag = Button, children }: { id: string; as?: Part; children?: Children }) {
  const menu = $use(Menu);
  return <Tag class="item" aria-current={menu.active === id} onClick={(event: Event) => { event.preventDefault(); menu.pick(id); }}>{children}</Tag>;
}
export function Sized({ id }: { id: string }) {
  const group = $use(Size);
  return <i class="size" data-size={group.size}>{id}</i>;
}
`,
  "src/components/badge.tsx": `import type { Children } from "statosphere";
type Render = (props: { children?: Children }) => JSX.Element;
function Slot({ render, children }: { render: Render; children?: Children }) { return <>{render({ children })}</>; }
export function Badge({ render, children, ...props }: { render?: Render; children?: Children } & Omit<JSX.IntrinsicElements["span"], "children">) {
  return render ? <Slot render={render}>{children}</Slot> : <span {...props}>{children}</span>;
}
const Row = $context.live<{ id: string; open: boolean; toggle: () => void }>();
export function Fold({ id, children }: { id: string; children?: Children }) {
  let open = $state(false);
  return <Row.Provider value={{ id, open, toggle: () => (open = !open) }}>{children}</Row.Provider>;
}
export function Toggle() {
  const row = $use(Row);
  return <button type="button" class="toggle" aria-expanded={row.open} onClick={() => row.toggle()}>{row.id}</button>;
}
`,
  "src/components/demo.tsx": `import { Badge, Fold, Toggle } from "./badge.tsx";
import { Item, Link, Root, Sized } from "./menu.tsx";
export function Demo() {
  let items = $state([{ id: "a", text: "A" }, { id: "b", text: "B" }]);
  let size = $state("s");
  return (
    <div>
      <button type="button" class="add" onClick={() => (items = [...items, { id: \`n\${items.length}\`, text: \`N\${items.length}\` }])}>Add</button>
      <button type="button" class="turn" onClick={() => (items = items.toReversed())}>Turn</button>
      <button type="button" class="first" onClick={() => (items = items.slice(1))}>First</button>
      <button type="button" class="loud" onClick={() => (items = items.map((item) => ({ ...item, text: item.text + "!" })))}>Loud</button>
      <button type="button" class="size-up" onClick={() => (size = "l")}>Size</button>
      <Root size={size}>
        <ul class="menu">{items.map((item) => <li key={item.id}><Item id={item.id}>{item.text}</Item><Item as={Link} id={item.id}>{item.text}</Item><Sized id={item.id} /></li>)}</ul>
      </Root>
      <ul class="folds">{items.map((item) => <li key={item.id}><Fold id={item.id}><Toggle /><b>{item.text}</b></Fold></li>)}</ul>
      <ul class="badges">{items.map((item) => <li key={item.id}><Badge title={item.text}>{item.text}</Badge><Badge render={(props) => <a href="#badge">{props.children}</a>}>{item.text}</Badge></li>)}</ul>
    </div>
  );
}
`,
  "src/pages/index.tsx": 'import { Demo } from "../components/demo.tsx";\nexport default function Page() {\n  return <main><Demo /></main>;\n}\n',
};

for (const kind of ["build", "dev"] as const) {
  test.describe(`rows made of the parts of a library, in a ${kind}`, () => {
    const site = `library-rows-${kind}-${process.pid}`;
    let server: StaticServer | undefined;
    let dev: DevProject | undefined;
    const errors: string[] = [];

    test.beforeAll(async () => {
      const root = writeSite(site, files);
      if (kind === "dev") dev = await openDev(root);
      else {
        const result = await build({ root });
        if (!result.ok) throw new Error(result.diagnostics.map(({ message }) => message).join("\n"));
        server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
      }
    });
    test.afterAll(async () => {
      await dev?.close();
      await server?.close();
      removeSite(site);
    });
    test.beforeEach(async ({ page }) => {
      errors.length = 0;
      page.on("pageerror", ({ message }) => errors.push(message));
      page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
      await page.goto(new URL("/", server?.url ?? dev?.url).href);
    });
    test.afterEach(() => expect(errors).toEqual([]));

    const current = (page: Page): Promise<string[]> => page.locator('.menu .item[aria-current="true"]').allTextContents();

    test("a part of a row reads the context of a root with no element, with either tag", async ({ page }) => {
      expect(await current(page)).toEqual(["A", "A"]);
      await expect(page.locator(".menu a.item")).toHaveCount(2);
      await page.locator(".add").click();
      await page.locator(".menu li:nth-of-type(3) a.item").click();
      expect(await current(page)).toEqual(["N2", "N2"]);
      await page.locator(".turn").click();
      await expect(page.locator(".menu li").first().locator(".item")).toHaveText(["N2", "N2"]);
      expect(await current(page)).toEqual(["N2", "N2"]);
      await page.locator(".loud").click();
      expect(await current(page)).toEqual(["N2!", "N2!"]);
    });

    test("a part follows a context of the build that is given state, in old rows and new ones", async ({ page }) => {
      const sizes = page.locator(".menu .size");
      await expect(sizes.first()).toHaveAttribute("data-size", "s");
      await page.locator(".size-up").click();
      await page.locator(".add").click();
      await expect(page.locator('.menu .size[data-size="l"]')).toHaveCount(3);
      await page.locator(".first").click();
      await expect(sizes).toHaveText(["b", "n2"]);
    });

    test("a provider with no element of its own holds the state of its row", async ({ page }) => {
      const toggles = page.locator(".folds .toggle");
      await toggles.nth(1).click();
      await page.locator(".add").click();
      await page.locator(".turn").click();
      await expect(toggles).toHaveText(["n2", "b", "a"]);
      await expect(toggles.nth(1)).toHaveAttribute("aria-expanded", "true");
      await expect(page.locator('.folds .toggle[aria-expanded="true"]')).toHaveCount(1);
      await page.locator(".loud").click();
      await expect(page.locator(".folds b")).toHaveText(["N2!", "B!", "A!"]);
    });

    test("a part with a root of its own choice is written for old rows and new ones", async ({ page }) => {
      await page.locator(".add").click();
      await page.locator(".loud").click();
      await expect(page.locator(".badges span[title]")).toHaveText(["A!", "B!", "N2!"]);
      await expect(page.locator(".badges span[title]").last()).toHaveAttribute("title", "N2!");
      await expect(page.locator('.badges a[href="#badge"]')).toHaveText(["A!", "B!", "N2!"]);
    });
  });
}
