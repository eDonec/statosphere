import assert from "node:assert/strict";
import { test } from "node:test";
import { render } from "statosphere/test";
import { Card } from "./card";

test("a card links its title and ships no script", async () => {
  const { html, live } = await render(<Card title="Tutorial" text="Build a site." href="/tutorial/" />);

  assert.match(html, /<a [^>]*href="\/tutorial\/"[^>]*>Tutorial<\/a>/);
  assert.match(html, /Build a site\./);
  assert.deepEqual(live, []);
});
