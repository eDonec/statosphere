# Testing

Test the HTML and the script of a component, and the pages of the built site.

`npm test` takes seconds and needs no browser, so test handlers, state, stores and pages here. What only a browser shows, `npx statosphere look` reports. StatoSphere tests its output in Chromium, Firefox and WebKit itself, so a site needs no tests in three browsers.

`npx create-stato-site` sets this up. By hand: install `@types/node` and `jsdom`, add `"node"` to `types` in `tsconfig.json`, and add this script:

```json
{
  "scripts": {
    "test": "stato build && node --import statosphere/register --test \"src/**/*.test.tsx\""
  }
}
```

Test files end in `.test.tsx` and stay out of `src/pages/`.

## HTML

`render` gives what a build writes for a piece of JSX.

```tsx src/components/counter.tsx
export function Counter({ start }: { start: number }) {
  let count = $state(start);
  return (
    <button type="button" onClick={() => (count += 1)}>{count}</button>
  );
}
```

`src/components/counter.test.tsx`:

```text
import assert from "node:assert/strict";
import { test } from "node:test";
import { attach, render } from "statosphere/test";
import { show } from "../test/dom";
import { Counter } from "./counter";

test("the counter starts with its first value", async () => {
  const { html, live, captures } = await render(<Counter start={5} />);

  assert.match(html, />5</);
  assert.deepEqual(live, ["Counter"]);
  assert.deepEqual(captures, [{ component: "Counter", values: [5] }]);
});

test("the counter counts", async () => {
  const { html } = await render(<Counter start={5} />);
  const root = show(html);
  await attach(root, Counter);
  root.click();
  assert.equal(root.textContent, "6");
});
```

- `live` names the components that ship a script. `[]` proves that a component ships none.
- `captures` holds the data the page carries for the browser.
- `render` rejects with the message of the build when the build would stop.

## Script

`attach(element, Component)` starts the script of one component on its element. It needs a DOM. `src/test/dom.ts` of the starters makes one with jsdom:

```text
import { JSDOM } from "jsdom";

const { window } = new JSDOM("", { url: "https://example.com/" });
Object.assign(globalThis, {
  window,
  document: window.document,
  localStorage: window.localStorage,
  Element: window.Element,
  Event: window.Event,
  addEventListener: window.addEventListener.bind(window),
});

export function show(html: string): HTMLElement {
  document.body.innerHTML = html;
  return document.body.firstElementChild as HTMLElement;
}
```

- A browser global that your component uses and jsdom does not put on `globalThis` is added to that list: `sessionStorage`, `CustomEvent`, `matchMedia`.
- `element` is the root of the component. If other live components stand inside, attach each, the outer one first.
- To type into a field, set `input.value` and dispatch `new Event("input", { bubbles: true })`.
- A component that is live only because a parent gives it state or a handler is tested through that parent.
- The page has its own copy of a store. Check what the page shows, or `localStorage`, not the store your test imports. Set `localStorage` before `attach` to test a stored value: `JSON.stringify([version, { field: value }])`.
- `attach` does not wait for `load`, and does not set `data-enhanced`.
- After an `async` handler, wait before you check: `await new Promise((done) => setTimeout(done))`.
- jsdom has no `showModal`, layout or media. Test the rest of such a component here, and open its page with `look`.

## Pages

The starters test the built files too. `src/test/built-site.ts` reads them:

```ts src/test/built-site.ts
import { readFileSync } from "node:fs";

export const readPage = (path: string): string => readFileSync(new URL(`../../dist/${path}`, import.meta.url), "utf8");
```

Check that a page has its text, that a page without live components has no `<script`, and that the pages you expect are there.

## In a browser

```sh
npx statosphere build
npx statosphere look
npx statosphere look /en/ /en/films/ --width 390
```

`look` opens built pages in the Chrome, Edge or Chromium of the computer, scrolls through each and ends by itself. Without a path it opens every page. With paths it also takes a picture of each page and prints where it is.

It reports errors and `console.error`, requests that failed or that the policy blocked, components that did not start, and a page wider than the window, with the element that sticks out. `ok` means none of these. A component that waits for a hover, a click or another window size is named after `waiting for the visitor`.

- It exits with 1 when a page has a problem. `--report json` prints the same as JSON.
- After `build --sourcemap` an error names the line in your source. Build again without it before you publish.
- It finds the browser by itself. `STATO_BROWSER=<path>` is only for when it says that there is none.
- It does not click or type: `attach` tests that.

## Limits

- A type that a module passes on needs the word `type`: `export { type Shape, area } from "./shape"`.
- Vitest works with `execArgv: ["--import", "statosphere/register"]` and `experimental: { viteModuleRunner: false }` in its `test` options. Jest does not.
