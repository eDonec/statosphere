import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { copySite, removeSite, repoRoot } from "../helpers/site.ts";
import { hostUrl, missingMessage, referenceHosts } from "./hosts.ts";

interface Trigger {
  section: string;
  when: string;
  fire(page: Page, root: Locator): Promise<unknown>;
}

const kinds = [
  { kind: "AmbientVideo", root: "figure", chunk: "ambient_video" },
  { kind: "the carousel", root: ".carousel", chunk: "carousel_client" },
  { kind: "Signup", root: "form", chunk: "signup" },
] as const;

const triggers: readonly Trigger[] = [
  { section: "visible", when: "it scrolls into view", fire: (_, root) => root.scrollIntoViewIfNeeded() },
  { section: "idle", when: "the browser is idle", fire: (page) => page.evaluate("held.splice(0).forEach((run) => run())") },
  { section: "interact", when: "the pointer enters it", fire: (_, root) => root.hover() },
  { section: "interact", when: "the focus enters it", fire: (_, root) => root.locator("input, button:visible, ul").first().focus() },
  { section: "wide", when: "the window grows to match", fire: (page) => page.setViewportSize({ width: 900, height: 700 }) },
];

const interval = 6000;

const spies = `
globalThis.held = [];
globalThis.requestIdleCallback = (run) => held.push(run);
globalThis.calls = [];
for (const name of ["play", "pause"]) {
  HTMLMediaElement.prototype[name] = function () {
    calls.push(this.closest("section").id + " " + name);
    if (name === "play") return Promise.resolve();
  };
}
globalThis.ticks = [];
const schedule = globalThis.setInterval;
globalThis.setInterval = (run, delay, ...rest) => delay === ${interval} ? ticks.push(run) : schedule(run, delay, ...rest);
`;

let requested: string[] = [];
let problems: string[] = [];

function watch(page: Page): void {
  requested = [];
  problems = [];
  page.on("request", (request) => requested.push(new URL(request.url()).pathname));
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(message.text());
  });
}

async function open(page: Page, url: string): Promise<void> {
  watch(page);
  await page.addInitScript(spies);
  await page.setViewportSize({ width: 500, height: 700 });
  await page.goto(url);
}

const requestsOf = (chunk: string): number => requested.filter((path) => path.startsWith(`/_stato/${chunk}-`)).length;
const enhanced = (page: Page): Promise<string[]> =>
  page.locator("[data-enhanced]").evaluateAll((roots) => roots.map((root) => root.closest("section")?.id ?? ""));

async function wake(page: Page, section: string, root: Locator): Promise<void> {
  await triggers.find((trigger) => trigger.section === section)?.fire(page, root);
  await expect(root).toHaveAttribute("data-enhanced", "");
}

