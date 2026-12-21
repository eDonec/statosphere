# Tailwind CSS

StatoSphere has no built-in Tailwind integration. Tailwind v4 works as an esbuild plugin that you give in `esbuildPlugins`, in `stato build` and in `stato dev` alike.

This recipe was run with `tailwindcss` 4.3.5, `@tailwindcss/postcss` 4.3.5 and `postcss` 8.5.35 on 2026-12-21.

## Set it up

```sh
npm install --save-dev tailwindcss @tailwindcss/postcss postcss
```

`stato.config.ts`:

```ts
import { readFile } from "node:fs/promises";
import { dirname } from "node:path";
import tailwind from "@tailwindcss/postcss";
import type { Plugin } from "esbuild";
import postcss from "postcss";
import { defineConfig } from "statosphere";

const tailwindCss: Plugin = {
  name: "tailwind",
  setup(build) {
    const base = build.initialOptions.absWorkingDir ?? process.cwd();
    const processor = postcss([tailwind({ base, optimize: false })]);
    build.onLoad({ filter: /\.css$/ }, async ({ path }) => {
      const source = await readFile(path, "utf8");
      if (!/@import\s+["']tailwindcss|@reference|@apply/.test(source)) return undefined;
      const { css } = await processor.process(source, { from: path });
      return { contents: css, loader: "css", resolveDir: dirname(path) };
    });
  },
};

export default defineConfig({
  site: "https://example.com",
  esbuildPlugins: [tailwindCss],
});
```

`src/site.css`, imported once, by the root layout `src/pages/_layout.tsx`:

```css
@import "tailwindcss" source("./");

@theme {
  --color-brand: #123456;
}
```

`source("./")` makes Tailwind look for class names in `src/` only. Without it Tailwind scans the whole project folder except what `.gitignore` lists, so an output folder that is not ignored would feed old class names back into the stylesheet.

## Component CSS files

A CSS file that a component imports is built on its own. If it uses `@apply` or a theme value, point it at the main stylesheet with `@reference`, which makes the theme known without repeating any CSS:

```css
@reference "../site.css";

.card {
  @apply rounded-lg bg-brand;
}
```

## What to expect

- **The utilities are one site-wide stylesheet, even with `css: "split"`.** Tailwind writes every utility class any file uses into `site.css`, and every page links that file because the root layout imports it. Only the CSS files of components are split per page.
- Tailwind reads files as plain text, so a class name must appear whole. `"text-" + colour` is not found.
- In dev, a new class and its rule reach the page together, without a reload. An error from Tailwind is shown over the page until it is fixed.
- If you widen `source()` to files that no module imports, such as Markdown, an edit to such a file reloads the page in dev but does not rebuild the CSS. The next edit to a module, or a restart, brings the stylesheet up to date.

Tailwind's own documentation covers [source detection](https://tailwindcss.com/docs/detecting-classes-in-source-files) and [`@reference`](https://tailwindcss.com/docs/functions-and-directives).
