import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const files: Readonly<Record<string, string>> = {
  ...devFiles,
  "src/components/button.tsx": `import type { Children } from "statosphere";
export type Rest = { children?: Children } & Omit<JSX.IntrinsicElements["button"], "children">;
export function Button({ children, ...rest }: Rest) { return <button type="button" {...rest}>{children}</button>; }
export function IconButton({ children, ...rest }: Rest) {
  let hovers = $state(0);
  return <button type="button" {...rest} class="icon" data-hovers={hovers} onPointerEnter={() => (hovers += 1)}>{children}</button>;
}
export function LinkButton({ href, children, ...rest }: { href: string; children?: Children } & Omit<JSX.IntrinsicElements["a"], "children" | "href">) {
  return <a href={href} {...rest}>{children}</a>;
}
`,
  "src/components/menu.tsx": `import type { Children } from "statosphere";
import { Button, type Rest } from "./button.tsx";
export const Menu = $context.live<{ open: boolean }>();
type Part = (props: any) => JSX.Element;
export function Root({ children }: { children: Children }) { let open = $state(false); return <Menu.Provider value={{ open }}>{children}</Menu.Provider>; }
export function Trigger({ as: Tag = Button, children, ...rest }: { as?: Part | "a"; href?: string } & Rest) {
  const menu = $use(Menu);
  return <Tag {...rest} aria-expanded={menu.open} onClick={(event: Event) => { event.preventDefault(); menu.open = !menu.open; }}>{children}</Tag>;
}
export function Outer({ children, ...rest }: { as?: Part | "a" } & Rest) { return <Trigger {...rest}>{children}</Trigger>; }
export function Said() { const menu = $use(Menu); return <output>{menu.open ? "open" : "shut"}</output>; }
`,
  "src/components/badge.tsx": `import type { Children } from "statosphere";
type Render = (props: { children?: Children }) => JSX.Element;
function Slot({ render, children }: { render: Render; children?: Children }) { return <>{render({ children })}</>; }
export function Badge({ render, children, ...props }: { render?: Render; children?: Children } & Omit<JSX.IntrinsicElements["span"], "children">) {
  return render ? <Slot render={render}>{children}</Slot> : <span {...props}>{children}</span>;
}
export function FieldError({ children, ...props }: { children?: Children } & Omit<JSX.IntrinsicElements["p"], "children">) {
  if (!children) return null;
  return <p role="alert" {...props}>{children}</p>;
}
export function Count({ big, start }: { big: boolean; start: number }) {
  let count = $state(start);
  return big ? <h2 class="count" onClick={() => (count += 10)}>{count}</h2> : <i class="count" onClick={() => (count += 1)}>{count}</i>;
}
`,
  "src/components/demo.tsx": `import { Badge, Count, FieldError } from "./badge.tsx";
export function Demo() {
  let on = $state(false);
  let more = $state(false);
  return (
    <section id="demo">
      <Badge aria-pressed={on} onClick={() => (on = !on)}>Filter</Badge>
      <Badge render={(props) => <a href="/still/">{props.children}</a>} aria-pressed={on}>Link</Badge>
      <FieldError hidden={!on}>Wrong</FieldError>
      <FieldError hidden={!on} />
      <button type="button" onClick={() => (more = !more)}>More</button>
      {more && <div class="more"><FieldError hidden={!on}>Inside</FieldError><FieldError hidden={!on} /><Badge aria-pressed={on}>Late</Badge><Count big start={5} /></div>}
      <Count big={false} start={1} />
      <Count big start={2} />
    </section>
  );
}
`,
  "src/pages/index.tsx": `import { IconButton, LinkButton } from "../components/button.tsx";
import { Demo } from "../components/demo.tsx";
import { Outer, Root, Said, Trigger } from "../components/menu.tsx";
export default () => (
  <main>
    <Demo />
    <Root><Trigger>plain</Trigger><Trigger as={IconButton}>icon</Trigger><Trigger as="a" href="/still/">name</Trigger><Outer as={LinkButton} href="/still/">passed</Outer><Said /></Root>
  </main>
);
`,
  "src/pages/still.tsx": `import { Badge, FieldError } from "../components/badge.tsx";
export default () => <main><Badge class="x">One</Badge><FieldError /><FieldError>Bad</FieldError><Badge render={(props) => <b>{props.children}</b>}>Two</Badge></main>;
`,
};

