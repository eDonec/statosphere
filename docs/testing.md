# Testing your components

StatoSphere has two entry points for tests. `statosphere/register` lets Node import your `.tsx` files. `statosphere/test` gives you `render` and `attach`. They work with Node's own test runner, so you need no bundler and no other test library.

## Set up

Install Node's types, so that TypeScript knows `node:test`:

```sh
npm install --save-dev @types/node
```

Add them to `types` in `tsconfig.json`:

```json
"types": ["statosphere", "node"]
```

Add a script to `package.json`:

```json
"test": "node --import statosphere/register --test \"src/**/*.test.tsx\""
```

Run the tests from the folder that holds `stato.config.ts` and `tsconfig.json`. Keep test files out of `src/pages/`, where every file is a page.

## Test the HTML

`render` takes a piece of JSX and gives you what a build would write for it. This tests the `Counter` of [Getting started](getting-started.md#the-first-page), in a file `src/components/counter.test.tsx` beside it:

```tsx
import assert from "node:assert/strict";
import { test } from "node:test";
import { render } from "statosphere/test";
import { Counter } from "./counter";

test("the counter starts where it is told to", async () => {
  const { html, live, captures } = await render(<Counter start={5} />);

  assert.match(html, /<output[^>]*>5<\/output>/);
  assert.deepEqual(live, ["Counter"]);
  assert.deepEqual(captures, [{ component: "Counter", values: [5] }]);
});
```

| Field      | Holds |
| ---------- | ----- |
| `html`     | The HTML, with the ids and markers of a build. What a component puts in `<Head>` is not in it |
| `live`     | The names of the live components, each once, sorted. An empty list means that no component ships a script. A [behaviour](reference/runes.md#behaviours) given with `use` is not a component and is not listed |
| `captures` | For each live instance that sends values to the browser, its component and those values |

`live` and `captures` are worth a test of their own. They fail when a component that was static starts to ship a script, or when a whole record goes into the page where one field was meant to.

If a build would stop at an error, `render` rejects with the same message. An error in a file you import fails the test file when it is loaded.

## Test what happens in the browser

`attach` runs the script of a component on an element. It needs a DOM, which you choose. This example uses `happy-dom`:

```sh
npm install --save-dev @happy-dom/global-registrator
```

```tsx
import assert from "node:assert/strict";
import { test } from "node:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { attach, render } from "statosphere/test";
import { Counter } from "./counter";

GlobalRegistrator.register();

test("the counter counts", async () => {
  const { html } = await render(<Counter start={5} />);
  document.body.innerHTML = html;
  const root = document.body.firstElementChild!;

  await attach(root, Counter);
  root.querySelector("button")!.click();

  assert.equal(root.querySelector("output")!.textContent, "6");
});
```

The script is the one a build ships. A few things follow from that:

- The element has to be the root of the component. `attach` says so if it is not.
- `attach` starts one component. If its root holds other live components, attach each of them.
- It starts at once, whatever `load` says, and does not set `data-enhanced`. A page does both.
- The browser's copy of a store is not the copy your test imports. Look at the page to see what changed.

## Test in a real browser

Layout, focus, stylesheets and the way a page starts its scripts need a real browser. Build the site, run `stato preview`, and point a tool such as Playwright at it. You need neither `render` nor `attach` for that.

## With Vitest

Vitest loads modules through Vite unless you tell it not to. Tell it, and give Node the hook, in `vitest.config.ts`:

```ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.tsx"],
    execArgv: ["--import", "statosphere/register"],
    experimental: { viteModuleRunner: false },
  },
});
```

This is tried with Vitest 4.1.12, whose option is experimental. `render`, `attach` with `// @vitest-environment happy-dom`, `vi.fn`, `vi.mock` with or without a factory, and inline snapshots work, in processes and in threads. Vite no longer touches your code, so this does not work:

- What Vite adds: `import.meta.env`, `import.meta.glob`, `define`, aliases and the plugins of a Vite config. The hook compiles your files as `stato build` does.
- `vi.spyOn` on an export of a module, and `vi.resetModules`. Use `vi.mock`.
- The place of a failed `expect` in a `.test.tsx` file may be shown a few lines away from where it is.
- Coverage of `.tsx` files (`--coverage`) fails to read them.

## Limits

- The hook compiles each file by itself. A type that a file passes on needs the word `type`, as in `export { type Shape, area } from "./shape"`, although a build does without it. With `"isolatedModules": true` in `tsconfig.json`, `stato check` finds the places.
- The hook works where Node loads the modules itself: `node --test` and other runners that leave loading to Node. A runner with a loader of its own, such as Jest, does not use it. Vitest can be told to leave loading to Node: see [With Vitest](#with-vitest).
- A component can be live only because a parent passes it state. In a test it is live if a component your test file reaches does so.
