import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

async function onSite(name: string, page: Page, files: Readonly<Record<string, string>>, run: () => Promise<void>): Promise<void> {
  const site = `${name}-${process.pid}-${test.info().project.name}`;
  const root = writeSite(site, { ...devFiles, ...files });
  const errors: string[] = [];
  page.on("pageerror", ({ message }) => errors.push(message));
  try {
    expect((await build({ root })).diagnostics).toEqual([]);
    const server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
    try {
      await page.goto(server.url);
      await run();
      expect(errors).toEqual([]);
    } finally {
      await server.close();
    }
  } finally {
    removeSite(site);
  }
}

const frames = `import type { Children } from "statosphere";
const Shown = $context.live<{ n: number }>();
function Root({ children }: { children: Children }) {
  let n = $state(0);
  return <div><button type="button" onClick={() => (n += 1)}>more</button><Shown.Provider value={{ n }}>{children}</Shown.Provider></div>;
}
function Reader() {
  const shown = $use(Shown);
  return <iframe class="reader" title="reader" src={shown.n > 2 ? "/b.html" : "/a.html"} />;
}
function Own() {
  let n = $state(0);
  return <p><button type="button" onClick={() => (n += 1)}>more</button><iframe class="own" title="own" src={n > 2 ? "/b.html" : "/a.html"} /><iframe class="absent" title="absent" src={n > 2 ? undefined : "/a.html"} /></p>;
}
export default function Page() {
  return <main><Root><Reader /></Root><Own /></main>;
}
`;

test("a frame loads again only when its address changes", async ({ page }) => {
  const loads: string[] = [];
  page.on("request", (request) => {
    if (request.isNavigationRequest() && request.frame() !== page.mainFrame()) loads.push(new URL(request.url()).pathname);
  });
  await onSite("same-frames", page, { "src/pages/index.tsx": frames, "public/a.html": "<!doctype html><title>a</title><p>a</p>", "public/b.html": "<!doctype html><title>b</title><p>b</p>" }, async () => {
    await page.waitForLoadState("load");
    await page.waitForTimeout(200);
    expect(loads).toEqual(["/a.html", "/a.html", "/a.html"]);
    for (const button of await page.getByRole("button").all()) for (let i = 0; i < 2; i += 1) await button.click();
    await page.waitForTimeout(200);
    expect(loads).toEqual(["/a.html", "/a.html", "/a.html"]);
    for (const button of await page.getByRole("button").all()) await button.click();
    await expect(page.frameLocator(".reader").getByText("b")).toBeVisible();
    await expect(page.frameLocator(".own").getByText("b")).toBeVisible();
    await expect(page.locator(".absent")).not.toHaveAttribute("src");
    expect(loads.filter((path) => path === "/b.html").length).toBe(2);
  });
});

const tabs = `import type { Children } from "statosphere";
const Tabs = $context.live<{ value: string }>();
const names = Array.from({ length: 200 }, (_, i) => \`n\${i}\`);
function Root({ children }: { children: Children }) {
  let value = $state("n0");
  return <div><Tabs.Provider value={{ value }}>{children}</Tabs.Provider></div>;
}
function Tab({ name }: { name: string }) {
  const tabs = $use(Tabs);
  return <button type="button" aria-selected={tabs.value === name} onClick={() => (tabs.value = name)}>{name}</button>;
}
function Panel({ name }: { name: string }) {
  const tabs = $use(Tabs);
  return <p hidden={tabs.value !== name}>{name} text</p>;
}
function Find() {
  let word = $state("");
  return <section><input aria-label="Find" value={word} onInput={(event) => (word = event.currentTarget.value)} /><ul>{names.filter((name) => name.includes(word)).map((name) => <li key={name}>{name}</li>)}</ul></section>;
}
export default function Page() {
  return <main><Root>{names.map((name) => <Tab name={name} />)}{names.map((name) => <Panel name={name} />)}</Root><Find /></main>;
}
`;

test("an element whose `hidden` stays as it is gets no new style", async ({ page, browser, browserName }) => {
  test.skip(browserName !== "chromium", "Only Chromium counts the elements, and only it gives them a new style.");
  const restyled = async (act: () => Promise<void>): Promise<number> => {
    await page.waitForTimeout(100);
    await browser.startTracing(page, { categories: ["devtools.timeline"] });
    await act();
    await page.waitForTimeout(100);
    const { traceEvents } = JSON.parse((await browser.stopTracing()).toString()) as { traceEvents: { name: string; args: { elementCount?: number } }[] };
    return traceEvents.filter(({ name }) => name === "UpdateLayoutTree").reduce((sum, { args }) => sum + (args.elementCount ?? 0), 0);
  };
  await onSite("same-hidden", page, { "src/pages/index.tsx": tabs }, async () => {
    expect(await restyled(() => page.evaluate("document.querySelectorAll('button')[7].click()"))).toBeLessThan(20);
    await expect(page.getByText("n7 text", { exact: true })).toBeVisible();
    await expect(page.locator("main p:visible")).toHaveCount(1);
    await page.getByLabel("Find").fill("n19");
    expect(await restyled(() => page.getByLabel("Find").fill("n199"))).toBeLessThan(40);
    await expect(page.locator("li:visible")).toHaveText(["n199"]);
  });
});
