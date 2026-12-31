import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const kinds = ["build", "dev"] as const;

async function onSite(name: string, kind: (typeof kinds)[number], page: Page, source: string, run: () => Promise<void>): Promise<void> {
  const site = `${name}-${kind}-${process.pid}-${test.info().project.name}`;
  const root = writeSite(site, { ...devFiles, "src/pages/index.tsx": source });
  const errors: string[] = [];
  page.on("pageerror", ({ message }) => errors.push(message));
  let server: StaticServer | undefined;
  let dev: DevProject | undefined;
  try {
    if (kind === "dev") dev = await openDev(root);
    else {
      expect((await build({ root })).diagnostics).toEqual([]);
      server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
    }
    await page.goto(new URL("/", server?.url ?? dev?.url).href);
    await run();
    expect(errors).toEqual([]);
  } finally {
    await dev?.close();
    await server?.close();
    removeSite(site);
  }
}

// Where a first value is read: each reader shows it in `data-first`, or in its text.
const readers = {
  Handler: `let log = $state("-");\n  return <li class="Handler" data-now={label}><button type="button" onClick={() => (log = first)}>read</button><i>{log}</i></li>;`,
  Text: `return <li class="Text" data-now={label}><i>{first}</i></li>;`,
  Mixed: `let n = $state(0);\n  return <li class="Mixed" data-now={label} title={first}><button type="button" onClick={() => (n += 1)}>read</button><i>{n > 0 ? first : first + ""}</i></li>;`,
  Effect: `let seen = $state("-");\n  $effect(() => {\n    seen = first;\n  });\n  return <li class="Effect" data-now={label}><i>{seen}</i></li>;`,
  Derived: `let n = $state(0);\n  const both = $derived(first.slice(0, 9) + (n > 9 ? "!" : ""));\n  return <li class="Derived" data-now={label}><button type="button" onClick={() => (n += 1)}>read</button><i>{both}</i></li>;`,
  Called: `let log = $state("-");\n  const read = () => first;\n  return <li class="Called" data-now={label}><button type="button" onClick={() => (log = read())}>read</button><i>{log}</i></li>;`,
  Passed: `return <li class="Passed" data-now={label}><Leaf text={first} /></li>;`,
  Branch: `let on = $state(false);\n  return <li class="Branch" data-now={label}><button type="button" onClick={() => (on = true)}>read</button>{on && <i>{first}</i>}</li>;`,
};
const names = Object.keys(readers);
const leaf = "function Leaf({ text }: { text: string }) {\n  return <i>{text}</i>;\n}\n";
const firstPage = `${leaf}${Object.entries(readers).map(([name, body]) => `function ${name}({ label }: { label: string }) {\n  let first = $state(label);\n  ${body}\n}`).join("\n")}
function Rows() {
  let items = $state([{ id: 1, label: "a" }]);
  let label = $state("p");
  let shown = $state(false);
  return (
    <section>
      <button type="button" id="add" onClick={() => (items = [...items, { id: 2, label: "n" }])}>add</button>
      <button type="button" id="rename" onClick={() => { items = items.map((item) => ({ ...item, label: item.label + "x" })); label += "x"; }}>rename</button>
      <button type="button" id="show" onClick={() => (shown = true)}>show</button>
      ${names.map((name) => `<ul id="rows-${name}">{items.map((item) => <${name} key={item.id} label={item.label} />)}</ul>`).join("\n      ")}
      <ul id="plain">${names.map((name) => `<${name} label={label} />`).join("")}</ul>
      {shown && <ul id="side">${names.map((name) => `<${name} label={label} />`).join("")}</ul>}
    </section>
  );
}
export default function Page() {
  return <main><Rows /></main>;
}
`;

