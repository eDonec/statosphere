import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const source = `
function Text({ value, textOf }: { value: number; textOf: (value: number) => string }) { return <b>{textOf(value)}</b>; }
function Pass({ value, write }: { value: number; write: (value: number) => string }) { return <p><Text value={value} textOf={write} /></p>; }
function Said({ textOf }: { textOf: (value: number) => string }) { let said = $state(""); return <button type="button" onClick={() => (said = textOf(7))}>{said || "ask"}</button>; }
const plain = (value: number) => "plain " + value;
function Mixed() {
  let n = $state(1);
  let unit = $state("px");
  const wide = $derived(unit + unit);
  return <section id="mixed">
    <button type="button" onClick={() => (n += 1)}>more</button><button type="button" onClick={() => (unit = "em")}>unit</button>
    <Text value={n} textOf={(value) => value + unit} />
    <Text value={3} textOf={(value) => value + wide} />
    <Text value={n} textOf={plain} />
    <Pass value={n} write={(value) => value + unit} />
    <Pass value={n} write={plain} />
    <Text value={9} textOf={plain} />
  </section>;
}
function Late() {
  let n = $state(1);
  return <section id="late"><button type="button" onClick={() => (n += 1)}>later</button><Text value={n} textOf={(value) => "late " + value} /><Said textOf={(value) => "said " + value} /></section>;
}
export default () => <main><Mixed /><div style="height: 4000px"></div><Late load="visible" /></main>;
`;

for (const kind of ["build", "dev"] as const) {
  test(`functions that read state, and one from a late parent (${kind})`, async ({ page }) => {
    const site = `given-functions-${kind}-${process.pid}-${test.info().project.name}`;
    const root = writeSite(site, { ...devFiles, "src/pages/index.tsx": source });
    const errors: string[] = [];
    page.on("pageerror", ({ message }) => {
      if (!message.endsWith("/_stato/events due to access control checks.")) errors.push(message);
    });
    if (kind === "build") expect((await build({ root })).diagnostics).toEqual([]);
    const server = kind === "dev" ? await openDev(root) : await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
    try {
      await page.goto(new URL("/", server.url).href);
      const texts = page.locator("#mixed b");
      await expect(texts).toHaveText(["1px", "3pxpx", "plain 1", "1px", "plain 1", "plain 9"]);
      await expect(page.locator("#mixed")).toHaveAttribute("data-enhanced", "");
      await page.getByRole("button", { name: "unit" }).click();
      await expect(texts).toHaveText(["1em", "3emem", "plain 1", "1em", "plain 1", "plain 9"]);
      await page.getByRole("button", { name: "more" }).click();
      await expect(texts).toHaveText(["2em", "3emem", "plain 2", "2em", "plain 2", "plain 9"]);
      await expect(page.locator("#late")).not.toHaveAttribute("data-enhanced", "");
      await page.getByRole("button", { name: "ask" }).scrollIntoViewIfNeeded();
      await expect(page.locator("#late")).toHaveAttribute("data-enhanced", "");
      await page.getByRole("button", { name: "ask" }).click();
      await expect(page.getByRole("button", { name: "said 7" })).toBeVisible();
      await page.getByRole("button", { name: "later" }).click();
      await expect(page.locator("#late b")).toHaveText("late 2");
      expect(errors).toEqual([]);
    } finally {
      await server.close();
      removeSite(site);
    }
  });
}
