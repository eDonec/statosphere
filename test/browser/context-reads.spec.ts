import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const forms: Readonly<Record<string, readonly [read: string, first: string, next: string, none: string]>> = {
  Bang: ["{box!.size} {box!.name}", "1 a", "2 a", ""],
  Cast: ["{(box as Size).size} {(box as Size).name}", "1 a", "2 a", ""],
  Satisfies: ["{(box satisfies Size | null)!.size}", "1", "2", ""],
  Parens: ["{((box))!.size}", "1", "2", ""],
  Choice: ['{box ? box.label : "none"}', "s1", "s2", "none"],
  NotNull: ['{box !== null ? box.label : "none"}', "s1", "s2", "none"],
  Undefined: ['{box === undefined ? "undefined" : (box?.label ?? "null")}', "s1", "s2", "null"],
  Loose: ['{box == null ? "none" : box.label}', "s1", "s2", "none"],
  Not: ['{!box ? "none" : box.label}', "s1", "s2", "none"],
  Bold: ["{box && <b>{box.label}</b>}", "s1", "s2", ""],
  Still: ['{box ? box.name + box.label : "none"}', "as1", "as2", "none"],
  Deep: ['{box ? box.at.x + box.label : "none"}', "xs1", "xs2", "none"],
  Either: ["{box ? <b>{box.label}</b> : <i>none</i>}", "s1", "s2", "none"],
  Wrapped: ['{(box as Size | null) ? box!.name + box!.label : "none"}', "as1", "as2", "none"],
};
const alone = Object.entries(forms).filter(([, [read]]) => !/^\{(box!|\(box as Size\)|\(box satis|\(\(box)/.test(read));
const uses: Readonly<Record<string, readonly [use: string, read: string, first: string, next: string]>> = {
  UseBang: ["const box = $use(Box)!;", "{box.name} {box.size}", "a 1", "a 2"],
  UseCast: ["const box = $use(Box) as Size;", "{box.label}", "s1", "s2"],
  UseParens: ["const box = ($use(Box))!;", "{box.at.x}{box.label}", "xs1", "xs2"],
  UsePattern: ["const { label, name } = $use(Box)!;", "{name}{label}", "as1", "as2"],
  UsePatternCast: ["const { size } = $use(Box) as Size;", "{size}", "1", "2"],
  UseRename: ["const { size: own, name: title } = $use(Box)!;", "{title}{own}", "a1", "a2"],
  UseDefault: ["const { size = 9, more = 4 } = $use(Box)!;", "{size + more}", "5", "6"],
  UseBoth: ['const { more: extra = 4, "label": text = "none" } = $use(Box)!;', "{text}{extra}", "s14", "s24"],
  UseList: ["const { rows = [], size } = $use(Box)!;", "{rows.length + size}", "1", "2"],
  UseShorthand: ["const { size: own = 9 } = $use(Box)!;", "{JSON.stringify({ own })}", '{"own":1}', '{"own":2}'],
  UseField: ["const own = $use(Box)!.size;", "{own}", "1", "2"],
  UseMaybe: ['const own = ($use(Box))?.label;\n  const up = own?.toUpperCase() ?? "none";', "{up}", "S1", "S2"],
  UseDeep: ["const own = $use(Box)?.at.x;\n  const size = ($use(Box) as Size).size;", "{String(own ?? \"\")}{size}", "x1", "x2"],
  UseBeside: ["const box = $use(Box);\n  const own = $use(Box)?.size;", "{box?.name ?? \"\"}{String(own ?? \"\")}", "a1", "a2"],
  UseConstant: ["const box = $use(Box)!;\n  const twice = box.size * 2;", "{twice}", "2", "4"],
};
const names = Object.keys(forms);

const files: Readonly<Record<string, string>> = {
  ...devFiles,
  "src/components/box.tsx": `import type { Children } from "statosphere";
interface Size { size: number; name: string; label: string; at: { x: string }; go: () => string; more?: number; rows?: string[] }
export const Box = $context<Size | null>(null);
const still: Size = { size: 0, name: "a", label: "", at: { x: "x" }, go: () => "go" };
export function Holder({ size, children }: { size: number; children: Children }) {
  return <div class="holder"><Box.Provider value={{ ...still, size, label: "s" + size } satisfies Size}>{children}</Box.Provider></div>;
}
${names.map((name) => `export function ${name}() {
  const box = $use(Box);
  let own = $state(5);
  return <p class="${name}"><span>${forms[name]?.[0]}</span><button type="button" onClick={() => (own += 1)}>{own}</button></p>;
}`).join("\n")}
${Object.entries(uses).map(([name, [use, read]]) => `export function ${name}() {
  ${use}
  return <p class="${name}"><span>${read}</span></p>;
}
export function Late${name}() {
  ${use}
  let open = $state(false);
  return <p class="${name}"><button type="button" onClick={() => (open = true)}>open</button><span>{open ? <b>${read}</b> : null}</span></p>;
}`).join("\n")}
export function Fixed({ children }: { children: Children }) {
  return <div id="fixed"><Box.Provider value={{ ...still, size: 1, label: "s1" }}>{children}</Box.Provider></div>;
}
export function Early() {
  const box = $use(Box);
  if (!box) return null;
  return <p class="early">{box.size}</p>;
}
export function Seen() {
  const box = $use(Box);
  $effect(() => {
    if (box) document.documentElement.dataset.box = String(box.size);
    else document.documentElement.dataset.none = "yes";
  });
  return <p>seen</p>;
}
`,
  "src/components/app.tsx": `import { Early, Holder, Seen, ${[...names, ...Object.keys(uses), ...Object.keys(uses).map((name) => `Late${name}`)].join(", ")} } from "./box.tsx";
export function App() {
  let size = $state(1);
  let rows = $state([1]);
  return <div id="app"><Holder size={size}>${[...names, ...Object.keys(uses)].map((name) => `<${name} />`).join("")}<Early /><Seen /><ul>{rows.map((row) => <li key={row}><Choice /></li>)}</ul></Holder><Holder size={size}>${Object.keys(uses).map((name) => `<Late${name} />`).join("")}</Holder><button type="button" onClick={() => { size += 1; rows = [...rows, rows.length + 1]; }}>Grow</button></div>;
}
`,
  "src/pages/index.tsx": `import { App } from "../components/app.tsx";
import { Early, Fixed, Seen, ${Object.keys(uses).map((name) => `Late${name}`).join(", ")}, ${alone.map(([name]) => name).join(", ")} } from "../components/box.tsx";
export default function Page() { return <main><App /><div id="alone">${alone.map(([name]) => `<${name} />`).join("")}<Early /><Seen /></div><Fixed>${Object.keys(uses).map((name) => `<Late${name} />`).join("")}</Fixed></main>; }
`,
};

for (const kind of ["build", "dev"] as const) test.describe(kind, () => {
  let root: string;
  let server: { url: string; close: () => Promise<void> };

  test.beforeAll(async () => {
    root = writeSite(`browser-context-reads-${kind}`, files);
    if (kind === "dev") {
      server = await openDev(root);
      return;
    }
    const { diagnostics } = await build({ root });
    expect(diagnostics.filter(({ severity }) => severity === "error")).toEqual([]);
    server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
  });

  test.afterAll(async () => {
    await server?.close();
    removeSite(`browser-context-reads-${kind}`);
  });

  test("a reader follows a field behind `!`, a cast or parentheses, and may ask whether the context has a value", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", ({ message }) => errors.push(message));
    await page.goto(server.url);
    const shown = (at: string, name: string) => page.locator(`${at} > .${name} > span`).textContent();
    for (const [name, [, , first]] of Object.entries(uses)) expect(await shown(".holder:nth-child(1)", name), name).toBe(first);
    for (const [name, [, first]] of Object.entries(forms)) expect(await shown(".holder:nth-child(1)", name), name).toBe(first);
    await page.getByRole("button", { name: "Grow" }).click();
    for (const [name, [, , next]] of Object.entries(forms)) await expect(page.locator(`.holder:nth-child(1) > .${name} > span`), name).toHaveText(next);
    for (const [name, [, , , next]] of Object.entries(uses)) await expect(page.locator(`.holder:nth-child(1) > .${name} > span`), name).toHaveText(next);
    await expect(page.locator(".holder > .early")).toHaveText("2");
    await expect(page.locator("html")).toHaveAttribute("data-box", "2");
    await expect(page.locator(".holder li span")).toHaveText(["s2", "s2"]);
    expect(errors).toEqual([]);
  });

  test("the same readers where no provider is around them see that there is no value, also after a change of their own", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", ({ message }) => errors.push(message));
    await page.goto(server.url);
    await expect(page.locator("html")).toHaveAttribute("data-none", "yes");
    await expect(page.locator("#alone > .early")).toHaveCount(0);
    for (const [name, [, , , none]] of alone) {
      const reader = page.locator(`#alone > .${name}`);
      await reader.getByRole("button").click();
      await expect(reader.getByRole("button"), name).toHaveText("6");
      await expect(reader.locator("span"), name).toHaveText(none);
    }
    expect(errors).toEqual([]);
  });

  test("a reader that starts to read by a change of its own finds the field, under a provider that follows and under one that does not", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", ({ message }) => errors.push(message));
    await page.goto(server.url);
    for (const [name, [, , first, next]] of Object.entries(uses)) {
      for (const at of ["#fixed", ".holder:nth-child(2)"]) {
        await page.locator(`${at} > .${name} > button`).click();
        await expect(page.locator(`${at} > .${name} > span`), `${at} ${name}`).toHaveText(first);
      }
      expect(next).not.toBe(first);
    }
    await page.getByRole("button", { name: "Grow" }).click();
    for (const [name, [, , first, next]] of Object.entries(uses)) {
      await expect(page.locator(`.holder:nth-child(2) > .${name} > span`), name).toHaveText(next);
      await expect(page.locator(`#fixed > .${name} > span`), name).toHaveText(first);
    }
    expect(errors).toEqual([]);
  });
});
