# Pages

Routes, pages from data, nested layouts, head tags, links, redirects, 404, feeds, JSON files and languages.

| File in `src/pages/` | Address |
| --- | --- |
| `index.tsx` | `/` |
| `about.tsx` | `/about/` |
| `films/index.tsx` | `/films/` |
| `films/[slug].tsx` | `/films/<slug>/`, one page for each entry of `paths` |
| `docs/[...path].tsx` | `/docs/<a>/<b>/` |
| `404.tsx` | The page for an unknown address |
| `sitemap.xml.ts`, `feed.json.ts` | `/sitemap.xml`, `/feed.json` |
| `films/[slug].json.ts` | `/films/<slug>.json`, one file for each entry of `paths` |
| `docs/[...path].md.ts` | `/docs/<a>/<b>.md` |
| `_layout.tsx` | Wraps the pages of its folder and below |

A page file exports its component as `default`. Keep components, data and tests out of `src/pages/`: every file there is a page.

## Layouts

The one in `src/pages/` writes the whole document. Others nest inside it.

```tsx src/pages/_layout.tsx
import { Head, type LayoutProps } from "statosphere";

export default function Root({ children, url }: LayoutProps) {
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      <body>
        <Head>
          <title>Festival</title>
          <link rel="canonical" href={url.href} />
        </Head>
        <nav>
          <a href="/" aria-current={url.pathname === "/" ? "page" : undefined}>Home</a>
          <a href="/films/">Films</a>
        </nav>
        {children}
      </body>
    </html>
  );
}
```

```tsx src/pages/films/_layout.tsx
import type { LayoutProps } from "statosphere";

export default function Films({ children }: LayoutProps) {
  return <main class="films">{children}</main>;
}
```

A layout gets `children`, `params` and `url`. `<html>`, `<head>` and `<body>` stand in the root layout file itself (`SS2004`).

## Pages from data

```ts src/data/films.ts
export interface Film {
  slug: string;
  title: string;
  about: string;
}

export const films: Film[] = [
  { slug: "nosferatu", title: "Nosferatu", about: "A symphony of horror." },
  { slug: "metropolis", title: "Metropolis", about: "A city of two halves." },
];
```

```tsx src/pages/films/[slug].tsx
import { Head, type PageProps } from "statosphere";
import { films } from "../../data/films";

export const paths = () => films.map((film) => ({ params: { slug: film.slug }, props: { film } }));

export default function FilmPage({ props, url }: PageProps<typeof paths>) {
  const { film } = props;
  return (
    <article>
      <Head>
        <title>{film.title}</title>
        <meta name="description" content={film.about} />
        <meta property="og:url" content={url.href} />
      </Head>
      <h1>{film.title}</h1>
      <p>{film.about}</p>
    </article>
  );
}
```

```tsx src/pages/films/index.tsx
import { films } from "../../data/films";

export default function Films() {
  return (
    <ul>
      {films.map((film) => (
        <li>
          <a href={`/films/${film.slug}/`}>{film.title}</a>
        </li>
      ))}
    </ul>
  );
}
```

```tsx src/pages/index.tsx
export default () => <h1>Festival</h1>;
```

- `paths` may be `async`. A dynamic page needs it (`SS2002`), and no two entries may have the same params or addresses that differ only in case (`SS2003`).
- A param of `[...path]` is a text with slashes: `{ path: "guide/start" }`. More may follow it: `docs/[...path]/edit.tsx` is `/docs/guide/start/edit/`.
- A page without `paths` types its props as `PageProps` and uses `url`.

## Head

`<Head>` from `statosphere` may stand in any component, static or live. A later `<title>`, `<meta>` of the same name or canonical link replaces an earlier one. It cannot follow state (`SS1030`): set `document.title` in an effect.

## Links and redirects

- Write `<a href="/films/">`, with a slash at the end. An `href` or `src` that starts with `/` and leads nowhere stops the build (`SS2010`).
- `redirects: { "/movies/": "/films/" }` in the config keeps an old address alive.
- Files in `public/` keep their name: `public/logo.svg` is `/logo.svg`.
- With `speculation: true` in the config, browsers fetch linked pages ahead of a click.

## Other files

A `.ts` file with a second ending returns a text or bytes. It gets every page of the site.

```ts src/pages/sitemap.xml.ts
interface Site {
  site: string;
  routes: readonly { route: string; url: string; params: Record<string, string> }[];
}

export default function sitemap({ routes, site }: Site): string {
  const entries = routes.map(({ url }) => `<url><loc>${new URL(url, site).href}</loc></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries.join("")}</urlset>`;
}
```

```ts src/pages/films.json.ts
import { films } from "../data/films";

export default () => JSON.stringify(films);
```

Such a file may be `async`. A `[param]` in its name gives one file for each entry of `paths`, under the rules of a page. The function gets `params` and `props` beside `routes` and `site`.

```ts src/pages/films/[slug].json.ts
import { type Film, films } from "../../data/films";

export const paths = () => films.map((film) => ({ params: { slug: film.slug }, props: { film } }));

export default ({ props }: { props: { film: Film } }) => JSON.stringify(props.film);
```

- The param is a folder, or the whole name before the ending: `r/[style]/[item].json.ts`. In `og-[slug].png.ts` it is plain text: use `og/[slug].png.ts`.
- For a picture, return its bytes as a `Uint8Array`.
- `routes` lists pages only. A link to such a file is checked like any other.

## Languages

Use a folder `src/pages/[locale]/` whose `paths` give one entry for each language, a `$context` with the texts, and `<link rel="alternate" hreflang="fr" href="…" />` in `<Head>`. The root layout reads `params.locale` for `<html lang={…}>`.
