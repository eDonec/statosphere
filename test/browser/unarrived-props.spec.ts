import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const both = "data-probe={JSON.stringify({ theme, look })}";
const own = '<button type="button" class="own" onClick={() => (n += 1)}>{n}</button>';
const nested = (title: string, each = "items"): string => `{${each}.map((item) => <p key={item.id}>{item.parts.map((part) => <b key={part.id} title={${title}}>{part.id}</b>)}</p>)}`;
const box = (inner: string, before = "", attributes = both): string => `export function Box({ theme, look }: { theme: string; look: string }) {
  let n = $state(0);
  ${before}
  return <div ${attributes}>${own}${inner}</div>;
}`;
const items = "let items = $state<{ id: number; parts: { id: number }[] }[]>([{ id: 1, parts: [{ id: 1 }] }]);";
const shared = `export const cart = $store({ size: 1 });
export const Tone = $context.live<{ name: string }>();
`;
const imports = `import type { Children } from "statosphere";
import { cart, Tone } from "./shared.ts";
`;
const child = "function Child({ theme, look, n = 0 }: { theme: string; look: string; n?: number }) {\n  return <i data-probe={JSON.stringify({ theme, look })} data-n={n}>{theme}</i>;\n}\n";

// Each way to a flush before the parent has given anything.
const cases: Readonly<Record<string, string>> = {
  "rows-of-rows": box(nested("look"), items),
  "rows-of-rows-derived": box(nested("look"), `${items}\n  const text = $derived(JSON.stringify({ theme, look }));`, "data-probe={text}"),
  "rows-of-rows-derived-once": box(`${nested("look")}<b title={text}>{text}</b><i data-probe={text}>x</i>`, `${items}\n  const text = $derived(JSON.stringify([theme, look].map(String)));`, ""),
  "rows-of-rows-and-a-control": box(`${nested("look")}<input value={look} />`, items),
  "rows-of-rows-and-many-states": box(`${nested("look")}<b title={String([${Array.from({ length: 27 }, (_, at) => `s${at}`).join()}])}>x</b>`, `${items}\n  ${Array.from({ length: 27 }, (_, at) => `let s${at} = $state(${at});`).join("\n  ")}\n  $client(() => { ${Array.from({ length: 27 }, (_, at) => `s${at} += 1;`).join(" ")} });`),
  "rows-of-rows-side": box(`${nested("look")}{look !== "none" && <i data-probe={theme}>x</i>}`, items),
  "rows-of-rows-pass": child + box(`${nested("look")}<Child theme={theme} look={look} />`, items, ""),
  "rows-of-rows-rest": `export function Box({ look, ...rest }: { theme: string; look: string }) {\n  ${items}\n  return <div data-look={look} data-probe={JSON.stringify({ theme: rest.theme, look })}><button type="button" class="own" onClick={() => (items = [...items])}>x</button>${nested("look")}</div>;\n}`,
  "rows-of-a-prop": `function List({ rows, theme }: { rows: { id: number; parts: { id: number }[] }[]; theme: string }) {\n  let n = $state(0);\n  return <div data-probe={JSON.stringify({ size: rows.length, theme })}>${own}${nested('"t"', "rows")}</div>;\n}\nexport function Box({ theme }: { theme: string; look: string }) {\n  let rows = $state([{ id: 1, parts: [{ id: 1 }] }]);\n  return <section onDblClick={() => (rows = [])}><List rows={rows} theme={theme} /></section>;\n}`,
  "a-control": box('<input value={look} onInput={() => (n += 1)} /><b title={String(n)}>x</b>'),
  "a-control-in-a-row": box('{items.map((item) => <p key={item.id}><input value={String(item.parts.length)} title={look} onInput={() => (n += 1)} /></p>)}', items),
  "a-control-of-its-own": box('<input value={text} onInput={(event) => (text = event.currentTarget.value)} />', 'let text = $state("");'),
  "a-control-and-an-effect": box('<input value={look} />', "$effect(() => { document.title = look + n; });"),
  "an-effect": box("", "$effect(() => { document.title = look; });"),
  "client-code": box("", "$client(() => { document.title = look; n += 1; });"),
  "a-store": box("<b title={String(cart.size)} data-probe={theme + cart.size}>x</b>", "$client(() => { cart.size = 1; });"),
  "a-context": `${box("<b title={tone.name} data-probe={theme + tone.name}>x</b>", "const tone = $use(Tone);").replace("function Box", "function Inner")}
export function Box({ theme, look }: { theme: string; look: string }) {
  let name = $state("red");
  return <section><Tone.Provider value={{ name }}><Inner theme={theme} look={look} /></Tone.Provider></section>;
}`,
  "a-pass": child + box("<Child theme={theme} look={look} n={n} />"),
  "a-handler": `function Press({ onPress }: { onPress: (() => void) | undefined }) {\n  return <button type="button" class="press" onClick={onPress}>x</button>;\n}\n${box("<Press onPress={look === \"wide\" ? () => (n += 1) : undefined} />")}`,
  "a-side": `function Inner({ theme, look }: { theme: string; look: string }) {\n  let n = $state(0);\n  return <div ${both}><button type="button" class="own" onClick={() => { n += look.length; }}>{n}</button></div>;\n}\nexport function Box({ theme, look }: { theme: string; look: string }) {\n  let on = $state(true);\n  return <section><button type="button" class="on" onClick={() => (on = !on)}>x</button>{on && <Inner theme={theme} look={look} />}</section>;\n}`,
  "a-side-with-an-effect": `function Inner({ theme, look }: { theme: string; look: string }) {\n  let n = $state(0);\n  $effect(() => { document.title = look + n; });\n  return <div ${both}>${own}</div>;\n}\nexport function Box({ theme, look }: { theme: string; look: string }) {\n  let on = $state(true);\n  return <section><button type="button" class="on" onClick={() => (on = !on)}>x</button>{on && <Inner theme={theme} look={look} />}</section>;\n}`,
  "a-root-of-another": `function Inner({ theme, look }: { theme: string; look: string }) {\n  ${items}\n  return <div ${both}><button type="button" class="own" onClick={() => (items = [...items])}>x</button>${nested("look")}</div>;\n}\nexport function Box({ theme, look }: { theme: string; look: string }) {\n  let n = $state(0);\n  $client(() => { n += 1; });\n  return <Inner theme={theme} look={look} />;\n}`,
};
const names = Object.keys(cases);

