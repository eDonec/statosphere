import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const page = (name: string): string => `import { ${name} } from "../components/${name.toLowerCase()}.tsx";\nexport default function Page() {\n  return <main><${name} /></main>;\n}\n`;

const files: Readonly<Record<string, string>> = {
  ...devFiles,
  "src/components/button.tsx": `import type { Children } from "statosphere";
interface Props { class?: string; disabled?: boolean; title?: string; "aria-pressed"?: boolean; onClick?: (event: MouseEvent) => void; onFocus?: () => void; children?: Children }
export function Button({ class: name = "", children, ...rest }: Props) {
  return <button class={["button", name]} type="button" {...rest}>{children}</button>;
}
export function Bar({ onSave, onRemove }: { onSave?: () => void; onRemove?: (id: number) => void }) {
  return <div class="bar"><Button onClick={onSave}>Save</Button>{onRemove && <button type="button" class="remove" onClick={() => onRemove(7)}>Remove</button>}</div>;
}
export function Relay({ onSave }: { onSave?: () => void }) {
  return <div class="relay"><Button onClick={onSave}>Save</Button></div>;
}
export function Card({ heading, ...rest }: { heading: string; title?: string; disabled?: boolean; onClick?: () => void }) {
  return <section class="card"><h2>{heading}</h2><Button {...rest}>Go</Button></section>;
}
`,
  "src/components/field.tsx": `interface Props { value?: string; onInput?: (event: InputEvent & { currentTarget: HTMLInputElement }) => void; onText?: (text: string) => void; "aria-label"?: string }
export function Spread(props: Props) {
  return <input class="spread" {...props} />;
}
export function Named(props: { value: string; onText: (text: string) => void }) {
  return <p><input class="named" value={props.value} onInput={(event) => props.onText(event.currentTarget.value)} /></p>;
}
export function Go({ text, ...rest }: { text: string; href?: string }) {
  return <a {...rest}>{text}</a>;
}
export function Watch({ size, onSize }: { size: number; onSize: (size: number) => void }) {
  $effect(() => onSize(size * 2));
  return <i class="watch">{size}</i>;
}
`,
  "src/components/buttons.tsx": `import { Bar, Button, Card, Relay } from "./button.tsx";
export function Buttons() {
  let count = $state(0);
  let open = $state(false);
  let log = $state("");
  const add = () => { count += 1; };
  return (
    <div>
      <Button class="add" title={"at " + count} aria-pressed={count > 1} disabled={count > 3} onClick={add} onFocus={() => (log += "f")}>Add</Button>
      <Button class="open" onClick={() => (open = !open)}>Open</Button>
      <p class="panel" hidden={!open}><Button class="inner" title={"in " + count} onClick={() => (count += 10)}>Inner</Button></p>
      <Button class="odd" onClick={count % 2 === 1 ? () => (log += "odd") : undefined}>Odd</Button>
      <Bar onSave={() => (log += "s" + count)} onRemove={(id) => (log += "r" + id)} />
      <Bar />
      <Relay onSave={() => (log += "y")} />
      <Card heading="Card" title={"card " + count} disabled={count > 20} onClick={add} />
      {[1, 2].map((step) => <Button class="step" onClick={() => (count += step * 100)}>{step}</Button>)}
      <b class="count">{count}</b><b class="log">{log}</b>
    </div>
  );
}
`,
  "src/components/fields.tsx": `import { Go, Named, Spread, Watch } from "./field.tsx";
export function Fields() {
  let text = $state("a");
  let size = $state(0);
  return (
    <div>
      <Spread aria-label="one" value={text} onInput={(event) => (text = event.currentTarget.value)} />
      <Named value={text} onText={(next) => (text = next)} />
      <Go text="go" href={text} />
      <Watch size={text.length} onSize={(next) => (size = next)} />
      <b class="text">{text}</b><b class="size">{size}</b>
    </div>
  );
}
`,
  "src/components/echo.tsx": `import { Button } from "./button.tsx";
export function Leaf({ tone = "plain", ...rest }: { tone?: string; hidden?: boolean }) {
  return <i class="leaf" {...rest} title={tone}>leaf</i>;
}
export function Card({ ...rest }: { tone?: string }) {
  let count = $state(0);
  return <div class="tones"><button type="button" onClick={() => count++}>{count}</button><Leaf {...rest} hidden={count > 9} /></div>;
}
export function Fallback({ onSave }: { onSave?: () => void }) {
  return <div class="fallback"><Button onClick={onSave ?? (() => (document.title = "fallback"))}>Save</Button></div>;
}
export function Echo() {
  let tone = $state("a");
  return <div><button type="button" class="tone" onClick={() => (tone += "b")}>{tone}</button><Card tone={tone} /></div>;
}
`,
  "src/pages/echo.tsx": 'import { Card, Echo, Fallback } from "../components/echo.tsx";\nexport default function Page() {\n  return <main><Card /><Echo /><Fallback /></main>;\n}\n',
  "src/components/choice.tsx": `import { Bar } from "./button.tsx";
function Save({ onSave }: { onSave?: (() => void) | false }) {
  return <button type="button" onClick={() => onSave && onSave()}>Save</button>;
}
function Guard({ enabled, onPick }: { enabled: boolean; onPick?: () => void }) {
  return <div class="guard"><Save onSave={enabled && onPick} /></div>;
}
function Tag({ onSale }: { onSale: boolean }) {
  return <i>{onSale ? "sale" : "full"}</i>;
}
function Product({ onSale }: { onSale: boolean }) {
  return <p class="product"><Tag onSale={onSale && true} /></p>;
}
function Closed({ busy }: { busy: boolean }) {
  let n = $state(0);
  return <div class={busy ? "busy" : "free"}><Bar onRemove={busy ? undefined : (id) => (n += id)} />{n}</div>;
}
export function Choice() {
  let count = $state(0);
  return <div><Guard enabled onPick={() => (count += 1)} /><Product onSale={count > 0} /><Closed busy /><Closed busy={false} /><b class="count">{count}</b></div>;
}
`,
  "src/pages/choice.tsx": page("Choice"),
  "src/pages/index.tsx": page("Buttons"),
  "src/pages/fields.tsx": page("Fields"),
  "src/pages/still.tsx": 'import { Button, Card, Relay } from "../components/button.tsx";\nexport default function Page() {\n  return <main><Button title="x">Still</Button><Card heading="Card" /><Relay /></main>;\n}\n',
};

