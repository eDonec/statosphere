import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const parts = `import { type Children, Slot } from "statosphere";
type Props = { render?: JSX.Element; children?: Children } & Omit<JSX.IntrinsicElements["button"], "children">;
type Shown = { shown?: JSX.Element } & Omit<Props, "render">;
const Room = $context<string>("");
const Tip = ({ children }: { children?: Children }) => <Room.Provider value="">{children}</Room.Provider>;
export const Plain = ({ render, children, ...rest }: Props) => <Slot of={render ?? <button type="button" />} {...rest}>{children}</Slot>;
export function Tipped({ tip, ...rest }: Props & { tip?: string }) {
  if (!tip) return <Plain {...rest} />;
  return <Tip><Plain {...rest} /><i>{tip}</i></Tip>;
}
export function TippedByName({ tip, onClick, children }: Props & { tip?: string }) {
  if (!tip) return <Plain onClick={onClick}>{children}</Plain>;
  return <Tip><Plain onClick={onClick}>{children}</Plain><i>{tip}</i></Tip>;
}
export const Whole = ({ tip, ...rest }: Props & { tip?: string }) => <Tip><Plain {...rest} />{tip && <i>{tip}</i>}</Tip>;
export const WholeByName = ({ tip, onClick, children }: Props & { tip?: string }) => <Tip><Plain onClick={onClick}>{children}</Plain>{tip && <i>{tip}</i>}</Tip>;
export const Ahead = ({ ...rest }: Shown) => <Below {...rest} />;
const Below = ({ shown, children, ...rest }: Shown) => (shown ? <b>{shown}{children}</b> : <button type="button" {...rest}>{children}</button>);
export function Spanned({ tip, ...rest }: Props & { tip?: string; active?: boolean }) {
  if (!tip) return <Marked {...rest} />;
  return <span><Marked {...rest} /><i>{tip}</i></span>;
}
const Marked = ({ active, render, children, ...rest }: Props & { active?: boolean }) => <button type="button" {...rest} data-active={active || undefined}>{children}</button>;
export const Folded = $context<{ open: boolean }>({ open: false });
export const Outer = ({ render, children, ...rest }: Props) => <Slot of={render ?? <button type="button" />} {...rest}>{children}</Slot>;
export function Trigger({ render, children, ...props }: Props) {
  const { open } = $use(Folded);
  return <Slot of={render ?? <button type="button" />} aria-expanded={open} title={props["aria-label"] ? "named" : "bare"} {...props}>{children}</Slot>;
}
export const Bare = ({ render, children, ...rest }: Props) => <Slot of={render ?? <Tipped />} {...rest}>{children}</Slot>;
export const Spare = ({ render, children, ...rest }: Props) => <Slot of={render ?? <Tipped tip="spare" />} {...rest}>{children}</Slot>;
`;
const uses: readonly [tag: string, given: string, tips: readonly string[]][] = [
  ["Plain", 'render={<Tipped tip="given" />}', ["given"]],
  ["Plain", "render={<Tipped />}", []],
  ["Plain", "", []],
  ["Ahead", "", []],
  ["Spanned", "", []],
  ["Spanned", 'tip="own"', ["own"]],
  ["Bare", "", []],
  ["Spare", "", ["spare"]],
  ["Spare", "render={<Tipped />}", []],
  ...["Tipped", "TippedByName", "Whole", "WholeByName"].flatMap((tag): [string, string, readonly string[]][] => [[tag, 'tip="own"', ["own"]], [tag, "", []]]),
];
const page = `import { Ahead, Bare, Folded, Outer, Plain, Spanned, Spare, Tipped, TippedByName, Trigger, Whole, WholeByName } from "../parts";
function Demo() { let n = $state(0); return <section>${uses.map(([tag, given]) => `<p><${tag} onClick={() => (n += 1)} ${given}>{n}</${tag}></p>`).join("")}<Spanned active={n > 0}>state</Spanned><Outer aria-expanded={n > 1} render={<Plain />}>state</Outer></section>; }
function Fold() { let open = $state(false); return <Folded.Provider value={{ open }}><nav><button type="button" onClick={() => (open = !open)}>fold</button><Trigger aria-label="a" render={<Plain />}>a</Trigger><Outer lang={open ? "x" : "y"} render={<Trigger render={<Plain />} />}>b</Outer></nav></Folded.Provider>; }
export default () => <main><Demo /><Fold /></main>;
`;