const files: Readonly<Record<string, string>> = {
  ...devFiles,
  "src/shared.ts": shared,
  ...Object.fromEntries(
    names.flatMap((name) => [
      [`src/${name}.tsx`, `${imports}${cases[name]}\nexport function Host() {\n  let theme = $state("dark");\n  let look = $state("wide");\n  $client(() => { addEventListener("given", () => { theme = "light"; look = "slim"; }); addEventListener("one", () => { look = "slim"; }); });\n  return <main><Box theme={theme} look={look} /></main>;\n}\n`],
      [`src/pages/${name}.tsx`, `import { Host } from "../${name}.tsx";\nexport default function Page() {\n  return <Host />;\n}\n`],
    ]),
  ),
};

const site = `unarrived-props-${process.pid}`;
const probes = (page: Page): Promise<string[]> => page.locator("[data-probe]").evaluateAll((all) => all.map((el) => el.getAttribute("data-probe") ?? ""));
const written = (page: Page): Promise<string[]> =>
  page.evaluate(`fetch(location.href).then((answer) => answer.text()).then((text) => [...new DOMParser().parseFromString(text, "text/html").querySelectorAll("[data-probe]")].map((el) => el.getAttribute("data-probe") ?? ""))`);

async function drive(page: Page, url: string): Promise<void> {
  const problems: string[] = [];
  page.on("pageerror", ({ message }) => problems.push(message));
  for (const event of ["given", "one"]) {
    await page.goto(url);
    await expect(page.locator("main")).toHaveAttribute("data-enhanced", "");
    const first = await written(page);
    expect(first.join()).toMatch(/dark|size/);
    expect(await probes(page), "after the start").toEqual(first);
    await page.evaluate('dispatchEvent(new Event("pageshow"))');
    expect(await probes(page), "after a page that is shown again").toEqual(first);
    for (const button of await page.locator(".own").all()) await button.click();
    expect(await probes(page), "after a change of its own state").toEqual(first);
    await page.evaluate(`dispatchEvent(new Event("${event}"))`);
    const theme = event === "given" ? "light" : "dark";
    expect(await probes(page), `after "${event}"`).toEqual(first.map((text) => text.replaceAll("dark", theme).replaceAll("wide", "slim")));
    const side = page.locator(".on");
    if ((await side.count()) === 0) continue;
    const shown = await probes(page);
    await side.click();
    await side.click();
    expect(await probes(page), "after its side went and came").toEqual(shown);
  }
  expect(problems).toEqual([]);
}

test.describe("a prop that has not arrived is not written", () => {
  let server: StaticServer;
  test.beforeAll(async () => {
    const root = writeSite(site, files);
    expect((await build({ root })).diagnostics).toEqual([]);
    server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
  });
  test.afterAll(async () => {
    await server?.close();
    removeSite(site);
  });
  for (const name of names) test(`with ${name.replaceAll("-", " ")}`, ({ page }) => drive(page, `${server.url.replace(/\/$/, "")}/${name}/`));
});

test.describe("dev", () => {
  let project: DevProject;
  test.beforeAll(async () => {
    project = await openDev(writeSite(`${site}-dev`, files));
  });
  test.afterAll(async () => {
    await project?.close();
    removeSite(`${site}-dev`);
  });
  test("writes no prop that has not arrived either", async ({ page }) => {
    test.slow();
    for (const name of names) await test.step(name, () => drive(page, new URL(`/${name}/`, project.url).href));
  });
});
