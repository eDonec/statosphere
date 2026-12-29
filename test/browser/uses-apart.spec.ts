import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const kit = `
import type { Children } from "statosphere";
export type TextOf = (one: string) => string;
export const upper = (one: string): string => one.toUpperCase();
export const make = (mark: number): TextOf => (one) => one + mark;
export const Two = ({ value, other, textOf }: { value: string; other: string; textOf?: TextOf }) => <p class="text" title={other}>{textOf ? textOf(value) : value}</p>;
export const Field = $context<{ value: string; textOf?: TextOf; onPick?: () => void }>();
export const Root = ({ value, textOf, onPick, children }: { value: string; textOf?: TextOf; onPick?: () => void; children: Children }) => <section><Field.Provider value={{ value, textOf, onPick }}>{children}</Field.Provider></section>;
export function Shown() {
  const { value, textOf } = $use(Field);
  return <p class="text">{textOf ? textOf(value) : value}</p>;
}
export function Picked() {
  const { onPick } = $use(Field);
  return <button type="button" class="pick" onClick={() => onPick?.()}>pick</button>;
}
export function Told({ value, textOf }: { value: string; textOf?: TextOf }) {
  let told = $state("-");
  return <button type="button" class="tell text" onClick={() => (told = textOf ? textOf(value) : value)}>{told}</button>;
}
`;
const other = `
import { Root, Shown, Told, Two, upper } from "../kit";
function Live() {
  let at = $state("a");
  return <div><button type="button" class="go" onClick={() => (at += "b")}>x</button><Two value={at} other={at} textOf={upper} /><Root value={at} textOf={upper}><Shown /></Root><Told value={at} textOf={upper} /></div>;
}
export default () => <main><Live /></main>;
`;

async function drive(page: Page, name: string, body: string, steps: readonly string[], before: readonly string[], after: readonly string[]): Promise<void> {
  const site = `uses-apart-${name}-${process.pid}`;
  const names = ["Picked", "Root", "Shown", "Told", "Two", "make", "upper"].filter((one) => new RegExp(`\\b${one}\\b`).test(body));
  const index = `import { ${names.join(", ")} } from "../kit";\nfunction Here() {\n  let at = $state("a");\n  return <div><button type="button" class="go" onClick={() => (at += "b")}>x</button>${body}</div>;\n}\nexport default () => <main><Here /></main>;\n`;
  const root = writeSite(site, { ...devFiles, "src/kit.tsx": kit, "src/pages/index.tsx": index, "src/pages/other.tsx": other });
  try {
    expect((await build({ root })).diagnostics).toEqual([]);
    const server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
    try {
      const problems: string[] = [];
      page.on("pageerror", ({ message }) => problems.push(message));
      await page.goto(server.url);
      await expect(page.locator("[data-c]:not([data-enhanced])")).toHaveCount(0);
      expect(await page.locator(".text").allTextContents()).toEqual(before);
      for (const step of steps) await page.locator(step).click();
      expect(await page.locator(".text").allTextContents()).toEqual(after);
      expect(problems).toEqual([]);
    } finally {
      await server.close();
    }
  } finally {
    removeSite(site);
  }
}

test("a text keeps the function of its use where only what stands beside it follows", async ({ page }) => {
  await drive(page, "beside", '<Two value="x" other={at} textOf={upper} />', [".go", ".go"], ["X"], ["X"]);
  await expect(page.locator(".text")).toHaveAttribute("title", "abb");
});
test("a text that state moves is made with the function of its use", ({ page }) => drive(page, "moved", '<Two value={at} other="o" textOf={upper} />', [".go"], ["A"], ["AB"]));
test("a reader keeps its text under a provider that passes only a handler", ({ page }) => drive(page, "handler", '<Root value="x" textOf={upper} onPick={() => (at += "c")}><Shown /><Picked /></Root><b class="text">{at}</b>', [".pick"], ["X", "a"], ["X", "ac"]));
test("a script of its own calls the function of a use that passes no state", ({ page }) => drive(page, "own", '<Told value="x" textOf={upper} />', [".tell"], ["-"], ["X"]));
test("a reader follows a provider in one use and rests in the next", ({ page }) => drive(page, "providers", '<Root value={at} textOf={upper}><Shown /></Root><Root value="x" textOf={make(1)}><Shown /></Root>', [".go"], ["A", "x1"], ["AB", "x1"]));
