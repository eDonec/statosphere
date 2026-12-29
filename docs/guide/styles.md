# Styles and assets

CSS files, images, fonts, public files and Tailwind.

## CSS

A module imports the CSS it needs. The build links it on the pages where a component of that module stands.

```css src/pages/site.css
@layer base, components;

@layer base {
  [hidden] { display: none !important; }
  body { font-family: system-ui, sans-serif; }
}
```

```css src/components/badge.css
@layer components {
  .badge { border-radius: 1rem; }
  .badge.is-new { background: gold; }
}
```

```tsx src/components/badge.tsx
import "./badge.css";

export const Badge = ({ text, fresh = false }: { text: string; fresh?: boolean }) => (
  <span class={["badge", fresh && "is-new"]}>{text}</span>
);
```

```tsx src/pages/_layout.tsx
import type { LayoutProps } from "statosphere";
import "./site.css";

export default function Root({ children }: LayoutProps) {
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
      </head>
      <body>{children}</body>
    </html>
  );
}
```

```tsx src/pages/index.tsx
import { Badge } from "../components/badge";

export default () => <Badge text="New" fresh />;
```

- Import what every page needs in the root layout.
- Class names are global: nothing is scoped. Name them after the component, or use `@scope`. There are no CSS modules and no CSS in JS.
- The CSS of the layouts comes before that of components. Use `@layer` where the order matters.
- `@import` and `url()` work, and nesting is plain CSS.
- `css: "site"` in the config makes one stylesheet for all pages.
- With script on, `[data-enhanced]` is on every live element that has started.
- The stylesheets of a page arrive before its components start, so an effect may measure an element. That holds for one you link in the layout or in `<Head>` too, but not for an `@import` in a `<style>`. There are two exceptions: with `entry: "file"` Safari may start them first, and with `scripts: "inline"` no browser waits for one linked in the layout.
- A list or a condition of a live component may keep a `<template>` beside its elements or in place of them, also while the condition is off. `:first-child`, `:last-child`, `:only-child`, `:nth-child()`, `:empty` and `+` see it, and so do prose styles such as `> :first-child` and `h1 + *`. Among elements of one tag use `:last-of-type`. Among several use `:nth-last-child(1 of :where(:not(template, script)))`, which weighs as much as `:last-child`. In Tailwind, `space-y-*` and `divide-y-*` ask for `:last-child` too, and `gap-*` does not.
- A text that follows state gets a `<span>` around it where anything stands beside it, as in `<p>Clicked {n} times</p>`. Selectors such as `p > span` and `:first-child` see it, and it is an item of a flex box. `guide state` says when, and how to avoid it.

## Values that follow state

Set a custom property and let the CSS use it:

```tsx
export function Progress() {
  let done = $state(0);
  return (
    <button type="button" class="progress" style={{ "--done": `${done}%` }} onClick={() => (done = Math.min(100, done + 10))}>
      {done} %
    </button>
  );
}
```

- Of two entries that set the same side, the later one wins, on the page and after each change: write `margin` before `"margin-top"`. An entry that is `undefined` or `""` sets nothing.
- Keep `!important` out of a value that follows state, and write it in the CSS. A script sets it only on entries that share a side.

## Images, fonts and other files

- `import poster from "./poster.jpg"` gives the address of the file, with a hash in its name. Use it in `<img src={poster} alt="…" width="640" height="360" />` or in client code.
- A file of an installed package works the same: `import sans from "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2"`.
- From CSS, write `url("./font.woff2")`.
- A file whose name must stay, such as `robots.txt` or `favicon.svg`, goes in `public/` and is addressed as `/favicon.svg`.
- An SVG may also be written as JSX, with its own attribute names: `viewBox`, `stroke-width`.
- Images are not resized or converted.

## Tailwind

`npx create-stato-site my-site --style tailwind` sets up Tailwind CSS 4. In an existing site it is a plugin in `esbuildPlugins` of `stato.config.ts` that runs `@tailwindcss/postcss` on CSS files.

- `src/styles.css`, imported by the root layout, holds `@import "tailwindcss" source("./");` and `@theme`.
- Write whole class names. `"text-" + colour` is not found. Pick from a map of whole names.
- A CSS file of a component that uses `@apply` starts with `@reference "../styles.css";`.

Other preprocessors work the same way: an esbuild plugin with an `onLoad` for the file ending.
