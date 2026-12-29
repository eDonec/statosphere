import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { caseOf, moduleOf, steps } from "../helpers/combinations.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

interface Seen {
  nodeType: number;
  nodeName: string;
  localName: string;
  textContent: string | null;
  value: string;
  attributes: Iterable<{ name: string; value: string }>;
  childNodes: Iterable<Seen>;
}

const seed = 41;
const numbers = Array.from({ length: 50 }, (_, n) => n);
// An error is a right answer, so those with one are not compared. A change of this list is a change of what compiles.
const refused = new Set([0, 2, 5, 6, 8, 10, 11, 14, 20, 26, 28, 33, 39, 42, 45, 48]);

// The page as a reader sees it: without the marks of the compiler, and with each generated id by its place.
const written = (id: string): string => {
  const own = /^data-(c|p|o|r|x|b|k|t|d|q|s|l|enhanced)$|^data-(p|o|r)-/;
  const ids = new Map<string, string>();
  const name = (value: string): string =>
    value.replace(/\bs\d+(-r[\d_]+)*\b/g, (found) => {
      if (!ids.has(found)) ids.set(found, `#${ids.size}`);
      return ids.get(found) as string;
    });
  const write = (node: Seen): string => {
    if (node.nodeType === 3) return name(node.textContent ?? "");
    if (node.nodeType !== 1 || ["TEMPLATE", "SCRIPT"].includes(node.nodeName)) return "";
    const isInput = node.localName === "input";
    const attributes = [...node.attributes].filter((one) => !own.test(one.name) && !(isInput && one.name === "value")).map((one) => `${one.name}=${name(one.name === "style" ? one.value.replace(/\s+|;$/g, "") : one.value)}`);
    if (isInput) attributes.push(`now=${name(node.value)}`);
    return `<${[node.localName, ...attributes.sort()].join(" ")}>${[...node.childNodes].map(write).join("")}</>`;
  };
  return write((globalThis as unknown as { document: { getElementById(id: string): Seen } }).document.getElementById(id));
};

test("small components made of all that can follow show after each change what the build writes for those values", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium", "What differs between browsers has tests of its own.");
  test.setTimeout(120_000);
  const cases = numbers.filter((n) => !refused.has(n)).map((n) => caseOf(n, seed));
  const pageOf = (names: readonly number[]): string => `${names.map((n) => `import { Case${n} } from "../cases/k${n}.tsx";`).join("\n")}\nexport default function Page() {\n  return <main>${names.map((n) => `<Case${n} />`).join("")}</main>;\n}\n`;
  const names: string[] = [];
  const rootOf = async (step: number | undefined): Promise<string> => {
    const name = `combinations-${step ?? "site"}-${process.pid}`;
    names.push(name);
    const root = writeSite(name, { ...devFiles, ...Object.fromEntries(cases.map((one) => [`src/cases/k${one.n}.tsx`, moduleOf(one, step)])), "src/pages/index.tsx": pageOf(cases.map(({ n }) => n)) });
    expect((await build({ root })).diagnostics.filter(({ severity }) => severity === "error").map(({ code, file, message }) => `${code} ${file} ${message}`)).toEqual([]);
    return root;
  };
  try {
    const roots: string[] = [];
    for (const step of [undefined, ...Array(steps).keys()]) roots.push(await rootOf(step));
    const server = await startStaticServer({ root: `${roots[0]}/dist`, level: 1, port: 0 });
    try {
      const errors: string[] = [];
      page.on("pageerror", ({ message }) => errors.push(message));
      await page.goto(server.url);
      const other = await context.newPage();
      const click = (selector: string): Promise<void> => page.locator(selector).evaluateAll((all) => all.forEach((one) => { if (one.isConnected) (one as unknown as { click(): void }).click(); }));
      for (let step = 0; step < steps; step++) {
        if (step > 0) await click(".step");
        await click(".log");
        await other.setContent(readFileSync(`${roots[step + 1]}/dist/index.html`, "utf8").replace(/<script[\s\S]*?<\/script>/g, ""));
        for (const { n } of cases) expect.soft(await page.evaluate(written, `k${n}`), `case ${n} after ${step} changes`).toBe(await other.evaluate(written, `k${n}`));
      }
      expect(errors).toEqual([]);
    } finally {
      await server.close();
    }
  } finally {
    names.forEach(removeSite);
  }
});
