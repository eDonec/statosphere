import assert from "node:assert/strict";
import { test } from "node:test";
import { attach, render } from "statosphere/test";
import { find, show, visible } from "../test/dom";
import { SaveButton } from "./save-button";
import { SavedCount } from "./saved-count";
import { SavedList } from "./saved-list";

const notes = [
  { slug: "first", title: "First" },
  { slug: "second", title: "Second" },
];

test("the build saves no note", async () => {
  const { html } = await render(<SavedList notes={notes} />);
  const list = show(html);

  assert.deepEqual(visible(list, "li"), []);
  assert.deepEqual(visible(list, "p"), ["You have not saved a note yet."]);
});

test("saving a note changes the button, the count and the list, and removing it changes them back", async () => {
  const parts = [await render(<SaveButton slug="second" />), await render(<SavedCount />), await render(<SavedList notes={notes} />)];
  const page = show(`<div>${parts.map(({ html }) => html).join("")}</div>`);
  const [button, count, list] = [...page.children] as [HTMLElement, HTMLElement, HTMLElement];
  await attach(button, SaveButton);
  await attach(count, SavedCount);
  await attach(list, SavedList);

  button.click();
  assert.equal(button.textContent, "Saved");
  assert.equal(find(count, "span").textContent, "1");
  assert.equal(find(count, "span").hidden, false);
  assert.deepEqual(visible(list, "li a"), ["Second"]);
  assert.match(localStorage.getItem("__NAME__-saved") ?? "", /second/);

  find(list, '[aria-label="Remove Second"]').click();
  assert.equal(button.textContent, "Save this note");
  assert.equal(find(count, "span").hidden, true);
  assert.deepEqual(visible(list, "li"), []);
});
