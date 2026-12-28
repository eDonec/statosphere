# The site of Lanterna

Build the website of Lanterna, an open-air film festival: four evenings (13 to 16 August 2027), three screens, 24 films. This folder is empty. Start with `npx create-stato-site` and build with StatoSphere.

You have this brief and what the packages put on your disk. There is nobody to ask and no network but the package registry.

## How you work

- Everything a visitor or an editor uses is made with StatoSphere's own features. The site is also Lanterna's showcase of the framework, so **use every feature its documentation describes at least once, each where this product has a real use for it**. Settings that exclude each other are the only exception.
- No workaround: no `any`, no `@ts-ignore` or `@ts-expect-error`, no cast that only silences an error, no HTML built from strings in the browser, no handwritten `<script>` that does what a component could do, no `addEventListener` where a handler attribute works, no code copied out of the framework, no patch of a package, no other UI or state library.
- Do not open the framework's compiled code under `node_modules/statosphere/dist` or `node_modules/create-stato-site/dist`. Its documentation and its types are yours to read.
- Invent the texts and the films. Pictures and videos may be small files you make yourself. Write real text in both languages, not filler.
- You are done when every command under "Commands" succeeds with no error and no warning, and every line of this brief is true in a browser. Check that yourself before you stop.

## Folders

| Folder | Holds |
| --- | --- |
| `site/` | The website, made with `npx create-stato-site` |
| `kit/` | A package named `lanterna-kit`: components that `site/` and other Lanterna sites share as source. At least a notice that a visitor can close and a button |
| `blocks/` | A package named `lanterna-blocks`: the blocks that festival partners put on pages of their own, built once and used by a program |

## Commands

| In | Command | Does |
| --- | --- | --- |
| `site/` and `blocks/` | `npm run check` | Finds no error |
| `site/` and `blocks/` | `npm run build` | Writes `dist/`. No warning |
| `site/` | `npm test` | Tests components and built pages |
| `blocks/` | `npm run publish-pages` | Writes `blocks/published/` from the content in `blocks/content/*.json`, after `npm run build` |

`npm install` in each folder is run first, `kit/` and `blocks/` before `site/`; then `npm run build` in `blocks/` before anything in `site/`.

## The site

Everything is in English and in French. English pages are under `/en/`, French ones under `/fr/`, and `/` lets the visitor choose. Each page has a title and a description of its own, a canonical address, links to the same page in the other language, and `lang` on `<html>`. Without script every page still shows its content. Labels in quotation marks below are the English ones and are the accessible names; the French pages have French ones.

On every page:

- a header with the navigation, the number of films in the visitor's programme (element with `id="programme-count"`, hidden while it is 0) and a button "Dark theme", pressed or not. The theme lasts between visits, is the attribute `data-theme` on `<html>` with the value `dark` or `light`, and never flashes on load;
- a help panel that is not urgent: its script is loaded once the browser has nothing else to do.

| Address | Page |
| --- | --- |
| `/en/` | The home page |
| `/en/films/` | All films |
| `/en/films/<slug>/` | One film |
| `/en/programme/` | The visitor's programme |
| `/en/tickets/` | Tickets |
| `/en/visit/…` | Visitor information, several pages at several depths, such as `/en/visit/getting-there/` and `/en/visit/getting-there/by-train/`, out of one page file, with a side navigation that only these pages have |
| `/en/studio/` | A page for partners who prepare a page of blocks |

**Home.** A silent trailer that plays only while it is on the screen, and whose script is not loaded before it comes near. A countdown in seconds to the opening, `2027-08-13T20:30:00+02:00`, that stops working when nobody can see it. A welcome text that an editor keeps as an HTML file in the project. A closable notice from `lanterna-kit`. A newsletter form with the field "Email" that posts to `https://api.lanterna.example/newsletter` and says what happened, also when it fails.

**Films.** All 24 films as links. A field "Search films" filters by title while the visitor types, a list "Section" by section, the buttons "Sort by title" and "Sort by year" sort, and again in the other direction when pressed again. Ten films to a page, with the buttons "Previous" and "Next". The element with `id="film-count"` says how many films match, such as "24 films". When none does, "No film matches" is shown.

**One film.** Facts, a picture and structured data (`application/ld+json`) of type `Movie`. A button "Add to my programme" that turns into "Remove from my programme". A button "Copy link", made as a small piece of code that knows nothing of components, whose script is loaded when the visitor first reaches for it. Three or more stills as buttons: arrow keys move the focus from one to the next, and the chosen one is shown large. A plan of the screens, drawn as SVG, on which the film's screen is marked and which reacts to the pointer; its script is loaded only on windows at least 60rem wide.

**Programme.** The films the visitor added, kept between visits, the same in two open tabs. Each has a button to remove it, "Remove <title>", one to move it up, "Move <title> up", and a field for a note, "Note for <title>", that is kept too. Each entry has a button "Details of <title>" that opens and closes more about that film alone. "Your programme is empty" is shown when it is. The storage key is `lanterna-programme`. The previous site, built with StatoSphere too, stored version 1 under this key with the shape `{ slugs: string[] }`. Visitors who come back with it must find their films.

**Tickets.** One form, whose parts are components of their own that share what was chosen: the evening (buttons in a group, one for each evening), the kind ("Regular", "Reduced"), and the number of tickets ("Tickets", 1 to 10, starting at 1). A regular ticket is 14 euros, a reduced one 9. The element with `id="total"` always shows the total, such as "€14". What was chosen survives a reload in the same tab, and not a new visit. The seats left for each evening come from `/api/seats.json`, a file the site's build writes, and are asked for again with the button "Refresh seats"; loading and failure are shown. A field "Voucher" with a button "Check voucher" looks a code up in `/api/vouchers.json`, also written by the build, only when the button is pressed; the code `LANTERNA` gives 10% off the total. "Review order" opens a modal dialog with a summary, that closes with "Back" and with the Escape key.

**Studio.** The visitor changes the props of a block of `lanterna-blocks` in fields and sees the block itself change at once, on this page, as it would be published. One text of the block is edited in place: a text field sits inside the block and keeps its caret while other props change. This page is for partners and is not in the sitemap.

Also: a page for unknown addresses; `/movies/`, an old address, leads to `/en/films/`; `/sitemap.xml`; `/feed.json` with all films; `/robots.txt`; a favicon. Browsers may fetch the next page ahead of the click. The pages may connect to this site and `https://api.lanterna.example` and nowhere else. The host is one that reads `_headers` and `_redirects`, so the build writes both. No page of the site loads more than 15 KB of script (gzip) at the start, except the studio.

## The blocks

At least four blocks, such as a hero, a text, a list of films and a poll that visitors can click, chosen by name from the content, and one component for a whole page. `blocks/content/` holds at least two pages, one with the poll and one with no block that needs a script. `npm run publish-pages` writes `blocks/published/<name>/index.html` and the files these pages need, with a security policy. A page whose blocks need no script has none.
