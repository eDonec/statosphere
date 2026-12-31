import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { build } from "../src/build/index.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { chat, log } from "./helpers/row-composition.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const page = 'import { App } from "../components/app.tsx";\nexport default function Page() {\n  return <main><App /></main>;\n}\n';
const made: string[] = [];
after(() => made.forEach((name) => void removeSite(name)));

async function built(name: string, code: string): Promise<string> {
  const site = `row-composition-${name}`;
  made.push(site);
  const root = writeSite(site, { ...devFiles, "src/log.ts": log, "src/components/chat.tsx": chat, "src/components/app.tsx": `import type { Children } from "statosphere";\n${code}`, "src/pages/index.tsx": page });
  const { ok, diagnostics } = await build({ root });
  assert.deepEqual(diagnostics, []);
  assert.equal(ok, true);
  return readFileSync(join(root, "dist", "index.html"), "utf8");
}

const list = (row: string, more = ""): string => `${more}\nexport function App() {\n  let items = $state([{ id: "a", text: "A" }]);\n  return <ul onClick={() => (items = [])}>{items.map((item) => <li key={item.id}>${row}</li>)}</ul>;\n}\n`;

describe("a component of a row, in the HTML", () => {
  test("gives new rows ids of their own through the template", async () => {
    const html = await built("ids", list('<Field text={item.text} />', "function Field({ text }: { text: string }) {\n  const id = $id();\n  return <p><label for={id}>{text}</label><input id={id} /></p>;\n}\n"));
    assert.match(html, /<li data-k="a"><p[^>]*><label for="s1" [^>]*>A<\/label><input id="s1"><\/p><\/li>/);
    assert.match(html, /<template data-t="[^"]+"><li><p[^>]*><label for="s2-r0_" [^>]*><\/label><input id="s2-r0_"><\/p><\/li><\/template>/);
  });

  test("starts in the page and not in the template, which the entry watches for", async () => {
    const html = await built("entry", list("<Wrap>{item.text}</Wrap>", "function Wrap({ children }: { children?: Children }) {\n  let on = $state(false);\n  return <b onClick={() => (on = !on)}>{children}{on ? 1 : 0}</b>;\n}\n"));
    assert.match(html, /new MutationObserver/);
  });

  test("costs a row that needs none of it nothing", async () => {
    const html = await built("plain", list("<Name text={item.text} />", "function Name({ text }: { text: string }) {\n  return <b>{text}</b>;\n}\n"));
    assert.doesNotMatch(html, /MutationObserver|<b data-c/);
  });

  test("keeps the data of a row in the list alone, where the first pass gives it to the component", async () => {
    const line = "function Line({ item, tone, onDrop }: { item: { id: string; text: string }; tone: string; onDrop: () => void }) {\n  let own = $state(item.text);\n  return <b title={tone} onClick={() => { own = tone + item.id; onDrop(); }}>{item.text}{own}</b>;\n}\n";
    const row = '<Line item={item} tone="soft" onDrop={() => (items = [])} />';
    assert.match(await built("sent", list(row, line)), /data-p="\[null,\[&quot;A&quot;\],&quot;soft&quot;\]"[^>]*><span[^>]*>A</);
    const lazy = await built("sent-lazy", list(row, line).replace("function App()", "function List()") + 'export const App = () => <List load="visible" />;\n');
    assert.match(lazy, /data-p="\[\{&quot;id&quot;:&quot;a&quot;[^>]* data-w=/, "a component starts without a list that loads later and fails to");
    const inside = await built("sent-inside", list(row, line).replace("function App()", "function List()") + 'function Panel() {\n  let n = $state(0);\n  return <div onClick={() => (n += 1)}>{n}<List /></div>;\n}\nexport const App = () => <Panel load="visible" />;\n');
    assert.match(inside, /data-p="\[\{&quot;id&quot;:&quot;a&quot;[^>]* data-w=/, "a list in a late component is fetched later too");
  });

  test("leaves the template of a list in it to the template of the row", async () => {
    const html = await built("borrowed", list("{[...item.text].map((letter) => <i key={letter}>{letter}</i>)}"));
    assert.equal(html.match(/<template data-t="[^"]+"><\/template>/g)?.length, 1);
    assert.equal(html.match(/<template data-t="[^"]+"><i>/g)?.length, 1);
  });

  for (const [name, code, message] of [
    ["writes its children nowhere", list("<Lost>{item.text}</Lost>", "function Lost({ word = \"\", children }: { word?: string; children?: Children }) {\n  return <b>{word === \"x\" ? children : \"y\"}</b>;\n}\n"), /failed: src\/components\/app\.tsx:\d+:\d+: The list of `<App>` changes this part of its row\. It is in `children` of `<Lost>`, which writes it nowhere\. It has one place in the row/],
    ["writes its children twice", list("<Twice>{item.text}</Twice>", "function Twice({ children }: { children?: Children }) {\n  return <b>{children}<i>{children}</i></b>;\n}\n"), /app\.tsx:\d+:\d+: .+ It is in `children` of `<Twice>`, which writes it 2 times\. It has one place in the row/],
    ["holds itself in its rows", "export function Tree({ start }: { start: string[] }) {\n  let nodes = $state(start);\n  return <ul onClick={() => (nodes = [])}>{nodes.map((node) => <li key={node}><Hold><Tree start={[]} /></Hold></li>)}</ul>;\n}\nfunction Hold({ children }: { children?: Children }) {\n  return <p>{children}</p>;\n}\nexport const App = () => <Tree start={[]} />;\n", /app\.tsx:4:44: The rows of this list hold `<Tree>` itself, so its row template would have no end/],
  ] as const) {
    test(`is an error where it ${name}`, async () => {
      await assert.rejects(built(name.replaceAll(" ", "-"), code), message);
    });
  }

  test("may be all that the reports of the port ask for, in one module", async () => {
    const html = await built("chat", 'export { Chat as App } from "./chat.tsx";\n');
    assert.match(html, /<div data-slot="bubble" data-align="end" class="bubble" data-c="\w+" data-o="\w+" data-k="a"><div data-slot="bubble" data-align="start" class="bubble inner"/);
  });
});