const many = Array.from({ length: 20 }, (_, at) => `data-a${at}`);
const crowd = `import { Slot } from "statosphere";
import { Plain } from "../parts";
const Outer = ({ render, ...rest }: Parameters<typeof Plain>[0]) => <Slot of={render ?? <button type="button" />} {...rest} />;
function Demo() { let n = $state(0); return <section><b onClick={() => (n += 1)}>go</b><Plain ${many.map((name, at) => `${name}={n + ${at}}`).join(" ")}>x</Plain>
<Outer title={String(n)} render={<Plain ${many.map((name, at) => `${name}="g${at}"`).join(" ")} />}>y</Outer><Outer title={String(n)} data-a5="own" render={<Plain data-a6="six" />}>z</Outer><Outer title={String(n)} onClick={() => (n += 10)}>w</Outer></section>; }
export default () => <main><Demo /></main>;
`;

test("a part that hands on more names than there are bits keeps each value, and follows what is state", async ({ page: tab }) => {
  const site = `given-crowd-${process.pid}`;
  const root = writeSite(site, { ...devFiles, "src/parts.tsx": parts, "src/pages/index.tsx": crowd });
  const problems: string[] = [];
  tab.on("pageerror", ({ message }) => problems.push(message));
  try {
    expect((await build({ root })).diagnostics).toEqual([]);
    const server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
    try {
      await tab.goto(server.url);
      const buttons = tab.getByRole("button");
      const shows = async (n: number): Promise<void> => {
        const read = (): Promise<string[]> => buttons.evaluateAll((all) => all.map((one) => ["title", "data-a0", "data-a5", "data-a6", "data-a19"].map((name) => one.getAttribute(name) ?? "").join()));
        await expect.poll(read).toEqual([`,${n},${n + 5},${n + 6},${n + 19}`, `${n},g0,g5,g6,g19`, `${n},,own,six,`, `${n},,,,`]);
      };
      await shows(0);
      await tab.getByText("go").click();
      await shows(1);
      await buttons.last().click();
      await shows(11);
    } finally {
      await server.close();
    }
  } finally {
    removeSite(site);
  }
  expect(problems).toEqual([]);
});

for (const kind of ["build", "dev"] as const) {
  test(`every click is counted on an element that chooses its root by a prop, or has more beside it, in a ${kind}`, async ({ page: tab }) => {
    const site = `given-chosen-${kind}-${process.pid}`;
    const root = writeSite(site, { ...devFiles, "src/parts.tsx": parts, "src/pages/index.tsx": page });
    const problems: string[] = [];
    tab.on("pageerror", ({ message }) => problems.push(message));
    try {
      if (kind === "build") expect((await build({ root })).diagnostics).toEqual([]);
      const server = kind === "dev" ? await openDev(root) : await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
      try {
        await tab.goto(server.url);
        for (const [at, [, , tips]] of uses.entries()) {
          const place = tab.locator("p").nth(at);
          await expect(place.locator("i")).toHaveText([...tips]);
          await place.getByRole("button").click();
          await expect(tab.locator("p").getByRole("button")).toHaveText(uses.map(() => String(at + 1)));
        }
        const triggers = tab.locator("nav [title]");
        await expect(triggers).toHaveCount(2);
        await expect(triggers.first()).toHaveAttribute("title", "named");
        for (const open of ["false", "true", "false"]) {
          for (const at of [0, 1]) await expect(triggers.nth(at)).toHaveAttribute("aria-expanded", open);
          await expect(triggers.nth(1)).toHaveAttribute("lang", open === "true" ? "x" : "y");
          await tab.getByRole("button", { name: "fold" }).click();
        }
      } finally {
        await server.close();
      }
    } finally {
      removeSite(site);
    }
    expect(problems).toEqual([]);
  });
}
