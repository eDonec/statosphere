import { join } from "node:path";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { build } from "../../src/build/index.ts";
import { startStaticServer, type StaticServer } from "../../src/dev/static.ts";
import { devFiles } from "../helpers/dev-site.ts";
import { removeSite, writeSite } from "../helpers/site.ts";

const files: Readonly<Record<string, string>> = {
  ...devFiles,
  "src/components/tasks.tsx": `interface Task { id: string; name: string; link: string }

const START: Task[] = [
  { id: "a", name: "First", link: "/a/" },
  { id: 'b"]', name: "Second", link: "/b/" },
  { id: "c", name: "Third", link: "/c/" },
];

export function Tasks({ prefix }: { prefix: string }) {
  let tasks = $state(START);
  let picked = $state("");
  let left = $state(0);
  return (
    <section id="tasks">
      <button onClick={() => (tasks = [...tasks, { id: "d", name: "<b>bold</b>", link: "javascript:alert(1)" }])}>Add</button>
      <button onClick={() => (tasks = tasks.toReversed())}>Reverse</button>
      <button onClick={() => (tasks = tasks.map((task) => ({ ...task, name: task.name + "!", link: "/new" + task.link })))}>Refill</button>
      <button onClick={() => (tasks = [])}>Clear</button>
      <ul>
        <li>Start</li>
        {tasks.map((task, i) => (
          <li key={task.id} class={{ on: picked === task.id }} onMousedown={() => (left += 1)}>
            <a href={task.link}>{prefix}{task.name}</a>
            <button onClick={() => (picked = task.id)}>Pick {i}</button>
            <button onClick={() => (tasks = tasks.filter((other) => other.id !== task.id))}>Remove</button>
            <button onClick={() => (tasks = tasks.toSorted((a, b) => (a.id === task.id ? 1 : b.id === task.id ? -1 : 0)))}>Last</button>
          </li>
        ))}
        <li>End</li>
      </ul>
      <output>{picked} {left}</output>
    </section>
  );
}

export function Later() {
  let found = $state<{ id: number; name: string }[] | null>(null);
  let open = $state(false);
  return (
    <div id="later">
      <button onClick={() => (found = [{ id: 2, name: "two" }, { id: 1, name: "one" }])}>Find</button>
      <button onClick={() => (found = null)}>Forget</button>
      <button onClick={() => (open = !open)}>Open</button>
      <p>{found?.map((one) => <i key={one.id}>{one.name}</i>)}</p>
      {open && <ol>{found?.toSorted((a, b) => a.id - b.id).map((one) => <li key={one.id}>{one.name}</li>)}</ol>}
    </div>
  );
}

interface Mark { id: number; name: string; done: boolean }

function Name({ mark, strong }: { mark: Mark; strong: boolean }) {
  return <b class={strong ? "strong" : ""}>{mark.name}</b>;
}

export function Marks() {
  let marks = $state<Mark[]>([{ id: 1, name: "one", done: false }, { id: 2, name: "two", done: true }]);
  let picked = $state(0);
  let open = $state(true);
  let notes = $state(true);
  return (
    <div id="marks">
      <button onClick={() => (marks = marks.map((mark) => ({ ...mark, name: mark.name + "+" })))}>Rename</button>
      <button onClick={() => (picked = picked === 1 ? 2 : 1)}>Next</button>
      <button onClick={() => (open = !open)}>Fold</button>
      <button onClick={() => (notes = !notes)}>Notes</button>
      <button onClick={() => (marks = [...marks])}>Again</button>
      {open && (
        <ul>
          {marks.map((mark) => (
            <li key={mark.id} title={picked === mark.id ? "picked" : "plain"}>
              <span>{mark.name}</span>
              <Name mark={mark} strong={picked === mark.id} />
              <input type="checkbox" checked={mark.done} />
              <details open={mark.done}><summary>More</summary></details>
              {notes && <i>{picked === mark.id && <u>{mark.name}</u>}</i>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function Sides() {
  let items = $state([
    { id: "a", name: "First", note: "one", done: false },
    { id: "b", name: "Second", note: "", done: true },
  ]);
  let picked = $state("");
  let all = $state(false);
  let open = $state(false);
  const change = (id: string, note: string, done: boolean) => (items = items.map((item) => (item.id === id ? { ...item, note, done } : item)));
  return (
    <div id="sides">
      <button onClick={() => (items = items.map((item) => ({ ...item, name: item.name + "!" })))}>Refill</button>
      <button onClick={() => (items = [...items, { id: "c", name: "Third", note: "three", done: true }])}>Add</button>
      <button onClick={() => (items = items.toReversed())}>Reverse</button>
      <button onClick={() => change("b", "two", true)}>Note</button>
      <button onClick={() => (picked = "b")}>Pick</button>
      <button onClick={() => (all = !all)}>All</button>
      <button onClick={() => (open = !open)}>Open</button>
      <ul>
        {items.map((item, i) => (
          <li key={item.id}>
            <span>{item.name}</span>
            {item.note && <p title={item.note}><u>{item.note}</u>{picked === item.id && <b>{i}</b>}</p>}
            {item.done ? <button onClick={() => change(item.id, item.note, false)}>Undo {item.name}</button> : <button onClick={() => change(item.id, item.note, true)}>Finish {item.name}</button>}
            {all && <i>all</i>}
          </li>
        ))}
      </ul>
      {open && <ol>{items.map((item) => <li key={item.id}>{item.done && <s>{item.name}</s>}<button onClick={() => (picked = item.id)}>Take {item.name}</button></li>)}</ol>}
    </div>
  );
}
`,
  "src/components/ranks.tsx": `interface Film { id: string; name: string; score: number }

function ranked(films: Film[], query: string, extra: number) {
  const found = films.filter((film) => film.name.includes(query)).sort((a, b) => b.score - a.score);
  return found.map((film, at) => ({ id: film.id, text: \`\${at + 1}. \${film.name}\`, score: film.score + extra }));
}

export function Ranks({ films }: { films: Film[] }) {
  let query = $state("");
  let extra = $state(0);
  let picked = $state("");
  const rows = $derived(ranked(films, query, extra));
  return (
    <section id="ranks">
      <input aria-label="Find" value={query} onInput={(event) => (query = event.currentTarget.value)} />
      <button onClick={() => (extra += 10)}>Raise</button>
      <ul>{rows.map((row) => <li key={row.id}><button onClick={() => (picked = \`\${row.text} \${row.score}\`)}>{row.text}</button></li>)}</ul>
      <output>{picked}</output>
    </section>
  );
}
`,
  "src/pages/ranks.tsx": `import { Ranks } from "../components/ranks.tsx";
export default function Page() {
  return <main><Ranks films={[{ id: "a", name: "Dune", score: 1 }, { id: "b", name: "Solaris", score: 3 }, { id: "c", name: "Dusk", score: 2 }]} /></main>;
}
`,
  "src/pages/index.tsx": `import { Later, Marks, Tasks } from "../components/tasks.tsx";
export default function Home() {
  return <main><Tasks prefix="> " /><Later /><Marks /></main>;
}
`,
  "src/pages/sides.tsx": `import { Sides } from "../components/tasks.tsx";
export default function Other() {
  return <main><Sides /></main>;
}
`,
};

