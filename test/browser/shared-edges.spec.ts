import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const page = (body: string): string => `import { ${[...new Set([...body.matchAll(/<([A-Z]\w*)/g)].map(([, name]) => name))].join(", ")} } from "../components/all.tsx";
export default function Page() {
  return <main>${body}</main>;
}
`;

const files: Readonly<Record<string, string>> = {
  ...devFiles,
  "src/store.ts": `export const shared = $store({ n: 1, on: true });
export const kept = $store({ n: 0 }, { persist: "local", key: "kept" });
`,
  "src/barrel.ts": `import { shared } from "./store.ts";
export { shared };
export const alias = shared;
`,
  "src/late.ts": `export const late = $store({ n: 5 });
export const add = () => { late.n += 1; };
`,
  "src/shelf.ts": `export const shelf = $store({ books: [{ id: 1 }, { id: 2 }, { id: 3 }], left: 0 });
`,
  "src/slot.ts": `import type { Html } from "statosphere";
export const Slot = $context<Html | null>(null);
`,
  "src/components/all.tsx": `import type { Children } from "statosphere";
import { shared, kept } from "../store.ts";
import { shared as barrel, alias } from "../barrel.ts";
import { add, late } from "../late.ts";
import { shelf } from "../shelf.ts";
import { Slot } from "../slot.ts";

function Badge({ n }: { n: number }) { return <span>{n}</span>; }
export function Three() {
  let n = $state(1);
  return <div><button onClick={() => n++}>x</button><b>{n}</b><i>{n}</i><Badge n={n} /></div>;
}

export function Size({ n }: { n: number }) { return <p>{n > 2 ? <b>big</b> : <i>small</i>}</p>; }
export function Flag({ on }: { on: boolean }) { return <p>{on && <b>yes</b>}</p>; }
export function StoreFlag() { return <p>{shared.on ? <b>yes</b> : <i>no</i>}</p>; }

export function Shadow() { return <p>{[1].map((shared) => <i>{shared}</i>)}<b>{shared.n}</b></p>; }
export function Barrel() { return <p><b>{barrel.n}</b><i>{alias.n}</i></p>; }
export function Bump() { return <button onClick={() => shared.n++}>bump</button>; }

export function Swap() {
  const icon = $use(Slot);
  let n = $state(0);
  return <div>{icon}<button onClick={() => n++}>+</button><b>{n}</b></div>;
}
export function Outer() { return <Slot.Provider value={<Slot.Provider value={null}><Swap /></Slot.Provider>}><section><Swap /></section></Slot.Provider>; }

function Field({ v }: { v: string }) { return <p><input value={v} /></p>; }
export function Form() {
  let v = $state("a");
  return <div><button onClick={() => (v += "b")}>x</button><Field v={v} /></div>;
}

export function Own({ n }: { n: number }) {
  let own = $state(n);
  let other = $state(shared.n);
  return <p><button onClick={() => { own += 1; other += 1; }}>x</button><b>{own}</b><i>{other}</i><u>{n}</u></p>;
}
export function OwnParent() {
  let n = $state(10);
  return <div><button onClick={() => n++}>up</button><Own n={n} /></div>;
}

function Meter({ value }: { value: number }) {
  let open = $state(false);
  return <p><button onClick={() => (open = !open)}>open</button>{open ? <b>{value * 2}</b> : null}</p>;
}
export function MeterParent() {
  let n = $state(4);
  return <div><button onClick={() => n++}>up</button><Meter value={n} /></div>;
}

function Aside() { const icon = $use(Slot); return <aside>{icon}</aside>; }
export function Holder() {
  let n = $state(0);
  return <div><Aside /><button onClick={() => n++}>+</button><b>{n}</b></div>;
}
export function LeafOuter() {
  return <Slot.Provider value={<Slot.Provider value={null}><Holder /></Slot.Provider>}><section><Holder /></section></Slot.Provider>;
}

export const Config = $context.live<{ size: string; other: number }>();
export function Provider({ children }: { children: Children }) {
  let size = $state("m");
  let other = $state(0);
  $effect(() => { document.title += size; });
  return <form><Config.Provider value={{ size, other }}>{children}</Config.Provider><b>{size}</b><i>{other}</i></form>;
}
export function Picker() {
  const config = $use(Config);
  return <p><button type="button" onClick={() => (config.size = "s")}>size</button><button type="button" onClick={() => config.other++}>other</button></p>;
}

export function Kept() { return <p><button onClick={() => kept.n++}>x</button><b>{kept.n}</b></p>; }

export function Dots() {
  let x = $state(1);
  return <div><button onClick={() => x++}>x</button><svg><Ring x={x} /></svg></div>;
}
function Ring({ x }: { x: number }) { return <circle r={x} class={{ q: x > 1 }} />; }

export function Shelf() {
  return <ul>{shelf.books.map((book) => <li key={book.id}><button onClick={() => (shelf.books = shelf.books.filter(({ id }) => id !== book.id))}>{book.id + ", " + shelf.left + " left"}</button></li>)}</ul>;
}
export function Desk({ children }: { children: Children }) { return <div onFocusOut={() => shelf.left++}>{children}</div>; }

export function Late() { return <button onClick={() => { add(); document.title = String(late.n); }}>x</button>; }
`,
  "src/pages/anonymous.tsx": 'import { shared } from "../store.ts";\nimport { Bump } from "../components/all.tsx";\nexport default () => <main><p>{shared.n}</p><Bump /></main>;\n',
  "src/pages/moved.tsx": page("<MeterParent />"),
  "src/pages/leaf.tsx": page("<LeafOuter />"),
  "src/pages/provider.tsx": page("<Provider><Picker /></Provider>"),
  "src/pages/three.tsx": page("<Three />"),
  "src/pages/branches.tsx": page('<section id="a"><Size n={3} /></section><section id="b"><Flag on={true} /></section><section id="c"><StoreFlag /></section>'),
  "src/pages/names.tsx": page("<Shadow /><Barrel /><Bump />"),
  "src/pages/swap.tsx": page("<Outer />"),
  "src/pages/form.tsx": page("<Form />"),
  "src/pages/own.tsx": page("<OwnParent />"),
  "src/pages/kept.tsx": page("<Kept />"),
  "src/pages/dots.tsx": page("<Dots />"),
  "src/pages/late.tsx": page("<Late />"),
  "src/pages/shelf.tsx": page("<Desk><Shelf /></Desk>"),
};

