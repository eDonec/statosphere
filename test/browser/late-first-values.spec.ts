import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const source = `import type { Children } from "statosphere";
const Form = $context<{ on: boolean; level: number }>({ on: false, level: 0 });
function Switch({ checked, defaultChecked = false }: { checked?: boolean; defaultChecked?: boolean }) {
  let on = $state(checked ?? defaultChecked);
  return <button type="button" class="switch" aria-checked={on ? "true" : "false"} onClick={() => (on = !on)}>{on ? "on" : "off"}</button>;
}
function Panel({ name }: { name: string }) {
  const form = $use(Form);
  return <p class={name}><Switch checked={form.on} /><output>{form.level}</output></p>;
}
function Provide({ on, level, children }: { on: boolean; level: number; children: Children }) {
  return <section><Form.Provider value={{ on, level }}>{children}</Form.Provider></section>;
}
export function App() {
  let on = $state(false);
  let level = $state(1);
  let open = $state(false);
  let rows = $state<number[]>([]);
  return (
    <div>
      <button id="set" type="button" onClick={() => { on = !on; level += 1; }}>set</button>
      <button id="open" type="button" onClick={() => { open = !open; }}>open</button>
      <button id="add" type="button" onClick={() => { rows = [...rows, rows.length]; }}>add</button>
      <Provide on={on} level={level}>
        <Panel name="here" />
        {open && <div><Panel name="side" /></div>}
        <ul>{rows.map((row) => <li key={row}><Panel name="row" /></li>)}</ul>
      </Provide>
    </div>
  );
}
`;

for (const kind of ["build", "dev"] as const) {
  test(`a part that is shown later starts from what its parent reads from the context by then, in a ${kind}`, async ({ page }) => {
    const site = `late-first-${kind}-${process.pid}`;
    const errors: string[] = [];
    page.on("pageerror", ({ message }) => errors.push(message));
    const root = writeSite(site, { ...devFiles, "src/components/app.tsx": source, "src/pages/index.tsx": 'import { App } from "../components/app.tsx";\nexport default () => <main><App /></main>;\n' });
    let server: { url: string; close: () => Promise<void> } | undefined;
    try {
      if (kind === "build") expect((await build({ root })).diagnostics.map(({ message }) => message)).toEqual([]);
      server = kind === "dev" ? await openDev(root) : await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
      await page.goto(server.url);
      await page.locator("#set").click();
      await page.locator("#open").click();
      await page.locator("#add").click();
      await expect(page.locator(".here .switch")).toHaveText("off");
      await expect(page.locator(".side .switch")).toHaveText("on");
      await expect(page.locator(".side .switch")).toHaveAttribute("aria-checked", "true");
      await expect(page.locator(".row .switch")).toHaveText("on");
      await expect(page.locator(".side output")).toHaveText("2");
      await page.locator("#set").click();
      await expect(page.locator(".side output")).toHaveText("3");
      await expect(page.locator(".side .switch")).toHaveText("on");
      await page.locator("#add").click();
      await expect(page.locator(".row .switch")).toHaveText(["on", "off"]);
      await page.locator(".row .switch").first().click();
      await expect(page.locator(".row .switch")).toHaveText(["off", "off"]);
      expect(errors).toEqual([]);
    } finally {
      await server?.close();
      removeSite(site);
    }
  });
}
