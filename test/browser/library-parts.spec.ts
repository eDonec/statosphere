import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const files: Readonly<Record<string, string>> = {
  ...devFiles,
  "src/components/choice.tsx": `import type { Children } from "statosphere";
const Root = $context<{ first: string | null; name: string }>();
function Store({ value, onChange }: { value?: string | null; onChange?: (value: string) => void }) {
  return <input value={value ?? ""} onInput={(event) => onChange?.(event.currentTarget.value)} />;
}
export function Choice({ name, value, defaultValue = null, onChange, children }: { name: string; value?: string | null; defaultValue?: string | null; onChange?: (value: string) => void; children: Children }) {
  const first = value === undefined ? defaultValue : value;
  return <Root.Provider value={{ first, name }}>{children}<Store value={value} onChange={onChange} /></Root.Provider>;
}
export function Shown() {
  const { first, name } = $use(Root);
  const loud = first?.toUpperCase();
  return <i title={name}>{loud ?? "none"}</i>;
}
export function Began() {
  const root = $use(Root);
  let first = $state(root.first);
  return <b>{first ?? "none"}</b>;
}
`,
  "src/components/pop.tsx": `import type { Children } from "statosphere";
const Id = $context<{ id: string; begins: boolean }>();
function Opening({ id, open, onOpenChange }: { id: string; open?: boolean; onOpenChange?: (open: boolean) => void }) {
  $effect(() => {
    const popup = document.getElementById(id)!;
    if (open !== undefined) popup.togglePopover(open);
    const tell = () => onOpenChange?.(popup.matches(":popover-open"));
    popup.addEventListener("toggle", tell);
    return () => popup.removeEventListener("toggle", tell);
  });
  return <span hidden />;
}
export function Pop({ open, defaultOpen = false, onOpenChange, children }: { open?: boolean; defaultOpen?: boolean; onOpenChange?: (open: boolean) => void; children: Children }) {
  const id = $id();
  return <Id.Provider value={{ id, begins: open === undefined && defaultOpen }}>{children}{(open !== undefined || onOpenChange) && <Opening id={id} open={open} onOpenChange={onOpenChange} />}</Id.Provider>;
}
export function PopTrigger({ children }: { children: Children }) {
  const { id } = $use(Id);
  return <button type="button" popovertarget={id}>{children}</button>;
}
export function PopContent({ children }: { children: Children }) {
  const { id, begins } = $use(Id);
  return <div popover="manual" id={id} data-begins={String(begins)}>{children}</div>;
}
`,
  "src/components/part.tsx": `import type { Children } from "statosphere";
type Given = { id?: string; title?: string; "data-active"?: boolean };
const Slot = $context<{ attributes: Given } | null>(null);
function Part({ attributes, children }: { attributes: Given; children: Children }) {
  return <Slot.Provider value={{ attributes }}><b>part</b>{children}</Slot.Provider>;
}
export function Press({ render, active = false, children, ...props }: { render?: Children; active?: boolean; children?: Children } & Omit<JSX.IntrinsicElements["button"], "children">) {
  return render ? <Part attributes={{ title: props.title ?? undefined, "data-active": active }}>{render}</Part> : <button type="button" {...props} aria-pressed={active}>{children}</button>;
}
export function Title({ children }: { children: Children }) {
  const slot = $use(Slot);
  return <h3 {...slot?.attributes}>{children}</h3>;
}
`,
  "src/components/box.tsx": `import type { Children } from "statosphere";
function Badge({ n }: { n: number }) {
  return <b>{n}</b>;
}
function Box({ children, value }: { children?: Children; value: number }) {
  return children ? <div class="with" data-val={value}>{children}</div> : <span class="without" data-val={value} />;
}
function Item({ children, count }: { children?: Children; count: number }) {
  return <li>{children && <Badge n={count} />}<i>{count}</i></li>;
}
function Late({ value }: { value: number }) {
  let first = $state(value);
  const twice = $derived(first * 2);
  return <p class="late" title={String(first + 1)}>{twice} {value}</p>;
}
function Row({ label }: { label: string }) {
  let first = $state(label);
  const loud = $derived(first.toUpperCase());
  return <li title={first.toUpperCase()}>{loud}</li>;
}
export function Boxes() {
  let n = $state(1);
  let shown = $state(false);
  let rows = $state(["a"]);
  return (
    <section id="boxes">
      <button type="button" onClick={() => (n += 1)}>More</button>
      <button type="button" onClick={() => (shown = !shown)}>Show</button>
      <button type="button" onClick={() => (rows = [...rows, "b"])}>Row</button>
      <Box value={n}>kids</Box><Box value={n} />
      <ul class="items"><Item count={n}>x</Item><Item count={n} /></ul>
      {shown && <Late value={n} />}
      <ul class="rows">{rows.map((label) => <Row key={label} label={label} />)}</ul>
    </section>
  );
}
`,
  "src/components/demo.tsx": `import { Began, Choice, Shown } from "./choice.tsx";
import { Press, Title } from "./part.tsx";
import { Pop, PopContent, PopTrigger } from "./pop.tsx";
export function Demo() {
  let size = $state<string | null>("ten");
  let open = $state(false);
  let on = $state(false);
  return (
    <section>
      <div id="held"><Choice name="held" value={size} onChange={(next) => (size = next)}><Shown /><Began /></Choice></div>
      <div id="free"><Choice name="free" defaultValue="one" onChange={(next) => (size = next)}><Shown /><Began /></Choice></div>
      <output class="size">{size ?? "none"}</output>
      <button type="button" onClick={() => (size = null)}>Clear</button>
      <button type="button" onClick={() => (open = !open)}>Outside</button>
      <Pop open={open} defaultOpen onOpenChange={(next) => (open = next)}><PopTrigger>Inside</PopTrigger><PopContent>Held text</PopContent></Pop>
      <output class="open">{String(open)}</output>
      <Press active={on} onClick={() => (on = !on)}>Press</Press>
      <Press title="slot" active render={<Title>Title</Title>} />
    </section>
  );
}
`,
  "src/pages/index.tsx": `import { Boxes } from "../components/box.tsx";
import { Demo } from "../components/demo.tsx";
export default () => <main><Demo /><Boxes /></main>;
`,
  "src/pages/still.tsx": `import { Press, Title } from "../components/part.tsx";
import { Pop, PopContent, PopTrigger } from "../components/pop.tsx";
export default () => <main><Pop defaultOpen><PopTrigger>Open</PopTrigger><PopContent>Text</PopContent></Pop><Press title="slot" render={<Title>Title</Title>} /></main>;
`,
};

