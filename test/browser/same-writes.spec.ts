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
export default function Page() {
  return <main><Root>{names.map((name) => <Tab name={name} />)}{names.map((name) => <Panel name={name} />)}</Root></main>;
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
  });
});

const flags = `import type { Children } from "statosphere";
const Flags = $context.live<{ closed: Record<string, boolean>; n: number }>();
const names = ["a", "b"];
const users = JSON.parse('[{"name":"a","off":false},{"name":"b"}]') as { name: string; off: boolean }[];
function Panel({ name }: { name: string }) {
  const flags = $use(Flags);
  return <p class="read" hidden={flags.closed[name]}>{name} {flags.n}</p>;
}
function Root({ children }: { children?: Children }) {
  let closed = $state<Record<string, boolean>>({});
  let all = $state(false);
  let n = $state(0);
  return (
    <div><Flags.Provider value={{ closed, n }}>
      <button type="button" onClick={() => { n += 1; all = !all; }}>More</button>
      <button type="button" onClick={() => { closed = { ...closed, a: closed.a !== true }; }}>Close</button>
      <ul>{names.map((name) => <li hidden={closed[name]}>{name}</li>)}</ul>
      <ol>{users.map((user) => <li hidden={all || user.off}>{user.name}</li>)}</ol>
      {children}
    </Flags.Provider></div>
  );
}
export default function Page() {
  return <main><Root>{names.map((name) => <Panel name={name} />)}</Root></main>;
}
`;

test("a value that is missing at run time shows the element, though its type is boolean", async ({ page }) => {
  await onSite("missing-hidden", page, { "src/pages/index.tsx": flags }, async () => {
    const visible = async (selector: string, texts: string[]): Promise<void> => expect(page.locator(`${selector}:visible`)).toHaveText(texts);
    const more = page.getByRole("button", { name: "More" });
    const close = page.getByRole("button", { name: "Close" });
    await visible(".read", ["a 0", "b 0"]);
    await visible("ul li", ["a", "b"]);
    await more.click();
    await visible(".read", ["a 1", "b 1"]);
    await visible("ol li", []);
    await more.click();
    await visible("ol li", ["a", "b"]);
    await close.click();
    await visible(".read", ["b 2"]);
    await visible("ul li", ["b"]);
    await close.click();
    await visible(".read", ["a 2", "b 2"]);
    await visible("ul li", ["a", "b"]);
  });
});

const switches = `import type { Children } from "statosphere";
const Flags = $context.live<{ on: Record<string, boolean> }>();
const names = ["a", "b"];
function Reader({ name }: { name: string }) {
  const flags = $use(Flags);
  return <p class="read" data-open={flags.on[name]} inert={flags.on[name]}>{name}</p>;
}
function Root({ children }: { children?: Children }) {
  let on = $state<Record<string, boolean>>({});
  let rows = $state([{ id: "a" }, { id: "b" }]);
  return (
    <div>
      <button type="button" onClick={() => { on = { ...on, a: on.a !== true }; }}>Change</button>
      <button type="button" onClick={() => { rows = [...rows, { id: "c" }]; }}>Add</button>
      <p class="own a" data-open={on.a} inert={on.a}>a</p>
      <p class="own b" data-open={on.b} inert={on.b}>b</p>
      <ul>{names.map((name) => <li data-open={on[name]} inert={on[name]}>{name}</li>)}</ul>
      <ol>{rows.map((row) => <li key={row.id} data-open={on[row.id]} inert={on[row.id]}>{row.id}</li>)}</ol>
      <Flags.Provider value={{ on }}>{children}</Flags.Provider>
    </div>
  );
}
export default function Page() {
  return <main><Root>{names.map((name) => <Reader name={name} />)}</Root></main>;
}
`;

test("an attribute whose boolean is missing at run time stays off", async ({ page, request }) => {
  await onSite("missing-switch", page, { "src/pages/index.tsx": switches }, async () => {
    const html = await (await request.get(page.url())).text();
    expect(html).not.toMatch(/<(?:p|li)[^>]*(?: data-open| inert)/);
    const on = (attribute: string): Promise<string[]> => page.locator(`:is(p, li)[${attribute}]`).evaluateAll((all) => all.map((element) => element.textContent ?? ""));
    const isOn = async (texts: string[]): Promise<void> => {
      await expect.poll(() => on("data-open")).toEqual(texts);
      expect(await on("inert")).toEqual(texts);
    };
    const change = page.getByRole("button", { name: "Change" });
    await isOn([]);
    await change.click();
    await isOn(["a", "a", "a", "a"]);
    await page.getByRole("button", { name: "Add" }).click();
    await expect(page.locator("ol li")).toHaveText(["a", "b", "c"]);
    await isOn(["a", "a", "a", "a"]);
    await change.click();
    await isOn([]);
    await change.click();
    await isOn(["a", "a", "a", "a"]);
  });
});
