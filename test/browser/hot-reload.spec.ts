import { join } from "node:path";
import { type ConsoleMessage, expect as base, type Page, test } from "@playwright/test";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { hotFiles } from "../helpers/dev-site.ts";
import { copySite, removeSite, repoRoot, writeSite } from "../helpers/site.ts";
import { utilityFiles } from "../helpers/utility-css.ts";

// An edit waits for the file system and a rebuild, which take seconds beside the other workers.
const expect = base.configure({ timeout: 20_000 });

let project: DevProject;
let site = "";
let problems: string[] = [];

async function open(name: string, page: Page, files: Readonly<Record<string, string>> = hotFiles): Promise<void> {
  site = name;
  project = await openDev(writeSite(site, files));
  problems = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message: ConsoleMessage) => {
    if (message.type() === "error" || message.type() === "warning") problems.push(message.text());
  });
  await page.goto(project.url);
  await expect(page.locator("#first")).toHaveAttribute("data-enhanced", "");
  await page.evaluate("globalThis.kept = true");
  await page.getByLabel("Name").fill("typed");
}

const isKept = (page: Page): Promise<unknown> => page.evaluate("globalThis.kept === true");
const add = (page: Page): Promise<void> => page.locator("#first button").click();
const count = (page: Page) => page.locator("#first output");

// Runs an edit and waits until it has put a new element in the place of this root.
async function replaced(page: Page, selector: string, edit: () => void): Promise<void> {
  const root = page.locator(selector).first();
  await root.evaluate((element) => Object.assign(element, { old: true }));
  edit();
  await expect.poll(() => root.evaluate((element) => "old" in element)).toBe(false);
  await expect(root).toHaveAttribute("data-enhanced", "");
}

test.beforeEach(async ({ page }, info) => {
  test.setTimeout(30_000);
  const files = info.title.includes("rule together") ? { ...hotFiles, ...utilityFiles } : info.title.endsWith("(shared)") ? sharedFiles : hotFiles;
  await open(`hot-${info.project.name}-${info.workerIndex}`, page, files);
});

test.afterEach(async () => {
  await project.close();
  removeSite(site);
});

test("a stylesheet edit is applied with no reload and state kept", async ({ page }) => {
  await add(page);
  project.edit("src/site.css", "1, 2, 3", "4, 5, 6");
  await expect(page.locator("h1")).toHaveCSS("color", "rgb(4, 5, 6)");
  await expect(count(page)).toHaveText("1");
  expect(await isKept(page)).toBe(true);
});

test("a markup edit patches the page and keeps what it did not change", async ({ page }) => {
  await add(page);
  await page.locator(".total").click();
  project.edit("src/pages/index.tsx", "<h1>Home</h1>", '<h1 class="big">Start</h1>\n      <em>New</em>');
  await expect(page.locator("h1.big")).toHaveText("Start");
  await expect(page.locator("em")).toHaveText("New");
  await expect(count(page)).toHaveText("1");
  await expect(page.locator(".outer b")).toHaveText("1");
  await expect(page.getByLabel("Name")).toHaveValue("typed");
  project.edit("src/pages/index.tsx", "\n      <em>New</em>", "");
  await expect(page.locator("em")).toHaveCount(0);
  await add(page);
  await expect(count(page)).toHaveText("2");
  expect(await isKept(page)).toBe(true);
  expect(problems).toEqual([]);
});

test("a handler edit restarts that component only, with its state and one listener", async ({ page }) => {
  await add(page);
  await page.locator(".total").click();
  await replaced(page, "#first", () => project.edit("src/components/counter.tsx", "n += 1", "n += 10"));
  await expect(count(page)).toHaveText("1");
  await add(page);
  await expect(count(page)).toHaveText("11");
  await expect(page.locator(".outer b")).toHaveText("1");
  expect(await isKept(page)).toBe(true);
  expect(problems).toEqual([]);
});

test("an edit to both markup and handler of a component applies both", async ({ page }) => {
  project.edit("src/components/counter.tsx", "<button onClick={() => (n += 1)}>Add</button>", '<i class="mark">x</i><button onClick={() => (n -= 1)}>Less</button><button class="more" onClick={() => (n += 5)}>More</button>');
  await expect(page.locator("#first .mark")).toHaveText("x");
  await page.locator("#first .more").click();
  await expect(count(page)).toHaveText("5");
  expect(await isKept(page)).toBe(true);
  expect(problems).toEqual([]);
});

test("moving a component down in its file keeps its state", async ({ page }) => {
  await add(page);
  const [version] = [project.log.length];
  project.edit("src/components/counter.tsx", "export function Counter", "\n\nexport function Counter");
  await expect.poll(() => project.log.length).toBeGreaterThan(version);
  await page.waitForTimeout(200);
  await expect(count(page)).toHaveText("1");
});

test("a component that holds elements of an enclosing component restarts both", async ({ page }) => {
  await page.locator(".total").click();
  await add(page);
  await replaced(page, ".outer", () => project.edit("src/components/box.tsx", "shut = !shut", "shut = true"));
  await expect(page.locator(".outer b")).toHaveText("1");
  await page.locator(".total").click();
  await expect(page.locator(".outer b")).toHaveText("2");
  await page.locator(".shut").click();
  await expect(page.locator(".box i")).toHaveText("shut");
  await expect(count(page)).toHaveText("1");
  expect(await isKept(page)).toBe(true);
});

