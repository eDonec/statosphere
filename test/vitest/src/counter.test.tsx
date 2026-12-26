import { expect, test } from "vitest";
import { render } from "statosphere/test";
import { Counter } from "./counter";
test("renders", async () => {
  const { html, live, captures } = await render(<Counter start={5} />);
  expect(html).toMatch(/<output[^>]*>5<\/output>/);
  expect(html).toMatch(/src="\/_stato\/logo-[A-Z0-9]{8}\.svg" alt="Count"/);
  expect(live).toEqual(["Counter"]);
  expect(captures).toEqual([{ component: "Counter", values: [5] }]);
});
