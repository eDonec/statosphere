import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { chosenFiles, chosenRows, filesOf, givenBeside, bothWays, handedElsewhere, testedFiles, testedNames, handedFiles, returned, returnedFiles, rowOfChosen, rows, shapeFiles, shapes } from "../helpers/row-props.ts";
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

for (const kind of ["build", "dev"] as const) {
  test(`a component that only returns the one that reads the prop follows its item, in a ${kind}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", ({ message }) => errors.push(message));
    const site = `row-returned-${kind}-${process.pid}`;
    const root = writeSite(site, { ...devFiles, ...returnedFiles });
    if (kind === "build") expect((await build({ root })).diagnostics).toEqual([]);
    const server = kind === "dev" ? await openDev(root) : await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
    try {
      await page.goto(server.url);
      await expect(page.locator("section")).toHaveAttribute("data-enhanced", "");
      const see = async (values: readonly string[]): Promise<void> => {
        for (const name of returned) {
          const inputs = page.locator(`.${name} input`);
          await expect(inputs).toHaveCount(values.length);
          expect(await page.evaluate<string[]>(`[...document.querySelectorAll('.${name} input')].map((one) => one.id + ' ' + one.value)`), name).toEqual(values.map((value, at) => `${name}-${"abc"[at]} ${value}`));
        }
      };
      await page.locator(".on").click();
      await see(["ONE", "TWO"]);
      await page.locator(".add").click();
      await see(["ONE", "TWO", "THREE"]);
      await page.locator(".change").click();
      await see(["NEW", "NEW", "NEW"]);
      expect(errors).toEqual([]);
    } finally {
      await server.close();
      removeSite(site);
    }
  });
}

for (const kind of ["build", "dev"] as const) {
  for (const [name, beside] of [["nowhere", ""], ["beside the list", givenBeside]] as const) {
    test(`a component gives one element in each row, where the prop that makes it several is given ${name}, in a ${kind}`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", ({ message }) => errors.push(message));
      const site = `row-chosen-${kind}-${beside.length}-${process.pid}`;
      const root = writeSite(site, { ...devFiles, ...chosenFiles(chosenRows.map(rowOfChosen), beside) });
      if (kind === "build") expect((await build({ root })).diagnostics).toEqual([]);
      const server = kind === "dev" ? await openDev(root) : await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
      try {
        await page.goto(server.url);
        await expect(page.locator("section")).toHaveAttribute("data-enhanced", "");
        await page.locator(".add").click();
        for (const [at, row] of chosenRows.entries()) {
          await expect(page.locator(`.list${at} > li`)).toHaveText(["a", "b"]);
          expect(await page.locator(`.list${at} > li`).evaluateAll((all) => all.map(({ id }) => id))).toEqual([`${row}-a`, `${row}-b`]);
        }
        const clicked = page.locator("#Clicked-b");
        await clicked.click();
        await expect(clicked).toHaveClass("clicked");
        if (beside !== "") await expect(page.locator(".beside")).toHaveText("xsytzu");
        expect(errors).toEqual([]);
      } finally {
        await server.close();
        removeSite(site);
      }
    });
  }
}

for (const kind of ["build", "dev"] as const) {
  for (const [name, given] of Object.entries(handedElsewhere)) {
    test(`a side takes the handler of a component that hands on, where the prop that makes it several is given ${name}, in a ${kind}`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", ({ message }) => errors.push(message));
      const site = `row-handed-${kind}-${name.replaceAll(" ", "-")}-${process.pid}`;
      const root = writeSite(site, { ...devFiles, ...handedFiles(given) });
      if (kind === "build") expect((await build({ root })).diagnostics).toEqual([]);
      const server = kind === "dev" ? await openDev(root) : await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
      try {
        await page.goto(server.url);
        await expect(page.locator("section")).toHaveAttribute("data-enhanced", "");
        const side = page.locator(".side > button");
        await side.dispatchEvent("mousedown");
        await expect(page.locator("output")).toHaveText("1");
        await page.locator(".toggle").click();
        await expect(side).toHaveCount(0);
        await page.locator(".toggle").click();
        await side.dispatchEvent("mousedown");
        await expect(page.locator("output")).toHaveText("2");
        if (given.beside !== undefined) await expect(page.locator("section > b")).toHaveText("given");
        expect(errors).toEqual([]);
      } finally {
        await server.close();
        removeSite(site);
      }
    });
  }
}

for (const kind of ["build", "dev"] as const) {
  test(`a component runs on its own element in one use and beside a template in another, in a ${kind}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", ({ message }) => errors.push(message));
    const site = `row-both-ways-${kind}-${process.pid}`;
    const root = writeSite(site, { ...devFiles, ...bothWays });
    if (kind === "build") expect((await build({ root })).diagnostics).toEqual([]);
    const server = kind === "dev" ? await openDev(root) : await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
    try {
      await page.goto(server.url);
      await expect(page.locator("section")).toHaveAttribute("data-enhanced", "");
      await expect(page.locator(".wide > template")).toHaveCount(3);
      await expect(page.locator(".small template")).toHaveCount(0);
      await expect(page.locator(".small > #small")).toHaveCount(1);
      for (const id of ["wide", "small", "kept"]) {
        for (const name of [`.own-${id}`, `.outer-${id}`]) {
          await page.locator(name).click();
          await expect(page.locator(name)).toHaveText("1");
        }
      }
      for (const id of ["middle", "follows"]) {
        await page.locator(`.own-${id}`).click();
        await expect(page.locator(`.own-${id}`)).toHaveText("1");
      }
      await page.locator(".own-panel").click();
      await expect(page.locator(".own-panel")).toHaveText("1");
      await page.locator(".change").click();
      for (const id of ["wide", "kept", "panel"]) await expect(page.locator(`.${id} b`)).toHaveText("second");
      await expect(page.locator("#follows b")).toHaveText("second");
      await expect(page.locator("#small")).toHaveCount(0);
      await page.locator(".change").click();
      await expect(page.locator("#small b")).toHaveText("second");
      await page.locator(".outer-small").click();
      await expect(page.locator(".outer-small")).toHaveText("2");
      expect(errors).toEqual([]);
    } finally {
      await server.close();
      removeSite(site);
    }
  });

  test(`a row and a side take the handler of a component that chooses by a test of a prop, in a ${kind}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", ({ message }) => errors.push(message));
    const site = `row-tested-${kind}-${process.pid}`;
    const root = writeSite(site, { ...devFiles, ...testedFiles(true, true) });
    if (kind === "build") expect((await build({ root })).diagnostics.filter(({ severity }) => severity === "error")).toEqual([]);
    const server = kind === "dev" ? await openDev(root) : await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
    try {
      await page.goto(server.url);
      await expect(page.locator("section")).toHaveAttribute("data-enhanced", "");
      await page.locator(".add").click();
      await page.locator(".toggle").click();
      await page.locator(".toggle").click();
      for (const name of testedNames) {
        await expect(page.locator(`.${name} > li`)).toHaveText(["a", "b"]);
        for (const row of [`#${name}-b`, `.side-${name} > li`]) {
          await page.locator(row).dispatchEvent("click");
          await expect(page.locator(row)).toHaveClass("clicked");
        }
      }
      expect(errors).toEqual([]);
    } finally {
      await server.close();
      removeSite(site);
    }
  });
}
