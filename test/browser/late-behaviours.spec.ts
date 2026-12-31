import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const mark = `export default function mark(root: HTMLElement, props: { n: number; of: string }): void {
  root.dataset.got = (root.dataset.got ?? "") + JSON.stringify(props);
}
`;

const propsOf = (root: string) => (root.includes("<Slot") ? '({ open, render, ...rest }: { open: number; render?: Children } & JSX.IntrinsicElements["div"])' : "({ open }: { open: number })");
const use = "use={mark.with({ n: first, of: word })}";
const slot = `<Slot of={render ?? <div />} {...rest} ${use}>part</Slot>`;

// What a part returns, and what a use gives it beside its value.
const shapes: Readonly<Record<string, readonly [root: string, given?: string]>> = {
  Root: [`<p ${use}>part</p>`],
  Inside: [`<div><p ${use}>part</p></div>`],
  InBranch: [`<div>{first > 0 && <p ${use}>part</p>}</div>`],
  Beside: [`<p title={\`\${first}\`} ${use}>part</p>`],
  RootSlot: [slot],
  InsideSlot: [`<div>${slot}</div>`],
  GivenElement: [`<div>${slot}</div>`, 'render={<b class="given" />}'],
  GivenRoot: [slot, "render={<Live />}"],
  GivenComponent: [`<div>${slot}</div>`, "render={<Live />}"],
  GivenBoth: [`<div>${slot.replace("use=", "title={String(first)} use=")}</div>`, "render={<Live />}"],
};

// These show the value too, so a `load` on them in a side that comes later is refused: test/late-load.test.ts.
const shown: ReadonlySet<string> = new Set(["InBranch", "Beside", "GivenBoth"]);

const parts = Object.entries(shapes).map(([name, [root]]) => `function ${name}${propsOf(root)} {
  let first = $state(open);
  return ${root};
}`).join("\n");

const lists = Object.entries(shapes).map(([name, [, given = ""]]) => `function ${name}Rows() {
  let rows = $state([1]);
  let at = $state(5);
  return <section id="${name}"><button type="button" class="more" onClick={() => (rows = [...rows, rows.length + 1])}>more</button><button type="button" class="other" onClick={() => (rows = rows.map((row) => row + 10))}>other</button><button type="button" class="turn" onClick={() => (at = -at)}>turn</button><button type="button" class="up" onClick={() => (at += 1)}>up</button><ul>{rows.map((row, index) => <li key={index}><${name} open={row} ${given} /></li>)}</ul><div class="side">{at < 0 ? <${name} open={-at} ${given} /> : null}</div><div style="height: 2000px"></div><div class="late">${shown.has(name) ? "" : `{at < 0 ? <${name} open={-at} ${given} load="visible" /> : null}`}</div></section>;
}`).join("\n");

const page = `import { Slot, type Children } from "statosphere";
import mark from "../mark.client";
const word = "all";
function Live({ children, ...props }: { children?: Children } & JSX.IntrinsicElements["p"]) {
  let n = $state(0);
  return <p {...props} data-n={n} onClick={() => (n += 1)}>{children}</p>;
}
${parts}
${lists}
export default () => <main>${Object.keys(shapes).map((name) => `<${name}Rows />`).join("")}</main>;
`;

const sources = { "src/mark.client.ts": mark, "src/pages/index.tsx": page };
const got = (n: number): string => `{"n":${n},"of":"all"}`;

for (const mode of ["build", "dev"] as const) {
  test.describe(`a behaviour whose value comes with its row or side, in a ${mode}`, () => {
    const site = `late-behaviours-${mode}-${process.pid}`;
    let url: string;
    let close: () => Promise<unknown>;

    test.beforeAll(async () => {
      const root = writeSite(site, { ...devFiles, ...sources });
      if (mode === "dev") {
        const dev = await openDev(root);
        [url, close] = [dev.url, () => dev.close()];
        return;
      }
      const result = await build({ root });
      if (!result.ok) throw new Error(result.diagnostics.map(({ code, message }) => `${code} ${message}`).join("\n"));
      const server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
      [url, close] = [server.url, () => server.close()];
    });
    test.afterAll(async () => {
      await close?.();
      removeSite(site);
    });

    const values = (page: Page, where: string) => page.locator(`${where} [data-got]`).evaluateAll((all) => all.map((one) => one.getAttribute("data-got")));

    for (const name of Object.keys(shapes)) {
      test(name, async ({ page }) => {
        const errors: string[] = [];
        page.on("pageerror", ({ message }) => errors.push(message));
        await page.goto(url);
        const click = (what: string) => page.locator(`#${name} .${what}`).click();
        const rows = () => values(page, `#${name} ul`);
        const late = page.locator(`#${name} .late`);
        await expect.poll(rows).toEqual([got(1)]);
        await click("more");
        await click("more");
        await expect.poll(rows).toEqual([got(1), got(2), got(3)]);
        await click("other");
        await click("more");
        await expect.poll(rows).toEqual([got(1), got(2), got(3), got(4)]);

        await click("turn");
        await expect.poll(() => values(page, `#${name} .side`)).toEqual([got(5)]);
        if (!shown.has(name)) {
          await expect(late.locator("[data-l]").first()).toBeAttached();
          await page.waitForTimeout(200);
          expect(await values(page, `#${name} .late`)).toEqual([]);
          await late.scrollIntoViewIfNeeded();
          await expect.poll(() => values(page, `#${name} .late`)).toEqual([got(5)]);
        }
        await click("turn");
        await click("up");
        await click("turn");
        await late.scrollIntoViewIfNeeded();
        for (const side of shown.has(name) ? ["side"] : ["side", "late"]) await expect.poll(() => values(page, `#${name} .${side}`)).toEqual([got(5)]);

        await page.reload();
        await expect.poll(rows).toEqual([got(1)]);
        await click("more");
        await expect.poll(rows).toEqual([got(1), got(2)]);
        const written = await page.locator(`#${name} ul [data-got]`).evaluateAll((all) => all.map((one) => [...one.attributes].filter(({ name, value }) => name.startsWith("data-p") && value.startsWith("{")).map(({ name, value }) => `${name} ${value}`)));
        expect(written[1]).toEqual(written[0]?.map((text) => text.replace('"n":1', '"n":2')));
        expect(written[0]).toHaveLength(1);
        expect(errors).toEqual([]);
      });
    }
  });
}
