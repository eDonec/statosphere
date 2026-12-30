import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const source = `import { type Children, Slot } from "statosphere";
type Rest = { children?: Children } & Omit<JSX.IntrinsicElements["button"], "children">;
const One = $context<{ open: boolean; toggle: () => void }>();
const Two = $context<{ open: boolean; label: string }>();
function Both({ children }: { children?: Children }) {
  let open = $state(false);
  return <One.Provider value={{ open, toggle: () => (open = !open) }}><Two.Provider value={{ open, label: open ? "yes" : "no" }}><div>{children}</div></Two.Provider></One.Provider>;
}
function Marked({ children, ...rest }: Rest) { const two = $use(Two); return <button type="button" {...rest} data-two={String(two.open)} title={two.label}>{children}</button>; }
function Trigger({ render, children, ...rest }: { render?: JSX.Element } & Rest) {
  const one = $use(One);
  return <Slot of={render ?? <button type="button" />} {...rest} aria-expanded={one.open} onClick={(event) => { rest.onClick?.(event); one.toggle(); }}>{children}</Slot>;
}
function Outer({ render, children, ...rest }: { render?: JSX.Element } & Rest) { return <Trigger render={render} {...rest}>{children}</Trigger>; }
function Shown({ text, children, ...rest }: { text: string } & Rest) { return <button type="button" data-text={text} {...rest}>{children}</button>; }
function Loads() {
  let n = $state(1);
  const got = $resource(({ signal }) => fetch(\`/word-\${n}\`, { signal }).then((answer) => answer.text()), { initial: "first" });
  return <section><button id="next" type="button" onClick={() => (n += 1)}>next</button><Both>
    <Trigger render={<Shown id="shown" text={got.value} title={got.loading ? "wait" : "done"} />}>shown</Trigger>
    <Outer render={<a id="plain" href="#x" title={got.value} />}>plain</Outer>
    <Trigger render={<Shown id="again" text={got.value} onClick={got.refresh} />}>again</Trigger>
  </Both></section>;
}
export default () => <main><Both><Trigger render={<Marked id="near" />}>near</Trigger><Outer render={<Marked id="far" />}>far</Outer></Both><Loads /></main>;
`;

for (const kind of ["build", "dev"] as const) {
  test(`a given element that reads a second context, and one that shows a resource (${kind})`, async ({ page }) => {
    const site = `given-sources-${kind}-${process.pid}-${test.info().project.name}`;
    const root = writeSite(site, { ...devFiles, "src/pages/index.tsx": source });
    const errors: string[] = [];
    let asked = 0;
    page.on("pageerror", ({ message }) => {
      if (!message.endsWith("/_stato/events due to access control checks.")) errors.push(message);
    });
    await page.route("**/word-*", (route) => {
      asked += 1;
      return route.fulfill({ body: `${new URL(route.request().url()).pathname.slice(1)} ${asked}` });
    });
    if (kind === "build") expect((await build({ root })).diagnostics).toEqual([]);
    const server = kind === "dev" ? await openDev(root) : await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
    const has = (id: string, name: string, value: string | RegExp) => expect(page.locator(`#${id}`)).toHaveAttribute(name, value);
    try {
      await page.goto(new URL("/", server.url).href);
      await expect(page.locator("section")).toHaveAttribute("data-enhanced", "");
      for (const [pressed, open, label] of [["near", "true", "yes"], ["far", "false", "no"]] as const) {
        await page.click(`#${pressed}`);
        for (const id of ["near", "far"]) {
          await has(id, "aria-expanded", open);
          await has(id, "data-two", open);
          await has(id, "title", label);
        }
      }
      await page.click("#next");
      await has("shown", "data-text", /^word-2 /);
      await has("shown", "title", "done");
      await has("plain", "title", /^word-2 /);
      const before = asked;
      await page.click("#again");
      await has("again", "data-text", `word-2 ${before + 1}`);
      await has("shown", "data-text", `word-2 ${before + 1}`);
      await has("again", "aria-expanded", "true");
      expect(errors).toEqual([]);
    } finally {
      await server.close();
      removeSite(site);
    }
  });
}