let site = "";
let server: StaticServer;
let problems: string[] = [];

test.beforeAll(async ({ browserName }, info) => {
  site = `client-lists-${browserName}-${info.workerIndex}`;
  const root = writeSite(site, files);
  const { diagnostics, ok } = await build({ root });
  expect(diagnostics).toEqual([]);
  expect(ok).toBe(true);
  server = await startStaticServer({ root: join(root, "dist"), port: 0, level: 1 });
});

test.afterAll(async () => {
  await server.close();
  removeSite(site);
});

test.beforeEach(async ({ page }) => {
  problems = [];
  page.on("pageerror", (error) => problems.push(error.message));
  await page.goto(server.url);
  for (const id of ["tasks", "later"]) await expect(page.locator(`#${id}`)).toHaveAttribute("data-enhanced", "");
});

test.afterEach(() => expect(problems).toEqual([]));

const press = (page: Page | Locator, name: string | RegExp): Promise<void> => page.getByRole("button", { name, exact: true }).click();
const links = (page: Page): Promise<string[]> => page.locator("#tasks a").allTextContents();
const row = (page: Page, name: string): Locator => page.locator("#tasks li", { hasText: name });
const ends = (page: Page): Promise<string[]> => page.locator("#tasks li").evaluateAll((all) => [all[0], all.at(-1)].map((one) => one?.textContent ?? ""));

test("rows that a function makes from state are in the page and follow it", async ({ page }) => {
  await page.goto(`${server.url}/ranks/`);
  const ranks = page.locator("#ranks");
  await expect(ranks).toHaveAttribute("data-enhanced", "");
  const texts = (): Promise<string[]> => ranks.locator("li").allTextContents();
  expect(await texts()).toEqual(["1. Solaris", "2. Dusk", "3. Dune"]);
  const dune = await ranks.locator("li").last().elementHandle();
  await ranks.getByLabel("Find").fill("Du");
  expect(await texts()).toEqual(["1. Dusk", "2. Dune"]);
  expect(await dune?.evaluate((row) => row.textContent)).toBe("2. Dune");
  await press(ranks, "Raise");
  await press(ranks, "2. Dune");
  await expect(ranks.locator("output")).toHaveText("2. Dune 11");
  await ranks.getByLabel("Find").fill("");
  expect(await texts()).toEqual(["1. Solaris", "2. Dusk", "3. Dune"]);
});

