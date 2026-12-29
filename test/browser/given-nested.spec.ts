import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const files: Readonly<Record<string, string>> = {
  ...devFiles,
  "src/kit.tsx": `import { type Children, Slot } from "statosphere";
type Rest = { render?: JSX.Element; children?: Children } & Omit<JSX.IntrinsicElements["button"], "children">;
const Dialog = $context.live<{ open: boolean }>();
const Tip = $context.live<{ shown: boolean }>();
const Menu = $context.live<{ picked: number }>();
export function Roots({ children }: { children: Children }) { return <DialogRoot><TipRoot><MenuRoot>{children}</MenuRoot></TipRoot></DialogRoot>; }
function DialogRoot({ children }: { children: Children }) { let open = $state(false); return <Dialog.Provider value={{ open }}>{children}</Dialog.Provider>; }
function TipRoot({ children }: { children: Children }) { let shown = $state(false); return <Tip.Provider value={{ shown }}>{children}</Tip.Provider>; }
function MenuRoot({ children }: { children: Children }) { let picked = $state(0); return <Menu.Provider value={{ picked }}>{children}</Menu.Provider>; }
export function Button({ render = <button type="button" />, children, ...rest }: Rest) { return <Slot of={render} data-button="" {...rest}>{children}</Slot>; }
function Helper({ render, children, ...rest }: Rest) { return <Slot of={render ?? <button type="button" />} {...rest}>{children}</Slot>; }
export function DialogTrigger({ render, children, ...rest }: Rest) {
  const dialog = $use(Dialog);
  return <Helper render={render} {...rest} aria-expanded={dialog.open} onClick={(event) => { rest.onClick?.(event); dialog.open = !dialog.open; }}>{children}</Helper>;
}
export function TipTrigger({ render, children, ...rest }: Rest) {
  const tip = $use(Tip);
  return <Helper render={render} {...rest} aria-pressed={tip.shown} onFocus={() => (tip.shown = true)} onBlur={() => (tip.shown = false)}>{children}</Helper>;
}
export function MenuTrigger({ render, children, ...rest }: Rest) {
  const menu = $use(Menu);
  return <Helper render={render} {...rest} aria-posinset={menu.picked} onKeyDown={() => (menu.picked += 1)}>{children}</Helper>;
}
`,
  "src/demo.tsx": `import { Button, DialogTrigger, MenuTrigger, Roots, TipTrigger } from "./kit.tsx";
export function Demo() {
  let rows = $state(["a"]);
  let n = $state(0);
  return (
    <section>
      <button type="button" id="add" onClick={() => (rows = [...rows, "b"])}>add</button>
      <ul>{rows.map((row) => <li key={row}><Roots><DialogTrigger render={<TipTrigger render={<Button title={row} onClick={() => (n += 1)} />} />}>{row}</DialogTrigger></Roots></li>)}</ul>
      <output>{n}</output>
    </section>
  );
}
`,
  "src/pages/index.tsx": `import { Demo } from "../demo.tsx";
import { Button, DialogTrigger, MenuTrigger, Roots, TipTrigger } from "../kit.tsx";
export default () => <main>
  <p id="two"><Roots><DialogTrigger render={<TipTrigger render={<Button variant="x" />} />}>two</DialogTrigger></Roots></p>
  <p id="turned"><Roots><TipTrigger render={<DialogTrigger render={<Button />} />}>turned</TipTrigger></Roots></p>
  <p id="three"><Roots><MenuTrigger render={<DialogTrigger render={<TipTrigger render={<Button />} />} />}>three</MenuTrigger></Roots></p>
  <p id="link"><Roots><DialogTrigger render={<TipTrigger render={<Button render={<a href="#l" />} />} />}>link</DialogTrigger></Roots></p>
  <p id="late"><Roots><DialogTrigger load="visible" render={<TipTrigger render={<Button />} />}>late</DialogTrigger></Roots></p>
  <Demo />
</main>;
`.replace(' variant="x"', ""),
};

const site = `given-nested-${process.pid}`;
let server: StaticServer;
test.beforeAll(async () => {
  const root = writeSite(site, files);
  expect((await build({ root })).diagnostics).toEqual([]);
  server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
});
test.afterAll(async () => {
  await server?.close();
  removeSite(site);
});

let problems: string[] = [];
test.beforeEach(async ({ page }) => {
  problems = [];
  page.on("pageerror", ({ message }) => problems.push(message));
  await page.goto(server.url);
});
test.afterEach(() => expect(problems).toEqual([]));

for (const place of ["#two", "#turned", "#three", "#link", "#late"]) {
  test(`triggers with the same helper inside, one given to the other, each do their part on ${place}`, async ({ page }) => {
    const element = page.locator(`${place} > [data-button]`);
    await expect(element).toHaveAttribute("data-enhanced", "");
    await element.focus();
    await expect(element).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Enter");
    await expect(element).toHaveAttribute("aria-expanded", "true");
    await element.click();
    await expect(element).toHaveAttribute("aria-expanded", "false");
    if (place === "#three") await expect(element).toHaveAttribute("aria-posinset", "1");
    await element.blur();
    await expect(element).toHaveAttribute("aria-pressed", "false");
  });
}

test("in rows, those of the page and new ones", async ({ page }) => {
  await page.locator("#add").click();
  for (const [index, row] of ["a", "b"].entries()) {
    const element = page.locator("li [data-button]").nth(index);
    await expect(element).toHaveAttribute("title", row);
    await element.focus();
    await element.press("Enter");
    await expect(element).toHaveAttribute("aria-pressed", "true");
    await expect(element).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("output")).toHaveText(`${index + 1}`);
  }
});
