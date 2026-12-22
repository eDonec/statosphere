import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";

interface Harness {
  log: string[];
  late: (() => void) | undefined;
  dispatchEvent(event: unknown): boolean;
}

const fixture = (name: string, file: string): string => readFileSync(join(import.meta.dirname, "..", "..", "fixtures", name, file), "utf8");

async function attach(
  page: Page,
  name: string,
  components: Readonly<Record<string, string>>,
  waitUntil: "load" | "domcontentloaded" = "load",
): Promise<string[]> {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setContent(`<!doctype html><title>${name}</title><body>${fixture(name, "page.html")}</body>`, { waitUntil });
  const { transform } = await import("esbuild");
  const source = fixture(name, "client.ts").replace(/^import .*$/m, "").replaceAll("export function", "function");
  const { code } = await transform(source, { loader: "ts" });
  await page.evaluate(
    ({ code, components }) => {
      const scope = globalThis as unknown as Harness & { document: { querySelector(s: string): unknown } };
      scope.log = [];
      const names = Object.values(components).map((component) => `$${component}`);
      const attached = new Function(
        "report",
        "fetch",
        `${code}\nreturn [${names.join(", ")}];`,
      )((line: string) => void scope.log.push(line), () => new Promise<void>((resolve) => { scope.late = resolve; })) as ((root: unknown) => void)[];
      Object.keys(components).forEach((selector, index) => {
        attached[index]?.(scope.document.querySelector(selector));
      });
    },
    { code, components },
  );
  return errors;
}

const logOf = (page: Page): Promise<string[]> => page.evaluate(() => (globalThis as unknown as Harness).log.splice(0));

test.describe("effects", () => {
  let errors: string[];
  test.beforeEach(async ({ page }) => {
    errors = await attach(page, "effect", { ".clock": "Clock", ".focus": "Focus" });
  });
  const press = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).click();

  test("effects first run once, in source order, and a cleanup runs before the next run of its effect only", async ({ page }) => {
    expect(await logOf(page)).toEqual(["run 0 of 5", "idle"]);
    await press(page, "Add");
    await expect(page.locator(".n")).toHaveText("1");
    expect(await logOf(page)).toEqual(["clean run 0 of 5", "run 2 of 5"]);
  });

  test("an effect that assigns the state it reads settles, and an equal value runs no effect", async ({ page }) => {
    await logOf(page);
    await press(page, "Nine");
    await expect(page.locator(".n")).toHaveText("5");
    expect(await logOf(page)).toEqual(["clean run 0 of 5", "run 18 of 5", "clean run 18 of 5", "run 10 of 5"]);
    await page.evaluate(() => (globalThis as unknown as Harness).dispatchEvent(new Event("measure")));
    expect(await logOf(page)).toEqual([]);
  });

  test("each return of a nested callback flushes", async ({ page }) => {
    await logOf(page);
    await press(page, "Each");
    await expect(page.locator(".n")).toHaveText("3");
    expect(await logOf(page)).toEqual(["clean run 0 of 5", "run 2 of 5", "clean run 2 of 5", "run 6 of 5"]);
  });

  test("a run that throws flushes what it assigned, and the error goes on", async ({ page }) => {
    await press(page, "Throw");
    await expect(page.locator(".n")).toHaveText("1");
    await expect.poll(() => errors.length).toBe(1);
    expect(errors[0]).toMatch(/0$/);
  });

  test("an async run flushes before its `await` and again when it settles", async ({ page }) => {
    await press(page, "Load");
    await expect(page.locator(".status")).toHaveText("busy");
    await page.evaluate(() => (globalThis as unknown as Harness).late?.());
    await expect(page.locator(".status")).toHaveText("done");
    await press(page, "Get");
    await expect(page.locator(".status")).toHaveText("got");
  });

  test("a client function passed to `addEventListener` flushes, and `removeEventListener` finds it", async ({ page }) => {
    const measure = () => page.evaluate(() => void (globalThis as unknown as Harness).dispatchEvent(new Event("measure")));
    await measure();
    await expect(page.locator(".width")).toHaveText("7");
    await press(page, "Stop");
    await measure();
    await expect(page.locator(".width")).toHaveText("7");
  });

  test("a handler an effect sets off does not re-enter the flush, and its state still reaches the page", async ({ page }) => {
    await press(page, "Open");
    await expect(page.getByLabel("Field")).toBeFocused();
    await expect(page.locator(".focus output")).toHaveText("1");
    expect(errors).toEqual([]);
  });
});