test("rows are added, reversed, refilled and removed between their static siblings", async ({ page }) => {
  expect(await links(page)).toEqual(["> First", "> Second", "> Third"]);
  await press(page, "Reverse");
  expect(await links(page)).toEqual(["> Third", "> Second", "> First"]);
  await expect(row(page, "Third")).toContainText("Pick 0");
  await press(page, "Refill");
  expect(await links(page)).toEqual(["> Third!", "> Second!", "> First!"]);
  await expect(page.locator("#tasks a").first()).toHaveAttribute("href", "/new/c/");
  await press(row(page, "Second!"), "Remove");
  expect(await links(page)).toEqual(["> Third!", "> First!"]);
  expect(await ends(page)).toEqual(["Start", "End"]);
  await press(page, "Clear");
  expect(await links(page)).toEqual([]);
  expect(await ends(page)).toEqual(["Start", "End"]);
  await press(page, "Add");
  expect(await links(page)).toEqual(["> <b>bold</b>"]);
  await expect(page.locator("#tasks a")).toHaveAttribute("href", "#");
});

test("a handler in a row gets the item of its row, whatever its key holds and wherever it stands", async ({ page }) => {
  await press(page, "Reverse");
  await press(row(page, "Second"), /^Pick/);
  await expect(page.locator("#tasks output")).toHaveText('b"] 1');
  await expect(row(page, "Second")).toHaveClass("on");
  await press(page, "Add");
  await press(row(page, "bold"), /^Pick/);
  await expect(page.locator("#tasks output")).toHaveText("d 2");
  await expect(row(page, "bold")).toHaveClass("on");
  await expect(row(page, "Second")).not.toHaveClass("on");
  await press(row(page, "Second"), "Last");
  expect(await links(page)).toEqual(["> Third", "> First", "> <b>bold</b>", "> Second"]);
});

test("a source that is null shows no row, then the rows, in a branch too", async ({ page }) => {
  const [inline, branch] = [page.locator("#later i"), page.locator("#later li")];
  await expect(inline).toHaveCount(0);
  await press(page, "Find");
  expect(await inline.allTextContents()).toEqual(["two", "one"]);
  await expect(branch).toHaveCount(0);
  await press(page, "Open");
  expect(await branch.allTextContents()).toEqual(["one", "two"]);
  await press(page, "Forget");
  await expect(inline).toHaveCount(0);
  await expect(branch).toHaveCount(0);
});

const sides = (page: Page): Locator => page.locator("#sides");
const shown = (page: Page): Promise<string[]> =>
  page.locator("#sides ul > li").evaluateAll((all) => all.map((one) => [...one.children].filter(({ localName }) => localName !== "template").map((child) => child.textContent).join("|")));
const click = (from: Locator): Promise<void> => from.dispatchEvent("click");