test("an edit to the name, the type or the first value of the state resets it, and one to anything else keeps it", async ({ page }) => {
  const edits: readonly (readonly [string, string, boolean])[] = [
    ["<output>{n}</output>", "<output>{n}</output><i>new</i>", true],
    ["let n = $state(0)", "let n = $state<number>(0)", false],
    ["let n = $state<number>(0)", "let n = $state<number>(7)", false],
    ["(n += 1)", "(n += 2)", true],
    ["export function Counter", "export interface Kept { a: string }\nexport function Counter", false],
  ];
  for (const [from, to, kept] of edits) {
    await add(page);
    const before = await count(page).textContent();
    await replaced(page, "#first", () => project.edit("src/components/counter.tsx", from, to));
    if (kept) await expect(count(page)).toHaveText(before ?? "");
    else await expect(count(page)).toHaveText(to.includes("(7)") || from === "export function Counter" ? "7" : "0");
  }
  expect(await isKept(page)).toBe(true);
  expect(problems).toEqual([]);
});

test("state that holds an element is reset, and two instances never take each other's", async ({ page }) => {
  project.edit("src/pages/index.tsx", '<Counter name="first" />', '<Counter name="first" /><Counter name="second" />');
  await expect(page.locator("#second")).toHaveAttribute("data-enhanced", "");
  await add(page);
  await page.locator("#second button").click();
  await page.locator("#second button").click();
  await replaced(page, "#first", () => project.edit("src/components/counter.tsx", "n += 1", "n += 10"));
  await expect(count(page)).toHaveText("1");
  await expect(page.locator("#second output")).toHaveText("2");
  await replaced(page, ".outer", () => project.edit("src/components/box.tsx", "let shut = $state(false)", "let shut = $state<unknown>(false)"));
  await replaced(page, ".outer", () => project.edit("src/components/box.tsx", "(shut = !shut)", "(shut = document.body)"));
  await page.locator(".outer .shut").click();
  await expect(page.locator(".outer .box i")).toHaveText("shut");
  await replaced(page, ".outer", () => project.edit("src/components/box.tsx", '"open"', '"wide"'));
  await expect(page.locator(".outer .box i")).toHaveText("wide");
  expect(await isKept(page)).toBe(true);
});

test("a change to the document's shell reloads the page", async ({ page }) => {
  project.edit("src/pages/_layout.tsx", "<body>", '<body class="x">');
  await expect(page.locator("body")).toHaveClass("x");
  await expect.poll(() => isKept(page)).toBe(false);
});

test("a new author script reloads the page and runs", async ({ page }) => {
  project.edit("src/pages/index.tsx", '<p class="last">Last</p>', '<p class="last">Last</p><script>document.title = "ran";</script>');
  await expect(page).toHaveTitle("ran");
});

test("a compile error shows its code, frame and fix over the page, and the fix clears it", async ({ page }) => {
  await add(page);
  project.edit("src/components/counter.tsx", "(n += 1)", "(n = [n].push(1))");
  project.edit("src/components/counter.tsx", "let n = $state(0)", "let n = $state([0])");
  const errors = page.locator("stato-overlay .errors");
  await expect(errors).toBeVisible();
  await expect(errors).toContainText(/src\/components\/counter\.tsx:\d+:\d+/);
  await expect(count(page)).toHaveText("1");
  project.edit("src/components/counter.tsx", "(n = [n].push(1))", "(n += 1)");
  project.edit("src/components/counter.tsx", "let n = $state([0])", "let n = $state(0)");
  await expect(errors).toHaveCount(0);
  await expect(count(page)).toHaveText("1");
  expect(await isKept(page)).toBe(true);
});

test("a render error shows the overlay, and a page opened during it recovers", async ({ page, context }) => {
  project.edit("src/pages/index.tsx", "return (", 'if (Math.random() < 2) throw new Error("no home");\n  return (');
  await expect(page.locator("stato-overlay .errors")).toContainText("no home");
  const second = await context.newPage();
  await second.goto(project.url);
  await expect(second.locator("stato-overlay .errors")).toContainText("no home");
  project.edit("src/pages/index.tsx", 'if (Math.random() < 2) throw new Error("no home");\n  ', "");
  await expect(page.locator("stato-overlay .errors")).toHaveCount(0);
  await expect(second.locator("h1")).toHaveText("Home");
  expect(await isKept(page)).toBe(true);
});

test("an edit that adds a class and its rule together gives the page both, with state kept", async ({ page }) => {
  await add(page);
  project.edit("src/pages/index.tsx", "<h1>", '<h1 class="u-red">');
  await expect(page.locator("h1")).toHaveCSS("color", "rgb(255, 0, 0)");
  await expect(page.locator("h1")).toHaveClass("u-red");
  await expect(count(page)).toHaveText("1");
  await expect(page.getByLabel("Name")).toHaveValue("typed");
  expect(await isKept(page)).toBe(true);
});

test("a connection that breaks reports nothing, and an edit after it still arrives", async ({ page }) => {
  await page.addInitScript(() => {
    const scope = globalThis as unknown as { EventSource: new (url: string) => EventTarget; stream: EventTarget };
    const Native = scope.EventSource;
    scope.EventSource = class extends Native {
      constructor(url: string) {
        super(url);
        scope.stream = this;
      }
    };
  });
  await page.reload();
  await expect(page.locator("#first")).toHaveAttribute("data-enhanced", "");
  problems = [];
  await page.evaluate('stream.dispatchEvent(new Event("error"))');
  project.edit("src/pages/index.tsx", "<h1>Home</h1>", "<h1>Start</h1>");
  await expect(page.locator("h1")).toHaveText("Start");
  expect(problems).toEqual([]);
});

