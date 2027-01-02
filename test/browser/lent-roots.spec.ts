import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const parts = `import type { Children } from "statosphere";
import title from "./title.client.ts";
type Format = (value: string) => string;
type P = { children: Children };
const Data = $context<{ data: string[] }>();
const Given = $context<{ format?: Format }>();
const Draws = $context<{ draws: boolean }>();
export const Card = ({ children }: P) => <section>{children}</section>;
export const Framed = ({ children }: P) => <Card><i>{children}</i></Card>;
export function Counting({ children }: P) {
  let n = $state(0);
  return <section><button type="button" onClick={() => n++}>{n}</button>{children}</section>;
}
export const Behaved = ({ children }: P) => <section use={title}>{children}</section>;
export const Chart = ({ data, children }: { data: string[] } & P) => <Data.Provider value={{ data }}><div>{children}</div></Data.Provider>;
export const Twice = ({ data, children }: { data: string[] } & P) => <Data.Provider value={{ data }}><div><Draws.Provider value={{ draws: false }}><i>{children}</i></Draws.Provider><Draws.Provider value={{ draws: true }}><u>{children}</u></Draws.Provider></div></Data.Provider>;
export function Axis({ format }: { format?: Format }) {
  return <Given.Provider value={{ format }}><Ticks /></Given.Provider>;
}
function Ticks() {
  const { data } = $use(Data);
  const { format } = $use(Given);
  return <b>{format ? format(data[0]!) : data[0]}</b>;
}
export function Direct({ format }: { format?: Format }) {
  const { data } = $use(Data);
  return <b>{format ? format(data[0]!) : data[0]}</b>;
}
export function Guarded({ format }: { format?: Format }) {
  const { draws } = $use(Draws);
  if (!draws) return <></>;
  return <Given.Provider value={{ format }}><Ticks /></Given.Provider>;
}
export function Pressed({ format }: { format: Format }) {
  let text = $state("p");
  return <button type="button" onClick={() => (text = format(text))}>{text}</button>;
}
export function Asked({ format }: { format: Format }) {
  return <Given.Provider value={{ format }}><p><Asking /></p></Given.Provider>;
}
function Asking() {
  let text = $state("q");
  const { format } = $use(Given);
  return <button type="button" onClick={() => (text = format!(text))}>{text}</button>;
}
`;
const mark = "format={(x) => `${x}!`}";
const chart = (inside: string, around = "Card", data = '["a"]', kind = "Chart"): string => `<${around}><${kind} data={${data}}>${inside}</${kind}></${around}>`;
const example = (markup: string, state = ""): string => `function Example() {\n${state}  return ${markup};\n}\n`;

interface Case {
  source: string;
  texts: string;
  after?: string;
  free?: boolean;
}

const cases: Readonly<Record<string, Case>> = {
  provided: { source: example(chart(`<Axis ${mark} />`)), texts: "a!", free: true },
  framed: { source: example(chart(`<Axis ${mark} />`, "Framed")), texts: "a!", free: true },
  "framed-and-pressed": { source: example(chart(`<Axis ${mark} /><Pressed ${mark} />`, "Framed")), texts: "a! p", after: "a! p!" },
  "framed-around-a-live-one": { source: `const Outside = ({ children }: { children: JSX.Element }) => <Counting>{children}</Counting>;\n${example(chart(`<Direct ${mark} />`, "Outside"))}`, texts: "0 a!", after: "1 a!" },
  direct: { source: example(chart(`<Direct ${mark} />`)), texts: "a!", free: true },
  "direct-in-an-element": { source: example(chart(`<Direct ${mark} />`, "section")), texts: "a!", free: true },
  guarded: { source: example(chart(`<Guarded ${mark} />`, "Card", '["a"]', "Twice")), texts: "a!", free: true },
  "guarded-in-an-element": { source: example(chart(`<Guarded ${mark} />`, "section", '["a"]', "Twice")), texts: "a!", free: true },
  several: { source: example(chart(`<Axis ${mark} /><Direct ${mark} /><Axis format={(x) => \`\${x}?\`} />`)), texts: "a! a! a?", free: true },
  nested: { source: `${example(chart(`<Direct ${mark} />`)).replace("Example", "Inside")}${example(`<Card><Inside /><Chart data={["b"]}><Axis ${mark} /></Chart></Card>`)}`, texts: "a! b!", free: true },
  pressed: { source: example(chart(`<Pressed ${mark} />`)), texts: "p", after: "p!" },
  asked: { source: example(chart(`<Asked ${mark} />`)), texts: "q", after: "q!" },
  mixed: { source: example(chart(`<Axis ${mark} /><Direct ${mark} /><Pressed format={(x) => \`\${x}?\`} /><Asked ${mark} /><Axis format={(x) => \`\${x}.\`} />`)), texts: "a! a! p q a.", after: "a! a! p? q! a." },
  "mixed-and-guarded": { source: example(chart(`<Guarded ${mark} /><Pressed format={(x) => \`\${x}?\`} />`, "Card", '["a"]', "Twice")), texts: "p a! p", after: "p? a! p?" },
  counting: { source: example(chart(`<Direct ${mark} /><Axis ${mark} />`, "Counting")), texts: "0 a! a!", after: "1 a! a!" },
  "counting-and-pressed": { source: example(chart(`<Direct ${mark} /><Pressed ${mark} />`, "Counting")), texts: "0 a! p", after: "1 a! p!" },
  behaved: { source: example(chart(`<Direct ${mark} /><Pressed ${mark} />`, "Behaved")), texts: "a! p", after: "a! p!" },
  "behaved-alone": { source: example(chart(`<Direct ${mark} /><Axis ${mark} />`, "Behaved")), texts: "a! a!" },
  live: {
    source: example(`<div><button type="button" onClick={() => (data = ["z"])}>go</button>${chart(`<Direct ${mark} /><Axis ${mark} />`, "Card", "data")}</div>`, '  let data = $state(["a"]);\n'),
    texts: "go a! a!",
    after: "go z! z!",
  },
  "live-around": {
    source: `const Live = ({ data }: { data: string[] }) => ${chart(`<Direct ${mark} /><Axis ${mark} />`, "Card", "data")};\n${example('<div><button type="button" onClick={() => (data = ["z"])}>go</button><Live data={data} /><Live data={["f"]} /></div>', '  let data = $state(["a"]);\n')}`,
    texts: "go a! a! f! f!",
    after: "go z! z! f! f!",
  },
  hidden: {
    source: `${example(chart(`<Direct ${mark} /><Pressed ${mark} />`)).replace("Example", "Inside")}${example('<div><button type="button" onClick={() => (open = true)}>go</button>{open && <Inside />}</div>', "  let open = $state(false);\n")}`,
    texts: "go",
    after: "go a! p!",
  },
  rows: {
    source: `const Inside = ({ name }: { name: string }) => <Card><Pressed format={(x) => \`\${x}\${name}\`} /></Card>;\n${example('<div><button type="button" onClick={() => (all = [...all, "m"])}>go</button>{all.map((name) => <Inside key={name} name={name} />)}</div>', '  let all = $state(["k"]);\n')}`,
    texts: "go p",
    after: "go pk pm",
  },
};

