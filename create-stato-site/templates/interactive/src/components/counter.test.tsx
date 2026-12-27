import assert from "node:assert/strict";
import { test } from "node:test";
import { attach, render } from "statosphere/test";
import { find, show } from "../test/dom";
import { Counter } from "./counter";

test("the counter is written with its first value", async () => {
  const { html, live } = await render(<Counter start={3} />);

  assert.match(html, /<output[^>]*>3<\/output>/);
  assert.deepEqual(live, ["Counter"]);
});

test("the counter counts, and stops at zero", async () => {
  const { html } = await render(<Counter start={1} />);
  const root = show(html);
  await attach(root, Counter);
  const less = find<HTMLButtonElement>(root, '[aria-label="Take one away"]');

  find(root, '[aria-label="Add one"]').click();
  assert.equal(find(root, "output").textContent, "2");

  less.click();
  less.click();
  assert.equal(find(root, "output").textContent, "0");
  assert.equal(less.disabled, true);
});