test("state changed in place through an alias throws", async ({ page }) => {
  project.edit("src/components/counter.tsx", "let n = $state(0)", "let list = $state([1]);\n  let n = $state(0)");
  project.edit("src/components/counter.tsx", "(n += 1)", "{ const alias = list; alias.push(2); n += list.length; }");
  await expect(count(page)).toHaveText("0");
  await expect.poll(async () => {
    await add(page);
    return problems.join();
  }).toMatch(/extensible|read.?only|frozen|non-writable/i);
});

test("?nojs runs no script, and ?explain labels each live root", async ({ page }) => {
  await page.goto(`${project.url}?nojs`);
  await add(page);
  await expect(count(page)).toHaveText("0");
  await page.goto(`${project.url}?explain`);
  const label = page.locator("stato-overlay .label").filter({ hasText: "Counter" });
  await expect(label).toHaveCount(1);
  await expect(label).toContainText(/Counter {2}\d+ bytes, load eager/);
});

test("an edit to an element beside one a script inserted never changes the wrong one", async ({ page }) => {
  project.edit("src/pages/index.tsx", '<p class="last">Last</p>', '<p class="last">Last</p><script>{`const extra = document.createElement("p"); extra.id = "banner"; document.querySelector(".last").before(extra);`}</script>');
  await expect(page.locator("#banner")).toHaveCount(1);
  project.edit("src/pages/index.tsx", 'class="last"', 'class="last wide"');
  await expect(page.locator("p.wide")).toHaveText("Last");
  await expect(page.locator("#banner")).not.toHaveClass(/wide/);
});

test("a dev check's warning leaves the panel when its component is fixed", async ({ page }) => {
  project.edit("src/components/counter.tsx", "<output>{n}</output>", "<output>{n + navigator.userAgent.length}</output>");
  const warnings = page.locator("stato-overlay .warnings");
  await expect(warnings).toContainText("SS4001");
  project.edit("src/components/counter.tsx", "<output>{n + navigator.userAgent.length}</output>", "<output>{n}</output>");
  await expect(warnings).toHaveCount(0);
});

test("an edit inside a template reaches the page", async ({ page }) => {
  project.edit("src/pages/index.tsx", '<p class="last">Last</p>', '<p class="last">Last</p><template id="t"><p>one</p></template>');
  const inside = (): Promise<unknown> => page.evaluate('document.querySelector("#t")?.innerHTML');
  await expect.poll(inside).toBe("<p>one</p>");
  project.edit("src/pages/index.tsx", "<p>one</p>", "<p>two</p>");
  await expect.poll(inside).toBe("<p>two</p>");
  expect(await isKept(page)).toBe(true);
});

const lazyPage = `import { Counter } from "../components/counter.tsx";
import mark from "../components/mark.client.ts";
export default function Lazy() {
  return (
    <main>
      <h1>Lazy</h1>
      <Counter name="first" load="interact" />
      <Counter name="second" load="interact" />
      <p id="mark" use={mark.with({ word: "a" })}>mark</p>
      <p id="late" use={mark.with({ word: "b" })} load={{ media: "(max-width: 400px)" }}>late</p>
    </main>
  );
}
`;
const markFile = 'export default (root: HTMLElement, props: { word: string }) => {\n  root.title = "one " + props.word;\n};\n';

async function openLazy(page: Page): Promise<void> {
  await page.goto("about:blank");
  project.write("src/components/mark.client.ts", markFile);
  project.write("src/pages/lazy.tsx", lazyPage);
  const answer = (): Promise<number | string> => fetch(`${project.url}lazy/`, { signal: AbortSignal.timeout(5000) }).then(({ status }) => status, (error: Error) => `no answer: ${error.message}`);
  await expect.poll(answer, { message: "the dev server answers for the new page", timeout: 20_000 }).toBe(200);
  await page.goto(`${project.url}lazy/`);
  await expect(page.locator("#mark")).toHaveAttribute("title", "one a");
  problems = [];
  await page.evaluate("globalThis.kept = true");
}

test("a lazy root waits for its trigger, is left alone by an edit until then, and then runs the newest code", async ({ page }) => {
  await openLazy(page);
  await page.locator("#first").evaluate((root) => Object.assign(root, { same: true }));
  for (const [from, to] of [[1, 2], [2, 3], [3, 10]]) {
    const seen = project.log.length;
    project.edit("src/components/counter.tsx", `n += ${from}`, `n += ${to}`);
    await expect.poll(() => project.log.length).toBeGreaterThan(seen);
  }
  project.edit("src/pages/lazy.tsx", "<h1>Lazy</h1>", "<h1>Later</h1>");
  await expect(page.locator("h1")).toHaveText("Later");
  await expect(page.locator("#first")).not.toHaveAttribute("data-enhanced");
  expect(await page.locator("#first").evaluate((root) => "same" in root)).toBe(true);
  await page.locator("#first").hover();
  await expect(page.locator("#first")).toHaveAttribute("data-enhanced", "");
  await add(page);
  await expect(count(page)).toHaveText("10");
  expect(await isKept(page)).toBe(true);
  expect(problems).toEqual([]);
});

