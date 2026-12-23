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
  for (const extra of root.querySelectorAll('script[type="module"], link[rel="modulepreload"], meta[http-equiv="Content-Security-Policy"], stato-overlay')) extra.remove();
  const names = ["data-c", "data-r", "data-t", "data-x", "data-o"];
  const normalise = (tree) => {
    for (const element of tree.querySelectorAll("[data-c], [data-r], [data-t], [data-x], [data-o]")) {
      for (const name of names) {
        const value = element.getAttribute(name);
        if (value !== null) element.setAttribute(name, value.replace(/^\\w+_([a-z]+)\\.?/, "$1"));
      }
    }
    for (const island of tree.querySelectorAll("script[data-d]")) island.textContent = JSON.stringify(JSON.parse(island.textContent));
    for (const template of tree.querySelectorAll("template")) normalise(template.content);
  };
  normalise(root);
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
      for (const root of ["#interact figure", "#interact .carousel", "#interact form"]) await page.locator(root).hover();
      for (const root of ["#visible figure", "#visible .carousel", "#visible form"]) await page.locator(root).scrollIntoViewIfNeeded();
    },
    act: [
      async (page) => page.getByRole("button", { name: "Pause the eager video" }).click(),
      async (page) => page.getByRole("button", { name: "Pause the visible video" }).dblclick(),
      async (page) => page.locator("#wide .next").click(),
      ...["#eager", "#visible"].flatMap((section) => [
        async (page: Page) => {
          await page.locator(`${section} input`).press("Enter");
          await expect(page.locator(`${section} form > p.error`)).toHaveText('"" is not an email address');
        },
        async (page: Page) => {
          await page.locator(`${section} input`).fill("ada@example.com");
          await page.locator(`${section} input`).press("Enter");
          await expect(page.locator(`${section} p.error`)).toHaveCount(0);
        },
      ]),
    ],
  },
  {
    path: "/people/",
    act: [
      async (page) => page.getByRole("button", { name: "Next" }).click(),
      async (page) => page.getByRole("button", { name: "joined" }).dblclick(),
      async (page) => page.getByRole("searchbox").fill("an"),
      async (page) => page.getByRole("searchbox").fill(""),
    ],
  },
  {
    path: "/shop/",
    act: [
      async (page) => page.getByRole("button", { name: "Pin" }).last().click(),
      async (page) => {
        await page.getByRole("button", { name: "Refresh" }).click();
        await expect(page.locator("#basket")).toHaveCount(1);
        await expect(page.locator(".products")).toHaveAttribute("aria-busy", "false");
      },
      async (page) => page.getByRole("button", { name: "price" }).click(),
      async (page) => page.getByRole("button", { name: "Pin" }).first().click(),
    ],
  },
  {
    path: "/configure/",
    act: [
      async (page) => page.getByRole("button", { name: "Dark theme" }).click(),
      async (page) => page.getByRole("button", { name: "l", exact: true }).click(),
      async (page) => void (await page.getByRole("combobox").selectOption("red")),
      async (page) => page.getByRole("button", { name: "Add to cart" }).dblclick(),
      async (page) => page.getByRole("button", { name: "Reset" }).click(),
      async (page) => page.getByRole("button", { name: "Add", exact: true }).dblclick(),
    ],
  },
  {
    path: "/cart/",
    act: [
      async (page) => page.getByRole("button", { name: "Remove" }).click(),
      async (page) => page.getByRole("button", { name: "Dark theme" }).click(),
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