const site = `handler-props-browser-${process.pid}`;
let server: StaticServer;

test.beforeAll(async () => {
  const root = writeSite(site, files);
  const result = await build({ root });
  expect(result.diagnostics).toEqual([]);
  server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
});
test.afterAll(async () => {
  await server?.close();
  removeSite(site);
});

async function open(tab: Page, path = ""): Promise<string[]> {
  const errors: string[] = [];
  tab.on("pageerror", ({ message }) => errors.push(message));
  await tab.goto(new URL(path, server.url).href);
  return errors;
}

test("handlers and live props reach the element a child spreads them on", async ({ page: tab }) => {
  const errors = await open(tab);
  const add = tab.locator(".add");
  await expect(add).toHaveAttribute("title", "at 0");
  await add.focus();
  await add.click();
  await add.click();
  await expect(tab.locator(".count")).toHaveText("2");
  await expect(tab.locator(".log")).toHaveText("f");
  await expect(add).toHaveAttribute("title", "at 2");
  await expect(add).toHaveAttribute("aria-pressed", "true");
  await add.click();
  await add.click();
  await expect(add).toBeDisabled();
  expect(errors).toEqual([]);
});

test("a handler reaches a component inside a hidden panel", async ({ page: tab }) => {
  const errors = await open(tab);
  await tab.locator(".open").click();
  const inner = tab.locator(".inner");
  await expect(inner).toHaveAttribute("title", "in 0");
  await inner.click();
  await expect(tab.locator(".count")).toHaveText("10");
  await expect(inner).toHaveAttribute("title", "in 10");
  await tab.locator(".open").click();
  await expect(inner).toBeHidden();
  await tab.locator(".open").click();
  await inner.click();
  await expect(tab.locator(".count")).toHaveText("20");
  expect(errors).toEqual([]);
});

