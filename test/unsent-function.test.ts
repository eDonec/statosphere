import { deepEqual, match, rejects } from "node:assert/strict";
import { describe, it } from "node:test";
import { build } from "../src/build/index.ts";
import { explain } from "../src/cli/commands/explain.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const leaf = "function Leaf({ children }: { children: (x: number) => string }) { let k = $state(1); return <i onClick={() => (k += 1)}>{children(k)}</i>; }\n";
const page = (more: string, use: string): string => `import { word } from "../word.js";\n${leaf}${more}export default function Page() { let open = $state(false); return <main><button type="button" onClick={() => (open = !open)}>go</button>${use}</main>; }\n`;
const hidden = (use: string): string => `{open ? <section>${use}</section> : null}`;
const wrap = "function Wrap(props: { children: (x: number) => string }) { return <div><Leaf {...props} /></div>; }\n";

const pages: Readonly<Record<string, string>> = {
  "in a side": page("", hidden("<Leaf>{word}</Leaf>")),
  "in a side, through a spread": page(wrap, hidden("<Wrap>{word}</Wrap>")),
  "outside a side": page("", "<Leaf>{word}</Leaf>"),
};

describe("an imported function between the tags, which the browser would call", () => {
  Object.entries(pages).forEach(([name, source], index) => {
    it(`is refused with a code and its place, and no advice about hidden sides, ${name}`, async () => {
      const site = `unsent-function-${process.pid}-${index}`;
      try {
        const { diagnostics } = await build({ root: writeSite(site, { ...devFiles, "src/word.ts": 'export const word = (x: number): string => "w" + x;\n', "src/pages/index.tsx": source }) });
        deepEqual(
          diagnostics.map(({ code, file, start, message, fix }) => [code, file, start, message, fix]),
          [["SS2025", "src/pages/index.tsx", source.indexOf("{ children }"), "The function between the tags of this use of `<Leaf>` cannot be sent to the browser from here.\nIt is imported, or handed on by another component, and the script of `Leaf` calls it.", "Give it under a name of its own, such as `textOf={…}`, and call that."]],
        );
      } finally {
        removeSite(site);
      }
    });
  });
});

describe("an error in a hidden side", () => {
  const failing = (use: string, message: RegExp) => async (): Promise<void> => {
    const site = `unsent-function-${process.pid}-hidden`;
    try {
      const source = `const extra: object = { className: "a" };\nconst user = null as unknown as { name: string };\nexport default function Page() { let open = $state(false); return <main><button type="button" onClick={() => (open = !open)}>go</button>{open ? ${use} : null}</main>; }\n`;
      await rejects(build({ root: writeSite(site, { ...devFiles, "src/pages/index.tsx": source }) }), ({ message: text }: Error) => message.test(text));
    } finally {
      removeSite(site);
    }
  };
  it("of the compiler has no advice about values", failing("<p {...extra}>a</p>", /`<p>` in this branch could not be rendered: src\/pages\/index\.tsx:\d+:\d+: The spread on this `<p>` holds the attribute `className`\. The name in HTML is `class`\.(?!.*must have a value)/));
  it("of the author has it", failing("<p>{user.name}</p>", /SS2080 {2}src\/pages\/index\.tsx:\d+:\d+\n`<p>` in this branch could not be rendered: Cannot read properties of null.* must have a value while it is hidden too/));
});

describe("a function beside a context that follows", () => {
  const point = `const Point = $context<{ index: number }>();
const Size = $context<{ width: number }>();
function Tip({ children }: { children: JSX.Element }) { let at = $state(0); return <div><button type="button" onClick={() => (at += 1)}>Next</button><Point.Provider value={{ index: at }}>{children}</Point.Provider></div>; }
type Given = { textOf?: (said: string) => string };
function Leaf({ textOf }: Given) { const { index } = $use(Point); return <p>{textOf ? textOf(String(index)) : "none"}</p>; }
`;
  const secret = 'import { readFileSync } from "node:fs";\n';
  const built = '(said) => `${said}${readFileSync("package.json", "utf8").length > 0 ? "!" : "?"}`';
  const compile = async (name: string, source: string, asked: string[] = []): Promise<{ codes: string[]; said: string }> => {
    const site = `unsent-function-${process.pid}-${name}`;
    const said: string[] = [];
    try {
      const root = writeSite(site, { ...devFiles, "package.json": "{}", "src/pages/index.tsx": source });
      const { diagnostics } = await build({ root });
      if (asked.length > 0) await explain(root, asked, {}, { out: (line) => said.push(line), err: (line) => said.push(line) });
      return { codes: diagnostics.map(({ code }) => code), said: said.join("\n") };
    } finally {
      removeSite(site);
    }
  };

  it("is still checked in a use where the build keeps it", async () => {
    const source = `${point}export default function Page() { return <main><Tip><Leaf textOf={(said) => said + "!"} /></Tip><Point.Provider value={{ index: 7 }}><Leaf textOf={(said) => said + "?"} /></Point.Provider></main>; }\n`;
    const { codes, said } = await compile("kept", source, ["Leaf"]);
    deepEqual(codes, []);
    match(said, /\$own === undefined && \$rests\(\$ctx, Point\) \|\| \$takes\(\{ textOf: textOf \}, \$file, \d+, "Leaf", \$rests\(\$ctx, Point\), \$own !== undefined\)/);
  });

  it("counts as sent by a component only where that one was given it for the browser", async () => {
    const source = `${point}function Mid({ textOf }: Given) { return <section><Leaf textOf={textOf} /></section>; }
export default function Page() { return <main><Tip><Mid textOf={(said) => said + "!"} /></Tip></main>; }\n`;
    const { codes, said } = await compile("sent", source, ["Mid"]);
    deepEqual(codes, []);
    match(said, /textOf: \$gives\(textOf, \$own === undefined\)/);
  });

  const inside = `${secret}${point}const Start = $context<{ first: number }>();
const Hold = ({ tone, children }: { tone: number; children: JSX.Element }) => <b title={String(tone)}><Point.Provider value={{ index: 7 }}>{children}</Point.Provider></b>;
function Mid({ textOf }: Given) { const { width } = $use(Size); const { first } = $use(Start); return <section title={String(width)}><Hold tone={first}><Leaf textOf={textOf} /></Hold></section>; }
function Sizes({ children }: { children: JSX.Element }) { let width = $state(0); return <div><button type="button" onClick={() => (width += 1)}>Wider</button><Size.Provider value={{ width }}>{children}</Size.Provider></div>; }
function Starts({ children }: { children: JSX.Element }) { let first = $state(0); return <div><button type="button" onClick={() => (first += 1)}>Later</button><Start.Provider value={{ first }}>{children}</Start.Provider></div>; }
export default function Page() { return <main><Tip><Leaf /></Tip><Sizes><Starts><Mid /></Starts></Sizes><Start.Provider value={{ first: 7 }}><Sizes><Mid textOf={${built}} /></Sizes></Start.Provider></main>; }\n`;
  it("stays in the build below a provider that stands still, whatever else its component reads", async () => {
    deepEqual((await compile("still", inside)).codes, []);
  });
});