test("an edit restarts a lazy root that has attached at once, and only that one", async ({ page }) => {
  await openLazy(page);
  await page.locator("#first").hover();
  await expect(page.locator("#first")).toHaveAttribute("data-enhanced", "");
  await add(page);
  await page.mouse.move(0, 0);
  await replaced(page, "#first", () => project.edit("src/components/counter.tsx", "n += 1", "n += 10"));
  await expect(count(page)).toHaveText("1");
  await expect(page.locator("#second")).not.toHaveAttribute("data-enhanced");
  await page.locator("#first button").dispatchEvent("click");
  await expect(count(page)).toHaveText("11");
  expect(await isKept(page)).toBe(true);
  expect(problems).toEqual([]);
});

test("an attached lazy root whose markup changes, alone or with its handler, is attached again at once", async ({ page }) => {
  await openLazy(page);
  await page.locator("#first").hover();
  await expect(page.locator("#first")).toHaveAttribute("data-enhanced", "");
  await page.mouse.move(0, 0);
  const steps = [["<output>", '<i class="mark">x</i><output>', "1"], ["<button onClick={() => (n += 1)}>Add</button>", '<button class="more" onClick={() => (n += 5)}>Add</button>', "6"]] as const;
  for (const [from, to, total] of steps) {
    project.edit("src/components/counter.tsx", from, to);
    await expect(page.locator(total === "1" ? "#first .mark" : "#first .more")).toHaveCount(1);
    await expect(page.locator("#first")).toHaveAttribute("data-enhanced", "");
    await page.locator("#first button").dispatchEvent("click");
    await expect(count(page)).toHaveText(total);
    await expect(page.locator("#second")).not.toHaveAttribute("data-enhanced");
  }
  expect(await isKept(page)).toBe(true);
  expect(problems).toEqual([]);
});

test("an edit to a behaviour with no cleanup runs it again, and a changed prop replaces its root", async ({ page }) => {
  await openLazy(page);
  project.edit("src/components/mark.client.ts", "one", "two");
  await expect(page.locator("#mark")).toHaveAttribute("title", "two a");
  await expect(page.locator("#late")).not.toHaveAttribute("title");
  project.edit("src/pages/lazy.tsx", 'word: "a"', 'word: "c"');
  await expect(page.locator("#mark")).toHaveAttribute("title", "two c");
  await page.setViewportSize({ width: 390, height: 700 });
  await expect(page.locator("#late")).toHaveAttribute("title", "two b");
  expect(await isKept(page)).toBe(true);
  expect(problems).toEqual([]);
});

test("a lazy root whose chunk was renamed with no event is fetched under its new name", async ({ page }) => {
  await openLazy(page);
  for (let move = 0; move < 3; move += 1) {
    const seen = project.log.length;
    project.edit("src/components/counter.tsx", "export function Counter", "\n\nexport function Counter");
    await expect.poll(() => project.log.length).toBeGreaterThan(seen);
  }
  await page.waitForTimeout(200);
  const missing = page.waitForResponse((response) => response.status() === 404);
  await page.locator("#first").hover();
  await missing;
  await expect(page.locator("#first")).toHaveAttribute("data-enhanced", "");
  await add(page);
  await expect(count(page)).toHaveText("1");
  expect(await isKept(page)).toBe(true);
});

async function openMedia(page: Page): Promise<void> {
  await page.goto("about:blank");
  await project.close();
  removeSite(site);
  site = `${site}-media`;
  project = await openDev(copySite(site, join(repoRoot, "examples", "site"), ["node_modules", "dist"]));
  await page.addInitScript(`for (const name of ["play", "pause"]) HTMLMediaElement.prototype[name] = async () => {};`);
  await page.goto(`${project.url}media/`);
  problems = [];
}

test("an edit to AmbientVideo on the example site's media page swaps the attached ones and leaves a waiting one unattached", async ({ page }) => {
  await openMedia(page);
  const eager = page.locator("#eager figure");
  const waiting = page.locator("#visible figure");
  await expect(eager).toHaveAttribute("data-enhanced", "");
  await eager.getByRole("button").click();
  await expect(eager.getByRole("button")).toHaveAttribute("aria-pressed", "true");
  await page.evaluate("globalThis.kept = true");
  await waiting.evaluate((root) => Object.assign(root, { same: true }));
  await replaced(page, "#eager figure", () => project.edit("src/components/ambient-video.tsx", "(paused = !paused)", "(paused = true)"));
  await expect(eager.getByRole("button")).toHaveAttribute("aria-pressed", "true");
  await expect(waiting).not.toHaveAttribute("data-enhanced");
  expect(await waiting.evaluate((root) => "same" in root)).toBe(true);
  await waiting.scrollIntoViewIfNeeded();
  await expect(waiting).toHaveAttribute("data-enhanced", "");
  for (const root of [eager, waiting]) {
    for (let press = 0; press < 2; press += 1) await root.getByRole("button").click();
    await expect(root.getByRole("button")).toHaveAttribute("aria-pressed", "true");
  }
  expect(await isKept(page)).toBe(true);
  expect(problems).toEqual([]);
});

