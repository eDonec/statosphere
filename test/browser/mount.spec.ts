import { expect, type Page, test } from "@playwright/test";
import { type MountPage, openMountPage } from "../helpers/mount-page.ts";

let served: MountPage;
let problems: string[] = [];

test.beforeAll(async ({ browserName }, info) => {
  test.setTimeout(60_000);
  served = await openMountPage(`mount-${browserName}-${info.workerIndex}`);
});
test.afterAll(() => served.close());

test.beforeEach(async ({ page }) => {
  problems = [];
  page.on("pageerror", (error) => problems.push(error.message));
  await page.goto(served.url);
  await page.waitForFunction("globalThis.kit !== undefined");
});
test.afterEach(() => expect(problems).toEqual([]));

const run = <T>(page: Page, code: string): Promise<T> => page.evaluate(`(async () => { const { kit } = globalThis; const { show, hole, mounts } = kit; const at = document.querySelector("#at"); ${code} })()`) as Promise<T>;
const errors = (page: Page): Promise<string[]> => run(page, "return kit.errors");
const attached = (page: Page, count: number) => expect(page.locator("[data-enhanced]")).toHaveCount(count);
// `update` settles once the content is in place, and new parts start after that.
const started = (page: Page) => expect(page.locator("[data-c]:not([data-enhanced])")).toHaveCount(0);