const files = Object.fromEntries(Object.entries(cases).map(([name, { source }]) => [`src/pages/${name}.tsx`, `import { Asked, Axis, Behaved, Card, Chart, Counting, Direct, Framed, Guarded, Pressed, Twice } from "../parts.tsx";\n${source}export default () => <main><Example /></main>;\n`]));
const plainCard = "export const Card = ({ children }: P) => <section>{children}</section>;";
const cards: Readonly<Record<string, string>> = {
  "": plainCard,
  "beside a card with a live attribute": "export const Card = ({ children, gap }: P & { gap?: string }) => <section data-gap={gap}>{children}</section>;",
  "beside a card with a live attribute inside": "export const Card = ({ children, gap }: P & { gap?: string }) => <section><i data-gap={gap}>{children}</i></section>;",
};
const changing = `import { Card } from "../parts.tsx";
export default function Page() {
  let gap = $state("a");
  return <main><button type="button" onClick={() => (gap = "b")}>go</button><Card gap={gap}>card</Card></main>;
}
`;

for (const [index, [beside, card]] of Object.entries(cards).entries()) {
  test.describe(beside === "" ? "alone" : beside, () => {
    const site = `lent-roots-${index}-${process.pid}`;
    let root: string;
    let server: StaticServer;

    test.beforeAll(async () => {
      const pages = beside === "" ? files : { ...files, "src/pages/changing.tsx": changing };
      root = writeSite(site, { ...devFiles, "src/parts.tsx": parts.replace(plainCard, card), "src/title.client.ts": 'export default (element: HTMLElement) => { element.title = "used"; };\n', ...pages });
      expect((await build({ root })).diagnostics).toEqual([]);
      server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
    });

    test.afterAll(async () => {
      await server?.close();
      removeSite(site);
    });

    if (beside !== "") {
      test("the card itself changes", async ({ page }) => {
        await page.goto(`${server.url.replace(/\/$/, "")}/changing/`);
        await page.getByRole("button").click();
        await expect(page.locator("[data-gap]")).toHaveAttribute("data-gap", "b");
      });
    }

    for (const [name, { texts, after, free }] of Object.entries(cases)) {
      test(`a component that only holds a function, ${name}`, async ({ page }) => {
        const errors: string[] = [];
        page.on("pageerror", ({ message }) => errors.push(message));
        const html = readFileSync(`${root}/dist/${name}/index.html`, "utf8");
        expect(html).not.toMatch(/[\uE000-\uF8FF]/);
        if (free === true) expect(html.match(/<script[^>]*>|data-[a-z]+=/g)).toBeNull();
        await page.goto(`${server.url.replace(/\/$/, "")}/${name}/`);
        const shown = page.locator("main :is(b, button)");
        await expect(shown).toHaveText(texts.split(" "));
        if (after !== undefined) {
          const seen = await shown.count();
          for (let at = 0; at < seen; at += 1) if ((await shown.nth(at).evaluate(({ tagName }) => tagName)) === "BUTTON") await shown.nth(at).click();
          for (const added of (await shown.all()).slice(seen)) if ((await added.evaluate(({ tagName }) => tagName)) === "BUTTON") await added.click();
          await expect(shown).toHaveText(after.split(" "));
        }
        if (name.startsWith("behaved")) await expect(page.locator("section")).toHaveAttribute("title", "used");
        expect(errors).toEqual([]);
      });
    }
  });
}
