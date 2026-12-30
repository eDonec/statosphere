import { expect, test } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { build } from "../../src/build/index.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { type LibraryManifest, renderPage } from "../../dist/library/index.js";
import { openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { buildOk, libraryFiles, loadLibrary } from "../helpers/library.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const parts = `import { type Children, Slot } from "statosphere";
type Click = { onClick?: (event: MouseEvent) => void };
export type Given = Omit<JSX.IntrinsicElements["button"], "children"> & { render?: JSX.Element; children?: Children };
export const Low = ({ render, children, ...rest }: Given) => <Slot of={render ?? <button type="button" />} data-low="" {...rest}>{children}</Slot>;
const Middle = ({ children, ...rest }: Given) => <Low {...rest} data-middle="">{children}</Low>;
export const Trigger = ({ children, ...rest }: Given) => <Middle {...rest} data-top="">{children}</Middle>;
export function Named({ render, onClick }: Click & { render?: (props: Click) => JSX.Element }) { return render ? render({ onClick }) : <button type="button" onClick={onClick}>named</button>; }
export const Deep = (props: Click & { render?: (props: Click) => JSX.Element }) => <Named {...props} />;
export const Tagged = ({ as: Tag = "button", children, onClick }: Click & { as?: "button" | ((props: Click & { children?: Children }) => JSX.Element); children?: Children }) => <Tag onClick={onClick}>{children}</Tag>;
export const Handed = (props: Parameters<typeof Tagged>[0]) => <Tagged {...props} />;
`;
const element = (name: string): string => `import type { Given } from "../parts";
export function ${name}({ children, onClick, render, ...rest }: Given) { let own = $state(0); return <button type="button" {...rest} data-own={\`${name} \${own}\`} onClick={(event) => { onClick?.(event); own += 1; }}>{children}</button>; }
`;
const files = { ...devFiles, "src/parts.tsx": parts, "src/ui/a.tsx": element("A"), "src/ui/b.tsx": element("B"), "src/ui/c.tsx": element("C"), "src/ui/d.tsx": element("D") };
const imports = `import { A } from "../ui/a";\nimport { B } from "../ui/b";\nimport { C } from "../ui/c";\nimport { Deep, Handed, Low, Trigger } from "../parts";\n`;
const page = `${imports}function Demo() {
  let n = $state(0); let shown = $state(false); let rows = $state([1]);
  const add = () => { n += 1; };
  return <section>
<Trigger render={<A />} onClick={add}>two of one page</Trigger><Trigger render={<B />} onClick={add}>two of one page</Trigger><Trigger onClick={add}>plain</Trigger>
<Trigger render={<Low render={<A />} />} onClick={add}>inside one that is given</Trigger><Low render={<Low render={<B />} />} onClick={add}>inside itself</Low>
<Deep render={(props) => <B {...props}>function</B>} onClick={add} /><Deep onClick={add} /><Handed as={A} onClick={add}>tag</Handed>
<Trigger load="visible" render={<A />}>late</Trigger><Trigger load="interact" render={<B />}>asked</Trigger>
<i onClick={() => { shown = !shown; }}>show</i><i onClick={() => { rows = [...rows, rows.length + 1]; }}>add</i>
{shown && <p><Trigger render={<C />} onClick={add}>side</Trigger></p>}
{shown ? <Trigger render={<A />} onClick={add}>other side</Trigger> : <Trigger onClick={add}>first side</Trigger>}
<ul>{rows.map((row) => <li key={row}><Trigger render={<B />} onClick={add}>row {row}</Trigger></li>)}</ul>
<output>{n}</output></section>;
}
export default () => <main><Demo /></main>;
`;
const other = `import { D } from "../ui/d";\nimport { Trigger } from "../parts";\nexport default () => <main><Trigger render={<D />} onClick={() => {}}>d</Trigger></main>;\n`;

for (const kind of ["build", "dev"] as const) {
  test(`every part has the form it shows, at once, late, in a side and in a row, in a ${kind}`, async ({ page: tab }) => {
    const site = `page-forms-${kind}-${process.pid}`;
    const root = writeSite(site, { ...files, "src/pages/index.tsx": page, "src/pages/other.tsx": other });
    const problems: string[] = [];
    tab.on("pageerror", ({ message }) => problems.push(message));
    try {
      if (kind === "build") expect((await build({ root })).diagnostics).toEqual([]);
      const server = kind === "dev" ? await openDev(root) : await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
      try {
        await tab.goto(server.url);
        const press = async (name: string, own: string | null, at = 0, counts = 1): Promise<void> => {
          const button = tab.getByRole("button", { name, exact: true }).nth(at);
          await expect(button).toBeVisible();
          if (own !== null) await expect(button).toHaveAttribute("data-own", `${own} 0`);
          const before = Number(await tab.locator("output").textContent());
          await button.click();
          await expect(tab.locator("output")).toHaveText(String(before + counts));
          if (own !== null) await expect(button).toHaveAttribute("data-own", `${own} 1`);
        };
        await press("two of one page", "A");
        await press("two of one page", "B", 1);
        await press("plain", null);
        await press("inside one that is given", "A");
        await press("inside itself", "B");
        await press("function", "B");
        await press("named", null);
        await press("tag", "A");
        const late = tab.getByRole("button", { name: "late", exact: true });
        await expect(async () => {
          await late.click();
          expect(await late.getAttribute("data-own")).not.toBe("A 0");
        }).toPass();
        const asked = tab.getByRole("button", { name: "asked", exact: true });
        await expect(async () => {
          await asked.click();
          expect(await asked.getAttribute("data-own")).not.toBe("B 0");
        }).toPass();
        await press("first side", null);
        await tab.getByText("show", { exact: true }).click();
        await press("side", "C");
        await press("other side", "A");
        await press("row 1", "B");
        await tab.getByText("add", { exact: true }).click();
        await press("row 2", "B");
        await tab.goto(`${server.url.replace(/\/$/, "")}/other/`);
        await tab.getByRole("button", { name: "d" }).click();
        await expect(tab.getByRole("button", { name: "d" })).toHaveAttribute("data-own", "D 1");
      } finally {
        await server.close();
      }
    } finally {
      removeSite(site);
    }
    expect(problems).toEqual([]);
  });
}

test("an edit in dev that gives a part an element it never had starts that one", async ({ page: tab }) => {
  const site = `page-forms-edit-${process.pid}`;
  const plain = `import { C } from "../ui/c";\nimport { Trigger } from "../parts";\nvoid C;\nexport default () => <main><Trigger onClick={() => {}}>x</Trigger></main>;\n`;
  const root = writeSite(site, { ...files, "src/pages/index.tsx": plain });
  try {
    const server = await openDev(root);
    try {
      await tab.goto(server.url);
      await expect(tab.getByRole("button")).toBeVisible();
      const file = join(root, "src/pages/index.tsx");
      writeFileSync(file, readFileSync(file, "utf8").replace("<Trigger ", "<Trigger render={<C />} "));
      const button = tab.getByRole("button");
      await expect(button).toHaveAttribute("data-own", "C 0");
      await expect(async () => {
        await button.click();
        expect(await button.getAttribute("data-own")).not.toBe("C 0");
      }).toPass();
    } finally {
      await server.close();
    }
  } finally {
    removeSite(site);
  }
});

test("a page that a library makes on request has the script of the element that its data asks for", async ({ page: tab }) => {
  const site = `page-forms-library-${process.pid}`;
  const blocks = `import { A } from "./ui/a";
import { B } from "./ui/b";
import { Trigger } from "./parts";
function Demo({ kind }: { kind: string }) {
  let n = $state(0); let shown = $state(false);
  const add = () => { n += 1; };
  return <section><i onClick={() => { shown = !shown; }}>show</i>
{kind === "a" ? <Trigger render={<A />} onClick={add}>first</Trigger> : kind === "b" ? <Trigger render={<B />} onClick={add}>first</Trigger> : <Trigger onClick={add}>first</Trigger>}
{shown && <p>{kind === "a" ? <Trigger render={<B />} onClick={add}>side</Trigger> : <Trigger render={<A />} onClick={add}>side</Trigger>}</p>}<output>{n}</output></section>;
}
export const Page = ({ kind }: { kind: string }) => <html lang="en"><head><meta charset="utf-8" /><title>t</title></head><body><Demo kind={kind} /></body></html>;
`;
  const root = writeSite(site, libraryFiles({ "src/index.ts": 'export { Page } from "./blocks";\n', "src/blocks.tsx": blocks, "src/parts.tsx": parts, "src/ui/a.tsx": element("A"), "src/ui/b.tsx": element("B") }));
  try {
    await buildOk(root);
    const { library, module } = await loadLibrary<{ Page: (props: { kind: string }) => unknown }>(root);
    const server = await startStaticServer({ root: `${root}/dist/_stato`, level: 1, port: 0 });
    try {
      for (const [kind, first, side] of [["a", "A", "B"], ["b", "B", "A"], ["none", undefined, "A"]] as const) {
        const { html } = await renderPage(library as LibraryManifest, module.Page, { kind }, { assets: "/" });
        await tab.route("**/made/", (route) => route.fulfill({ contentType: "text/html", body: html }));
        await tab.goto(`${server.url.replace(/\/$/, "")}/made/`);
        const button = tab.getByRole("button", { name: "first" });
        await button.click();
        await expect(tab.locator("output")).toHaveText("1");
        if (first !== undefined) await expect(button).toHaveAttribute("data-own", `${first} 1`);
        await tab.getByText("show", { exact: true }).click();
        const late = tab.getByRole("button", { name: "side" });
        await late.click();
        await expect(tab.locator("output")).toHaveText("2");
        await expect(late).toHaveAttribute("data-own", `${side} 1`);
        await tab.unroute("**/made/");
      }
    } finally {
      await server.close();
    }
  } finally {
    removeSite(site);
  }
});
