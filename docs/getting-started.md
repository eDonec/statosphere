# Getting started

StatoSphere turns JSX and TypeScript into plain HTML files. A component that reacts to the visitor also gets one small script. A page with no such component gets no script at all. The result is a folder of files that any web host can serve.

This page sets up a project and builds one page. The [tutorial](tutorial.md) then builds a whole site and uploads it, and it can be followed on its own.

## What you need

- Node 22.18 or later. Check with `node --version`.
- An editor that understands TypeScript.

You write TypeScript, but you do not have to know it well: most of it is JavaScript.

## Install

StatoSphere is not on npm yet. Once it is, the install will be `npm install statosphere`. Until then, `npm install statosphere` fails with a 404, and you make the package yourself from a copy of its repository. You need access to that repository.

In the checkout of the repository, run:

```sh
npm ci
npm run build
npm pack
```

`npm pack` writes `statosphere-0.0.0.tgz`. Then, in the folder of your own project, install that file. Use the path where it is on your computer:

```sh
npm install ../statosphere/statosphere-0.0.0.tgz
```

`package.json` then points at the file, so keep the file where it is. To update, make a new file from a newer checkout and install it again.

Newer versions of npm may print a warning that the install script of `esbuild` was not run. StatoSphere works without it.

Do not run `npx stato`. An unrelated package on npm has that name. Outside package scripts, use `npx statosphere`, which is the same program.

## The files of a project

```text
package.json
tsconfig.json
stato.config.ts
public/            copied to the output as it is
src/
  pages/           each file is a page
    _layout.tsx    the document around every page
    index.tsx
```

Only `src/pages/` and `public/` have a meaning. Put everything else where you like, for example components in `src/components/`.

**`package.json`**

```json
{
  "name": "my-site",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "stato dev",
    "check": "stato check",
    "build": "stato build",
    "preview": "stato preview"
  }
}
```

`npm install` adds the dependency on `statosphere` to it.

**`tsconfig.json`**

```json
{
  "compilerOptions": {
    "jsx": "preserve",
    "jsxImportSource": "statosphere",
    "types": ["statosphere"],
    "module": "esnext",
    "moduleResolution": "bundler",
    "strict": true
  }
}
```

`types` makes your editor know the runes, such as `$state`, and the HTML elements. `strict` is required, because the compiler reads your types to decide what a page has to hold. If your pages use Node modules such as `node:fs/promises`, run `npm install --save-dev @types/node` and add `"node"` to `types`.

**`stato.config.ts`**

```ts
import { defineConfig } from "statosphere";

export default defineConfig({
  site: "https://example.com",
});
```

`site` is the address your site will have. Every other option has a default. The [config reference](reference/config.md) lists them.

## The first page

A root layout writes the whole document. The build adds stylesheets and other tags to its `<head>`.

**`src/pages/_layout.tsx`**

```tsx
import type { LayoutProps } from "statosphere";

export default function RootLayout({ children }: LayoutProps) {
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

A page exports a component as its default export.

**`src/pages/index.tsx`**

```tsx
import { Head } from "statosphere";
import { Counter } from "../components/counter";

export default function Home() {
  return (
    <main>
      <Head>
        <title>My site</title>
      </Head>
      <h1>Hello</h1>
      <Counter start={5} />
    </main>
  );
}
```

And this is a component that reacts to the visitor:

**`src/components/counter.tsx`**

```tsx
export function Counter({ start }: { start: number }) {
  let count = $state(start);

  return (
    <p>
      <button type="button" onClick={() => (count += 1)}>Add one</button> <output>{count}</output>
    </p>
  );
}
```

`$state` needs no import. It is a word of the compiler and does not exist in the browser.

## Develop

```sh
npm run dev
```

Open `http://localhost:5173`. When you save a file, the open page follows. An error in your code is shown over the page and in the terminal.

Two endings for any address in development help you look at a page:

- `?nojs` shows the page without scripts.
- `?explain` labels each component that has a script with its size and the data it put in the page.

The development server does not report type errors. Your editor does, and so does `npm run check`, which also runs the compiler's own checks and writes nothing.

## Build

```sh
npm run build
```

```text
index.html  829 B HTML  391 B script (284 B gzip)
  chunks    _stato/counter-RYQAJH2T.js
  captures  Counter 3 B: start
budgets, largest with gzip: component 174 of 2048 B (Counter), pageJs 284 of 15360 B (/), pageHtml 533 of 153600 B (/), captures 23 of 20480 B (/)
```

The numbers are bytes. `chunks` names the script files the page uses. `captures` is the data the build put into the page for them. An error stops the build and leaves the old `dist` as it was.

`dist` now holds:

| Path | What it is |
| ---- | ---------- |
| `index.html` | The page, complete, with `5` in the `<output>` |
| `_stato/` | Scripts, stylesheets and imported images. Each name holds a hash of the content, so a browser may keep them for good |
| `stato-manifest.json` | A description of the files for tools that upload. Do not upload it |

A page `about.tsx` becomes `about/index.html`, and the files of `public/` are copied beside the pages.

## Preview

```sh
npm run preview
```

This serves `dist` at `http://localhost:4173`, as a simple web host would. Use it to check what you are about to upload.

## Next

- [Tutorial](tutorial.md): a site of several pages, from an empty folder to a web host.
- [Concepts](concepts.md): what runs at build time and what runs in the browser.
- [Hosting](hosting.md): where the files can go.
- Reference: [runes and exports](reference/runes.md), [config](reference/config.md), [commands](reference/cli.md), [diagnostics](reference/diagnostics.md).
- [Testing](testing.md) and [Tailwind CSS](tailwind.md).
