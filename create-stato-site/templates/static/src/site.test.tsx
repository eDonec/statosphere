import assert from "node:assert/strict";
import { test } from "node:test";
import { assertComplete, builtPages, readPage } from "./test/built-site";

test("the build writes every page", () => {
  assert.deepEqual(builtPages(), ["404.html", "index.html"]);
});

for (const path of builtPages()) {
  test(`${path} is complete and ships no script`, () => {
    const html = readPage(path);
    assertComplete(html);
    assert.doesNotMatch(html, /<script/);
  });
}

test("the home page links to each guide", () => {
  assert.equal(readPage("index.html").match(/<li[ >]/g)?.length, 4);
});
