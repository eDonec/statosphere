import { expect, type Page, test } from "@playwright/test";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const site = `dev-order-${process.pid}`;
const adds = (name: string): string => `import { log } from "./log.ts";\nlog.push("${name}");\nexport const ${name} = log.length;\n`;
const part = (id: string): string => `import { log } from "./log.ts";
import { a } from "./a.ts";
import { b } from "./b.ts";
const last = Math.max(a, b);
export function Part() {
  let n = $state(0);
  return <button type="button" id="${id}" onClick={() => (n += 1)}>{n + ":" + log.join() + (last > 9 ? "?" : "")}</button>;
}
`;
const pageOf = (name: string): string => `import { Part } from "../part-${name}.tsx";\nexport default () => <main><p>text</p><Part /></main>;\n`;
const files = {
  ...devFiles,
  "package.json": '{ "type": "module" }',
  "src/log.ts": "export const log: string[] = [];\n",
  "src/a.ts": adds("a"),
  "src/b.ts": adds("b"),
  "src/part-one.tsx": part("one"),
  "src/part-two.tsx": part("two"),
  "src/pages/index.tsx": pageOf("one"),
  "src/pages/two.tsx": pageOf("two"),
};

const turned = (name: string): string => part(name).replace(/(import \{ a \}.*\n)(import \{ b \}.*\n)/, "$2$1");
const withC = (name: string): string => turned(name).replace("import { b }", 'import { c } from "./c.ts";\nimport { b }').replace("max(a, b)", "max(a, b, c)");
const quiet = (name: string): string => adds(name).replace(/log\.push.*\n/, "");

interface Session extends DevProject {
  order(one: string, two?: string): Promise<void>;
  between(): Promise<void>;
  each(textOf: (name: string) => string): Promise<void>;
}

async function inDev(page: Page, more: Record<string, string>, run: (session: Session) => Promise<void>): Promise<void> {
  const project = await openDev(writeSite(site, { ...files, ...more }));
  let count = 0;
  try {
    await run({
      ...project,
      async order(one, two = one) {
        for (const [path, expected] of [["/", one], ["/two/", two]] as const) {
          await page.goto(new URL(path, project.url).href);
          const button = page.locator("main button");
          await expect(button).toHaveText(`0:${expected}`);
          await button.click();
          await expect(button).toHaveText(`1:${expected}`);
        }
        await page.goto("about:blank");
      },
      async between() {
        count += 1;
        await project.after(() => project.edit("src/pages/index.tsx", "<p>", `<p>${count}`));
        await project.after(() => project.edit("src/part-one.tsx", "n += 1", "n += 1 + 0"));
        await project.after(() => project.edit("src/log.ts", "export", `const at${count} = ${count};\nexport`));
      },
      async each(textOf) {
        for (const name of ["one", "two"]) await project.after(() => project.write(`src/part-${name}.tsx`, textOf(name)));
      },
    });
  } finally {
    await project.close();
  }
}

test.describe("the order of the modules in dev, after edits that leave it", () => {
  test.afterAll(() => removeSite(site));

  test("follows an import line, a statement at load and a module that comes or goes", ({ page }) =>
    inDev(page, {}, async ({ order, between, each, after, edit, write }) => {
      await order("a,b");
      await between();
      await order("a,b");
      await each(turned);
      await order("b,a");
      await between();
      await order("b,a");
      await after(() => write("src/b.ts", quiet("b")));
      await order("a");
      await between();
      await after(() => write("src/b.ts", adds("b")));
      await order("b,a");
      await after(() => write("src/c.ts", adds("c")));
      await each(withC);
      await order("c,b,a");
      await between();
      await order("c,b,a");
      await each(turned);
      await order("b,a");
      await after(() => edit("src/a.ts", "import", 'import { c } from "./c.ts";\nexport const more = () => c;\nimport'));
      await order("b,c,a");
    }));

  test("is that of each page where one of them turns its import lines round", ({ page }) =>
    inDev(page, {}, async ({ order, between, after, write }) => {
      await between();
      await order("a,b");
      await after(() => write("src/part-two.tsx", turned("two")));
      await order("a,b", "b,a");
      await between();
      await order("a,b", "b,a");
      await after(() => write("src/part-two.tsx", part("two")));
      await order("a,b");
    }));

  test("is that of each page where a module gets a statement that does something as it loads, and imports what it did", ({ page }) => {
    const [log, own] = ["export const log: string[] = [];\nObject.assign(globalThis, { log });\n", "export const b = 1;\n"];
    return inDev(page, { "src/log.ts": log, "src/b.ts": own, "src/part-two.tsx": turned("two") }, async ({ order, between, after, write }) => {
      await order("a");
      await between();
      await order("a");
      await after(() => write("src/b.ts", `(globalThis as unknown as { log: string[] }).log.push("b");\n${own}`));
      await order("a,b", "b,a");
    });
  });
});
