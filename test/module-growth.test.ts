import assert from "node:assert/strict";
import { join } from "node:path";
import { after, test } from "node:test";
import { modulePasses } from "../src/compiler/analyse/passes.ts";
import type { Node } from "../src/compiler/ts/nodes.ts";
import { openEmitter, siteIn } from "./helpers/emit.ts";
import { repoRoot } from "./helpers/site.ts";

interface Thing {
  jsx?: (at: number) => string;
  body?: (at: number) => string;
  module?: (at: number) => string;
}

const things: Record<string, Thing> = {
  "a text": { jsx: () => "<b>{n}</b>" },
  "a class": { jsx: () => '<b class={["a", n > 1 && "b"]}>x</b>' },
  "a style": { jsx: () => '<b style={{ margin: "2px", "margin-top": size }}>x</b>' },
  "an attribute": { jsx: () => "<b title={size}>x</b>" },
  "an event": { jsx: () => "<button onClick={() => (n += 1)}>x</button>" },
  "a named handler": { body: (at) => `const press${at} = () => { n += 1; };`, jsx: (at) => `<button onClick={press${at}}>x</button>` },
  "a controlled field": { jsx: () => "<input value={size} onInput={(event) => (n = event.currentTarget.value.length)} />" },
  "a condition": { jsx: (at) => `{n > ${at} && <b>x</b>}` },
  "a list in the browser": { jsx: () => "<ul>{items.map((item) => <li key={item.id}>{item.id}</li>)}</ul>" },
  "a list of the build that state filters": { jsx: () => "<ul>{fixed.filter((item) => item.id > n).map((item) => <li key={item.id}>{item.id}</li>)}</ul>" },
  "a list of the build": { jsx: () => "<ul>{fixed.map((item) => <li key={item.id}>{item.id}</li>)}</ul>" },
  "a derived value": { body: (at) => `const more${at} = $derived(n + ${at});`, jsx: (at) => `<b>{more${at}}</b>` },
  "a constant of the module": { module: (at) => `const word${at} = "w";`, jsx: (at) => `<b title={word${at}}>{n}</b>` },
  "an effect": { body: () => "$effect(() => void (document.title = size));" },
  "a use of a still component": { jsx: () => '<Still text="t" />' },
  "a use of a live component": { jsx: () => "<Live text={size} />" },
  "a use with children": { jsx: () => "<Box><b>{n}</b></Box>" },
  "a use of a context": { jsx: () => "<Root size={size}><Part /></Root>" },
  "a component and its use": { module: (at) => `const Own${at} = ({ text }: { text: string }) => <b>{text}</b>;`, jsx: (at) => `<Own${at} text={size} />` },
  "a component with state": { module: (at) => `function Count${at}() { let n = $state(0); return <button onClick={() => (n += 1)}>{n}</button>; }`, jsx: (at) => `<Count${at} />` },
};

const parts = `import type { Children } from "statosphere";
const Size = $context<{ size: string }>();
export const Still = ({ text }: { text: string }) => <b>{text}</b>;
export const Live = ({ text }: { text: string }) => <b title={text}>{text}</b>;
export const Box = ({ children }: { children?: Children }) => <p>{children}</p>;
export const Root = ({ size, children }: { size: string; children?: Children }) => <Size.Provider value={{ size }}>{children}</Size.Provider>;
export const Part = () => { const own = $use(Size); return <b>{own.size}</b>; };
`;

const counts = [20, 40, 60];

const page = ({ jsx, body, module }: Thing, count: number): string => {
  const each = (one: ((at: number) => string) | undefined): string => (one === undefined ? "" : Array.from({ length: count }, (_, at) => one(at)).join("\n"));
  return `import { Box, Live, Part, Root, Still } from "./parts.tsx";
const fixed = [{ id: 1 }, { id: 2 }];
${each(module)}
export default function Page() { return <main><App /><Box /><Live text="" /><Root size=""><Part /></Root><Still text="" /></main>; }
function App() { let n = $state(0); let items = $state([{ id: 1 }]); const size = $derived(n + "px"); ${each(body)} return <div><button onClick={() => { n += 1; items = [...items, ...fixed]; }}>x</button>${each(jsx)}</div>; }
`;
};

const folder = (at: number, count: number): string => `${at}-${count}`;
const site = "module-growth";
const names = Object.keys(things);
const emitter = openEmitter(site, Object.fromEntries(names.flatMap((name, at) => counts.flatMap((count) => [[`${folder(at, count)}/parts.tsx`, parts], [`${folder(at, count)}/page.tsx`, page(things[name] as Thing, count)]]))));

let owner = emitter.session.tree(join(repoRoot, ".tmp", site, folder(0, 20), "page.tsx")) as unknown as Pick<Node, "forEachChild">;
while (!Object.hasOwn(owner, "forEachChild")) owner = Object.getPrototypeOf(owner);
const { forEachChild } = owner;
let visits = 0;
owner.forEachChild = function (this: Node, ...given: Parameters<Node["forEachChild"]>) {
  visits += 1;
  return forEachChild.apply(this, given);
} as Node["forEachChild"];
after(() => {
  owner.forEachChild = forEachChild;
  emitter.close();
});

for (const [at, name] of names.entries()) {
  test(`${name} costs the same in a long module as in a short one`, () => {
    const visitsFor = (count: number): number => {
      const root = join(repoRoot, ".tmp", site, folder(at, count));
      const before = visits;
      modulePasses(emitter.session.tree(join(root, "page.tsx")), "page.tsx");
      assert.deepEqual(emitter.emit(`${folder(at, count)}/page.tsx`).diagnostics, []);
      return visits - before;
    };
    const [few = 0, some = 0, many = 0] = counts.map(visitsFor);
    assert.ok(many - some <= 1.01 * (some - few), `20 more take ${some - few} visits after 20, and ${many - some} after 40`);
  });
}