test("an edit to the error text of Signup on the example site's media page restarts a root whose error is in the document", async ({ page }) => {
  await openMedia(page);
  const eager = page.locator("#eager form");
  const waiting = page.locator("#visible form");
  await expect(eager).toHaveAttribute("data-enhanced", "");
  await page.evaluate("globalThis.kept = true");
  await eager.locator("input").press("Enter");
  await expect(eager.getByRole("alert")).toHaveText('"" is not an email address');
  await replaced(page, "#eager form", () => project.edit("src/components/signup.tsx", "is not an email address", "has no @ sign"));
  await expect(page.locator("p.error")).toHaveText('"" is not an email address');
  await expect(waiting).not.toHaveAttribute("data-enhanced");
  await waiting.scrollIntoViewIfNeeded();
  await expect(waiting).toHaveAttribute("data-enhanced", "");
  for (const root of [eager, waiting]) {
    await root.locator("input").press("Enter");
    await expect(root.getByRole("alert")).toHaveText('"" has no @ sign');
    await root.locator("input").fill("ada@example.com");
    await root.locator("input").press("Enter");
    await expect(root.getByRole("alert")).toHaveCount(0);
  }
  expect(await isKept(page)).toBe(true);
  expect(problems).toEqual([]);
});

test("an edit to the people table of the example site puts its rows back and swaps its data", async ({ page }) => {
  await project.close();
  removeSite(site);
  project = await openDev(copySite(site, join(repoRoot, "examples", "site"), ["node_modules", "dist"]));
  await page.goto(`${project.url}people/`);
  problems = [];
  const table = page.locator(".people");
  const names = page.locator("tbody tr").locator("visible=true").locator("th");
  await expect(table).toHaveAttribute("data-enhanced", "");
  await page.evaluate("globalThis.kept = true");
  await page.getByRole("button", { name: "name" }).click();
  await expect(names.first()).toHaveText("Tony Hoare");
  project.edit("src/components/people-table.tsx", "const size = 5;", "const size = 3;");
  await expect(names).toHaveCount(3);
  await expect(names.first()).toHaveText("Tony Hoare");
  await page.getByRole("button", { name: "name" }).click();
  await expect(names).toHaveText(["Ada Lovelace", "Alan Turing", "Annie Easley"]);
  await expect(table).toHaveAttribute("data-enhanced", "");
  project.edit("src/pages/people.tsx", "Ada Lovelace", "Ada King");
  await expect(names.first()).toHaveText("Ada King");
  await expect(table).toHaveAttribute("data-enhanced", "");
  await page.getByRole("searchbox").fill("king");
  await expect(names).toHaveText(["Ada King"]);
  await page.getByRole("searchbox").fill("");
  await page.getByRole("button", { name: "Next" }).click();
  await expect(names).toHaveCount(3);
  expect(await isKept(page)).toBe(true);
  expect(problems).toEqual([]);
});

test("a component that holds a branch of an enclosing component restarts both", async ({ page }) => {
  project.edit("src/pages/index.tsx", '<p class="last">Last</p>', '<Tips />\n      <p class="last">Last</p>');
  project.edit("src/pages/index.tsx", "import { Outer }", 'import { Tips } from "../components/tips.tsx";\nimport { Outer }');
  const tips = page.locator(".tips");
  await expect(tips).toHaveAttribute("data-enhanced", "");
  await tips.locator(".tip").click();
  await expect(tips.locator("em")).toHaveText("Hint");
  await replaced(page, ".tips", () => project.edit("src/components/box.tsx", "shut = !shut", "shut = true"));
  await expect(tips.locator("em")).toHaveText("Hint");
  await tips.locator(".tip").click();
  await expect(tips.locator("em")).toHaveCount(0);
  await replaced(page, ".tips", () => project.edit("src/components/tips.tsx", "<em>Hint</em>", "<em>Better</em>"));
  await expect(tips.locator("em")).toHaveCount(0);
  await tips.locator(".tip").click();
  await expect(tips.locator("em")).toHaveText("Better");
  expect(await isKept(page)).toBe(true);
});

const probeFile = `const all = globalThis as unknown as { calls: string[]; made?: number };
export function Probe({ name }: { name: string }) {
  let n = $state(0);
  const box = $ref<HTMLElement>();
  const mark = (what: string) => {
    all.made = (all.made ?? 0) + 1;
    const id = all.made;
    return () => { all.calls.push([name, what, "v1", id].join(" ")); };
  };
  $client(() => {
    addEventListener("ping", mark("listener"));
    setInterval(mark("interval"), 10);
    let first = true;
    const seen = mark("observer");
    const io = new IntersectionObserver(() => {
      seen();
      if (first) setInterval(mark("inner"), 10);
      first = false;
    });
    io.observe(box);
    matchMedia("(max-width: 500px)").addEventListener("change", mark("media"));
    new BroadcastChannel("probe").onmessage = mark("channel");
  });
  $effect(() => {
    if (n > 0) setInterval(mark("effect"), 10);
  });
  return (
    <section ref={box} class={name}>
      <button class="click" onClick={() => { setInterval(mark("click"), 10); }}>Click</button>
      <button class="late" onClick={async () => { await fetch("/late"); setInterval(mark("late"), 10); }}>Late</button>
      <button class="failed" onClick={async () => { try { await Promise.reject(1); } catch { setInterval(mark("failed"), 10); } }}>Failed</button>
      <button class="then" onClick={() => { fetch("/").then(() => { n += 1; }); }}>Then</button>
      <output>{n}</output>
    </section>
  );
}
`;
const wireFile = `export default (root: HTMLElement) => {
  const all = globalThis as unknown as { calls: string[]; made: number };
  all.made += 1;
  const id = all.made;
  addEventListener("ping", () => all.calls.push("wire listener v1 " + id));
  setInterval(() => all.calls.push("wire interval v1 " + id), 10);
};
`;
const probePage = `import { Probe } from "../components/probe.tsx";
import wire from "../components/wire.client.ts";
export default function Page() {
  return (
    <main>
      <script>{"globalThis.calls = []; globalThis.made = 0; setInterval(() => calls.push('page interval v0 0'), 10);"}</script>
      <Probe name="one" />
      <Probe name="two" />
      <p use={wire}>wire</p>
    </main>
  );
}
`;
const recorded = ["channel", "inner", "interval", "listener", "media", "observer"];

