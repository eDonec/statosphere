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

test("state assigned in a `finally` reaches the page after a `return` and after a throw", async ({ page }) => {
  const errors = await attach(page, "finally", { ".ending": "Ending" });
  await page.getByRole("button", { name: "Return" }).click();
  await page.evaluate(() => (globalThis as unknown as Harness).late?.());
  await expect(page.locator("output")).toHaveText("returned");
  await page.getByRole("button", { name: "Throw" }).click();
  await expect(page.locator("output")).toHaveText("thrown");
  await expect.poll(() => errors).toEqual(["stop"]);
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

  const prevents = (page: Page) => (selector: string, type: string): Promise<boolean> =>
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

  test("a handler that calls `preventDefault` can on `<body>`, where browsers make a wheel listener passive", async ({ page }) => {
    await attach(page, "events", { body: "Pads" }, "domcontentloaded");
    expect(await prevents(page)(".pads button:nth-of-type(1)", "wheel")).toBe(true);
    await expect(page.locator(".pads output")).toHaveText("held");
  });

  test("a passive listener cannot prevent the default, and one whose handler calls `preventDefault` can", async ({ page }) => {
    await serve(page, async () => ({ body: pixel }));
    await attach(page, "events", { ".zoom": "Zoom", ".pads": "Pads" });
    const prevented = prevents(page);
    expect(await prevented(".zoom p", "wheel")).toBe(false);
    await expect(page.locator(".zoom p")).toHaveText("5");
    expect(await prevented(".pads button:nth-of-type(1)", "wheel")).toBe(true);
    await expect(page.locator(".pads output")).toHaveText("held");
    expect(await prevented(".pads button:nth-of-type(3)", "touchstart")).toBe(true);
    await expect(page.locator(".pads output")).toHaveText("hold");
  });
});