test("a prop may guard a handler, a value may have the name of one, and the build leaves out what gets none", async ({ page: tab }) => {
  const errors = await open(tab, "choice/");
  await expect(tab.locator(".product i")).toHaveText("full");
  await tab.locator(".guard button").click();
  await expect(tab.locator(".count")).toHaveText("1");
  await expect(tab.locator(".product i")).toHaveText("sale");
  await expect(tab.locator(".busy .remove")).toHaveCount(0);
  await tab.locator(".free .remove").click();
  await expect(tab.locator(".free")).toContainText("7");
  expect(errors).toEqual([]);
});

test("a handler that depends on state is the one of the moment", async ({ page: tab }) => {
  const errors = await open(tab);
  await tab.locator(".odd").click();
  await expect(tab.locator(".log")).toHaveText("");
  await tab.locator(".add").click();
  await tab.locator(".odd").click();
  await expect(tab.locator(".log")).toHaveText(/^f?odd$/);
  expect(errors).toEqual([]);
});

test("handlers go down through a component between, and a child that is given none leaves out what depends on it", async ({ page: tab }) => {
  const errors = await open(tab);
  await expect(tab.locator(".bar")).toHaveCount(2);
  await expect(tab.locator(".remove")).toHaveCount(1);
  await tab.locator(".step").nth(1).click();
  await tab.locator(".bar .button").first().click();
  await tab.locator(".remove").click();
  await expect(tab.locator(".log")).toHaveText("s200r7");
  await tab.locator(".bar .button").nth(1).click();
  await expect(tab.locator(".log")).toHaveText("s200r7");
  await tab.locator(".relay button").click();
  await expect(tab.locator(".log")).toHaveText("s200r7y");
  expect(errors).toEqual([]);
});

test("a spread of the props on a component passes on their state and handlers", async ({ page: tab }) => {
  const errors = await open(tab);
  const go = tab.locator(".card button");
  await expect(go).toHaveAttribute("title", "card 0");
  await go.click();
  await expect(go).toHaveAttribute("title", "card 1");
  await tab.locator(".step").first().click();
  await expect(tab.locator(".count")).toHaveText("101");
  await expect(go).toBeDisabled();
  expect(errors).toEqual([]);
});

test("a field given its value and its handler is controlled, spread or not", async ({ page: tab }) => {
  const errors = await open(tab, "fields/");
  const spread = tab.locator(".spread");
  const named = tab.locator(".named");
  await expect(tab.locator(".size")).toHaveText("2");
  await spread.fill("abc");
  await expect(named).toHaveValue("abc");
  await named.fill("javascript:alert(1)");
  await expect(spread).toHaveValue("javascript:alert(1)");
  await expect(tab.locator(".text")).toHaveText("javascript:alert(1)");
  expect(await tab.locator("main a").getAttribute("href")).not.toContain("javascript");
  await spread.fill("/next/");
  await expect(tab.locator("main a")).toHaveAttribute("href", "/next/");
  await expect(tab.locator(".size")).toHaveText("12");
  expect(errors).toEqual([]);
});

test("what a parent leaves out keeps its default, and a handler of the child's own answers", async ({ page: tab }) => {
  const errors = await open(tab, "echo/");
  const leaf = tab.locator(".leaf");
  await tab.locator(".tones button").first().click();
  await expect(tab.locator(".tones button").first()).toHaveText("1");
  await expect(leaf.first()).toHaveAttribute("title", "plain");
  await tab.locator(".tone").click();
  await expect(leaf.nth(1)).toHaveAttribute("title", "ab");
  await tab.locator(".fallback button").click();
  await expect(tab).toHaveTitle("fallback");
  expect(errors).toEqual([]);
});

test("the same components given only values of the build ship no script", async ({ request }) => {
  const html = await (await request.get(new URL("still/", server.url).href)).text();
  expect(html).not.toContain("<script");
  expect(html).not.toContain("data-c");
});
