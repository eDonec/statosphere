# Tutorial: build and upload a small site

You will build the site of a small plant shop called Fern Lane, from an empty folder to files on a web host. It has:

- a home page with a list of plants that visitors can filter,
- one page for each plant, made from one file,
- an about page and a "not found" page,
- a wanted list that the visitor's browser remembers, shown in two places.

It takes about half an hour. You need to know HTML and a little JSX, the HTML-like syntax inside JavaScript. You do not need React.

Each code block below that has a file name above it is a whole file. Create the file with exactly that text. When a file name comes back later, replace the whole file.

## 1. Make the project

You need Node 22.18 or later. Check with `node --version`.

Make an empty folder called `fern-lane` and open a terminal in it. Add these two files:

**`package.json`**

```json
{
  "name": "fern-lane",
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

Now install StatoSphere. It is not on npm yet, so you install it from a file you make yourself. If you have not made that file, follow [Install](getting-started.md#install) first. Then run this in `fern-lane`, with the path of your file:

```sh
npm install ../statosphere/statosphere-0.0.0.tgz
```

Next comes the config. `site` is the address the site will have. It is the only setting you must give. Put your own address here if you have one.

**`stato.config.ts`**

```ts
import { defineConfig } from "statosphere";

export default defineConfig({
  site: "https://fern-lane.example",
});
```

If you use Git, add this file too:

**`.gitignore`**

```text
node_modules/
dist/
```

## 2. The first page

Pages live in `src/pages/`. The file `_layout.tsx` is not a page: it is the document that goes around every page. It must write `<html>`, `<head>` and `<body>` itself.

**`src/pages/_layout.tsx`**

```tsx
import type { LayoutProps } from "statosphere";
import "../site.css";

export default function RootLayout({ children }: LayoutProps) {
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      <body>
        <header class="site-header">
          <a class="site-name" href="/">Fern Lane</a>
        </header>
        <main>{children}</main>
        <footer class="site-footer">Fern Lane, open Tuesday to Saturday.</footer>
      </body>
    </html>
  );
}
```

Attributes have their HTML names here: `class`, not `className`.

The layout imports a stylesheet. Every page that uses the layout gets a link to it.

**`src/site.css`**

```css
[hidden] {
  display: none !important;
}

body {
  margin: 0;
  font-family: system-ui, sans-serif;
  line-height: 1.5;
  color: #1d2b22;
  background: #fbfcf8;
}

a {
  color: #1b6b3a;
}

main,
.site-header,
.site-footer {
  max-width: 44rem;
  margin: 0 auto;
  padding: 1rem;
}

.site-header {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  align-items: baseline;
}

.site-name {
  margin-right: auto;
  font-size: 1.25rem;
  font-weight: 700;
  text-decoration: none;
}

.site-footer {
  margin-top: 2rem;
  font-size: 0.875rem;
}

button {
  padding: 0.5rem 1rem;
  font: inherit;
  color: #1b6b3a;
  background: #fff;
  border: 1px solid currentcolor;
  border-radius: 0.5rem;
  cursor: pointer;
}

button[aria-pressed="true"] {
  color: #fff;
  background: #1b6b3a;
}
```

The first rule makes sure that an element with the `hidden` attribute is really hidden, whatever other rules say. You will need it in step 5.

And the home page:

**`src/pages/index.tsx`**

```tsx
import { Head } from "statosphere";

export default function Home() {
  return (
    <>
      <Head>
        <title>Fern Lane: house plants</title>
        <meta name="description" content="House plants that are hard to kill, from a small shop on Fern Lane." />
      </Head>
      <h1>House plants that are hard to kill</h1>
      <p>We sell a few plants that we know well.</p>
    </>
  );
}
```

What you write inside `<Head>` goes into the `<head>` of the document, wherever `<Head>` stands.

Start the development server:

```sh
npm run dev
```

Open `http://localhost:5173`. Change the text of the `<h1>`, save, and watch the page follow. Leave the server running while you work.

## 3. One file, many pages

The plants need a home. This is a plain TypeScript module:

**`src/plants.ts`**

