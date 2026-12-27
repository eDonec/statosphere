import assert from "node:assert/strict";
import { test } from "node:test";
import { render } from "statosphere/test";
import { Counter } from "./counter";

test("the counter starts where it is told to", async () => {
  const { html, live, captures } = await render(<Counter start={5} />);

  assert.match(html, /<output[^>]*>5<\/output>/);
  assert.deepEqual(live, ["Counter"]);
  assert.deepEqual(captures, [{ component: "Counter", values: [5] }]);
});