test("refs are the elements the build marked, in document order, and `null` for one it did not render", async ({ page }) => {
  const errors = await attach(page, "refs", { ".fields": "Fields" });
  const logged = page.waitForEvent("console");
  await page.getByRole("button", { name: "Focus" }).click();
  await expect(page.getByLabel("Name")).toBeFocused();
  await page.getByRole("button", { name: "Count" }).click();
  await expect(page.locator("output")).toHaveText("4");
  await page.getByRole("button", { name: "Join" }).click();
  await expect(page.locator(".fields")).toHaveAttribute("title", "a b one two");
  expect(await (await logged).args()[0]?.jsonValue()).toEqual({ note: null });
  expect(errors).toEqual([]);
});

test.describe("events that already fired", () => {
  const pixel = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  const origin = "http://images.test/";
  const picture = { ".picture": "Picture" };

  async function serve(page: Page, photo: () => Promise<{ status?: number; body?: Buffer }>): Promise<void> {
    await page.route(`${origin}**`, async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === "/") return route.fulfill({ contentType: "text/html", body: "<!doctype html><title>x</title>" });
      return route.fulfill({ contentType: "image/png", ...(path === "/photo.png" ? await photo() : { body: pixel }) });
    });
    await page.goto(origin);
  }

  test("an image that had loaded gets its handler called once, and the effects first run after it", async ({ page }) => {
    await serve(page, async () => ({ body: pixel }));
    const errors = await attach(page, "events", { ...picture, ".thumbs": "Thumbs" });
    await expect(page.locator(".picture output")).toHaveText("loaded");
    await expect(page.locator(".thumbs output")).toHaveText("2");
    expect(await logOf(page)).toEqual(["load true photo", "effect loaded", "a 0", "b 1"]);
    expect(errors).toEqual([]);
  });

  test("an image that loads after attach gets one call, from the browser", async ({ page }) => {
    let send = (): void => {};
    const held = new Promise<void>((resolve) => { send = resolve; });
    await serve(page, async () => {
      await held;
      return { body: pixel };
    });
    await attach(page, "events", picture, "domcontentloaded");
    expect(await logOf(page)).toEqual(["effect waiting"]);
    send();
    await expect(page.locator(".picture output")).toHaveText("loaded");
    expect(await logOf(page)).toEqual(["load true photo", "effect loaded"]);
  });

  test("an image that had failed gets `error`", async ({ page }) => {
    await serve(page, async () => ({ status: 404 }));
    await attach(page, "events", picture);
    await expect(page.locator(".picture output")).toHaveText("broken");
    expect(await logOf(page)).toEqual(["error true", "effect broken"]);
  });

  test("a media element gets the events its ready state has passed, with the element as `this`", async ({ page }) => {
    await page.addInitScript(() => {
      const { HTMLMediaElement } = globalThis as unknown as { HTMLMediaElement: { prototype: object } };
      Object.defineProperty(HTMLMediaElement.prototype, "readyState", { get: () => 2 });
    });
    await serve(page, async () => ({ body: pixel }));
    await attach(page, "events", { ".clip": "Clip" });
    await expect(page.locator(".clip output")).toHaveText("2");
    expect(await logOf(page)).toEqual(["VIDEO"]);
  });

  test("a passive listener cannot prevent the default, and one whose handler calls `preventDefault` can", async ({ page }) => {
    await serve(page, async () => ({ body: pixel }));
    await attach(page, "events", { ".zoom": "Zoom", ".pads": "Pads" });
    const prevented = (selector: string, type: string): Promise<boolean> =>
      page.locator(selector).evaluate((element, type) => {
        const event = new Event(type, { bubbles: true, cancelable: true });
        Object.defineProperty(event, "deltaY", {
          get() {
            event.preventDefault();
            return 4;
          },
        });
        (element as unknown as EventTarget).dispatchEvent(event);
        return event.defaultPrevented;
      }, type);
    expect(await prevented(".zoom p", "wheel")).toBe(false);
    await expect(page.locator(".zoom p")).toHaveText("5");
    expect(await prevented(".pads button:nth-of-type(1)", "wheel")).toBe(true);
    await expect(page.locator(".pads output")).toHaveText("held");
    expect(await prevented(".pads button:nth-of-type(3)", "touchstart")).toBe(true);
    await expect(page.locator(".pads output")).toHaveText("hold");
  });
});