test.describe("what a mount shows", () => {
  test("is in place when the call has run, without what was in the element, and attaches after", async ({ page }) => {
    const [now, inside] = await run<[string, string]>(page, 'const m = show("Hero", { title: "One", count: "bread" }); const now = at.querySelector("h2").textContent; await m; return [now, at.textContent]');
    expect(now).toBe("One");
    expect(inside).not.toContain("before");
    await attached(page, 1);
    await page.locator(".counter").click();
    await expect(page.locator(".counter")).toHaveText("1");
    await expect(page.locator("#at img").first()).toHaveAttribute("src", /^\/blocks\/logo-[A-Z0-9]{8}\.svg$/);
  });

  test("a script gives an imported picture the address the markup gives it", async ({ page }) => {
    await run(page, 'await show("Hero", { count: "bread" })');
    await attached(page, 1);
    for (let click = 0; click < 3; click += 1) await page.locator(".counter").click();
    await expect(page.locator(".counter")).toHaveAttribute("title", (await page.locator("#at img").getAttribute("src")) as string);
  });

  test("a row of a table keeps its tag in a table", async ({ page }) => {
    expect(await run(page, 'const body = document.createElement("table").createTBody(); at.append(body.parentNode); const m = await show("Row", { text: "a" }, body); await m.update({ text: "b" }); return body.innerHTML')).toBe("<tr><td>b</td></tr>");
  });

  test("ids differ between two mounts and stay from one update to the next", async ({ page }) => {
    const [one, two, again] = await run<string[]>(page, 'const m = await show("Ids", {}); await show("Ids", {}, document.querySelector("#other")); const id = (s) => document.querySelector(s + " input").id; const first = [id("#at"), id("#other")]; await m.update({}); return [...first, id("#at")]');
    expect(one).not.toBe(two);
    expect(again).toBe(one);
  });

  test("a script of the author does not run, and noscript holds text", async ({ page }) => {
    const asked: string[] = [];
    page.on("request", (request) => asked.push(new URL(request.url()).pathname));
    expect(await run(page, 'await show("Quiet", {}); return [globalThis.ran, at.querySelector("noscript").children.length, at.querySelector("noscript").textContent.includes("never.png")]')).toEqual([undefined, 0, true]);
    await page.waitForTimeout(100);
    expect(asked).not.toContain("/never.png");
  });

  test("what is typed before the scripts of a mount arrive is kept, and reaches the state", async ({ page }) => {
    let release = (): void => {};
    const held = new Promise<void>((done) => {
      release = done;
    });
    await page.route(/\/blocks\/.*\.js/, async (route) => {
      await held;
      await route.continue();
    });
    await run(page, 'void show("Draft", {})');
    await page.locator(".draft input").fill("early");
    await expect(page.locator(".draft output")).toHaveText("");
    release();
    await expect(page.locator(".draft output")).toHaveText("early");
    await expect(page.locator(".draft input")).toHaveValue("early");
    await page.locator(".draft input").pressSequentially("!");
    await expect(page.locator(".draft output")).toHaveText("early!");
  });

  test("a component under a context gets it, whichever chunk comes first", async ({ page }) => {
    await page.route(/shared_tonebox/, async (route) => {
      await new Promise((done) => setTimeout(done, 200));
      await route.continue();
    });
    await run(page, 'await show("Toned", {})');
    await attached(page, 2);
    await page.locator(".louder").click();
    await expect(page.locator(".tone")).toHaveText("high");
    expect(await errors(page)).toEqual([]);
  });

  test("a provider with no element of its own passes on state of its parent, before and after an update", async ({ page }) => {
    await run(page, 'mounts.push(await show("Holder", { note: "one" }))');
    await expect(async () => {
      await page.locator(".held-button").click();
      await expect(page.locator(".held-state")).toHaveText("true", { timeout: 200 });
    }).toPass();
    await run(page, 'await mounts[0].update({ note: "one" })');
    await expect(page.locator(".held-state")).toHaveText("true");
    await run(page, 'await mounts[0].update({ note: "two" })');
    await expect(page.locator(".holder h3")).toHaveText("two");
    await expect(page.locator(".held-state")).toHaveText("false");
    await started(page);
    await page.locator(".held-button").click();
    await expect(page.locator(".held-state")).toHaveText("true");
    expect(await errors(page)).toEqual([]);
  });

  test("the parts of a component without an element follow the value of its parent, before and after an update", async ({ page }) => {
    await run(page, 'mounts.push(await show("Chooser", { note: "one" }))');
    const parts = page.locator(".picked");
    await expect(async () => {
      await page.locator(".pick").click();
      await expect(parts.first()).toHaveText(/^a!+$/, { timeout: 200 });
    }).toPass();
    await expect(parts.nth(1)).toHaveText("none");
    await run(page, 'await mounts[0].update({ note: "two" })');
    await expect(parts).toHaveText(["a", "none"]);
    await expect(parts.first()).toHaveAttribute("title", "two");
    await started(page);
    await page.locator(".pick").click();
    await expect(parts).toHaveText(["a!", "none"]);
    expect(await errors(page)).toEqual([]);
  });

  test("a root and a tag chosen in the build are chosen for each mount, and again by an update", async ({ page }) => {
    await run(page, 'mounts.push(await show("Chosen", {}))');
    await expect(page.locator(".hint")).toHaveCount(0);
    await expect(async () => {
      await page.locator(".loud").click();
      await expect(page.locator(".quietly")).not.toHaveText("plain 0", { timeout: 200 });
    }).toPass();
    await run(page, 'await mounts[0].update({ note: "now" })');
    await expect(page.locator(".hint")).toHaveText("now 0");
    await started(page);
    await page.locator(".quietly").click();
    await page.locator(".loud").click();
    await expect(page.locator(".hint")).toHaveText("now 2");
    await expect(page.locator(".loud")).toHaveText("press 2");
    expect(await errors(page)).toEqual([]);
  });

  test("a component that waits for its strategy starts after the context around it, however slow that is", async ({ page }) => {
    await page.route(/shared_tonebox/, async (route) => {
      await new Promise((done) => setTimeout(done, 400));
      await route.continue();
    });
    await run(page, 'await show("TonedLater", {})');
    await attached(page, 2);
    await page.locator(".louder").click();
    await expect(page.locator(".tone")).toHaveText("high");
    expect(await errors(page)).toEqual([]);
  });

  test("what stands in a component that only passes its `load` on starts with it", async ({ page }) => {
    await run(page, 'await show("TonesLater", {})');
    await expect(page.locator('[data-c^="-"]')).toHaveCount(1);
    await page.waitForTimeout(100);
    await attached(page, 0);
    await page.locator(".tone").hover();
    await attached(page, 3);
    await page.locator(".louder").click();
    await expect(page.locator(".tone")).toHaveText("high");
    expect(await errors(page)).toEqual([]);
  });

  test("a script in a drawing does not run either, first or after an update", async ({ page }) => {
    const [same, size] = await run<[boolean, string]>(page, 'const m = await show("Drawn", { src: "/kit.js", size: "1" }); await m.update({ src: "/kit.js?2", size: "2" }); await new Promise((done) => setTimeout(done, 300)); return [globalThis.kit === kit, at.querySelector("circle").getAttribute("r")]');
    expect([same, size]).toEqual([true, "2"]);
  });

  test("a store is shared by the mounts of a window, and a removed reader leaves it", async ({ page }) => {
    await run(page, 'await show("Adder", {}); mounts.push(await show("Shown", {}, document.querySelector("#other")))');
    await attached(page, 2);
    await page.locator(".adder").click();
    await expect(page.locator(".shown")).toHaveText("1");
    await run(page, "globalThis.old = document.querySelector('.shown'); mounts[0].dispose()");
    await page.locator(".adder").click();
    expect(await run(page, "await null; return globalThis.old.textContent")).toBe("1");
  });

  test("a component in a branch starts when it is shown, pauses while it is hidden and is stopped once when the mount goes", async ({ page }) => {
    await run(page, 'mounts.push(await show("Reveal", { name: "a" }))');
    await attached(page, 1);
    const open = page.locator(".fold-open");
    await open.click();
    await attached(page, 3);
    await expect(page.locator(".note")).toHaveText("A! 0");
    await page.locator(".note").click();
    await open.click();
    await expect(page.locator(".note")).toHaveCount(0);
    await open.click();
    await expect(page.locator(".note")).toHaveText("A!!! 1");
    await run(page, "globalThis.log.length = 0");
    await open.click();
    await expect.poll(() => run(page, "return globalThis.log.filter((line) => line === 'end folded')")).toEqual(["end folded"]);
    await run(page, "globalThis.log.length = 0; mounts[0].dispose()");
    await page.waitForTimeout(60);
    expect(await run(page, "return globalThis.log")).toEqual([]);
  });

  test("a component whose root is another one starts and stops with it", async ({ page }) => {
    await run(page, 'mounts.push(await show("Titled", { text: "a" }))');
    await attached(page, 1);
    const titled = page.locator(".titled");
    await titled.click();
    await titled.click();
    await expect(titled).toHaveText("a++");
    await expect(titled).toHaveAttribute("title", "2");
    await run(page, "globalThis.log = []; mounts[0].dispose()");
    expect(await run<string[]>(page, "return globalThis.log.sort()")).toEqual(["end pressed", "end titled"]);
  });

  test("a component waits for its load strategy", async ({ page }) => {
    await run(page, 'await show("Lazy", { label: "far" })');
    await page.waitForTimeout(100);
    await attached(page, 0);
    await page.locator(".counter").scrollIntoViewIfNeeded();
    await attached(page, 1);
  });
});

