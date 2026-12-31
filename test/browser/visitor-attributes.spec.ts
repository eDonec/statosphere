import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const page = `import type { Children } from "statosphere";
const Live = $context.live<{ open: boolean }>();
const Held = $context<{ open: readonly string[] }>();
function Shared() {
  const live = $use(Live);
  let told = $state(0);
  return <details class="shared" open={live.open} onClick={() => (told += 1)} onToggle={(event) => (event.currentTarget.title = String(told))}><summary>s</summary>text</details>;
}
function Timed({ open }: { open: boolean }) {
  let told = $state(0);
  return <details class="timed" open={open} onClick={() => setTimeout(() => (told += 1), 20)} onToggle={(event) => (event.currentTarget.title = String(told))}><summary>t</summary>text</details>;
}
function Root({ value, children }: { value: readonly string[]; children?: Children }) {
  let first = $state(value);
  return <Held.Provider value={{ open: first }}><div>{children}</div></Held.Provider>;
}
function Item({ name }: { name: string }) {
  const root = $use(Held);
  let told = $state(false);
  return <details class="item" open={root.open.includes(name)} onClick={() => (told = true)} onToggle={(event) => { event.currentTarget.title = String(told); told = false; }}><summary>{name}</summary>text</details>;
}
export default function Page() {
  let open = $state(false);
  let rows = $state<{ id: number; value: string[] }[]>([]);
  return <main><button type="button" class="turn" onClick={() => (open = !open)}>turn</button><button type="button" class="more" onClick={() => (rows = [...rows, { id: rows.length, value: ["b"] }])}>more</button>
    <Live.Provider value={{ open }}><Shared /></Live.Provider><Timed open={open} />
    <ul>{rows.map((row) => <li key={row.id}><Root value={row.value}><Item name="a" /></Root></li>)}</ul><div class="fixed"><Root value={[]}><Item name="a" /></Root></div></main>;
}
`;

for (const mode of ["build", "dev"] as const) {
  test(`an attribute that the visitor changed stays while a state that it does not read changes, in a ${mode}`, async ({ page: tab }) => {
    const site = `visitor-attributes-${mode}-${process.pid}`;
    const root = writeSite(site, { ...devFiles, "src/pages/index.tsx": page });
    let url: string;
    let close: () => Promise<unknown>;
    if (mode === "dev") {
      const dev = await openDev(root);
      [url, close] = [dev.url, () => dev.close()];
    } else {
      const { diagnostics } = await build({ root });
      expect(diagnostics).toEqual([]);
      const server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
      [url, close] = [server.url, () => server.close()];
    }
    try {
      await tab.goto(url);
      await tab.locator(".more").click();
      for (const where of [".shared", ".timed", "li .item", ".fixed .item"]) {
        await tab.locator(`${where} summary`).click();
        await tab.waitForTimeout(80);
        await expect(tab.locator(where), where).toHaveAttribute("open", "");
        await tab.locator(`${where} summary`).click();
        await tab.waitForTimeout(80);
        await expect(tab.locator(where), where).not.toHaveAttribute("open", /.*/);
      }
      await tab.locator(".turn").click();
      for (const where of [".shared", ".timed"]) await expect(tab.locator(where), where).toHaveAttribute("open", "");
    } finally {
      await close();
      removeSite(site);
    }
  });
}
