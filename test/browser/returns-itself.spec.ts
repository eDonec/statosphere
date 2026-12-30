import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const files: Readonly<Record<string, string>> = {
  ...devFiles,
  "src/components/tree.tsx": `import type { Children } from "statosphere";
import { Pong } from "./pong";
export interface Props { id?: string; label?: string; depth: number; render?: JSX.Element; children?: Children; onKeyDown?: () => void }
const Two = ({ children }: { children?: Children }) => <><i>two</i>{children}</>;
export function Tree({ id, label, depth, render, children, onKeyDown }: Props) {
  return depth > 0 ? <Tree id={id} label={label} depth={depth - 1} render={render} onKeyDown={onKeyDown}>{children}</Tree> : render ? <Two><button type="button" class="count" onClick={(event) => (event.currentTarget.textContent = "1")}>0</button>{render}</Two> : <div id={id} title={label} onKeyDown={onKeyDown}><button type="button" class="count" onClick={(event) => (event.currentTarget.textContent = String(Number(event.currentTarget.textContent) + 1))}>0</button>{children}</div>;
}
export function Ping({ id, label, depth, children, onKeyDown }: Props) {
  return <Pong id={id} label={label} depth={depth} onKeyDown={onKeyDown}>{children}</Pong>;
}
export function Outer({ id, label, depth, children, onKeyDown }: Props) {
  let own = $state(0);
  $effect(() => { document.title = String(own); });
  return <Tree id={id} label={label} depth={depth} onKeyDown={() => { own += 1; onKeyDown?.(); }}>{children}</Tree>;
}
export function Noted({ id, depth, children }: Props) {
  $effect(() => { document.body.dataset.notes = String(Number(document.body.dataset.notes ?? 0) + 1); });
  return depth > 0 ? <Noted id={id} depth={depth - 1}>{children}</Noted> : <div id={id}>{children}</div>;
}
`,
  "src/components/part.tsx": `import { type Children, Slot } from "statosphere";
type Props = { id?: string; render?: JSX.Element; children?: Children; onClick?: () => void };
export function Part({ render, children, onClick, ...rest }: Props) {
  let on = $state(false);
  return <Slot of={render ?? <button type="button" />} {...rest} aria-pressed={on} onClick={() => { onClick?.(); on = !on; document.body.dataset.parts = String(Number(document.body.dataset.parts ?? 0) + 1); }}>{children}</Slot>;
}
`,
  "src/components/pong.tsx": `import { Ping, type Props } from "./tree";
export function Pong({ id, label, depth, children, onKeyDown }: Props) {
  return depth > 0 ? <Ping id={id} label={label} depth={depth - 1} onKeyDown={onKeyDown}>{children}</Ping> : <div id={id} title={label} onKeyDown={onKeyDown}><button type="button" class="count" onClick={(event) => (event.currentTarget.textContent = String(Number(event.currentTarget.textContent) + 1))}>0</button>{children}</div>;
}
`,
  "src/components/app.tsx": `import { Part } from "./part";
import { Noted, Outer, Ping, Tree } from "./tree";
export function App() {
  let label = $state("a");
  let rows = $state([0, 2]);
  let open = $state(false);
  let keys = $state(0);
  const heard = () => { keys += 1; };
  return <main><button id="step" type="button" onClick={() => { label += "b"; rows = [...rows, 3]; open = true; }}>step</button><output>{keys}</output>
${[0, 1, 3].map((depth) => ["Tree", "Ping", "Outer"].map((name) => `<${name} id="${name}-${depth}" label={label} depth={${depth}} onKeyDown={heard}>x</${name}>`).join("")).join("")}
<ul>{rows.map((row) => <Tree key={row} id={"row-" + row} label={label} depth={2} onKeyDown={heard}>x</Tree>)}</ul>
<div id="side">{open && <Ping id="late" label={label} depth={2} onKeyDown={heard}>x</Ping>}</div>
<Noted id="noted" depth={2}>x</Noted><div id="several"><Tree depth={1} render={<b>r</b>} /></div><Part render={<Part render={<Part render={<button type="button" id="part" />} />} />}>p</Part></main>;
}
`,
  "src/pages/index.tsx": 'import { App } from "../components/app";\nexport default () => <App />;\n',
};
const always = [0, 1, 3].flatMap((depth) => ["Tree", "Ping", "Outer"].map((name) => `#${name}-${depth}`));

for (const kind of ["build", "dev"] as const) {
  test(`a component that returns itself starts each of its results once, in a ${kind}`, async ({ page }) => {
    const name = `returns-itself-${kind}-${process.pid}`;
    const root = writeSite(name, files);
    const errors: string[] = [];
    page.on("pageerror", ({ message }) => errors.push(message));
    if (kind === "build") expect((await build({ root })).diagnostics.filter(({ severity }) => severity === "error")).toEqual([]);
    const server = kind === "build" ? await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 }) : await openDev(root);
    let heard = 0;
    const holds = async (places: readonly string[], label: string, clicks: string): Promise<void> => {
      for (const place of places) {
        await expect(page.locator(place)).toHaveAttribute("title", label);
        await page.locator(`${place} > .count`).dispatchEvent("click");
        await expect(page.locator(`${place} > .count`)).toHaveText(clicks);
        await page.locator(place).dispatchEvent("keydown");
        heard += 1;
        await expect(page.locator("output")).toHaveText(String(heard));
      }
    };
    try {
      await page.goto(server.url);
      await expect(page.locator("main")).toHaveAttribute("data-enhanced", "");
      await holds([...always, "#row-0", "#row-2"], "a", "1");
      await expect(page.locator("body")).toHaveAttribute("data-notes", "3");
      await page.locator("#several .count").dispatchEvent("click");
      await expect(page.locator("#several .count")).toHaveText("1");
      await page.locator("#part").click();
      await expect(page.locator("body")).toHaveAttribute("data-parts", "3");
      await expect(page.locator("#part")).toHaveAttribute("aria-pressed", "true");
      await page.locator("#step").click();
      await holds([...always, "#row-0", "#row-2"], "ab", "2");
      await holds(["#row-3", "#late"], "ab", "1");
      expect(errors).toEqual([]);
    } finally {
      await server.close();
      removeSite(name);
    }
  });
}