test.describe("an update", () => {
  test("keeps the elements and the state of what did not change, and resets a live root whose HTML did", async ({ page }) => {
    await run(page, 'mounts.push(await show("Hero", { title: "One", count: "bread" })); globalThis.h = at.querySelector("h2"); globalThis.c = at.querySelector(".counter")');
    await attached(page, 1);
    await page.locator(".counter").click();
    expect(await run(page, 'await mounts[0].update({ title: "Two", look: "dark", count: "bread" }); return [at.querySelector("h2") === globalThis.h, globalThis.h.textContent, at.firstChild.className, at.querySelector(".counter") === globalThis.c]')).toEqual([true, "Two", "hero dark", true]);
    await expect(page.locator(".counter")).toHaveText("1");
    expect(await run(page, 'mounts[0].update({ title: "Two", look: "dark", count: "buns" }); return [at.querySelector(".counter").textContent, at.querySelector(".counter").dataset.enhanced]')).toEqual(["0", ""]);
    await page.locator(".counter").click();
    await expect(page.locator(".counter")).toHaveText("1");
  });

  test("a value that the modules of the library change as they load rejects where a script keeps it, a later change does not", async ({ page }) => {
    const [code, message, text] = await run<string[]>(page, 'const said = await show("Filled", {}).then(() => ({}), (error) => error); await show("Changed", {}); return [said.code, said.message, at.textContent]');
    expect(code).toBe("SS2020");
    expect(message).toContain("Client code reads `kept`");
    expect(text).toBe("5");
  });

  test("a component that throws rejects and leaves the last content", async ({ page }) => {
    expect(await run(page, 'const m = await show("Fails", { text: "good" }); const why = await m.update({ text: "bad" }).catch((e) => e.message); const kept = at.textContent; await m.update({ text: "better" }); return [why, kept, at.textContent]')).toEqual(["bad text", "good", "better"]);
  });

  test("of several in flight the last one wins, and an earlier one stands when it fails", async ({ page }) => {
    expect(await run(page, `
      const m = await show("Late", { text: "first", ms: 0 });
      const slow = m.update({ text: "slow", ms: 80 }); const fast = m.update({ text: "fast", ms: 5 });
      await Promise.all([slow, fast]); const one = at.textContent;
      const good = m.update({ text: "good", ms: 40 }); const why = await m.update({ text: "bad", ms: 1 }).catch((e) => e.message);
      await good; return [one, why, at.textContent];`)).toEqual(["fast", "late and bad", "good"]);
  });

  test("content that a script took away is written again, with what is in the holes", async ({ page }) => {
    await run(page, 'mounts.push(await show("Box", { children: hole("in") })); globalThis.held = at.querySelector("[data-h]"); globalThis.held.textContent = "mine"');
    await attached(page, 1);
    expect(await run(page, 'at.querySelector("section").remove(); await mounts[0].update({ children: hole("in", { class: "x" }) }); return [at.querySelector("[data-h]") === globalThis.held, at.querySelector("[data-h]").outerHTML, at.querySelectorAll("section").length]')).toEqual([true, '<div data-h="in" class="x">mine</div>', 1]);
    await page.locator(".toggle").click();
    await expect(page.locator(".toggle")).toHaveText("open");
  });
});

