import { expect, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { type DevProject, openDev } from "../helpers/dev.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

test.describe.configure({ timeout: 120_000 });

const files: Readonly<Record<string, string>> = {
  ...devFiles,
  "src/month.tsx": `interface Day { text: string; label: string; note: string; count: number; tab: boolean; on: boolean }

const daysOf = (chosen: number, focused: number): Day[] =>
  Array.from({ length: 42 }, (_, at) => ({ text: String(at + 1), label: \`\${at + 1} May\`, note: at % 5 === 0 ? "free" : "", count: at + 1, tab: at === focused, on: at === chosen }));

function Noted({ day, onPick, onEnter }: { day: Day; onPick: () => void; onEnter: () => void }) {
  return <button type="button" tabindex={day.tab ? 0 : -1} aria-pressed={day.on} onClick={onPick} onFocusIn={onEnter} onMouseDown={(event) => event.currentTarget.focus()}><b>{day.text}</b><i hidden={!day.note}>{day.note}</i></button>;
}

export function Month() {
  let chosen = $state(-1);
  let focused = $state(0);
  const days = $derived(daysOf(chosen, focused));
  return (
    <div id="month">
      <table>
        <tbody>
          {[0, 1, 2, 3, 4, 5].map((row) => (
            <tr>
              {[0, 1, 2, 3, 4, 5, 6].map((column) => row * 7 + column).map((at) => (
                <td data-on={days[at]!.on || undefined}>
                  <button type="button" tabindex={days[at]!.tab ? 0 : -1} aria-label={days[at]!.label} onClick={() => (chosen = at)} onFocusIn={() => (focused = at)} onMouseDown={(event) => event.currentTarget.focus()}>{days[at]!.text}</button>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <output>{chosen}</output>
    </div>
  );
}

export function Notes() {
  let chosen = $state(-1);
  let focused = $state(0);
  const days = $derived(daysOf(chosen, focused));
  return <div id="notes"><p>{[0, 1, 2, 3, 4, 5].map((at) => <Noted day={days[at]!} onPick={() => (chosen = at)} onEnter={() => (focused = at)} />)}</p><output>{chosen}</output></div>;
}

export function Labels() {
  let down = $state(-1);
  let chosen = $state(-1);
  return <div id="labels"><p>{[0, 1, 2].map((at) => <button type="button" onMouseDown={() => (down = at)} onClick={() => (chosen = at)}>{down === at ? "Pressed" : "Pick"}</button>)}</p><output>{chosen}</output></div>;
}

export function Counts() {
  let presses = $state(0);
  let chosen = $state(-1);
  return <div id="counts"><p>{[0, 1, 2].map((at) => <button type="button" onMouseDown={() => (presses += 1)} onClick={() => (chosen = at)}>{presses + at}</button>)}</p><output>{chosen}</output></div>;
}

export function Shown() {
  let presses = $state(0);
  let open = $state(true);
  let chosen = $state(-1);
  return <div id="shown"><p>{[0, 1, 2].map((at) => <button type="button" onMouseDown={() => (presses += 1)} onClick={() => { chosen = at; open = true; }}>{open && <b>{\`n\${presses}\`}</b>}</button>)}</p><output>{chosen}</output></div>;
}

const people = [{ id: 0, name: "Ada" }, { id: 1, name: "Bo" }, { id: 2, name: "Cy" }];
export function Sorted() {
  let from = $state(0);
  let chosen = $state(-1);
  return <div id="sorted"><p>{people.filter((person) => person.id >= from).map((person) => <button key={person.id} type="button" onMouseDown={() => (from = 0)} onClick={() => (chosen = person.id)}>{\`\${person.name}\${chosen}\`}</button>)}</p><output>{chosen}</output></div>;
}

export function Cells() {
  let n = $state(1);
  const words = $derived([\`first \${n}\`, n > 1 ? "" : "second"]);
  return <div id="cells"><button type="button" onClick={() => (n += 1)}>Set</button>{[0, 1].map((at) => <p contenteditable>{words[at]!}</p>)}{[0, 1].map((at) => <p contenteditable>{n + at}</p>)}</div>;
}

const Amount = ({ n }: { n: number }) => <b>{n}</b>;
const Word = ({ n }: { n: number }) => <b>{\`w\${n}\`}</b>;
export function Foreign() {
  let n = $state(12);
  return <div id="foreign"><button type="button" onClick={() => (n += 1)}>Set</button>{[0, 1, 2, 3].map(() => <b>{n}</b>)}{[0, 1, 2, 3].map(() => <b>{\`w\${n}\`}</b>)}<Amount n={n} /><Amount n={n} /><Amount n={n} /><Amount n={n} /><Word n={n} /><Word n={n} /><Word n={n} /><Word n={n} /></div>;
}
`,
  "src/pages/index.tsx": `import { Month, Notes, Labels, Counts, Shown, Sorted, Cells, Foreign } from "../month.tsx";
export default function Page() {
  return <main><Month /><Notes /><Labels /><Counts /><Shown /><Sorted /><Cells /><Foreign /></main>;
}
`,
};

const site = `row-texts-${process.pid}`;
let server: StaticServer;
let problems: string[] = [];

test.beforeAll(async () => {
  const root = writeSite(site, files);
  const result = await build({ root });
  expect(result.diagnostics).toEqual([]);
  server = await startStaticServer({ root: `${root}/dist`, level: 1, port: 0 });
});
test.afterAll(async () => {
  await server?.close();
  removeSite(site);
});
test.beforeEach(({ page: on }) => {
  problems = [];
  on.on("pageerror", ({ message }) => problems.push(message));
});

async function press(on: Page, id: string, at: number): Promise<void> {
  const button = on.locator(`#${id} p button, #${id} td button`).nth(at);
  await button.scrollIntoViewIfNeeded();
  const box = await button.boundingBox();
  expect(box).not.toBeNull();
  const { x, y, width, height } = box as { x: number; y: number; width: number; height: number };
  await on.mouse.move(x + width / 2, y + height / 2);
  await on.mouse.down();
  await on.mouse.up();
  await expect(on.locator(`#${id} output`), id).toHaveText(String(at), { timeout: 2000 });
}

async function days(on: Page): Promise<void> {
  for (const at of [23, 5, 41]) await press(on, "month", at);
  await expect(on.locator("#month td[data-on]")).toHaveText("42");
}

async function components(on: Page): Promise<void> {
  for (const at of [3, 1, 5]) await press(on, "notes", at);
  await expect(on.locator("#notes b")).toHaveText(["1", "2", "3", "4", "5", "6"]);
}

async function changed(on: Page): Promise<void> {
  for (const at of [1, 2]) await press(on, "labels", at);
  await expect(on.locator("#labels p button")).toHaveText(["Pick", "Pick", "Pressed"]);
  for (const at of [1, 2]) await press(on, "counts", at);
  await expect(on.locator("#counts p button")).toHaveText(["2", "3", "4"]);
  for (const at of [1, 2]) await press(on, "shown", at);
  await expect(on.locator("#shown p button")).toHaveText(["n2", "n2", "n2"]);
  for (const at of [1, 2]) await press(on, "sorted", at);
  await expect(on.locator("#sorted p button")).toHaveText(["Ada2", "Bo2", "Cy2"]);
}

async function edited(on: Page): Promise<void> {
  const cells = on.locator("#cells p");
  const fill = (at: number, html: string) => cells.nth(at).evaluate((element, text) => ((element as unknown as { innerHTML: string }).innerHTML = text), html);
  await fill(0, "one<div>two</div>");
  await fill(1, "<br>");
  await fill(2, "<br>");
  await fill(3, "7<i>8</i>");
  await on.locator("#cells button").click();
  expect(await cells.evaluateAll((all) => all.map((element) => (element as unknown as { innerHTML: string }).innerHTML))).toEqual(["first 2", "", "2", "3"]);
}

async function foreign(on: Page): Promise<void> {
  const texts = on.locator("#foreign b");
  await on.evaluate(`document.querySelectorAll("#foreign b").forEach((element, at) => {
    const text = element.firstChild;
    if (at % 4 === 0) text.splitText(1);
    if (at % 4 === 1) element.append(document.createComment("x"));
    if (at % 4 === 2) element.append(Object.assign(document.createElement("mark"), { textContent: text.data.slice(1) }));
    if (at % 4 === 2) text.data = text.data.slice(0, 1);
    if (at % 4 === 3) {
      const outer = element.insertBefore(document.createElement("font"), text);
      outer.appendChild(document.createElement("font")).append(text);
    }
  })`);
  expect(await on.evaluate(`[...document.querySelectorAll("#foreign b")].map(({ childNodes }) => childNodes.length).join("")`)).toBe("2221".repeat(4));
  for (const n of ["13", "14"]) {
    await on.locator("#foreign button").click();
    await expect(texts).toHaveText([n, n, n, n, `w${n}`, `w${n}`, `w${n}`, `w${n}`, n, n, n, n, `w${n}`, `w${n}`, `w${n}`, `w${n}`]);
  }
}

const parts = [
  ["a press on a day that moves the focus chooses the day, among 42 that are written again", days],
  ["so does a press on a component in a row that takes its text from a prop", components],
  ["a press keeps its click where the text of the row changes with it", changed],
  ["a text of a row that the visitor edited gives way to the state", edited],
  ["a text of a row that an extension has split, marked or wrapped, or put a comment beside, shows the value", foreign],
] as const;

for (const [name, drive] of parts) {
  test(name, async ({ page: on }) => {
    await on.goto(server.url);
    await expect(on.locator("#cells")).toHaveAttribute("data-enhanced", "");
    await drive(on);
    expect(problems).toEqual([]);
  });
}

test("the dev server does the same", async ({ page: on }, info) => {
  const name = `row-texts-dev-${info.project.name}-${info.workerIndex}`;
  const project: DevProject = await openDev(writeSite(name, files));
  try {
    for (const [, drive] of parts) {
      await on.goto(project.url);
      await expect(on.locator("#cells"), project.log.join("\n")).toHaveAttribute("data-enhanced", "");
      await drive(on);
    }
    expect(problems).toEqual([]);
    await expect(on.locator("stato-overlay")).toHaveCount(0);
  } finally {
    await project.close();
    removeSite(name);
  }
});
