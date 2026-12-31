import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const box = `import type { Children } from "statosphere";
export type Attributes = Omit<JSX.IntrinsicElements["div"], "children"> & { children?: Children };
export type Render = (props: Attributes) => JSX.Element;
function Part({ render, attributes }: { render: Render; attributes: Attributes }) { return <>{render(attributes)}</>; }
export function Box({ render, children, ...props }: Attributes & { render?: Render }) {
  return render ? <Part render={render} attributes={props} /> : <div {...props}>{children}</div>;
}
export const own = { role: "dialog", tabindex: -1 } as const;
export const link: Render = (props) => <a href="/" id={props.id}>drawn</a>;
`;

const uses: Readonly<Record<string, string>> = {
  constant: "<Box {...own} id=\"constant\" onClick={() => (count += 1)}>{count}</Box>",
  literal: "<Box {...{ role: \"note\", ...own }} id=\"literal\" onClick={() => (count += 1)}>{count}</Box>",
  chosen: "<Box {...(wide ? own : { title: \"narrow\" })} {...(wide && { lang: \"en\" })} id=\"chosen\" onClick={() => (count += 1)}>{count}</Box>",
  unset: "<Box {...given} render={undefined} id=\"unset\" onClick={() => (count += 1)}>{count}</Box>",
  parameter: "<Mine id=\"parameter\" lang=\"fr\">mine</Mine>",
  rest: "<Next id=\"rest\" busy={count > 0}>next</Next>",
  deep: "<Outer id=\"deep\" busy={count > 0}>deep</Outer>",
};

const files: Readonly<Record<string, string>> = {
  ...devFiles,
  "src/components/box.tsx": box,
  "src/components/app.tsx": `import { type Attributes, Box } from "./box.tsx";
const own = { role: "dialog", tabindex: -1 } as const;
const rows = [{ id: "row1", title: "one" }, { id: "row2", title: "two" }];
export function Mine(props: Attributes) { return <Box {...props} onKeyDown={() => (document.title = "key")} />; }
export function Next({ busy, ...props }: Attributes & { busy: boolean }) { return <Box data-slot="next" {...props} aria-disabled={busy} />; }
export function Outer({ busy, ...props }: Attributes & { busy: boolean }) { return <Next {...props} busy={busy} lang="de" />; }
export function App({ wide, given }: { wide: boolean; given: Attributes }) {
  let count = $state(0);
  return <section>${Object.values(uses).join("")}<div id="rows">{rows.map((row) => <Box {...row} onClick={() => (count += 1)}>{row.title}</Box>)}</div></section>;
}
`,
  "src/pages/index.tsx": `import { App } from "../components/app.tsx";
import { Box, link } from "../components/box.tsx";
export default () => <main><App wide={true} given={{ title: "given" }} /><Box id="drawn" render={link} /></main>;
`,
};

let root: string;
let server: StaticServer;

test.beforeAll(async () => {
  root = writeSite("browser-spread-uses", files);
  const { diagnostics } = await build({ root });
  expect(diagnostics.filter(({ severity }) => severity === "error")).toEqual([]);
  server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
});

test.afterAll(async () => {
  await server?.close();
  removeSite("browser-spread-uses");
});

test("a use whose spread cannot hold `render` keeps its state and its handlers, beside one that gives it", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", ({ message }) => errors.push(message));
  await page.goto(server.url);
  await expect(page.locator("a#drawn")).toHaveText("drawn");
  await expect(page.locator("#constant")).toHaveAttribute("role", "dialog");
  await expect(page.locator("#literal")).toHaveAttribute("role", "dialog");
  await expect(page.locator("#chosen")).toHaveAttribute("lang", "en");
  await expect(page.locator("#unset")).toHaveAttribute("title", "given");
  for (const id of ["rest", "deep"]) await expect(page.locator(`#${id}`)).toHaveAttribute("aria-disabled", "false");
  let count = 0;
  for (const id of ["constant", "literal", "chosen", "unset", "row1", "row2"]) {
    await page.locator(`#${id}`).click();
    count += 1;
    await expect(page.locator("#constant")).toHaveText(String(count));
  }
  for (const id of ["rest", "deep"]) {
    await expect(page.locator(`#${id}`)).toHaveAttribute("aria-disabled", "true");
    await expect(page.locator(`#${id}`)).toHaveAttribute("data-slot", "next");
  }
  await page.locator("#parameter").dispatchEvent("keydown", { key: "a" });
  await expect(page).toHaveTitle("key");
  expect(errors).toEqual([]);
});

const second = `import { Slot } from "statosphere";
import type { Children, JSX } from "statosphere";
type P = JSX.IntrinsicElements["button"];
const Held = $context<{ value: string }>();
export function Item({ value, children }: { value: string; children?: Children }) {
  return <li><Held.Provider value={{ value }}>{children}</Held.Provider></li>;
}
export function Trigger({ render, children, ...props }: P & { render?: JSX.Element }) {
  const { value } = $use(Held);
  return <Slot of={render ?? <button />} type="button" data-value={value} {...props}>{children}</Slot>;
}
export function Stand({ own, children, ...props }: P & { own?: Record<string, string> }) {
  return <button {...props} {...own}>{children}</button>;
}
export function Listed() {
  let some = $state<string[]>([]);
  return <div><button id="fill" type="button" onClick={() => (some = ["a"])}>Fill</button>{some.map((one) => <Item key={one} value={one}><Trigger>{one}</Trigger></Item>)}</div>;
}
export function Live({ own }: { own: Record<string, string> }) {
  let n = $state(0);
  return <p><button id="more" type="button" onClick={() => (n += 1)}>{n}</button><Stand own={own} data-value={"n" + n}>live</Stand></p>;
}
`;

const secondSite = async (name: string, own: string): Promise<{ root: string; close: () => Promise<void>; url: string }> => {
  const root = writeSite(name, {
    ...devFiles,
    "src/components/second.tsx": second,
    "src/pages/index.tsx": `import { Item, Listed, Live, Stand, Trigger } from "../components/second.tsx";
export default () => <main><Item value="b"><Trigger render={<Stand own={{ title: "mine" }} />}>fixed</Trigger></Item><Listed /><Live own={${own}} /></main>;
`,
  });
  const { diagnostics } = await build({ root });
  expect(diagnostics.filter(({ severity }) => severity === "error")).toEqual([]);
  const server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
  return { root, url: server.url, close: () => server.close() };
};

test("a spread of the build after one that holds a live prop: both stand, and the live one follows", async ({ page }) => {
  const name = "browser-second-spread";
  try {
    const site = await secondSite(name, '{ title: "own" }');
    try {
      await page.goto(site.url);
      const live = page.getByRole("button", { name: "live" });
      await expect(live).toHaveAttribute("data-value", "n0");
      await page.locator("#more").click();
      await expect(live).toHaveAttribute("data-value", "n1");
      await expect(live).toHaveAttribute("title", "own");
      const fixed = page.getByRole("button", { name: "fixed" });
      await expect(fixed).toHaveAttribute("data-value", "b");
      await expect(fixed).toHaveAttribute("title", "mine");
      await page.locator("#fill").click();
      await expect(page.locator('li button[data-value="a"]')).toHaveText("a");
    } finally {
      await site.close();
    }
  } finally {
    removeSite(name);
  }
});

test("a spread of the build that holds the live prop of the one before it stops the build", async () => {
  const name = "browser-second-spread-same";
  try {
    await expect(secondSite(name, '{ "data-value": "own" }')).rejects.toThrow(/`data-value`/);
  } finally {
    removeSite(name);
  }
});
