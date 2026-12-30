import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const files: Readonly<Record<string, string>> = {
  ...devFiles,
  "src/components/button.tsx": `import type { Children } from "statosphere";
export type Rest = { children?: Children } & Omit<JSX.IntrinsicElements["button"], "children">;
export function Button({ variant = "default", children, ...rest }: { variant?: string } & Rest) { return <button type="button" data-variant={variant} {...rest}>{children}</button>; }
`,
  "src/components/dialog.tsx": `import { type Children, Slot } from "statosphere";
import { Button, type Rest } from "./button.tsx";
export const Dialog = $context.live<{ open: boolean }>();
export function Root({ children }: { children: Children }) { let open = $state(false); return <Dialog.Provider value={{ open }}>{children}</Dialog.Provider>; }
export function Trigger({ render = <Button />, children, ...rest }: { render?: JSX.Element } & Rest) {
  const dialog = $use(Dialog);
  return <Slot of={render} {...rest} aria-expanded={dialog.open} onClick={() => (dialog.open = !dialog.open)}>{children}</Slot>;
}
export function Outer({ render, children, ...rest }: { render?: JSX.Element } & Rest) { return <Trigger render={render} {...rest}>{children}</Trigger>; }
`,
  "src/components/demo.tsx": `import { Button } from "./button.tsx";
import { Outer, Root, Trigger } from "./dialog.tsx";
export function Demo() {
  let seen = $state(0);
  let rows = $state(["r1"]);
  return (
    <section>
      <Root>
        <p class="one"><Trigger render={<Button variant="outline" title={\`seen \${seen}\`} onClick={() => (seen += 1)} />}>one</Trigger></p>
        <p class="two"><Outer render={<Button variant="outline" title={\`seen \${seen}\`} onClick={() => (seen += 1)} />}>two</Outer></p>
        <p class="plain"><Outer render={<a href="#plain" title={\`seen \${seen}\`} onClick={() => (seen += 1)} />}>plain</Outer></p>
        <ul>{rows.map((row) => <li key={row}><Outer render={<Button variant="row" title={\`\${row} \${seen}\`} onClick={() => (seen += 10)} />}>in row</Outer></li>)}</ul>
        <button type="button" class="add" onClick={() => (rows = [...rows, \`r\${rows.length + 1}\`])}>add</button>
      </Root>
    </section>
  );
}
`,
  "src/pages/index.tsx": `import { Demo } from "../components/demo.tsx";
export default () => <main><Demo /></main>;
`,
};

const site = `given-elements-${process.pid}`;
let server: StaticServer;
let problems: string[] = [];

test.beforeAll(async () => {
  const root = writeSite(site, files);
  const result = await build({ root });
  expect(result.diagnostics).toEqual([]);
  server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
});
test.afterAll(async () => {
  await server?.close();
  removeSite(site);
});
test.beforeEach(({ page }) => {
  problems = [];
  page.on("pageerror", ({ message }) => problems.push(message));
});

const press = async (page: Page, place: string, title: string, open: boolean): Promise<void> => {
  const element = page.locator(place);
  await element.click();
  await expect(element).toHaveAttribute("title", title);
  await expect(element).toHaveAttribute("aria-expanded", String(open));
  expect(problems).toEqual([]);
};

for (const [name, place, tag] of [["one level", ".one > *", "BUTTON"], ["two levels", ".two > *", "BUTTON"], ["two levels, on a plain element", ".plain > *", "A"]] as const) {
  test(`state and a handler of a given element reach it through ${name}`, async ({ page }) => {
    await page.goto(server.url);
    await expect(page.locator(place)).toHaveJSProperty("tagName", tag);
    await press(page, place, "seen 1", true);
    await press(page, place, "seen 2", false);
  });
}

test("the value of a row in a given element reaches it, in the rows of the page and in new ones", async ({ page }) => {
  await page.goto(server.url);
  await press(page, "li:nth-child(1) > *", "r1 10", true);
  await page.click(".add");
  await expect(page.locator("li:nth-child(2) > *")).toHaveAttribute("title", "r2 10");
  await expect(page.locator("li:nth-child(2) > *")).toHaveAttribute("data-variant", "row");
  await press(page, "li:nth-child(2) > *", "r2 20", false);
  await expect(page.locator("li:nth-child(1) > *")).toHaveAttribute("title", "r1 20");
});
