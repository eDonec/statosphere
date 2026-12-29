import { deepEqual, equal, match } from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { before, describe, it } from "node:test";
import { build } from "../src/build/index.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const parts = `import type { Children } from "statosphere";
import start from "./start.client.ts";
type Given = { tone?: string; children?: Children; onPick?: (event: Event) => void };
export const Theme = $context.live<{ tone: string }>();
export function Tag({ tone, children, onPick }: Given) {
  return <b class={tone} onClick={onPick}>{children}</b>;
}
export function Wrap(props: Given) {
  return <Tag {...props} />;
}
export function Twice(props: Given) {
  return <Wrap {...props} />;
}
export function Effect(props: Given) {
  $effect(() => { document.title = "ran"; });
  return <Tag {...props} />;
}
export function Handler({ children, tone }: Given) {
  return <Tag tone={tone} onPick={() => { document.title = "picked"; }}>{children}</Tag>;
}
export function Own({ children, tone }: Given) {
  return <Behaved tone={tone}>{children}</Behaved>;
}
function Behaved({ children, tone }: Given) {
  return <b class={tone} use={start}>{children}</b>;
}
export function Counter({ tone, children }: Given) {
  let count = $state(0);
  return <button type="button" class={tone} onClick={() => (count += 1)}>{children} {count}</button>;
}
export function Counted(props: Given) {
  return <Counter {...props} />;
}
export function Provided({ children, tone = "own" }: Given) {
  let inner = $state(tone);
  return <Theme.Provider value={{ tone: inner }}><button type="button" onClick={() => (inner = "next")}>next</button>{children}</Theme.Provider>;
}
export function Around(props: Given) {
  return <Provided {...props} />;
}
export function Reader({ children }: Given) {
  const theme = $use(Theme);
  return <Tag tone={theme.tone}>{children}</Tag>;
}
export function Live() {
  let tone = $state("a");
  let rows = $state(["x"]);
  return (
    <section>
      <button type="button" onClick={() => (tone = "b")}>go</button>
      <Wrap tone={tone}>1</Wrap><Twice tone={tone}>2</Twice><Effect tone={tone}>3</Effect><Handler tone={tone}>4</Handler><Own tone={tone}>5</Own><Counted tone={tone}>6</Counted><Around tone={tone}>7</Around>
      <ul>{rows.map((row) => <li key={row}><Counted tone="row">{row}</Counted><Wrap tone="fixed">{row}</Wrap></li>)}</ul>
    </section>
  );
}
`;

const page = (body: string): string => `import { Around, Counted, Effect, Handler, Own, Reader, Twice, Wrap } from "KIT";
export default () => <main>${body}</main>;
`;

const pages: Readonly<Record<string, string>> = {
  still: `<Wrap tone="t">a</Wrap><Twice tone="t">b</Twice>`,
  effect: `<Effect tone="t">a</Effect>`,
  handler: `<Handler tone="t">a</Handler>`,
  behaviour: `<Own tone="t">a</Own>`,
  counter: `<Counted tone="t">a</Counted>`,
  late: `<Counted tone="t" load="visible">a</Counted>`,
  provider: `<Around><Reader>a</Reader></Around>`,
};

async function built(name: string, kit: Readonly<Record<string, string>>, from: string): Promise<(page: string) => { main: string; scripts: string }> {
  const site = `still-roots-${name}-${process.pid}`;
  const root = writeSite(site, {
    ...devFiles,
    ...kit,
    "src/pages/index.tsx": `import { Live } from "${from}";\nexport default () => <main><Live /></main>;\n`,
    ...Object.fromEntries(Object.entries(pages).map(([path, body]) => [`src/pages/${path}.tsx`, page(body).replace("KIT", from)])),
  });
  try {
    deepEqual((await build({ root })).diagnostics, []);
    const texts = new Map([...Object.keys(pages), ""].map((path) => [path, readFileSync(`${root}/dist/${path}${path === "" ? "" : "/"}index.html`, "utf8")]));
    return (path) => {
      const html = texts.get(path) as string;
      return { main: /<main>(.*)<\/main>/s.exec(html)?.[1] ?? "", scripts: (html.match(/_stato\/[\w-]+\.js/g) ?? []).join(" ") + (html.match(/<script[^>]*>/g) ?? []).join("") };
    };
  } finally {
    if (existsSync(root)) removeSite(site);
  }
}

const own = { "src/parts.tsx": parts, "src/start.client.ts": `export default (element: HTMLElement) => { element.title = "started"; };\n` };
const library = {
  "node_modules/kit/package.json": JSON.stringify({ name: "kit", type: "module", statosphere: true, exports: { ".": "./src/parts.tsx" } }),
  "node_modules/kit/src/parts.tsx": parts,
  "node_modules/kit/src/start.client.ts": own["src/start.client.ts"],
};

for (const [name, kit, from] of [["the site", own, "../parts.tsx"], ["a library", library, "kit"]] as const) {
  describe(`a component of ${name} whose root is another one, on a page where nothing it gets follows state`, () => {
    let read: Awaited<ReturnType<typeof built>>;
    before(async () => {
      read = await built(name.replace(" ", "-"), kit, from);
    });

    it("is plain markup with no script, through every level", () => {
      equal(read("still").main, `<b class="t">a</b><b class="t">b</b>`);
      equal(read("still").scripts, "");
    });
    it("keeps its root and its script for an effect of its own", () => match(`${read("effect").main} ${read("effect").scripts}`, /^<b class="t" data-c="\w+"[^>]*>a<\/b> .*effect|<script/));
    it("keeps them for a handler that it writes", () => match(`${read("handler").main} ${read("handler").scripts}`, /^<b class="t" data-c="\w+"[^>]*>a<\/b> .*<script/));
    it("leaves the behaviour of the inner one", () => match(`${read("behaviour").main} ${read("behaviour").scripts}`, /^<b class="t" data-c="\w+"[^>]*>a<\/b> .*<script/));
    it("leaves the inner one its own state", () => match(`${read("counter").main} ${read("counter").scripts}`, /^<button type="button"[^>]* data-c="\w+"[^>]*>.* .*<script/s));
    it("hands `load` to the inner one", () => match(read("late").main, /^<button type="button"[^>]* data-l="visible"/));
    it("leaves a provider at its root what its readers need", () => match(`${read("provider").main} ${read("provider").scripts}`, /data-c="\w+".*data-c="\w+".*<script/s));
  });
}