```ts
export interface Plant {
  slug: string;
  name: string;
  light: string;
  petSafe: boolean;
  price: number;
  text: string;
}

export const plants: Plant[] = [
  {
    slug: "snake-plant",
    name: "Snake plant",
    light: "Any light",
    petSafe: false,
    price: 24,
    text: "Water it once a month and forget about it the rest of the time.",
  },
  {
    slug: "spider-plant",
    name: "Spider plant",
    light: "Bright, no direct sun",
    petSafe: true,
    price: 12,
    text: "It makes small plants on long stems. Cut them off, pot them and give them away.",
  },
  {
    slug: "cast-iron-plant",
    name: "Cast iron plant",
    light: "Shade",
    petSafe: true,
    price: 32,
    text: "It grows slowly, and it copes with a dark hall better than anything else we sell.",
  },
  {
    slug: "pothos",
    name: "Pothos",
    light: "Any light",
    petSafe: false,
    price: 15,
    text: "It hangs down from a shelf and droops when it is thirsty, so you always know.",
  },
  {
    slug: "ponytail-palm",
    name: "Ponytail palm",
    light: "Full sun",
    petSafe: true,
    price: 28,
    text: "It keeps water in its thick foot. Let the soil dry out fully before you water it again.",
  },
];
```

A file name in square brackets is a **dynamic route**: one file that makes several pages. It exports `paths`, a function that lists the pages to build. Each entry has the `params` that fill the brackets and, if you like, `props` for the page.

**`src/pages/plants/[slug].tsx`**

```tsx
import { Head, type PageProps } from "statosphere";
import { plants } from "../../plants";

export const paths = () => plants.map((plant) => ({ params: { slug: plant.slug }, props: { plant } }));

export default function PlantPage({ props }: PageProps<typeof paths>) {
  const { plant } = props;
  return (
    <article>
      <Head>
        <title>{plant.name} | Fern Lane</title>
        <meta name="description" content={plant.text} />
      </Head>
      <h1>{plant.name}</h1>
      <p>{plant.text}</p>
      <dl>
        <dt>Light</dt>
        <dd>{plant.light}</dd>
        <dt>Safe for pets</dt>
        <dd>{plant.petSafe ? "Yes" : "No"}</dd>
        <dt>Price</dt>
        <dd>€{plant.price}</dd>
      </dl>
      <p>
        <a href="/">All plants</a>
      </p>
    </article>
  );
}
```

`paths` and the component run on your computer when the site is built. `plants` could as well come from files, a database or an API: `paths` may be `async`, and so may a component.

Open `http://localhost:5173/plants/pothos/` to see one.

## 4. The other pages

**`src/pages/about.tsx`**

```tsx
import { Head } from "statosphere";

export default function About() {
  return (
    <>
      <Head>
        <title>About | Fern Lane</title>
      </Head>
      <h1>About the shop</h1>
      <p>Two people, one van and a greenhouse. We only sell plants that survived our own flat.</p>
    </>
  );
}
```

`404.tsx` becomes `404.html`, the page many hosts show for an address that does not exist.

**`src/pages/404.tsx`**

```tsx
import { Head } from "statosphere";

export default function NotFound() {
  return (
    <>
      <Head>
        <title>Page not found | Fern Lane</title>
      </Head>
      <h1>Page not found</h1>
      <p>
        There is nothing at this address. <a href="/">See all plants</a>.
      </p>
    </>
  );
}
```

Stop the development server with Ctrl+C and build the site for the first time:

```sh
npm run build
```

The build writes the folder `dist` and prints a line for each page:

```text
404.html                            751 B HTML  0 B script
about/index.html                    762 B HTML  0 B script
index.html                          845 B HTML  0 B script
plants/snake-plant/index.html       996 B HTML  0 B script
plants/spider-plant/index.html     1043 B HTML  0 B script
plants/cast-iron-plant/index.html  1037 B HTML  0 B script
plants/pothos/index.html           1014 B HTML  0 B script
plants/ponytail-palm/index.html    1048 B HTML  0 B script
budgets, largest with gzip: component 0 of 2048 B, pageJs 0 of 15360 B, pageHtml 544 of 153600 B (/plants/ponytail-palm/), captures 0 of 20480 B
```

Nothing on this site needs JavaScript so far, so no page has any: `0 B script`. Open `dist/about/index.html` in an editor. It is the HTML you wrote, with a doctype, a link to the stylesheet and a content security policy added.

## 5. A list the visitor can filter

Now something that has to run in the browser. This component shows the plants with a search box and a button that keeps only the plants that are safe for pets.

**`src/components/plant-finder.tsx`**