const site = `root-forms-${process.pid}`;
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
test.beforeEach(({ page: on }) => {
  problems = [];
  on.on("pageerror", ({ message }) => problems.push(message));
});

async function drive(on: Page): Promise<void> {
  const demo = on.locator("#demo");
  const filter = demo.getByText("Filter", { exact: true });
  await expect(demo.getByText("Wrong")).toBeHidden();
  await filter.click();
  await expect(filter).toHaveAttribute("aria-pressed", "true");
  await expect(demo.getByText("Wrong")).toBeVisible();
  await expect(demo.getByRole("link", { name: "Link" })).not.toHaveAttribute("aria-pressed");
  await demo.getByRole("button", { name: "More" }).click();
  await expect(demo.getByText("Inside")).toBeVisible();
  await expect(demo.getByText("Late")).toHaveAttribute("aria-pressed", "true");
  await filter.click();
  await expect(demo.getByText("Inside")).toBeHidden();
  await expect(demo.getByText("Late")).toHaveAttribute("aria-pressed", "false");
  for (let index = 0; index < 3; index += 1) await demo.locator(".count").nth(index).click();
  await expect(demo.locator(".count")).toHaveText(["15", "2", "12"]);

  const said = on.locator("output");
  let open = false;
  for (const name of ["plain", "icon", "name", "passed"]) {
    const trigger = on.getByText(name, { exact: true });
    await trigger.click();
    open = !open;
    await expect(said).toHaveText(open ? "open" : "shut");
    await expect(on.locator(`[aria-expanded=${String(open)}]`)).toHaveCount(4);
  }
  await expect(on.locator(".icon")).toHaveAttribute("data-hovers", "1");
  expect(problems).toEqual([]);
}

test("each use runs the form it has, on the page, in a branch and through a tag", async ({ page: on }) => {
  await on.goto(server.url);
  await drive(on);
});

test("a page on which every form is still has no script and no mark", () => {
  const html = readFileSync(`${root}/dist/still/index.html`, "utf8");
  expect(html).toContain('<main><span class="x">One</span><p role="alert">Bad</p><b>Two</b></main>');
  expect(html).not.toContain("<script");
});

test("the dev server runs them, and an edit may add a form, give a tag another component and take it back", async ({ page: on }, info) => {
  test.setTimeout(60_000);
  const name = `root-forms-dev-${info.project.name}-${info.workerIndex}`;
  const project: DevProject = await openDev(writeSite(name, files));
  try {
    await on.goto(project.url);
    await drive(on);
    project.edit("src/pages/index.tsx", "<Trigger>plain", "<Trigger as={IconButton}>plain");
    await expect(on.locator(".icon")).toHaveCount(2);
    await on.getByText("plain", { exact: true }).click();
    await expect(on.locator("[aria-expanded=true]")).toHaveCount(4);
    project.edit("src/components/badge.tsx", "  return big ?", '  if (start === 2) return <u class="count" onClick={() => (count += 100)}>{count}</u>;\n  return big ?');
    await expect(on.locator("#demo > u.count")).toHaveCount(1);
    await on.locator("#demo > u.count").click();
    await expect(on.locator("#demo > u.count")).toHaveText("112");
    project.edit("src/components/badge.tsx", "if (start === 2)", "if (start === 1)");
    await expect(on.locator("#demo > h2.count")).toHaveCount(1);
    await on.locator("#demo > h2.count").click();
    await expect(on.locator("#demo > h2.count")).toHaveText("12");
    expect(problems).toEqual([]);
  } finally {
    await project.close();
    removeSite(name);
  }
});
