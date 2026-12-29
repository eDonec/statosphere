import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const idleTimeout = 600;
const component = (name: string): string =>
  `export function ${name}() {\n  let n = $state(0);\n  return <div class="${name.toLowerCase()}"><button onClick={() => (n += 1)}>{n}</button></div>;\n}\n`;
const names = ["Now", "Seen", "Idle", "Touch", "Wide"] as const;

const files: Readonly<Record<string, string>> = {
  ...devFiles,
  "stato.config.ts": `export default { site: "https://example.com", load: { visibleMargin: "100px", idleTimeout: ${idleTimeout} } };\n`,
  ...Object.fromEntries(names.map((name) => [`src/components/${name.toLowerCase()}.tsx`, component(name)])),
  "src/components/count.client.ts": [
    "export default (root: HTMLElement, props?: { label: string; list: number[] }) => {",
    '  root.dataset.times = String(Number(root.dataset.times ?? "0") + 1);',
    "  root.dataset.at = String(performance.now());",
    "  root.title = JSON.stringify(props) ?? \"none\";",
    "};",
    "",
  ].join("\n"),
  "src/pages/index.tsx": [
    ...names.map((name) => `import { ${name} } from "../components/${name.toLowerCase()}.tsx";`),
    'import count from "../components/count.client.ts";',
    'type Given = JSX.IntrinsicElements["p"];',
    "function Part({ render }: { render: (props: Given) => JSX.Element }) {",
    '  return <>{render({ id: "spread", use: count.with({ label: "s", list: [3] }) })}</>;',
    "}",
    "export default function Home() {",
    "  return (",
    '    <main style="padding-top: 200px">',
    "      <Now />",
    '      <Idle load="idle" />',
    '      <Touch load="interact" />',
    '      <Wide load={{ media: "(max-width: 600px)" }} />',
    '      <p id="plain" use={count}>plain</p>',
    '      <p id="props" use={count.with({ label: "a \\"b\\" & <c>", list: [1, 2] })}>props</p>',
    '      <Part render={(props) => <p {...props}>rendered</p>} />',
    '      <p id="idle" use={count} load="idle">idle</p>',
    '      <p id="interact" use={count} load="interact"><button>interact</button></p>',
    '      <p id="media" use={count} load={{ media: "(max-width: 600px)" }}>media</p>',
    '      <div style="height: 4000px" />',
    '      <Seen load="visible" />',
    '      <p id="visible" use={count} load="visible">visible</p>',
    '      <div style="height: 2000px" />',
    "    </main>",
    "  );",
    "}",
    "",
  ].join("\n"),
};

let site = "";
let server: StaticServer;
let fetched: string[] = [];
let problems: string[] = [];

test.beforeAll(async ({ browserName }, info) => {
  site = `entry-${browserName}-${info.workerIndex}`;
  const root = writeSite(site, files);
  const { diagnostics, ok } = await build({ root });
  expect(diagnostics).toEqual([]);
  expect(ok).toBe(true);
  server = await startStaticServer({ root: join(root, "dist"), port: 0, level: 1 });
});

test.afterAll(async () => {
  await server.close();
  removeSite(site);
});

async function open(page: Page, idle: "held" | "missing" | "native" | "busy"): Promise<void> {
  fetched = [];
  problems = [];
  page.on("request", (request) => fetched.push(new URL(request.url()).pathname));
  page.on("pageerror", (error) => problems.push(error.message));
  const scripts = {
    held: "globalThis.held = []; globalThis.requestIdleCallback = (run) => globalThis.held.push(run);",
    missing: "globalThis.requestIdleCallback = undefined;",
    native: "",
    busy: "globalThis.requestIdleCallback = (run, options) => options?.timeout > 0 && setTimeout(run, options.timeout);",
  };
  await page.addInitScript(scripts[idle]);
  await page.goto(server.url);
  await expect(page.locator(".now")).toHaveAttribute("data-enhanced", "");
}

const isFetched = (name: string): boolean => fetched.some((path) => path.startsWith(`/_stato/${name}-`));
const enhanced = (page: Page, selector: string): Promise<boolean> => page.locator(selector).evaluate((root) => root.hasAttribute("data-enhanced"));

async function works(page: Page, selector: string): Promise<void> {
  await expect(page.locator(selector)).toHaveAttribute("data-enhanced", "");
  await page.locator(`${selector} button`).click();
  await expect(page.locator(`${selector} button`)).toHaveText("1");
}

test.afterEach(() => expect(problems).toEqual([]));

