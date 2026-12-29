import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const props = 'type Props = JSX.IntrinsicElements["button"] & { render?: JSX.Element; children?: Children };';
const effect = "$effect(() => void document.body.append(` ${id}`));";

const files = {
  ...devFiles,
  "src/components/slot.tsx": `import { type Children, Slot } from "statosphere";
${props}
export function Btn({ children, ...props }: Props) { return <button type="button" data-btn {...props}>{children}</button>; }
function Part({ render, children, ...props }: Props) { return <Slot of={render ?? <button type="button" />} data-part="" {...props}>{children}</Slot>; }
export function Trigger({ id, ...props }: Props) { ${effect} return <Part id={id} {...props} />; }
export function Counter({ render, children, ...props }: Props) {
  let n = $state(0);
  return <Slot of={render ?? <button type="button" />} {...props} data-n={n} onClick={() => (n += 1)}>{children}</Slot>;
}
`,
  "src/components/context.tsx": `import type { Children } from "statosphere";
${props}
const Offer = $context<{ id?: string } | null>(null);
function Checked() { return null; }
export function Taker({ children, ...props }: Props) { const offer = $use(Offer); return <button type="button" data-btn id={offer?.id} {...props}>{children ?? "taken"}</button>; }
function Offered({ render, id }: { render: JSX.Element; id?: string }) { return <Offer.Provider value={{ id }}>{render}<Checked /></Offer.Provider>; }
function Part({ render, id, children }: Props) { return render ? <Offered render={render} id={id} /> : <button type="button" id={id}>{children}</button>; }
export function Trigger({ id, ...props }: Props) { ${effect} return <Part id={id} {...props} />; }
`,
  "src/pages/index.tsx": `import { Btn, Counter, Trigger } from "../components/slot.tsx";
import { Taker, Trigger as Offering } from "../components/context.tsx";
export default () => <main>
  <Trigger id="slot-given" render={<Btn />} load="visible">a</Trigger><Trigger id="slot-own" load="visible">b</Trigger><Trigger id="slot-idle" render={<a href="#x" />} load="idle">c</Trigger>
  <Counter id="count-given" render={<Btn />} load="visible">d</Counter><Counter id="count-own" load="idle">e</Counter>
  <Offering id="offer-given" render={<Taker />} load="visible" /><Offering id="offer-own" load="visible">f</Offering><Offering id="offer-idle" render={<Taker />} load="idle" />
</main>;
`,
};

let server: StaticServer;

test.beforeAll(async () => {
  const root = writeSite(`given-load-${process.pid}`, files);
  const { diagnostics } = await build({ root });
  expect(diagnostics).toEqual([]);
  server = await startStaticServer({ root: `${root}/dist`, port: 0, level: 1 });
});

test.afterAll(async () => {
  await server.close();
  removeSite(`given-load-${process.pid}`);
});

test("a use with a `load` starts on the element that it is given, and on its own", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(server.url);
  const ids = ["slot-given", "slot-own", "slot-idle", "count-given", "count-own", "offer-given", "offer-own", "offer-idle"];
  for (const id of ids) await expect(page.locator(`#${id}`)).toHaveAttribute("data-l", id.endsWith("idle") || id === "count-own" ? "idle" : "visible");
  await expect(page.locator("[data-c]:not([data-enhanced])")).toHaveCount(0);
  for (const id of ids.filter((one) => !one.startsWith("count"))) await expect(page.locator("body")).toContainText(id);
  for (const id of ["count-given", "count-own"]) {
    await page.locator(`#${id}`).click();
    await page.locator(`#${id}`).click();
    await expect(page.locator(`#${id}`)).toHaveAttribute("data-n", "2");
  }
  expect(errors).toEqual([]);
});
