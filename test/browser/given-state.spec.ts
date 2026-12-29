import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const files: Readonly<Record<string, string>> = {
  ...devFiles,
  "src/components/popup.tsx": `import type { Children } from "statosphere";
export const Theme = $context<{ name: string }>();
export const Size = $context.live<{ size: string }>();
export interface Given { payload: string | null; count: number; onReset?: () => void }
export type Make = (given: Given) => Children;
export function Popup({ id, children }: { id: string; children?: Children | Make }) {
  let payload = $state<string | null>(null);
  let count = $state(0);
  const pick = (next: string) => { payload = next; count += 1; };
  return (
    <section id={id}>
      <button type="button" class="one" onClick={() => pick("one")} onPointerEnter={() => pick("one")}>One</button>
      <button type="button" class="two" onClick={() => pick("two")} onPointerEnter={() => pick("two")}>Two</button>
      <div class="body">{typeof children === "function" ? children({ payload, count, onReset: () => (payload = null) }) : children}</div>
    </section>
  );
}
export function Sizes({ children }: { children: Children }) {
  let size = $state("m");
  return <div><button type="button" class="size" onClick={() => (size += "l")}>Size</button><Size.Provider value={{ size }}>{children}</Size.Provider></div>;
}
export const shared = ({ payload }: Given) => <b class="shared">{payload ?? "none"}</b>;
export function Late({ render }: { render: (given: { step: number }) => JSX.Element }) {
  let step = $state(1);
  let shown = $state(false);
  return <div id="late"><button type="button" class="step" onClick={() => (step += 1)}>Step</button><button type="button" class="show" onClick={() => (shown = !shown)}>Show</button>{shown && <p>{render({ step })}</p>}</div>;
}
`,
  "src/components/demo.tsx": `import { type Given, Late, Popup, shared, Size, Sizes, Theme } from "./popup.tsx";
export function Rows() {
  let rows = $state<string[]>([]);
  return (
    <div id="rows">
      <button type="button" class="add" onClick={() => (rows = [...rows, \`r\${rows.length + 1}\`])}>Add</button>
      <button type="button" class="drop" onClick={() => (rows = rows.slice(0, 1))}>Drop</button>
      <ul>{rows.map((row) => <li key={row}><Popup id={row}>{({ payload }: Given) => {
        const own = $id();
        $effect(() => () => { document.body.dataset.ended = payload ?? "none"; });
        return <i class="said" id={own}>{payload ?? "none"}</i>;
      }}</Popup></li>)}</ul>
    </div>
  );
}
export function Demo({ label }: { label: string }) {
  return (
    <Theme.Provider value={{ name: "dark" }}>
      <Sizes>
        <Popup id="first">
          {({ payload, count, onReset }: Given) => {
            const theme = $use(Theme);
            const context = $use(Size);
            const field = $id();
            let typed = $state(0);
            $effect(() => { document.title = \`\${label} \${payload ?? "none"}\`; });
            return (
              <form class={theme.name} data-size={context.size}>
                <label for={field}>Chosen {payload ?? "none"}</label>
                <input id={field} onInput={() => (typed += 1)} />
                <output>{count}/{typed}</output>
                {payload === "two" ? <em>Second</em> : <s>Other</s>}
                <button type="button" class="reset" onClick={onReset}>Reset</button>
              </form>
            );
          }}
        </Popup>
      </Sizes>
      <Popup id="second">{({ payload }: Given) => <p class="said">{payload ?? "none"}</p>}</Popup>
      <Popup id="third">{shared}</Popup>
      <Popup id="plain"><u>Plain</u></Popup>
      <Late render={({ step }) => <q>{step}</q>} />
      <Rows />
    </Theme.Provider>
  );
}
`,
  "src/pages/index.tsx": `import { Demo } from "../components/demo.tsx";
export default () => <main><Demo label="Now" /></main>;
`,
};

const site = `given-state-${process.pid}`;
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
test.beforeEach(({ page: on }) => {
  problems = [];
  on.on("pageerror", ({ message }) => problems.push(message));
});

