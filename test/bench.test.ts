import assert from "node:assert/strict";
import { rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { chromium } from "@playwright/test";
import { build } from "../src/build/index.ts";
import { openDev } from "./helpers/dev.ts";
import { percentile, summary, timeEdits } from "./helpers/edit-time.ts";
import { repoRoot } from "./helpers/site.ts";
import { utilityConfig } from "./helpers/utility-css.ts";

const root = join(repoRoot, ".tmp", "bench-site");
const skip = process.env.npm_lifecycle_event === "bench" ? false : "run by npm run bench";

for (const [name, config] of [
  ["without plugins", undefined],
  ["with a utility CSS plugin and a plugin that sees every import", utilityConfig],
] as const) test(`the generated site of 200 components and 500 pages meets SPEC 25.3 ${name}`, { skip }, async (t) => {
  const configPath = join(root, config === undefined ? "stato.config.ts" : "plugins.config.ts");
  if (config !== undefined) writeFileSync(configPath, config);
  const untouched = performance.now();
  assert.ok((await build({ root, configPath })).ok);
  t.diagnostic(`first build, on files just written: ${Math.round(performance.now() - untouched)} ms`);
  const cold = performance.now();
  const project = await openDev(root, { configPath });
  const browser = await chromium.launch();
  try {
    assert.equal((await fetch(new URL("/p00/", project.url))).status, 200);
    const first = performance.now() - cold;
    t.diagnostic(`cold start to first page: ${Math.round(first)} ms`);
    const page = await browser.newPage();
    await page.goto(new URL("/p00/", project.url).href);
    await page.waitForSelector("[data-enhanced]");
    const restarted = 'document.querySelector("[data-c]") !== globalThis.root';
    const edits = [
      { name: "page markup", file: "src/pages/p00.tsx", from: "Page 0</h1>", to: (n: number) => `Edited ${n}</h1>`, done: (n: number) => `document.querySelector("h1").textContent === "Edited ${n}"` },
      { name: "component markup", file: "src/components/c001.tsx", from: "Component 1<", to: (n: number) => `Changed ${n}<`, done: (n: number) => `document.querySelector(".c001 p").textContent === "Changed ${n}"` },
      { name: "component handler", file: "src/components/c000.tsx", from: "n += step", to: (n: number) => `n -= step + ${n}`, done: () => restarted },
    ];
    const times = await timeEdits(page, project, edits, 20);
    for (const line of summary(times).split("\n")) t.diagnostic(line);
    const p95 = percentile(Object.values(times).flat(), 0.95);
    t.diagnostic(`all edits, 95th percentile: ${p95} ms`);
    const seen = await timeEdits(page, project, [{ name: "a prop of a component, which its importers see and the target leaves out", file: "src/components/c000.tsx", from: "step = 1", to: (n: number) => `step = ${n + 1}`, done: () => restarted }], 20);
    t.diagnostic(summary(seen));
    const start = performance.now();
    assert.ok((await build({ root, configPath })).ok);
    const full = performance.now() - start;
    t.diagnostic(`full build: ${Math.round(full)} ms`);
    assert.ok(first < 3000, "cold start under 3 s");
    assert.ok(p95 < 300, "edits under 300 ms");
    assert.ok(full < 20_000, "full build under 20 s");
  } finally {
    await browser.close();
    await project.close();
    if (config !== undefined) rmSync(configPath);
  }
});
