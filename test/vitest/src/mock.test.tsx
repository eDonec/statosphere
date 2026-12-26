import { expect, test, vi } from "vitest";
import { render } from "statosphere/test";
vi.mock("./names", () => ({ label: () => "Mocked" }));
import { Counter } from "./counter";
test("a mocked module", async () => {
  expect((await render(<Counter start={5} />)).html).toContain('alt="Mocked"');
});
