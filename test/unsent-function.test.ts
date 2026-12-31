import { deepEqual, rejects } from "node:assert/strict";
import { describe, it } from "node:test";
import { build } from "../src/build/index.ts";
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
