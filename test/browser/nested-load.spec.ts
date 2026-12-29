import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const parts = `import type { Children } from "statosphere";
import mark from "../mark.client";

export const Size = $context.live<{ size: string }>();

export function Day({ day, onPick }: { day: number; onPick?: (day: number) => void }) {
  let seen = $state(false);
  return <button type="button" class="day" data-seen={seen} onPointerEnter={() => (seen = true)} onClick={() => onPick?.(day)}>{day}</button>;
}
function Week({ children }: { children: Children }) {
  return <p>{children}</p>;
}
export function Month({ id = "month" }: { id?: string }) {
  let picked = $state(1);
  return (
    <div id={id}>
      <Week><Day day={1} onPick={(day) => (picked = day)} /></Week>
      <Day day={2} onPick={(day) => (picked = day)} />
      <i class="mark" use={mark}>mark</i>
      <output>{picked}</output>
    </div>
  );
}
export function Count({ id, children }: { id: string; children?: Children }) {
  let n = $state(0);
  return <section id={id}><button type="button" onClick={() => (n += 1)}>{n}</button>{children}</section>;
}
export function Deep() {
  let n = $state(0);
  return <div id="deep"><b onClick={() => (n += 1)}>{n}</b><Count id="touch" load="interact" /><Month id="inner" /></div>;
}
export function Sizes({ children }: { children: Children }) {
  let size = $state("m");
  return <form id="sizes"><Size.Provider value={{ size }}>{children}</Size.Provider></form>;
}
export function Pick() {
  const config = $use(Size);
  return <button type="button" id="pick" onClick={() => (config.size = config.size + "l")}>{config.size}</button>;
}
export function Many() {
  const config = $use(Size);
  let ids = $state(["a", "b"]);
  return <ul id="many" title={config.size} onClick={() => (ids = [...ids, "c"])}>{ids.map((id) => <li key={id}><Cell /></li>)}</ul>;
}
function Cell() {
  const config = $use(Size);
  return <b>{config.size}</b>;
}
function Noted() {
  let n = $state(3);
  return <u id="noted" use={mark} onClick={() => (n += 1)}>{n}</u>;
}
export function Notes() {
  let n = $state(0);
  return <div id="notes"><b onClick={() => (n += 1)}>{n}</b><Noted /></div>;
}
export function Host() {
  let n = $state(0);
  return <div id="host"><b onClick={() => (n += 1)}>{n}</b><Count id="now" load="eager"><Count id="kid" /></Count><i class="mark" id="marked" use={mark} load="eager">mark</i><Count id="then" /></div>;
}
export function Shown() {
  let on = $state(false);
  return <div><button type="button" id="show" onClick={() => (on = !on)}>show</button>{on && <button type="button" id="later">later</button>}</div>;
}
export function Group() {
  let n = $state(0);
  return <section id="group"><button type="button" id="grouped" onClick={() => (n += 1)}>{n}</button><Count id="list" load={{ interact: "grouped" }} /></section>;
}
export function Menu({ id, onPick }: { id: string; onPick?: (event: Event) => void }) {
  return <div id={id} popover="manual" onClick={(event) => onPick?.(event)}><Count id={id + "-count"} /><i class="mark" use={mark}>mark</i></div>;
}
function Row({ label }: { label: string }) {
  let n = $state(0);
  return <li><button type="button" onClick={() => (n += 1)}>{label + n}</button></li>;
}
export function Rows() {
  let ids = $state(["a", "b"]);
  return <ul id="rows" onDblClick={() => (ids = [...ids, "c"])}>{ids.map((id) => <Row key={id} label={id + "!"} />)}</ul>;
}
function Line({ item, onDrop }: { item: { id: string; text: string }; onDrop: () => void }) {
  let own = $state(0);
  return <button type="button" title={item.id} onClick={() => (own += 1)} onDblClick={onDrop}>{item.text + own}</button>;
}
export function Lines() {
  let items = $state([{ id: "a", text: "A" }, { id: "b", text: "B" }]);
  return <ul id="lines">{items.map((item) => <li key={item.id}><Line item={item} onDrop={() => (items = [])} /></li>)}</ul>;
}
function Frame({ children }: { children: Children }) {
  let n = $state(0);
  return <div id="frame" onDblClick={() => (n += 1)}><u>{n}</u>{children}</div>;
}
export function Nest() {
  let n = $state(0);
  return <div id="nest"><output>{n}</output><Frame load="visible"><Day day={7} onPick={(day) => (n = day)} /></Frame></div>;
}
const Tone = $context.live<{ tone: string }>();
export function Tones({ children }: { children?: Children }) {
  let tone = $state("low");
  return <Tone.Provider value={{ tone }}>{children}</Tone.Provider>;
}
export function Read({ id }: { id: string }) {
  const shared = $use(Tone);
  return <button type="button" id={id} onClick={() => (shared.tone += "+")}>{shared.tone}</button>;
}
function Ends() {
  let tone = $state("own");
  return <Tone.Provider value={{ tone }}><Read id="ends" /></Tone.Provider>;
}
export function Toned() {
  let n = $state(0);
  return <section id="toned"><i onClick={() => (n += 1)}>{n}</i><Tones><Read id="toned-read" /></Tones><Ends /></section>;
}
export function Fold() {
  let open = $state(false);
  return <div id="fold"><button type="button" id="open" onClick={() => (open = !open)}>open</button>{open && <Month id="folded" />}</div>;
}
`;
const split = `export const sizes = ["s", "m"];
export const bag = $store({ n: 0 });
export default function sum(a: number, b: number) { return a + b; }
export function Late() {
  return <button type="button" id="late" onClick={() => (bag.n = sum(bag.n, sizes.length))}>{bag.n}</button>;
}
export function Early() {
  let n = $state(0);
  return <button type="button" id="early" onClick={() => (n = sum(n, 1))}>{n}</button>;
}
`;
const reader = `import sum, { bag, sizes } from "./split";
export function Reader() {
  let n = $state(0);
  return <button type="button" id="reader" onClick={() => (n = sum(bag.n, sizes.length))}>{n + " " + bag.n}</button>;
}
`;
const page = (jsx: string): string =>
  `import { Count, Deep, Fold, Group, Host, Lines, Many, Menu, Month, Nest, Notes, Pick, Rows, Shown, Sizes, Toned } from "../components/parts";\nvoid [Count, Deep, Fold, Group, Host, Lines, Many, Menu, Shown, Month, Nest, Notes, Pick, Rows, Sizes, Toned];\nexport default function Page() {\n  return <main>${jsx}</main>;\n}\n`;