const site = `shared-edges-${process.env.TEST_WORKER_INDEX ?? "0"}`;
let server: StaticServer;
const errors: string[] = [];

test.beforeAll(async () => {
  const root = writeSite(site, files);
  const result = await build({ root });
  if (!result.ok) throw new Error(result.diagnostics.map(({ message }) => message).join("\n"));
  server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
});
test.afterAll(async () => {
  await server?.close();
  removeSite(site);
});
test.beforeEach(({ page: on }) => {
  errors.length = 0;
  on.on("pageerror", ({ message }) => errors.push(message));
});
test.afterEach(() => expect(errors).toEqual([]));

const open = (on: Page, path: string): Promise<unknown> => on.goto(new URL(path, server.url).href);

test("a parent with three element lookups finds its live child", async ({ page: on }) => {
  await open(on, "/three/");
  await on.getByRole("button").click();
  await expect(on.locator("div")).toHaveText("x222");
});

test.describe("without script", () => {
  test.use({ javaScriptEnabled: false });
  test("a branch on a live prop or a store field has the side of its value", async ({ page: on }) => {
    await open(on, "/branches/");
    await expect(on.locator("#a")).toHaveText("big");
    await expect(on.locator("#b")).toHaveText("yes");
    await expect(on.locator("#c")).toHaveText("yes");
  });
});

test("a store is followed under a shadowed name, through a barrel and through an alias", async ({ page: on }) => {
  await open(on, "/names/");
  await on.getByRole("button").click();
  await expect(on.locator("p").first()).toHaveText("12");
  await expect(on.locator("p").last()).toHaveText("22");
});