```tsx
import type { Plant } from "../plants";
import "./plant-finder.css";

export function PlantFinder({ plants }: { plants: Plant[] }) {
  let query = $state("");
  let petSafeOnly = $state(false);
  const shown = $derived(
    plants.filter((plant) => plant.name.toLowerCase().includes(query.toLowerCase()) && (plant.petSafe || !petSafeOnly)),
  );

  return (
    <section class="finder">
      <div class="finder-controls">
        <label>
          Search by name
          <input type="search" value={query} onInput={(event) => (query = event.currentTarget.value)} />
        </label>
        <button type="button" aria-pressed={petSafeOnly} onClick={() => (petSafeOnly = !petSafeOnly)}>
          Safe for pets
        </button>
        <output>{shown.length} of {plants.length} plants</output>
      </div>
      <ul>
        {shown.map((plant) => (
          <li key={plant.slug}>
            <a href={`/plants/${plant.slug}/`}>{plant.name}</a>
            <span>{plant.light}</span>
            <span>€{plant.price}</span>
          </li>
        ))}
      </ul>
      <p hidden={shown.length > 0}>We have no plant like that.</p>
    </section>
  );
}
```

Read it from the top:

- `$state` declares a value that changes in the browser. You change it with a plain assignment, as the two handlers do.
- `$derived` declares a value that is computed from state. It is always up to date.
- Whatever in the JSX reads one of these is updated when it changes: the count, the rows, the last paragraph. Everything else is fixed text in the HTML.
- `key` tells the rows apart. It must be unique.

Names that start with `$` are called runes. You do not import them. The compiler replaces them, so there is no library behind them.

The component has its own stylesheet. Only pages that show the component link to it.

**`src/components/plant-finder.css`**

```css
.finder-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  align-items: center;
}

.finder ul {
  padding: 0;
  list-style: none;
}

.finder li {
  display: flex;
  gap: 1rem;
  padding: 0.5rem 0;
  border-bottom: 1px solid #d5ddd2;
}

.finder li a {
  flex: 1;
}

.finder:not([data-enhanced]) .finder-controls {
  visibility: hidden;
}
```

The last rule is for visitors whose browser runs no script. The page sets the attribute `data-enhanced` on a component when its script has started. Until then the search box could do nothing, so it is not shown. The list itself is always there.

Use the component on the home page:

**`src/pages/index.tsx`**

```tsx
import { Head } from "statosphere";
import { PlantFinder } from "../components/plant-finder";
import { plants } from "../plants";

export default function Home() {
  return (
    <>
      <Head>
        <title>Fern Lane: house plants</title>
        <meta name="description" content="House plants that are hard to kill, from a small shop on Fern Lane." />
      </Head>
      <h1>House plants that are hard to kill</h1>
      <p>We sell a few plants that we know well.</p>
      <PlantFinder plants={plants} />
    </>
  );
}
```

Run `npm run dev` again and try it at `http://localhost:5173`. Then open `http://localhost:5173/?nojs`, which shows the page as a browser without script does.

## 6. A wanted list in two places

A visitor should be able to put a plant on a wanted list. The button is on the plant's page and the count is in the header. Neither is inside the other, and the list has to survive a click to the next page. That is what a **store** is for.

**`src/stores/wanted.ts`**

```ts
export const wanted = $store({ slugs: [] as string[] }, { persist: "local", key: "fern-lane-wanted" });
```

`persist: "local"` keeps the list in the browser's `localStorage`, under the name in `key`.

The button reads the store and changes it:

**`src/components/want-button.tsx`**

```tsx
import { wanted } from "../stores/wanted";
import "./want-button.css";

export function WantButton({ slug }: { slug: string }) {
  const isWanted = $derived(wanted.slugs.includes(slug));

  function toggle() {
    wanted.slugs = isWanted ? wanted.slugs.filter((other) => other !== slug) : [...wanted.slugs, slug];
  }

  return (
    <button type="button" class="want-button" aria-pressed={isWanted} onClick={toggle}>
      {isWanted ? "On your wanted list" : "Add to wanted list"}
    </button>
  );
}
```

The handler makes a new array each time. State is replaced, never changed in place. If you write `wanted.slugs.push(slug)`, the compiler stops you and shows what to write.

As in step 5, the control is hidden until its script has started:

**`src/components/want-button.css`**

```css
.want-button:not([data-enhanced]) {
  visibility: hidden;
}
```

The count reads the same store:

**`src/components/wanted-count.tsx`**

