import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { handedCases, handedModule, handedSteps, playHanded } from "../helpers/handed-functions.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

for (const seed of [1, 11]) test(`a function handed down through components shows after each click what a fresh render would: seed ${seed}`, async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "What differs between browsers has tests of its own.");
  test.setTimeout(120_000);
  const cases = handedCases(seed, 125);
  const name = `handed-functions-${seed}-${process.pid}`;
  try {
    const root = writeSite(name, {
      ...devFiles,
      ...Object.fromEntries(cases.map((one) => [`src/cases/k${one.n}.tsx`, handedModule(one)])),
      "src/pages/index.tsx": `${cases.map(({ n }) => `import { Case${n} } from "../cases/k${n}.tsx";`).join("\n")}\nexport default () => <main>${cases.map(({ n }) => `<Case${n} />`).join("")}</main>;\n`,
    });
    expect((await build({ root })).diagnostics.filter(({ severity }) => severity === "error").map(({ code, file, message }) => `${code} ${file} ${message}`)).toEqual([]);
    const server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
    try {
      const errors: string[] = [];
      page.on("pageerror", ({ message }) => errors.push(message));
      await page.goto(server.url);
      expect(await page.evaluate(playHanded, cases.map((one) => ({ n: one.n, steps: handedSteps(one, seed) })))).toEqual([]);
      expect(errors).toEqual([]);
    } finally {
      await server.close();
    }
  } finally {
    removeSite(name);
  }
});
