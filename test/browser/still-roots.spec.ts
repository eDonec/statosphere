import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const files: Readonly<Record<string, string>> = {
  ...devFiles,
  "src/start.client.ts": `export default (element: HTMLElement) => { element.title = "started"; };\n`,
  "src/parts.tsx": `import type { Children } from "statosphere";
import start from "./start.client.ts";
type Given = { tone?: string; children?: Children; onPick?: (event: Event) => void };
export const Theme = $context.live<{ tone: string }>();
function Tag({ tone, children, onPick }: Given) { return <b class={tone} onClick={onPick}>{children}</b>; }
export function Wrap(props: Given) { return <Tag {...props} />; }
export function Effect(props: Given) {
  $effect(() => { document.body.dataset.effect = "ran"; });
  return <Tag {...props} />;
}
function Behaved({ children, tone }: Given) { return <b class={tone} use={start}>{children}</b>; }
export function Own(props: Given) { return <Behaved {...props} />; }
function Counter({ tone, children }: Given) {
  let count = $state(0);
  return <button type="button" class={tone} onClick={() => (count += 1)}>{children} {count}</button>;
}
export function Counted(props: Given) { return <Counter {...props} />; }
function Provided({ children, tone = "own" }: Given) {
  let inner = $state(tone);
  return <Theme.Provider value={{ tone: inner }}><button type="button" id="next" onClick={() => (inner = "next")}>next</button>{children}</Theme.Provider>;
}
export function Around(props: Given) { return <Provided {...props} />; }
function Read({ children }: Given) {
  const theme = $use(Theme);
  return <Tag tone={theme.tone}>{children}</Tag>;
}
export function Reader(props: Given) { return <Read {...props} />; }
export function Live() {
  let tone = $state("a");
  let rows = $state(["x"]);
  return (
    <section>
      <button type="button" id="go" onClick={() => (tone = "b")}>go</button>
      <button type="button" id="add" onClick={() => (rows = [...rows, "y"])}>add</button>
      <Wrap tone={tone}>1</Wrap><Effect tone={tone}>2</Effect><Own tone={tone}>3</Own><Counted tone={tone}>4</Counted><Around tone={tone}><Reader tone={tone}>5</Reader></Around>
      <ul>{rows.map((row) => <li key={row}><Counted tone="row">{row}</Counted><Wrap tone="fixed">{row}</Wrap></li>)}</ul>
      <Wrap tone="fixed" onPick={() => (tone = "picked")}>6</Wrap>
    </section>
  );
}
`,
  "src/pages/index.tsx": `import { Live } from "../parts.tsx";\nexport default () => <main><Live /></main>;\n`,
  "src/pages/still.tsx": `import { Around, Counted, Effect, Own, Reader, Wrap } from "../parts.tsx";
export default () => <main><Wrap tone="t">a</Wrap><Effect tone="t">b</Effect><Own tone="t">c</Own><p id="early"><Counted>d</Counted></p><Around><Reader>e</Reader></Around><p id="late"><Counted load="visible">f</Counted></p></main>;\n`,
};

const site = `still-roots-browser-${process.pid}`;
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

test("with nothing given that follows state, what the outer and the inner component do themselves still runs", async ({ page }) => {
  await page.goto(`${server.url}/still/`);
  await expect(page.locator("body")).toHaveAttribute("data-effect", "ran");
  await expect(page.getByText("c", { exact: true })).toHaveAttribute("title", "started");
  for (const place of ["#early", "#late"]) {
    await page.locator(`${place} button`).click();
    await expect(page.locator(`${place} button`)).toContainText("1");
  }
  await page.locator("#next").click();
  await expect(page.getByText("e", { exact: true })).toHaveClass("next");
});

test("in a list, a row written by the browser starts the component under such a root", async ({ page }) => {
  await page.goto(server.url);
  await page.locator("#add").click();
  for (const row of [0, 1]) {
    const button = page.locator("li button").nth(row);
    await button.click();
    await expect(button).toContainText("1");
  }
  await page.getByText("6", { exact: true }).click();
  await expect(page.getByText("1", { exact: true }).first()).toHaveClass("picked");
});
