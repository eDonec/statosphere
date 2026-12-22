import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { build } from "esbuild";
import { repoRoot } from "../helpers/site.ts";

const pageScript = `
  const list = document.querySelector("#list");
  const template = list.querySelector("template");
  const calls = [];
  const byId = (item) => item.id;
  const fill = (row, item, index) => {
    calls.push([row.dataset.k, item.id, index]);
    row.querySelector("button").textContent = item.name;
  };
  const items = (...ids) => ids.map((id) => ({ id, name: "Item " + id }));
  const run = (...ids) => reconcile(template, items(...ids), byId, fill);
  const rows = () => [...list.querySelectorAll(":scope > [data-k]")];
  const keys = () => rows().map((row) => row.dataset.k);
  const children = (parent) => [...parent.children].map((child) => child.dataset.k ?? child.tagName.toLowerCase());
  const movesOf = (act) => {
    const observer = new MutationObserver(() => {});
    observer.observe(list, { childList: true });
    act();
    return observer.takeRecords().flatMap((record) => [
      ...[...record.removedNodes].map((node) => "-" + node.dataset.k),
      ...[...record.addedNodes].map((node) => "+" + node.dataset.k),
    ]);
  };
`;

const rowHtml = (key: string): string => `<li data-k="${key}"><button>Item ${key}</button></li>`;
const template = "<template><li><button></button></li></template>";
const listOf = (...keys: string[]): string => `<ul id="list">${keys.map(rowHtml).join("")}${template}</ul>`;

async function bundle(file: string): Promise<string> {
  const { outputFiles } = await build({
    entryPoints: [join(repoRoot, "src", "client", `${file}.ts`)],
    bundle: true,
    format: "iife",
    globalName: "helper",
    platform: "browser",
    write: false,
  });
  return outputFiles[0]?.text ?? "";
}

async function inPage<T>(page: Page, body: string, code: string): Promise<T> {
  const helper = await bundle("reconcile");
  await page.setContent(`<!doctype html><title>helpers</title><body>${body}</body>`);
  return page.evaluate<T>(`(() => { ${helper}; const { reconcile } = helper; ${pageScript} ${code} })()`);
}

test.describe("reconcile", () => {
  test("reuses the rows the page holds, clones the template for a new key and removes a row whose key is gone", async ({ page }) => {
    const result = await inPage(
      page,
      listOf("a", "b", "c"),
      `const [a, , c] = rows();
       run("a", "c", "d");
       const now = rows();
       return { kept: now[0] === a && now[1] === c, keys: keys(), html: now[2].outerHTML, template: template.innerHTML, last: list.lastElementChild === template };`,
    );
    expect(result).toEqual({
      kept: true,
      keys: ["a", "c", "d"],
      html: '<li data-k="d"><button>Item d</button></li>',
      template: "<li><button></button></li>",
      last: true,
    });
  });

  test("calls fill for every item in order with the row, the item and the index", async ({ page }) => {
    const calls = await inPage(page, listOf("a", "b"), `run("c", "b", "a"); return calls;`);
    expect(calls).toEqual([["c", "c", 0], ["b", "b", 1], ["a", "a", 2]]);
  });

  test("an empty list removes every row, and the next one fills it again", async ({ page }) => {
    const result = await inPage(page, listOf("a", "b"), `run(); const empty = keys(); run("b", "a"); return [empty, keys()];`);
    expect(result).toEqual([[], ["b", "a"]]);
  });

  test("leaves static siblings and the rows of another list in the same parent where they are", async ({ page }) => {
    const second = `<hr>${rowHtml("a")}${rowHtml("z")}${template}`;
    const adjacent = `${rowHtml("a")}${rowHtml("y")}${template}`;
    const body = `<div id="list"><h2>Head</h2>${rowHtml("a")}${rowHtml("b")}${template}${adjacent}${second}<p>Foot</p></div>`;
    const result = await inPage(
      page,
      body,
      `const all = [...list.querySelectorAll("template")];
       const others = [...list.children].slice(4);
       run("c", "b", "a");
       const first = children(list);
       const untouched = others.every((child, index) => list.children[index + 5] === child);
       reconcile(all[2], items("z"), byId, fill);
       reconcile(all[1], items("y", "x", "a"), byId, fill);
       return { first, untouched, after: children(list) };`,
    );
    expect(result).toEqual({
      first: ["h2", "c", "b", "a", "template", "a", "y", "template", "hr", "a", "z", "template", "p"],
      untouched: true,
      after: ["h2", "c", "b", "a", "template", "y", "x", "a", "template", "hr", "z", "template", "p"],
    });
  });

  const moves: readonly (readonly [string, string, readonly string[]])[] = [
    ["up", "d", ["d", "a", "b", "c", "e"]],
    ["down", "b", ["a", "c", "d", "e", "b"]],
    ["in a full reversal", "b", ["e", "d", "c", "b", "a"]],
    ["in a full reversal from the middle", "c", ["e", "d", "c", "b", "a"]],
    ["beside new and removed rows", "c", ["x", "c", "a", "y"]],
  ];
  for (const [name, focused, order] of moves) {
    test(`a row that moves ${name} keeps the focus of its button, with no blur`, async ({ page }) => {
      const result = await inPage(
        page,
        listOf("a", "b", "c", "d", "e"),
        `const button = list.querySelector('[data-k="${focused}"] button');
         button.focus();
         const events = [];
         for (const type of ["blur", "focus", "focusin", "focusout"]) document.addEventListener(type, () => events.push(type), true);
         run(...${JSON.stringify(order)});
         return { focused: document.activeElement === button, events, keys: keys() };`,
      );
      expect(result).toEqual({ focused: true, events: [], keys: order });
    });
  }

  test("a row that already stands right before its successor is not moved", async ({ page }) => {
    const result = await inPage(
      page,
      listOf("a", "b", "c", "d"),
      `return {
         same: movesOf(() => run("a", "b", "c", "d")),
         toEnd: movesOf(() => run("b", "c", "d", "a")),
         swap: movesOf(() => run("b", "d", "c", "a")),
         added: movesOf(() => run("b", "d", "new", "c", "a")),
         removed: movesOf(() => run("b", "new", "c", "a")),
       };`,
    );
    expect(result).toEqual({ same: [], toEnd: ["-a", "+a"], swap: ["-c", "+c"], added: ["+new"], removed: ["-d"] });
  });

  test("two items with one key each get a row, and the list does not grow", async ({ page }) => {
    const result = await inPage(
      page,
      listOf(),
      `const seen = [];
       for (let pass = 0; pass < 5; pass += 1) { run("a", "a"); seen.push(keys()); }
       return { seen, names: rows().map((row) => row.textContent) };`,
    );
    expect(result).toEqual({ seen: Array(5).fill(["a", "a"]), names: ["Item a", "Item a"] });
  });

  test("keys are compared as strings, whatever they hold", async ({ page }) => {
    const result = await inPage(
      page,
      listOf(),
      `const odd = ['"]', 'a"b', "", undefined, 7];
       run(...odd);
       const before = rows();
       run(...odd.toReversed().map((id) => (id === 7 ? "7" : id)));
       return { keys: keys(), reused: rows().toReversed().every((row, index) => row === before[index]) };`,
    );
    expect(result).toEqual({ keys: ["7", "undefined", "", 'a"b', '"]'], reused: true });
  });
});

