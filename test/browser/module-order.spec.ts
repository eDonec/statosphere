import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const reader = (name: string, imports: string, read: string): Record<string, string> => ({
  [`src/${name}.tsx`]: `${imports}export function Part() {\n  let n = $state(0);\n  return <button type="button" onClick={() => (n += 1)}>{n + ":" + ${read}}</button>;\n}\n`,
  [`src/pages/${name}.tsx`]: `import { Part } from "../${name}.tsx";\nexport default () => <main><Part /></main>;\n`,
});
const says = (what: string): string => `import { log } from "./log.ts";\nlog.push("${what}");\nexport const ${what} = "${what}";\n`;

const inGroup = (group: string, what: string, first = "", more = ""): Record<string, string> => ({ [`src/${group}/${what}.ts`]: `${first}import { log } from "./log.ts";\nlog.push("${what}");\nexport const ${what} = "${what}";\n${more}` });
const group = (name: string, order: readonly string[], shared: readonly string[], again = false): Record<string, string> => ({
  [`src/${name}/log.ts`]: "export const log: string[] = [];\n",
  ...Object.assign({}, ...order.map((one) => inGroup(name, one))),
  [`src/${name}/order.ts`]: `${order.map((one) => `import { ${one} } from "./${one}.ts";\n`).join("")}import { log } from "./log.ts";\nexport const order = log.join() + (${order.join(" + ")}).length;\n`,
  ...Object.assign({}, ...(again ? [name, `${name}-too`] : [name]).map((page) => reader(page, `import { order } from "./${name}/order.ts";\n`, "order"))),
  ...Object.assign({}, ...shared.map((one) => reader(`${name}${one}`, `import { ${one} } from "./${name}/${one}.ts";\n`, one))),
});

const scripts = (page: string, parts: readonly string[], load = ""): Record<string, string> => {
  const list = `(globalThis as unknown as { "log-${page}": string[] })["log-${page}"]`;
  const module = (name: string, first = ""): string => `${first}${list} ??= [];\n${list}.push("${name}");\nexport const ${name} = 1;\n`;
  const imports: Readonly<Record<string, readonly string[]>> = { alpha: ["m"], omega: ["o"], both: ["m", "o"] };
  return {
    [`src/${page}/m.ts`]: module("m"),
    [`src/${page}/n.ts`]: module("n"),
    [`src/${page}/o.ts`]: module("o", 'import "./n.ts";\n'),
    ...Object.fromEntries(parts.flatMap((part) => [
      [`src/${page}/${part}-seen.ts`, `${(imports[part] ?? []).map((one) => `import "./${one}.ts";\n`).join("")}export const seen = ${list}.join();\n`],
      [`src/${page}/${part}.tsx`, `import { seen } from "./${part}-seen.ts";\nexport function Part() {\n  let n = $state(0);\n  return <button type="button" onClick={() => (n += 1)}>{n + ":" + seen}</button>;\n}\n`],
    ])),
    [`src/pages/${page}.tsx`]: `${parts.map((part) => `import { Part as ${part.toUpperCase()} } from "../${page}/${part}.tsx";\n`).join("")}export default () => <main>${parts.map((part) => `<${part.toUpperCase()}${load} />`).join("")}</main>;\n`,
  };
};

const beside = (page: string, order: readonly string[], late: string): Record<string, string> => ({
  [`src/${page}/list.ts`]: "export const list: string[] = [];\n",
  ...Object.fromEntries(["first", "last"].flatMap((one) => [
    [`src/${page}/${one}.ts`, `import { list } from "./list.ts";\nlist.push("${one}");\nexport const ${one} = list.join();\n`],
    [`src/${page}/${one}-part.tsx`, `import { ${one} } from "./${one}.ts";\nexport function Part() {\n  let n = $state(0);\n  return <button type="button" onClick={() => (n += 1)}>{n + ":" + ${one}}</button>;\n}\n`],
  ])),
  [`src/pages/${page}.tsx`]: `${order.map((one) => `import { Part as ${one.toUpperCase()} } from "../${page}/${one}-part.tsx";\n`).join("")}export default () => <main>${order.map((one) => `<${one.toUpperCase()}${one === late ? ' load="visible"' : ""} />`).join("")}</main>;\n`,
});