for (const host of referenceHosts) {
  const url = (): string => new URL("/media/", hostUrl(host)).href;

  test.describe(`${host.name}, with script`, () => {
    test.skip(() => hostUrl(host) === undefined, missingMessage(host));
    test.afterEach(() => expect(problems).toEqual([]));

    test("the eager roots attach at once, from chunks requested once with no preload, and no other root does", async ({ page }) => {
      await open(page, url());
      for (const { root } of kinds) await expect(page.locator(`#eager ${root}`)).toHaveAttribute("data-enhanced", "");
      expect(await enhanced(page)).toEqual(["eager", "eager", "eager"]);
      for (const { chunk } of kinds) expect(requestsOf(chunk), chunk).toBe(1);
      await expect(page.locator("link[rel=modulepreload]")).toHaveCount(0);
    });

    for (const { kind, root } of kinds) {
      for (const { section, when, fire } of triggers) {
        test(`${kind} in #${section} attaches when ${when}, and not before`, async ({ page }) => {
          await open(page, url());
          await expect(page.locator(`#eager ${root}`)).toHaveAttribute("data-enhanced", "");
          const target = page.locator(`#${section} ${root}`);
          await expect(target).not.toHaveAttribute("data-enhanced");
          await fire(page, target);
          await expect(target).toHaveAttribute("data-enhanced", "");
        });
      }
    }

    for (const section of ["eager", "visible", "idle", "interact", "wide"]) {
      test(`AmbientVideo in #${section} plays in view, pauses out of view and follows its button`, async ({ page }) => {
        await open(page, url());
        const root = page.locator(`#${section} figure`);
        const button = root.getByRole("button");
        const last = (): Promise<unknown> => page.evaluate(`calls.findLast((call) => call.startsWith("${section} "))`);
        await wake(page, section, root);
        await root.scrollIntoViewIfNeeded();
        await expect.poll(last).toBe(`${section} play`);
        await page.locator(section === "visible" ? "h1" : "#visible .carousel").scrollIntoViewIfNeeded();
        await expect.poll(last).toBe(`${section} pause`);
        await root.scrollIntoViewIfNeeded();
        await expect.poll(last).toBe(`${section} play`);
        await expect(button).toHaveAttribute("aria-pressed", "false");
        await button.click();
        await expect(button).toHaveAttribute("aria-pressed", "true");
        expect(await last()).toBe(`${section} pause`);
        await button.click();
        await expect(button).toHaveAttribute("aria-pressed", "false");
        expect(await last()).toBe(`${section} play`);
      });

      test(`the carousel in #${section} moves with its buttons and its interval`, async ({ page }) => {
        await open(page, url());
        const root = page.locator(`#${section} .carousel`);
        const slide = (): Promise<unknown> =>
          page.evaluate(`(() => { const list = document.querySelector("#${section} ul"); return list.scrollLeft / list.clientWidth; })()`);
        await expect(page.locator("#eager .carousel")).toHaveAttribute("data-enhanced", "");
        if (section !== "eager") await page.evaluate("ticks.length = 0");
        await wake(page, section, root);
        const tick = (): Promise<unknown> => page.evaluate("ticks.at(-1)()");
        expect(await page.evaluate("ticks.length")).toBe(1);
        await page.mouse.move(0, 0);
        await tick();
        await expect.poll(slide).toBe(1);
        await root.getByRole("button", { name: "Next" }).click();
        await expect.poll(slide).toBe(2);
        await tick();
        expect(await slide()).toBe(2);
        await root.getByRole("button", { name: "Next" }).click();
        await expect.poll(slide).toBe(0);
        await root.getByRole("button", { name: "Previous" }).click();
        await expect.poll(slide).toBe(2);
        await root.getByRole("button", { name: "Previous" }).click();
        await expect.poll(slide).toBe(1);
      });

      test(`Signup in #${section} moves its error in and out, and the input keeps its value and focus`, async ({ page }) => {
        await open(page, url());
        const root = page.locator(`#${section} form`);
        const input = root.locator("input");
        const error = page.locator("p.error");
        await expect(page.locator("#eager form")).toHaveAttribute("data-enhanced", "");
        await expect(error).toHaveCount(0);
        await wake(page, section, root);
        await expect(error).toHaveCount(0);
        await input.press("Enter");
        await expect(root.getByRole("alert")).toHaveText('"" is not an email address');
        await expect(input).toBeFocused();
        await root.evaluate((form) => form.setAttribute("novalidate", ""));
        const submitted = [
          { address: "ada", message: '"ada" is not an email address' },
          { address: "ada@example.com", message: undefined },
          { address: "example.com", message: '"example.com" is not an email address' },
          { address: "ada@example.com", message: undefined },
        ];
        for (const { address, message } of submitted) {
          await input.fill(address);
          await input.press("Enter");
          await expect(root.getByRole("alert")).toHaveText(message === undefined ? [] : [message]);
          await expect(error).toHaveCount(message === undefined ? 0 : 1);
          await expect(input).toHaveValue(address);
          await expect(input).toBeFocused();
        }
        expect(new URL(page.url()).search).toBe("");
      });
    }

    test("the first focus of the input in #interact attaches Signup, and what is typed right after lands in it", async ({ page }) => {
      await open(page, url());
      const root = page.locator("#interact form");
      const input = root.locator("input");
      await expect(page.locator("#eager form")).toHaveAttribute("data-enhanced", "");
      await expect(root).not.toHaveAttribute("data-enhanced");
      await input.focus();
      await page.keyboard.type("ada@example.com");
      await expect(root).toHaveAttribute("data-enhanced", "");
      await expect(input).toHaveValue("ada@example.com");
      await expect(input).toBeFocused();
      await input.fill("");
      await input.press("Enter");
      await expect(root.getByRole("alert")).toHaveText('"" is not an email address');
      await expect(input).toBeFocused();
    });
  });

  test.describe(`${host.name}, without script`, () => {
    test.use({ javaScriptEnabled: false });
    test.skip(() => hostUrl(host) === undefined, missingMessage(host));

    test("the page is readable, every video has its poster and nothing is enhanced", async ({ page }) => {
      watch(page);
      const response = await page.goto(url());
      expect(response?.status()).toBe(200);
      await expect(page.locator("h2")).toHaveText(["Eager", "Idle", "Interact", "Media query", "Visible"]);
      const videos = page.locator("video");
      await expect(videos).toHaveCount(5);
      for (const video of await videos.all()) {
        await expect(video).toBeVisible();
        await expect(video).toHaveAttribute("poster", /^\/_stato\/clip-[A-Z0-9]{8}\.png$/);
        await expect(video).toHaveAttribute("src", /^\/_stato\/clip-[A-Z0-9]{8}\.webm$/);
      }
      await expect(page.locator(".carousel li")).toHaveCount(15);
      for (const slide of await page.locator(".carousel li").all()) {
        await slide.scrollIntoViewIfNeeded();
        await expect(slide).toBeInViewport({ ratio: 0.9 });
      }
      await expect(page.locator("main button:visible")).toHaveText(Array(5).fill("Sign up"));
      await expect(page.locator("form input:visible")).toHaveCount(5);
      await expect(page.locator("form > template[data-t]")).toHaveCount(5);
      await expect(page.locator("p.error")).toHaveCount(0);
      await expect(page.getByText("is not an email address")).toHaveCount(0);
      await expect(page.locator("[data-enhanced]")).toHaveCount(0);
      expect(requested.filter((path) => path.endsWith(".js"))).toEqual([]);
      expect(problems).toEqual([]);
    });

    test("the form submits to the page it is on", async ({ page }) => {
      watch(page);
      await page.goto(url());
      const input = page.locator("#eager form input");
      await input.fill("ada@example.com");
      const [response] = await Promise.all([page.waitForResponse((response) => response.request().isNavigationRequest()), input.press("Enter")]);
      expect(response.status()).toBe(200);
      expect(response.request().method()).toBe("GET");
      expect(new URL(response.url()).pathname).toBe("/media/");
      await expect(page.locator("h1")).toHaveText("Load strategies");
      expect(problems).toEqual([]);
    });
  });
}