async function openProbe(page: Page): Promise<void> {
  await page.goto("about:blank");
  project.write("src/components/wire.client.ts", wireFile);
  project.write("src/components/probe.tsx", probeFile);
  project.write("src/pages/probe.tsx", probePage);
  await expect.poll(async () => (await fetch(`${project.url}probe/`)).status).toBe(200);
  await page.goto(`${project.url}probe/`);
  await expect(page.locator("[data-c][data-enhanced]")).toHaveCount(3);
  problems = [];
  await page.evaluate("globalThis.kept = true");
}

// What still answers: `<who> <what> <version>` once for each separate thing that does.
async function working(page: Page): Promise<string[]> {
  await page.evaluate("calls.length = 0; dispatchEvent(new Event('ping')); new BroadcastChannel('probe').postMessage(1);");
  for (const width of [450, 900]) {
    await page.setViewportSize({ width, height: 700 });
    await page.evaluate("for (const root of document.querySelectorAll('section')) root.style.display = root.style.display === 'none' ? '' : 'none'; new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())))");
  }
  const calls = (await page.evaluate("calls")) as string[];
  return [...new Set(calls)].map((call) => call.slice(0, call.lastIndexOf(" "))).sort();
}

const each = (who: string, version: string, extra: readonly string[] = []): string[] => [...recorded, ...extra].map((what) => `${who} ${what} ${version}`);
const others = (version = "v1"): string[] => ["page interval v0", `wire interval ${version}`, `wire listener ${version}`];

async function toVersion(page: Page, from: number, file = "probe.tsx", who = "one"): Promise<void> {
  project.edit(`src/components/${file}`, `v${from}`, `v${from + 1}`);
  await expect.poll(async () => ((await page.evaluate("calls")) as string[]).some((call) => call.startsWith(`${who} interval v${from + 1}`))).toBe(true);
  await expect(page.locator("[data-c][data-enhanced]")).toHaveCount(3);
}

test("three edits leave one of each thing a `$client` body set up, and a page's own interval", async ({ page }) => {
  await openProbe(page);
  expect(await working(page)).toEqual([...each("one", "v1"), ...each("two", "v1"), ...others()].sort());
  for (const from of [1, 2, 3]) await toVersion(page, from);
  expect(await working(page)).toEqual([...each("one", "v4"), ...each("two", "v4"), ...others()].sort());
  expect(await isKept(page)).toBe(true);
  expect(problems).toEqual([]);
});

test("an edit undoes what a handler and the code after an `await` started, and an effect starts again from the kept state", async ({ page }) => {
  await page.route("**/late", (route) => route.fulfill({ body: "" }));
  await openProbe(page);
  const started = ["click", "effect", "failed", "late"];
  for (const name of ["click", "late", "failed", "then"]) await page.locator(`.one .${name}`).click();
  await expect(page.locator(".one output")).toHaveText("1");
  await expect.poll(() => working(page)).toEqual([...each("one", "v1", started), ...each("two", "v1"), ...others()].sort());
  await toVersion(page, 1);
  expect(await working(page)).toEqual([...each("one", "v2", ["effect"]), ...each("two", "v2"), ...others()].sort());
  expect(await isKept(page)).toBe(true);
});

test("an instance replaced while it waits starts nothing when it goes on", async ({ page }) => {
  let answer = (): void => {};
  const held = new Promise<void>((done) => { answer = done; });
  await page.route("**/late", async (route) => {
    await held;
    await route.fulfill({ body: "" });
  });
  await openProbe(page);
  await page.locator(".one .late").click();
  await toVersion(page, 1);
  const answered = page.waitForResponse("**/late");
  answer();
  await answered;
  expect(await working(page)).toEqual([...each("one", "v2"), ...each("two", "v2"), ...others()].sort());
});

test("an instance that is not replaced keeps what it set up", async ({ page }) => {
  await openProbe(page);
  await page.locator(".one .click").click();
  project.edit("src/pages/probe.tsx", 'name="two"', 'name="three"');
  await expect(page.locator(".three")).toHaveAttribute("data-enhanced", "");
  expect(await working(page)).toEqual([...each("one", "v1", ["click"]), ...each("three", "v1"), ...others()].sort());
  expect(await isKept(page)).toBe(true);
  expect(problems).toEqual([]);
});

test("a behaviour that returns no cleanup is not doubled by an edit", async ({ page }) => {
  await openProbe(page);
  for (const from of [1, 2]) {
    project.edit("src/components/wire.client.ts", `listener v${from}`, `listener v${from + 1}`);
    await toVersion(page, from, "wire.client.ts", "wire");
  }
  expect(await working(page)).toEqual([...each("one", "v1"), ...each("two", "v1"), ...others("v3")].sort());
  expect(await isKept(page)).toBe(true);
});