for (const kind of kinds) {
  test(`a first value stays what it was, wherever it is read and however the component came, in a ${kind}`, async ({ page }) => {
    await onSite("first-values", kind, page, firstPage, async () => {
      const read = async (place: string, name: string, first: string, now: string): Promise<void> => {
        const item = page.locator(place);
        await expect(item, `${place} ${name}`).toHaveAttribute("data-now", now);
        const button = item.locator("button");
        if ((await button.count()) > 0) await button.click();
        await expect(item.locator("i"), `${place} ${name}`).toHaveText(first);
      };
      await page.locator("#add").click();
      await page.locator("#rename").click();
      for (const name of names) {
        await read(`#rows-${name} li:nth-child(1)`, name, "a", "ax");
        await read(`#rows-${name} li:nth-child(2)`, name, "n", "nx");
        await read(`#plain .${name}`, name, "p", "px");
      }
      await page.locator("#show").click();
      for (const name of names) await read(`#side .${name}`, name, "px", "px");
      await page.locator("#rename").click();
      for (const name of names) {
        await read(`#rows-${name} li:nth-child(2)`, name, "n", "nxx");
        await read(`#side .${name}`, name, "px", "pxx");
      }
    });
  });
}

// What reads a constant that calls something. `made` counts the calls in the browser.
const uses = {
  Hand: `let log = $state("-");\n  return <p class="Hand"><button type="button" onClick={() => (log = own)}>read</button><i>{log}</i></p>;`,
  Text: `return <p class="Text"><i>{own}</i></p>;`,
  Twice: `return <p class="Twice" title={own}><i>{own}</i></p>;`,
  Both: `let log = $state("-");\n  return <p class="Both" title={own}><button type="button" onClick={() => (log = own)}>read</button><i>{log}</i></p>;`,
  Beside: `let n = $state(0);\n  return <p class="Beside" title={own}><button type="button" onClick={() => (n += 1)}>read</button><i>{own}</i><b>{\`\${n}\${other}\`}</b></p>;`,
  Chain: `const long = own + "!";\n  let log = $state("-");\n  return <p class="Chain" title={long}><button type="button" onClick={() => (log = long.slice(0, -1))}>read</button><i>{log}</i></p>;`,
  Effect: `let log = $state("-");\n  $effect(() => {\n    log = own;\n  });\n  return <p class="Effect"><i>{log}</i></p>;`,
  Passed: `return <p class="Passed"><Leaf text={own} /></p>;`,
  Called: `let log = $state("-");\n  const read = () => own;\n  return <p class="Called"><button type="button" onClick={() => (log = read())}>read</button><i>{log}</i></p>;`,
};
const useNames = Object.keys(uses);
const constantPage = `${leaf}const Ids = $context<{ id: string | undefined; other: number }>({ id: undefined, other: 0 });
const made: Record<string, number> = {};
const make = (name: string, id: string | undefined): string => {
  if (typeof window !== "undefined") made[name] = (made[name] ?? 0) + 1;
  return id ?? \`new-\${made[name] ?? 0}\`;
};
${Object.entries(uses).map(([name, body]) => `function ${name}({ id, other }: { id?: string; other: number }) {\n  const own = make("${name}", id);\n  ${body}\n}\nfunction Ctx${name}() {\n  const { id, other } = $use(Ids);\n  const own = make("Ctx${name}", id);\n  ${body.replace(`class="${name}"`, `class="Ctx${name}"`)}\n}`).join("\n")}
function Around({ id, other, children }: { id: string | undefined; other: number; children: JSX.Element }) {
  return <Ids.Provider value={{ id, other }}><div>{children}</div></Ids.Provider>;
}
function Demo() {
  let id = $state<string>();
  let other = $state(0);
  let calls = $state("");
  return (
    <section>
      <button type="button" id="a" onClick={() => (id = "a")}>a</button>
      <button type="button" id="b" onClick={() => (id = "b")}>b</button>
      <button type="button" id="other" onClick={() => (other += 1)}>other</button>
      <button type="button" id="count" onClick={() => (calls = JSON.stringify(made))}>count</button>
      <output>{calls}</output>
      ${useNames.map((name) => `<${name} id={id} other={other} />`).join("")}
      <Around id={id} other={other}><div>${useNames.map((name) => `<Ctx${name} />`).join("")}</div></Around>
    </section>
  );
}
export default function Page() {
  return <main><Demo /></main>;
}
`;
const everyUse = [...useNames, ...useNames.map((name) => `Ctx${name}`)];