test.describe("rows of a mount", () => {
  test("a row made of components starts, follows its item and ends with its row or with the mount", async ({ page }) => {
    await run(page, 'globalThis.log = []; mounts.push(await show("Lines", { start: ["ab"] }), await show("Lines", { start: ["ab"] }, document.querySelector("#other")))');
    await attached(page, 10);
    await page.locator("#at .more").click();
    const lines = page.locator("#at .lines > .frame");
    await expect(lines.locator(".open")).toHaveText(["c", "ab", "d", "e"]);
    await expect(lines.locator("kbd")).toHaveText(["c", "a", "b", "d", "e"]);
    expect(await lines.evaluateAll((all) => all.map((line) => line.getAttribute("data-tone")))).toEqual(["high", "high", "high", "high"]);
    expect(await page.locator("kbd .frame").evaluateAll((all) => all.map((line) => line.getAttribute("data-tone")))).toEqual(["c", "a", "b", "d", "e", "a", "b"]);
    const ids = await page.locator(".lines section").evaluateAll((all) => all.map(({ id }) => id));
    expect(new Set(ids).size).toBe(5);
    await lines.nth(2).locator(".open").click();
    await expect(lines.nth(2).locator("i")).toHaveText("d");
    await run(page, "globalThis.log.length = 0");
    await lines.nth(2).locator(".drop").click();
    await expect(lines).toHaveCount(3);
    expect(await run(page, "return globalThis.log")).toEqual([`end ${ids[2]}`]);
    await run(page, "globalThis.log.length = 0; mounts[0].dispose()");
    expect((await run<string[]>(page, "return globalThis.log")).sort()).toEqual([ids[0], ids[1], ids[3]].map((id) => `end ${id}`).sort());
  });
});