test("what an instance set up before it threw at attach is undone", async ({ page }) => {
  await openProbe(page);
  const line = '    new BroadcastChannel("probe").onmessage = mark("channel");\n';
  const fail = '    if (all.calls) throw new Error("no attach " + name);\n';
  project.edit("src/components/probe.tsx", line, `${line}${fail}`);
  await expect.poll(() => problems.filter((text) => text.includes("no attach")).sort()).toEqual(["no attach one", "no attach two"]);
  project.edit("src/components/probe.tsx", fail, "");
  await expect(page.locator("section[data-enhanced]")).toHaveCount(2);
  expect(await working(page)).toEqual([...each("one", "v1"), ...each("two", "v1"), ...others()].sort());
  expect(await isKept(page)).toBe(true);
});

test("the wrapped constructors are still the browser's own to the code that uses them", async ({ page }) => {
  const answers = await page.evaluate(`[
    new IntersectionObserver(() => {}) instanceof IntersectionObserver,
    Object.keys(IntersectionObserver.prototype).includes("observe"),
    PerformanceObserver.supportedEntryTypes.length > 0,
    WebSocket.CLOSED === 3,
    new (class extends MutationObserver {})(() => {}) instanceof MutationObserver,
    typeof setTimeout(() => {}, 0) === "number",
  ]`);
  expect(answers).toEqual([true, true, true, true, true, true]);
});

const sharedFiles: Readonly<Record<string, string>> = {
  ...hotFiles,
  "src/components/cart.ts": 'export const cart = $store({ n: 0 });\nexport const step = (): number => 1;\n',
  "src/components/buy.tsx": 'import { cart, step } from "./cart.ts";\nexport function Buy() {\n  return <button class="buy" onClick={() => (cart.n = cart.n + step())}>Buy</button>;\n}\n',
  "src/components/total.tsx": 'import { cart } from "./cart.ts";\nexport function Total() {\n  return <output class="cart">{cart.n}</output>;\n}\n',
  "src/components/badge.tsx": 'export function Badge({ n }: { n: number }) {\n  return <i class="badge" title={String(n)}>{n}</i>;\n}\n',
  "src/components/stepper.tsx": 'import { Badge } from "./badge.tsx";\nexport function Stepper() {\n  let n = $state(0);\n  return <p class="stepper"><button onClick={() => (n += 1)}>Step</button><Badge n={n} /></p>;\n}\n',
  "src/components/pick.tsx": `import type { Children } from "statosphere";
export const Pick = $context.live<{ at: string }>();
export function Picker({ children }: { children: Children }) {
  let at = $state("a");
  return <section class="picker"><Pick.Provider value={{ at }}>{children}</Pick.Provider></section>;
}
export function Choose() {
  const pick = $use(Pick);
  return <button class="choose" onClick={() => (pick.at = "b")}>{pick.at}</button>;
}
export function Shown() {
  const pick = $use(Pick);
  return <em class="shown">{pick.at}</em>;
}
`,
  "src/components/like.tsx": 'export function Like({ name }: { name: string }) {\n  let n = $state(0);\n  return <button class="like" onClick={() => (n += 1)}>{name + " " + n}</button>;\n}\n',
  "src/components/likes.tsx": 'import { Like } from "./like.tsx";\nexport function Likes() {\n  let names = $state(["a"]);\n  return <div><button class="more" onClick={() => (names = [...names, "b"])}>More</button>{names.map((name) => <p key={name}><Like name={name} /></p>)}</div>;\n}\n',
  "src/components/chip.tsx": 'export function Chip({ name }: { name: string }) {\n  let n = $state(0);\n  return <li class="chip" onClick={() => (n += 1)}>{name + " " + n}</li>;\n}\n',
  "src/components/chips.tsx": 'import { Chip } from "./chip.tsx";\nconst all = ["p", "q"];\nexport function Chips() {\n  let names = $state(["a"]);\n  let least = $state("");\n  return <div><button class="chips" onClick={() => { names = [...names, "b"]; least = "q"; }}>More</button><ul class="made">{names.map((name) => <Chip key={name} name={name} />)}</ul><ul class="kept">{all.filter((name) => name >= least).map((name) => <Chip key={name} name={name} />)}</ul></div>;\n}\n',
  "src/components/beat.tsx": 'import { cart } from "./cart.ts";\nimport { Pick } from "./pick.tsx";\nexport function Beat({ name }: { name: string }) {\n  const pick = $use(Pick);\n  $effect(() => {\n    const timer = setInterval(() => document.dispatchEvent(new CustomEvent("beat", { detail: name + 1 })), 20);\n    return () => clearInterval(timer);\n  });\n  return <s class="beat">{name + cart.n + pick.at}</s>;\n}\n',
  "src/components/beats.tsx": 'import { Beat } from "./beat.tsx";\nexport function Beats() {\n  let names = $state(["x"]);\n  return <div><button class="beats" onClick={() => (names = [...names, "y"])}>More</button>{names.map((name) => <p key={name}><Beat name={name} /></p>)}</div>;\n}\n',
  "src/pages/index.tsx": `import { Beats } from "../components/beats.tsx";
import { Buy } from "../components/buy.tsx";
import { Chips } from "../components/chips.tsx";
import { Counter } from "../components/counter.tsx";
import { Choose, Picker, Shown } from "../components/pick.tsx";
import { Likes } from "../components/likes.tsx";
import { Stepper } from "../components/stepper.tsx";
import { Total } from "../components/total.tsx";
export default function Home() {
  return (
    <main>
      <h1>Home</h1>
      <input aria-label="Name" />
      <Counter name="first" />
      <Buy />
      <Total />
      <Stepper />
      <Picker><Choose /><Shown /><Beats /></Picker>
      <Likes />
      <Chips />
    </main>
  );
}
`,
};