for (const kind of kinds) {
  test(`a constant that calls something has the new value at once and calls again only for a change, in a ${kind}`, async ({ page }) => {
    await onSite("constants", kind, page, constantPage, async () => {
      const count = async (): Promise<Record<string, number>> => {
        await page.locator("#count").click();
        await expect(page.locator("output")).not.toHaveText("");
        return JSON.parse((await page.locator("output").textContent()) ?? "{}") as Record<string, number>;
      };
      const read = async (name: string, value: string): Promise<void> => {
        const button = page.locator(`.${name} button`);
        if ((await button.count()) > 0) await button.click();
        await expect(page.locator(`.${name} i`), name).toHaveText(value);
      };
      const titles = async (): Promise<(string | null)[]> => Promise.all(["Twice", "Both", "Beside", "Chain"].map((name) => page.locator(`.${name}`).getAttribute("title")));
      const built = await titles();
      await page.locator("#other").click();
      await page.locator("#other").click();
      expect(await titles()).toEqual(built);
      for (const value of ["a", "b"]) {
        const before = await count();
        await page.locator(`#${value}`).click();
        for (const name of everyUse) await read(name, value);
        for (const name of everyUse) await read(name, value);
        await page.locator("#other").click();
        await page.locator(`#${value}`).click();
        for (const name of everyUse) await read(name, value);
        const after = await count();
        for (const name of everyUse) expect((after[name] ?? 0) - (before[name] ?? 0), `${name} ${value}`).toBe(1);
      }
    });
  });
}

const barPage = `import type { Children } from "statosphere";
const Bar = $context<{ value: number | null; text: string }>({ value: null, text: "" });
function Progress({ value, children }: { value: number | null; children?: Children }) {
  return <Bar.Provider value={{ value, text: value === null ? "" : \`\${value}%\` }}><div class="bar" aria-valuenow={value}>{children}</div></Bar.Provider>;
}
function Value({ children, ...props }: Omit<JSX.IntrinsicElements["span"], "children"> & { children?: (text: string, value: number | null) => Children }) {
  const bar = $use(Bar);
  return <span class="value" {...props}>{children ? children(bar.value == null ? "indeterminate" : bar.text, bar.value) : bar.text}</span>;
}
function Moving() {
  let value = $state<number | null>(50);
  return <section><button type="button" onClick={() => (value = value === null ? 10 : value + 1)}>more</button><Progress value={value}><Value id="moving" /></Progress><Progress value={3}><Value id="beside" title={\`at-\${value}\`}>{(text) => \`in all \${text}\`}</Value></Progress></section>;
}
function Bare() {
  let value = $state(1);
  return <div><button type="button" id="bump" onClick={() => (value += 1)}>more</button><Bar.Provider value={{ value, text: String(value) }}><Value id="bare" /></Bar.Provider></div>;
}
export default function Page() {
  return <main><Moving /><Bare /><Progress value={3}><Value id="own">{(text, value) => <b>{text} of {value}</b>}</Value></Progress><Progress value={null}><Value id="none">{(text) => text}</Value></Progress><Progress value={7}><Value id="still" /></Progress></main>;
}
`;

for (const kind of kinds) {
  test(`a function that a use gives is called by the build beside a use that follows state, in a ${kind}`, async ({ page }) => {
    await onSite("built-calls", kind, page, barPage, async () => {
      await expect(page.locator("#own")).toHaveText("3% of 3");
      await expect(page.locator("#none")).toHaveText("indeterminate");
      await page.locator("#bump").click();
      await expect(page.locator("#bare")).toHaveText("2");
      await page.locator("section button").click();
      await expect(page.locator("#moving")).toHaveText("51%");
      await expect(page.locator(".bar").first()).toHaveAttribute("aria-valuenow", "51");
      await expect(page.locator("#own")).toHaveText("3% of 3");
      await expect(page.locator("#beside")).toHaveText("in all 3%");
      await expect(page.locator("#beside")).toHaveAttribute("title", "at-51");
      if (kind === "build") for (const id of ["own", "none", "still"]) await expect(page.locator(`#${id}`)).not.toHaveAttribute("data-c");
    });
  });
}