test.describe("a mount that is removed", () => {
  test("runs the cleanups and undoes timers and listeners, as one whose HTML changed does", async ({ page }) => {
    await run(page, 'mounts.push(await show("Ticker", { name: "a" })); await show("Marked", { text: "m" }, document.querySelector("#other")).then((m) => mounts.push(m))');
    await attached(page, 2);
    await expect.poll(() => run(page, 'dispatchEvent(new Event("ping")); document.dispatchEvent(new Event("ping")); return globalThis.log.filter((l) => l === "tick a").length > 2 && globalThis.log.includes("ping a")')).toBe(true);
    const after = await run<string[]>(page, `
      const mark = document.querySelector(".marked"); mounts[0].dispose(); mounts[1].dispose(); mounts[0].dispose();
      const from = globalThis.log.length; delete mark.dataset.pinged;
      dispatchEvent(new Event("ping")); document.dispatchEvent(new Event("ping")); mark.click();
      await new Promise((done) => setTimeout(done, 60));
      return [...globalThis.log.filter((l) => /^(start|end|unmark)/.test(l)), String(globalThis.log.length - from), String(mark.dataset.pinged), String(mark.dataset.clicked), at.innerHTML];`);
    expect(after).toEqual(["start a false", "end a", "unmark m", "0", "undefined", "undefined", ""]);
  });

  test("stops the component and the behaviour of one element, the behaviour first", async ({ page }) => {
    await run(page, 'mounts.push(await show("Noted", { text: "m" }))');
    await attached(page, 1);
    await page.locator(".noted").click();
    await expect(page.locator(".noted")).toHaveText("1");
    await expect(page.locator(".noted")).toHaveAttribute("data-clicked", "m");
    expect(await run(page, "mounts[0].dispose(); return globalThis.log")).toEqual(["unmark m", "end noted"]);
  });

  test("undoes a component that a script had taken out of it", async ({ page }) => {
    await run(page, 'mounts.push(await show("Ticker", { name: "a" }))');
    await attached(page, 1);
    const quiet = await run(page, `
      at.querySelector(".ticker").remove(); await mounts[0].update({ name: "a" }); mounts[0].dispose();
      const from = globalThis.log.length; dispatchEvent(new Event("ping")); await new Promise((done) => setTimeout(done, 60));
      return [globalThis.log.filter((l) => l === "end a").length, globalThis.log.length - from];`);
    expect(quiet).toEqual([1, 0]);
  });

  test("a first call that fails leaves what was in the element", async ({ page }) => {
    expect(await run(page, 'const why = await show("Fails", { text: "bad" }).catch((e) => e.message); return [why, at.innerHTML]')).toEqual(["bad text", "<i>before</i>"]);
  });

  test("stays empty after an update", async ({ page }) => {
    expect(await run(page, 'const m = await show("Fails", { text: "a" }); m.dispose(); await m.update({ text: "b" }); await m.update({ text: "bad" }); return at.innerHTML')).toBe("");
  });

  test("a second mount on an element takes the place of the first, also before the first has settled", async ({ page }) => {
    expect(await run(page, `
      const first = show("Late", { text: "first", ms: 40 }); const cleaned = first.then((m) => m.dispose());
      const second = await show("Late", { text: "second", ms: 1 }); await cleaned;
      const text = at.textContent; await second.update({ text: "third", ms: 0 }); return [text, at.textContent];`)).toEqual(["second", "third"]);
  });

  test("never attaches what was still loading", async ({ page }) => {
    await page.route(/live_ticker/, async (route) => {
      await new Promise((done) => setTimeout(done, 150));
      await route.continue();
    });
    expect(await run(page, 'const m = await show("Ticker", { name: "late" }); m.dispose(); await new Promise((done) => setTimeout(done, 400)); return globalThis.log ?? []')).toEqual([]);
  });

  test("a chunk that does not come is reported, and the content stays", async ({ page }) => {
    await page.route(/live_counter/, (route) => route.abort());
    await run(page, 'await show("Hero", { title: "One", count: "bread" })');
    await expect.poll(async () => (await errors(page)).length + problems.length).toBeGreaterThan(0);
    problems = [];
    await expect(page.locator("#at h2")).toHaveText("One");
  });
});

