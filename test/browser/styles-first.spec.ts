import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const files = {
  ...devFiles,
  "src/box.css": ".box { display: flex; }",
  "src/pages/box.tsx": `import "../box.css";
function Box() {
  const root = $ref<HTMLDivElement>();
  $effect(() => {
    root.dataset.display = getComputedStyle(root).display;
  });
  return <div id="box" ref={root} class="box">box</div>;
}
export default () => <main><Box /></main>;
`,
  "public/own.css": ".own { display: grid; }",
  "src/pages/own.tsx": `import { Head } from "statosphere";
function Own() {
  const root = $ref<HTMLDivElement>();
  $effect(() => {
    root.dataset.display = getComputedStyle(root).display;
  });
  return <div id="own" ref={root} class="own">own</div>;
}
export default () => <main><Head><link rel="stylesheet" href="/own.css" /></Head><Own /></main>;
`,
};

let site = "";
let server: StaticServer;
let dev: DevProject;

test.beforeAll(async ({ browserName }, info) => {
  site = `styles-first-${browserName}-${info.workerIndex}`;
  const root = writeSite(site, files);
  expect((await build({ root })).diagnostics).toEqual([]);
  server = await startStaticServer({ root: join(root, "dist"), port: 0, level: 1 });
  dev = await openDev(root);
});
test.afterAll(async () => {
  await server.close();
  await dev.close();
  removeSite(site);
});

async function openLate(page: Page, url: string, path: string, sheet: "late" | "missing" = "late"): Promise<void> {
  await page.route(/\.css(\?|$)/, async (route) => {
    await new Promise((done) => setTimeout(done, 400));
    await (sheet === "late" ? route.continue() : route.fulfill({ status: 404, body: "" }));
  });
  await page.goto(new URL(path, url).href);
}

for (const [name, urlOf] of [["build", () => server.url], ["dev", () => dev.server.url]] as const) {
  test(`${name}: a component starts when the stylesheets of the page have arrived`, async ({ page }) => {
    await openLate(page, urlOf(), "/box/");
    await expect(page.locator("#box")).toHaveAttribute("data-display", "flex");
  });

  test(`${name}: a component starts when a stylesheet that the author links has arrived`, async ({ page }) => {
    await openLate(page, urlOf(), "/own/");
    await expect(page.locator("#own")).toHaveAttribute("data-display", "grid");
  });

  test(`${name}: a component starts when a stylesheet cannot be loaded`, async ({ page }) => {
    await openLate(page, urlOf(), "/box/", "missing");
    await expect(page.locator("#box")).toHaveAttribute("data-display", "block");
  });

  test(`${name}: what waits for the stylesheets leaves no element behind`, async ({ page }) => {
    await page.goto(new URL("/box/", urlOf()).href);
    await expect(page.locator("#box")).toHaveAttribute("data-display", "flex");
    await expect(page.locator("body script")).toHaveCount(0);
  });
}

test('build with scripts: "inline": a component starts when a stylesheet that the layout links has arrived', async ({ page, browserName }, info) => {
  const name = `styles-inline-${browserName}-${info.workerIndex}`;
  const layout = String(devFiles["src/pages/_layout.tsx"]).replace("</head>", '<link rel="stylesheet" href="/own.css" /></head>');
  const linked = files["src/pages/own.tsx"].replace('<Head><link rel="stylesheet" href="/own.css" /></Head>', "").replace('import { Head } from "statosphere";\n', "");
  const root = writeSite(name, { ...files, "src/pages/_layout.tsx": layout, "src/pages/linked.tsx": linked });
  writeFileSync(join(root, "stato.config.ts"), 'export default { site: "https://example.com", scripts: "inline" };');
  expect((await build({ root })).diagnostics).toEqual([]);
  const one = await startStaticServer({ root: join(root, "dist"), port: 0, level: 1 });
  await openLate(page, one.url, "/linked/");
  await expect(page.locator("#own")).toHaveAttribute("data-display", "grid");
  await expect(page.locator("body script")).toHaveCount(0);
  await one.close();
  removeSite(name);
});
