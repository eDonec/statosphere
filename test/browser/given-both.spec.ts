import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const parts = `import { type Children, Slot } from "statosphere";
type Button = Omit<JSX.IntrinsicElements["button"], "children"> & { children?: Children };
export function Both({ render, children, ...rest }: Button & { render?: JSX.Element | ((given: Button) => JSX.Element) }) {
  let open = $state(false);
  const turn = () => { open = !open; };
  return typeof render === "function" ? render({ ...rest, title: open ? "open" : "shut", onClick: turn, children }) : <Slot of={render ?? <button type="button" />} {...rest} title={open ? "open" : "shut"} onClick={turn}>{children}</Slot>;
}
export function Kids({ n, children }: { n: number; children?: Children | ((given: { n: number }) => JSX.Element) }) {
  let own = $state(0);
  return <div data-own={own} onClick={() => { own += 1; }}>{typeof children === "function" ? <u>{children({ n })}</u> : children}</div>;
}
export function Bare({ n, children }: { n: number; children?: Children | ((given: { n: number }) => JSX.Element) }) {
  let own = $state(0);
  return <div class="it" onClick={() => { own += 1; }}><b>{own}</b>{typeof children === "function" ? children({ n }) : children}</div>;
}
`;

const shapes: readonly (readonly [name: string, use: string, texts: readonly string[], title?: string])[] = [
  ["its own element", '<Both class="it">{n}</Both>', ["1"], "open"],
  ["an element", '<Both class="it" render={<b />}>{n}</Both>', ["1"], "open"],
  ["a function", '<Both class="it" render={(given) => <i {...given} />}>{n}</Both>', ["1"], "open"],
  ["a function in each row", '{["a", "b"].map((key) => <Both key={key} class="it" render={(given) => <i {...given} />}>{n}</Both>)}', ["1", "1"], "open"],
  ["a function in a side that comes later", '{n > 0 && <div><Both class="it" render={(given) => <i {...given} />}>{n}</Both></div>}', ["1"], "open"],
  ["an element in a function that is given state", '<Kids n={n}>{({ n: at }) => <Both class="it" render={<b lang="en" />}>{at}</Both>}</Kids>', ["1"], "open"],
  ["a function in a function that is given state", '<Kids n={n}>{({ n: at }) => <Both class="it" render={(given) => <i {...given} />}>{at}</Both>}</Kids>', ["1"], "open"],
  ["a function that is given state in an element", '<Both class="it" render={<b />}><Kids n={n}>{({ n: at }) => <i>{at}</i>}</Kids></Both>', ["1"], "open"],
  ["nothing, in the rows of a client list", "<ul>{rows.map((row) => <li key={row}><Bare n={n} /></li>)}</ul>", ["1", "0"]],
];

test("a component takes an element, a function or nothing, and a function that is given state holds each", async ({ page }) => {
  const name = `given-both-${process.pid}`;
  const root = writeSite(name, {
    ...devFiles,
    "src/components/parts.tsx": parts,
    "src/pages/index.tsx": `import { Bare, Both, Kids } from "../components/parts.tsx";
void [Bare, Both, Kids];
${shapes.map(([, use], at) => `function Shape${at}() {
  let n = $state(0);
  let rows = $state([1]);
  return <section id="shape${at}"><button type="button" class="go" onClick={() => { n += 1; rows = [1, 2]; }}>go</button>${use}</section>;
}`).join("\n")}
export default () => <main>${shapes.map((_, at) => `<Shape${at} />`).join("")}</main>;
`,
  });
  const errors: string[] = [];
  page.on("pageerror", ({ message }) => errors.push(message));
  expect((await build({ root })).diagnostics.filter(({ severity }) => severity === "error")).toEqual([]);
  const server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
  try {
    await page.goto(server.url);
    for (const [at, [what, , texts, title]] of shapes.entries()) {
      const shape = page.locator(`#shape${at}`);
      await shape.locator(".go").click();
      await shape.locator(".it").first().click();
      await expect(shape.locator(".it"), what).toHaveText([...texts]);
      if (title !== undefined) await expect(shape.locator(".it").first(), what).toHaveAttribute("title", title);
    }
    expect(errors).toEqual([]);
  } finally {
    await server.close();
    removeSite(name);
  }
});
