import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { build } from "esbuild";
import { $a } from "../../src/render/attributes.ts";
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

async function withHelper<T>(page: Page, file: string, body: string, code: string): Promise<T> {
  const helper = await bundle(file);
  await page.route("http://helpers.test/", (route) => route.fulfill({ contentType: "text/html", body: `<!doctype html><title>helpers</title><body>${body}</body>` }));
  await page.goto("http://helpers.test/");
  return page.evaluate<T>(`(() => { ${helper}; const { push, receive, provide, consume, store, persist, reflect } = helper; ${code} })()`);
}

test("a push before its child attached waits, the last one wins, and later ones run at once", async ({ page }) => {
  const result = await withHelper(
    page,
    "props",
    "<i></i><b></b>",
    `const [one, two] = document.body.children;
     const seen = [];
     push(one, [1]);
     push(one, [2]);
     receive(one, (values) => seen.push(values));
     receive(two, (values) => seen.push(["two", ...values]));
     push(one, [3]);
     push(two, []);
     return seen;`,
  );
  expect(result).toEqual([[2], [3], ["two"]]);
});

test("a consumer finds the nearest provider of its context above its own root", async ({ page }) => {
  const result = await withHelper(
    page,
    "context",
    '<div data-x="aaa bbb"><div data-x="aaa"><p data-x="aaa"></p></div></div>',
    `const [outer, inner, self] = document.querySelectorAll("[data-x]");
     provide(outer, { aaa: "outer a", bbb: "outer b" });
     provide(inner, { aaa: "inner a" });
     provide(self, { aaa: "own a" });
     return [consume(self, "aaa"), consume(self, "bbb"), consume(inner, "aaa")];`,
  );
  expect(result).toEqual(["inner a", "outer b", "outer a"]);
});

test("a store tells its readers on every assignment, and reads as its values", async ({ page }) => {
  const result = await withHelper(
    page,
    "store",
    "",
    `const shared = store({ a: 1, b: 2 });
     const seen = [];
     shared.$[1].add(() => seen.push(shared.a));
     shared.a = 5;
     shared.$[0].a = 6;
     return { seen, a: shared.a, b: shared.b };`,
  );
  expect(result).toEqual({ seen: [5], a: 6, b: 2 });
});

test("a persisted store keeps known fields, follows storage and pageshow, and survives a storage that throws", async ({ page }) => {
  const result = await withHelper(
    page,
    "store",
    "",
    `localStorage.setItem("k", '[2,{"a":7,"extra":1}]');
     const shared = persist({ a: 1, b: 2 }, () => localStorage, "k", 2);
     const first = { ...shared.$[0] };
     let told = 0;
     shared.$[1].add(() => (told += 1));
     shared.b = 9;
     const written = localStorage.getItem("k");
     dispatchEvent(new Event("pageshow"));
     const quiet = told;
     localStorage.setItem("k", '[2,{"a":8}]');
     dispatchEvent(new StorageEvent("storage"));
     const followed = { ...shared.$[0], told };
     localStorage.removeItem("k");
     dispatchEvent(new Event("pageshow"));
     const cleared = [{ ...shared.$[0] }, localStorage.getItem("k")];
     const blocked = persist({ a: 1 }, () => { throw new Error("denied"); }, "k", 1);
     blocked.a = 3;
     return { first, written, quiet, followed, cleared, blocked: blocked.a };`,
  );
  expect(result).toEqual({
    first: { a: 7, b: 2 },
    written: '[2,{"a":7,"b":9}]',
    quiet: 1,
    followed: { a: 8, b: 2, told: 2 },
    cleared: [{ a: 1, b: 2 }, null],
    blocked: 3,
  });
});

test("reflect writes the attribute as an attribute binding would", async ({ page }) => {
  const result = await withHelper(
    page,
    "store",
    "",
    `const html = document.documentElement;
     const shared = reflect(store({ mode: "light" }), { mode: "data-mode" });
     const seen = [html.getAttribute("data-mode")];
     for (const value of ["dark", true, false, 0, null]) { shared.mode = value; seen.push(html.getAttribute("data-mode")); }
     return seen;`,
  );
  expect(result).toEqual(["light", "dark", "", null, "0", null]);
});

test("a style object the build writes adds no declaration of its value, and loses none after it", async ({ page }) => {
  const values = ['url(a";x)y;color:red;(")', '1px;color:red', 'url("a;b")', '"a;b"', "/*", "(", "url(data:image/png;base64,AAAA)", 'u\\72l(a";x)y;color:red;(")', "\\", "{a:b;color:red}", "/* ; */ 1px"];
  for (const value of values) {
    await page.setContent(`<i${$a("style", { "--a": value, width: value, top: "1px" })}></i>`);
    expect(await page.locator("i").evaluate((element) => [element.style.color, element.style.top]), value).toEqual(["", "1px"]);
  }
});
