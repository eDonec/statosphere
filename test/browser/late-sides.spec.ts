import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const parts = `import type { Children } from "statosphere";
export function Leaf({ val }: { val: string }) { return <b class="v">{val}</b>; }
const Room = $context.live<{ val: string; k: number }>();
export function Reader() { const room = $use(Room); return <p><Leaf val={room.val} /></p>; }
export function Provider({ val, children }: { val: string; children?: Children }) { let k = $state(0); return <div><Room.Provider value={{ k, val }}>{children}</Room.Provider></div>; }
`;
const insides = {
  "a component": "{open ? <div><Leaf val={val} /></div> : null}",
  "a provider with a reader": "{open ? <div><Provider val={val}><Reader /></Provider></div> : null}",
  "a component in a side of a side": "{open ? <div>{val !== \"\" ? <i><Leaf val={val} /></i> : null}{val === \"\" ? <i><Leaf val={val} /></i> : null}</div> : null}",
};
const pageOf = (inside: string, more = ""): string => `import { Leaf, Provider, Reader } from "../parts";
void [Leaf, Provider, Reader];
function Side({ val }: { val: string }) { let open = $state(false); return <div class="side"><button type="button"${more} onClick={() => (open = !open)}>turn</button>${inside}</div>; }
function App() { let mark = $state("m"); return <main><button type="button" onClick={() => (mark += "b")}>mark</button><Side val={mark} load="idle" /></main>; }
export default () => <App />;
`;

for (const [name, inside] of Object.entries(insides)) {
  for (const [form, more] of [["", ""], [", beside a behaviour on the root of a component", " use={watch}"]] as const) {
    test(`a late component that shows ${name} for the first time asks for nothing then${form}`, async ({ page: tab }) => {
      const site = `late-sides-${Object.keys(insides).indexOf(name)}-${more === "" ? "plain" : "shared"}-${process.pid}`;
      const source = more === "" ? pageOf(inside) : `import watch from "../watch.client";\n${pageOf(inside)}`.replace('<div class="side">', '<div class="side" use={watch}>');
      const root = writeSite(site, { ...devFiles, "src/parts.tsx": parts, "src/watch.client.ts": "export default (element: HTMLElement) => { element.title = \"watched\"; };\n", "src/pages/index.tsx": source });
      try {
        expect((await build({ root })).diagnostics).toEqual([]);
        const server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
        try {
          const asked: string[] = [];
          await tab.goto(server.url);
          await expect(tab.locator(".side")).toHaveAttribute("data-enhanced", "");
          await tab.route("**/_stato/**", async (route) => {
            asked.push(route.request().url());
            await new Promise((done) => setTimeout(done, 1500));
            await route.continue().catch(() => {});
          });
          await tab.getByRole("button", { name: "turn" }).click();
          await expect(tab.locator(".v").first()).toHaveText("m", { timeout: 700 });
          await tab.getByRole("button", { name: "mark" }).click();
          await expect(tab.locator(".v").first()).toHaveText("mb");
          expect(asked).toEqual([]);
        } finally {
          await server.close();
        }
      } finally {
        removeSite(site);
      }
    });
  }
}