const far = '<div style="height: 3000px">Far above</div>';
const files: Readonly<Record<string, string>> = {
  ...devFiles,
  "src/mark.client.ts": 'export default (root: HTMLElement) => {\n  root.title = root.closest("[id]")?.hasAttribute("data-enhanced") ? "after" : "before";\n};\n',
  "src/components/parts.tsx": parts,
  "src/popup.client.ts": 'export default (root: HTMLElement) => {\n  root.title = root.matches(":popover-open") ? "open" : "closed";\n};\n',
  "src/pages/popup.tsx": `import popup from "../popup.client";
import { Count } from "../components/parts";
function Select() {
  const id = $id();
  return <div><button type="button" id={id} class="trigger" popovertarget={id + "-list"}>Choose</button><div id={id + "-list"} class="list" popover="auto" use={popup} load={{ interact: id }}>list</div></div>;
}
export default () => <main><Select /><button type="button" id="other">Other</button><Count id="by" load={{ interact: "other" }} /><Count id="itself" load={{ interact: "other" }} /><Count id="own" load="interact" /><p style="margin-top: 20rem">end</p></main>;
`,
  "src/lib/c.ts": 'export const c = (text: string): string => "c" + text;\n',
  "src/lib/b.ts": 'import { c } from "./c";\nexport const b = (text: string): string => "b" + c(text);\n',
  "src/lib/a.ts": 'import { b } from "./b";\nexport const a = (text: string): string => "a" + b(text);\n',
  ...Object.fromEntries(
    ["a", "a", "b", "c"].map((name, index) => [
      `src/components/field${index}.tsx`,
      `import { ${name} } from "../lib/${name}";
export function Field${index}({ id }: { id: string }) {
  let n = $state(0);
  return <button type="button" id={id} onClick={() => (n += 1)}>{${name}(String(n))}</button>;
}
`,
    ]),
  ),
  "src/pages/dialog.tsx": `import { Field0 } from "../components/field0";
import { Field1 } from "../components/field1";
import { Field2 } from "../components/field2";
import { Field3 } from "../components/field3";
const never = { media: "(max-width: 1px)" };
export default () => <main style="padding-top: 20rem"><button type="button" id="get" command="show-modal" commandfor="code">Get Code</button><dialog id="code"><Field0 id="field" load={{ interact: "get" }} /></dialog><Field1 id="f1" load={never} /><Field2 id="f2" load={never} /><Field3 id="f3" load={never} /></main>;
`,
  "src/components/split.tsx": split,
  "src/components/reader.tsx": reader,
  "src/pages/split.tsx": 'import { Early, Late } from "../components/split";\nimport { Reader } from "../components/reader";\nexport default () => <main><Early /><Reader /><Late load="interact" /></main>;\n',
  "src/pages/index.tsx": page(`${far}<Month load="visible" />`),
  "src/pages/deep.tsx": page(`${far}<Deep load="visible" />`),
  "src/pages/both.tsx": page('<Month /><Month id="late" load="interact" />'),
  "src/pages/twice.tsx": page('<button type="button" id="go">Go</button><Month /><Month id="late" load="interact" /><Count id="once" /><Count id="again" load="interact" /><Count id="by" load={{ interact: "go" }} />'),
  "src/pages/host.tsx": page('<Host load={{ media: "(max-width: 1px)" }} />'),
  "src/pages/shown.tsx": page('<Shown /><Count id="list" load={{ interact: "later" }} />'),
  "src/pages/group.tsx": page('<p style="height: 10rem">Above</p><Group load="interact" />'),
  "src/pages/menu.tsx": page('<Menu id="menu" load="visible" />'),
  "src/pages/menus.tsx": page('<Notes /><Count id="eager" /><Menu id="menu" load="visible" />'),
  "src/pages/rows.tsx": page('<Rows load="interact" />'),
  "src/pages/lines.tsx": page('<Lines load="interact" />'),
  "src/pages/toned.tsx": page('<Toned load="interact" />'),
  "src/pages/nest.tsx": page('<Nest load="interact" />'),
  "src/pages/child.tsx": page('<Count id="never" load={{ media: "(max-width: 1px)" }}><Count id="child" /></Count>'),
  "src/pages/context.tsx": page('<Sizes load="interact"><Pick /><Many /><Count id="beside" /></Sizes>'),
  "src/pages/notes.tsx": page('<Notes load="interact" />'),
  "src/pages/fold.tsx": page('<Fold load="interact" />'),
};