test.describe("branches in a row", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(new URL("/sides/", server.url).href);
    await expect(sides(page)).toHaveAttribute("data-enhanced", "");
  });

  test("the sides of a row follow its item and other state", async ({ page }) => {
    expect(await shown(page)).toEqual(["First|one|Finish First", "Second|Undo Second"]);
    await press(sides(page), "Finish First");
    await press(sides(page), "Undo Second");
    expect(await shown(page)).toEqual(["First|one|Undo First", "Second|Finish Second"]);
    await press(sides(page), "All");
    expect(await shown(page)).toEqual(["First|one|Undo First|all", "Second|Finish Second|all"]);
    await press(sides(page), "Reverse");
    await press(sides(page), "All");
    expect(await shown(page)).toEqual(["Second|Finish Second", "First|one|Undo First"]);
  });

  test("a side in a hidden side is right when the outer one appears", async ({ page }) => {
    await press(sides(page), "Pick");
    expect(await shown(page)).toEqual(["First|one|Finish First", "Second|Undo Second"]);
    await press(sides(page), "Note");
    expect(await shown(page)).toEqual(["First|one|Finish First", "Second|two1|Undo Second"]);
    await expect(sides(page).locator("p").last()).toHaveAttribute("title", "two");
  });

  test("a new row shows the sides of its item, and their handlers get that item", async ({ page }) => {
    await press(sides(page), "Add");
    expect((await shown(page))[2]).toBe("Third|three|Undo Third");
    await press(sides(page), "Undo Third");
    expect(await shown(page)).toEqual(["First|one|Finish First", "Second|Undo Second", "Third|three|Finish Third"]);
  });

  test("a pass leaves a side whose condition is the same where it is, with its focus", async ({ page }) => {
    const button = sides(page).getByRole("button", { name: /^Finish First/ });
    await button.evaluate((one) => Object.assign(one, { mine: true }));
    await button.focus();
    const moved = await page.evaluateHandle<string[]>(`(() => {
      const seen = [];
      new MutationObserver((records) => {
        for (const { addedNodes, removedNodes } of records) for (const node of [...addedNodes, ...removedNodes]) if (node.nodeType === 1) seen.push(node.localName);
      }).observe(document.querySelector("#sides"), { childList: true, subtree: true });
      return seen;
    })()`);
    await click(sides(page).getByRole("button", { name: "Refill" }));
    expect(await shown(page)).toEqual(["First!|one|Finish First!", "Second!|Undo Second!"]);
    expect(await moved.jsonValue()).toEqual([]);
    await expect(button).toBeFocused();
    expect(await button.evaluate((one) => "mine" in one)).toBe(true);
    await click(sides(page).getByRole("button", { name: "All" }));
    expect(await moved.jsonValue()).toEqual(["i", "i"]);
    await expect(button).toBeFocused();
  });

  test("a list in a branch gets its rows when the branch opens, and again after it was closed", async ({ page }) => {
    const rows = sides(page).locator("ol > li");
    await expect(rows).toHaveCount(0);
    await press(sides(page), "Open");
    await expect(rows).toHaveText(["Take First", "SecondTake Second"]);
    await press(sides(page), "Finish First");
    await expect(rows).toHaveText(["FirstTake First", "SecondTake Second"]);
    await press(sides(page), "Open");
    await expect(rows).toHaveCount(0);
    await press(sides(page), "Undo Second");
    await press(sides(page), "Add");
    await press(sides(page), "Open");
    await expect(rows).toHaveText(["FirstTake First", "Take Second", "ThirdTake Third"]);
    await press(sides(page), "Take Third");
    expect((await shown(page))[2]).toBe("Third|three2|Undo Third");
  });
});

test("a pass writes what changed, and a control is written each time", async ({ page }) => {
  const marks = page.locator("#marks");
  const press = (name: string): Promise<void> => marks.getByRole("button", { name, exact: true }).click();
  await press("Rename");
  await expect(marks.locator("span")).toHaveText(["one+", "two+"]);
  await expect(marks.locator("b")).toHaveText(["one+", "two+"]);

  await marks.locator("input").first().check();
  await marks.locator("summary").first().click();
  await press("Next");
  await expect(marks.locator("input").first()).toBeChecked();
  await expect(marks.locator("details").first()).toHaveAttribute("open");
  await press("Again");
  await expect(marks.locator("input").first()).not.toBeChecked();
  await expect(marks.locator("details").first()).not.toHaveAttribute("open");
});

test("what a row hides, and a list that a branch hides, catch up with the state they missed", async ({ page }) => {
  const marks = page.locator("#marks");
  const press = (name: string): Promise<void> => marks.getByRole("button", { name, exact: true }).click();
  await press("Next");
  await expect(marks.locator("u")).toHaveText(["one"]);
  await press("Notes");
  await press("Next");
  await press("Rename");
  await expect(marks.locator("i")).toHaveCount(0);
  await press("Notes");
  await expect(marks.locator("i")).toHaveText(["", "two+"]);
  await press("Fold");
  await press("Next");
  await press("Fold");
  await expect(marks.locator("li")).toHaveCount(2);
  expect(await marks.locator("li").evaluateAll((rows) => rows.map((row) => row.title))).toEqual(["picked", "plain"]);
  await expect(marks.locator("b.strong")).toHaveText(["one+"]);
  await expect(marks.locator("i")).toHaveText(["one+", ""]);
});

test("a text that a page translator took apart is still written", async ({ page }) => {
  const marks = page.locator("#marks");
  await marks.locator("span").evaluateAll((spans) => {
    for (const [at, span] of spans.entries()) {
      const font = span.ownerDocument.createElement("font");
      font.textContent = "un";
      span.replaceChildren(...(at === 0 ? [font] : ["de", font]));
    }
  });
  await expect(marks.locator("span")).toHaveText(["un", "deun"]);
  await marks.getByRole("button", { name: "Rename" }).click();
  await expect(marks.locator("span")).toHaveText(["one+", "two+"]);
});