test("an instance that a context puts inside another one keeps its own elements", async ({ page: on }) => {
  await open(on, "/swap/");
  const outer = on.locator("section > div");
  await outer.locator("> button").click();
  await expect(outer.locator("> b")).toHaveText("1");
  await expect(outer.locator("div b")).toHaveText("0");
});

test("a leaf that renders a value of a context may hold another instance", async ({ page: on }) => {
  await open(on, "/leaf/");
  const outer = on.locator("section > div");
  await outer.locator("> button").click();
  await expect(outer.locator("> b")).toHaveText("1");
  await expect(outer.locator("aside b")).toHaveText("0");
});

test("a page with no name for its component follows a store", async ({ page: on }) => {
  await open(on, "/anonymous/");
  await on.getByRole("button").click();
  await expect(on.locator("p")).toHaveText("2");
});

test("a branch side shown before the first push has the value of the build", async ({ page: on }) => {
  await open(on, "/moved/");
  await on.getByRole("button", { name: "open" }).click();
  await expect(on.locator("b")).toHaveText("8");
});

test("a provider that assigns nothing itself follows its consumers", async ({ page: on }) => {
  await open(on, "/provider/");
  await expect(on).toHaveTitle("Devm");
  await on.getByRole("button", { name: "other" }).click();
  await on.getByRole("button", { name: "size" }).click();
  await on.getByRole("button", { name: "size" }).click();
  await expect(on.locator("b")).toHaveText("s");
  await expect(on.locator("i")).toHaveText("1");
  await expect(on).toHaveTitle("Devms");
});

test("a control bound to a live prop alone attaches and follows", async ({ page: on }) => {
  await open(on, "/form/");
  await on.getByRole("button").click();
  await expect(on.locator("input")).toHaveValue("ab");
  await on.locator("input").fill("typed");
  await on.evaluate("void dispatchEvent(new Event('pageshow'))");
  await expect(on.locator("input")).toHaveValue("ab");
});

test("state that starts from a live prop or a store field does not follow it", async ({ page: on }) => {
  await open(on, "/own/");
  await on.getByRole("button", { name: "up" }).click();
  await expect(on.locator("p")).toHaveText("x10111");
  await on.getByRole("button", { name: "x" }).click();
  await expect(on.locator("p")).toHaveText("x11211");
});

for (const [name, method] of [["blocked", "getItem"], ["full", "setItem"]] as const) {
  test(`a persisted store keeps its values in memory when storage is ${name}`, async ({ page: on }) => {
    await on.addInitScript((denied) => {
      Storage.prototype[denied] = () => {
        throw new Error("denied");
      };
    }, method);
    await open(on, "/kept/");
    await on.getByRole("button").click();
    await on.getByRole("button").click();
    await on.evaluate("void dispatchEvent(new Event('pageshow'))");
    await expect(on.locator("b")).toHaveText("2");
  });
}

test("a component whose root belongs in <svg> has its class written", async ({ page: on }) => {
  await open(on, "/dots/");
  await on.getByRole("button").click();
  await expect(on.locator("circle")).toHaveAttribute("class", "q");
  await expect(on.locator("circle")).toHaveAttribute("r", "2");
});

test("a row removed with the focus in it, which makes another component change the list's store, takes no other row along", async ({ page: on }) => {
  await on.goto(`${server.url}/shelf/`);
  const rows = on.locator("li");
  await rows.first().getByRole("button").focus();
  await on.keyboard.press("Enter");
  await expect(rows).toHaveCount(2);
  await expect(rows).toHaveText([/^2, (\d) left$/, /^3, (\d) left$/]);
  await rows.first().getByRole("button").focus();
  await on.keyboard.press("Enter");
  await expect(rows).toHaveText([/^3, \d left$/]);
});

test("a store that only client code reaches is compiled", async ({ page: on }) => {
  await open(on, "/late/");
  await on.getByRole("button").click();
  await expect(on).toHaveTitle("6");
});
