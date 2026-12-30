import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const types = { Optional: "k?: number", Nullable: "k: number | null", Required: "k: number" } as const;
const kinds = {
  Alone: { props: "", types: "", call: "", side: "", give: "" },
  Handler: { props: ", onSay", types: "; onSay: (x: number) => void", call: " onSay(1);", side: "", give: " onSay={(x) => (said += x)}" },
  Function: { props: ", textOf", types: "; textOf: (x: number) => string", call: "", side: "{textOf(1)}", give: " textOf={(x) => mark + x}" },
} as const;

const names = Object.keys(types).flatMap((type) => Object.keys(kinds).map((kind) => `${type}${kind}`));

const lists = Object.entries(types)
  .flatMap(([type, declared]) =>
    Object.entries(kinds).map(([kind, one]) => {
      const name = `${type}${kind}`;
      return `
function ${name}Cell({ k${one.props} }: { ${declared}${one.types} }) {
  let open = $state(true);
  return <div class="cell"><button type="button" class="turn" onClick={() => { open = !open;${one.call} }}>turn</button>{open ? <b>{k == null ? "-" : String(k)}${one.side}</b> : null}</div>;
}
function ${name}({ k }: { ${declared} }) {
  let rows = $state([1]);
  let said = $state(0);
  let mark = $state("/m");
  return <section id="${name}"><button type="button" class="more" onClick={() => (rows = [...rows, rows.length + 1])}>more</button><button type="button" class="mark" onClick={() => (mark = "/n")}>mark</button><i>{said}</i><ul>{rows.map((row) => <li key={row}><${name}Cell k={k}${one.give} /></li>)}</ul></section>;
}`;
    }),
  )
  .join("\n");

const source = `import type { Children } from "statosphere";
${lists}
function Popup({ children }: { children: (given: { k?: number }) => Children }) {
  let k = $state<number | undefined>(0);
  return <div id="popup"><button type="button" class="k" onClick={() => (k = k === undefined ? 5 : undefined)}>k</button>{children({ k })}</div>;
}
function App() {
  let n = $state(0);
  return <main><button type="button" id="n" onClick={() => (n += 1)}>n</button>${names.map((name) => `<${name} k={n} />`).join("")}<Popup>{({ k }) => <div class="inside"><OptionalHandlerCell k={k} onSay={() => { document.title = "said"; }} /></div>}</Popup></main>;
}
export default () => <App />;
`;

for (const kind of ["build", "dev"] as const) {
  test(`a row with an optional value that its list sends starts and follows it (${kind})`, async ({ page }) => {
    const site = `optional-sent-${kind}-${process.pid}-${test.info().project.name}`;
    const root = writeSite(site, { ...devFiles, "src/pages/index.tsx": source });
    const errors: string[] = [];
    page.on("pageerror", ({ message }) => {
      if (!message.endsWith("/_stato/events due to access control checks.")) errors.push(message);
    });
    if (kind === "build") expect((await build({ root })).diagnostics).toEqual([]);
    const server = kind === "dev" ? await openDev(root) : await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
    try {
      await page.goto(new URL("/", server.url).href);
      await expect(page.locator("main")).toHaveAttribute("data-enhanced", "");
      for (const [index, name] of names.entries()) {
        const list = page.locator(`#${name}`);
        const end = (mark: string): string => (name.endsWith("Function") ? `/${mark}1` : "");
        await expect(list.locator("b"), name).toHaveText([`${index}${end("m")}`]);
        await page.locator("#n").click();
        await expect(list.locator("b"), name).toHaveText([`${index + 1}${end("m")}`]);
        await list.locator(".more").click();
        await expect(list.locator("b"), name).toHaveText([1, 2].map(() => `${index + 1}${end("m")}`));
        await list.locator(".turn").first().click();
        await expect(list.locator("b"), name).toHaveCount(1);
        await list.locator(".turn").first().click();
        await list.locator(".mark").click();
        await expect(list.locator("b"), name).toHaveText([1, 2].map(() => `${index + 1}${end("n")}`));
        await expect(list.locator("i"), name).toHaveText(name.endsWith("Handler") ? "2" : "0");
      }
      const inside = page.locator("#popup");
      await expect(inside.locator("b")).toHaveText("0");
      await inside.locator(".turn").click();
      await expect(page).toHaveTitle("said");
      await inside.locator(".k").click();
      await inside.locator(".turn").click();
      await expect(inside.locator("b")).toHaveText("-");
      await inside.locator(".k").click();
      await expect(inside.locator("b")).toHaveText("5");
      expect(errors).toEqual([]);
    } finally {
      await server.close();
      removeSite(site);
    }
  });
}
