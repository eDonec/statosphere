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
export function Button({ variant = "default", children, ...rest }: { variant?: string } & Rest) { return <button type="button" data-variant={variant} {...rest}>{children}</button>; }
export const renderLink = (props: Rest) => <a href="#link" {...(props as JSX.IntrinsicElements["a"])} />;
`,
  "src/components/dialog.tsx": `import type { Children } from "statosphere";
import { Button, type Rest } from "./button.tsx";
export const Dialog = $context.live<{ open: boolean }>();
export function Root({ children }: { children: Children }) { let open = $state(false); return <Dialog.Provider value={{ open }}>{children}</Dialog.Provider>; }
export function Trigger({ render = (props) => <Button {...props} />, children, ...rest }: { render?: (props: Rest) => JSX.Element } & Rest) {
  const dialog = $use(Dialog);
  return render({ ...rest, "aria-expanded": dialog.open, onClick: () => (dialog.open = !dialog.open), children });
}
export function Said() { const dialog = $use(Dialog); return <output>{dialog.open ? "open" : "shut"}</output>; }
`,
  "src/components/demo.tsx": `import { Button, renderLink } from "./button.tsx";
import { Root, Said, Trigger } from "./dialog.tsx";
export function Demo({ label }: { label: string }) {
  let seen = $state(0);
  let more = $state(false);
  let rows = $state(["r1"]);
  return (
    <section>
      <Root>
        <Trigger>plain</Trigger>
        <Trigger render={(props) => <Button variant="outline" {...props} />}>outline</Trigger>
        <Trigger render={renderLink}>link</Trigger>
        <Trigger render={({ children, ...props }) => <span role="button" {...(props as JSX.IntrinsicElements["span"])} onPointerEnter={() => { document.title = label; }}><i>{children}</i></span>}>span</Trigger>
        <Said />
        <button type="button" class="more" onClick={() => (more = !more)}>more</button>
        {more && <p><Trigger render={(props) => <Button variant="late" {...props} />}>late</Trigger></p>}
        <button type="button" class="add" onClick={() => (rows = [...rows, \`r\${rows.length + 1}\`])}>add</button>
        <ul>{rows.map((row) => <li key={row}><Trigger title={row} render={(props) => <Button variant="row" {...props} />}>in row</Trigger></li>)}</ul>
      </Root>
      <button type="button" class="seen" onClick={() => (seen += 1)}>{seen}</button>
    </section>
  );
}
`,
  "src/pages/index.tsx": `import { Demo } from "../components/demo.tsx";
export default () => <main><Demo label="hovered" /></main>;
`,
};

const site = `render-root-${process.pid}`;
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

const open = (on: Page) => on.locator("[aria-expanded=true]");
const shut = (on: Page) => on.locator("[aria-expanded=false]");

async function drive(on: Page): Promise<void> {
  await expect(shut(on)).toHaveCount(5);
  await on.locator(".more").click();
  await on.locator(".add").click();
  await expect(shut(on)).toHaveCount(7);
  let isOpen = false;
  for (const name of ["plain", "outline", "link", "span", "late"]) {
    await on.getByText(name, { exact: true }).click();
    isOpen = !isOpen;
    await expect(on.locator("output")).toHaveText(isOpen ? "open" : "shut");
    await expect(isOpen ? open(on) : shut(on)).toHaveCount(7);
  }
  await on.locator("[title=r2]").click();
  await expect(shut(on)).toHaveCount(7);
  await expect(on).toHaveTitle("hovered");
  await expect(on.locator("[data-variant=outline]")).toHaveText("outline");
  await on.locator(".seen").click();
  await expect(on.locator(".seen")).toHaveText("1");
  expect(problems).toEqual([]);
}

test("what a function gives as the root follows state and handles events, on the page, in a branch and in a row", async ({ page: on }) => {
  await on.goto(server.url);
  await drive(on);
});

test("the dev server runs it, and an edit of the function is taken", async ({ page: on }, info) => {
  test.setTimeout(60_000);
  const name = `render-root-dev-${info.project.name}-${info.workerIndex}`;
  const project: DevProject = await openDev(writeSite(name, files));
  try {
    await on.goto(project.url);
    await drive(on);
    project.edit("src/components/demo.tsx", '<Button variant="outline" {...props} />', '<em role="button" class="new" {...(props as JSX.IntrinsicElements["em"])} />');
    await expect(on.locator("em.new")).toHaveText("outline");
    await on.locator("em.new").click();
    await expect(on.locator("em.new")).toHaveAttribute("aria-expanded", "true");
    project.edit("src/components/demo.tsx", "<Trigger>plain", "<Trigger render={(props) => <Button variant=\"first\" {...props} />}>plain");
    await expect(on.locator("[data-variant=first]")).toHaveText("plain");
    const before = await on.locator("[data-variant=first]").getAttribute("aria-expanded");
    await on.locator("[data-variant=first]").click();
    await expect(on.locator("[data-variant=first]")).toHaveAttribute("aria-expanded", before === "true" ? "false" : "true");
    expect(problems).toEqual([]);
  } finally {
    await project.close();
    removeSite(name);
  }
});
