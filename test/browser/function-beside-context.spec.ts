import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const parts = `type Text = (said: string) => string;
type Draw = (props: { said: string }) => JSX.Element;
type Given = { textOf?: Text; draw?: Draw };
type Inside = { children?: JSX.Element };
const Point = $context<{ index: number }>();
const Rows = $context<{ rows: readonly string[] }>();
export const Tip = ({ children }: Inside) => { let at = $state(0); return <div><button type="button" onClick={() => (at += 1)}>Next</button><Point.Provider value={{ index: at }}>{children}</Point.Provider></div>; };
export const Data = ({ children }: Inside) => <Rows.Provider value={{ rows: ["a", "b"] }}><section>{children}</section></Rows.Provider>;
export const Derived = ({ textOf }: Given) => { const { index } = $use(Point); const text = $derived(textOf ? textOf(\`r\${index}\`) : \`r\${index}\`); return <p>{text}</p>; };
export const Constant = ({ textOf }: Given) => { const { index } = $use(Point); const text = textOf ? textOf(\`r\${index}\`) : \`r\${index}\`; return <p>{text}</p>; };
export const Inline = ({ textOf }: Given) => { const { index } = $use(Point); return <p>{textOf ? textOf(\`r\${index}\`) : \`r\${index}\`}</p>; };
export const Title = ({ textOf }: Given) => { const { index } = $use(Point); return <p title={textOf ? textOf(\`r\${index}\`) : \`r\${index}\`}>x</p>; };
export const Both = ({ textOf }: Given) => { const { index } = $use(Point); const { rows } = $use(Rows); const word = $derived(\`\${rows[index % 2]}\${index}\`); const text = $derived(textOf ? textOf(word) : word); return <p>{text}</p>; };
export const Element = ({ draw }: Given) => { const { index } = $use(Point); return <p>{draw ? draw({ said: \`r\${index}\` }) : <i>{\`r\${index}\`}</i>}</p>; };
export const Passed = ({ textOf }: Given) => <section><Derived textOf={textOf} /></section>;
export const Spread = (props: Given) => <section><Derived {...props} /></section>;
export const Started = ({ textOf }: Given) => <Tip><Derived textOf={textOf} /></Tip>;
export const Deeper = ({ textOf }: Given) => <Started textOf={textOf} />;
const Hold = ({ children }: Inside) => <Tip>{children}</Tip>;
export const Held = ({ textOf }: Given) => <Hold><Derived textOf={textOf} /></Hold>;
const Near = ({ children }: Inside) => { const { index } = $use(Point); return <Point.Provider value={{ index: index + 10 }}><u>{children}</u></Point.Provider>; };
const Say = $context<Given>();
export const Told = ({ textOf, children }: Given & Inside) => <Say.Provider value={{ textOf }}><section>{children}</section></Say.Provider>;
export const Asking = () => { const { index } = $use(Point); const { textOf } = $use(Say); const text = $derived(textOf ? textOf(\`r\${index}\`) : \`r\${index}\`); return <p>{text}</p>; };
export const Again = ({ textOf }: Given) => <Near><Derived textOf={textOf} /></Near>;
`;
const given = "textOf={(said) => `${said} of`}";
const names = "Again, Asking, Both, Constant, Data, Deeper, Derived, Element, Held, Inline, Passed, Spread, Started, Tip, Title, Told";
const page = (inside: string, head = ""): string => `import { ${names} } from "../parts.tsx";\n${head}export default function Page() { return <main><Data>${inside}</Data></main>; }\n`;
const under = (name: string, more = given): string => page(`<Tip><${name} /></Tip><Tip><${name} ${more} /></Tip>`);

const cases: readonly (readonly [name: string, source: string, before: readonly string[], after: readonly string[]])[] = [
  ["derived", under("Derived"), ["r0", "r0 of"], ["r1", "r1 of"]],
  ["constant", under("Constant"), ["r0", "r0 of"], ["r1", "r1 of"]],
  ["inline", under("Inline"), ["r0", "r0 of"], ["r1", "r1 of"]],
  ["both", under("Both"), ["a0", "a0 of"], ["b1", "b1 of"]],
  ["title", under("Title"), ["r0:x", "r0 of:x"], ["r1:x", "r1 of:x"]],
  ["element", under("Element", "draw={({ said }) => <b>{`${said} of`}</b>}"), ["r0", "r0 of"], ["r1", "r1 of"]],
  ["module", page("<Tip><Derived /></Tip><Tip><Derived textOf={given} /></Tip>", "const given = (said: string): string => `${said} of`;\n"), ["r0", "r0 of"], ["r1", "r1 of"]],
  ["same", page(`<Tip><Derived /><Derived ${given} /></Tip>`), ["r0", "r0 of"], ["r1", "r1 of"]],
  ["passed", under("Passed"), ["r0", "r0 of"], ["r1", "r1 of"]],
  ["spread", under("Spread"), ["r0", "r0 of"], ["r1", "r1 of"]],
  ["again", under("Again"), ["r10", "r10 of"], ["r11", "r11 of"]],
  ["started", page(`<Started /><Started ${given} />`), ["r0", "r0 of"], ["r1", "r1 of"]],
  ["deeper", page(`<Deeper /><Deeper ${given} />`), ["r0", "r0 of"], ["r1", "r1 of"]],
  ["told", page(`<Tip><Told><Asking /></Told></Tip><Tip><Told ${given}><Asking /></Told></Tip>`), ["r0", "r0 of"], ["r1", "r1 of"]],
  ["held", page(`<Held /><Held ${given} />`), ["r0", "r0 of"], ["r1", "r1 of"]],
];

for (const kind of ["build", "dev"] as const) {
  test.describe(`a function of a page without state, in a ${kind}`, () => {
    const site = `function-beside-context-${kind}-${process.pid}`;
    let server: StaticServer | undefined;
    let dev: DevProject | undefined;

    test.beforeAll(async () => {
      const root = writeSite(site, { ...devFiles, "src/parts.tsx": parts, ...Object.fromEntries(cases.map(([name, source]) => [`src/pages/${name}.tsx`, source])) });
      if (kind === "dev") dev = await openDev(root);
      else {
        expect((await build({ root })).diagnostics).toEqual([]);
        server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
      }
    });
    test.afterAll(async () => {
      await dev?.close();
      await server?.close();
      removeSite(site);
    });

    for (const [name, , before, after] of cases) {
      test(`is called with what a context gives, ${name}`, async ({ page: tab }) => {
        const errors: string[] = [];
        tab.on("pageerror", ({ message }) => errors.push(message));
        await tab.goto(new URL(`${name}/`, server?.url ?? dev?.url).href);
        const texts = (): Promise<string[]> => tab.locator("main p").evaluateAll((all) => all.map((one) => `${one.getAttribute("title") === null ? "" : `${one.getAttribute("title")}:`}${one.textContent}`));
        await expect.poll(() => tab.locator("[data-c]:not([data-enhanced])").count()).toBe(0);
        expect(await texts()).toEqual(before);
        for (const button of await tab.getByRole("button").all()) await button.click();
        await expect.poll(texts).toEqual(after);
        expect(errors).toEqual([]);
      });
    }
  });
}
