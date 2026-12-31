import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const own: Readonly<Record<string, string>> = {
  Text: "<b>{word}</b>",
  Attribute: "<b title={word}>{word}</b>",
  Branch: '{word === "q" ? <b>{word} is q</b> : <u>{word} is not</u>}',
  Hidden: '<b>{word}</b>{word === "q" ? null : <u>{word}</u>}',
  Rows: "<b>{word}</b>{[1, 2].map((k) => <i key={k} title={word + k}>{k}</i>)}",
  List: "<b>{word}</b>{all.map((one) => <i key={one}>{one}</i>)}",
  Part: "<b>{word}</b><Leaf text={word} />",
};
const names = Object.keys(own);
const page = `import type { Children } from "statosphere";
const Names = $context<{ key(one: string): string }>();
function Leaf({ text }: { text: string }) { return <i>{text}</i>; }
function Item() { const { key } = $use(Names); let text = $state("-"); return <button type="button" class="item" onClick={() => (text = key("a"))}>{text}</button>; }
${names.map((name) => `function ${name}({ word, children }: { word: string; children?: Children }) { ${name === "List" ? "const all = $derived([word, word + word]); " : ""}return <Names.Provider value={{ key: (one) => one + "!" }}><div>${own[name]}{children}</div></Names.Provider>; }`).join("\n")}
export default function Page() {
  let on = $state(false); let word = $state("a");
  return <main><button type="button" class="turn" onClick={() => { on = !on; word += "b"; }}>turn</button>
    ${names.map((name) => `<div id="${name}"><div class="rest"><${name} word="q" /></div>{on && <section class="side"><${name} word="q" /></section>}{on && <section class="used"><${name} word="q"><Item /></${name}></section>}<div class="state"><${name} word={word}><Item /></${name}></div>{on && <section class="late"><${name} word={word}><Item /></${name}></section>}</div>`).join("\n    ")}
  </main>;
}
`;
const shown: Readonly<Record<string, (word: string) => string>> = {
  Text: (word) => word,
  Attribute: (word) => word,
  Branch: (word) => (word === "q" ? "q is q" : `${word} is not`),
  Hidden: (word) => (word === "q" ? "q" : word + word),
  Rows: (word) => `${word}12`,
  List: (word) => word.repeat(4),
  Part: (word) => word + word,
};

for (const mode of ["build", "dev"] as const) {
  test(`a component that lends a function rests with a fixed value, also in a side that is shown later, in a ${mode}`, async ({ page: tab }) => {
    const site = `lent-marks-${mode}-${process.pid}`;
    const root = writeSite(site, { ...devFiles, "src/pages/index.tsx": page });
    const errors: string[] = [];
    tab.on("pageerror", ({ message }) => {
      if (!message.endsWith("/_stato/events due to access control checks.")) errors.push(message);
    });
    if (mode === "build") expect((await build({ root })).diagnostics).toEqual([]);
    const server = mode === "dev" ? await openDev(root) : await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
    try {
      await tab.goto(new URL("/", server.url).href);
      for (const at of [1, 2, 3]) {
        const word = `a${"b".repeat(at)}`;
        await tab.locator(".turn").click();
        for (const name of names) {
          const text = shown[name] as (word: string) => string;
          const texts = (part: string) => tab.locator(`#${name} .${part} > div`).evaluateAll((all) => all.map((one) => [...one.childNodes].filter((node) => node.nodeName !== "BUTTON").map(({ textContent }) => textContent).join("")));
          await expect.poll(() => texts("state"), name).toEqual([text(word)]);
          expect(await texts("rest"), name).toEqual([text("q")]);
          await expect.poll(() => texts("side"), name).toEqual(at === 2 ? [] : [text("q")]);
          await expect.poll(() => texts("used"), name).toEqual(at === 2 ? [] : [text("q")]);
          await expect.poll(() => texts("late"), name).toEqual(at === 2 ? [] : [text(word)]);
          for (const item of await tab.locator(`#${name} .item`).all()) {
            await item.click();
            await expect(item).toHaveText("a!");
          }
          await expect(tab.locator(`#${name} .rest`).locator("[data-c], [data-r], [data-t], [data-o], template")).toHaveCount(0);
          await expect(tab.locator(`#${name} .side`).locator("[data-c], [data-r], [data-t], [data-o], template")).toHaveCount(0);
        }
      }
      expect(errors).toEqual([]);
    } finally {
      await server.close();
      removeSite(site);
    }
  });
}

