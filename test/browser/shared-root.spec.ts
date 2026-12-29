import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const note = `export default (root: HTMLElement, props?: { word: string }) => {
  root.dataset.times = String(Number(root.dataset.times ?? "0") + 1);
  root.dataset.saw = [root.dataset.wrote ?? "nothing", props?.word ?? "none"].join(" ");
  return () => { ((window as never as { log?: string[] }).log ??= []).push("note " + root.id); };
};
`;
const parts = `import note from "../note.client";
type Given = JSX.IntrinsicElements["button"];
type When = JSX.IntrinsicElements["p"]["load"];
export function Own({ id, when, breaks = false }: { id: string; when?: When; breaks?: boolean }) {
  let n = $state(3);
  const root = $ref<HTMLButtonElement>();
  $effect(() => {
    if (breaks) throw new Error("breaks");
    root.dataset.wrote = "component";
    return () => { ((window as never as { log?: string[] }).log ??= []).push("own " + id); };
  });
  return <button id={id} ref={root} use={note.with({ word: id })} load={when} onClick={() => (n += 1)}>{n}</button>;
}
function Plain(props: Given) {
  const more = { use: note.with({ word: "spread" }) };
  return <button {...more} {...props} />;
}
export function Spread({ id }: { id: string }) {
  let n = $state(0);
  return <Plain id={id} title={String(n)} onClick={() => (n += 1)}>x</Plain>;
}
function Holder({ id, children }: { id: string; children: JSX.Element | string }) {
  return <p id={id} use={note}>{children}</p>;
}
export function Outer({ id }: { id: string }) {
  let n = $state(0);
  return <Holder id={id}><button onClick={() => (n += 1)}>{n}</button></Holder>;
}
export function Fold() {
  let open = $state(false);
  return <div><button id="open" onClick={() => (open = !open)}>open</button>{open && <section><Own id="inside" when={{ media: "(min-width: 1px)" }} /></section>}</div>;
}
`;
const page = (jsx: string): string => `import { Fold, Outer, Own, Spread } from "../components/parts";\nvoid [Fold, Outer, Own, Spread];\nexport default function Page() {\n  return <main>${jsx}</main>;\n}\n`;
const files: Readonly<Record<string, string>> = {
  ...devFiles,
  "src/note.client.ts": note,
  "src/components/parts.tsx": parts,
  "src/pages/index.tsx": page('<Own id="own" /><Spread id="spread" /><Outer id="outer" /><Own id="late" when="interact" /><Own id="early" load="interact" />'),
  "src/pages/lazy.tsx": page('<div style="height: 3000px" /><Own id="both" load="visible" when="visible" />'),
  "src/pages/fold.tsx": page("<Fold />"),
  "src/pages/breaks.tsx": page('<Own id="breaks" breaks />'),
};

let site = "";
let served: StaticServer;
let project: DevProject;

test.describe.configure({ mode: "serial" });
test.beforeAll(async ({ browserName }, info) => {
  site = `shared-root-${browserName}-${info.workerIndex}`;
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

const saw = (page: Page, id: string, text: string) => expect(page.locator(`#${id}`)).toHaveAttribute("data-saw", text);

for (const where of ["build", "dev"] as const) {
  const open = (page: Page, path = ""): Promise<unknown> => page.goto(`${where === "build" ? served.url : project.url}${path}`);

  test.describe(where, () => {
    test("one element starts its component and its behaviour, the component first", async ({ page }) => {
      await open(page);
      await saw(page, "own", "component own");
      await page.locator("#own").click();
      await expect(page.locator("#own")).toHaveText("4");
      await saw(page, "spread", "nothing spread");
      await page.locator("#spread").click();
      await expect(page.locator("#spread")).toHaveAttribute("title", "1");
      await saw(page, "outer", "nothing none");
      await page.locator("#outer button").click();
      await expect(page.locator("#outer button")).toHaveText("1");
      for (const id of ["own", "spread", "outer"]) await expect(page.locator(`#${id}`)).toHaveAttribute("data-times", "1");
    });

    test("each keeps its own load, and the component its own data", async ({ page }) => {
      await open(page);
      await saw(page, "early", "nothing early");
      await expect(page.locator("#early")).not.toHaveAttribute("data-enhanced");
      await page.locator("#early").hover();
      await expect(page.locator("#early")).toHaveAttribute("data-enhanced", "");
      await page.locator("#early").click();
      await expect(page.locator("#early")).toHaveText("4");
      await expect(page.locator("#late")).toHaveAttribute("data-enhanced", "");
      await expect(page.locator("#late")).not.toHaveAttribute("data-saw");
      await page.locator("#late").hover();
      await saw(page, "late", "component late");
      await expect(page.locator("#early")).toHaveAttribute("data-times", "1");
    });

    test("a behaviour shares the trigger of its component, and waits while that one is fetched", async ({ page }) => {
      await page.addInitScript("window.seen = 0; const { observe } = IntersectionObserver.prototype; IntersectionObserver.prototype.observe = function (root) { window.seen += 1; observe.call(this, root); };");
      let held = false;
      await page.route(/parts_own/, async (route) => {
        held = true;
        await new Promise((done) => setTimeout(done, 300));
        await route.continue();
      });
      await open(page, "lazy/");
      await page.locator("#both").scrollIntoViewIfNeeded();
      await saw(page, "both", "component both");
      expect(held).toBe(true);
      expect(await page.evaluate("window.seen")).toBe(1);
    });

    test("both start in a branch once it shows them", async ({ page }) => {
      await open(page, "fold/");
      await expect(page.locator("#inside")).toHaveCount(0);
      await page.locator("#open").click();
      await saw(page, "inside", "component inside");
      await page.locator("#inside").click();
      await expect(page.locator("#inside")).toHaveText("4");
    });

    test("a behaviour starts when the component on its element fails", async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await open(page, "breaks/");
      await saw(page, "breaks", "nothing breaks");
      await expect(page.locator("#breaks")).not.toHaveAttribute("data-enhanced");
      expect(errors).toEqual(["breaks"]);
    });
  });
}

test("an edit of the behaviour stops both, the behaviour first, and starts them again with the state", async ({ page }) => {
  await page.goto(project.url);
  await saw(page, "own", "component own");
  await page.locator("#own").click();
  project.edit("src/note.client.ts", '?? "none"].join(" ")', '?? "none"].join("+")');
  await saw(page, "own", "component+own");
  await expect(page.locator("#own")).toHaveText("4");
  await page.locator("#own").click();
  await expect(page.locator("#own")).toHaveText("5");
  const log = await page.evaluate<string[]>("window.log.filter((line) => line.endsWith(' own'))");
  expect(log).toEqual(["note own", "own own"]);
});
