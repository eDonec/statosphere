# The handbook of Weir

Build the handbook of Weir, a program that moves data between systems, and a small package of its widgets. Use StatoSphere, starting with `npx create-stato-site`. `content/` holds the texts of the handbook, as Markdown; leave them as they are.

Add no other library, except `marked` to read the Markdown. Pages must not contain it.

There is nobody to ask and no network but the package registry. You are done when every command under "Commands" succeeds with no error and no warning, and every line of this brief is true in a browser.

Labels in quotation marks are the accessible names of what they label.

## Folders and commands

| Folder | Holds |
| --- | --- |
| `site/` | The handbook, made with `npx create-stato-site` |
| `widgets/` | A package named `weir-widgets`: a schedule picker, a size calculator and a callout. The handbook uses them, and so do the pages of customers, which know nothing of StatoSphere |
| `content/` | The texts |

| In | Command | Does |
| --- | --- | --- |
| `site/` and `widgets/` | `npm run check` | Finds no error |
| `site/` and `widgets/` | `npm run build` | Writes `dist/`. No warning |
| `site/` | `npm test` | Tests components and built pages |
| `widgets/` | `npm run example` | Writes `widgets/example/`, after `npm run build`: a page `index.html` as a customer would have it, written by a program that puts two schedule pickers with different settings, a size calculator and a callout between HTML of its own, with a security policy and the files the page needs |

`npm install` in each folder is run first, `widgets/` before `site/`; then `npm run build` in `widgets/` before anything in `site/`.

## The handbook

There are two versions. Pages are at `/v2/<path>/` and `/v1/<path>/`, by the path of the file in `content/v2/` and `content/v1/`; `index.md` is the page of its folder. `/` shows the newest version's start page, with `/v2/` as its canonical address. The head of each file holds `title`, `order` and `summary`. A new file in `content/` is a new page after the next build, with nothing else to change. A link between files is written `[text](../guide/install.md#linux)` and must lead to the right page and place; one to a file or a heading that is not there stops the build and names the file and the line. In the texts:

- a heading has an address of its own, and a link to it, "Link to <heading>", that shows when the pointer is on it;
- a code block shows its language and, when the text gives one, its file name, has a button "Copy", and its keywords, texts, numbers and comments are coloured for `ts`, `sh`, `json` and `yaml`, without script;
- code blocks that follow each other with `tab="npm"` and so on after the language are one block with tabs. A choice of `npm`, `pnpm` or `yarn` holds for every such block of the handbook, at once and on the next visit, without a flash;
- `::: note`, `::: warning` and `::: danger`, up to `:::`, are callouts;
- `$$` … `$$` holds a formula that the text describes in a simple form, a sum, a fraction or a power, and that is shown as MathML;
- `[[term]]` is a word of `glossary.md`: its meaning shows on hover, on focus and on touch, stays inside the window, and goes with the Escape key;
- `<widget name="schedule" cron="0 6 * * 1" />` and `<widget name="size" />` stand for the widgets.

Every page has:

- the navigation of its version, as a tree by folder and `order`. Folders open and close, the one of the page is open, and what the visitor opened stays so on the next page. Where it was scrolled to stays too;
- the version in a field "Version", which leads to the same page of the other version, or to its start page when there is none, and pages of `v1` say that there is a newer version;
- "On this page", a list of its headings, in which the one that is being read is marked while the visitor scrolls;
- "Previous" and "Next" with the titles of the pages, the way there from the start, and the minutes it takes to read;
- a button "Theme" ("light", "dark", "system");
- "Was this page helpful?" with "Yes" and "No", a text after "No", and a thank-you. It posts to `https://api.weir.example/feedback` and is remembered for the page;
- a navigation behind a button "Menu" on windows under 60rem, that a tap beside it closes.

**Search.** The button "Search" or the key `/` opens it, but not while the visitor types somewhere. It finds words by their beginning in titles, headings and texts of the version the visitor is in, titles first, and shows for each place the title, the heading and the words around with what was found marked. Arrow keys and Enter choose. The last five searches are kept. The index is a file for each version and is not loaded before the search is opened. "Nothing found for <words>" is shown when that is so. `/v2/?search=retry` opens it with that search.

**Reference.** `content/v2/reference/options.json` describes the 39 options of Weir and their types, some of which hold others. `/v2/reference/options/` shows them as a tree whose parts open and close, with "Open all" and "Close all", a field "Find an option", a switch "Only required", and an address for each option, `#` and its path such as `#retry.limit`, that opens the parts above it.

**Widgets.** The schedule picker sets a cron expression, with fields for the minute, the hour, the days of the week and the days of the month, shows it in words and the next five times it would run, in UTC, and takes one typed in the field "Expression", with a message for a mistake. It dispatches the event `schedulechange` on its element with the expression. The size calculator asks for "Rows a day", "Bytes a row" and "Days to keep" and shows the storage, such as "1.4 GB", in the element with the class `size-result`.

Also: a page for unknown addresses that offers the search; `/docs/`, an old address, leads to `/v2/`; `/sitemap.xml` without `v1`; `/llms.txt` with the title, address and summary of each page of `v2`; each page as Markdown at `<address>index.md`; a favicon. The pages may connect to the site and `https://api.weir.example` and nowhere else. No page has more than 15 KB of script (gzip) before the visitor does something. Without script every page can be read whole, with all tabs one after the other.
