import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const files: Readonly<Record<string, string>> = {
  ...devFiles,
  "src/refuse-press.client.ts": `const presses = ["click", "keydown", "keyup"];
export default (element: HTMLElement) => {
  const refuse = (event: Event) => {
    if (element.ariaDisabled !== "true") return;
    event.stopImmediatePropagation();
    if ((event as KeyboardEvent).key !== "Tab") event.preventDefault();
  };
  for (const press of presses) element.addEventListener(press, refuse, true);
  return () => { for (const press of presses) element.removeEventListener(press, refuse, true); };
};
`,
  "src/kit.tsx": `import { type Children, Slot } from "statosphere";
import refusePress from "./refuse-press.client.ts";
type Rest = { render?: JSX.Element; children?: Children } & Omit<JSX.IntrinsicElements["button"], "children">;
const Dialog = $context.live<{ open: boolean }>();
export function Root({ children }: { children: Children }) { let open = $state(false); return <Dialog.Provider value={{ open }}>{children}</Dialog.Provider>; }
export function Button({ off, children, ...rest }: Omit<Rest, "render"> & { off?: boolean }) { return <button type="button" use={refusePress} {...rest} aria-disabled={off ? "true" : undefined}>{children}</button>; }
export function Trigger({ render, children, ...rest }: Rest) {
  const dialog = $use(Dialog);
  return <Slot of={render ?? <button type="button" />} {...rest} aria-expanded={dialog.open} onClick={() => (dialog.open = true)}>{children}</Slot>;
}
export function Eager({ render, children, ...rest }: Rest) {
  const box = $ref<HTMLElement>();
  $effect(() => box.toggleAttribute("data-seen", true));
  return <Slot of={render ?? <button type="button" />} {...rest} ref={box}>{children}</Slot>;
}
export function Content({ children }: { children: Children }) {
  const dialog = $use(Dialog);
  const box = $ref<HTMLDialogElement>();
  $effect(() => { if (dialog.open) box.showModal(); });
  return <dialog ref={box} onClose={() => (dialog.open = false)}>{children}<form method="dialog"><button>close</button></form></dialog>;
}
`,
  "src/demo.tsx": `import { Button, Content, Root, Trigger } from "./kit.tsx";
export function Demo() {
  let off = $state(true);
  return (
    <section>
      <button type="button" id="turn" onClick={() => (off = !off)}>turn</button>
      <div id="refused"><Root><Trigger render={<Button off={off} />}>refused</Trigger><Content>one</Content></Root></div>
      <div id="link"><Root><Trigger render={<a href="#there" />}>link</Trigger><Content>two</Content></Root></div>
    </section>
  );
}
`,
  "src/pages/index.tsx": `import { Demo } from "../demo.tsx";\nimport { Button, Eager } from "../kit.tsx";\nexport default () => <main><Demo /><p id="refs"><Eager>a</Eager><Eager render={<a href="#r" />}>b</Eager><Eager render={<Button />}>c</Eager></p></main>;\n`,
};

const site = `given-focus-${process.pid}`;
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
test.beforeEach(({ page }) => page.goto(server.url));

for (const place of ["#refused", "#link"]) {
  test(`Enter opens the dialog of a given element and Escape gives the focus back to it, in ${place}`, async ({ page }) => {
    if (place === "#refused") await page.locator("#turn").click();
    const [trigger, dialog] = [page.locator(`${place} > [aria-expanded]`), page.locator(`${place} > dialog`)];
    await trigger.focus();
    await page.keyboard.press("Enter");
    await expect(dialog).toBeVisible();
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await expect(trigger).toBeFocused();
  });
}

test("a ref on the Slot at the root of a component holds the element, whoever writes it", async ({ page }) => {
  await expect(page.locator("#refs > [data-seen]")).toHaveText(["a", "b", "c"]);
});

test("a behaviour of the given element that refuses a press keeps the handler of the part from running", async ({ page }) => {
  const [trigger, dialog] = [page.locator("#refused > [aria-expanded]"), page.locator("#refused > dialog")];
  await trigger.dispatchEvent("click");
  await trigger.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Space");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  await page.locator("#turn").click();
  await trigger.click();
  await expect(dialog).toBeVisible();
});
