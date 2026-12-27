import assert from "node:assert/strict";
import { test } from "node:test";
import { attach, render } from "statosphere/test";
import { find, show, type } from "../test/dom";
import { Converter } from "./converter";

test("the converter follows what is typed", async () => {
  const { html } = await render(<Converter />);
  const root = show(html);
  assert.equal(find(root, "output").textContent, "68 °F");

  await attach(root, Converter);
  type(find<HTMLInputElement>(root, "input"), "100");

  assert.equal(find(root, "output").textContent, "212 °F");
});
