import { deepEqual, equal, match } from "node:assert/strict";
import { describe, it } from "node:test";
import { build } from "../src/build/index.ts";
import { devFiles } from "./helpers/dev-site.ts";
import { removeSite, writeSite } from "./helpers/site.ts";

const head = `import { Slot, type Children } from "statosphere";
import mark from "../mark.client";
const Word = $context.live<{ word: string; other?: string }>();
function Leaf({ val }: { val: string }) { let k = $state(0); return <b title={val} onClick={() => (k += 1)}>{val}{k}</b>; }
function Reader() { const at = $use(Word); let k = $state(0); return <b onClick={() => (k += 1)}>{at.word}{k}</b>; }
function Row({ val }: { val: string }) { return <div><Leaf val={val} load="visible" /></div>; }
const words = ["a", "b", "ab"];
function Quiet({ val }: { val: string }) { let first = $state(val); $effect(() => { document.title = val; }); return <i use={mark.with({ val: first })}>quiet</i>; }
function Eager({ val }: { val: string }) { return <div><Leaf val={val} load="eager" /></div>; }
function InBranch({ open }: { open: number }) { let first = $state(open); return <div>{first > 0 && <p use={mark.with({ val: first })}>part</p>}</div>; }
function Beside({ open }: { open: number }) { let first = $state(open); return <p title={\`\${first}\`} use={mark.with({ val: first })}>part</p>; }
function Live({ children, ...props }: { children?: Children } & JSX.IntrinsicElements["p"]) { let k = $state(0); return <p {...props} data-n={k} onClick={() => (k += 1)}>{children}</p>; }
function GivenBoth({ open, render, ...rest }: { open: number; render?: Children } & JSX.IntrinsicElements["div"]) { let first = $state(open); return <div><Slot of={render ?? <div />} {...rest} title={String(first)} use={mark.with({ val: first })}>part</Slot></div>; }
function Holder({ val }: { val: string }) { return <div><Leaf val={val} /></div>; }
function Gives({ val }: { val: string }) { return <div><Word.Provider value={{ word: val }}><Hands /></Word.Provider></div>; }
function Hands() { const at = $use(Word); return <p><Leaf val={at.word} /></p>; }
function Turns({ render, children, ...rest }: { render: (props: JSX.IntrinsicElements["div"]) => JSX.Element; children?: Children }) { let k = $state(0); return <Slot of={render} {...rest} data-n={k} onClick={() => (k += 1)}>{children}</Slot>; }
function Round({ val }: { val: string }) { return <Turns render={(given) => <div {...given} />}><i>a</i><Leaf val={val} /></Turns>; }
function Lists({ val }: { val: string }) { let more = $state(["x"]); return <div><button type="button" onClick={() => (more = [...more, "y" + more.length])}>more</button>{more.map((one) => <p key={one}><Leaf val={one + val} /></p>)}</div>; }
function Calls({ val, children }: { val: string; children: (one: { val: string }) => JSX.Element }) { return <div>{children({ val })}</div>; }
`;
// A part that no page uses is given nothing that follows, so a page declares only what it uses.
const holders: ReadonlySet<string> = new Set(["Quiet", "InBranch", "Beside", "GivenBoth"]);
const headFor = (markup: string): string => head.split("\n").filter((line) => {
  const name = /^function (\w+)/.exec(line)?.[1] ?? "";
  return !holders.has(name) || markup.includes(`<${name} `);
}).join("\n");
const page = (markup: string): string => `${headFor(markup)}export default function Page() {
  let n = $state(1);
  let items = $state(["a"]);
  let search = $state("");
  return <main><button type="button" onClick={() => { n += 1; items = [...items, "b" + n]; search = "a"; }}>go</button>${markup}</main>;
}
`;

async function diagnosticsOf(source: string, at: number) {
  const site = `late-load-${process.pid}-${at}`;
  try {
    return (await build({ root: writeSite(site, { ...devFiles, "src/mark.client.ts": "export default function mark(root: HTMLElement, props: { val: string | number }): void { root.title = String(props.val); }\n", "src/pages/index.tsx": source }) })).diagnostics;
  } finally {
    removeSite(site);
  }
}

