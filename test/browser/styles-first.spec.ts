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

async function openBox(page: Page, url: string, sheet: "late" | "missing"): Promise<void> {
  await page.route(/\.css(\?|$)/, async (route) => {
    await new Promise((done) => setTimeout(done, 400));
    await (sheet === "late" ? route.continue() : route.fulfill({ status: 404, body: "" }));
  });
  await page.goto(new URL("/box/", url).href);
}

for (const [name, urlOf] of [["build", () => server.url], ["dev", () => dev.server.url]] as const) {
  test(`${name}: a component starts when the stylesheets of the page have arrived`, async ({ page }) => {
    await openBox(page, urlOf(), "late");
    await expect(page.locator("#box")).toHaveAttribute("data-display", "flex");
  });

  test(`${name}: a component starts when a stylesheet cannot be loaded`, async ({ page }) => {
    await openBox(page, urlOf(), "missing");
    await expect(page.locator("#box")).toHaveAttribute("data-display", "block");
  });

  test(`${name}: what waits for the stylesheets leaves no element behind`, async ({ page }) => {
    await page.goto(new URL("/box/", urlOf()).href);
    await expect(page.locator("#box")).toHaveAttribute("data-display", "flex");
    await expect(page.locator("body script")).toHaveCount(0);
  });
}
