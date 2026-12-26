import { render } from "statosphere/test";
import { expect, test, vi } from "vitest";
import { Counter } from "./counter";
import { label } from "./names";

vi.mock("./names");

test("a module mocked without a factory, a function mock and an inline snapshot", async () => {
  vi.mocked(label).mockReturnValue("Automatic");
  expect(vi.isMockFunction(label)).toBe(true);
  const { html, live } = await render(<Counter start={1} />);
  expect(html).toContain('alt="Automatic"');
  expect(label).toHaveBeenCalledOnce();
  expect(live).toMatchInlineSnapshot(`
    [
      "Counter",
    ]
  `);
});