test.describe("a hole", () => {
  test("keeps its element, the caret and what the editor gave it, and is told only when one comes or goes", async ({ page }) => {
    await run(page, `
      globalThis.told = [];
      const onHoles = (holes) => globalThis.told.push([...holes].map(([name, element]) => name + ":" + element.localName));
      mounts.push(await show("Hero", { title: hole("title", { tag: "span", class: "t" }) }, at, { onHoles }));
      const field = at.querySelector("[data-h]"); field.contentEditable = "true"; field.dataset.mine = "1"; field.focus();`);
    await page.keyboard.type("Bread");
    await page.keyboard.press("ArrowLeft");
    await run(page, 'await mounts[0].update({ title: hole("title", { tag: "span", class: "u" }), look: "dark", count: "x" })');
    await page.keyboard.type("-");
    expect(await run(page, 'const f = at.querySelector("[data-h]"); return [f.textContent, f.className, f.dataset.mine, document.activeElement === f, at.firstChild.className]')).toEqual(["Brea-d", "u", "1", true, "hero dark"]);
    await run(page, 'await mounts[0].update({ title: "plain" }); await mounts[0].update({ title: hole("title", { tag: "b" }), children: hole("body") })');
    expect(await run(page, "return globalThis.told")).toEqual([["title:span"], [], ["title:b", "body:div"]]);
  });

  test("two that trade places take their content with them", async ({ page }) => {
    expect(await run(page, `
      const m = await show("Two", { first: hole("a"), second: hole("b") });
      const [a, b] = at.querySelectorAll("[data-h]"); a.textContent = "A"; b.textContent = "B"; const seen = [];
      const look = () => { const now = [...at.querySelectorAll("[data-h]")]; seen.push(now.map((h) => h.dataset.h + h.textContent).join() + " " + (now.includes(a) && now.includes(b))); };
      await m.update({ first: hole("b"), second: hole("a") }); look();
      await m.update({ first: hole("b"), second: hole("a"), wrap: true }); look();
      await m.update({ first: hole("a"), second: hole("b") }); look();
      return [...seen, at.firstChild.childNodes.length];`)).toEqual(["bB,aA true", "bB,aA true", "aA,bB true", 3]);
  });

  test("holes of a list follow any order, and come and go", async ({ page }) => {
    expect(await run(page, `
      const slots = (text) => ({ slots: [...text].map((name) => hole(name)) });
      const m = await show("Many", slots("abcdef")); const wrong = [];
      const first = new Map();
      const fill = () => at.querySelectorAll("[data-h]").forEach((h) => { if (!h.textContent) h.textContent = h.dataset.h.toUpperCase(); });
      fill();
      for (const order of ["fedcba", "badcfe", "a", "ba", "cab", "bca", "zxbca", "cxz", "", "abc", "cba"]) {
        const before = new Map([...at.querySelectorAll("[data-h]")].map((h) => [h.dataset.h, h]));
        await m.update(slots(order));
        const now = [...at.querySelectorAll("[data-h]")];
        for (const h of now) if (before.has(h.dataset.h) && before.get(h.dataset.h) !== h) wrong.push(order + " lost " + h.dataset.h);
        fill();
        const text = [...at.querySelectorAll("li")].map((li) => li.textContent).join("");
        if (text !== order.toUpperCase()) wrong.push(order + " gave " + text);
      }
      return wrong;`)).toEqual([]);
  });

  test("the focus survives the replacement of the live component around it where the browser can move a node", async ({ page }) => {
    await run(page, 'mounts.push(await show("Box", { children: hole("in") })); const f = at.querySelector("[data-h]"); f.contentEditable = "true"; f.focus()');
    await attached(page, 1);
    await page.keyboard.type("ab");
    const [can, focused] = await run<[boolean, boolean]>(page, 'await mounts[0].update({ children: hole("in", { class: "new" }) }); const f = at.querySelector("[data-h]"); return ["moveBefore" in Element.prototype, document.activeElement === f && f.textContent === "ab"]');
    expect(focused).toBe(can);
  });

  for (const [what, from, to] of [
    ["to a later place", '{ first: hole("a"), second: "x" }', '{ first: "x", second: hole("a") }'],
    ["to an earlier place", '{ first: "x", second: hole("a") }', '{ first: hole("a"), second: "x" }'],
    ["to the place of the one after it", '{ first: hole("a"), second: hole("b") }', '{ first: hole("b"), second: hole("a") }'],
    ["to the place of the one before it", '{ first: hole("b"), second: hole("a") }', '{ first: hole("a"), second: hole("b") }'],
  ]) {
    test(`the focus follows one that moves ${what} where the browser can move a node`, async ({ page }) => {
      const [can, focused, count] = await run<[boolean, boolean, number]>(page, `
        const m = await show("Two", ${from}); const a = at.querySelector("[data-h=a]"); a.tabIndex = 0; a.focus();
        const held = document.activeElement === a; await m.update(${to});
        return ["moveBefore" in Element.prototype, held && document.activeElement === a, at.firstChild.childNodes.length];`);
      expect([focused, count]).toEqual([can, 3]);
    });
  }

  test("in a hidden branch gives its mount ids of its own", async ({ page }) => {
    const [one, two] = await run<string[]>(page, 'let found; const other = document.querySelector("#other"); await show("Ids", {}, other); await show("Fold", { children: hole("x") }, at, { onHoles: (h) => { found = h.get("x"); } }); await show("Ids", {}, found); return [found, other].map((e) => e.querySelector("input").id)');
    expect(one).not.toBe(two);
  });

  test("in a branch that is hidden and shown is one element all along", async ({ page }) => {
    await run(page, `globalThis.told = []; const m = await show("Fold", { children: hole("x") }, at, { onHoles: (h) => { globalThis.told.push([...h.keys()].join()); h.get("x")?.replaceChildren("mine"); } }); globalThis.m = m;`);
    await attached(page, 1);
    for (let turn = 0; turn < 2; turn += 1) {
      await page.locator(".unfold").click();
      await expect(page.locator(".inside [data-h=x]")).toHaveText("mine");
      await run(page, 'await globalThis.m.update({ children: hole("x") })');
      await expect(page.locator(".inside [data-h=x]")).toHaveText("mine");
      await page.locator(".unfold").click();
      await expect(page.locator(".inside")).toHaveCount(0);
      await run(page, 'await globalThis.m.update({ children: hole("x") })');
    }
    await run(page, 'await globalThis.m.update({ children: hole("x"), start: true })');
    await expect(page.locator(".inside [data-h=x]")).toHaveText("mine");
    expect(await run(page, "return globalThis.told")).toEqual(["x"]);
  });

  test("in a hidden branch shows a static component, and reports a live one", async ({ page }) => {
    await run(page, 'let found; await show("Fold", { children: hole("x") }, at, { onHoles: (h) => { found = h.get("x"); } }); await show("Hero", { title: "Plain", count: "a" }, found);');
    await expect.poll(() => errors(page)).toEqual([expect.stringMatching(/an element with no window, such as a hole in a branch that is hidden/)]);
    await attached(page, 1);
    await page.locator(".unfold").click();
    await expect(page.locator(".inside h2")).toHaveText("Plain");
    problems = [];
  });

  test("another mount lives in it, and the update around it leaves it alone", async ({ page }) => {
    await run(page, 'mounts.push(await show("Box", { children: hole("in") })); mounts.push(await show("Box", { children: "inner" }, at.querySelector("[data-h]")))');
    await attached(page, 2);
    const inner = page.locator("[data-h] .toggle");
    const outer = page.locator("#at > .box > .toggle");
    await inner.click();
    await expect(inner).toHaveText("open");
    await expect(outer).toHaveText("shut");
    await run(page, 'await mounts[0].update({ children: hole("in", { class: "new" }) })');
    await expect(inner).toHaveText("open");
    await inner.click();
    await expect(inner).toHaveText("shut");
    await outer.click();
    await expect(outer).toHaveText("open");
    await expect(inner).toHaveText("shut");
  });

  test("refuses a name twice, a tag that holds nothing and a place where the parser drops it", async ({ page }) => {
    const why = (code: string): Promise<string> => run(page, `try { ${code} } catch (e) { return e.message }`);
    expect(await why('await show("Two", { first: hole("a"), second: hole("a") })')).toMatch(/hole `a` is rendered twice/);
    expect(await why('hole("a", { tag: "img" })')).toMatch(/takes an element that can hold others/);
    expect(await why('hole("")')).toMatch(/needs a name/);
    expect(await why('await show("InRow", { slot: hole("cell", { tag: "tr" }) }, document.createElement("p"))')).toBeUndefined();
    expect(await why('await show("Hero", { title: hole("cell", { tag: "td" }) })')).toMatch(/HTML parser drops its element/);
  });
});

