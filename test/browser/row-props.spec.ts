import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { filesOf, rows, shapeFiles, shapes } from "../helpers/row-props.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const all = Object.values(rows).filter(({ refused }) => refused === undefined);

for (const kind of ["build", "dev"] as const) {
  test.describe(`a component of a row that its build must read, in a ${kind}`, () => {
    const site = `row-props-${kind}-${process.pid}`;
    let server: StaticServer | undefined;
    let dev: DevProject | undefined;
    const errors: string[] = [];

    test.beforeAll(async () => {
      const root = writeSite(site, { ...devFiles, ...filesOf(all.map(({ row }) => row).join(""), all.map(({ still }) => still).join("")) });
      if (kind === "dev") dev = await openDev(root);
      else {
        const result = await build({ root });
        if (!result.ok) throw new Error(result.diagnostics.map(({ message }) => message).join("\n"));
        server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
      }
    });
    test.afterAll(async () => {
      await dev?.close();
      await server?.close();
      removeSite(site);
    });
    test.beforeEach(async ({ page }) => {
      errors.length = 0;
      page.on("pageerror", ({ message }) => errors.push(message));
      await page.goto(server?.url ?? dev?.url ?? "");
      await expect(page.locator("section")).toHaveAttribute("data-enhanced", "");
    });
    test.afterEach(() => expect(errors).toEqual([]));

    test("follows its item", async ({ page }) => {
      await expect(page.locator("#f-a")).toHaveValue("ONE");
      await page.locator(".change").click();
      await expect(page.locator("#f-a")).toHaveValue("NEW");
      await expect(page.locator("li b")).toHaveText(["new", "new"]);
      await expect(page.locator("li b").first()).toHaveAttribute("class", "tone-new");
      await expect(page.locator(".chosen")).toHaveText(["new", "new"]);
      await expect(page.locator(".content")).toHaveText(["new", "new"]);
    });

    test("is whole in a new row, with an id of its own", async ({ page }) => {
      await page.locator(".add").click();
      const row = page.locator("li").nth(2);
      await expect(row.locator("#f-c")).toHaveValue("THREE");
      await expect(row.locator("b")).toHaveAttribute("class", "tone-three");
      await expect(row.locator("#s-c")).toHaveText("three");
      await row.locator(".trigger").click();
      await expect(page.locator(".content:visible")).toHaveText(["three"]);
      expect(new Set(await page.locator(".content").evaluateAll((menus) => menus.map(({ id }) => id))).size).toBe(3);
    });
  });
}

for (const kind of ["build", "dev"] as const) {
  test.describe(`a live component that returns a static one, in a ${kind}`, () => {
    const site = `row-shapes-${kind}-${process.pid}`;
    let server: StaticServer | undefined;
    let dev: DevProject | undefined;

    test.beforeAll(async () => {
      const root = writeSite(site, { ...devFiles, ...shapeFiles() });
      if (kind === "dev") dev = await openDev(root);
      else {
        const result = await build({ root });
        if (!result.ok) throw new Error(result.diagnostics.map(({ message }) => message).join("\n"));
        server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
      }
    });
    test.afterAll(async () => {
      await dev?.close();
      await server?.close();
      removeSite(site);
    });

    test("follows its item in a row and its state beside the list, whatever it gives back", async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", ({ message }) => errors.push(message));
      await page.goto(server?.url ?? dev?.url ?? "");
      await expect(page.locator("section")).toHaveAttribute("data-enhanced", "");
      const seen = (name: string, value: string): Promise<void> => expect.poll(() => page.locator(`.${name}`).evaluateAll((all) => all.flatMap((one) => [...(one.tagName === "UL" ? one.querySelectorAll("li") : [one])].map((place) => place.querySelector("input")?.value ?? place.textContent)))).toEqual(expect.arrayContaining([expect.stringContaining(value)]));
      for (const name of shapes) await seen(name, name === "ItsOwnLive" ? "ONE" : "one");
      await page.locator(".change").click();
      for (const name of shapes) {
        await seen(name, name === "ItsOwnLive" ? "NEW" : "new");
        await expect(page.locator(`.${name}`).filter({ hasText: /one|two/ })).toHaveCount(0);
      }
      await page.locator(".add").click();
      for (const name of shapes) await seen(name, name === "ItsOwnLive" ? "THREE" : "three");
      expect(errors).toEqual([]);
    });
  });
}

