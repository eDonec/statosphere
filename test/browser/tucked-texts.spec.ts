import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

// What a use writes between the tags of a component that shows it in a hidden side, and the text after 1, 2, 3 and 4 steps.
const forms: Readonly<Record<string, readonly [use: string, texts: readonly [string, string, string, string]]>> = {
  Alone: ["<Box>{n}</Box>", ["1", "2", "3", "4"]],
  Beside: ["<Box>a{n}b</Box>", ["a1b", "a2b", "a3b", "a4b"]],
  Two: ["<Box>{n}{n * 2}</Box>", ["12", "24", "36", "48"]],
  Choice: ['<Box>{n % 2 ? "odd" : "even"}</Box>', ["odd", "even", "odd", "even"]],
  Number: ["<Box>{n - 2}</Box>", ["-1", "0", "1", "2"]],
  Empty: ['<Box>{n % 2 ? "" : "even"}</Box>', ["", "even", "", "even"]],
  Element: ["<Box><i>e</i>{n}</Box>", ["e1", "e2", "e3", "e4"]],
  Prop: ["<Given text={`t${n}`} />", ["t1", "t2", "t3", "t4"]],
  Through: ["<Around>{n}</Around>", ["1", "2", "3", "4"]],
  Constant: ["<Box>{fixed}</Box>", ["f", "f", "f", "f"]],
};
const page = `import type { Children } from "statosphere";
const fixed = "f";
function Box({ children }: { children?: Children }) {
  let on = $state(false);
  return <div><button type="button" class="show" onClick={() => (on = !on)}>Show</button>{on ? <p>{children}</p> : null}</div>;
}
function Around({ children }: { children?: Children }) {
  return <section><Box>{children}</Box></section>;
}
function Given({ text }: { text: string }) {
  return <section><Box>{text}</Box></section>;
}
function Deep({ children }: { children?: Children }) {
  let on = $state(false);
  let inner = $state(false);
  return <div><button type="button" class="show" onClick={() => (on = !on)}>Show</button><button type="button" class="inner" onClick={() => (inner = !inner)}>Inner</button>{on ? <div>{inner ? <p>{children}</p> : null}</div> : null}</div>;
}
${Object.entries(forms).map(([name, [use]]) => `function ${name}() {\n  let n = $state(0);\n  return <section id="${name}"><button type="button" class="step" onClick={() => (n += 1)}>Step</button>${use}</section>;\n}`).join("\n")}
function Sides() {
  let n = $state(0);
  return <section id="Sides"><button type="button" class="step" onClick={() => (n += 1)}>Step</button><Deep>{n}</Deep></section>;
}
function Rows() {
  let rows = $state([{ id: 1, text: "a" }, { id: 2, text: "b" }]);
  return <section id="Rows"><button type="button" class="step" onClick={() => (rows = [...rows.map((row) => ({ ...row, text: row.text + "!" })), { id: rows.length + 1, text: "c" }])}>Step</button><ul>{rows.map((row) => <li key={row.id}><Box>{row.text}</Box></li>)}</ul></section>;
}
export default () => <main>${Object.keys(forms).map((name) => `<${name} />`).join("")}<Sides /><Rows /></main>;
`;

for (const kind of ["build", "dev"] as const) {
  test.describe(kind, () => {
    const problems: string[] = [];
    let site = "";
    let url = "";
    let close: () => Promise<unknown> = async () => undefined;

    test.beforeAll(async ({ browserName }, info) => {
      test.setTimeout(60_000);
      site = `tucked-texts-${kind}-${browserName}-${info.workerIndex}`;
      const root = writeSite(site, { ...devFiles, "src/pages/index.tsx": page });
      if (kind === "dev") {
        const project = await openDev(root);
        [url, close] = [project.url, () => project.close()];
        return;
      }
      expect((await build({ root })).diagnostics).toEqual([]);
      const server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
      [url, close] = [server.url, () => server.close()];
    });
    test.afterAll(async () => {
      await close();
      removeSite(site);
    });
    test.beforeEach(async ({ page }) => {
      problems.length = 0;
      page.on("pageerror", (error) => problems.push(error.message));
      await page.goto(url);
      await expect(page.locator("[data-c]:not([data-enhanced])")).toHaveCount(0);
    });
    test.afterEach(() => expect(problems).toEqual([]));

    for (const [name, [, texts]] of Object.entries(forms)) {
      test(`${name}: a text between the tags of a component that hides it follows, hidden and shown`, async ({ page }) => {
        const part = page.locator(`#${name}`);
        const step = part.locator(".step");
        const show = part.locator(".show");
        await expect(part.locator("p")).toHaveCount(0);
        await step.click();
        await show.click();
        await expect(part.locator("p")).toHaveText(texts[0]);
        await step.click();
        await expect(part.locator("p")).toHaveText(texts[1]);
        await show.click();
        await step.click();
        await expect(part.locator("p")).toHaveCount(0);
        await show.click();
        await expect(part.locator("p")).toHaveText(texts[2]);
        await step.click();
        await expect(part.locator("p")).toHaveText(texts[3]);
      });
    }

    test("a text in a side of a side", async ({ page }) => {
      const part = page.locator("#Sides");
      await part.locator(".step").click();
      await part.locator(".inner").click();
      await part.locator(".step").click();
      await part.locator(".show").click();
      await expect(part.locator("p")).toHaveText("2");
      await part.locator(".inner").click();
      await part.locator(".step").click();
      await part.locator(".inner").click();
      await expect(part.locator("p")).toHaveText("3");
    });

    test("a text of a row, in rows of the build and in new ones", async ({ page }) => {
      const rows = page.locator("#Rows li");
      const step = page.locator("#Rows .step");
      await rows.first().locator(".show").click();
      await expect(rows.first().locator("p")).toHaveText("a");
      await step.click();
      await expect(rows.first().locator("p")).toHaveText("a!");
      await expect(rows).toHaveCount(3);
      for (const [at, text] of [[1, "b!"], [2, "c"]] as const) {
        await expect(rows.nth(at).locator("p")).toHaveCount(0);
        await rows.nth(at).locator(".show").click();
        await expect(rows.nth(at).locator("p")).toHaveText(text);
      }
      await step.click();
      await expect(rows.locator("p")).toHaveText(["a!!", "b!!", "c!"]);
    });
  });
}