test.describe("in a frame", () => {
  test("client code runs in the window of the frame, and the window of the editor is not changed", async ({ page }) => {
    await run(page, `
      globalThis.native = setInterval;
      const frame = Object.assign(document.createElement("iframe"), { src: "/frame.html" }); frame.style.width = "300px";
      await new Promise((done) => { frame.onload = done; document.body.append(frame); });
      mounts.push(await show("Ticker", { name: "f" }, frame.contentDocument.querySelector("#at")));`);
    const frame = page.frameLocator("iframe");
    await expect(frame.locator(".ticker")).toHaveAttribute("data-enhanced", "");
    await expect(frame.locator("b")).toHaveText("narrow");
    expect(await run(page, 'const w = document.querySelector("iframe").contentWindow; return [globalThis.log, w.log.includes("start f false"), setInterval === globalThis.native, document.querySelectorAll("script").length, w.document.querySelectorAll("script").length]')).toEqual([undefined, true, true, 1, 0]);
    expect(await run(page, 'const w = document.querySelector("iframe").contentWindow; mounts[0].dispose(); const from = w.log.length; await new Promise((done) => setTimeout(done, 60)); return w.log.length - from')).toBe(0);
  });

  test("an empty frame takes a mount, and a new document takes a new one", async ({ page }) => {
    await run(page, 'const frame = document.createElement("iframe"); document.body.append(frame); await new Promise((done) => setTimeout(done, 50)); await show("Counter", { label: "a" }, frame.contentDocument.body)');
    const counter = page.frameLocator("iframe").locator(".counter");
    await expect(counter).toHaveAttribute("data-enhanced", "");
    await counter.click();
    await expect(counter).toHaveText("1");
    await run(page, 'const frame = document.querySelector("iframe"); await new Promise((done) => { frame.onload = done; frame.src = "/frame.html"; }); await show("Counter", { label: "b" }, frame.contentDocument.querySelector("#at"))');
    await expect(counter).toHaveAttribute("data-enhanced", "");
    await counter.click();
    await expect(counter).toHaveText("1");
  });
});

