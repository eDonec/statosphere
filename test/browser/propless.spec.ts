import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const source = `import { type Children, Slot } from "statosphere";
type N = { month: number; onTurn?: (to: number) => void };
type Nav = (props: N) => JSX.Element;
type Rest = { children?: Children } & Omit<JSX.IntrinsicElements["button"], "children">;
const Std = ({ month, onTurn }: N) => <b onClick={() => onTurn?.(9)}>{month}</b>;
const Own = () => <i>Custom</i>;
function Counts() { let n = $state(0); return <i onClick={() => (n += 1)}>{n}</i>; }
const Outer = () => <Own />;
function Tag({ nav: Nav = Std, month, onTurn }: N & { nav?: Nav }) { return <p><Nav month={month} onTurn={onTurn} /></p>; }
function Call({ render, month }: { render?: Nav; month: number }) { return <p>{render ? render({ month }) : <b>{month}</b>}</p>; }
function Rows({ nav: Nav = Std, month }: { nav?: Nav; month: number }) { return <p>{[1, 2].map((id) => <u key={id}><Nav month={month} /></u>)}</p>; }
function Place({ render, children, ...rest }: { render?: JSX.Element | (() => JSX.Element) } & Rest) { return <Slot of={render ?? <button type="button" />} {...rest}>{children}</Slot>; }
function Demo({ id, nav }: { id: string; nav?: Nav }) {
  let month = $state(1);
  return <section id={id}>
    <button type="button" onClick={() => (month += 1)}>{month}</button>
    <Tag nav={nav} month={month} onTurn={(to) => (month = to)} /><Call render={nav} month={month} /><Rows nav={nav} month={month} />
  </section>;
}
function Slots() {
  let month = $state(1);
  return <section id="slots">
    <button type="button" onClick={() => (month += 1)}>{month}</button>
    <p><Place title={"n " + month}>a</Place></p>
  </section>;
}
export default () => <main>
  <Demo id="std" /><Demo id="own" nav={Own} /><Demo id="inline" nav={() => <i>Custom</i>} /><Demo id="outer" nav={Outer} /><Demo id="counts" nav={Counts} /><Slots />
</main>;
`;

for (const kind of ["build", "dev"] as const) {
  test(`a component that takes no props stands where others follow state (${kind})`, async ({ page }) => {
    const site = `propless-${kind}-${process.pid}-${test.info().project.name}`;
    const root = writeSite(site, { ...devFiles, "src/pages/index.tsx": source });
    const errors: string[] = [];
    page.on("pageerror", ({ message }) => {
      if (!message.endsWith("/_stato/events due to access control checks.")) errors.push(message);
    });
    if (kind === "build") expect((await build({ root })).diagnostics).toEqual([]);
    const server = kind === "dev" ? await openDev(root) : await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
    try {
      await page.goto(new URL("/", server.url).href);
      const texts = (id: string) => page.locator(`#${id} p`).allTextContents();
      for (const id of ["std", "own", "inline", "outer", "counts", "slots"]) {
        const button = page.locator(`#${id} > button`);
        await expect(button).toHaveText("1");
        await button.click();
        await button.click();
        await expect(button).toHaveText("3");
      }
      expect(errors).toEqual([]);
      expect(await texts("std")).toEqual(["3", "3", "33"]);
      for (const id of ["own", "inline", "outer"]) expect(await texts(id)).toEqual(["Custom", "Custom", "CustomCustom"]);
      await page.locator("#counts p i").first().click();
      expect(await texts("counts")).toEqual(["1", "0", "00"]);
      await page.locator("#std p b").first().click();
      expect(await texts("std")).toEqual(["9", "9", "99"]);
      await expect(page.locator("#slots p > :first-child")).toHaveAttribute("title", "n 3");
      expect(errors).toEqual([]);
    } finally {
      await server.close();
      removeSite(site);
    }
  });
}

test("a component that takes no props is refused where `<Slot>` gives it an attribute that follows state", async () => {
  const site = `propless-refused-${process.pid}-${test.info().project.name}`;
  const place = '<Place title={"n " + month}>a</Place>';
  const root = writeSite(site, { ...devFiles, "src/pages/index.tsx": source.replace(place, `${place}<Place render={<Own />} title={"n " + month}>b</Place><Place render={Own} title={"n " + month}>c</Place>`) });
  try {
    const { diagnostics } = await build({ root });
    const message = "`title` on `<Place>`, which is given a component that does not take it, is not supported.";
    expect(diagnostics.map((one) => [one.code, one.message.split("\n")[0]])).toEqual([["SS1900", message], ["SS1900", message]]);
  } finally {
    removeSite(site);
  }
});