test.describe("branches", () => {
  let errors: string[];
  const roots = { ".loader": "Loader", ".nested": "Nested", ".saved": "Saved", ".saved ~ .saved": "Saved", ".rows": "Rows", ".cards": "Cards", ".rename": "Rename", ".picks": "Picks", ".draft": "Draft", ".leave": "Leave" };
  test.beforeEach(async ({ page }) => {
    errors = await attach(page, "branch-nested", roots);
  });
  test.afterEach(() => {
    expect(errors).toEqual([]);
  });
  const tagsOf = (page: Page, selector: string): Promise<string[]> => page.locator(selector).evaluate((root) => [...root.children].map((child) => child.tagName.toLowerCase()));

  test("each side of a chain moves in and out at its own place, and a control keeps its value", async ({ page }) => {
    const loader = page.locator(".loader");
    const press = (name: string) => loader.getByRole("button", { name, exact: true }).click();
    const buttons = ["button", "button", "button", "button"];
    await press("Fail");
    await expect(loader.locator("b")).toHaveText("Offline");
    await expect(loader.locator("b")).toHaveAttribute("title", "Offline");
    expect(await tagsOf(page, ".loader")).toEqual([...buttons, "template", "div", "template", "output"]);
    await loader.locator("input").fill("typed");
    await press("Clear");
    await expect(loader.locator(".done")).toHaveText("Loaded");
    expect(await tagsOf(page, ".loader")).toEqual([...buttons, "template", "template", "p", "output"]);
    await press("Fail");
    await expect(loader.locator("input")).toHaveValue("typed");
    await press("Retry");
    await expect(loader.locator(".idle")).toHaveText("Idle after 1");
    await expect(loader.locator("output")).toHaveText("1");
    expect(await tagsOf(page, ".loader")).toEqual([...buttons, "p", "template", "template", "output"]);
    await press("Load");
    await expect(loader.locator("b")).toHaveText("Offline");
  });

  test("a ref to an element that started in a template is that element", async ({ page }) => {
    const loader = page.locator(".loader");
    await loader.getByRole("button", { name: "Fail" }).click();
    await loader.getByRole("button", { name: "Again" }).click();
    await expect(loader.locator(".idle")).toHaveText("Idle after 1");
  });

  test("a nested branch follows its own condition while the outer side is in, and catches up when it comes back", async ({ page }) => {
    const nested = page.locator(".nested");
    const press = (name: string) => nested.getByRole("button", { name }).click();
    await press("More");
    await expect(nested.locator("b")).toHaveText("0");
    await expect(nested.locator(".outer")).toHaveClass("outer wide");
    await press("Open");
    await expect(nested.locator("div")).toHaveCount(0);
    await press("Add");
    await press("More");
    await press("Open");
    await expect(nested.locator("i")).toHaveText("1");
    await expect(nested.locator("b")).toHaveCount(0);
    await expect(nested.locator("div")).toHaveClass("outer");
    await press("Open");
    await press("More");
    await press("Open");
    await expect(nested.locator("b")).toHaveText("1");
  });

  test("a case the build did not know starts either way", async ({ page }) => {
    for (const [index, start] of [true, false].entries()) {
      const saved = page.locator(".saved").nth(index);
      for (const on of [start, !start, start]) {
        await expect(saved.locator("article")).toHaveCount(on ? 1 : 0);
        await expect(saved.locator("p.unsaved")).toHaveCount(on ? 0 : 1);
        await expect(saved.locator("em")).toHaveCount(on ? 0 : 1);
        await expect(saved.locator("label")).toHaveCount(on ? 0 : 1);
        if (!on) await expect(saved.getByLabel("Keep")).toBeAttached();
        await saved.getByRole("button", { name: "Toggle" }).click();
      }
    }
  });

  test("each row of a `.map()` has its own branch, which reads the row", async ({ page }) => {
    const row = (index: number) => page.locator(".rows li").nth(index);
    await row(1).getByRole("button").click();
    await expect(row(1).locator("strong")).toHaveAttribute("title", "1: b");
    await expect(row(0).locator("small")).toHaveText("0");
    await row(0).getByRole("button").click();
    await expect(row(0).locator("strong")).toHaveAttribute("title", "0: a");
    await expect(row(1).locator("small")).toHaveText("1");
    await expect(page.locator(".rows strong")).toHaveCount(1);
    await row(0).getByRole("button").click();
    await expect(page.locator(".rows strong")).toHaveCount(0);
  });

  test("a branch among a component's children, with its direct listener and its ref", async ({ page }) => {
    const cards = page.locator(".cards");
    await expect(cards.locator("u")).toHaveText("shut");
    await cards.getByRole("button", { name: "Open" }).click();
    await expect(cards.locator("u")).toHaveCount(0);
    await cards.getByRole("button", { name: "x" }).focus();
    await expect(cards.locator("article i")).toHaveText("1");
    await expect(cards.locator("div b")).toHaveText("1");
    await cards.getByRole("button", { name: "Close" }).click();
    await expect(cards.locator("article p")).toHaveCount(0);
    await expect(cards.locator("u")).toHaveCount(1);
  });

  test("a conditional that is a row's whole body moves the row itself, and `&&` before a ternary is one chain", async ({ page }) => {
    const picks = page.locator(".picks");
    const rows = picks.locator("ol > li");
    await expect(rows).toHaveText(["a", "b0"]);
    await picks.getByRole("button", { name: "Add" }).click();
    await expect(rows).toHaveText(["a", "b1"]);
    await rows.nth(0).getByRole("button").click();
    await expect(rows).toHaveText(["a1", "b"]);
    expect(await tagsOf(page, ".picks ol")).toEqual(["li", "template", "template", "li"]);
    await rows.nth(1).getByRole("button").click();
    await expect(rows).toHaveText(["a", "b1"]);
    expect(await tagsOf(page, ".picks ul")).toEqual(["template", "template", "template", "template"]);
    await expect(picks.locator(":scope > i")).toHaveCount(0);
    await picks.getByRole("button", { name: "Open" }).click();
    expect(await tagsOf(page, ".picks ul")).toEqual(["li", "template", "template", "article"]);
    await expect(picks.locator("ul > li")).toHaveAttribute("title", "1 over 0");
    await expect(picks.locator(":scope > i")).toHaveText("1");
    await picks.getByRole("button", { name: "Add" }).click();
    await expect(picks.locator("ul > li")).toHaveText(["a", "b"]);
    await expect(picks.locator("ul > li").nth(1)).toHaveAttribute("title", "2 over 1");
    await expect(picks.locator(":scope > b")).toHaveText("many");
    await expect(picks.locator(":scope > i")).toHaveCount(0);
    await picks.getByRole("button", { name: "Open" }).click();
    expect(await tagsOf(page, ".picks ul")).toEqual(["template", "template", "template", "template"]);
    await expect(picks.locator(":scope > b")).toHaveText("many");
  });

  test("a blur that a move sets off waits for the flush to end", async ({ page, browserName }) => {
    const field = page.getByLabel("Title");
    await field.focus();
    await page.keyboard.press("a");
    const fires = browserName === "chromium";
    await expect(page.locator(".rename output")).toHaveText(fires ? "1" : "0");
    await expect(field).toHaveCount(fires ? 1 : 0);
    expect(await tagsOf(page, ".rename")).toEqual([fires ? "input" : "template", "output"]);
  });

  test("a blur during a move waits too when its handler is `async`, or only clicks another element", async ({ page, browserName }) => {
    const fires = browserName === "chromium";
    for (const [label, root, shown, total] of [["Draft", ".draft", "span", "2"], ["Note", ".leave", "em", "1"]] as const) {
      await page.getByLabel(label).focus();
      await page.keyboard.press("a");
      await expect(page.locator(`${root} ${shown}`)).toBeVisible();
      await expect(page.locator(`${root} output`)).toHaveText(fires ? total : "0");
      await expect(page.getByLabel(label)).toHaveCount(0);
      expect(errors).toEqual([]);
    }
  });
});

test("a side is not evaluated while its condition is false", async ({ page }) => {
  const errors = await attach(page, "branch-signup", { form: "Signup" });
  await page.locator("form").evaluate((form) => form.setAttribute("novalidate", ""));
  const submit = () => page.getByRole("button", { name: "Sign up" }).click();
  await page.locator("input").fill("nobody");
  await submit();
  await expect(page.getByRole("alert")).toHaveText('"nobody" is not an email address');
  await page.locator("input").fill("a@b.c");
  await submit();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await submit();
  expect(errors).toEqual([]);
});