test("wrong arguments are named", async ({ page }) => {
  const why = (code: string): Promise<string> => run(page, `return Promise.resolve(${code}).then(() => "none", (e) => e.message)`);
  expect(await why('kit.mount({ ...kit.library, mount: undefined }, at, kit.blocks.Row, {}, { assets: "/blocks/" })')).toMatch(/has no client chunks for `mount`/);
  expect(await why('kit.mount(kit.library, null, kit.blocks.Row, {}, { assets: "/blocks/" })')).toMatch(/second argument of mount is not an element/);
  expect(await why('kit.mount(kit.library, at, undefined, {}, { assets: "/blocks/" })')).toMatch(/third argument of mount is undefined/);
  expect(await why("kit.mount(kit.library, at, kit.blocks.Row, {}, {})")).toMatch(/option `assets` of mount is undefined/);
  expect(await why('show("Whole", {})')).toMatch(/`Whole` writes a whole document/);
});

test("a component of a mount calls the function it is given", async ({ page }) => {
  await run(page, 'mounts.push(await show("Given", { last: 1 }), await show("Given", { last: 5 }, document.querySelector("#other")))');
  await page.locator("#at .days button").click();
  await page.locator("#other .days button").click();
  await expect(page.locator("#at [data-off]")).toHaveCount(1);
  await expect(page.locator("#other [data-off]")).toHaveCount(0);
});
