import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { openDev } from "../helpers/dev.ts";
import { percentile, summary, timeEdits } from "../helpers/edit-time.ts";
import { copySite, removeSite, repoRoot } from "../helpers/site.ts";

const restarted = 'document.querySelector("[data-c]") !== globalThis.root';

test("an edit to the example site reaches the browser within 300 ms at the 95th percentile", async ({ page }) => {
  test.setTimeout(60_000);
  const project = await openDev(copySite("edit-time", join(repoRoot, "examples", "site"), ["node_modules", "dist"]));
  try {
    await page.goto(project.url);
    await expect(page.locator("[data-c]").first()).toHaveAttribute("data-enhanced", "");
    const times = await timeEdits(
      page,
      project,
      [
        { name: "markup", file: "src/pages/index.tsx", from: "StatoSphere example site</h1>", to: (n) => `Edited ${n}</h1>`, done: (n) => `document.querySelector("h1").textContent === "Edited ${n}"` },
        { name: "component", file: "src/components/counter.tsx", from: "count -= step", to: (n) => `count -= step + ${n}`, done: () => restarted },
        { name: "stylesheet", file: "src/site.css", from: "rgb(26, 54, 93)", to: (n) => `rgb(1, 2, ${n})`, done: (n) => `getComputedStyle(document.querySelector("h1")).color === "rgb(1, 2, ${n})"` },
      ],
      20,
    );
    console.log(summary(times));
    expect(percentile(Object.values(times).flat(), 0.95)).toBeLessThan(300);
  } finally {
    await project.close();
    removeSite("edit-time");
  }
});