const still = `import { type Children, Slot } from "statosphere";
type Size = number | (() => number);
type P = { size?: Size; tone?: string; children?: Children; render?: JSX.Element } & Omit<JSX.IntrinsicElements["b"], "children">;
function Gauge({ of }: { of?: () => number }) { let n = $state(0); return <button type="button" class="gauge" onClick={() => (n = of?.() ?? 0)}>{n}</button>; }
function Own({ size, tone, children }: P) { return <div class="own"><b title={tone}>{children}</b>{typeof size === "function" && <Gauge of={typeof size === "function" ? size : undefined} />}</div>; }
function Slotted({ size, tone, children, render, ...rest }: P) { return <div class="slotted"><Slot of={render ?? <b />} {...rest} title={tone}>{children}</Slot>{typeof size === "function" && <Gauge of={typeof size === "function" ? size : undefined} />}</div>; }
function Listed({ size, tone, children }: P) { return <div class="listed">{["a", "b"].map((one) => <i key={one} title={tone}>{one}</i>)}{children}{typeof size === "function" && <Gauge of={typeof size === "function" ? size : undefined} />}</div>; }
function Sided({ size, tone, children }: P) { return <div class="sided">{tone === "z" ? <b>{children}</b> : <i>{children}</i>}{typeof size === "function" && <Gauge of={typeof size === "function" ? size : undefined} />}</div>; }
function Outer(props: P) { return <section><Slotted {...props} /><Own {...props} /></section>; }
const Fixed = () => <p><Own>1</Own><Slotted>2</Slotted><Listed>3</Listed><Sided>4</Sided><Outer>5</Outer></p>;
export default function Page() {
  let on = $state(false); let tone = $state("a"); let rows = $state(["x"]);
  return <main><button type="button" class="turn" onClick={() => { on = !on; tone += "b"; rows = [...rows, "y" + rows.length]; }}>turn</button>
    <div id="rest"><Fixed /></div>
    <div id="side">{on ? <div><Fixed /></div> : <u>no</u>}</div>
    <div id="shown">{!on ? <div><Fixed /></div> : <u>no</u>}</div>
    <div id="rows">{rows.map((one) => <div key={one}><Fixed /></div>)}</div>
    <div id="live"><Own size={() => 7} tone={tone}>1</Own><Slotted size={() => 7} tone={tone}>2</Slotted><Listed size={() => 7} tone={tone}>3</Listed><Sided size={() => 7} tone={tone}>4</Sided><Outer size={() => 7} tone={tone}>5</Outer></div>
  </main>;
}
`;

test("a component that may be given a function leaves no mark where a use gives it nothing", async ({ page: tab }) => {
  const site = `lent-still-${process.pid}`;
  const root = writeSite(site, { ...devFiles, "src/pages/index.tsx": still });
  const errors: string[] = [];
  tab.on("pageerror", ({ message }) => errors.push(message));
  expect((await build({ root })).diagnostics).toEqual([]);
  const server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
  const fixed = '<p></p><div class="own"><b>1</b></div><div class="slotted"><b>2</b></div><div class="listed"><i>a</i><i>b</i>3</div><div class="sided"><i>4</i></div><section><div class="slotted"><b>5</b></div><div class="own"><b>5</b></div></section><p></p>';
  try {
    await tab.goto(server.url);
    const inner = (at: string) => tab.locator(at).evaluate((one) => one.innerHTML);
    for (const at of ["#rest", "#shown > div", "#rows > div:last-of-type"]) expect(await inner(at)).toBe(fixed);
    await tab.locator(".turn").click();
    await expect(tab.locator("#live .own > b").first()).toHaveAttribute("title", "ab");
    for (const at of ["#side > div", "#rows > div:last-of-type"]) expect(await inner(at)).toBe(fixed);
    for (const button of await tab.locator("#live .gauge").all()) {
      await button.click();
      await expect(button).toHaveText("7");
    }
    expect(errors).toEqual([]);
  } finally {
    await server.close();
    removeSite(site);
  }
});
