// @vitest-environment happy-dom
import { expect, test } from "vitest";
import { attach, render } from "statosphere/test";
import { Counter } from "./counter";
test("counts", async () => {
  document.body.innerHTML = (await render(<Counter start={5} />)).html;
  const root = document.body.firstElementChild!;
  await attach(root, Counter);
  root.querySelector("button")?.click();
  (root as HTMLElement).click();
  expect(root.querySelector("output")!.textContent).toBe("6");
});
