import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

test.describe.configure({ timeout: 120_000 });

const forms = {
  Fixed: "<Box>{list.map((one) => <i key={one}>{one}</i>)}</Box>",
  Own: "<Box>{row.own.map((one) => <i key={one}>{one}</i>)}</Box>",
  State: "<Box>{all.map((one) => <i key={one}>{one}</i>)}</Box>",
  Nested: '<Box>{row.sets.map((set) => <u key={set.id}>{set.of.map((one) => <i key={one}>{one}</i>)}</u>)}</Box>',
  Twice: "<Box><Box>{row.own.map((one) => <i key={one}>{one}</i>)}</Box></Box>",
  Double: "<Two>{row.own.map((one) => <i key={one}>{one}</i>)}</Two>",
  Around: '<Box><em title={row.own.join("")}>{row.own.map((one) => <i key={one}>{one}</i>)}</em></Box>',
};
const name = (form: string): string => form.toLowerCase();
const page = Object.entries(forms).map(([form, use]) => `function ${form}() {
  let rows = $state<Row[]>([]);
  let all = $state(["a", "b"]);
  return (
    <section id="${name(form)}">
      <button type="button" class="add" onClick={() => (rows = [...rows, rowOf(rows.length)])}>Add</button>
      <button type="button" class="change" onClick={() => { all = [...all, "c"]; rows = rows.map((row) => ({ ...row, own: [...row.own, "z"], sets: [...row.sets, { id: 9, of: ["z"] }] })); }}>Change</button>
      <ul>{rows.map((row) => <li key={row.id}>${use}</li>)}</ul>
      <p>{all.length}</p>
    </section>
  );
}
`).join("");
const files: Readonly<Record<string, string>> = {
  ...devFiles,
  "src/pages/index.tsx": `import type { Children } from "statosphere";
interface Row { id: number; own: string[]; sets: { id: number; of: string[] }[] }
const list = ["a", "b"];
const rowOf = (id: number): Row => ({ id, own: ["x" + id, "y"], sets: [{ id: 1, of: ["m" + id, "n"] }, { id: 2, of: ["o"] }] });
function Box({ children }: { children?: Children }) {
  let on = $state(false);
  return <div><button type="button" class="show" onClick={() => (on = !on)}>Show</button>{on ? <div>{children}</div> : null}</div>;
}
function Two({ children }: { children?: Children }) {
  let on = $state(false);
  let more = $state(false);
  return <div><button type="button" class="show" onClick={() => { on = !on; more = on; }}>Show</button>{on ? <div>{more ? <p>{children}</p> : null}</div> : null}</div>;
}
function Late({ children }: { children?: Children }) {
  let on = $state(false);
  return <div><button type="button" class="show" onClick={() => (on = !on)}>Show</button>{on ? <p>{children}</p> : null}</div>;
}
function Wrap({ children }: { children?: Children }) {
  const id = $id();
  return <div id={id}>{id.includes("-r0_") ? <Late>{children}</Late> : children}</div>;
}
function Some() {
  let rows = $state([{ id: 0 }, { id: 1 }]);
  return <section id="some"><button type="button" class="add" onClick={() => (rows = [...rows, { id: rows.length }])}>Add</button><ul>{rows.map((row) => <li key={row.id}><Wrap>{list.map((one) => <i key={one}>{one}</i>)}</Wrap></li>)}</ul></section>;
}
${page}function Boxed({ children }: { children?: Children }) {
  let on = $state(false);
  return <div><button type="button" class="show" onClick={() => (on = !on)}>Show</button>{on ? <p>{children}</p> : null}</div>;
}
function Outer() {
  let open = $state(false);
  let rows = $state([1]);
  return <section id="outer"><button type="button" class="turn" onClick={() => (open = !open)}>Turn</button><button type="button" class="add" onClick={() => (rows = [...rows, rows.length + 1])}>Add</button><div>{open ? <ul>{rows.map((row) => <li key={row}><Boxed>{list.map((one) => <i key={one}>{one}</i>)}</Boxed></li>)}</ul> : null}</div></section>;
}
function Inner() {
  let open = $state(false);
  let rows = $state([1]);
  return <section id="inner"><button type="button" class="turn" onClick={() => (open = !open)}>Turn</button><button type="button" class="add" onClick={() => (rows = [...rows, rows.length + 1])}>Add</button><ul>{rows.map((row) => <li key={row}>{open ? <Boxed>{list.map((one) => <i key={one}>{one}</i>)}</Boxed> : null}</li>)}</ul></section>;
}
export default () => <main><Some /><Outer /><Inner />${Object.keys(forms).map((form) => `<${form} />`).join("")}</main>;
`,
};

