import assert from "node:assert/strict";
import { test } from "node:test";
import { attach, render } from "statosphere/test";
import { find, show } from "../test/dom";
import { SaveButton } from "./save-button";
import { SavedCount } from "./saved-count";

test("notes saved on an earlier visit are saved when the page opens", async () => {
  localStorage.setItem("__NAME__-saved", JSON.stringify([1, { slugs: ["first"] }]));
  const parts = [await render(<SaveButton slug="first" />), await render(<SavedCount />)];
  const page = show(`<div>${parts.map(({ html }) => html).join("")}</div>`);
  const [button, count] = [...page.children] as [HTMLElement, HTMLElement];
  await attach(button, SaveButton);
  await attach(count, SavedCount);

  assert.equal(button.textContent, "Saved");
  assert.equal(find(count, "span").textContent, "1");
});