const named = `function Named({ id }: { id?: string }) {
  const own = id ?? $id();
  return <label for={own}><input id={own} /></label>;
}
export function App() {
  let on = $state(false);
  let items = $state([{ id: 1 }, { id: 2 }]);
  return <div><Named /><button id="drop" type="button" onClick={() => { items = items.slice(1); }}>drop</button><button id="clear" type="button" onClick={() => { items = []; }}>clear</button><button id="add" type="button" onClick={() => { items = [...items, { id: (items.at(-1)?.id ?? 0) + 1 }]; }}>add</button><button id="on" type="button" onClick={() => { on = !on; }}>on</button>{items.map((item) => <Named key={item.id} id={on ? "a" + item.id : undefined} />)}</div>;
}
`;

for (const kind of ["build", "dev"] as const) {
  test(`a constant made of a prop or \`$id()\` gives each new row an id of its own, in a ${kind}`, async ({ page }) => {
    const site = `row-ids-${kind}-${process.pid}`;
    const root = writeSite(site, { ...devFiles, "src/components/app.tsx": named, "src/pages/index.tsx": 'import { App } from "../components/app.tsx";\nexport default () => <main><App /></main>;\n' });
    if (kind === "build") expect((await build({ root })).diagnostics).toEqual([]);
    const server = kind === "dev" ? await openDev(root) : await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
    try {
      await page.goto(server.url);
      const ids = (): Promise<string[]> => page.locator("label").evaluateAll((labels) => labels.map((label) => `${label.getAttribute("for")} ${label.firstElementChild?.id}`));
      await page.locator("#add").click();
      await page.locator("#add").click();
      const alone = async (count: number): Promise<string[]> => {
        const found = await ids();
        expect(found).toHaveLength(count);
        expect(new Set(found).size).toBe(count);
        for (const pair of found) expect(pair).toMatch(/^(\S+) \1$/);
        return found;
      };
      const first = await alone(5);
      await page.locator("#on").click();
      expect(await ids()).toEqual([first[0], "a1 a1", "a2 a2", "a3 a3", "a4 a4"]);
      await page.locator("#on").click();
      expect(await ids()).toEqual(first);
      await page.locator("#drop").click();
      await page.locator("#add").click();
      expect((await alone(5)).slice(0, 4)).toEqual([first[0], ...first.slice(2)]);
      await page.locator("#clear").click();
      await alone(1);
      await page.locator("#add").click();
      await page.locator("#add").click();
      await alone(3);
    } finally {
      await server.close();
      removeSite(site);
    }
  });
}

const tagged = `const make = (n: number, all: string[]) => ({ n, all });
const Tag = $context<{ box: { n: number; all: string[] }; first: string }>();
function Count() {
  const tag = $use(Tag);
  let seen = $state("");
  $effect(() => { seen = tag.box.all.join("+") + " " + tag.box.n + " " + tag.first; });
  return <output>{seen}</output>;
}
function Item({ n, tags }: { n: number; tags: string[] }) {
  const box = make(n, tags);
  return <li><Tag.Provider value={{ box, first: tags[0] ?? "none" }}><Count /></Tag.Provider><em>{tags.join("+") + " " + n + " " + (tags[0] ?? "none")}</em></li>;
}
export function App() {
  let rows = $state([{ id: 1, tags: ["a"] }, { id: 2, tags: [] as string[] }]);
  return <div><button id="step" type="button" onClick={() => { rows = rows.map((row, at) => (at === 1 ? { ...row, tags: ["b", ...row.tags] } : row)); }}>step</button><button id="add" type="button" onClick={() => { rows = [...rows, { id: 3, tags: ["c", "d"] }]; }}>add</button><ul>{rows.map((row) => <Item key={row.id} n={row.id} tags={row.tags} />)}</ul></div>;
}
`;

for (const kind of ["build", "dev"] as const) {
  test(`a row reads an entry of an array it is given, also for a context, in a ${kind}`, async ({ page }) => {
    const site = `row-entries-${kind}-${process.pid}`;
    const errors: string[] = [];
    page.on("pageerror", ({ message }) => errors.push(message));
    const root = writeSite(site, { ...devFiles, "src/components/app.tsx": tagged, "src/pages/index.tsx": 'import { App } from "../components/app.tsx";\nexport default () => <main><App /></main>;\n' });
    if (kind === "build") expect((await build({ root })).diagnostics).toEqual([]);
    const server = kind === "dev" ? await openDev(root) : await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
    try {
      await page.goto(server.url);
      const reads = async (wanted: string[]): Promise<void> => {
        await expect(page.locator("output")).toHaveText(wanted);
        await expect(page.locator("em")).toHaveText(wanted);
      };
      await reads(["a 1 a", " 2 none"]);
      await page.locator("#step").click();
      await reads(["a 1 a", "b 2 b"]);
      await page.locator("#add").click();
      await reads(["a 1 a", "b 2 b", "c+d 3 c"]);
      expect(errors).toEqual([]);
    } finally {
      await server.close();
      removeSite(site);
    }
  });
}
