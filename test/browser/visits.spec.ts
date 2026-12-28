import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { chromium, expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import type { Flags } from "../../src/cli/args.ts";
import { findBrowser } from "../../src/cli/browser.ts";
import { look } from "../../src/cli/commands/look.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, repoRoot, writeSite } from "../helpers/site.ts";

test.skip(({ browserName }) => browserName !== "chromium", "stato look starts a browser of its own");
test.describe.configure({ mode: "default" });

const page = (body: string, before = ""): string => `${before}
export default function Page() {
  return <main>${body}</main>;
}
`;

const files: Record<string, string> = {
  ...devFiles,
  "stato.config.ts": 'export default { site: "https://example.com", links: "off", csp: { "connect-src": "\'self\' https://api.example https://down.example" } };\n',
  "src/stores/theme.ts": 'export const theme = $store({ dark: false }, { persist: "local", key: "theme" });\n',
  "src/components/parts.tsx": `import { theme } from "../stores/theme";
export function Theme() {
  return <button type="button" aria-pressed={theme.dark} onClick={() => (theme.dark = !theme.dark)}>Dark theme</button>;
}
export function Count() {
  let n = $state(0);
  return <button type="button" id="count" onClick={() => (n += 1)}>{\`Clicked \${n}\`}</button>;
}
export function Fields() {
  let said = $state("nothing");
  const say = (event: Event) => {
    const field = event.currentTarget as HTMLInputElement;
    said = \`\${field.name} \${field.type === "checkbox" ? field.checked : field.value}\`;
  };
  return (
    <form>
      <label>Name <input name="name" value="old" onInput={say} /></label>
      <label>Note <textarea name="note" onInput={say} /></label>
      <label>Amount <input name="amount" type="number" onInput={say} /></label>
      <label>Loud <input name="loud" type="range" min="0" max="10" onInput={say} /></label>
      <label>Day <input name="day" type="date" onChange={say} /></label>
      <label>Size <select name="size" onChange={say}><option value="s">Small</option><option value="l">Large</option></select></label>
      <label><input name="news" type="checkbox" onChange={say} style={{ position: "absolute", left: "-9999px" }} />Send news</label>
      <label>File <input name="file" type="file" /></label>
      <button type="button" disabled>Send</button>
      <output>{said}</output>
    </form>
  );
}
export function Keys() {
  let said = $state("");
  return <input aria-label="Keys" onKeyDown={(event) => (said += \`\${event.ctrlKey ? "Control+" : ""}\${event.shiftKey ? "Shift+" : ""}\${event.key} \`)} data-said={said} />;
}
export function Search() {
  let said = $state("nothing");
  const ask = async (url: string, init?: RequestInit) => {
    try {
      const answer = await fetch(url, init);
      said = \`\${answer.status} \${((await answer.json()) as { name: string }).name}\`;
    } catch {
      said = "broken";
    }
  };
  return (
    <div>
      <button type="button" onClick={() => ask("/api/film.json")}>Same</button>
      <button type="button" onClick={() => ask("https://api.example/film", { method: "POST", headers: { "content-type": "application/json", "x-key": "1" }, body: "{}" })}>Other</button>
      <button type="button" onClick={() => ask("https://down.example/")}>Down</button>
      <output>{said}</output>
    </div>
  );
}
export function Late() {
  let n = $state(0);
  return <button type="button" onClick={() => (n += 1)}>{\`Late \${n}\`}</button>;
}
export function Seen() {
  let n = $state(0);
  return <button type="button" onClick={() => (n += 1)}>{\`Seen \${n}\`}</button>;
}
export function Breaks() {
  return <button type="button" onClick={() => { throw new Error("the part is broken"); }}>Break</button>;
}
export function Asks() {
  let said = $state("");
  return <button type="button" onClick={() => { alert("Look"); said = confirm("Delete it?") ? "gone" : "kept"; }}>{\`Delete \${said}\`}</button>;
}
`,
  "src/pages/index.tsx": page(
    '<Theme /><Count /><a href="/fields/">Fields</a><a href="/fields/">Films</a><nav aria-label="Foot"><a href="/keys/">Films</a></nav><button type="button">Twice</button><a href="/#twice">Twice</a><p id="twice">Home</p>',
    'import { Count, Theme } from "../components/parts";',
  ),
  "src/pages/fields.tsx": page("<Fields />", 'import { Fields } from "../components/parts";'),
  "src/pages/keys.tsx": page("<Keys /><button type=\"button\">After</button>", 'import { Keys } from "../components/parts";'),
  "src/pages/search.tsx": page("<Search />", 'import { Search } from "../components/parts";'),
  "src/pages/late.tsx": page('<Late load="interact" /><div style={{ height: "4000px" }} /><Seen load="visible" />', 'import { Late, Seen } from "../components/parts";'),
  "src/pages/breaks.tsx": page("<Breaks />", 'import { Breaks } from "../components/parts";'),
  "src/pages/asks.tsx": page("<Asks />", 'import { Asks } from "../components/parts";'),
  "src/pages/covered.tsx": page('<button type="button">Under</button><div id="veil" style={{ position: "fixed", inset: 0 }} />'),
  "src/pages/wide.tsx": page('<p style={{ width: "1000px" }}>Long</p>'),
  "src/pages/menu.tsx": page('<details><summary>Menu</summary><p id="inside">Inside</p></details><p id="scheme">x</p><style>{"@media (prefers-color-scheme: dark) { #scheme { color: rgb(1, 2, 3); } }"}</style>'),
};

interface Visit {
  name: string;
  problems: { kind: string; message: string }[];
  notes: string[];
  pictures: string[];
}

interface Looked {
  code: number;
  out: string;
  visits: Visit[];
}

const name = "visits";
let root = "";
let written = 0;

async function lookAt(paths: readonly string[], flags: Flags = {}): Promise<Looked> {
  const lines: string[] = [];
  const code = await look(root, paths, flags, { out: (line) => lines.push(line), err: (line) => lines.push(line) });
  const out = lines.join("\n");
  return { code, out, visits: flags.report === "json" ? (JSON.parse(out) as Looked).visits : [] };
}

function visitsFile(body: string): string {
  written += 1;
  const file = `tools/visits-${written}.ts`;
  mkdirSync(join(root, dirname(file)), { recursive: true });
  writeFileSync(join(root, file), `import assert from "node:assert/strict";\nimport type { Visitor } from "statosphere";\nvoid assert;\n${body}`);
  return file;
}

const visit = (body: string, visitName = "one"): string => `export async function ${visitName}({ open, answer }: Visitor) {\n  void answer;\n${body}\n}\n`;

async function run(body: string, flags: Flags = {}): Promise<Visit> {
  const { visits } = await lookAt([visitsFile(visit(body))], { report: "json", ...flags });
  expect(visits).toHaveLength(1);
  return visits[0] as Visit;
}

const said = ({ problems }: Visit): string[] => problems.map(({ kind, message }) => `${kind}: ${message}`);

async function passes(body: string, flags: Flags = {}): Promise<Visit> {
  const done = await run(body, flags);
  expect(said(done)).toEqual([]);
  return done;
}

test.beforeAll(async () => {
  try {
    findBrowser();
  } catch {
    process.env.STATO_BROWSER = chromium.executablePath();
  }
  root = writeSite(name, files);
  const built = await build({ root });
  expect(built.ok, JSON.stringify(built.diagnostics)).toBe(true);
});

test.afterAll(() => removeSite(name));

test("a visit that throws before it waits for anything does not stop the others", async () => {
  const file = visitsFile(`export function atOnce() {\n  throw new Error("thrown at once");\n}\n${visit('  await open("/");', "later")}`);
  const { code, visits } = await lookAt([file], { report: "json" });
  expect(code).toBe(1);
  expect(visits.map((done) => [done.name, ...said(done)])).toEqual([["atOnce", expect.stringMatching(/^failed: Error: thrown at once|^failed: thrown at once/)], ["later"]]);
});

test("a visit that fails does not stop the others, and each is one line with its problems and pictures", async () => {
  const file = visitsFile(`export const about = "no visit";
${visit('  const page = await open("/");\n  await page.click("Dark theme");\n  await page.picture("dark");\n  await page.picture();', "theme")}
${visit('  await open("/");\n  assert.equal(1, 2);', "wrong")}
${visit('  await open("/");\n  throw new Error("two\\nlines");', "lines")}`);
  const { code, out } = await lookAt([file]);
  expect(code).toBe(1);
  expect(out).toMatch(/^-- {2}lines\n {4}failed: two\n {4} {2}lines \(tools\/visits-\d+\.ts:\d+\)\nok {2}theme {2}\S+theme-dark\.png {2}\S+theme\.png\n-- {2}wrong\n {4}failed: Expected values to be strictly equal:/);
  expect(out.split("\n").at(-1)).toBe("3 visits, 2 with problems.");
  const png = readFileSync(join(root, /\S+theme-dark\.png/.exec(out)?.[0] ?? ""));
  expect(png.toString("latin1", 1, 4)).toBe("PNG");
  expect(png.readUInt32BE(16)).toBe(1280);
});

test("visits are named after the file, and an unknown one is an error that lists them", async () => {
  const file = visitsFile(`${visit("", "first")}${visit("", "second")}${visit("", "third")}`);
  const { code, visits } = await lookAt([file, "third", "first"], { report: "json" });
  expect(code).toBe(0);
  expect(visits).toEqual(["third", "first"].map((each) => ({ name: each, problems: [], notes: [], pictures: [] })));
  await expect(lookAt([file, "fourth"])).rejects.toThrow(/no visit "fourth" in tools\/visits-\d+\.ts\. Visits: first, second, third\./);
});

test("a file that is missing, is broken or has no visit is an error", async () => {
  await expect(lookAt(["nowhere.ts"])).rejects.toThrow(/There is no file nowhere\.ts/);
  await expect(lookAt([visitsFile("export const a = 1;\n")])).rejects.toThrow(/exports no function/);
  await expect(lookAt([visitsFile('throw new Error("on load");\n')])).rejects.toThrow(/visits-\d+\.ts.*on load/s);
});

test("a target is found by its name, by its role and by a selector", async () => {
  await passes(`  const page = await open("/");
  await page.click("Clicked 0");
  await page.click({ name: "Clicked 1", role: "button" });
  await page.click({ css: "#count" });
  assert.equal(await page.text("#count"), "Clicked 3");
  await page.click({ name: "Twice", role: "link" });
  assert.equal(await page.run(() => location.hash), "#twice");
  await page.hover("Dark theme");
  assert.equal(await page.run(() => document.querySelector("button:hover")?.textContent), "Dark theme");
  assert.match(await page.text(), /Home/);`);
});

test("a name that is missing or stands twice is an error that lists what there is", async () => {
  const file = visitsFile(`${visit('  const page = await open("/");\n  await page.click("dark theme");', "a")}
${visit('  const page = await open("/");\n  await page.click("Films");', "b")}
${visit('  const page = await open("/");\n  await page.click({ css: "a" });', "c")}
${visit('  const page = await open("/");\n  await page.click({ css: ".none" });', "d")}
${visit('  const page = await open("/fields/");\n  await page.click("Send");', "e")}
${visit('  const page = await open("/covered/");\n  await page.click("Under");', "f")}
${visit('  const page = await open("/menu/");\n  await page.click({ css: "#inside" });', "g")}`);
  const { visits } = await lookAt([file], { report: "json" });
  const messages = visits.map((each) => said(each).join("\n"));
  expect(messages[0]).toMatch(/^failed: click: nothing a visitor can operate is named "dark theme"\. The page has: button "Dark theme", button "Clicked 0", link "Fields", link "Films", .*\(tools\/visits-\d+\.ts:\d+\)$/s);
  expect(messages[1]).toMatch(/2 elements are named "Films".*<a href="\/fields\/">.*<a href="\/keys\/"> in <nav aria-label="Foot">.*role.*css/s);
  expect(messages[2]).toMatch(/4 elements match a:/);
  expect(messages[3]).toMatch(/no element matches \.none/);
  expect(messages[4]).toMatch(/"Send" is disabled/);
  expect(messages[5]).toMatch(/"Under" is covered by <div id="veil"/);
  expect(messages[6]).toMatch(/#inside.*not visible: <p id="inside">/s);
});

test("fill replaces a text, picks an option and sets the fields that have a control of their own", async () => {
  await passes(`  const page = await open("/fields/");
  const said = () => page.text("output");
  await page.fill("Name", "Ada Löve");
  assert.equal(await said(), "name Ada Löve");
  await page.fill("Name", "");
  assert.equal(await said(), "name");
  await page.fill("Note", "a\\nb");
  assert.equal(await page.run(() => document.querySelector("textarea")?.value), "a\\nb");
  await page.fill("Amount", "12.5");
  assert.equal(await said(), "amount 12.5");
  await page.fill("Loud", "7");
  assert.equal(await said(), "loud 7");
  await page.fill("Day", "2026-12-28");
  assert.equal(await said(), "day 2026-12-28");
  await page.fill("Size", "Large");
  assert.equal(await said(), "size l");
  await page.fill("Size", "s");
  assert.equal(await said(), "size s");
  await page.click("Send news");
  assert.equal(await said(), "news true");`);
});

test("fill says what a field takes", async () => {
  const wrong = (target: string, value: string): string => `  await assert.rejects(page.fill("${target}", "${value}"), (error: Error) => { found.push(error.message); return true; });\n`;
  const file = visitsFile(visit(`  const page = await open("/fields/");\n  const found: string[] = [];\n${wrong("Size", "Huge")}${wrong("Day", "28 December")}${wrong("Loud", "11")}${wrong("Send news", "yes")}${wrong("File", "a.txt")}  throw new Error(found.join(" | "));`));
  const { out } = await lookAt([file]);
  expect(out).toMatch(/no option "Huge".*Small, Large.* \| .*"28 December".*2026-12-31.* \| .*"11".* \| .*click.* \| .*file/s);
});

test("keys are pressed with modifiers, and the focus moves", async () => {
  await passes(`  const page = await open("/keys/");
  await page.focus("Keys");
  await page.press("a");
  await page.press("Shift+ArrowLeft");
  await page.press("Control+Enter");
  await page.type("B 1");
  assert.equal(await page.run(() => (document.activeElement as HTMLElement).dataset.said), "a Shift+Shift Shift+ArrowLeft Control+Control Control+Enter B   1 ");
  assert.equal(await page.run(() => (document.activeElement as HTMLInputElement).value), "B 1");
  await page.press("Tab");
  assert.equal(await page.run(() => document.activeElement?.textContent), "After");
  await page.press("Shift+Tab");
  assert.equal(await page.run(() => document.activeElement?.getAttribute("aria-label")), "Keys");
  await assert.rejects(page.press("Escap"), /no key "Escap"/);`);
});

test("the pages of a visit share their storage as tabs do, and visits do not", async () => {
  const body = `  const one = await open("/");
  const two = await open("/");
  const pressed = () => document.querySelector("button")?.getAttribute("aria-pressed");
  assert.equal(await two.run(pressed), "false");
  await one.click("Dark theme");
  await two.until(() => document.querySelector("button")?.getAttribute("aria-pressed") === "true");
  await two.click("Dark theme");
  await one.until(() => document.querySelector("button")?.getAttribute("aria-pressed") === "false");
  await one.click("Dark theme");`;
  const { visits } = await lookAt([visitsFile(visit(body, "a") + visit(body, "b"))], { report: "json" });
  expect(visits.map(said)).toEqual([[], []]);
});

test("storage and session are there before the first script, once", async () => {
  await passes(`  const page = await open("/", { storage: { theme: JSON.stringify([1, { dark: true }]) }, session: { note: "a" } });
  const pressed = () => document.querySelector("button")?.getAttribute("aria-pressed");
  const note = () => sessionStorage.getItem("note");
  assert.equal(await page.run(pressed), "true");
  assert.equal(await page.run(note), "a");
  await page.click("Dark theme");
  await page.run(() => sessionStorage.setItem("note", "b"));
  await page.reload();
  assert.equal(await page.run(pressed), "false");
  assert.equal(await page.run(note), "b");
  const other = await open("/");
  assert.equal(await other.run(pressed), "false");
  assert.equal(await other.run(note), null);
  await assert.rejects(page.back(), /no page to go back to/);`);
});

test("a browser without script, a dark system and a width", async () => {
  await passes(`  const page = await open("/menu/", { script: false, dark: true, width: 390 });
  assert.equal(await page.text("#inside"), "");
  await page.click("Menu");
  assert.equal(await page.text("#inside"), "Inside");
  assert.equal(await page.run(() => innerWidth), 390);
  assert.equal(await page.until(() => getComputedStyle(document.querySelector("#scheme") as Element).color), "rgb(1, 2, 3)");
  const light = await open("/menu/");
  assert.notEqual(await light.run(() => getComputedStyle(document.querySelector("#scheme") as Element).color), "rgb(1, 2, 3)");
  const dead = await open("/", { script: false });
  await dead.click("Clicked 0");
  assert.equal(await dead.text("#count"), "Clicked 0");
  await dead.click("Fields");
  assert.equal(await dead.run(() => location.pathname), "/fields/");
  await dead.picture();`);
  await passes('  const page = await open("/");\n  assert.equal(await page.run(() => innerWidth), 500);', { width: 500 });
});

test("answer stands in for a server, on this origin and on another", async () => {
  const done = await passes(`  await answer("/api/", { body: { name: "Alien" } });
  const page = await open("/search/");
  await page.click("Same");
  assert.equal(await page.text("output"), "200 Alien");
  await answer("https://api.example/", { status: 503, body: '{ "name": "Busy" }', type: "application/json" });
  await answer("https://down.example/", { status: 0 });
  await page.click("Other");
  assert.equal(await page.text("output"), "503 Busy");
  await page.click("Down");
  assert.equal(await page.text("output"), "broken");
  await answer("/api/", { status: 404, body: { name: "None" } });
  await page.click("Same");
  assert.equal(await page.text("output"), "404 None");`);
  expect(done.notes).toEqual([]);
  expect(said(await run('  const page = await open("/search/");\n  await page.click("Same");'))).toEqual(["request: /api/film.json answered 404"]);
});

test("scripts lists what was requested, so a late one is seen to be late", async () => {
  await passes(`  const page = await open("/late/");
  const has = (part: string) => page.scripts().some((path) => path.startsWith("/_stato/") && path.includes(part));
  const texts = () => [...document.querySelectorAll("button")].map(({ textContent }) => textContent);
  assert.deepEqual([has("late"), has("seen")], [false, false], page.scripts().join());
  await page.click("Late 0");
  assert.deepEqual([has("late"), has("seen")], [true, false], page.scripts().join());
  await page.click("Seen 0");
  assert.equal(has("seen"), true);
  assert.deepEqual(await page.run(texts), ["Late 1", "Seen 1"]);`);
});

test("a click on a link, go, reload and back move the page", async () => {
  await passes(`  const page = await open("/");
  const path = () => location.pathname;
  await page.click("Fields");
  assert.equal(await page.run(path), "/fields/");
  await page.fill("Name", "Ada");
  await page.back();
  assert.equal(await page.run(path), "/");
  await page.click("Clicked 0");
  await page.go("/keys/");
  assert.equal(await page.run(path), "/keys/");
  await page.go("/keys/#there");
  await page.reload();
  assert.equal(await page.run(() => location.hash), "#there");`);
  expect(said(await run('  const page = await open("/");\n  await page.go("/nowhere/");'))).toEqual(["status: The server answered 404 for /nowhere/"]);
});

test("until says what it last saw", async () => {
  const [message = ""] = said(await run('  const page = await open("/");\n  await page.until((n: number) => document.querySelectorAll("h6").length > n, 0);'));
  expect(message).toMatch(/^failed: until: still false after 5 seconds: \(?n\)? *=> document\.querySelectorAll\("h6"\)\.length > n \(tools/);
  const outside = await run('  const page = await open("/");\n  const x = 1;\n  await page.run(() => x);');
  expect(said(outside)[0]).toMatch(/x is not defined.*nothing of the module around it/s);
});

test("a problem of a page fails the visit", async () => {
  expect(said(await run('  const page = await open("/breaks/");\n  await page.click("Break");'))).toEqual([expect.stringMatching(/^error: Error: the part is broken/)]);
  expect(said(await run('  await open("/wide/", { width: 390 });'))).toEqual([expect.stringMatching(/^wide: The page \/wide\/ is \d+ pixels wide in a window of 390\. The first element that sticks out is <p/)]);
});

test("a dialog of the browser is answered and noted", async () => {
  const { notes } = await passes('  const page = await open("/asks/");\n  await page.click({ css: "button" });\n  assert.equal(await page.text("button"), "Delete gone");');
  expect(notes).toEqual(['alert "Look" was closed', 'confirm "Delete it?" was answered with OK']);
  await passes('  const page = await open("/keys/");\n  await page.run(() => addEventListener("beforeunload", (event) => event.preventDefault()));\n  await page.focus("Keys");\n  await page.type("a");\n  await page.go("/");\n  assert.equal(await page.run(() => location.pathname), "/");');
});

test("an action that nobody waits for is a problem", async () => {
  expect(said(await run('  const page = await open("/");\n  void page.click("Clicked 0");'))).toEqual(["failed: click was not awaited. Write await before it."]);
  // Playwright fails a test for any rejected promise that nothing waits for, so this one has a process of its own.
  const file = visitsFile(visit('  const page = await open("/");\n  void page.press("Nokey");\n  await page.click("Clicked 0");'));
  const { status, stdout } = spawnSync(process.execPath, [join(repoRoot, "dist", "cli", "main.js"), "look", file], { cwd: root, encoding: "utf8" });
  expect(status).toBe(1);
  expect(stdout).toMatch(/^-- {2}one\n {4}failed: press: there is no key "Nokey"/);
});
