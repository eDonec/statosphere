import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const files: Readonly<Record<string, string>> = {
  ...devFiles,
  "src/note.client.ts": `export default (root: HTMLElement, props?: { word: string }) => {
  root.dataset.times = String(Number(root.dataset.times ?? "0") + 1);
  root.dataset.saw = props?.word ?? "none";
  return () => {};
};
`,
  "src/components/list.tsx": `import type { Children } from "statosphere";
type Given = Omit<JSX.IntrinsicElements["b"], "children" | "onClick"> & { children?: Children; onClick?: () => void };
function Row({ id, children, ...rest }: { id: string } & Given) {
  let n = $state(0);
  return <li id={id} {...rest} title={String(n)} onClick={() => (n += 1)}>{children}</li>;
}
function Chip({ children, ...rest }: Given) { return <i {...rest}>{children}</i>; }
function Button({ children, ...rest }: Given) { return <button {...rest}>{children}</button>; }
function Counter({ children, ...rest }: Given) {
  let n = $state(0);
  return <Button {...rest} title={String(n)} onClick={() => (n += 1)}>{children}</Button>;
}
export function List(props: Given) {
  let items = $state(["a", "b"]);
  return (
    <section>
      <button id="add" onClick={() => (items = [...items, "n" + items.length])}>add</button>
      <button id="turn" onClick={() => (items = items.toReversed())}>turn</button>
      <button id="first" onClick={() => (items = items.slice(1))}>first</button>
      <ul>{items.map((item) => <Row key={item} {...props} id={item}>{item}</Row>)}</ul>
      <ol>{items.map((item) => <li key={item}><Chip {...props}>{item}</Chip><Counter {...props} id={"p" + item}>{item}</Counter></li>)}</ol>
    </section>
  );
}
`,
  "src/pages/index.tsx": 'import { List } from "../components/list";\nimport note from "../note.client";\nexport default function Page() {\n  return <main><List {...{ use: note.with({ word: "row" }) }} /></main>;\n}\n',
};

let site = "";
let served: StaticServer;
let project: DevProject;

test.describe.configure({ mode: "serial" });
test.beforeAll(async ({ browserName }, info) => {
  site = `behaviour-rows-${browserName}-${info.workerIndex}`;
  const root = writeSite(site, files);
  expect((await build({ root })).diagnostics).toEqual([]);
  served = await startStaticServer({ root: join(root, "dist"), port: 0, level: 1 });
  project = await openDev(root);
});
test.afterAll(async () => {
  await served.close();
  await project.close();
  removeSite(site);
});

for (const where of ["build", "dev"] as const) {
  test(`each row of a client list starts the behaviour of a spread once and keeps it while it moves (${where})`, async ({ page }) => {
    await page.goto(where === "build" ? served.url : project.url);
    const started = page.locator("[data-saw=row]");
    await expect(started).toHaveCount(6);
    await page.locator("#a").click();
    await page.locator("#pb").click();
    await page.locator("#add").click();
    await expect(started).toHaveCount(9);
    await page.locator("#n2").click();
    await page.locator("#pn2").click();
    await page.locator("#turn").click();
    await expect(page.locator("section ul > li")).toHaveText(["n2", "b", "a"]);
    expect(await started.evaluateAll((elements) => elements.map((element) => element.getAttribute("data-times")))).toEqual(Array(9).fill("1"));
    expect(await page.locator("section ul > li, section ol button").evaluateAll((elements) => elements.map((element) => `${element.id} ${element.getAttribute("title")}`))).toEqual(["n2 1", "b 0", "a 1", "pn2 1", "pb 1", "pa 0"]);
    await page.locator("#first").click();
    await expect(started).toHaveCount(6);
  });
}