const idPage = `const Ids = $context<{ id: string | undefined }>({ id: undefined });
function Field({ id, name }: { id?: string; name: string }) {
  const own = id ?? $id();
  const label = \`\${own}-label\`;
  let log = $state("-");
  return <p id={name} aria-labelledby={label}><label id={label} for={own}>x</label><input id={own} /><button type="button" onClick={() => (log = own)}>{log}</button></p>;
}
function FromContext() {
  const { id } = $use(Ids);
  const own = id ?? $id();
  let log = $state("-");
  return <p id="ctx"><label for={own}>x</label><input id={own} /><button type="button" onClick={() => (log = own)}>{log}</button></p>;
}
function Demo() {
  let id = $state<string>();
  let n = $state(0);
  return (
    <section>
      <button type="button" id="set" onClick={() => (id = id === undefined ? "given" : undefined)}>set</button>
      <button type="button" id="other" onClick={() => (n += 1)}>{n}</button>
      <Field name="prop" id={id && id + "1"} />
      <Ids.Provider value={{ id }}><FromContext /></Ids.Provider>
      <Field name="free" />
    </section>
  );
}
export default function Page() {
  return <main><Demo /></main>;
}
`;

for (const kind of kinds) {
  test(`an id that the build gives is the same in the script, in a ${kind}`, async ({ page }) => {
    await onSite("own-ids", kind, page, idPage, async () => {
      const response = await page.request.get(page.url());
      const written = [...(await response.text()).matchAll(/<input id="([^"]+)"/g)].map(([, id]) => id);
      expect(new Set(written).size).toBe(3);
      const shown = (): Promise<string[]> => page.locator("input").evaluateAll((all) => all.map(({ id }) => id));
      const linked = async (): Promise<void> => expect(await page.locator("p").evaluateAll((all) => all.every((p) => p.querySelector("label")?.htmlFor === p.querySelector("input")?.id && (p.getAttribute("aria-labelledby") ?? "") === (p.querySelector("label")?.id ?? "")))).toBe(true);
      expect(await shown()).toEqual(written);
      await page.locator("#other").click();
      expect(await shown()).toEqual(written);
      await page.locator("#prop button").click();
      await expect(page.locator("#prop button")).toHaveText(written[0] ?? "");
      await page.locator("#set").click();
      expect(await shown()).toEqual(["given1", "given", written[2]]);
      await linked();
      await page.locator("#ctx button").click();
      await expect(page.locator("#ctx button")).toHaveText("given");
      await page.locator("#set").click();
      expect(await shown()).toEqual(written);
      await linked();
    });
  });
}

const rowPage = `const Ids = $context<{ on: boolean; id: string | undefined }>({ on: false, id: undefined });
function Given({ id }: { id?: string }) {
  const made = $id();
  const own = $derived(id ?? made);
  return <li class="given"><label for={own}>x</label><input id={own} /></li>;
}
function Read() {
  const { id } = $use(Ids);
  const own = id ?? $id();
  let log = $state("-");
  return <li class="read"><label for={own}>x</label><input id={own} /><button type="button" onClick={() => (log = own)}>{log}</button></li>;
}
function Demo() {
  let id = $state<string>();
  let items = $state<{ key: number; id?: string }[]>([{ key: 1 }]);
  return (
    <Ids.Provider value={{ on: true, id }}>
      <section>
        <button type="button" id="set" onClick={() => (id = "given")}>set</button>
        <button type="button" id="add" onClick={() => (items = [...items, { key: items.length + 1 }, { key: items.length + 2, id: "own" + items.length }])}>add</button>
        <ul>{items.map((item) => <Given key={item.key} id={item.id} />)}</ul>
        <ul>{items.map((item) => <Read key={item.key} />)}</ul>
      </section>
    </Ids.Provider>
  );
}
export default function Page() {
  return <main><Demo /></main>;
}
`;