const files = {
  ...devFiles,
  "package.json": '{ "type": "module" }',
  "src/pages/index.tsx": "export default () => <main>a</main>;\n",
  "src/value.ts": 'export const list = ["a", "b"];\n',
  "src/other.ts": 'import { list } from "./value.ts";\nlist.push("cc");\nexport const two = 2;\n',
  "src/third.ts": 'import "./other.ts";\nimport { list } from "./value.ts";\nexport const start = list.length;\n',
  "src/log.ts": "export const log: string[] = [];\n",
  "src/x.ts": says("x"),
  "src/y.ts": says("y"),
  "src/z.ts": says("z"),
  "src/order.ts": 'import { z } from "./z.ts";\nimport { x } from "./x.ts";\nimport { y } from "./y.ts";\nimport { log } from "./log.ts";\nexport const order = log.join() + (z + x + y).length;\n',
  ...reader("first", 'import { start } from "./third.ts";\n', "start"),
  ...reader("second", 'import { start } from "./third.ts";\n', "start"),
  ...reader("fourth", 'import { two } from "./other.ts";\n', "two"),
  ...reader("fifth", 'import { list } from "./value.ts";\n', "list[0]"),
  ...reader("every", 'import { order } from "./order.ts";\n', "order"),
  ...reader("every-again", 'import { order } from "./order.ts";\n', "order"),
  ...group("private", ["p", "x"], ["x"]),
  ...group("around", ["p", "x", "q"], ["x"]),
  ...group("between", ["p", "x", "q"], ["x"], true),
  ...group("ring", ["a"], [], true),
  ...inGroup("ring", "a", 'import { late } from "./b.ts";\n', "export const early = (): number => late;\n"),
  ...inGroup("ring", "b", 'import "./c.ts";\nimport { early } from "./a.ts";\n', "export const late = 2;\nexport const back = (): number => early();\n"),
  ...inGroup("ring", "c"),
  ...group("due", ["b", "d"], [], true),
  ...inGroup("due", "a", 'import { back } from "./b.ts";\n', "export const early = (): number => back();\n"),
  ...inGroup("due", "b", 'import { early } from "./a.ts";\nimport "./c.ts";\n', "export const back = (): number => 2;\nexport const round = (): number => early();\n"),
  ...inGroup("due", "c"),
  ...group("passes", ["b"], [], true),
  ...inGroup("passes", "b", 'export { a as again } from "./a.ts";\nexport { c as third } from "./c.ts";\n'),
  ...inGroup("passes", "a", 'import "./c.ts";\nimport { b } from "./b.ts";\n', "export const other = (): string => b;\n"),
  ...inGroup("passes", "c"),
  ...group("sides", ["a"], [], true),
  ...inGroup("sides", "a", 'import { b } from "./b.ts";\n', "export const other = (): string => b;\n"),
  ...inGroup("sides", "b", 'import { a } from "./a.ts";\n', "export const other = (): string => a;\n"),
  "src/sides/late.ts": 'import { b } from "./b.ts";\nimport { log } from "./log.ts";\nexport const order = log.join() + b.length;\n',
  ...reader("other-side", 'import { order } from "./sides/late.ts";\n', "order"),
  ...scripts("one-two", ["alpha", "omega"]),
  ...scripts("two-one", ["omega", "alpha"]),
  ...scripts("slow", ["both"], ' load="visible"'),
  ...beside("beside", ["first", "last"], ""),
  ...beside("beside-late", ["first", "last"], "last"),
  ...reader("only-x", 'import { x } from "./x.ts";\n', "x"),
  ...reader("only-y", 'import { y } from "./y.ts";\n', "y"),
  ...reader("only-z", 'import { z } from "./z.ts";\n', "z"),
};
const expected: Readonly<Record<string, string>> = { first: "3", second: "3", fourth: "2", fifth: "a", every: "z,x,y3", "every-again": "z,x,y3", private: "p,x2", privatex: "x", around: "p,x,q3", aroundx: "x", between: "p,x,q3", "between-too": "p,x,q3", betweenx: "x", ring: "c,b,a1", "ring-too": "c,b,a1", due: "a,c,b,d2", "due-too": "a,c,b,d2", passes: "c,a,b1", "passes-too": "c,a,b1", "only-x": "x", "only-y": "y", "only-z": "z" };

const entered: Readonly<Record<string, string>> = { sides: "b,a1", "sides-too": "b,a1", "other-side": "a,b1" };

const afterClick: Readonly<Record<string, readonly string[]>> = { "one-two": ["1:m", "1:m,n,o"], "two-one": ["1:n,o", "1:n,o,m"], slow: ["1:m,n,o"], beside: ["1:first", "1:first,last"], "beside-late": ["1:first", "1:first,last"] };

for (const mode of ["build", "dev"]) {
  test(`the modules that scripts share run in the order of their imports (${mode})`, async ({ page }) => {
    const site = `module-order-${mode}-${process.pid}`;
    const root = writeSite(site, files);
    let project: { url: string; close(): Promise<void> };
    if (mode === "dev") project = await openDev(root);
    else {
      const result = await build({ root });
      expect([result.ok, result.diagnostics]).toEqual([true, []]);
      project = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
    }
    try {
      const shown: Record<string, string> = {};
      for (const name of [...Object.keys(expected), ...Object.keys(entered)]) {
        await page.goto(new URL(`/${name}/`, project.url).href);
        const button = page.locator("main button");
        const first = await button.textContent();
        await button.click();
        await expect(button).toHaveText(/^1:/);
        shown[name] = name in entered ? `${await button.textContent()}` : `${first} ${await button.textContent()}`;
      }
      expect.soft(shown).toEqual(Object.fromEntries([...Object.entries(expected).map(([name, text]) => [name, `0:${text} 1:${text}`]), ...Object.entries(entered).map(([name, text]) => [name, `1:${text}`])]));
      for (const [name, wanted] of Object.entries(afterClick)) {
        await page.goto(new URL(`/${name}/`, project.url).href);
        const buttons = page.locator("main button");
        for (const button of await buttons.all()) {
          await expect(async () => {
            await button.click();
            await expect(button).not.toHaveText(/^0:/, { timeout: 200 });
          }).toPass();
        }
        expect.soft((await buttons.allTextContents()).map((text) => text.replace(/^\d+/, "1")), name).toEqual(wanted);
      }
    } finally {
      await project.close();
      removeSite(site);
    }
  });
}