const refused: Readonly<Record<string, string>> = {
  "in a side that is shown later": '{n > 1 ? <p><Leaf val={"v" + n} load="interact" /></p> : null}',
  "in a component that a row holds": '<ul>{items.map((item) => <li key={item}><Row val={item} /></li>)}</ul>',
  "that reads a context, in a side that is shown later": '<Word.Provider value={{ word: "w" + n }}>{n > 1 ? <p><Reader load="interact" /></p> : null}</Word.Provider>',
  "on a component whose part shows it": '{n > 1 ? <p><Holder val={"v" + n} load="interact" /></p> : null}',
  "that hides a side by it, around a behaviour": '{n > 1 ? <p><InBranch open={n} load="visible" /></p> : null}',
  "that shows it beside a behaviour": '{n > 1 ? <div><Beside open={n} load="visible" /></div> : null}',
  "that shows it on a given component": '{n > 1 ? <div><GivenBoth open={n} render={<Live />} load="visible" /></div> : null}',
  "that gives it to a part through a context": '{n > 1 ? <div><Gives val={"v" + n} load="idle" /></div> : null}',
  "that gives it to a part inside a given element": '<ul>{items.map((item) => <li key={item}><Calls val={item}>{({ val }) => <div><Round val={val} load="idle" /></div>}</Calls></li>)}</ul>',
  "that gives it to a part inside a given element, in a side": '{n > 1 ? <div><Round val={"v" + n} load="idle" /></div> : null}',
  "whose provider stands in the same side": '{n > 1 ? <Word.Provider value={{ word: "w" + n }}><p><Reader load={{ media: "(min-width: 1px)" }} /></p></Word.Provider> : null}',
  "in a function between the tags, in a row": '<ul>{items.map((item) => <li key={item}><Calls val={item}>{({ val }) => <p><Leaf val={val} load="idle" /></p>}</Calls></li>)}</ul>',
  "in a function between the tags, in a side": '{n > 1 ? <Calls val={"v" + n}>{({ val }) => <p><Leaf val={val} load="idle" /></p>}</Calls> : null}',
};

const built: Readonly<Record<string, string>> = {
  "on a component that makes the rows itself": '<Lists val={"v" + n} load="interact" />',
  "in a side that the page shows from the start": '{n > 0 ? <p><Leaf val={"v" + n} load="interact" /></p> : null}',
  "with a fixed value, in a side that is shown later": '{n > 1 ? <p><Leaf val="fixed" load="interact" /></p> : null}',
  "outside of every row and side": '<Leaf val={"v" + n} load="interact" />',
  "in a row of a list of the build that state filters": '<ul>{words.filter((one) => one.includes(search)).map((one) => <li key={one}><Leaf val={one + n} load="idle" /></li>)}</ul>',
  "that shows a fixed field of a context, beside one that follows": '<Word.Provider value={{ word: "w", other: "o" + n }}>{n > 1 ? <p><Reader load="interact" /></p> : null}</Word.Provider>',
  "on a component around the side": '<Late load="interact" />',
  "whose value goes to an effect and a behaviour alone": '{n > 1 ? <p><Quiet val={"v" + n} load="interact" /></p> : null}',
  "on a part that starts by itself": '{n > 1 ? <p><Eager val={"v" + n} load="interact" /></p> : null}',
  "that asks for nothing": '{n > 1 ? <p><Leaf val={"v" + n} load="eager" /></p> : null}',
  "that reads a context with a fixed value": '<Word.Provider value={{ word: "w" }}>{n > 1 ? <p><Reader load="interact" /></p> : null}</Word.Provider>',
};

describe("a `load` where the browser makes the component", () => {
  Object.entries(refused).forEach(([name, markup], at) => {
    it(`is refused ${name}`, async () => {
      const found = await diagnosticsOf(page(markup), at);
      deepEqual(found.map(({ code }) => code), ["SS1330"]);
      const [one] = found;
      match(one?.message ?? "", /^A `load` on `<\w+>` stands in a row or a side that the browser makes, where the component shows what follows state\./);
      match(one?.fix ?? "", /^Remove the `load` from `<\w+>`, or write it on a component that holds the whole row or side/);
      equal(one?.file, "src/pages/index.tsx");
      match(page(markup).slice(one?.start, one?.end), /^<\w+ [\s\S]*load=[\s\S]*\/>$/);
    });
  });
  Object.entries(built).forEach(([name, markup], at) => {
    it(`builds ${name}`, async () => {
      const source = page(markup).replace("export default", 'function Late() { let m = $state(1); return <div><button type="button" onClick={() => (m += 1)}>more</button>{m > 1 ? <Holder val={"v" + m} /> : null}</div>; }\nexport default');
      deepEqual(await diagnosticsOf(source, at + 100), []);
    });
  });
});