test("components that share a value still do after an edit to one of them, and to the module of the store (shared)", async ({ page }) => {
  const total = page.locator(".cart");
  const badge = page.locator(".badge");
  await page.locator(".buy").click();
  await expect(total).toHaveText("1");
  project.edit("src/components/total.tsx", "{cart.n}</output>", "{cart.n + 100}</output>");
  await expect(total).toHaveText("101");
  await page.locator(".buy").click();
  await expect(total).toHaveText("102");

  await page.locator(".stepper button").click();
  await expect(badge).toHaveText("1");
  project.edit("src/components/badge.tsx", "title={String(n)}", 'title={"n " + n}');
  await expect(badge).toHaveAttribute("title", /^n /);
  await page.locator(".stepper button").click();
  await expect(badge).toHaveText(/^[12]$/);
  await expect(badge).toHaveAttribute("title", /^n [12]$/);

  await page.locator(".choose").click();
  await expect(page.locator(".shown")).toHaveText("b");
  await replaced(page, ".picker", () => project.edit("src/components/pick.tsx", 'pick.at = "b"', 'pick.at = "c"'));
  await expect(page.locator(".shown")).toHaveText("b");
  await expect(page.locator(".choose")).toHaveText("b");
  await page.locator(".choose").click();
  await expect(page.locator(".shown")).toHaveText("c");

  project.edit("src/components/cart.ts", "=> 1", "=> 5");
  await expect.poll(async () => {
    const before = Number(await total.textContent());
    await page.locator(".buy").click();
    return Number(await total.textContent()) - before;
  }).toBe(5);
  expect(problems).toEqual([]);
});

test("an edit to a component that a list's rows hold reaches each row once (shared)", async ({ page }) => {
  const likes = page.locator(".like");
  await page.locator(".more").click();
  await likes.nth(1).click();
  await expect(likes).toHaveText(["a 0", "b 1"]);
  project.edit("src/components/like.tsx", "n += 1", "n += 10");
  await expect(likes).toHaveText(["a 0", "b 0"]);
  await likes.nth(0).click();
  await likes.nth(1).click();
  await likes.nth(1).click();
  await expect(likes).toHaveText(["a 10", "b 20"]);
  expect(problems).toEqual([]);
});

test("an edit to a component that is the row of a list and of a projection reaches both once, and one that breaks the row is reported (shared)", async ({ page }) => {
  const made = page.locator(".made .chip");
  const kept = page.locator(".kept .chip");
  await expect(made).toHaveText(["a 0"]);
  project.edit("src/components/chip.tsx", "n += 1", "n += 10");
  const countOf = async (): Promise<number> => Number((await kept.nth(1).textContent())?.slice(2));
  await expect.poll(async () => {
    const before = await countOf();
    await kept.nth(1).click();
    return (await countOf()) - before;
  }).toBe(10);
  await page.locator(".chips").click();
  await made.nth(0).click();
  await made.nth(1).click();
  await made.nth(1).click();
  await expect(made).toHaveText(["a 10", "b 20"]);
  await expect(page.locator(".kept .chip:visible")).toHaveText([/^q /]);
  project.edit("src/components/chip.tsx", "<li", "<><li");
  project.edit("src/components/chip.tsx", "</li>", "</li></>");
  await expect(page.locator("stato-overlay")).toContainText("SS1300");
  problems = [];
});

test("an edit stops what the rows of a list had started, and starts it again once (shared)", async ({ page }) => {
  const beats = page.locator(".beat");
  await page.locator(".beats").click();
  await page.locator(".buy").click();
  await expect(beats).toHaveText(["x1a", "y1a"]);
  await page.evaluate("globalThis.heard = new Set(); document.addEventListener('beat', (event) => globalThis.heard.add(event.detail))");
  await expect.poll(() => page.evaluate("[...globalThis.heard].sort().join()")).toBe("x1,y1");
  project.edit("src/components/beat.tsx", "name + 1", "name + 2");
  await expect.poll(() => page.evaluate("globalThis.heard.has('x2')")).toBe(true);
  await expect(beats).toHaveText(["x1a", "y1a"]);
  await page.evaluate("globalThis.heard.clear()");
  await expect.poll(() => page.evaluate("[...globalThis.heard].sort().join()")).toBe("x2,y2");
  expect(problems).toEqual([]);
});

test("an edit of a parent alone turns what it passes to into a live prop, and back (shared)", async ({ page }) => {
  const badge = page.locator(".badge");
  const step = page.locator(".stepper button");
  await step.click();
  await expect(badge).toHaveText("1");
  project.edit("src/components/stepper.tsx", "<Badge n={n} />", "<Badge n={7} />");
  await expect(badge).toHaveText("7");
  await step.click();
  await expect(badge).toHaveText("7");
  await expect(badge).not.toHaveAttribute("data-c");
  project.edit("src/components/stepper.tsx", "<Badge n={7} />", "<Badge n={n * 10} />");
  await expect(badge).toHaveAttribute("data-c");
  const before = Number(await badge.textContent());
  await step.click();
  await expect(badge).toHaveText(String(before + 10));
  expect(problems).toEqual([]);
});
