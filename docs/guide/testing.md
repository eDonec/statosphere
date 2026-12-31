# Testing

Test the HTML and the script of a component, and the pages of the built site.

`npm test` takes seconds and needs no browser, so test handlers, state, stores and pages here. What only a browser shows, such as focus, layout, dialogs and two tabs, belongs in a visit: `npx statosphere guide browser`. StatoSphere tests its output in Chromium, Firefox and WebKit itself, so a site needs no tests in three browsers.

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
- `captures` holds the data the page carries for the browser. A value that may be `undefined` is in an array of its own: `[]`, or `[value]`.
- `render` rejects with the message of the build where the component would stop it. Only the build finds what needs its pages: the document, links, budgets, and a value at the top of a module that another place changed (`SS2022`).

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
  InputEvent: window.InputEvent,
  reportError: console.error,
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
- jsdom has no `showModal`, layout or media. Test the rest of such a component here, and that part in a visit.

## Pages

The starters test the built files too. `src/test/built-site.ts` reads them:

```ts src/test/built-site.ts
import { readFileSync } from "node:fs";

export const readPage = (path: string): string => readFileSync(new URL(`../../dist/${path}`, import.meta.url), "utf8");
```

Check that a page has its text, that a page without live components has no `<script`, and that the pages you expect are there.

## Limits

- A type that a module passes on needs the word `type`: `export { type Shape, area } from "./shape"`.
- Vitest works with `execArgv: ["--import", "statosphere/register"]` and `experimental: { viteModuleRunner: false }` in its `test` options. Jest does not.
