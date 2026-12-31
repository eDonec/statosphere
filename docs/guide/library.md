# Libraries

Pages that a program renders from stored content, and components that several sites share.

| You want | Use |
| --- | --- |
| A program that writes pages from data, such as a site builder or a shop | A library and `renderPage` |
| An editor that shows a page while its user changes it | The same library with `mount: true`: `npx statosphere guide editor` |
| Components that several StatoSphere sites share | A source package |

## Build a library

A library is a package of its own with a `name`, `"type": "module"`, a `tsconfig.json` as for a site, and no `src/pages/`.

```json package.json
{
  "name": "my-blocks",
  "type": "module",
  "exports": {
    ".": { "types": "./src/index.ts", "default": "./dist/index.js" },
    "./stato-library.json": "./dist/stato-library.json"
  }
}
```

```ts stato.config.ts
import { defineConfig } from "statosphere";

export default defineConfig({
  library: { entries: { index: "src/index.ts" }, mount: true },
});
```

```ts src/index.ts
export { Text } from "./blocks";
export { type Block, Page } from "./page";
```

```tsx src/blocks.tsx
export const Text = ({ text, tone }: { text: JSX.Element | string; tone?: string }) => <p data-tone={tone}>{text}</p>;

export function Poll({ question }: { question: string }) {
  let votes = $state(0);
  return (
    <button type="button" onClick={() => (votes += 1)}>
      {question} {votes}
    </button>
  );
}
```

```tsx src/page.tsx
import { Head } from "statosphere";
import { Poll, Text } from "./blocks";

const blocks = { Poll, Text };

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

`npx statosphere build` writes `dist/index.js` for the program, `dist/_stato/` for browsers and `dist/stato-library.json`. `--watch` builds again after each edit. Page options such as `site`, `csp` and `redirects` are refused. A stylesheet must be imported by a component module.

## Render pages

The program needs `statosphere` installed, in the same version, but starts no compiler. This is `publish.js`:

```text
import { copyFile, mkdir, writeFile } from "node:fs/promises";
import { Page } from "my-blocks";
import library from "my-blocks/stato-library.json" with { type: "json" };
import { renderPage } from "statosphere/library";

const content = [{ type: "Text", props: { text: "Hello" } }, { type: "Poll", props: { question: "Tea?" } }];
const { html, files, warnings } = await renderPage(library, Page, { title: "Hello", content }, { assets: "/blocks/", csp: {} });

await mkdir("out/blocks", { recursive: true });
await writeFile("out/index.html", html);
for (const file of files) await copyFile(`dist/_stato/${file}`, `out/blocks/${file}`);
```

- `assets` is the address where you serve the files of `dist/_stato/`: a path from the root of the host, such as `/blocks/`, or a whole `https://` address. A relative one, `./blocks/`, is refused. The scripts, stylesheets and imported images of the page point there, and `files` lists those it needs.
- `csp: {}` writes the default policy, no `csp` none.
- `SS2022` rejects where a script keeps a value that a module of the library changes as it loads. Where your program or a page changes it later, `SS2023` is a warning.
- An error rejects, with a `code`, and stops only this page. Check your data first: props are trusted. Links are not checked.
- Inside the package itself, `my-blocks` is imported by its own name, through `exports`.

## A source package

A package with `"statosphere": true` in its `package.json` ships `.tsx` files, not a build. A site compiles it with its own code, so its components, stores and contexts work like local ones.

```json
{
  "name": "my-kit",
  "type": "module",
  "statosphere": true,
  "exports": { "./*": "./src/*.tsx" },
  "peerDependencies": { "statosphere": "*" }
}
```

- The site imports `my-kit/notice` for `src/notice.tsx`. In the kit, modules import each other and their CSS by path, as in a site. `./*` above names `.tsx` files only: add an entry for each other kind of file that sites import.
- A folder beside the site is installed with `npm install ../my-kit`, and shares the site's copy of `statosphere`. The kit has no build and no config. The `check` and `build` of the site cover what it uses of the kit. For your code editor give the kit a `tsconfig.json` as for a site.
- What the kit imports goes into the `dependencies` of the kit. It is looked for from the kit's own folder, so a site in the same workspace needs none of it, and may have another version. A package that each site must choose, such as `shiki`, goes into `peerDependencies`: where it is not installed for the kit, it is found from the site. pnpm installs a peer for a kit of the workspace as well, in the version that fits the kit, and then the kit uses that one. `statosphere` alone is always the site's.
- Any other package is used as it is: only plain functions, no components.

Often the page holds the state of a kit's component. Its provider takes the state and a handler, and its parts read both:

```tsx src/components/menu.tsx
import type { Children } from "statosphere";

export const Menu = $context.live<{ open: boolean; onOpenChange?: (open: boolean) => void }>();

export function MenuRoot({ open, onOpenChange, children }: { open: boolean; onOpenChange?: (open: boolean) => void; children: Children }) {
  return <Menu.Provider value={{ open, onOpenChange }}>{children}</Menu.Provider>;
}

export function MenuButton() {
  const menu = $use(Menu);
  return <button type="button" aria-expanded={menu.open} onClick={() => menu.onOpenChange?.(!menu.open)}>Menu</button>;
}
```