const site = `library-parts-${process.pid}`;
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

const button = (on: Page, name: string) => on.getByRole("button", { name, exact: true });

async function drive(on: Page): Promise<void> {
  const held = on.locator("#held");
  const free = on.locator("#free");
  await expect(held.locator("i")).toHaveText("TEN");
  await held.locator("input").fill("twenty");
  await expect(held.locator("i")).toHaveText("TWENTY");
  await expect(held.locator("i")).toHaveAttribute("title", "held");
  await expect(held.locator("b")).toHaveText("ten");
  await free.locator("input").fill("thirty");
  await expect(on.locator(".size")).toHaveText("thirty");
  await expect(free.locator("i")).toHaveText("ONE");
  await button(on, "Clear").click();
  await expect(held.locator("i")).toHaveText("none");

  await button(on, "Outside").click();
  await expect(on.getByText("Held text")).toBeVisible();
  await button(on, "Inside").click();
  await expect(on.getByText("Held text")).toBeHidden();
  await expect(on.locator(".open")).toHaveText("false");
  await button(on, "Inside").click();
  await expect(on.locator(".open")).toHaveText("true");
  await expect(on.getByText("Held text")).toHaveAttribute("data-begins", "false");

  await button(on, "Press").click();
  await expect(button(on, "Press")).toHaveAttribute("aria-pressed", "true");

  const boxes = on.locator("#boxes");
  await button(on, "More").click();
  await expect(boxes.locator(".with")).toHaveAttribute("data-val", "2");
  await expect(boxes.locator(".without")).toHaveAttribute("data-val", "2");
  await expect(boxes.locator(".items li").first()).toHaveText("22");
  await expect(boxes.locator(".items li").last()).toHaveText("2");
  await button(on, "Show").click();
  await expect(boxes.locator(".late")).toHaveText("4 2");
  await expect(boxes.locator(".late")).toHaveAttribute("title", "3");
  await button(on, "More").click();
  await expect(boxes.locator(".late")).toHaveText("4 3");
  await expect(boxes.locator(".late")).toHaveAttribute("title", "3");
  await button(on, "Row").click();
  await expect(boxes.locator(".rows li")).toHaveText(["A", "B"]);
  await expect(boxes.locator(".rows li").last()).toHaveAttribute("title", "B");
  expect(problems).toEqual([]);
}

test("the parts of a library follow what a page gives their root", async ({ page: on }) => {
  await on.goto(server.url);
  await drive(on);
});

test("a use that gives no state and no handler has no script", () => {
  const html = readFileSync(`${root}/dist/still/index.html`, "utf8");
  expect(html).not.toMatch(/<script|data-c=/);
  expect(html).toContain('data-begins="true"');
  expect(html).toContain('<b>part</b><h3 title="slot"');
});

test("the dev server runs them, and an edit of a part keeps what the page holds", async ({ page: on }, info) => {
  test.setTimeout(30_000);
  const name = `library-parts-dev-${info.project.name}-${info.workerIndex}`;
  const project: DevProject = await openDev(writeSite(name, files));
  try {
    await on.goto(project.url);
    await drive(on);
    project.edit("src/components/choice.tsx", "toUpperCase()", 'concat("!")');
    await expect(on.locator("#free i")).toHaveText("one!");
    await on.locator("#held input").fill("four");
    await expect(on.locator("#held i")).toHaveText("four!");
    expect(problems).toEqual([]);
  } finally {
    await project.close();
    removeSite(name);
  }
});