```tsx
import { wanted } from "../stores/wanted";

export function WantedCount() {
  return <span class="wanted-count" hidden={wanted.slugs.length === 0}>{`Wanted: ${wanted.slugs.length}`}</span>;
}
```

The build cannot know what is in a visitor's browser, so it writes the page with an empty list. An empty list is hidden here, so nobody sees a wrong number.

Put the button on the plant page:

**`src/pages/plants/[slug].tsx`**

```tsx
import { Head, type PageProps } from "statosphere";
import { WantButton } from "../../components/want-button";
import { plants } from "../../plants";

export const paths = () => plants.map((plant) => ({ params: { slug: plant.slug }, props: { plant } }));

export default function PlantPage({ props }: PageProps<typeof paths>) {
  const { plant } = props;
  return (
    <article>
      <Head>
        <title>{plant.name} | Fern Lane</title>
        <meta name="description" content={plant.text} />
      </Head>
      <h1>{plant.name}</h1>
      <p>{plant.text}</p>
      <dl>
        <dt>Light</dt>
        <dd>{plant.light}</dd>
        <dt>Safe for pets</dt>
        <dd>{plant.petSafe ? "Yes" : "No"}</dd>
        <dt>Price</dt>
        <dd>€{plant.price}</dd>
      </dl>
      <WantButton slug={plant.slug} />
      <p>
        <a href="/">All plants</a>
      </p>
    </article>
  );
}
```

Put the count in the header, and a link to the about page beside it:

**`src/pages/_layout.tsx`**

```tsx
import type { LayoutProps } from "statosphere";
import { WantedCount } from "../components/wanted-count";
import "../site.css";

export default function RootLayout({ children }: LayoutProps) {
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      <body>
        <header class="site-header">
          <a class="site-name" href="/">Fern Lane</a>
          <a href="/about/">About</a>
          <WantedCount />
        </header>
        <main>{children}</main>
        <footer class="site-footer">Fern Lane, open Tuesday to Saturday.</footer>
      </body>
    </html>
  );
}
```

Open a plant in the browser, press the button, go to another page and come back. Open a second tab on the site: the count there follows too.

## 7. Check and build

The development server does not report type errors. This command reports them, and every problem the compiler finds:

```sh
npm run check
```

It prints nothing of its own when all is well. Now build:

```sh
npm run build
```

```text
404.html                           1172 B HTML   914 B script (624 B gzip)
  chunks    _stato/wanted_count-RV47QP3W.js, _stato/chunk-NCH4CGGB.js
about/index.html                   1183 B HTML   914 B script (624 B gzip)
  chunks    _stato/wanted_count-RV47QP3W.js, _stato/chunk-NCH4CGGB.js
index.html                         2563 B HTML  1816 B script (1048 B gzip)
  chunks    _stato/plant_finder-5WZ2MLAS.js, _stato/wanted_count-RV47QP3W.js, _stato/chunk-NCH4CGGB.js
  captures  PlantFinder 209 B: plants { name, petSafe }, the rows of plants
plants/snake-plant/index.html      1673 B HTML  1369 B script (816 B gzip)
  chunks    _stato/want_button-OFA3DY5J.js, _stato/wanted_count-RV47QP3W.js, _stato/chunk-NCH4CGGB.js
  captures  WantButton 15 B: slug
plants/spider-plant/index.html     1721 B HTML  1369 B script (816 B gzip)
  chunks    _stato/want_button-OFA3DY5J.js, _stato/wanted_count-RV47QP3W.js, _stato/chunk-NCH4CGGB.js
  captures  WantButton 16 B: slug
plants/cast-iron-plant/index.html  1718 B HTML  1369 B script (816 B gzip)
  chunks    _stato/want_button-OFA3DY5J.js, _stato/wanted_count-RV47QP3W.js, _stato/chunk-NCH4CGGB.js
  captures  WantButton 19 B: slug
plants/pothos/index.html           1686 B HTML  1369 B script (816 B gzip)
  chunks    _stato/want_button-OFA3DY5J.js, _stato/wanted_count-RV47QP3W.js, _stato/chunk-NCH4CGGB.js
  captures  WantButton 10 B: slug
plants/ponytail-palm/index.html    1727 B HTML  1369 B script (816 B gzip)
  chunks    _stato/want_button-OFA3DY5J.js, _stato/wanted_count-RV47QP3W.js, _stato/chunk-NCH4CGGB.js
  captures  WantButton 17 B: slug
budgets, largest with gzip: component 525 of 2048 B (PlantFinder), pageJs 1048 of 15360 B (/), pageHtml 1159 of 153600 B (/), captures 123 of 20480 B (/)
```