let site = "";
let served: StaticServer;
let project: DevProject;

test.describe.configure({ mode: "serial" });
test.beforeAll(async ({ browserName }, info) => {
  site = `nested-load-${browserName}-${info.workerIndex}`;
  const root = writeSite(site, files);
  expect((await build({ root })).diagnostics).toEqual([]);
  served = await startStaticServer({ root: join(root, "dist"), port: 0, level: 1 });
  project = await openDev(root);
});
test.afterAll(async () => {
  await served.close();
  await project.close();
  removeSite(site);
});

let problems: string[] = [];
test.afterEach(() => expect(problems.splice(0)).toEqual([]));

const started = (page: Page, selector: string) => expect(page.locator(selector)).toHaveAttribute("data-enhanced", "");
const asleep = (page: Page, selector: string) => expect(page.locator(selector)).not.toHaveAttribute("data-enhanced");

for (const where of ["build", "dev"] as const) {
  const open = async (page: Page, path = ""): Promise<{ scripts: string[]; errors: string[] }> => {
    const scripts: string[] = [];
    const errors: string[] = [];
    page.on("request", (request) => {
      if (/parts|mark|chunk-/.test(request.url())) scripts.push(request.url());
    });
    page.on("pageerror", (error) => errors.push(error.message));
    if (where === "build") {
      await page.addInitScript(`{
        const seen = new WeakSet();
        new MutationObserver((records) => {
          for (const { target } of records) seen.has(target) ? reportError(new Error(target.id + " started twice")) : seen.add(target);
        }).observe(document, { attributeFilter: ["data-enhanced"], subtree: true });
      }`);
      problems = errors;
    }
    await page.goto(`${where === "build" ? served.url : project.url}${path}`);
    // Long enough for a script that should not be asked for.
    await page.waitForTimeout(300);
    return { scripts, errors };
  };
  // Clicks in the task that follows the start, before anything else can run.
  const clickAtStart = (page: Page, root: string, target: string): Promise<void> =>
    page.evaluate(`void new MutationObserver(() => document.querySelector(${JSON.stringify(target)}).click()).observe(document.querySelector(${JSON.stringify(root)}), { attributeFilter: ["data-enhanced"] })`);

  test.describe(where, () => {
    test("a provider with no element in a late component starts before what reads it", async ({ page }) => {
      const { errors } = await open(page, "toned/");
      await page.waitForTimeout(200);
      await asleep(page, "#toned-read");
      await page.locator("#toned").hover();
      await started(page, "#ends");
      await page.locator("#toned-read").click();
      await expect(page.locator("#toned-read")).toHaveText("low+");
      await page.locator("#ends").click();
      await expect(page.locator("#ends")).toHaveText("own+");
      expect(errors).toEqual([]);
    });

    test("what stands in a late component is fetched with it and takes a click straight after its start", async ({ page }) => {
      const { scripts, errors } = await open(page);
      if (where === "build") expect(scripts).toEqual([]);
      for (const day of [0, 1]) await expect(page.locator(".day").nth(day)).not.toHaveAttribute("data-enhanced");
      await clickAtStart(page, "#month", ".day:nth-child(2)");
      await page.locator("#month").scrollIntoViewIfNeeded();
      await expect(page.locator("output")).toHaveText("2");
      await page.locator(".day").first().click();
      await expect(page.locator("output")).toHaveText("1");
      await expect(page.locator(".mark")).toHaveAttribute("title", "after");
      expect(errors).toEqual([]);
    });

    test("one with a load of its own keeps it, but not before the outer one, and the rest starts at any depth", async ({ page }) => {
      await open(page, "deep/");
      await page.locator("#touch").dispatchEvent("pointerenter");
      await page.waitForTimeout(200);
      await asleep(page, "#touch");
      await page.locator("#deep").scrollIntoViewIfNeeded();
      await started(page, "#inner .day >> nth=1");
      await asleep(page, "#touch");
      await page.locator("#touch").hover();
      await started(page, "#touch");
      await page.locator("#inner .day").nth(1).click();
      await expect(page.locator("#inner output")).toHaveText("2");
    });

    test("a component that is eager elsewhere is there at once, and its places in a late one wait", async ({ page }) => {
      await open(page, "both/");
      await started(page, "#month .day >> nth=1");
      await asleep(page, "#late");
      for (const day of [0, 1]) await asleep(page, `#late .day >> nth=${day}`);
      await page.locator("#late output").hover();
      await started(page, "#late .day >> nth=1");
      await page.locator("#late .day").nth(1).click();
      await expect(page.locator("#late output")).toHaveText("2");
    });

    test("a late root whose code is there already starts once, whatever touches it", async ({ page }) => {
      await open(page, "twice/");
      await page.locator("#again button").click();
      await expect(page.locator("#again button")).toHaveText("1");
      await page.locator("#go").click();
      await started(page, "#by");
      await page.locator("#go").focus();
      await page.locator("#by button").click();
      await expect(page.locator("#by button")).toHaveText("1");
    });

    test("one that is written as eager does not wait for the late component around it", async ({ page }) => {
      await open(page, "host/");
      await started(page, "#now");
      await page.locator("#now > button").click();
      await expect(page.locator("#now > button")).toHaveText("1");
      await expect(page.locator("#marked")).toHaveAttribute("title", "before");
      for (const id of ["host", "kid", "then"]) await asleep(page, `#${id}`);
    });

    test("a trigger that comes after the page has loaded starts what names it", async ({ page }) => {
      await open(page, "shown/");
      await page.locator("#show").click();
      await asleep(page, "#list");
      await page.locator("#later").hover();
      await started(page, "#list");
    });

    test("a part that is opened without its trigger starts when it is touched itself", async ({ page }) => {
      await page.mouse.move(5, 600);
      await open(page, "popup/");
      await page.locator("#itself button").hover();
      await started(page, "#itself");
      await asleep(page, "#by");
      await page.evaluate("document.querySelector('.list').showPopover()");
      await expect(page.locator(".list")).not.toHaveAttribute("title");
      await page.locator(".list").hover();
      await expect(page.locator(".list")).toHaveAttribute("title", "open");
    });

    for (const path of ["menu/", "menus/"]) {
      test(`what waits for a component with nothing to start itself starts with its \`load\`, ${path}`, async ({ page }) => {
        await open(page, path);
        await asleep(page, "#menu-count");
        await expect(page.locator("#menu .mark")).not.toHaveAttribute("title");
        await page.evaluate("document.querySelector('#menu').showPopover()");
        // The observer of `visible` reports with a frame, and WebKit on Linux may draw the first one seconds late.
        await page.evaluate("new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))");
        const state = (): Promise<string> => page.evaluate("[document.querySelector('#menu'), document.querySelector('#menu-count')].map((root) => root.hasAttribute('data-enhanced') + ' ' + root.getClientRects().length).join()");
        await expect.poll(state).toBe("true 1,true 1");
        await page.locator("#menu-count button").click();
        await expect(page.locator("#menu-count button")).toHaveText("1");
        await expect(page.locator("#menu .mark")).toHaveAttribute("title", "after");
      });
    }

    test("the rows of a late list start after it, with what it gives them", async ({ page }) => {
      await open(page, "rows/");
      await asleep(page, "#rows");
      await page.locator("#rows button").first().hover();
      await started(page, "#rows");
      await page.locator("#rows button").first().click();
      await expect(page.locator("#rows button")).toHaveText(["a!1", "b!0"]);
    });

    test("one that a late component gives to another late one is fetched with the first", async ({ page }) => {
      await open(page, "nest/");
      await asleep(page, "#nest .day");
      await clickAtStart(page, "#nest", "#nest .day");
      await page.locator("#nest > output").hover();
      await expect(page.locator("#nest > output")).toHaveText("7");
    });

    test("the first hover of a trigger in the same late component counts", async ({ page }) => {
      await page.mouse.move(5, 5);
      await open(page, "group/");
      await page.locator("#grouped").hover();
      await started(page, "#group");
      await started(page, "#list");
    });

    test("a module whose components start apart keeps one scope for them and for those that import from it", async ({ page }) => {
      const { errors } = await open(page, "split/");
      await page.locator("#early").click();
      await expect(page.locator("#early")).toHaveText("1");
      await asleep(page, "#late");
      await page.locator("#late").hover();
      await started(page, "#late");
      await page.locator("#late").click();
      await expect(page.locator("#late")).toHaveText("2");
      await expect(page.locator("#reader")).toHaveText("0 2");
      await page.locator("#reader").click();
      await expect(page.locator("#reader")).toHaveText("4 2");
      expect(errors).toEqual([]);
    });

    test("a hidden popup loads when its trigger is used, and its behaviour sees that it is open", async ({ page }) => {
      await page.route(/popup/, async (route) => {
        if (route.request().resourceType() === "script") await new Promise((done) => setTimeout(done, 300));
        await route.continue();
      });
      await open(page, "popup/");
      await page.mouse.move(5, 600);
      const list = page.locator(".list");
      await expect(list).not.toHaveAttribute("title");
      await page.locator(".trigger").click();
      await expect(list).toBeVisible();
      await expect(list).toHaveAttribute("title", "open");
      await page.keyboard.press("Escape");
      for (const id of ["by", "own"]) await asleep(page, `#${id}`);
      await page.locator("#other").hover();
      await started(page, "#by");
      await asleep(page, "#own");
      await page.locator("#own").hover();
      await started(page, "#own");
    });

    if (where === "build") {
      test("a late component costs one round trip however deep its chunks are, and a click straight after the hover opens its dialog", async ({ page }) => {
        const held: (() => void)[] = [];
        let isOpen = false;
        await page.route(/\.js$/, async (route) => {
          // WebKit asks again for a module that is on its way, which the cache answers on a real host.
          if (!isOpen) await new Promise<void>((done) => held.push(done));
          await route.continue();
        });
        const { errors } = await open(page, "dialog/");
        expect(held.length).toBe(0);
        await page.locator("#get").hover();
        await page.locator("#get").click();
        await expect.poll(() => held.length).toBe(4);
        await expect(page.locator("dialog")).toBeVisible();
        isOpen = true;
        for (const release of held) release();
        await started(page, "#field");
        await page.locator("#field").click();
        await expect(page.locator("#field")).toHaveText("abc1");
        await asleep(page, "#f1");
        expect(errors).toEqual([]);
      });
    }

    test("a child that takes nothing from a late component does not wait for it", async ({ page }) => {
      await open(page, "child/");
      await started(page, "#child");
      await page.locator("#child button").click();
      await expect(page.locator("#child button")).toHaveText("1");
      await asleep(page, "#never");
    });

    test("a reader waits for a late provider, and a child beside it does not", async ({ page }) => {
      const { errors } = await open(page, "context/");
      await started(page, "#beside");
      await asleep(page, "#pick");
      await page.locator("#sizes").dispatchEvent("pointerenter");
      await started(page, "#pick");
      await page.locator("#pick").click();
      await expect(page.locator("#pick")).toHaveText("ml");
      await expect(page.locator("#many b")).toHaveText(["ml", "ml"]);
      await page.locator("#many").click();
      await expect(page.locator("#many b")).toHaveText(["ml", "ml", "ml"]);
      expect(errors).toEqual([]);
    });

    test("a behaviour on the root of one that waits comes after both", async ({ page }) => {
      const { scripts } = await open(page, "notes/");
      if (where === "build") expect(scripts).toEqual([]);
      await expect(page.locator("#noted")).not.toHaveAttribute("title");
      await clickAtStart(page, "#notes", "#noted");
      await page.locator("#notes b").hover();
      await expect(page.locator("#noted")).toHaveAttribute("title", "after");
      await expect(page.locator("#noted")).toHaveText("4");
    });

    test("one in a branch of a late component starts when that shows it", async ({ page }) => {
      await open(page, "fold/");
      await page.locator("#fold").hover();
      await started(page, "#fold");
      await page.locator("#open").click();
      await started(page, "#folded .day >> nth=1");
      await page.locator("#folded .day").nth(1).click();
      await expect(page.locator("#folded output")).toHaveText("2");
    });
  });
}