test("an eager root attaches at once and no lazy root does", async ({ page }) => {
  await open(page, "held");
  await works(page, ".now");
  await page.waitForTimeout(100);
  for (const name of ["seen", "idle", "touch", "wide"]) {
    expect(isFetched(name), name).toBe(false);
    expect(await enhanced(page, `.${name}`), name).toBe(false);
  }
  for (const id of ["idle", "interact", "media", "visible"]) expect(await enhanced(page, `#${id}`), id).toBe(false);
});

test("a visible root attaches when it comes within the margin, and not before", async ({ page }) => {
  await open(page, "held");
  const below = (gap: number): Promise<unknown> =>
    page.evaluate(`scrollBy({ top: document.querySelector(".seen").getBoundingClientRect().top - innerHeight - ${gap}, behavior: "instant" })`);
  await below(300);
  await page.waitForTimeout(200);
  expect(isFetched("seen")).toBe(false);
  await below(50);
  await expect(page.locator(".seen")).toHaveAttribute("data-enhanced", "");
  await works(page, ".seen");
  await below(3000);
  await page.waitForTimeout(100);
  await below(-200);
  await page.waitForTimeout(100);
  await expect(page.locator("#visible")).toHaveAttribute("data-times", "1");
});

test("an idle root attaches in the idle callback", async ({ page }) => {
  await open(page, "held");
  await page.waitForTimeout(idleTimeout + 100);
  expect(isFetched("idle")).toBe(false);
  await page.evaluate("globalThis.held.forEach((run) => run())");
  await works(page, ".idle");
  await expect(page.locator("#idle")).toHaveAttribute("data-times", "1");
});

test("an idle root attaches with the browser's own scheduling", async ({ page }) => {
  await open(page, "native");
  await works(page, ".idle");
});

test("an idle root attaches after the timeout in a browser that is never idle", async ({ page }) => {
  await open(page, "busy");
  await works(page, ".idle");
});

test("an idle root attaches after the timeout where there is no idle callback", async ({ page }) => {
  await open(page, "missing");
  await works(page, ".idle");
  expect(Number(await page.locator("#idle").getAttribute("data-at"))).toBeGreaterThanOrEqual(idleTimeout);
});

test("an interact root attaches on pointerenter, once, whatever event follows", async ({ page }) => {
  await open(page, "held");
  await page.locator("#interact").hover();
  await expect(page.locator("#interact")).toHaveAttribute("data-times", "1");
  expect(isFetched("touch")).toBe(false);
  await page.locator("#interact button").focus();
  await page.mouse.move(0, 0);
  await page.locator("#interact").hover();
  await page.waitForTimeout(100);
  await expect(page.locator("#interact")).toHaveAttribute("data-times", "1");
});

test("an interact root attaches on focusin, and on touchstart", async ({ page }) => {
  await open(page, "held");
  await page.locator(".touch button").focus();
  await works(page, ".touch");
  await page.locator("#interact").evaluate((root) => {
    for (let index = 0; index < 2; index += 1) root.dispatchEvent(new Event("touchstart"));
    root.dispatchEvent(new Event("pointerenter"));
  });
  await expect(page.locator("#interact")).toHaveAttribute("data-times", "1");
  await page.waitForTimeout(100);
  await expect(page.locator("#interact")).toHaveAttribute("data-times", "1");
});

test("a media root attaches when its query first matches, and once", async ({ page }) => {
  await open(page, "held");
  await page.setViewportSize({ width: 500, height: 700 });
  await works(page, ".wide");
  await page.setViewportSize({ width: 900, height: 700 });
  await page.waitForTimeout(50);
  await page.setViewportSize({ width: 500, height: 700 });
  await page.waitForTimeout(100);
  await expect(page.locator("#media")).toHaveAttribute("data-times", "1");
});

test("a media root whose query matches at load attaches at once", async ({ page }) => {
  await page.setViewportSize({ width: 500, height: 700 });
  await open(page, "held");
  await works(page, ".wide");
});

test("a behaviour receives the props given to with, and none without it", async ({ page }) => {
  await open(page, "held");
  await expect(page.locator("#plain")).toHaveAttribute("title", "none");
  await expect(page.locator("#props")).toHaveAttribute("title", '{"label":"a \\"b\\" & <c>","list":[1,2]}');
  await expect(page.locator("#spread")).toHaveAttribute("title", '{"label":"s","list":[3]}');
  await expect(page.locator("#plain")).toHaveAttribute("data-times", "1");
});
