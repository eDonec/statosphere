import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const leaf = 'function Leaf({ val }: { val: string }) { let k = $state(0); return <b title={val} class={{ long: val.length > 1 }} onClick={() => (k += 1)}>{val}{" "}{k}</b>; }\n';
const button = '<button type="button" onClick={() => { n += 1; }}>go</button>';
const listed = 'let n = $state(1); let items = $state(["a"]);';
const add = '<button type="button" onClick={() => { n += 1; items = [...items, ["", "", "bb", "cc"][n] ?? "dd"]; }}>go</button>';

const seen = `const root = window as unknown as { seen?: string[] };
export default function seen(box: HTMLElement): void { (root.seen ??= []).push([...box.querySelectorAll("b")].map((one) => one.title + "=" + one.textContent).join()); }
`;
const boxed = `import seen from "../seen.client";
${leaf}function Plain({ val }: { val: string }) { return <b title={val}>{val}</b>; }
function Box({ children }: { children: JSX.Children }) { return <div use={seen}>{children}</div>; }
`;
const boxes: Readonly<Record<string, string>> = {
  "boxed-row": `${boxed}export default function Page() { ${listed} return <main>${add}<ul>{items.map((item) => <li key={item}><Box><Leaf val={item} /><Plain val={item} /></Box></li>)}</ul></main>; }\n`,
  "boxed-side": `${boxed}export default function Page() { let n = $state(1); return <main>${button}<Box><Plain val="a" /></Box>{n > 1 ? <Box><Leaf val={"v" + n} /><Plain val={"v" + n} /></Box> : null}</main>; }\n`,
};

const note = (name: string): string => `const root = window as unknown as { seen?: string[] };
export default function ${name}(box: HTMLElement): void { (root.seen ??= []).push("${name} " + box.querySelector("b, i")?.textContent); box.dataset.ready = "1"; box.addEventListener("hello", () => root.seen?.push("${name} heard")); }
`;
const order = `import outer from "../outer.client";
import inner from "../inner.client";
const Held = $context({ val: "" });
function Leaf({ val }: { val: string }) {
  let k = $state(0);
  const me = $ref<HTMLElement>();
  $client(() => { (window as unknown as { seen: string[] }).seen.push("client " + me.closest("div")?.dataset.ready); });
  $effect(() => { (window as unknown as { seen: string[] }).seen.push("effect " + val); me.dispatchEvent(new Event("hello", { bubbles: true })); });
  return <b ref={me} onClick={() => (k += 1)}>{val}{k}</b>;
}
function Reader() { const { val } = $use(Held); return <i>{val}</i>; }
function Hold({ val, children }: { val: string; children: JSX.Children }) { return <section><Held.Provider value={{ val }}>{children}</Held.Provider></section>; }
function Inner({ children }: { children: JSX.Children }) { return <p use={inner}>{children}</p>; }
function Outer({ children }: { children: JSX.Children }) { return <div use={outer}>{children}</div>; }
export default function Page() { let n = $state(1); return <main>${button}{n > 1 ? <Outer><Hold val={"c" + n}><Leaf val={"v" + n} /><Inner><Reader /></Inner></Hold></Outer> : null}{n > 1 ? <section><Leaf val={"w" + n} /></section> : null}</main>; }
`;

const files = { "src/seen.client.ts": seen, "src/outer.client.ts": note("outer"), "src/inner.client.ts": note("inner"), ...Object.fromEntries(Object.entries({ ...boxes, order }).map(([name, source]) => [`src/pages/${name}.tsx`, source])) };
const seenIn = (page: Page): Promise<string[]> => page.evaluate(() => (globalThis as unknown as { seen?: string[] }).seen ?? []);

for (const kind of ["build", "dev"] as const) {
  test.describe(`what the browser makes has its first values before anything in it starts, in a ${kind}`, () => {
    const site = `late-starts-${kind}-${process.pid}`;
    let server: StaticServer | undefined;
    let dev: DevProject | undefined;
    const open = async (page: Page, name: string): Promise<void> => {
      await page.goto(new URL(`${name}/`, server?.url ?? dev?.url).href);
      await expect(page.locator("main")).toHaveAttribute("data-enhanced", "");
    };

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

    test("a behaviour around the components of a new row", async ({ page }) => {
      await open(page, "boxed-row");
      await expect.poll(() => seenIn(page)).toEqual(["a=a 0,a=a"]);
      await page.getByRole("button", { name: "go" }).click();
      await expect.poll(() => seenIn(page)).toEqual(["a=a 0,a=a", "bb=bb 0,bb=bb"]);
      await page.getByRole("button", { name: "go" }).click();
      await expect.poll(() => seenIn(page)).toEqual(["a=a 0,a=a", "bb=bb 0,bb=bb", "cc=cc 0,cc=cc"]);
    });

    test("a behaviour around the components of a side", async ({ page }) => {
      await open(page, "boxed-side");
      await expect.poll(() => seenIn(page)).toEqual(["a=a"]);
      await page.getByRole("button", { name: "go" }).click();
      await expect.poll(() => seenIn(page)).toEqual(["a=a", "v2=v2 0,v2=v2"]);
    });

    test("starts behaviours and effects in the order of the document", async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", ({ message }) => errors.push(message));
      await open(page, "order");
      await page.getByRole("button", { name: "go" }).click();
      const starts = ["outer", "client", "effect", "outer", "inner", "client", "effect"];
      await expect.poll(async () => (await seenIn(page)).map((one) => one.split(" ")[0])).toEqual(starts);
      expect((await seenIn(page))[1]).toBe("client 1");
      await expect(page.locator("div[data-enhanced], b[data-enhanced], p[data-enhanced]")).toHaveCount(4);
      await page.getByRole("button", { name: "go" }).click();
      await expect.poll(async () => (await seenIn(page)).slice(starts.length)).toEqual(["effect v3", "outer heard", "effect w3"]);
      expect(errors).toEqual([]);
    });
  });
}
