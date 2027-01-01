import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const parts = `const Rows = $context<{ rows: readonly string[] }>();
export const Data = ({ rows, children }: { rows: readonly string[]; children: JSX.Element }) => <Rows.Provider value={{ rows }}><section>{children}</section></Rows.Provider>;
const Frame = ({ children }: { children: JSX.Element }) => { const { rows } = $use(Rows); return <div><i>{rows.join()}</i>{children}</div>; };
export const Framed = ({ active }: { active?: number }) => <Frame><b title={String(active)}>x</b></Frame>;
const FrameRow = ({ children }: { children: JSX.Element }) => { const { rows } = $use(Rows); return <li><i>{rows.join()}</i>{children}</li>; };
export const FramedRow = ({ active }: { key?: number; active?: number }) => <FrameRow><b title={String(active)}>x</b></FrameRow>;
const Rest = ({ children }: { children: JSX.Element }) => { const { rows } = $use(Rows); return <Rows.Provider value={{ rows: [...rows, "z"] }}><section>{children}</section></Rows.Provider>; };
const Shown = ({ active }: { active?: number }) => { const { rows } = $use(Rows); return <b title={String(active)}><i>{rows.join()}</i></b>; };
export const Below = ({ active }: { active?: number }) => <Rest><Shown active={active} /></Rest>;
`;
const page = (rows: "state" | "fixed", inside: string): string => `import { Below, Data, Framed, FramedRow } from "../parts.tsx";
export default function Page() {
  let step = $state(0);
  let list = $state([1, 2]);
  let open = $state(false);
  ${rows === "state" ? 'let rows = $state(["a", "b"]);' : 'const rows = ["a", "b"];'}
  return <main><button type="button" onClick={() => { step += 1; open = true; if (step !== 2) list = [...list, list.length + 1]; ${rows === "state" ? 'if (step === 2) rows = ["c"];' : ""} }}>Next</button><Data rows={rows}>${inside}</Data></main>;
}
`;
const places: readonly (readonly [name: string, inside: string, end: string, shown: readonly number[]])[] = [
  ["in-a-row", "<ol>{list.map((n) => <li key={n}><Framed active={step} /></li>)}</ol>", "", [2, 3, 3, 4]],
  ["as-the-row", "<ol>{list.map((n) => <FramedRow key={n} active={step} />)}</ol>", "", [2, 3, 3, 4]],
  ["below-in-a-row", "<ol>{list.map((n) => <li key={n}><Below active={step} /></li>)}</ol>", ",z", [2, 3, 3, 4]],
  ["in-a-side", "<div>{open ? <div><Framed active={step} /></div> : null}</div>", "", [0, 1, 1, 1]],
  ["below-in-a-side", "<div>{open ? <div><Below active={step} /></div> : null}</div>", ",z", [0, 1, 1, 1]],
];

for (const kind of ["build", "dev"] as const) {
  test.describe(`a component that another one starts, in a ${kind}`, () => {
    const site = `started-by-another-${kind}-${process.pid}`;
    let server: StaticServer | undefined;
    let dev: DevProject | undefined;

    test.beforeAll(async () => {
      const pages = places.flatMap(([name, inside]) => (["state", "fixed"] as const).map((rows) => [`src/pages/${name}-${rows}.tsx`, page(rows, inside)]));
      const root = writeSite(site, { ...devFiles, "src/parts.tsx": parts, ...Object.fromEntries(pages) });
      if (kind === "dev") dev = await openDev(root);
      else {
        expect((await build({ root })).diagnostics).toEqual([]);
        server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
      }
    });
    test.afterAll(async () => {
      await dev?.close();
      await server?.close();
      removeSite(site);
    });

    for (const [name, , end, shown] of places) for (const rows of ["state", "fixed"] as const) {
      test(`${name} follows the context around it, rows ${rows}`, async ({ page: tab }) => {
        const errors: string[] = [];
        tab.on("pageerror", ({ message }) => errors.push(message));
        await tab.goto(new URL(`${name}-${rows}/`, server?.url ?? dev?.url).href);
        for (const [step, count] of shown.entries()) {
          if (step > 0) await tab.locator("main > button").click();
          await expect(tab.locator("main i")).toHaveText(Array.from({ length: count }, () => `${rows === "state" && step > 1 ? "c" : "a,b"}${end}`));
          await expect(tab.locator(`main b[title="${step}"]`)).toHaveCount(count);
        }
        expect(errors).toEqual([]);
      });
    }
  });
}
