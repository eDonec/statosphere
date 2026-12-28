import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const files: Readonly<Record<string, string>> = {
  ...devFiles,
  "src/components/menu.tsx": `import type { Children } from "statosphere";
export const Menu = $context.live<{ open: boolean }>();
export function Root({ start = false, children }: { start?: boolean; children: Children }) {
  let open = $state(start);
  $effect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") open = false; };
    addEventListener("keydown", close);
    return () => removeEventListener("keydown", close);
  });
  return <Menu.Provider value={{ open }}>{children}</Menu.Provider>;
}
`,
  "src/components/parts.tsx": `import type { Children } from "statosphere";
import { Menu, Root } from "./menu.tsx";
export function Trigger({ label }: { label: string }) {
  const menu = $use(Menu);
  return <button type="button" aria-expanded={menu.open} onClick={() => (menu.open = !menu.open)}>{label}</button>;
}
export function Content({ children }: { children: Children }) {
  const menu = $use(Menu);
  return <div class="content" hidden={!menu.open}>{children}</div>;
}
export function Named({ name, children }: { name: string; children: Children }) {
  $client(() => { document.title = name; });
  return <Root>{children}</Root>;
}
export function Counter({ label, children }: { label: string; children: Children }) {
  let open = $state(false);
  let count = $state(0);
  return (
    <Menu.Provider value={{ open }}>
      <button type="button" class="count" onClick={() => (count += 1)}>{label} {count}</button>
      {children}
      <output>{count}</output>
      <button type="button" onClick={() => (open = false)}>Close {label}</button>
    </Menu.Provider>
  );
}
export function Fold({ children }: { children: Children }) {
  let shown = $state(false);
  return <section class="fold"><button type="button" onClick={() => (shown = !shown)}>Fold</button>{shown && <div class="side"><Root><Trigger label="In side" /><Content>side</Content></Root>{children}</div>}</section>;
}
`,
  "src/pages/index.tsx": `import { Root } from "../components/menu.tsx";
import { Content, Counter, Fold, Named, Trigger } from "../components/parts.tsx";
export default () => (
  <main>
    <div id="nested">
      <Root>
        <Trigger label="Outer" />
        words
        <Root start><Trigger label="Inner" /><Content>inner</Content></Root>
        <Content>outer <Root><Trigger label="Deep" /></Root><Trigger label="Outer too" /></Content>
      </Root>
    </div>
    <div id="named"><Named name="By name"><Trigger label="Named" /><Content>named</Content></Named></div>
    <div id="counters">
      <Counter label="a"><Trigger label="A" /><Counter label="b"><Trigger label="B" /></Counter><Trigger label="A again" /></Counter>
    </div>
    <Fold><Root><Trigger label="Given" /></Root></Fold>
    <ul>{["x", "y"].map((name) => <li><Root><Trigger label={name} /></Root></li>)}</ul>
  </main>
);
`,
};

const site = `library-roots-${process.pid}`;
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

const button = (on: Page, name: string) => on.getByRole("button", { name, exact: true, includeHidden: true });
const state = async (on: Page, name: string, open: boolean): Promise<void> => expect(button(on, name)).toHaveAttribute("aria-expanded", String(open));

async function drive(on: Page): Promise<void> {
  await expect(on).toHaveTitle("By name");
  await state(on, "Inner", true);
  await button(on, "Outer").click();
  await state(on, "Outer", true);
  await state(on, "Outer too", true);
  await state(on, "Deep", false);
  await button(on, "Deep").click();
  await state(on, "Outer too", true);
  await button(on, "Inner").click();
  await state(on, "Inner", false);
  await state(on, "Outer", true);
  await on.keyboard.press("Escape");
  for (const name of ["Outer", "Outer too", "Deep"]) await state(on, name, false);
  await button(on, "Named").click();
  await expect(on.locator("#named .content")).toBeVisible();

  await button(on, "a 0").click();
  await button(on, "a 1").click();
  await button(on, "b 0").click();
  await expect(on.locator("#counters output")).toHaveText(["1", "2"]);
  await button(on, "A again").click();
  await state(on, "A", true);
  await state(on, "B", false);
  await button(on, "B").click();
  await button(on, "Close a").click();
  await state(on, "A", false);
  await state(on, "B", true);

  await button(on, "Fold").click();
  await button(on, "In side").click();
  await expect(on.locator(".side .content")).toBeVisible();
  await state(on, "Given", false);
  await button(on, "Given").click();
  await state(on, "Given", true);
  await button(on, "y").click();
  await state(on, "x", false);
  await state(on, "y", true);
  expect(problems).toEqual([]);
}

test("components with no element of their own hold their state, nested, twice and in a branch", async ({ page: on }) => {
  await on.goto(server.url);
  await drive(on);
});

test("the page has no element around the children", () => {
  const html = readFileSync(`${root}/dist/index.html`, "utf8");
  expect(html).toMatch(/<div id="named"><template data-c="[a-z]+" data-p="\[&quot;By name&quot;\]"><\/template><template data-c="[a-z]+" data-p="\[false\]" data-x="[a-z]+"><\/template><button /);
});

test("the dev server runs them, and an edit of a root or of a part keeps the rest", async ({ page: on }, info) => {
  test.setTimeout(30_000);
  const name = `library-roots-dev-${info.project.name}-${info.workerIndex}`;
  const project: DevProject = await openDev(writeSite(name, files));
  try {
    await on.goto(project.url);
    await drive(on);
    await button(on, "Outer").click();
    project.edit("src/components/menu.tsx", '"Escape"', '"x"');
    await expect(async () => {
      await on.keyboard.press("x");
      await state(on, "Outer", false);
    }).toPass();
    await button(on, "Outer").click();
    await state(on, "Outer too", true);
    project.edit("src/components/parts.tsx", "{label}</button>", "{label}!</button>");
    await state(on, "Outer too!", true);
    await button(on, "Outer!").click();
    await state(on, "Outer too!", false);
    project.edit("src/pages/index.tsx", "words", "<i>words</i><Trigger label=\"New\" />");
    await state(on, "New!", false);
    await button(on, "Outer!").click();
    await state(on, "New!", true);
    project.edit("src/pages/index.tsx", '<Trigger label="Outer" />', "");
    await expect(button(on, "Outer!")).toHaveCount(0);
    await button(on, "New!").click();
    await state(on, "Outer too!", false);
    expect(problems).toEqual([]);
  } finally {
    await project.close();
    removeSite(name);
  }
});
