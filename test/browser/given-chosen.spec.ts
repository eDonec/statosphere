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

const names = (part: string): string[] => Array.from({ length: 20 }, (_, at) => `data-${part}${at}`);
const states = (part: string): string => names(part).map((name, at) => `${name}={n + ${at}}`).join(" ");
const texts = (part: string, but?: string): string => names(part).filter((name) => name !== but).map((name) => `${name}="g"`).join(" ");
const crowdParts = `${parts}
export const Second = ({ render, children, ...rest }: Props) => <Slot of={render ?? <button type="button" />} {...rest}>{children}</Slot>;
export const Giver = ({ children, ...rest }: Props) => <Outer {...rest}>{children}</Outer>;
export const Mark = $context<{ mark: string }>({ mark: "" });
export function Reader({ children, ...rest }: Props) { const { mark } = $use(Mark); return <Outer {...rest} data-a2={mark}>{children}</Outer>; }
`;
const crowd = `import { Giver, Mark, Outer, Plain, Reader, Second } from "../parts.tsx";
function Demo() { let n = $state(0); let rows = $state([{ id: 1, mark: 0 }, { id: 2, mark: 10 }]);
const go = () => { n += 1; rows = rows.map((row) => ({ ...row, mark: row.mark + 1 })); };
return <section><b onClick={go}>go</b><i onClick={() => (rows = [...rows, { id: rows.length + 1, mark: 50 }])}>add</i><Plain ${states("a")}>x</Plain><Second ${states("b")}>x</Second>
<Outer title={String(n)} render={<Plain ${texts("a")} />}>fixed</Outer><Outer title={String(n)} data-a5="own" render={<Second ${texts("b")} />}>fixed</Outer><Outer title={String(n)} onClick={() => (n += 10)}>fixed</Outer>
<Giver title={String(n)} data-a1={String(n)} render={<Plain ${texts("a", "data-a1")} />}>giver</Giver><Giver data-a1={String(n)} render={<Second />}>giver</Giver>
<Mark.Provider value={{ mark: String(n) }}><Reader title={String(n)} render={<Plain ${texts("a", "data-a2")} />}>context</Reader><Reader>context</Reader></Mark.Provider>
<ul>{rows.map((row) => <li key={row.id}><Outer data-a3={String(row.mark)} render={<Plain ${texts("a", "data-a3")} />}>row</Outer><Giver data-a4={String(row.mark)} render={<Plain ${texts("a", "data-a4")} />}>row</Giver></li>)}</ul></section>; }
export default () => <main><Demo /></main>;
`;

test("a part that hands on more names than there are bits keeps each value, and follows a name that one use gives state", async ({ page: tab }) => {
  const site = `given-crowd-${process.pid}`;
  const root = writeSite(site, { ...devFiles, "src/parts.tsx": crowdParts, "src/pages/index.tsx": crowd });
  const problems: string[] = [];
  tab.on("pageerror", ({ message }) => problems.push(message));
  try {
    expect((await build({ root })).diagnostics).toEqual([]);
    const server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
    try {
      await tab.goto(server.url);
      const read = (kind: string): Promise<string[]> =>
        tab.getByRole("button", { name: kind, exact: true }).evaluateAll((all) => all.map((one) => ["title", "data-a0", "data-a1", "data-a2", "data-a3", "data-a4", "data-a5", "data-b19"].map((name) => one.getAttribute(name) ?? "").join()));
      const shows = async (n: number, marks: readonly number[]): Promise<void> => {
        await expect.poll(() => read("x")).toEqual([`,${[0, 1, 2, 3, 4, 5].map((at) => n + at).join()},`, `,,,,,,,${n + 19}`]);
        await expect.poll(() => read("fixed")).toEqual([`${n},g,g,g,g,g,g,`, `${n},,,,,,own,g`, `${n},,,,,,,`]);
        await expect.poll(() => read("giver")).toEqual([`${n},g,${n},g,g,g,g,`, `,,${n},,,,,`]);
        await expect.poll(() => read("context")).toEqual([`${n},g,g,${n},g,g,g,`, `,,,${n},,,,`]);
        await expect.poll(() => read("row")).toEqual(marks.flatMap((mark) => [`,g,g,g,${mark},g,g,`, `,g,g,g,g,${mark},g,`]));
      };
      await shows(0, [0, 10]);
      await tab.getByText("go", { exact: true }).click();
      await shows(1, [1, 11]);
      await tab.getByText("add", { exact: true }).click();
      await shows(1, [1, 11, 50]);
      await tab.getByText("go", { exact: true }).click();
      await shows(2, [2, 12, 51]);
      await tab.getByRole("button", { name: "fixed" }).last().click();
      await shows(12, [2, 12, 51]);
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
