import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const source = `import { type Children, Slot } from "statosphere";
type Props = { render?: JSX.Element; children?: Children } & Omit<JSX.IntrinsicElements["button"], "children">;
const Far = ({ children, ...rest }: Props) => <i {...rest as object}>{children}</i>;
function Plain({ render, children, ...rest }: Props) { return <Slot of={render ?? <button type="button" />} {...rest}>{children}</Slot>; }
function Demo() {
  let n = $state(0);
  let rows = $state([1]);
  return <section>
    <button type="button" id="add" onClick={() => { n += 1; rows = [...rows, rows.length + 1]; }}>{n}</button>
    <p id="alone"><Plain render={<Far>mine</Far>} title={"n" + n}><em>{n}</em>{n % 2 === 1 ? <s>odd</s> : <u>even</u>}{rows.map((row) => <q key={row}>{row + n}</q>)}</Plain></p>
    <ul>{rows.map((row) => <li key={row}><Plain render={<Far>mine</Far>} title={"n" + n}><em onClick={() => (n += 5)}>{n}</em></Plain><Plain render={<b>host</b>} title={"n" + n}><em>{n}</em></Plain><Plain><u>{n}</u></Plain></li>)}</ul>
    <ol>{rows.map((row) => <li key={row}><Plain render={<b>held</b>}>{n % 2 === 1 ? <s>odd</s> : <u>even</u>}{n > 1 && <s>more</s>}{rows.map((one) => <q key={one}><i>{one + n}</i></q>)}</Plain><Plain>{n}</Plain></li>)}</ol>
  </section>;
}
export default () => <main><Demo /></main>;
`;

for (const kind of ["build", "dev"] as const) {
  test(`a given element keeps its own children in place of those that follow state (${kind})`, async ({ page }) => {
    const site = `own-children-${kind}-${process.pid}-${test.info().project.name}`;
    const root = writeSite(site, { ...devFiles, "src/pages/index.tsx": source });
    const errors: string[] = [];
    page.on("pageerror", ({ message }) => {
      if (!message.endsWith("/_stato/events due to access control checks.")) errors.push(message);
    });
    if (kind === "build") expect((await build({ root })).diagnostics.filter(({ severity }) => severity === "error")).toEqual([]);
    const server = kind === "dev" ? await openDev(root) : await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
    try {
      await page.goto(new URL("/", server.url).href);
      await expect(async () => {
        if ((await page.locator("#add").textContent()) === "0") await page.locator("#add").click();
        await expect(page.locator("ul > li")).toHaveCount(2, { timeout: 500 });
      }).toPass();
      await expect(page.locator("#alone > i")).toHaveAttribute("title", "n1");
      await expect(page.locator("#alone")).toHaveText("mine");
      for (const row of await page.locator("ul > li").all()) {
        await expect(row).toHaveText("minehost1");
        await expect(row.locator("i")).toHaveAttribute("title", "n1");
        await expect(row.locator("b")).toHaveAttribute("title", "n1");
      }
      await page.locator("#add").click();
      await expect(page.locator("ol > li")).toHaveText(["held2", "held2", "held2"]);
      await expect(page.locator("ul > li")).toHaveText(["minehost2", "minehost2", "minehost2"]);
      expect(errors).toEqual([]);
    } finally {
      await server.close();
      removeSite(site);
    }
  });
}
