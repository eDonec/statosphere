import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const mark = `export default function mark(root: HTMLElement, props: { start: string; id: string }): void {
  root.dataset.got = \`\${props.start}\${props.id === root.id}\`;
}
`;

const readers: Readonly<Record<string, readonly [reader: string, shown: (start: string) => string]>> = {
  Text: ['const { start } = $use(Shared); return <b title={start}>{start}</b>;', (start) => start],
  Test: ['const { start } = $use(Shared); return <b class={start === "a" ? "one" : "other"}>{start === "a" ? "one" : "other"}</b>;', (start) => (start === "a" ? "one" : "other")],
  Branch: ['const { start } = $use(Shared); return <b>{start === "a" ? <i>one</i> : <u>other</u>}</b>;', (start) => (start === "a" ? "one" : "other")],
  List: ['const { all } = $use(Shared); return <b>{all.map((one) => <i key={one}>{one}</i>)}</b>;', (start) => `${start}x`],
  Asks: ['const { all } = $use(Shared); return <b title={String(all.length)}>{all.some((one) => one === "a") ? "has" : "lacks"}</b>;', (start) => (start === "a" ? "has" : "lacks")],
  Moving: ['const { start, off } = $use(Shared); return <b hidden={off}>{start}{off ? "true" : "false"}</b>;', (start) => `${start}false`],
  Onward: ['const { start } = $use(Shared); return <Shown word={start} />;', (start) => start],
  Follows: ['const { start } = $use(Shared); const loud = $derived(start + "!"); return <b>{loud}</b>;', (start) => `${start}!`],
  Made: ['const { loud } = $use(Shared); return <b>{loud}</b>;', (start) => `${start}!`],
  Mapped: ['const { made } = $use(Shared); return <b>{made[0]}</b>;', (start) => `${start}#`],
  Counts: ['const { start } = $use(Shared); let n = $state(0); return <b class="count" onClick={() => (n += 1)}>{start}{n}</b>;', (start) => `${start}0`],
  Behaviour: ['const { start, id } = $use(Shared); return <b id={id} use={mark.with({ start, id })}>{start}</b>;', (start) => start],
};
const names = Object.keys(readers);

const page = `import type { Children } from "statosphere";
import mark from "../mark.client";
const Shared = $context<{ start: string; all: string[]; off: boolean; id: string; loud: string; made: string[] }>();
const Live = $context.live<{ picked: string }>();
function Part({ value, off = false, children }: { value: string; off?: boolean; children?: Children }) {
  let start = $state(value);
  const id = $id();
  const loud = $derived(start + "!");
  return <Shared.Provider value={{ start, all: [start, "x"], off, id, loud, made: [start].map((one) => one + "#") }}><p>{children}</p></Shared.Provider>;
}
function Bare({ value, children }: { value: string; children?: Children }) {
  let start = $state(value);
  return <Shared.Provider value={{ start, all: [start], off: false, id: "", loud: "", made: [] }}>{children}</Shared.Provider>;
}
function Picks({ value, children }: { value: string; children?: Children }) {
  let picked = $state(value);
  let first = $state(value);
  let open = $state(false);
  return <Shared.Provider value={{ start: first, all: [first, "x"], off: false, id: "", loud: "", made: [] }}><Live.Provider value={{ picked }}><p class="picks" title={open ? "open" : "shut"} onDoubleClick={() => (open = !open)}>{children}</p></Live.Provider></Shared.Provider>;
}
function Loud({ label, value }: { label: (one: string) => string; value: string }) {
  const loud = label(value);
  if (!loud) throw new Error("no text");
  return <b>{loud}</b>;
}
function Said({ label, value }: { label: (one: string) => string; value: string }) {
  let n = $state(0);
  const said = label(value);
  return <b onClick={() => (n += 1)}>{said}</b>;
}
function Holds({ value }: { value: string }) {
  let first = $state(value);
  const loud = $derived(first + "?");
  return <u><Shown word={loud} /></u>;
}
function Shown({ word }: { word: string }) { return <b>{word}</b>; }
function Pick() {
  const live = $use(Live);
  const { start } = $use(Shared);
  return <button type="button" class="pick" onClick={() => (live.picked += "!")}>{start}{live.picked}</button>;
}
${names.map((name) => `function ${name}() { ${readers[name]?.[0]} }`).join("\n")}
function Rows() {
  let rows = $state([{ id: 1, name: "a", off: false }]);
  let on = $state(false);
  let word = $state<string>("a");
  const add = (n: number) => (rows = [...rows, ...Array.from({ length: n }, (_, at) => ({ id: rows.length + at + 1, name: "b", off: false }))]);
  return <section>
    <button type="button" class="more" onClick={() => add(1)}>more</button>
    <button type="button" class="many" onClick={() => add(100)}>many</button>
    <button type="button" class="first" onClick={() => (rows = rows.slice(0, 1))}>first</button>
    <button type="button" class="other" onClick={() => (rows = rows.map((row) => ({ ...row, name: "c", off: !row.off })))}>other</button>
    <button type="button" class="word" onClick={() => (word = "b")}>word</button>
    <button type="button" class="turn" onClick={() => (on = !on)}>turn</button>
    <ul>{rows.map((row) => <li key={row.id}><Part value={row.name} off={row.off}>${names.map((name) => `<${name} />`).join("")}</Part><Picks value={row.name}><Pick /></Picks><i class="bare"><Bare value={row.name}><Text /></Bare></i><i class="calls"><Loud value="z" label={(one) => one.toUpperCase()} /><Said value={row.name} label={(one) => one.toUpperCase()} /><Holds value={row.name} /></i></li>)}</ul>
    <div class="side">{on && <Part value={word}>${names.map((name) => `<${name} />`).join("")}</Part>}</div>
  </section>;
}
export default () => <main><Rows /><div class="still"><Part value="a">${names.map((name) => `<${name} />`).join("")}</Part></div></main>;
`;