for (const kind of kinds) {
  test(`a row that is added later has an id of its own, in a ${kind}`, async ({ page }) => {
    await onSite("row-ids", kind, page, rowPage, async () => {
      const ids = (rows: string): Promise<string[]> => page.locator(`${rows} input`).evaluateAll((all) => all.map(({ id }) => id));
      const linked = (): Promise<boolean> => page.locator("li").evaluateAll((all) => all.every((row) => row.querySelector("label")?.htmlFor === row.querySelector("input")?.id));
      const first = [...(await ids(".given")), ...(await ids(".read"))];
      await page.locator("#add").click();
      await expect(page.locator(".read")).toHaveCount(3);
      const all = [...(await ids(".given")), ...(await ids(".read"))];
      expect(all.every((id) => id !== "")).toBe(true);
      expect(new Set(all).size).toBe(6);
      expect([all[0], all[3]]).toEqual(first);
      expect(all[2]).toBe("own1");
      expect(await linked()).toBe(true);
      await page.locator(".read button").nth(2).click();
      await expect(page.locator(".read button").nth(2)).toHaveText(all[5] ?? "");
      await page.locator("#set").click();
      expect(await ids(".read")).toEqual(["given", "given", "given"]);
      expect(await ids(".given")).toEqual(all.slice(0, 3));
      expect(await linked()).toBe(true);
    });
  });
}

const twoSources = `const One = $context<{ one: string | undefined }>({ one: undefined });
const Two = $context<{ two: string | undefined }>({ two: undefined });
function Field({ name, title, onPick }: { name: string; title?: string; onPick?: () => void }) {
  const { one } = $use(One);
  const { two } = $use(Two);
  return <p id={name} title={title} onClick={onPick}><b data-one={one} data-two={two}>x</b></p>;
}
function InOne({ one, children }: { one: string | undefined; children: JSX.Element }) {
  return <One.Provider value={{ one }}><div>{children}</div></One.Provider>;
}
function InTwo({ two, children }: { two: string | undefined; children: JSX.Element }) {
  return <Two.Provider value={{ two }}><div>{children}</div></Two.Provider>;
}
function Demo() {
  let now = $state("s");
  return (
    <section>
      <button type="button" id="set" onClick={() => (now = "a")}>set</button>
      <Field name="prop" title={now} />
      <InOne one="q"><Field name="prop-in-one" title={now} /></InOne>
      <InOne one={now}><InTwo two="q"><Field name="one" title="t" /></InTwo></InOne>
      <InTwo two={now}><Field name="two" /></InTwo>
      <InOne one={now}><InTwo two={now}><Field name="both" title={now} /></InTwo></InOne>
      <InOne one="q"><Field name="handler" onPick={() => (now = "z")} /></InOne>
      <InTwo two="q"><Field name="still" title="t" /></InTwo>
    </section>
  );
}
export default function Page() {
  return <main><Demo /></main>;
}
`;

for (const kind of kinds) {
  test(`a component follows a prop or a context where the other stands still, in a ${kind}`, async ({ page }) => {
    await onSite("two-sources", kind, page, twoSources, async () => {
      const shown = (): Promise<string[]> =>
        page.locator("p").evaluateAll((all) => all.map((p) => [p.id, p.getAttribute("title"), p.firstElementChild?.getAttribute("data-one"), p.firstElementChild?.getAttribute("data-two")].map((part) => part ?? "-").join(" ")));
      const expected = (now: string): string[] => [`prop ${now} - -`, `prop-in-one ${now} q -`, `one t ${now} q`, `two - - ${now}`, `both ${now} ${now} ${now}`, "handler - q -", "still t - q"];
      expect(await shown()).toEqual(expected("s"));
      await page.locator("#set").click();
      expect(await shown()).toEqual(expected("a"));
      await page.locator("#handler").click();
      expect(await shown()).toEqual(expected("z"));
    });
  });
}

const calledPage = `type Told = (value: string) => string;
function Share({ id, value, label, children }: { id: string; value: number; label?: string; children?: Told }) {
  const text = $derived(\`\${value}%\`);
  return <b id={id} title={label}>{children ? children(text) : text}</b>;
}
function Mid({ children, ...props }: { id: string; value: number; label?: string; children?: Told }) {
  return <p><Share {...props}>{children}</Share></p>;
}
function Tone({ id, tone }: { id: string; tone?: string }) {
  return <p id={id} data-given={tone !== undefined}><input value={tone} aria-label={id} /></p>;
}
function Demo() {
  let n = $state(1);
  let label = $state("a");
  return (
    <section>
      <button type="button" id="more" onClick={() => { n += 1; label += "x"; }}>more</button>
      <Share id="moving" value={n} />
      <Share id="fixed" value={5} label={label}>{(text) => \`of \${text}\`}</Share>
      <Mid id="mid-moving" value={n} />
      <Mid id="mid-fixed" value={6} label={label}>{(text) => \`of \${text}\`}</Mid>
      {n > 1 && <p><Share id="late" value={7} label={label}>{(text) => \`of \${text}\`}</Share></p>}
      {n > 1 && <div><Mid id="mid-late" value={8} label={label}>{(text) => \`of \${text}\`}</Mid></div>}
      <Tone id="tone" tone={label} />
      <Tone id="free" />
    </section>
  );
}
export default function Page() {
  return <main><Demo /></main>;
}
`;