Each page now loads a little script. `chunks` names the script files, and `captures` lists the data the build put into the page for them: it is public, like the rest of the page. The last line compares the largest of each with its [budget](reference/config.md#budgets).

If a link points to a page that does not exist, the build stops and names it. This is what a typing mistake in the header gives, with `/abuot/` in place of `/about/`:

```text
SS2010  src/pages/_layout.tsx:15:14

  15 |           <a href="/abuot/">About</a>
     |              ^^^^
  The page `/404.html` links to `/abuot/` in its `href` attribute, and the build writes nothing at that path.
  No page, built file, public file or redirect has that path, so a visitor who follows the link would get a 404.
  The same link is on 7 other pages.

  Fix:  Point `href` at an existing page, a file under `public/` or an imported asset, or add the page that `/abuot/` names.

  Docs: https://statosphere.dev/diagnostics/ss2010

The build failed with 1 error; nothing was written.
```

## 8. Look at the real thing

`npm run dev` serves a version for development. To see the files you will upload, serve `dist`:

```sh
npm run preview
```

Open `http://localhost:4173`. Go through this list:

1. The filter on the home page works.
2. The wanted list survives a reload.
3. Every link works.
4. With JavaScript switched off in the browser, all plants and their pages can still be read.

Stop it with Ctrl+C.

## 9. Upload it

`dist` holds the whole site. Nothing has to run on the server.

```text
dist/404.html
dist/_stato/chunk-NCH4CGGB.js
dist/_stato/plant-finder-OKSZU3YH.css
dist/_stato/plant_finder-5WZ2MLAS.js
dist/_stato/site-FKKYL7QS.css
dist/_stato/want-button-P34X64FP.css
dist/_stato/want_button-OFA3DY5J.js
dist/_stato/wanted_count-RV47QP3W.js
dist/about/index.html
dist/index.html
dist/plants/cast-iron-plant/index.html
dist/plants/ponytail-palm/index.html
dist/plants/pothos/index.html
dist/plants/snake-plant/index.html
dist/plants/spider-plant/index.html
dist/stato-manifest.json
```

`stato-manifest.json` describes the files for tools that upload. It is not part of the site, so delete it from `dist` before you upload. The next build writes it again.

Then choose one of these.

**A host that takes a folder.** Many static hosts have a page where you drop a folder. Drop the folder `dist` there, or upload its contents to the root folder of the site if the host shows you one. The file `index.html` must end up at the top.

**A server you reach by FTP or SSH.** Copy the contents of `dist` to the folder the web server serves. Copy the folder `_stato` first and the rest after it. That way no visitor gets a page whose script is not there yet.

**A storage bucket.** Switch on the bucket's website feature, and set `index.html` as its index document and `404.html` as its error document. Without that feature a bucket does not find `index.html` for an address such as `/about/`. Upload `_stato` first, then the rest. [Hosting](hosting.md#buckets) has the commands and the headers to set.

The site has to be at the root of its address, such as `https://fern-lane.example/`. For a subfolder, such as `https://example.com/fern-lane/`, set [`base`](reference/config.md#base) and build again.

## 10. Check the upload

Open the address of your site and go through the list of step 8 again. If something is wrong:

| What you see | Why | What to do |
| ------------ | --- | ---------- |
| The home page works, `/about/` does not | The host does not serve `index.html` for a folder | Switch on its index document, or set [`urls: "file"`](hosting.md#urls), build and upload again |
| The pages have no style and nothing reacts | The files are not at the root of the address | Move them, or set `base` |
| The style is there, but the filter does not appear | The host sends `.js` files with the wrong type. The browser console says so | Set their type to `text/javascript`, or see [`scripts: "inline"`](hosting.md#a-host-that-gets-javascript-wrong) |

## 11. Change it later

Change a file, run `npm run build` and upload again, in the same order: `_stato` first, then the rest. Leave the old files in `_stato` where they are. A visitor who still has yesterday's page open needs yesterday's scripts, and the new files have new names, so they never clash.

## Where to go next

- [Concepts](concepts.md) explains what runs when, and what ends up in the page.
- [Runes](reference/runes.md) describes everything that starts with `$`.
- [Testing](testing.md) shows how to test a component.
- [Diagnostics](reference/diagnostics.md) explains every error code.