const all = (start: string): string[] => names.map((name) => readers[name]?.[1](start) ?? "");

for (const mode of ["build", "dev"] as const) {
  test.describe(`a first value that a component provides, in a ${mode}`, () => {
    const site = `late-provider-${mode}-${process.pid}`;
    let url: string;
    let close: () => Promise<unknown>;

    test.beforeAll(async () => {
      const root = writeSite(site, { ...devFiles, "src/mark.client.ts": mark, "src/pages/index.tsx": page });
      if (mode === "dev") {
        const dev = await openDev(root);
        [url, close] = [dev.url, () => dev.close()];
        return;
      }
      const result = await build({ root });
      if (!result.ok) throw new Error(result.diagnostics.map(({ code, message }) => `${code} ${message}`).join("\n"));
      const server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
      [url, close] = [server.url, () => server.close()];
    });
    test.afterAll(async () => {
      await close?.();
      removeSite(site);
    });

    const shown = (page: Page, where: string) => page.locator(`${where} > p:not(.picks) > *`).evaluateAll((all) => all.map((one) => one.textContent));

    test("comes with a new row and with a side, and stays", async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", ({ message }) => errors.push(message));
      await page.goto(url);
      const click = (what: string) => page.locator(`section > .${what}`).click();
      const row = (n: number) => shown(page, `ul > li:nth-of-type(${n})`);
      await expect.poll(() => row(1)).toEqual(all("a"));
      expect(await shown(page, ".still")).toEqual(all("a"));

      await click("more");
      await expect.poll(() => row(2)).toEqual(all("b"));
      await expect(page.locator("ul [data-got]")).toHaveCount(2);
      expect(await page.locator("ul [data-got]").evaluateAll((all) => all.map((one) => one.getAttribute("data-got")))).toEqual(["atrue", "btrue"]);

      await expect(page.locator("ul .calls")).toHaveText(["ZAa?", "ZBb?"]);

      await click("other");
      const moved = (start: string) => all(start).map((text, at) => (names[at] === "Moving" ? `${start}true` : text));
      await expect.poll(() => row(1)).toEqual(moved("a"));
      expect(await row(2)).toEqual(moved("b"));

      await expect(page.locator("ul .bare")).toHaveText(["a", "b"]);
      await expect(page.locator("ul .calls")).toHaveText(["ZCa?", "ZCb?"]);

      await page.locator("ul .count").nth(1).click();
      await expect(page.locator("ul .count").nth(1)).toHaveText("b1");
      await page.locator("ul .pick").nth(1).click();
      await expect(page.locator("ul .pick").nth(1)).toHaveText("bb!");
      await expect(page.locator("ul .pick").first()).toHaveText("aa");

      const side = () => shown(page, ".side");
      await click("turn");
      await expect.poll(side).toEqual(all("a"));
      await click("word");
      await click("turn");
      await expect.poll(side).toEqual([]);
      await click("turn");
      await expect.poll(side).toEqual(all("a"));

      await page.reload();
      await click("more");
      await expect.poll(() => row(2)).toEqual(all("b"));
      await click("word");
      await click("turn");
      await expect.poll(side).toEqual(all("b"));
      expect(errors).toEqual([]);
    });

    test("leaves nothing of a hundred rows that went", async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", ({ message }) => errors.push(message));
      await page.addInitScript(() => {
        const { add } = Set.prototype;
        const sets = new Set<Set<unknown>>();
        Set.prototype.add = function (value) {
          if (typeof value === "function") add.call(sets, this);
          return add.call(this, value);
        };
        Object.assign(globalThis, { listeners: () => [...sets].reduce((all, { size }) => all + size, 0) });
      });
      await page.goto(url);
      const click = (what: string) => page.locator(`section > .${what}`).click();
      const listeners = () => page.evaluate(() => (globalThis as unknown as { listeners(): number }).listeners());
      const rows = page.locator("ul > li");
      await click("more");
      await click("first");
      await expect(rows).toHaveCount(1);
      const before = await page.locator("ul").innerHTML();
      const heard = await listeners();
      expect(heard).toBeGreaterThan(0);
      for (let round = 0; round < 2; round += 1) {
        await click("many");
        await expect(rows).toHaveCount(101);
        await click("first");
        await expect(rows).toHaveCount(1);
      }
      expect(await page.locator("ul").innerHTML()).toBe(before);
      if (mode === "build") expect(await listeners()).toBe(heard);
      expect(errors).toEqual([]);
    });
  });
}