for (const kind of kinds) {
  test(`the text that a given function made stays while the rest of its component follows, in a ${kind}`, async ({ page }) => {
    await onSite("called-props", kind, page, calledPage, async () => {
      const fixed = async (label: string): Promise<void> => {
        for (const [id, text] of [["fixed", "of 5%"], ["mid-fixed", "of 6%"], ...(label === "a" ? [] : [["late", "of 7%"], ["mid-late", "of 8%"]])] as [string, string][]) {
          await expect(page.locator(`#${id}`)).toHaveText(text);
          await expect(page.locator(`#${id}`)).toHaveAttribute("title", label);
        }
      };
      await expect(page.locator("#free")).not.toHaveAttribute("data-given");
      for (const [n, label] of [[1, "a"], [2, "ax"], [3, "axx"]] as const) {
        if (n > 1) await page.locator("#more").click();
        await fixed(label);
        for (const id of ["moving", "mid-moving"]) await expect(page.locator(`#${id}`)).toHaveText(`${n}%`);
        await expect(page.locator("#tone input")).toHaveValue(label);
        await expect(page.locator("#tone")).toHaveAttribute("data-given", "");
        await expect(page.locator("#free")).not.toHaveAttribute("data-given");
      }
    });
  });
}

const fieldPage = `const List = $context<{ items: string[]; textOf: (word: string) => string; named: (word: string) => string }>({ items: [], textOf: String, named: String });
function Text() {
  const { textOf } = $use(List);
  return <p id="text">{textOf("a")}</p>;
}
function Named() {
  const list = $use(List);
  const both = $derived(list.named("b") + list.items.length);
  return <p id="named" title={both}>{both}</p>;
}
function Effect() {
  const { items, textOf } = $use(List);
  let seen = $state("");
  $effect(() => {
    seen = items.map(textOf).join(" ");
  });
  return <p id="effect"><b>{items.join("")}</b> <output>{seen}</output></p>;
}
function Hand() {
  const list = $use(List);
  let log = $state("-");
  return <button type="button" id="hand" onClick={() => (log = list.textOf("h"))}>{log}</button>;
}
function Demo() {
  let n = $state(1);
  const named = (word: string): string => word + n;
  return (
    <List.Provider value={{ items: ["x", "y", "z"].filter((_, at) => at < n), textOf: (word) => word + n, named }}>
      <section>
        <button type="button" id="more" onClick={() => (n += 1)}>more</button>
        <Text /><Named /><Effect /><Hand />
      </section>
    </List.Provider>
  );
}
export default function Page() {
  return <main><Demo /></main>;
}
`;

for (const kind of kinds) {
  test(`a function and a new object in a context follow the state they read, in a ${kind}`, async ({ page }) => {
    await onSite("fields", kind, page, fieldPage, async () => {
      for (const n of [1, 2, 3]) {
        if (n > 1) await page.locator("#more").click();
        const items = ["x", "y", "z"].slice(0, n);
        await expect(page.locator("#text")).toHaveText(`a${n}`);
        await expect(page.locator("#named")).toHaveText(`b${n}${n}`);
        await expect(page.locator("#named")).toHaveAttribute("title", `b${n}${n}`);
        await expect(page.locator("#effect b")).toHaveText(items.join(""));
        await expect(page.locator("#effect output")).toHaveText(items.map((item) => `${item}${n}`).join(" "));
        await page.locator("#hand").click();
        await expect(page.locator("#hand")).toHaveText(`h${n}`);
      }
    });
  });
}