const texts: Readonly<Record<keyof typeof forms, readonly [first: string, second: string, changed: string]>> = {
  Fixed: ["ab", "ab", "ab"],
  Own: ["x0y", "x1y", "x0yz"],
  State: ["ab", "ab", "abc"],
  Nested: ["m0no", "m1no", "m0noz"],
  Twice: ["x0y", "x1y", "x0yz"],
  Double: ["x0y", "x1y", "x0yz"],
  Around: ["x0y", "x1y", "x0yz"],
};

const press = async (page: Page, form: string, row: number): Promise<void> => {
  for (let at = 0; ; at += 1) {
    const button = page.locator(`#${name(form)} li`).nth(row).locator(".show").nth(at);
    if ((await button.count()) === 0) return;
    await button.click();
  }
};

for (const mode of ["build", "dev"] as const) {
  test.describe(mode, () => {
    let served: { url: string; close(): Promise<void> };
    const problems: string[] = [];
    test.beforeAll(async ({ browserName }, info) => {
      const site = `tucked-lists-${mode}-${browserName}-${info.workerIndex}`;
      const root = writeSite(site, files);
      let open: StaticServer | DevProject;
      if (mode === "dev") open = await openDev(root);
      else {
        expect((await build({ root })).diagnostics).toEqual([]);
        open = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
      }
      served = { url: open.url, close: async () => { await open.close(); removeSite(site); } };
    });
    test.afterAll(() => served.close());
    test.beforeEach(async ({ page }) => {
      problems.length = 0;
      page.on("pageerror", (error) => problems.push(error.message));
      await page.goto(served.url);
      await expect(page.locator("section[data-enhanced]")).toHaveCount(Object.keys(forms).length + 3);
    });
    test.afterEach(() => expect(problems).toEqual([]));

    test("a list that only the new rows hide, beside rows of the build that show it", async ({ page }) => {
      const rows = page.locator("#some li");
      await expect(rows.locator("i")).toHaveText(["a", "b", "a", "b"]);
      await page.locator("#some .add").click();
      await expect(rows).toHaveCount(3);
      await expect(rows.nth(2).locator("i")).toHaveCount(0);
      await rows.nth(2).locator(".show").click();
      await expect(rows.nth(2).locator("i")).toHaveText(["a", "b"]);
      await expect(rows.nth(0).locator("i")).toHaveText(["a", "b"]);
    });

    for (const place of ["outer", "inner"]) {
      test(`a list between the tags of a component that hides it, in a row, with a side around the ${place === "outer" ? "list of rows" : "component"}`, async ({ page }) => {
        const part = page.locator(`#${place}`);
        const rows = part.locator("li");
        await part.locator(".turn").click();
        await expect(rows).toHaveCount(1);
        await expect(rows.first().locator("i")).toHaveCount(0);
        await rows.first().locator(".show").click();
        await expect(rows.first().locator("i")).toHaveText(["a", "b"]);
        await part.locator(".turn").click();
        await expect(rows.locator("i")).toHaveCount(0);
        await part.locator(".turn").click();
        await expect(rows.first().locator("i")).toHaveText(["a", "b"]);
        await part.locator(".add").click();
        await expect(rows).toHaveCount(2);
        await expect(rows.nth(1).locator("i")).toHaveCount(0);
        await rows.nth(1).locator(".show").click();
        await expect(rows.nth(1).locator("i")).toHaveText(["a", "b"]);
        await expect(rows.first().locator("i")).toHaveText(["a", "b"]);
      });
    }

    for (const [form, [first, second, changed]] of Object.entries(texts)) {
      test(`${form}: a list between the tags of a component that hides it, in new rows`, async ({ page }) => {
        const section = page.locator(`#${name(form)}`);
        const shown = (row: number) => section.locator("li").nth(row).locator("i");
        const text = async (row: number): Promise<string> => (await shown(row).allTextContents()).join("");
        await section.locator(".add").click();
        await section.locator(".add").click();
        await expect(section.locator("li")).toHaveCount(2);
        await expect(shown(0)).toHaveCount(0);
        await press(page, form, 0);
        await expect.poll(() => text(0)).toBe(first);
        await expect(shown(1)).toHaveCount(0);
        await press(page, form, 1);
        await expect.poll(() => text(1)).toBe(second);
        await section.locator("li").first().locator(".show").first().click();
        await expect(shown(0)).toHaveCount(0);
        await section.locator(".change").click();
        await section.locator("li").first().locator(".show").first().click();
        await expect.poll(() => text(0)).toBe(changed);
        await expect.poll(() => text(1)).toBe(changed.replace("0", "1"));
        await section.locator(".add").click();
        await press(page, form, 2);
        await expect.poll(() => text(2)).toBe(form === "State" || form === "Fixed" ? changed : first.replace("0", "2"));
      });
    }
  });
}
