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
- A value made from state is written `const x = $derived(…)`. A plain `const` that reads state is an error.
- Runes such as `$state` are globals. Do not import them.
- Attributes have their HTML names: `class`, `for`, `tabindex`. Handlers are camel case: `onClick`, `onInput`.
- A component with state, a handler or an effect is live. It returns exactly one element or one component, from one `return`, and is declared at the top level of its module.
- Nothing is hydrated. A component that needs no script ships none.
- An error has a code and a fix. `npx statosphere guide SS1102` explains one. The compiler refuses what it cannot compile well: use the form it suggests, not a cast or hand-written DOM code.

## Work loop

```sh
npx statosphere check
npx statosphere build
npx statosphere preview
```

`check` reports type errors and compiler errors in every module, all at once. `build` also finds what only rendering shows, such as broken links. `npx statosphere explain Counter` prints what a component compiles to.

## Which topic for what

| You need | Topic |
| --- | --- |
| To translate a habit from React | `react` |
| State, derived values, conditions, forms, props that follow state | `state` |
| Handlers, handlers given to a child, custom events | `events` |
| Lists that filter, sort, grow or shrink | `lists` |
| Effects, timers, observers, refs, when a script loads, third-party widgets | `effects` |
| Data at build time and in the browser | `data` |
| State shared by components, kept between visits, or across tabs | `shared` |
| Routes, pages from data, layouts, head tags, links, 404, feeds, languages | `pages` |
| CSS, images, fonts, Tailwind | `styles` |
| Every option of `stato.config.ts` | `config` |
| Upload, redirects, security policy, size report and budgets | `hosting` |
| Tests of components and pages | `testing` |
| A program that renders pages from stored content, an editor, a shared package of components | `library` |
| All error codes | `errors` |