const rowIdPage = `function Field({ id, name }: { id?: string; name: string }) {
  const own = id ?? $id();
  let log = $state("-");
  return <p id={name}><label for={own}>x</label><input id={own} /><button type="button" onClick={() => (log = own)}>{log}</button></p>;
}
function Demo() {
  let rows = $state<{ n: number; id?: string }[]>([{ n: 1 }]);
  return (
    <section>
      <button type="button" id="add" onClick={() => (rows = [...rows, { n: rows.length + 1 }])}>add</button>
      <button type="button" id="set" onClick={() => (rows = rows.map((row) => (row.n === 2 ? { ...row, id: "given" } : row)))}>set</button>
      <button type="button" id="unset" onClick={() => (rows = rows.map(({ n }) => ({ n })))}>unset</button>
      <div>{rows.map((row) => <Field key={row.n} name={"row" + row.n} id={row.id} />)}</div>
    </section>
  );
}
export default () => <main><Demo /></main>;
`;

for (const kind of kinds) {
  test(`each new row has an id of its own behind a prop, in a ${kind}`, async ({ page }) => {
    await onSite("row-ids", kind, page, rowIdPage, async () => {
      const shown = (): Promise<string[]> => page.locator("input").evaluateAll((all) => all.map(({ id }) => id));
      const linked = async (): Promise<void> => expect(await page.locator("p").evaluateAll((all) => all.every((p) => p.querySelector("label")?.htmlFor === p.querySelector("input")?.id))).toBe(true);
      await page.locator("#add").click();
      await page.locator("#add").click();
      const made = await shown();
      expect(new Set(made).size).toBe(3);
      expect(made.every((id) => id !== "" && id !== "undefined")).toBe(true);
      await linked();
      await page.locator("#row3 button").click();
      await expect(page.locator("#row3 button")).toHaveText(made[2] ?? "");
      await page.locator("#set").click();
      expect(await shown()).toEqual([made[0], "given", made[2]]);
      await linked();
      await page.locator("#unset").click();
      expect(await shown()).toEqual(made);
    });
  });
}

const handedPage = `import type { Children } from "statosphere";
const Ctx = $context.live<{ value: string }>();
function Reader() { const ctx = $use(Ctx); return <i>{ctx.value}</i>; }
function Own({ first }: { first: string }) { let value = $state(first); return <div><button type="button" onClick={() => (value += "!")}>more</button><i>{value}</i></div>; }
function Group({ first, children }: { first: string; children: Children }) { let value = $state(first); return <div><button type="button" onClick={() => (value += "!")}>more</button><Ctx.Provider value={{ value }}>{children}</Ctx.Provider></div>; }
function Handed({ label }: { label: string }) { return <Own first={label} />; }
function Twice({ label }: { label: string }) { return <Handed label={label} />; }
function Provided({ label }: { label: string }) { return <Group first={label}><Reader /></Group>; }
function List() {
  let items = $state([{ id: 1, label: "a" }]);
  let shown = $state(false);
  let label = $state("p");
  return (
    <section>
      <button type="button" id="go" onClick={() => { items = [{ id: 2, label: "n" }, ...items]; label = "q"; shown = true; }}>go</button>
      ${["Handed", "Twice", "Provided"].map((name) => `<ul id="rows-${name}">{items.map((item) => <li key={item.id}><${name} label={item.label} /></li>)}</ul><div id="plain-${name}"><${name} label={label} /></div><div id="side-${name}">{shown && <${name} label={label} />}</div>`).join("\n      ")}
    </section>
  );
}
export default () => <main><List /></main>;
`;

for (const kind of kinds) {
  test(`a component that returns another hands it the first value of a new row and of a side, in a ${kind}`, async ({ page }) => {
    await onSite("handed-first-values", kind, page, handedPage, async () => {
      await page.locator("#go").click();
      for (const name of ["Handed", "Twice", "Provided"]) {
        await expect(page.locator(`#rows-${name} i`), name).toHaveText(["n", "a"]);
        await expect(page.locator(`#plain-${name} i`), name).toHaveText("p");
        await expect(page.locator(`#side-${name} i`), name).toHaveText("q");
        await page.locator(`#rows-${name} button`).first().click();
        await expect(page.locator(`#rows-${name} i`), name).toHaveText(["n!", "a"]);
      }
    });
  });
}
