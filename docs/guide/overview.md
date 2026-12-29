# StatoSphere in one page

What it is, the rules that differ from other JSX frameworks, and which topic to read for what.

StatoSphere compiles JSX and TypeScript into plain HTML at build time, plus one small script for each component that needs one. There is no runtime, no virtual DOM and no server.

```tsx src/components/counter.tsx
export function Counter({ start }: { start: number }) {
  let count = $state(start);
  const double = $derived(count * 2);

  return (
    <p class="counter">
      <button type="button" onClick={() => (count += 1)}>Add</button>
      <output>{double}</output>
    </p>
  );
}
```

```tsx src/pages/index.tsx
import { Head } from "statosphere";
import { Counter } from "../components/counter";

export default function Home() {
  return (
    <main>
      <Head>
        <title>Home</title>
      </Head>
      <Counter start={2} />
    </main>
  );
}
```

```tsx src/pages/_layout.tsx
import type { LayoutProps } from "statosphere";

export default function Root({ children }: LayoutProps) {
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      <body>{children}</body>
    </html>
  );
}
```

## Rules to know first

- A component body runs once, at build time. In the browser only handlers, effects and the parts of the JSX that read state run.
- State is a variable: `let n = $state(0)`, then `n += 1`. There is no setter. Replace arrays and objects, never change them in place.
- A value made from state is written `const x = $derived(…)`. A plain `const` that reads state of the component is an error.
- Runes such as `$state` are globals. Do not import them.
- Attributes have their HTML names: `class`, `for`, `tabindex`. Handlers are camel case: `onClick`, `onInput`.
- A component with state, a handler or an effect is live. It returns exactly one element, one component or one context provider, or chooses between them by what the build knows, and is declared at the top level of its module.
- Nothing is hydrated. A component that needs no script ships none.
- An error has a code and a fix. `npx statosphere guide SS1102` explains one. The compiler refuses what it cannot compile well: use the form it suggests, not a cast or hand-written DOM code.

## Work loop

This guide and the types are all of the public interface. Do not read `node_modules/statosphere/dist`: it is the compiler, it changes with every version, and what a site may rely on is here. `npx statosphere guide errors` lists every error. One whose fix does not help is a fault of StatoSphere: write that part in another way that the topic shows. Read the topics your site needs before you start, and the page of an error when you get that error, not ahead. Write many files, then check once: every error comes in one run.

```sh
npx statosphere check
npx statosphere build
npx statosphere look
```

`check` reports type errors and compiler errors in every module, all at once. `build` also finds what only rendering shows, such as broken links. `look` opens every built page in a browser and reports what goes wrong there: errors, blocked requests, components that did not start. `look /films/` also takes a picture, and `look visits.ts` runs functions of yours that click, type and check: `browser`. `npx statosphere explain Counter` prints what a component compiles to.

## Before you write it yourself

StatoSphere has a feature for each of these. Read its topic before you write your own version, because the version of the framework is smaller, works without script where it can and is checked by the compiler.

- Loading a script late, on hover, when it is near the screen or on wide windows only: `effects`
- State that lasts between visits, is the same in all tabs, has an older format to convert, or colours the page before the first paint: `shared`
- Several components that work on one form or panel: `shared`
- Components whose parts a page puts together or controls, such as a dialog or tabs: `components`
- An element that the user gives and your component adds to, `render={<a href="/x" />}`: `slot`
- Types of props, of children and of the attributes that go on to an element, and `[data-x]` in CSS: `types`
- Values for a whole page, such as its language: `shared`
- A request with loading, errors and refresh: `data`
- Search, sorting and pages of a list that is complete without script: `lists`
- Code for an element that needs no component, and widgets of others: `effects`
- An event that a widget or your own code dispatches, handled in JSX like `onClick`: `events`
- A width, a position or a colour that follows state: `styles`
- Many pages from one file, feeds, a sitemap, JSON files, redirects, fetching pages ahead: `pages`
- A policy for what the page may load, files for the host, a limit on script size: `hosting`
- Pages that a program writes from stored content, components for several sites: `library`
- A page that shows blocks as they are edited: `editor`
- Tests of a component's HTML, its script and what it ships: `testing`
- Clicking and typing on the built pages in a real browser, two tabs, pictures: `browser`
