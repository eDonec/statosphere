import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const head = `type Fn = (x: number) => string;
const shout: Fn = (x) => "s" + x;
const hush: Fn = (x) => "h" + x;
`;
const opened = (use: string): string => `export default function Page() { let n = $state(0); let open = $state(false); return <main><button type="button" onClick={() => { n += 1; open = !open; }}>go</button><output>{open ? <section>${use}</section> : null}</output></main>; }\n`;

const sides: Readonly<Record<string, readonly [source: string, first: string, second: string]>> = {
  context: [`${head}const C = $context.live<{ fn: Fn }>();
function Give({ fn }: { fn: Fn }) { return <div><C.Provider value={{ fn }}><Read /></C.Provider></div>; }
function Read() { const c = $use(C); return <b>{c.fn(1)}</b>; }
${opened("<Give fn={n > 1 ? shout : hush} />")}`, "h1", "s1"],
  between: [`${head}function Give({ fn, children }: { fn: Fn; children: (o: { textOf: Fn }) => JSX.Element }) { return <div>{children({ textOf: fn })}</div>; }
function Leaf({ fn }: { fn: Fn }) { let k = $state(1); return <b title={String(k)} onClick={() => (k += 1)}>{fn(k)}</b>; }
${opened("<Give fn={n > 1 ? shout : hush}>{(o) => <Leaf fn={(x) => o.textOf(x)} />}</Give>")}`, "h1", "s1"],
  value: [`function Give({ by, children }: { by: number; children: (o: { by: number }) => JSX.Element }) { return <div>{children({ by })}</div>; }
function Leaf({ by }: { by: number }) { let k = $state(1); return <b title={String(k)} onClick={() => (k += 1)}>{by + k}</b>; }
${opened("<Give by={n * 10}>{(o) => <Leaf by={o.by} />}</Give>")}`, "11", "31"],
};

const tested = (provider: string, more = ""): string => `type Fn = (x: number) => string;
const B = $context<{ fn?: Fn }>();
function Leaf({ fn }: { fn?: Fn }) { return <b>{fn ? "has" : "lacks"}</b>; }
function Rows({ fn }: { fn?: Fn }) { let rows = $state([1]); return <div><button type="button" onClick={() => (rows = [...rows, 2])}>more</button><ul>{rows.map((row) => <li key={row}><Leaf fn={fn} /></li>)}</ul></div>; }
function Read() { const { fn } = $use(B); return <div><Rows fn={fn} /></div>; }
${more}export default function Page() { let n = $state(0); return <main><button type="button" onClick={() => (n += 1)}>n</button>${provider}</main>; }
`;

const rows: Readonly<Record<string, readonly [source: string, text: string]>> = {
  has: [tested('<B.Provider value={{ fn: (x) => "i" + x }}><Read /></B.Provider>'), "has"],
  lacks: [tested("<B.Provider value={{}}><Read /></B.Provider>"), "lacks"],
  handed: [tested('<Give fn={(x) => "i" + x} />', "function Give({ fn }: { fn?: Fn }) { return <B.Provider value={{ fn }}><Read /></B.Provider>; }\n"), "has"],
};

const files = Object.fromEntries([...Object.entries(sides), ...Object.entries(rows)].map(([name, [source]]) => [`src/pages/${name}.tsx`, source]));

for (const kind of ["build", "dev"] as const) {
  test.describe(`a function that a side or a row gets late, in a ${kind}`, () => {
    const site = `late-functions-${kind}-${process.pid}`;
    let server: StaticServer | undefined;
    let dev: DevProject | undefined;
    const at = (name: string): string => new URL(`${name}/`, server?.url ?? dev?.url).href;

    test.beforeAll(async () => {
      const root = writeSite(site, { ...devFiles, ...files });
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

    for (const [name, [, first, second]] of Object.entries(sides)) {
      test(`${name}: the hidden side has no text of it, and each opening shows the newest`, async ({ page }) => {
        const errors: string[] = [];
        page.on("pageerror", ({ message }) => errors.push(message));
        await page.goto(at(name));
        expect(await page.locator("output template").innerHTML()).toMatch(/<b[^>]*><\/b>/);
        const go = page.getByRole("button", { name: "go" });
        await go.click();
        await expect(page.locator("output b")).toHaveText(first);
        await go.click();
        await expect(page.locator("output b")).toHaveCount(0);
        await go.click();
        await expect(page.locator("output b")).toHaveText(second);
        expect(errors).toEqual([]);
      });
    }

    for (const [name, [, text]] of Object.entries(rows)) {
      test(`${name}: a new row tests the function as the build did`, async ({ page }) => {
        const errors: string[] = [];
        page.on("pageerror", ({ message }) => errors.push(message));
        await page.goto(at(name));
        await expect(page.locator("li")).toHaveText([text]);
        await page.getByRole("button", { name: "more" }).click();
        await expect(page.locator("li")).toHaveText([text, text]);
        expect(errors).toEqual([]);
      });
    }
  });
}
