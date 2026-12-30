import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { build as bundle } from "esbuild";
import { build } from "../../src/build/index.ts";
import { styleNamesMeet } from "../../src/compiler/css-tables.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { $a } from "../../src/render/attributes.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, repoRoot, writeSite } from "../helpers/site.ts";
import { beside, styleFiles, styles } from "../helpers/style-order.ts";

const valueAt = (text: string, n: number): unknown => new Function("n", "pad", `return ${text};`)(n, "7px") as unknown;

const read = `const read = ({ style }) => [...style].sort().map((key) => key + ": " + style.getPropertyValue(key) + " " + style.getPropertyPriority(key)).join("; ");`;

const wrongOnes = `(all) => {
  ${read}
  const looks = (element) => ["marginLeft", "marginTop", "borderTopLeftRadius", "width"].map((side) => getComputedStyle(element)[side]).join(" ");
  return all.flatMap(([plain, late], at) => [...document.querySelectorAll("#case" + at + " .shown")].flatMap((shown) => {
    const wanted = shown.cloneNode(true);
    wanted.setAttribute("style", (shown.matches(".late") ? late : plain)[Number(shown.textContent)]);
    shown.after(wanted);
    const [is, wants] = [shown, wanted].map((element) => read(element) + " " + looks(element));
    wanted.remove();
    return is === wants ? [] : [{ case: at, n: shown.textContent, is, wants }];
  }));
}`;

test("a style that follows state is after every change what the page of that state would have", async ({ page }) => {
  test.slow();
  const errors: string[] = [];
  page.on("pageerror", ({ message }) => errors.push(message));
  const name = `style-order-${process.pid}`;
  const root = writeSite(name, { ...devFiles, ...styleFiles() });
  try {
    expect((await build({ root })).diagnostics).toEqual([]);
    const server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
    try {
      await page.goto(server.url);
      await expect(page.locator("[data-c]:not([data-enhanced])")).toHaveCount(0);
      const textOf = (style: string, n: number): string => $a("style", valueAt(style, n)).replace(/^ style="|"$/g, "").replaceAll("&quot;", '"');
      const texts = JSON.stringify(styles.map(({ style }) => [style, beside(style)].map((text) => [0, 1, 2, 3, 4].map((n) => textOf(text, n)))));
      for (let step = 0; step < 8; step += 1) {
        const wrong = await page.evaluate<{ case: number }[]>(`(${wrongOnes})(${texts})`);
        expect(wrong.map((found) => ({ ...found, case: styles[found.case]?.name }))).toEqual([]);
        await page.evaluate("for (const button of document.querySelectorAll('button')) button.click()");
        expect(errors).toEqual([]);
        const rows = await page.evaluate<number[]>("[...document.querySelectorAll('body > div')].map((one) => one.querySelectorAll('p.late').length)");
        expect(rows).toEqual(styles.map(() => [2, 3, 4, 1][step % 4]));
      }
    } finally {
      await server.close();
    }
  } finally {
    removeSite(name);
  }
});

const filled = `(() => {
  const names = new Set();
  for (const key in document.createElement("i").style) names.add(key.replace(/[A-Z]/g, (letter) => "-" + letter.toLowerCase()).replace(/^(webkit|moz|ms)-/, "-$1-"));
  return [...names].flatMap((name) => {
    const { style } = document.createElement("i");
    style.setProperty(name, "initial");
    return style.length === 0 || name === "all" || name === "css-text" ? [] : [[name, [...style]]];
  });
})()`;

const filledIn = (page: Page): Promise<[string, string[]][]> => page.evaluate(filled);

test("the table of shorthands knows every two names of which the browser lets the later decide", async ({ page }) => {
  const found = await filledIn(page);
  const missing = found.flatMap(([one, inner]) => found.flatMap(([other, names]) => (one < other && inner.some((name) => names.includes(name)) && !styleNamesMeet(one, other) ? [`${one} ${other}`] : [])));
  expect(found.length).toBeGreaterThan(300);
  expect(missing).toEqual([]);
});

test("the helper leaves for each such pair what the page would have", async ({ page }) => {
  const { outputFiles } = await bundle({ stdin: { contents: `export { style } from "./style.ts";`, resolveDir: join(repoRoot, "src", "client") }, bundle: true, format: "iife", globalName: "helper", write: false });
  const wrong = await page.evaluate<string[]>(`(() => {
    ${outputFiles[0]?.text}
    ${read}
    const out = [];
    const found = ${filled};
    for (const [one, inner] of found) for (const [other, names] of found) {
      if (one === other || !inner.some((name) => names.includes(name))) continue;
      const element = document.createElement("i");
      element.setAttribute("style", one + ": initial; " + other + ": inherit");
      for (const values of [["unset", "inherit"], ["inherit", undefined], [undefined, "initial"], ["initial", "unset"], ["inherit !important", "unset"]]) {
        helper.style(element, { [one]: values[0], [other]: values[1] });
        const wanted = document.createElement("i");
        wanted.setAttribute("style", [one, other].flatMap((name, at) => (values[at] === undefined ? [] : [name + ": " + values[at]])).join("; "));
        if (read(element) !== read(wanted)) out.push(one + " " + other + " " + values + ": " + read(element) + " | " + read(wanted));
      }
    }
    return out;
  })()`);
  expect(wrong).toEqual([]);
});
