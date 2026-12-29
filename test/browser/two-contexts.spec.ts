import { expect, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer } from "../../src/dev/static.ts";
import { openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

// One state that a component gives to two contexts, or more, and that nothing but a reader assigns.
const given: Readonly<Record<string, { body?: string; outer: string; inner: string; around?: string; live?: true }>> = {
  plain: { outer: "{ open }", inner: "{ shown: open }" },
  live: { outer: "{ open }", inner: "{ shown: open }", live: true },
  object: { outer: "{ open }", inner: "{ shown: { open } }" },
  derived: { body: "const shown = $derived([open]);", outer: "{ open }", inner: "{ shown }" },
  bound: { outer: "{ open }", inner: "{ shown: open }", around: "title={String(open)}" },
  watched: { body: 'let seen = $state("");\n  $effect(() => { seen = String(open); });', outer: "{ open }", inner: "{ shown: open }", around: "title={seen}" },
  effect: { body: "$effect(() => { document.documentElement.dataset.open = String(open); });", outer: "{ open }", inner: "{ shown: [open] }" },
  own: { outer: "{ open }", inner: "{ shown: open }", around: 'onDblClick={() => { open = false; }}' },
};

const page = `import type { Children } from "statosphere";
${Object.entries(given).map(([name, { body = "", outer, inner, around = "", live }]) => `const Outer_${name} = $context.live<{ open: boolean }>();
const Inner_${name} = ${live ? "$context.live" : "$context"}<{ shown: unknown }>();
function Turn_${name}() {
  const outer = $use(Outer_${name});
  return <button type="button" class="${name}" onClick={() => { outer.open = !outer.open; }}>{String(outer.open)}</button>;
}
function Look_${name}() {
  const inner = $use(Inner_${name});
  let seen = $state("");
  $effect(() => { seen = JSON.stringify(inner.shown); });
  return <output class="${name}" title={JSON.stringify(inner.shown)}>{seen}</output>;
}
function Root_${name}({ children }: { children: Children }) {
  let open = $state(false);
  ${body}
  return <div class="${name}" ${around}><Outer_${name}.Provider value={${outer}}><Inner_${name}.Provider value={${inner}}>{children}</Inner_${name}.Provider></Outer_${name}.Provider></div>;
}`).join("\n")}
interface Root { id: string; options: { open: boolean | undefined }; onAsk: () => void }
const Modal = $context<Root>();
const Outside = $context<Root | null>(null);
function ModalRoot({ id, open, onAsk, children }: { id: string; open?: boolean; onAsk: () => void; children: Children }) {
  const options = $derived({ open });
  return <Modal.Provider value={{ id, options, onAsk }}><Outside.Provider value={{ id, options, onAsk }}>{children}</Outside.Provider></Modal.Provider>;
}
function Trigger() {
  const root = $use(Outside);
  return <button type="button" class="modal" aria-controls={root?.id} onClick={() => root?.onAsk()}>{String(root?.options.open)}</button>;
}
function Panel() {
  const { options } = $use(Modal);
  let seen = $state("");
  $effect(() => { seen = JSON.stringify(options.open); });
  return <output class="modal" title={JSON.stringify(options.open)}>{seen}</output>;
}
function All({ at }: { at: string }) {
  return <section id={at}>${Object.keys(given).map((name) => `<Root_${name}><Turn_${name} /><Look_${name} /></Root_${name}>`).join("")}</section>;
}
function App() {
  let late = $state(false);
  let open = $state(false);
  let rows = $state([1]);
  return <main><button type="button" id="more" onClick={() => { late = true; rows = [...rows, rows.length + 1]; }}>more</button><All at="here" /><section id="asked"><ModalRoot id="asked-of" open={open} onAsk={() => { open = !open; }}><Trigger /><Panel /></ModalRoot></section>{late && <All at="late" />}<div>{rows.map((row) => <All key={row} at={\`row-\${row}\`} />)}</div></main>;
}
export default () => <App />;
`;

// A first value made of a prop, which a late branch or a new row gets with its first delivery, after its readers stand.
const starts = `import type { Children } from "statosphere";
const Live = $context.live<{ open: number }>();
const Plain = $context.live<{ shown: number }>();
function Look() {
  const live = $use(Live);
  const plain = $use(Plain);
  let seen = $state("");
  $effect(() => { seen = JSON.stringify([live.open, plain.shown]); });
  return <output title={JSON.stringify([live.open, plain.shown])}>{seen}</output>;
}
function Bump() {
  const live = $use(Live);
  return <button type="button" onClick={() => { live.open += 1; }}>bump</button>;
}
function One({ start, children }: { start: number; children: Children }) {
  let open = $state(start * 10);
  return <div class="one"><Live.Provider value={{ open }}><Plain.Provider value={{ shown: 0 }}>{children}</Plain.Provider></Live.Provider></div>;
}
function Two({ start, children }: { start: number; children: Children }) {
  let open = $state(start * 10);
  return <div class="two"><Live.Provider value={{ open }}><Plain.Provider value={{ shown: open }}>{children}</Plain.Provider></Live.Provider></div>;
}
function Marked({ start, children }: { start: number; children: Children }) {
  let open = $state(start * 10);
  return <div class="marked" title={String(open)}><Live.Provider value={{ open }}><Plain.Provider value={{ shown: open }}>{children}</Plain.Provider></Live.Provider></div>;
}
function All({ start }: { start: number }) {
  return <section><One start={start}><Bump /><Look /></One><Two start={start}><Bump /><Look /></Two><Marked start={start}><Bump /><Look /></Marked></section>;
}
export default function Page() {
  let n = $state(1);
  let late = $state(false);
  let rows = $state([1]);
  return <main><button type="button" id="more" onClick={() => { n += 1; late = true; rows = [...rows, rows.length + 1]; }}>more</button><div id="late">{late && <All start={n} />}</div><div id="rows">{rows.map((row) => <All key={row} start={row} />)}</div></main>;
}
`;

const startsAs = (name: string, open: number): string => JSON.stringify([open, name === "one" ? 0 : open]);

for (const kind of ["build", "dev"] as const) {
  test(`a first value that arrives with the first delivery reaches the readers of two contexts (${kind})`, async ({ page: tab }) => {
    const site = `start-contexts-${kind}-${process.pid}-${test.info().project.name}`;
    const root = writeSite(site, { ...devFiles, "src/pages/index.tsx": starts });
    const errors: string[] = [];
    tab.on("pageerror", ({ message }) => errors.push(message));
    if (kind === "build") expect((await build({ root })).diagnostics).toEqual([]);
    const server = kind === "dev" ? await openDev(root) : await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
    try {
      await tab.goto(new URL("/", server.url).href, { timeout: 8000 });
      await tab.locator("#more").click();
      for (const [place, first] of [["#late", 20], ["#rows section:nth-of-type(1)", 10], ["#rows section:nth-of-type(2)", 20]] as const) {
        for (const name of ["one", "two", "marked"]) {
          const output = tab.locator(`${place} .${name} output`);
          for (const open of [first, first + 1]) {
            await expect(output, `${place} ${name}`).toHaveText(startsAs(name, open));
            await expect(output, `${place} ${name}`).toHaveAttribute("title", startsAs(name, open));
            if (name === "marked") await expect(tab.locator(`${place} .marked`)).toHaveAttribute("title", String(open));
            await tab.locator(`${place} .${name} button`).click();
          }
        }
      }
      expect(errors).toEqual([]);
    } finally {
      await server.close();
      removeSite(site);
    }
  });
}

const shownAs = (name: string, open: boolean): string => JSON.stringify(name === "object" ? { open } : name === "derived" || name === "effect" ? [open] : open);

for (const kind of ["build", "dev"] as const) {
  test(`a state that two contexts give follows a reader that assigns it in both (${kind})`, async ({ page: tab }) => {
    const site = `two-contexts-${kind}-${process.pid}-${test.info().project.name}`;
    const root = writeSite(site, { ...devFiles, "src/pages/index.tsx": page });
    const errors: string[] = [];
    tab.on("pageerror", ({ message }) => errors.push(message));
    if (kind === "build") expect((await build({ root })).diagnostics).toEqual([]);
    const server = kind === "dev" ? await openDev(root) : await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
    const agree = async (place: string, names: string[], open: boolean): Promise<void> => {
      for (const name of names) {
        await expect(tab.locator(`${place} button.${name}`), `${place} ${name}`).toHaveText(String(open));
        await expect(tab.locator(`${place} output.${name}`), `${place} ${name}`).toHaveText(shownAs(name, open));
        await expect(tab.locator(`${place} output.${name}`), `${place} ${name}`).toHaveAttribute("title", shownAs(name, open));
        if (name === "bound" || name === "watched") await expect(tab.locator(`${place} div.${name}`)).toHaveAttribute("title", String(open));
      }
    };
    try {
      await tab.goto(new URL("/", server.url).href, { timeout: 8000 });
      await tab.locator("#more").click();
      for (const place of ["#here", "#late", "#row-1", "#row-2", "#asked"]) {
        const names = place === "#asked" ? ["modal"] : Object.keys(given);
        await agree(place, names, false);
        for (const open of [true, false, true]) {
          for (const name of names) await tab.locator(`${place} button.${name}`).click();
          await agree(place, names, open);
        }
        expect(errors).toEqual([]);
      }
    } finally {
      await server.close();
      removeSite(site);
    }
  });
}
