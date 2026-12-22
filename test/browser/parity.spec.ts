import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { copySite, removeSite, repoRoot } from "../helpers/site.ts";
import { hostUrl, previewHost } from "./hosts.ts";

let project: DevProject;
let site = "";

test.beforeAll(async ({ browserName }, info) => {
  site = `parity-${browserName}-${info.workerIndex}`;
  project = await openDev(copySite(site, join(repoRoot, "examples", "site"), ["node_modules", "dist"]));
});

test.afterAll(async () => {
  await project.close();
  removeSite(site);
});

const snapshot = `(() => {
  const root = document.documentElement.cloneNode(true);
  for (const extra of root.querySelectorAll('script[type="module"], link[rel="modulepreload"], stato-overlay')) extra.remove();
  for (const element of root.querySelectorAll("[data-c], [data-r]")) {
    for (const name of ["data-c", "data-r"]) {
      const value = element.getAttribute(name);
      if (value !== null) element.setAttribute(name, value.replace(/^\\w+_([a-z]+)\\.?/, "$1"));
    }
  }
  return root.outerHTML;
})()`;

const steps: readonly { path: string; wake?: (page: Page) => Promise<void>; act: readonly ((page: Page) => Promise<void>)[] }[] = [
  {
    path: "/",
    act: [
      async (page) => page.getByRole("button", { name: "Increase" }).click(),
      async (page) => page.getByRole("button", { name: "Decrease" }).dblclick(),
      async (page) => page.getByRole("tab").nth(1).click(),
      async (page) => page.getByRole("tab").nth(2).click(),
    ],
  },
  { path: "/about/", act: [] },
  {
    path: "/media/",
    wake: async (page) => {
      for (const root of ["#interact figure", "#interact .carousel"]) await page.locator(root).hover();
      for (const root of ["#visible figure", "#visible .carousel"]) await page.locator(root).scrollIntoViewIfNeeded();
    },
    act: [
      async (page) => page.getByRole("button", { name: "Pause the eager video" }).click(),
      async (page) => page.getByRole("button", { name: "Pause the visible video" }).dblclick(),
      async (page) => page.locator("#wide .next").click(),
    ],
  },
  { path: "/blog/second-post/", act: [] },
  { path: "/404.html", act: [] },
];

test("the example site has the same document in dev and in a build, at load and after every interaction", async ({ context }) => {
  const built = await context.newPage();
  const dev = await context.newPage();
  for (const { path, wake, act } of steps) {
    await built.goto(new URL(path, hostUrl(previewHost)).href);
    await dev.goto(new URL(path, project.url).href);
    for (const page of [built, dev]) {
      await wake?.(page);
      const roots = await page.locator("[data-c]").count();
      await expect(page.locator("[data-c][data-enhanced]")).toHaveCount(roots);
    }
    expect(await dev.evaluate(snapshot), path).toBe(await built.evaluate(snapshot));
    for (const [index, step] of act.entries()) {
      await step(built);
      await step(dev);
      expect(await dev.evaluate(snapshot), `${path} after step ${index + 1}`).toBe(await built.evaluate(snapshot));
    }
  }
});