test.describe("the media page without its eager section", () => {
  let site = "";
  let server: StaticServer;

  test.beforeAll(async ({ browserName }, info) => {
    site = `media-${browserName}-${info.workerIndex}`;
    const root = copySite(site, join(repoRoot, "examples", "site"), ["node_modules", "dist"]);
    const file = join(root, "src", "pages", "media.tsx");
    const text = readFileSync(file, "utf8");
    expect(text).toContain("<EagerMedia />");
    writeFileSync(file, text.replace("<EagerMedia />", ""));
    const { diagnostics } = await build({ root });
    expect(diagnostics).toEqual([]);
    server = await startStaticServer({ root: join(root, "dist"), port: 0, level: 1 });
  });

  test.afterAll(async () => {
    await server.close();
    removeSite(site);
  });

  for (const { kind, root, chunk } of kinds) {
    for (const { section, when, fire } of triggers) {
      test(`the chunk of ${kind} in #${section} is requested when ${when}, and not before`, async ({ page }) => {
        await open(page, new URL("/media/", server.url).href);
        await page.waitForLoadState("networkidle");
        expect(requested.filter((path) => path.endsWith(".js"))).toEqual([]);
        await expect(page.locator("link[rel=modulepreload]")).toHaveCount(0);
        const target = page.locator(`#${section} ${root}`);
        await fire(page, target);
        await expect(target).toHaveAttribute("data-enhanced", "");
        expect(requestsOf(chunk)).toBe(1);
        expect(problems).toEqual([]);
      });
    }
  }

  test("what is typed in the input in #interact while the chunk of Signup is on its way stays in it", async ({ page }) => {
    let release = (): void => {};
    const released = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/_stato/signup-*.js", async (route) => {
      await released;
      await route.continue();
    });
    await open(page, new URL("/media/", server.url).href);
    const root = page.locator("#interact form");
    const input = root.locator("input");
    const asked = page.waitForRequest("**/_stato/signup-*.js");
    await input.focus();
    await asked;
    await page.keyboard.type("ada@");
    await expect(root).not.toHaveAttribute("data-enhanced");
    release();
    await expect(root).toHaveAttribute("data-enhanced", "");
    await page.keyboard.type("example.com");
    await expect(input).toHaveValue("ada@example.com");
    await expect(input).toBeFocused();
    expect(problems).toEqual([]);
  });
});
