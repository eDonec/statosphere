import assert from "node:assert/strict";
import { test } from "node:test";
import { attach, render } from "statosphere/test";
import { find, show, type, visible } from "../test/dom";
import { Finder } from "./finder";

const entries = [
  { title: "Apple", text: "A fruit", href: "/apple/" },
  { title: "Pear", text: "Another fruit", href: "/pear/" },
];

test("the finder is written with every entry", async () => {
  const { html } = await render(<Finder label="Find" entries={entries} />);

  assert.equal(html.match(/<li[ >]/g)?.length, 2);
  assert.match(html, /href="\/apple\/"/);
});

test("the finder keeps the entries with that name", async () => {
  const { html } = await render(<Finder label="Find" entries={entries} />);
  const root = show(html);
  await attach(root, Finder);
  const input = find<HTMLInputElement>(root, "input");

  type(input, "PEA");
  assert.deepEqual(visible(root, "li a"), ["Pear"]);
  assert.equal(find(root, "output").textContent, "1 of 2");

  type(input, "plum");
  assert.deepEqual(visible(root, "li a"), []);
  assert.deepEqual(visible(root, "ul + p"), ["Nothing has that name."]);

  type(input, "");
  assert.deepEqual(visible(root, "li a"), ["Apple", "Pear"]);
});
