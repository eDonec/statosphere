import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";
const parts = `type Off = (day: number) => boolean;
export function Days({ disabled }: { disabled: Off }) { let day = $state(1); return <p><button type="button" onClick={() => (day += 1)}>{day}</button><b>{String(disabled(day))}</b></p>; }
export function Still({ disabled }: { disabled: Off }) { return <i>{String(disabled(2))}</i>; }
`;
const pages: Record<string, [string, string]> = {
  built: [`const items = [{ id: 1, max: 1 }, { id: 2, max: 5 }];\nfunction App() { let add = $state(0); return <section><u onClick={() => (add += 1)}>{add}</u>{items.map((item) => <div key={item.id}><Days disabled={(day) => day > item.max + add} /></div>)}</section>; }`, "true,false"],
  root: [`const items = [{ id: 1, max: 1 }, { id: 2, max: 5 }];\nfunction App() { let add = $state(0); return <section><u onClick={() => (add += 1)}>{add}</u>{items.map((item) => <Days key={item.id} disabled={(day) => day > item.max + add} />)}</section>; }`, "true,false"],
  client: [`function App() { let items = $state([{ id: 1, max: 1 }, { id: 2, max: 5 }]); return <section><u onClick={() => (items = items.map((item) => ({ ...item, max: item.max + 1 })))}>x</u>{items.map((item) => <div key={item.id}><Days disabled={(day) => day > item.max} /></div>)}</section>; }`, "true,false"],
  clientRoot: [`function App() { let items = $state([{ id: 1, max: 1 }, { id: 2, max: 5 }]); return <section><u onClick={() => (items = items.map((item) => ({ ...item, max: item.max + 1 })))}>x</u>{items.map((item) => <Days key={item.id} disabled={(day) => day > item.max} />)}</section>; }`, "true,false"],
  still: [`const items = [{ id: 1, max: 1 }, { id: 2, max: 5 }];\nfunction App() { let add = $state(0); return <section><u onClick={() => (add += 1)}>{add}</u>{items.map((item) => <Still key={item.id} disabled={(day) => day > item.max + add} />)}</section>; }`, ""],
};
for (const [name, [app, first]] of Object.entries(pages)) test(`a function that reads the item of a row and state: ${name}`, async ({ page }) => {
  const root = writeSite(`rowfn-${name}`, { ...devFiles, "src/parts.tsx": parts, "src/pages/index.tsx": `import { Days, Still } from "../parts.tsx";\n${app}\nexport default () => <main><App /></main>;\n` });
  const { diagnostics } = await build({ root });
  expect(diagnostics.map(({ code, message }) => `${code} ${message.slice(0, 260)}`)).toEqual([]);
  const server: StaticServer = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
  try {
    const errors: string[] = []; page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(server.url);
    if (name === "still") { await expect(page.locator("i")).toHaveText(["true", "false"]); await page.locator("u").click(); await expect(page.locator("i")).toHaveText(["false", "false"]); }
    else {
      await expect(page.locator("b")).toHaveText(["false", "false"]);
      for (const at of [0, 1]) await page.locator("button").nth(at).click();
      await expect(page.locator("b")).toHaveText(first.split(","));
      await page.locator("u").click();
      await expect(page.locator("b")).toHaveText(["false", "false"]);
    }
    expect(errors).toEqual([]);
  } finally { await server.close(); removeSite(`rowfn-${name}`); }
});
