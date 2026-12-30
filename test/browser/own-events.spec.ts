import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const files: Readonly<Record<string, string>> = {
  ...devFiles,
  "src/components/board.tsx": `import sortable from "./sortable.client.ts";
declare module "statosphere" {
  namespace JSX {
    interface HandlerEvents {
      onRowMove: CustomEvent<{ to: number }>;
    }
  }
}
const Part = (props: JSX.IntrinsicElements["div"]) => <div use={sortable} {...props} />;
export function Board() {
  let said = $state("");
  let rows = $state(["r1", "r2"]);
  const say = (text: string): void => { said += text + " "; };
  return <section>
    <div id="one" use={sortable} onRowMove={(event) => say("one" + event.detail.to)}>one</div>
    <div id="two" use={sortable} onRowMove={() => say("two")}>two</div>
    {["a", "b"].map((name) => <div key={name} id={name} use={sortable} onRowMove={() => say(name)}>{name}</div>)}
    {rows.map((row) => <div key={row} id={row} onRowMove={() => say(row)}>{row}</div>)}
    <Part id="part" onRowMove={() => say("part")}>part</Part>
    <button id="add" type="button" onClick={() => { rows = [...rows, "r3"]; }}>add</button>
    <output>{said}</output>
  </section>;
}
`,
  "src/components/sortable.client.ts": `import type { Behavior } from "statosphere";
const sortable: Behavior = (el) => {
  const move = (): void => { el.dispatchEvent(new CustomEvent("rowmove", { detail: { to: 1 } })); };
  el.addEventListener("dblclick", move);
  return () => el.removeEventListener("dblclick", move);
};
export default sortable;
`,
  "src/pages/index.tsx": 'import { Board } from "../components/board.tsx";\nexport default () => <main><Board /></main>;\n',
};

test("an event of the author's own that does not bubble is heard on its element", async ({ page }) => {
  const name = `own-events-${process.pid}`;
  const root = writeSite(name, files);
  const errors: string[] = [];
  page.on("pageerror", ({ message }) => errors.push(message));
  expect((await build({ root })).diagnostics.filter(({ severity }) => severity === "error")).toEqual([]);
  const server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
  try {
    await page.goto(server.url);
    await page.locator("#add").click();
    let said = "";
    for (const [id, text] of [["one", "one1"], ["two", "two"], ["a", "a"], ["b", "b"], ["r1", "r1"], ["r2", "r2"], ["r3", "r3"], ["part", "part"]]) {
      said += `${text} `;
      await page.locator(`#${id}`).evaluate((el, isRow) => {
        el.dispatchEvent(isRow ? new CustomEvent("rowmove", { detail: { to: 1 } }) : new Event("dblclick"));
      }, id?.startsWith("r") === true);
      await expect(page.locator("output"), id).toHaveText(said.trim());
    }
    expect(errors).toEqual([]);
  } finally {
    await server.close();
    removeSite(name);
  }
});
