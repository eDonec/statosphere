import assert from "node:assert/strict";
import { test } from "node:test";
import { guides } from "./guides";
import { assertComplete, builtPages, readPage } from "./test/built-site";

const live: Record<string, boolean> = { "404.html": false, "index.html": true };

test("the build writes every page", () => {
  assert.deepEqual(builtPages(), Object.keys(live).sort());
});

for (const [path, hasScript] of Object.entries(live)) {
  test(`${path} is complete and ships ${hasScript ? "its components" : "no script"}`, () => {
    const html = readPage(path);
    assertComplete(html);
    assert.equal(/<script/.test(html), hasScript);
  });
}

test("the home page shows each live component and a link to each guide", () => {
  const html = readPage("index.html");
  assert.match(html, /<output[^>]*>3<\/output>/);
  assert.match(html, />68</);
  for (const guide of guides) assert.ok(html.includes(`href="${guide.href}"`));
});
