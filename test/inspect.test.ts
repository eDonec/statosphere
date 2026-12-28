import assert from "node:assert/strict";
import { test } from "node:test";
import type { Tab } from "../src/cli/browser.ts";
import { listen, type Report, type Site } from "../src/cli/inspect.ts";

test("an error of a script with a malformed address is reported without a place", () => {
  const heard = new Map<string, (event: unknown) => void>();
  const tab = { on: (name: string, hear: (event: unknown) => void) => heard.set(name, hear) } as unknown as Tab;
  const site = { root: "/site", outDir: "/site/dist", origin: "http://localhost:1", config: { base: "/" } } as Site;
  const report: Report = { problems: [], notes: [] };
  listen(tab, site, report, { page() {} });
  for (const path of ["%zz.js", "..%2f..%2fsecret.js", "a.js"]) {
    heard.get("Runtime.exceptionThrown")?.({ exceptionDetails: { text: path, url: `http://localhost:1/${path}`, lineNumber: 0, columnNumber: 0 } });
  }
  assert.deepEqual(report.problems.map(({ message }) => message), ["%zz.js", "..%2f..%2fsecret.js", "a.js (/a.js:1:1)"]);
});