async function drive(on: Page): Promise<void> {
  const first = on.locator("#first");
  const label = first.locator("label");
  await expect(label).toHaveText("Chosen none");
  await expect(first.locator("form")).toHaveClass("dark");
  await first.locator(".one").click();
  await expect(label).toHaveText("Chosen one");
  await expect(first.locator("s")).toHaveText("Other");
  await label.evaluate((node) => ((node as unknown as { kept?: boolean }).kept = true));
  await label.click();
  await expect(first.locator("input")).toBeFocused();
  await on.keyboard.type("ab");
  await first.locator(".two").dispatchEvent("pointerenter");
  await expect(label).toHaveText("Chosen two");
  await expect(first.locator("em")).toHaveText("Second");
  await expect(first.locator("input")).toBeFocused();
  await expect(first.locator("input")).toHaveValue("ab");
  await expect(first.locator("output")).toHaveText(/\/2$/);
  expect(await label.evaluate((node) => (node as unknown as { kept?: boolean }).kept)).toBe(true);
  await expect(on).toHaveTitle("Now two");
  await first.locator(".reset").click();
  await expect(label).toHaveText("Chosen none");
  await on.locator(".size").click();
  await expect(first.locator("form")).toHaveAttribute("data-size", "ml");

  await expect(on.locator("#second .said")).toHaveText("none");
  await on.locator("#second .two").click();
  await expect(on.locator("#second .said")).toHaveText("two");
  await on.locator("#third .one").click();
  await expect(on.locator("#third .shared")).toHaveText("one");
  await expect(on.locator("#plain .body")).toHaveText("Plain");
  await on.locator("#plain .one").click();
  await expect(on.locator("#plain .body")).toHaveText("Plain");

  await on.locator("#late .step").click();
  await on.locator("#late .show").click();
  await expect(on.locator("#late q")).toHaveText("2");
  await on.locator("#late .step").click();
  await expect(on.locator("#late q")).toHaveText("3");

  await on.locator("#rows .add").click();
  await on.locator("#rows .add").click();
  await on.locator("#r2 .two").click();
  await expect(on.locator("#r2 .said")).toHaveText("two");
  await expect(on.locator("#r1 .said")).toHaveText("none");
  const ids = await on.locator("[id]").evaluateAll((nodes) => nodes.map(({ id }) => id));
  expect(new Set(ids).size).toBe(ids.length);
  await on.locator("#rows .drop").click();
  await expect(on.locator("body")).toHaveAttribute("data-ended", "two");
  expect(problems).toEqual([]);
}

test("a function between the tags follows the state it is given, with its own state, ids, contexts and handlers", async ({ page: on }) => {
  await on.goto(server.url);
  await drive(on);
});

test("the dev server runs it, and an edit of the function is taken", async ({ page: on }, info) => {
  test.setTimeout(60_000);
  const name = `given-state-dev-${info.project.name}-${info.workerIndex}`;
  const project: DevProject = await openDev(writeSite(name, files));
  try {
    await on.goto(project.url);
    await drive(on);
    project.edit("src/components/demo.tsx", '<p class="said">{payload ?? "none"}</p>', '<h2 class="new">{payload ?? "nothing"}</h2>');
    await expect(on.locator("#second h2.new")).toBeVisible();
    await on.locator("#second .one").click();
    await expect(on.locator("#second h2.new")).toHaveText("one");
    project.edit("src/components/demo.tsx", "<u>Plain</u>", '{({ count }: Given) => <u>{count}</u>}');
    await expect(on.locator("#plain u")).toHaveText(/^\d+$/);
    const before = Number(await on.locator("#plain u").textContent());
    await on.locator("#plain .one").dispatchEvent("click");
    await expect(on.locator("#plain u")).toHaveText(String(before + 1));
    expect(problems).toEqual([]);
  } finally {
    await project.close();
    removeSite(name);
  }
});
