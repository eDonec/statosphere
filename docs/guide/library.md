# Libraries

Pages that a program renders from stored content, an editor that shows them, and components for several sites.

| You want | Use |
| --- | --- |
| A program that writes pages from data, such as a site builder or a shop | A library and `renderPage` |
| An editor that shows a page while its user changes it | The same library with `mount: true` |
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

- `assets` is the address where you serve the files of `dist/_stato/`. The scripts, stylesheets and imported images of the page point there: `import photo from "./photo.jpg"` in a block becomes `/blocks/photo-<hash>.jpg`. `files` lists those this page needs, images too.
- `csp: {}` writes the default policy, no `csp` none.
- An error rejects, with a `code`, and stops only this page. Check your data first: props are trusted. Links are not checked.
- Inside the package itself, `my-blocks` is imported by its own name, through `exports`.

## An editor

`mount` renders one component in the browser, with the code of the published page. Export from the library what it shows. This is a component of a StatoSphere site:

```text
import { Text } from "my-blocks";
import library from "my-blocks/stato-library.json";
import { hole, type Mount, mount } from "statosphere/mount";

const text = hole("text", { tag: "span" });

export function Editor() {
  let tone = $state("light");
  let block = $state<Mount<Parameters<typeof Text>[0]> | null>(null);
  const canvas = $ref<HTMLDivElement>();
  const field = $ref<HTMLInputElement>();

  $client(async () => {
    block = await mount(library, canvas, Text, { text, tone }, {
      assets: "/blocks/",
      onHoles: (holes) => holes.get("text")?.append(field),
    });
  });

  $effect(() => {
    void block?.update({ text, tone });
  });

  return (
    <div>
      <input aria-label="Tone" value={tone} onInput={(event) => (tone = event.currentTarget.value)} />
      <div ref={canvas}></div>
      <input ref={field} aria-label="Text" />
    </div>
  );
}
```

- `update(props)` changes only what differs. `dispose()` empties the element and stops its scripts.
- A `hole` is a value for a prop that takes JSX. It leaves an empty element where the editor puts a field of its own, which updates never touch.
- `assets` is where the site serves all of the library's `dist/_stato/`: copy it to `public/blocks/` before the build. Link the stylesheets of `library.stylesheets` yourself.
- The script is about 10 KB, so accept it with `budgets: { component: 12000 }`.
- The element may be in a frame of the same origin.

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

The site imports `my-kit/notice`. A package in a folder beside the site is installed with `npm install ../my-kit`, and shares the site's copy of `statosphere`. Any other package is used as it is: only plain functions, no components.
