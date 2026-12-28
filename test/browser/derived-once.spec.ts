import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const parts = `declare global { var log: string[]; }
interface Day { text: string; on: boolean; }
const note = (text: string) => { (globalThis.log ??= []).push(text); };
const month = (first: number, chosen: number): Day[] => {
  note("month");
  return Array.from({ length: 4 }, (_, i) => ({ text: String(first + i), on: chosen === i }));
};
const zero = (n: number): number => { note("zero"); return n * 0; };
export function Calendar() {
  let first = $state(1);
  let chosen = $state(3);
  let open = $state(false);
  const days = $derived(month(first, chosen));
  const none = $derived(zero(first));
  const text = (at: number) => days[at]?.text ?? "";
  return <main>
    <button type="button" class="next" onClick={() => (first += 1)}>{none}</button>
    <button type="button" class="open" title={String(none)} onClick={() => (open = !open)}>{open ? "open" : "closed"}</button>
    <button type="button" class="tell" onClick={() => { first += 10; note(days[0]!.text); first += 10; note(text(0)); }}>tell</button>
    <output title={String(none)}>{text(0)}</output>
    {[0, 1, 2, 3].map((i) => {
      const day = days[i]!;
      const { on } = day;
      return <p class="day" aria-label={day.text} data-on={on || undefined}>
        <button type="button" onClick={() => { chosen = i; note(String(on)); }}>{day.text}</button>
        {on && <i>{day.text}</i>}
      </p>;
    })}
  </main>;
}
`;

const files = {
  ...devFiles,
  "src/parts.tsx": parts,
  "src/pages/index.tsx": 'import { Calendar } from "../parts.tsx";\nexport default function Page() { return <Calendar />; }',
};

const logged = (on: Page): Promise<string[]> => on.evaluate(() => ((globalThis as unknown as { log?: string[] }).log ?? []).splice(0));

async function drive(on: Page): Promise<void> {
  await expect(on.locator("main")).toHaveAttribute("data-enhanced", "");
  await logged(on);

  await on.locator(".next").click();
  expect((await logged(on)).sort()).toEqual(["month", "zero"]);
  await expect(on.locator("p button")).toHaveText(["2", "3", "4", "5"]);
  await expect(on.locator("p i:visible")).toHaveText(["5"]);
  await expect(on.locator(".next")).toHaveText("0");

  await on.locator(".open").click();
  expect(await logged(on)).toEqual([]);
  await expect(on.locator(".open")).toHaveText("open");

  await on.locator("p button").nth(1).click();
  expect(await logged(on)).toEqual(["false", "month"]);
  await expect(on.locator("p").nth(1)).toHaveAttribute("data-on", "");
  await expect(on.locator("p i:visible")).toHaveText(["3"]);

  await on.locator(".tell").click();
  expect((await logged(on)).filter((text) => /\d/.test(text))).toEqual(["12", "22"]);
  await expect(on.locator("output")).toHaveText("22");
  await expect(on.locator("p").first()).toHaveAttribute("aria-label", "22");
}

test("a derived constant is computed once for a flush, and a handler reads what it has just assigned", async ({ page: on }, info) => {
  const name = `derived-once-${info.project.name}-${info.workerIndex}`;
  const root = writeSite(name, files);
  const result = await build({ root });
  expect(result.ok).toBe(true);
  const server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
  try {
    await on.goto(server.url);
    await drive(on);
  } finally {
    await server.close();
    removeSite(name);
  }
});

test("the dev server computes it as often", async ({ page: on }, info) => {
  test.setTimeout(30_000);
  const name = `derived-once-dev-${info.project.name}-${info.workerIndex}`;
  const project = await openDev(writeSite(name, files));
  try {
    await on.goto(project.url);
    await drive(on);
  } finally {
    await project.close();
    removeSite(name);
  }
});
