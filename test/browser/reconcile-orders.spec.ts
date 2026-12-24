import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { build } from "esbuild";
import { repoRoot } from "../helpers/site.ts";

async function check(page: Page, passes: string): Promise<{ checked: number; wrong: string[] }> {
  const { outputFiles } = await build({
    entryPoints: [join(repoRoot, "src", "client", "reconcile.ts")],
    bundle: true,
    format: "iife",
    globalName: "helper",
    platform: "browser",
    write: false,
  });
  await page.setContent("<!doctype html><title>orders</title><ul><li>Before</li><template><li><button></button></li></template><li>After</li></ul>");
  return page.evaluate<{ checked: number; wrong: string[] }>(`(() => {
    ${outputFiles[0]?.text ?? ""}
    const list = document.querySelector("ul");
    const template = list.querySelector("template");
    const rows = () => [...list.querySelectorAll("[data-k]")];
    let run;
    let wanted;
    const start = (order) => {
      rows().forEach((row) => row.remove());
      const pass = helper.reconcile(template, () => wanted, (key) => key, (row, id) => {
        row.dataset.k = id;
        return (key) => { row.firstChild.textContent = key; };
      });
      run = (order) => {
        wanted = order;
        pass();
      };
      run(order);
    };
    start([]);
    const observer = new MutationObserver(() => {});
    observer.observe(list, { childList: true });
    const least = (from, to, focus) => {
      const kept = to.filter((key) => from.includes(key)).map((key) => from.indexOf(key));
      const middle = from.indexOf(focus);
      const best = [];
      kept.forEach((at, index) => {
        if (kept.includes(middle) && at !== middle && at < middle !== index < kept.indexOf(middle)) return;
        best[index] = 1 + Math.max(0, ...best.filter((_, other) => kept[other] < at));
      });
      return kept.length - Math.max(0, ...best.filter(Boolean));
    };
    let blurs = 0;
    document.addEventListener("blur", () => { blurs += 1; }, true);
    let checked = 0;
    const wrong = [];
    const pass = (from, to, focus) => {
      checked += 1;
      const before = new Map(rows().map((row) => [row.dataset.k, row]));
      const button = focus === undefined ? undefined : before.get(focus).firstChild;
      button?.focus();
      blurs = 0;
      observer.takeRecords();
      run(to);
      const moved = observer.takeRecords().flatMap(({ addedNodes }) => [...addedNodes]).filter((row) => before.has(row.dataset.k)).length;
      const after = rows();
      const fail = (what) => wrong.push(from.join("") + " -> " + to.join("") + (focus ? " with focus on " + focus : "") + ": " + what);
      if (after.map((row) => row.textContent).join() !== to.join()) fail("order " + after.map((row) => row.textContent).join(""));
      if (after.some((row) => before.has(row.dataset.k) && before.get(row.dataset.k) !== row)) fail("a row was replaced");
      if (moved !== least(from, to, focus)) fail("moved " + moved + " rows and not " + least(from, to, focus));
      if (list.firstElementChild.textContent !== "Before" || list.lastElementChild.textContent !== "After" || template.nextElementSibling !== list.lastElementChild) fail("a sibling moved");
      if (button && to.includes(focus) && (document.activeElement !== button || blurs > 0)) fail("the focus was lost");
      document.activeElement?.blur?.();
    };
    ${passes}
    return { checked, wrong: wrong.slice(0, 10) };
  })()`);
}

test("every order of every choice of six keys is reached from four rows with the fewest moves, wherever the focus is", async ({ page }) => {
  const { checked, wrong } = await check(
    page,
    `const first = ["a", "b", "c", "d"];
     const orders = (left) => [[], ...left.flatMap((key) => orders(left.filter((other) => other !== key)).map((rest) => [key, ...rest]))];
     for (const to of orders(["a", "b", "c", "d", "x", "y"])) for (const focus of [undefined, ...first]) { start(first); pass(first, to, focus); }`,
  );
  expect(wrong).toEqual([]);
  expect(checked).toBe(1957 * 5);
});

test("a long run of shuffled lists keeps every row that stays", async ({ page }) => {
  const { checked, wrong } = await check(
    page,
    `let seed = 20261223;
     const random = (below) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return Math.floor(seed / 2 ** 32 * below); };
     let from = [];
     for (let turn = 0; turn < 1000; turn += 1) {
       const left = [..."abcdefghijklmnopqrstuvwxyz"];
       const to = Array.from({ length: random(27) }, () => left.splice(random(left.length), 1)[0]);
       pass(from, to, from.length > 0 && turn % 2 === 0 ? from[random(from.length)] : undefined);
       from = to;
     }`,
  );
  expect(wrong).toEqual([]);
  expect(checked).toBe(1000);
});
