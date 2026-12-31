import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const part = `import { Slot, type Children } from "statosphere";
const Held = $context<{ picked: string }>();
export function Box({ value, children }: { value: string; children?: Children }) {
  const id = $id();
  let picked = $state(value);
  return <Held.Provider value={{ picked }}><button type="button" id={id} onClick={() => (picked = "v2")}>Box</button>{children}</Held.Provider>;
}
export function Part({ value, render, ...props }: JSX.IntrinsicElements["p"] & { value: string; render?: JSX.Element }) {
  const { picked } = $use(Held);
  return <Slot of={render ?? <p />} {...props} aria-current={picked === value}>{value}</Slot>;
}
export function Named({ value, render, ...props }: JSX.IntrinsicElements["p"] & { value: string; render?: JSX.Element }) {
  const id = $id();
  const { picked } = $use(Held);
  return <Slot of={render ?? <p />} {...props} id={id} aria-current={picked === value}>{value}</Slot>;
}
`;
const page = (count: number, name = "Part"): string => `import { Box, ${name} } from "../part";
const names = Array.from({ length: ${count} }, (_, i) => \`v\${i}\`);
function Rows() {
  let rows = $state<{ id: number; held: string }[]>([]);
  return <div><button type="button" id="add" onClick={() => (rows = [...rows, { id: rows.length, held: "v1" }])}>Add</button>
    <ul>{rows.map((row) => <li key={row.id}><Box value={row.held}>{names.map((name) => <${name} key={name} value={name} />)}</Box></li>)}</ul></div>;
}
export default () => <Rows />;
`;

const site = `row-work-${process.pid}`;
let server: StaticServer;
test.beforeAll(async () => {
  const root = writeSite(site, { ...devFiles, "src/part.tsx": part, "src/pages/few.tsx": page(50), "src/pages/many.tsx": page(100), "src/pages/named.tsx": page(3, "Named") });
  const result = await build({ root });
  if (!result.ok) throw new Error(result.diagnostics.map(({ message }) => message).join("\n"));
  server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
});
test.afterAll(async () => {
  await server?.close();
  removeSite(site);
});

for (const [name, count] of [["few", 50], ["many", 100]] as const) {
  test(`a new row of ${count} parts takes steps by their number, not by its square`, async ({ page }) => {
    await page.addInitScript(() => {
      const work = { previousElementSibling: 0, attributes: 0 };
      Object.assign(globalThis, { work });
      const { prototype } = (globalThis as unknown as { Element: { prototype: object } }).Element;
      for (const key of ["previousElementSibling", "attributes"] as const) {
        const own = Object.getOwnPropertyDescriptor(prototype, key) as PropertyDescriptor;
        Object.defineProperty(prototype, key, { ...own, get() { work[key] += 1; return own.get?.call(this); } });
      }
    });
    await page.goto(new URL(`${name}/`, server.url).href);
    const work = () => page.evaluate(() => ({ ...(globalThis as unknown as { work: { previousElementSibling: number; attributes: number } }).work }));
    await expect(page.locator("[data-enhanced]")).toHaveCount(1);
    const before = await work();
    await page.locator("#add").click();
    await expect(page.locator("li p[aria-current=true]")).toHaveText("v1");
    const after = await work();
    expect(after.previousElementSibling - before.previousElementSibling).toBeLessThan(3 * count);
    expect(after.attributes - before.attributes).toBeLessThan(count / 2);
    await page.locator("#add").click();
    await page.locator("li").last().getByRole("button").click();
    await expect(page.locator("li p[aria-current=true]")).toHaveText(["v1", "v2"]);
    const ids = await page.locator("li button").evaluateAll((all) => all.map(({ id }) => id));
    expect(new Set(ids).size).toBe(2);
  });
}

test("parts that ask for an id keep one of their own in each row", async ({ page }) => {
  await page.goto(new URL("named/", server.url).href);
  await page.locator("#add").click();
  await page.locator("#add").click();
  await expect(page.locator("li p")).toHaveCount(6);
  const ids = await page.locator("li [id]").evaluateAll((all) => all.map(({ id }) => id));
  expect(ids.length).toBe(8);
  expect(new Set(ids).size).toBe(8);
});