test("what stands in a late component whose script does not arrive starts all the same", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route(/parts_fold/, (route) => route.abort());
  await page.route(/parts_month/, (route) => route.abort());
  await page.goto(served.url);
  await page.locator("#month").scrollIntoViewIfNeeded();
  await started(page, ".day >> nth=1");
  await asleep(page, "#month");
  expect(errors.length).toBeGreaterThan(0);
});

test("the rows of a late list whose script does not arrive hold data of their own", async ({ page }) => {
  let stopped = 0;
  await page.route(/parts_lines/, (route) => {
    stopped += 1;
    return route.abort();
  });
  await page.goto(`${served.url}lines/`);
  await page.locator("#lines").hover();
  await started(page, "#lines button >> nth=1");
  await page.locator("#lines button").nth(1).click();
  await expect(page.locator("#lines button").nth(1)).toHaveText("B1");
  await asleep(page, "#lines");
  expect(stopped).toBe(1);
});

for (const path of ["menu", "group"] as const) {
  test(`an edit that takes the \`load\` away starts what waited for it, ${path}`, async ({ page }) => {
    const [inner, load] = path === "menu" ? ["#menu-count", ' load="visible"'] : ["#group", ' load="interact"'];
    await page.goto(`${project.url}${path}/`);
    await page.waitForTimeout(300);
    await asleep(page, inner);
    const file = `src/pages/${path}.tsx`;
    project.edit(file, load, "");
    await started(page, inner);
    await page.locator(`${inner} button`).first().dispatchEvent("click");
    await expect(page.locator(`${inner} button`).first()).toHaveText("1");
  });
}
