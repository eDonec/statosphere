# In a browser

`stato look` opens built pages and reports what goes wrong, and runs visits: clicks, keys and forms you write as functions.

Use it for every behaviour that only a browser shows: layout, focus, dialogs, storage, two tabs, late scripts, a page without script. You need no other browser library.

It drives the Chrome, Chromium or Edge that `STATO_BROWSER` names, or else the one that is installed. Do not search for one: run `npx statosphere look /` after the first build, and it says so when there is none.

## Look at pages

```sh
npx statosphere build
npx statosphere look
npx statosphere look /en/ /en/films/ --width 390
```

Each page is opened, scrolled through and closed. Without a path every page is. With paths you also get a picture of each, and its file is printed.

It reports errors and `console.error`, requests that failed or that the policy blocked, components that did not start, and a page wider than the window, with the element that sticks out. `ok` means none of these. A component that waits for a hover, a click or another window size is named after `waiting for the visitor`.

## Visits

```ts visits.ts
import assert from "node:assert/strict";
import type { Visitor } from "statosphere";

export async function basket({ open, answer }: Visitor) {
  await answer("https://api.example.com/", { status: 503 });
  const page = await open("/films/", { width: 390, storage: { basket: JSON.stringify([1, { items: [] }]) } });

  await page.fill("Search", "alien");
  await page.click("Add Alien to basket");
  assert.equal(await page.text("#count"), "1");

  await page.click({ name: "Basket", role: "button" });
  assert.equal(await page.run(() => document.activeElement?.id), "close");
  await page.press("Escape");
  await page.picture("closed");

  const other = await open("/basket/");
  assert.match(await other.text(), /Alien/);
}

export async function withoutScript({ open }: Visitor) {
  const page = await open("/films/", { script: false });
  await page.click("Next page");
  assert.equal(await page.run(() => location.pathname), "/films/2/");
}
```

```sh
npx statosphere look visits.ts
npx statosphere look visits.ts basket
```

Each exported function is one visit and starts with nothing stored. A visit fails when it throws and when one of its pages has a problem of the kinds above. Keep the file outside `src/`. It needs `@types/node` for `node:assert`.

| Call | Does |
| --- | --- |
| `open(path, options)` | Opens a page. A second one is a second tab with the same storage. Options: `width`, `script: false`, `dark: true`, `storage`, `session` |
| `answer(url, { status, body, type })` | Answers every request that starts with `url`, also of another origin. Call it before `open`. `status: 0` is a broken network. A `body` that is no text is sent as JSON |
| `click`, `hover`, `focus` | With a target. Real mouse events, after a scroll to it |
| `fill(target, value)` | Replaces a text, chooses an option by value or text, sets a date, a range or a colour. A checkbox is clicked |
| `press(key)`, `type(text)` | `"Tab"`, `"Shift+Tab"`, `"ArrowDown"`, `"Control+Enter"`, `"a"`. Both go to what has the focus |
| `text(css?)` | The visible text of an element or of the page. `""` when it is hidden |
| `run(fn, ...args)` | Runs a function in the page and gives its result |
| `until(fn, ...args)` | Repeats a function until it gives a true value, for up to 5 seconds |
| `go(path)`, `reload()`, `back()` | Move the page |
| `scripts()` | The script files requested so far: compare before and after a click to see what loads late |
| `picture(name?)` | A picture of the whole page. Gives its path |

- A target is the whole accessible name, such as the text of a button or the label of a field: `"Search"`. `{ name, role }` narrows it. `{ css: ".card a" }` finds what has no name. When none or several match, the error lists what there is.
- Write `await` before every call. Each waits for its target, and then until the page shows the result, so you need no pause. For what a timer does later, use `until`.
- The function of `run` and `until` sees nothing of your file. Pass values: `page.run((id) => document.getElementById(id)?.scrollTop, "list")`. It returns JSON, not an element.
- `alert` and `confirm` are answered with OK. For Cancel, first `run(() => { window.confirm = () => false; })`.
- A failed request that you did not `answer` is a problem, and so is a `console.error` of your own code.

## Both

- The command exits with 1 when something has a problem. `--report json` prints the same as JSON.
- After `build --sourcemap` an error names the line in your source. Build again without it before you publish.