const urls: readonly string[] = [
  "javascript:alert(1)",
  "JavaScript:alert(1)",
  "jAvAsCrIpT:alert(1)",
  "java\tscript:alert(1)",
  "java\nscript:alert(1)",
  "java\r\nscript:alert(1)",
  "javascript\t:alert(1)",
  "\tjavascript:alert(1)",
  "  javascript:alert(1)",
  "\u0001javascript:alert(1)",
  "\u0000 \t\u001fjavascript:alert(1)",
  "\u00a0javascript:alert(1)",
  "javascript://example.com/%0aalert(1)",
  "view-source:https://example.com/",
  "vbscript:x",
  "VBScript:x",
  "file:///etc/passwd",
  "ftp://example.com/",
  "data:text/html,<b>",
  "Data:text/html,<b>",
  "da\tta:text/html,<b>",
  "data:,x",
  "data:image/png;base64,AAAA",
  "DATA:IMAGE/PNG;base64,AAAA",
  "data:image/svg+xml,<svg/>",
  "data: image/png,x",
  "blob:https://example.com/1",
  "a_b:c",
  "1:2",
  "foo:bar",
  "",
  "about/",
  "./about:x",
  "../up",
  "/about/",
  "/a:b",
  "a/b:c",
  "?q=javascript:x",
  "#javascript:x",
  "//host:80/x",
  "/\\host/x",
  "http://example.com/",
  "https://example.com/a?b#c",
  "HTTPS://example.com/",
  "ht\ttps://example.com/",
  "  https://example.com/",
  "mailto:someone@example.com",
  "tel:+441234567",
];

test("a URL safeUrl returns is one the browser reads with an allowed scheme", async ({ page }) => {
  await page.setContent("<!doctype html><title>helpers</title><body></body>");
  const helper = await bundle("safe-url");
  const results = await page.evaluate<{ url: string; media: boolean; out: string; href: string }[]>(
    `(() => { ${helper};
      const read = (url) => URL.canParse(url, "https://example.com/dir/") ? new URL(url, "https://example.com/dir/").href : "";
      return ${JSON.stringify(urls)}.flatMap((url) => [false, true].map((media) => (
      { url, media, out: helper.safeUrl(url, media), href: read(url) }
    ))); })()`,
  );
  expect(results).toHaveLength(urls.length * 2);
  for (const { url, media, out, href } of results) {
    const label = `${JSON.stringify(url)}, media ${media}`;
    if (out !== url) {
      expect(out, label).toBe("#");
      continue;
    }
    const allowed = /^(https?|mailto|tel):/.test(href) || (media && /^(blob:|data:image\/)/i.test(href));
    expect(allowed, `${label} is read as ${href}`).toBe(true);
  }
  const passed = (media: boolean): number => results.filter((result) => result.media === media && result.out === result.url).length;
  expect([passed(false), passed(true)]).toEqual([18, 22]);
});
