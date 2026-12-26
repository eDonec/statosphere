# Libraries

A site built with `stato build` knows its pages before it starts. Some programs do not: a site builder, a shop or a content system keeps pages as data and writes one whenever somebody publishes. For those, build the components once, as a library, and let the program render a page with one call. No compiler runs in the program.

This page builds a library with two blocks and a program that renders a page of them.

## The library

A library is a package with a config, a `tsconfig.json` and components. It has no `src/pages/`.

**`package.json`**

```json
{
  "name": "my-blocks",
  "private": true,
  "type": "module",
  "exports": {
    ".": { "types": "./src/index.ts", "default": "./dist/index.js" },
    "./stato-library.json": "./dist/stato-library.json"
  }
}
```

Install `statosphere` in it with `npm install statosphere`. The program needs it too when it runs. `types` points at the source, because the build writes no type declarations.

**`stato.config.ts`**

```ts
import { defineConfig } from "statosphere";

export default defineConfig({
  library: { entries: { index: "src/index.ts" } },
});
```

**`tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "es2023",
    "lib": ["es2023", "dom", "dom.iterable"],
    "module": "esnext",
    "moduleResolution": "bundler",
    "jsx": "preserve",
    "jsxImportSource": "statosphere",
    "types": ["statosphere"],
    "strict": true,
    "noEmit": true
  },
  "include": ["src"]
}
```

**`src/index.ts`**

```ts
export { type Block, Page } from "./page";
```

The page picks each block by name from a map, so the data decides what stands on it. `Page` writes the whole document, as a root layout does.

**`src/page.tsx`**

```tsx
import { Head } from "statosphere";
import { Counter } from "./counter";
import "./page.css";
import { Text } from "./text";

const blocks = { Counter, Text };

export interface Block {
  type: keyof typeof blocks;
  props: Record<string, unknown>;
}

const show = ({ type, props }: Block) => {
  const Tag = blocks[type] as (props: Record<string, unknown>) => JSX.Element;
  return <Tag {...props} />;
};

export function Page({ title, content }: { title: string; content: readonly Block[] }) {
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
      </head>
      <body>
        <Head>
          <title>{title}</title>
        </Head>
        <main>{content.map(show)}</main>
      </body>
    </html>
  );
}
```

**`src/page.css`**

```css
main {
  max-width: 40rem;
  margin: auto;
}
```

**`src/text.tsx`**

```tsx
export const Text = ({ text }: { text: string }) => <p>{text}</p>;
```

**`src/counter.tsx`**

```tsx
export function Counter({ start }: { start: number }) {
  let count = $state(start);
  return (
    <button type="button" onClick={() => (count += 1)}>
      Clicked {count} times
    </button>
  );
}
```

`npx statosphere build` writes `dist`:

```text
dist/_stato/counter-HASH.js
dist/_stato/page-HASH.css
dist/index.js
dist/stato-library.json
```

| Path | Holds |
| ---- | ----- |
| `index.js` | The components, compiled for the program that renders them. One file for each entry |
| `chunks/` | What two entries share, when there are two |
| `_stato/` | What browsers load: scripts, stylesheets and imported files |
| `stato-library.json` | Which component needs which of those files |

While you work on both, run `npx statosphere build --watch` beside the program.

## The program

**`publish.js`**

```js
import { copyFile, mkdir, writeFile } from "node:fs/promises";
import { Page } from "my-blocks";
import library from "my-blocks/stato-library.json" with { type: "json" };
import { renderPage } from "statosphere/library";

const props = {
  title: "Hello",
  content: [
    { type: "Text", props: { text: "Written by a program." } },
    { type: "Counter", props: { start: 3 } },
  ],
};

const { html, files } = await renderPage(library, Page, props, { assets: "/blocks/" });

await mkdir("out/blocks", { recursive: true });
await writeFile("out/index.html", html);
for (const file of files) await copyFile(`dist/_stato/${file}`, `out/blocks/${file}`);
```

`node publish.js` writes a page that works on any host. A page whose blocks have no script gets no `<script>`.

| Option | Meaning |
| ------ | ------- |
| `assets` | The URL of the folder with the library's files: a path that starts with `/`, or an address on another host |
| `csp` | Directives of a [content security policy](reference/config.md#csp) to write into the page. `{}` writes the default policy. Without `csp` there is none |

| Result | Holds |
| ------ | ----- |
| `html` | The page |
| `files` | The files this page needs, named by their path in `dist/_stato`. Serve these, or the whole folder. Their names change with their content, so a browser may keep them for ever |
| `warnings` | What a build would warn about, each with `code` and `message` |
| `policy` | `scripts` and `styles`: the hashes of the page's inline code, for a policy you send as a header |

What to know:

- **Links are yours.** The library does not know your pages, so it neither checks nor changes a link. An address that could run script is still removed.
- **An error stops one page.** `renderPage` rejects, and `code` holds the code of the [diagnostic](reference/diagnostics.md) if it has one. Other pages go on.
- **Props are trusted to have the right types.** They come from your data, so check it before you render. Text is always escaped.
- **Files on another host.** Browsers load scripts of another origin only if it sends `Access-Control-Allow-Origin`. The default policy of `csp` allows the origin of `assets`; a directive you write yourself has to name it.
- **An imported asset has no address yet.** While a page renders, `import logo from "./logo.svg"` gives a placeholder that `renderPage` replaces. Write it into the page or pass it on; do not take it apart, as `new URL(logo)` would.
- **One library for each page.** All components of a page come from the library whose manifest you pass.
- **One version.** Build the library with the version of `statosphere` the program uses.
- **Keep old files.** A page published last month names the files of that build. Keep them until you publish the page again.

## Helper functions

`show` above is not a component: it is a function that returns JSX, and it may use components. Its expressions are evaluated when it is called, and the components in it are rendered in their place in the page. State, handlers and `ref` belong in a component.

## Stylesheets

A stylesheet reaches a page with the component file that imports it. One that only `src/index.ts` imports would reach none, and the build says so. For one stylesheet on every page set `css: "site"`.
