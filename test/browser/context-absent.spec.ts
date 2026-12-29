import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const shapes: Readonly<Record<string, readonly [body: string, read: string]>> = {
  Constant: ["const text = $use(Box)?.at.x;", "String(text)"],
  Named: ["const box = $use(Box);", "String(box?.at.x)"],
  Else: ["const text = $use(Box)?.at.x;", 'text ?? "undefined"'],
  Derived: ["const box = $use(Box);\n  const text = $derived(box?.at.x.toUpperCase());", "String(text).toLowerCase()"],
  Method: ["const box = $use(Box);", "String(box?.x.toLowerCase())"],
  Entry: ["const box = $use(Box);", "String(box?.all[0])"],
  Inner: ["const box = $use(Box);", "String(box?.at!.x)"],
  Null: ["const box = $use(Box);", '(box === null ? "undefined" : box.at.x) + (box === undefined ? "!" : "")'],
  Twice: ["const text = $use(Box)?.at.x;\n  const all = $use(Box)?.all.length;", 'text === undefined ? String(all) : text'],
};
const names = Object.keys(shapes);

const files: Readonly<Record<string, string>> = {
  ...devFiles,
  "src/components/box.tsx": `import type { Children } from "statosphere";
interface Size { at: { x: string }; x: string; all: string[]; go: () => void }
export const Box = $context<Size | null>(null);
export function Give({ size, children }: { size: string; children: Children }) {
  let gone = $state(0);
  return <div class="give" data-gone={gone}><Box.Provider value={{ at: { x: size }, x: size, all: [size], go: () => { gone += 1; } }}>{children}</Box.Provider></div>;
}
${names.map((name) => `export function ${name}() {
  ${shapes[name]?.[0]}
  let said = $state("");
  return <p class="${name}"><span>{${shapes[name]?.[1]}}</span><button type="button" onClick={() => { said = ${shapes[name]?.[1]}; }}>say</button><i>{said}</i></p>;
}`).join("\n")}
export function Heard() {
  const box = $use(Box);
  let said = $state("");
  $effect(() => { said = String(box?.at.x); });
  return <p class="Heard"><span>{said}</span></p>;
}
export function Calls() {
  const box = $use(Box);
  let said = $state(0);
  return <p class="Calls"><button type="button" onClick={() => { box?.go(); said += 1; }}>{said}</button></p>;
}
export const All = () => <div>${names.map((name) => `<${name} />`).join("")}<Heard /><Calls /></div>;
`,
  "src/pages/index.tsx": `import { All, Give } from "../components/box.tsx";
function App() {
  let size = $state("a");
  let rows = $state([1]);
  let open = $state(false);
  return <main><button id="step" type="button" onClick={() => { size += "b"; rows = [...rows, rows.length + 1]; open = true; }}>step</button><div id="alone"><All /></div><div id="given"><Give size={size}><All /></Give></div><ul>{rows.map((row) => <li key={row}><All /></li>)}</ul><div id="late">{open && <All />}</div></main>;
}
export default () => <App />;
`,
  "src/pages/unused.tsx": 'import { All } from "../components/box.tsx";\nexport default () => <main id="alone"><All /></main>;\n',
};

for (const kind of ["build", "dev"] as const) {
  test(`a reader outside every provider skips what follows its ?. in a ${kind}`, async ({ page }) => {
    const name = `context-absent-${kind}-${process.pid}`;
    const root = writeSite(name, files);
    const errors: string[] = [];
    page.on("pageerror", ({ message }) => errors.push(message));
    if (kind === "build") expect((await build({ root })).diagnostics.filter(({ severity }) => severity === "error")).toEqual([]);
    const server = kind === "build" ? await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 }) : await openDev(root);
    const holds = async (place: string, value: string): Promise<void> => {
      for (const shape of [...names, "Heard"]) await expect(page.locator(`${place} .${shape} span`), `${place} ${shape}`).toHaveText(value);
      for (const shape of names) {
        await page.locator(`${place} .${shape} button`).click();
        await expect(page.locator(`${place} .${shape} i`), `${place} ${shape} said`).toHaveText(value);
      }
      const calls = page.locator(`${place} .Calls button`);
      const before = Number(await calls.textContent());
      await calls.click();
      await expect(calls).toHaveText(String(before + 1));
    };
    try {
      await page.goto(server.url);
      await holds("#alone", "undefined");
      await holds("li:nth-child(1)", "undefined");
      await holds("#given", "a");
      await expect(page.locator(".give")).toHaveAttribute("data-gone", "1");
      await page.locator("#step").click();
      await holds("#given", "ab");
      await holds("#alone", "undefined");
      await holds("li:nth-child(2)", "undefined");
      await holds("#late", "undefined");
      await page.goto(new URL("unused/", server.url).href);
      await holds("#alone", "undefined");
      expect(errors).toEqual([]);
    } finally {
      await server.close();
      removeSite(name);
    }
  });
}
