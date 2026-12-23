import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const page = (imports: string, body: string): string => `${imports}\nexport default function Page() {\n  return <main>${body}</main>;\n}\n`;

const files: Readonly<Record<string, string>> = {
  ...devFiles,
  "src/components/money.tsx": 'export function Money({ cents, note = "" }: { cents: number; note?: string }) {\n  return <b class="money" title={note}>{(cents / 100).toFixed(2)}</b>;\n}\n',
  "src/components/index.ts": 'export { Money as Price } from "./money.tsx";\n',
  "src/components/total.tsx": 'import { Price } from "./index.ts";\nexport function Total({ sum, big }: { sum: number; big: boolean }) {\n  const taxed = $derived(sum * 2);\n  return <p class="total"><Price cents={taxed} note="taxed" />{big && <i>big</i>}</p>;\n}\n',
  "src/components/clock.tsx": 'import { Total } from "./total.tsx";\nexport function Clock({ start, step }: { start: number; step: number }) {\n  let at = $state(start);\n  return <div class="clock"><button type="button" onClick={() => (at += step)}>{at}</button><Total sum={at} big={at > 300} /></div>;\n}\n',
  "src/components/box.tsx": 'import { Clock } from "./clock.tsx";\nexport function Box() {\n  let step = $state(100);\n  return <section><button type="button" class="step" onClick={() => (step = 50)}>{step}</button><Clock start={step} step={step} /></section>;\n}\n',
  "src/pages/fixed.tsx": page('import { Money } from "../components/money.tsx";\nimport { Total } from "../components/total.tsx";', '<Money cents={500} /><Total sum={700} big />'),
  "src/pages/index.tsx": page('import { Box } from "../components/box.tsx";\nimport { Money } from "../components/money.tsx";', "<Money cents={500} /><Box />"),
};

const site = `live-props-browser-${process.pid}`;
let server: StaticServer;
let root = "";

test.beforeAll(async () => {
  root = writeSite(site, files);
  const result = await build({ root });
  expect(result.diagnostics).toEqual([]);
  server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
});
test.afterAll(async () => {
  await server?.close();
  removeSite(site);
});

test("a page that passes only values of the build to them has no script", () => {
  const html = readFileSync(`${root}/dist/fixed/index.html`, "utf8");
  expect(html).not.toContain("<script");
  expect(html).not.toContain("data-c");
  expect(html).toMatch(/<b class="money" title(="")?>5\.00<\/b><p class="total"><b class="money" title="taxed">14\.00<\/b>/);
});

test("state follows through every component between, and one that only starts a `$state` does not reset it", async ({ page: tab }) => {
  const errors: string[] = [];
  tab.on("pageerror", ({ message }) => errors.push(message));
  await tab.goto(server.url);
  const money = tab.locator(".money");
  const clock = tab.locator(".clock > button");
  await expect(money).toHaveText(["5.00", "2.00"]);
  await expect(tab.locator(".total i")).toHaveCount(0);
  await clock.click();
  await expect(money).toHaveText(["5.00", "4.00"]);
  await tab.locator(".step").click();
  await expect(clock).toHaveText("200");
  await clock.click();
  await expect(clock).toHaveText("250");
  await clock.click();
  await clock.click();
  await expect(money).toHaveText(["5.00", "7.00"]);
  await expect(tab.locator(".total i")).toHaveText("big");
  expect(errors).toEqual([]);
});
