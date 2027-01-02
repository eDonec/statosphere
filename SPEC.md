# StatoSphere: specification

|              |                                                      |
| ------------ | ---------------------------------------------------- |
| Status       | Draft 0.2, design only, nothing implemented          |
| Date         | 2026-11-21                                           |
| Package      | `statosphere` (CLI binary: `stato`)                  |
| Runtime deps | `typescript`, `esbuild`. Both run at build time only |
| Browser deps | None                                                 |

**StatoSphere** is *stat* from static plus *stratosphere*, the second-lowest layer of the atmosphere. The output sits one thin layer above plain HTTP: files in a folder, with nothing fancy between the browser and the bytes.

> If it can run Doom, it can host your app.

You write JSX components with inline state and event handlers. `stato build` compiles them to plain HTML, plus small per-component scripts that ship only to the pages that render those components. There is no hydration, no virtual DOM and no runtime library. A page with no interactive component has no `<script>` tag.

Words such as **must**, **must not** and **may** are requirements on an implementation. Each rule the compiler enforces has a diagnostic code (`SS…`), listed in [section 20](#20-diagnostics).

## Contents

1. [Principles](#1-principles)
2. [Goals and non-goals](#2-goals-and-non-goals)
3. [Glossary](#3-glossary)
4. [At a glance](#4-at-a-glance)
5. [Project layout, config and CLI](#5-project-layout-config-and-cli)
6. [Pages and routing](#6-pages-and-routing)
7. [Components and the JSX dialect](#7-components-and-the-jsx-dialect)
8. [Reactivity](#8-reactivity)
9. [Events](#9-events)
10. [Lifecycle and load strategies](#10-lifecycle-and-load-strategies)
11. [Lists](#11-lists)
12. [Fetching data](#12-fetching-data)
13. [Shared state](#13-shared-state)
14. [Behaviours: the escape hatch](#14-behaviours-the-escape-hatch)
15. [Styles and assets](#15-styles-and-assets)
16. [The compiler](#16-the-compiler)
17. [Build output](#17-build-output)
18. [Dev server](#18-dev-server)
19. [Hosting and deploy](#19-hosting-and-deploy)
20. [Diagnostics](#20-diagnostics)
21. [Security](#21-security)
22. [Accessibility and no-JavaScript behaviour](#22-accessibility-and-no-javascript-behaviour)
23. [Testing](#23-testing)
24. [The framework's own repository](#24-the-frameworks-own-repository)
25. [Size and speed budgets](#25-size-and-speed-budgets)
26. [Milestones](#26-milestones)
27. [Prior art](#27-prior-art)
28. [Open questions](#28-open-questions)

---

## 1. Principles

Every design decision below follows from these. When two conflict, the lower number wins.

1. **The host is dumb.** The output works on a server that only returns the bytes of a file for a path. Headers, redirects, compression and rewrites improve it but are never required ([section 19](#19-hosting-and-deploy)).
2. **HTML first.** Every page is complete, readable HTML before any script runs. Scripts enhance markup that already exists.
3. **Pay only for what you use.** A feature costs bytes only in the components that use it, and a component costs bytes only on the pages that render it. Nothing is shared "just in case".
4. **No runtime.** There is no scheduler, no dependency tracker and no component tree in the browser. The compiler resolves dependencies at build time and writes direct DOM code. The few shared helpers (list reconciling, URL checking, live props, live context, stores) are each imported only by the components that use them.
5. **One transform.** The dev server and the build run the same compiler. Dev adds tooling around the output and never changes what the output does.
6. **The compiler refuses what it cannot compile well.** A clear build error is better than a silent fallback that ships a runtime. Error messages are part of the product.
7. **The HTML you write is the HTML that ships.** The compiler adds attributes to your elements and never changes or wraps them, with one documented exception ([section 8.6](#86-text-bindings)). What it adds beside them is inert and listed: a `<template>` for a branch, a row or a component that has no element of its own ([7.1](#a-provider-as-the-root)), a JSON `<script>` for a data island, and the tags of [section 6.3](#63-layouts), of which the one in the body removes itself.
8. **Plain browser APIs.** Observers, timers, `fetch` and storage are used directly. The framework wraps a browser API only where authors reliably get it wrong.

## 2. Goals and non-goals

### Goals

- Author content sites, documentation, marketing sites and light interactive pages in JSX and TypeScript.
- Output static files deployable to any object store or file server.
- Zero JavaScript on pages with no interactivity. A few hundred bytes for a typical interactive component.
- Fast dev loop: edit to visible change in under 300 ms.
- Byte-identical output for identical input.

### Non-goals

These are refused on purpose. Each one would need a runtime that every page pays for.

- Client-side routing. Every navigation is a document load.
- Request-time server rendering, streaming or server functions.
- Live components nested inside lists rendered in the browser ([section 11.2](#112-client-lists)).
- A global state library with selectors, middleware or time travel.
- Hydrating components from another framework.
- Image optimisation ([section 15.2](#152-assets)).
- A plugin ecosystem (not in version 1).
- Markdown and MDX (not in version 1). Convert Markdown at build time with any library and insert the result with `raw()` ([section 7.4](#74-children-and-escaping)). Components inside Markdown are not supported.

Applications that are mostly client state, such as editors and dashboards, are the wrong fit. Use a client framework for those. Such an editor may show StatoSphere components inside its own page ([17.10](#1710-mounting-in-an-editor)); the editor itself stays in its framework.

## 3. Glossary

| Term             | Meaning                                                                                                                          |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Static component | A component with no client code. Compiles to HTML only                                                                           |
| Live component   | A component that uses state, a handler, `$effect`, `$client`, `$resource`, a live prop, a live context or a store                |
| Root             | The single host element a live component returns. Carries `data-c`                                                               |
| Instance         | One root in a page. Each instance has its own state                                                                              |
| Rune             | A compiler keyword starting with `$`. It is a global the compiler rewrites and never a runtime function                          |
| Client code      | Code that runs in the browser: handlers, reactive expressions, `$effect` and `$client` bodies                                    |
| Server code      | Everything else in a component. Runs once, at build time                                                                         |
| Binding          | A JSX attribute or child expression that reads state. Re-evaluated in the browser when that state changes                        |
| Derived constant | A `const` in a component body declared with `$derived(…)`                                                                        |
| Live prop        | A prop to which some parent passes state, so that it follows the parent ([section 8.12](#812-live-props))                        |
| Branch           | One side of a conditional on state. Outside the document while its condition is false ([section 8.7](#87-conditional-rendering)) |
| Capture          | A build-time value that client code reads. Serialised into the HTML                                                              |
| Marker           | An attribute the compiler adds so client code can find an element (`data-r`)                                                     |
| Flush            | Running the bindings and effects whose state changed                                                                             |
| Attach           | Running a live component's client function on a root. Happens once per instance                                                  |
| Page entry       | The small script the build writes per page to import and attach that page's live components                                      |
| Chunk            | One built JavaScript file                                                                                                        |
| Projection       | A filter, sort or slice over a build-time array, driven by state ([section 11.1](#111-projections))                              |
| Client list      | A list whose source array is state, so rows are created in the browser ([section 11.2](#112-client-lists))                       |
| Behaviour        | A hand-written client module attached to an element ([section 14](#14-behaviours-the-escape-hatch))                              |
| Library          | A set of components built once, without pages, for another program to render ([section 17.8](#178-libraries))                    |
| Mount            | A component rendered in the browser by an editor, which updates and removes it ([section 17.10](#1710-mounting-in-an-editor))    |
| Hole             | An element of a mount whose content belongs to the editor                                                                        |

## 4. At a glance

Source:

```tsx
export function Counter({ start = 0, step = 1 }: { start?: number; step?: number }) {
  let count = $state(start);

  return (
    <div class="counter">
      <button aria-label="Decrease" onClick={() => (count -= step)}>-</button>
      <output>{count}</output>
      <button aria-label="Increase" onClick={() => (count += step)}>+</button>
    </div>
  );
}
```

Used on a page as `<Counter start={5} />`, the build writes this HTML:

```html
<div class="counter" data-c="c" data-p="[5,1]">
  <button aria-label="Decrease" data-r="c0">-</button>
  <output data-r="c1">5</output>
  <button aria-label="Increase" data-r="c2">+</button>
</div>
```

This chunk (shown unminified):

```js
export default (r) => {
  const [a, s] = JSON.parse(r.dataset.p);
  let c = a;
  const o = r.querySelector("[data-r=c1]");
  const u = () => { (o.childNodes[1] ? o : o.lastChild || o).textContent = c; };
  r.addEventListener("click", (e) => {
    const t = e.target;
    if (t.closest("[data-r=c0]")) { c -= s; u(); }
    else if (t.closest("[data-r=c2]")) { c += s; u(); }
  });
};
```

The two buttons handle the same event, so they share one listener on the root ([9.2](#92-what-the-compiler-does-for-you)).

And this page entry in `<head>`:

```html
<script type="module">
import a from "/_stato/counter-4F1A2B3C.js";
const M = { c: a };
for (const r of document.querySelectorAll("[data-c]"))
  try { M[r.dataset.c](r); r.dataset.enhanced = ""; } catch (e) { reportError(e); }
</script>
```

Nothing else ships. A page without `<Counter>` gets none of it.

## 5. Project layout, config and CLI

### 5.1 Layout

```
stato.config.ts
tsconfig.json
public/                 copied to the output unchanged
src/
  pages/                routes (section 6)
    _layout.tsx
    index.tsx
    404.tsx
    blog/[slug].tsx
    sitemap.xml.ts
  components/           by convention only
  stores/               by convention only
```

Only `src/pages/` and `public/` have meaning to the framework. Everything else is reached through imports.

### 5.2 `tsconfig.json`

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

`types: ["statosphere"]` declares the runes as globals and the JSX element types. `strict` is required: the compiler reads types to decide what to serialise ([section 8.8](#88-captures)).

### 5.3 `stato.config.ts`

```ts
import { defineConfig } from "statosphere";

export default defineConfig({
  site: "https://example.com",
});
```

| Option           | Default       | Meaning                                                                                                  |
| ---------------- | ------------- | -------------------------------------------------------------------------------------------------------- |
| `site`           | required      | Absolute origin. Used for canonical URLs, the sitemap and redirect stubs                                 |
| `base`           | `"/"`         | Path prefix when the site is served from a subfolder                                                     |
| `srcDir`         | `"src"`       |                                                                                                          |
| `outDir`         | `"dist"`      |                                                                                                          |
| `publicDir`      | `"public"`    |                                                                                                          |
| `assetsDir`      | `"_stato"`    | Folder inside `outDir` for hashed chunks, CSS and assets                                                 |
| `urls`           | `"directory"` | `"directory"` writes `about/index.html`; `"file"` writes `about.html` ([section 19.1](#191-host-levels)) |
| `scripts`        | `"modules"`   | `"modules"` or `"inline"` ([section 17.5](#175-inline-scripts-mode))                                     |
| `entry`          | `"inline"`    | `"inline"` or `"file"` ([section 17.3](#173-page-entry))                                                 |
| `css`            | `"split"`     | `"split"` or `"site"` ([section 15.1](#151-css))                                                         |
| `target`         | `"es2022"`    | Passed to esbuild                                                                                        |
| `csp`            | see 17.6      | Content Security Policy directives, each a string or `false` to remove it, or `false` for no policy      |
| `budgets`        | see 25        | Byte limits the build warns about. A key left out keeps its default                                      |
| `redirects`      | `{}`          | Map of old path to new path or URL                                                                       |
| `links`          | `"error"`     | What to do about a broken internal link: `"error"`, `"warn"`, `"off"`                                    |
| `load`           | see 10.3      | `{ visibleMargin, idleTimeout }`: a margin in the syntax of `IntersectionObserver`'s `rootMargin` (lengths in `px` or `%`), and a whole number of milliseconds of at least 0 |
| `speculation`    | `false`       | Emit Speculation Rules so supporting browsers prefetch same-site links: one inline rule on every page, for links under `base`, at `moderate` eagerness. A build only |
| `esbuildPlugins` | `[]`          | Extra esbuild plugins, for CSS preprocessing, asset loaders and modules they write ([section 16.1](#161-shape)). They run after the StatoSphere plugin |
| `workers`        | `"auto"`      | The most render workers a build opens, a whole number of at least 1. `"auto"` allows one per processor less one ([section 17.1](#171-steps)) |
| `library`        | none          | Builds a library instead of a site: `{ entries, mount }` ([section 17.8](#178-libraries)) |

The config file is bundled with esbuild on its own, before the site's builds, so it may be TypeScript.

### 5.4 CLI

| Command                | Does                                                                                              |
| ---------------------- | ------------------------------------------------------------------------------------------------- |
| `stato dev`            | Starts the dev server ([section 18](#18-dev-server))                                              |
| `stato build`          | Writes `outDir`. Prints a size report per page. Exits non-zero on any error                       |
| `stato preview`        | Serves `outDir`. `--level 0`, `1` or `2` emulates a host level ([section 19.1](#191-host-levels)) |
| `stato look [path…]`  | Opens built pages in a browser of this computer and reports what goes wrong in them |
| `stato check`          | Runs TypeScript diagnostics and the compiler's diagnostics without writing output, over every module of the site, used or not |
| `stato guide [topic]`  | Prints the documentation that ships with the package: a topic, or a diagnostic code such as `SS1102` |
| `stato explain <name>` | Prints one component's server module, client module, markers and captures. Answers "what ships?"  |

Common flags: `--config <path>`, `--port <n>`, `--host <addr>`, `--report json` (machine-readable build report, [section 17.7](#177-report)). `stato build` also takes `--verbose` ([section 17.7](#177-report)), `--sourcemap` ([section 16.7](#167-source-maps)) and `--emit` ([section 19.3](#193-the-deploy-manifest)). For a library it takes `--watch` too, and refuses `--emit` ([section 17.8](#178-libraries)). A command refuses a flag or a name that does nothing for it. `stato --help` lists the commands with their flags and `stato --version` prints the version.

**`stato check`** reads every `.ts` and `.tsx` module under `srcDir`, also a component no page uses yet, because an author who writes the component first must not be told that it is right. Test files (`*.test.ts`, `*.test.tsx`) and declaration files are left to TypeScript. A module that only a test imports is read, because a component is often written with its test before a page uses it. A build compiles only what its pages reach. A module is not left at its first error: every error that does not follow from another is reported in one run. Errors that only the client build can find come after the others are fixed. It renders no page, so what a render or the finished files show is left to the build and to `renderPage`: an error that a page throws, a refusal that needs the values of a use, and every `2xxx` and `3xxx` code but `SS2001`. When the package is not installed in the project, that is the one error printed.

`stato check --report json` prints one object on standard output and nothing on standard error: `{ "ok": boolean, "diagnostics": [...] }`. Each entry has `code` (`"SS1102"`, `"TS2322"` or `null`), `severity`, `file`, `line`, `column`, `endLine`, `endColumn`, `message`, `fix`, `guide` (the command that explains the code) and `docs`; what does not apply is `null`. The exit code is the same with and without it.

**`stato look`** shows what only a browser can. It serves `outDir` on a free port of `localhost`, at host level 2, or at level 0 with `urls: "file"`, opens each path in one headless browser, and ends by itself. With no path it opens every page of the manifest and takes no pictures. With paths it opens those, and writes a picture of the whole page for each to `node_modules/.cache/statosphere-look/`, whose path it prints. That folder is beside the cache of the build, which `stato check` and `stato build` empty. The pages of the manifest are the HTML files the build wrote, without the 404 page and the redirect stubs, in the order of their addresses. Each is opened as by a new visitor, with nothing stored. A site with a `base` is served under it, and its paths are given with it. It needs a build and refuses a library.

- It takes a page as a visitor would: it waits until the page has loaded, scrolls to the end and back, so that what loads when `"visible"` starts, and waits until nothing is requested any more, for at most 5 seconds. A page that has not loaded after 10 seconds is a problem, and one that is not done after 30, because a script on it never returns, is a problem and is left. It scrolls through at most 60 windows, and a picture is at most 16384 pixels high.
- For each page it reports: a status other than 200; an uncaught error, a rejected promise and a `console.error`, with the place in the source where a map says so; a request that failed, with its status; what the security policy blocked; a live component or a behaviour that did not start, by its name, except one that waits for `"interact"`, for a media query that does not match, or with `"visible"` in a place that is not shown, such as a closed dialog; and a page wider than the window, with the first element that sticks out. A request to another origin that fails is a note and not a problem, because the computer may have no network. The request for `/favicon.ico` that a browser makes by itself is left out.
- It exits with 1 when a page has a problem, and with 0 when none has. A page without a problem is one line.
- `--width <n>` sets the width of the window, from 200 to 10000 and 1280 by default; the height is 800. `--report json` prints `{ "ok": boolean, "pages": [{ "url", "status", "problems": [{ "kind", "message" }], "notes": [], "waiting": [], "picture" }] }` on standard output and nothing else. `waiting` names the components that wait for the visitor.
- The browser is the Chrome, Edge or Chromium that is installed, or the program that `STATO_BROWSER` names. It runs with an empty profile in a temporary folder, which is removed at the end, and is driven over a pipe, so no port is open to it. StatoSphere brings and downloads none: without one the command is an error that says how to name one. It uses no package. The browser always runs with its sandbox. Where the system does not allow one, for the user `root` or on a Linux that restricts it, the command is an error that says what to do.

`stato look <file>` runs **visits**: what someone does on the pages, written in a module. A name that ends in `.ts`, `.mts`, `.js` or `.mjs` is such a file, relative to the current folder. One that starts with `/` is a file when there is one at that path, and an address of the site otherwise. It is run as Node runs it, with types stripped.

```ts
import assert from "node:assert/strict";
import type { Visitor } from "statosphere";

export async function theme({ open }: Visitor) {
  const page = await open("/", { width: 390 });
  await page.click("Dark theme");
  assert.equal(await page.run(() => document.documentElement.dataset.theme), "dark");
  await page.picture("dark");
}
```

- Every exported function is one visit, named by its export. Each starts with nothing stored, four run at once, in the order of their names, and one that fails does not stop the others. One that has not ended after 60 seconds has failed, and so has one with an action that nothing awaits. A visit that throws has failed, and its message is printed. `stato look visits.ts theme` runs only the visits named after the file.
- `open(path, options?)` opens a page and resolves when it has loaded and nothing eager or `"idle"` is still to start. Pages one visit opens share their storage, as tabs do. Options: `width` (1280, or `--width`), `script: false` for a browser without script, `dark: true` for a system set to dark, `storage` and `session`, objects of texts put in `localStorage` and `sessionStorage` before the page's first script.
- `click(target)`, `hover(target)`, `focus(target)` and `fill(target, value)` act as a visitor does, with real mouse and keyboard events, after they scroll the target into view. `fill` replaces the text of a field, chooses the option of a `<select>` by its value or its text, and sets fields such as `type="date"` and `type="range"`. `press(key)` takes a key such as `"Escape"`, `"ArrowRight"`, `"Shift+Tab"` or `"a"`, and `type(text)` types into what has the focus.
- A target is the accessible name of an element that a visitor can operate, whole and with upper and lower case, as the browser computes it: `"Add to basket"`. `{ name, role }` narrows it, and `{ css }` takes a selector. An action waits up to 5 seconds for one visible target. None, or more than one, is an error that lists the names on the page, or the elements that match.
- `text(css?)` gives the visible text of an element, or of the page. `run(fn, ...args)` runs a function in the page, whose arguments and result are JSON, and `until(fn, ...args)` repeats it until it gives a true value, for at most 5 seconds. A function sees nothing of the module around it.
- `answer(url, { status, body, type })`, which the visitor has beside `open`, answers every request of the visit whose address starts with `url`, also of another origin; `status: 0` fails it as a broken network does. `go(path)`, `reload()` and `back()` move the page. `scripts()` lists the script files requested so far, so that a visit can prove what loads late. `picture(name?)` takes a picture of the whole page.
- After each action the page has shown its result, so nothing needs a pause.
- The problems of every page a visit opened are reported as for a page above, and fail the visit. A request that `answer` answered is none, and neither is the message the browser itself writes for it. A component that waits for `"visible"` counts as waiting, because a visit does not scroll through the page.
- A visit is one line, `ok  theme` or `--  theme`, with its problems and pictures. With `--report json` the object has `visits` in the place of `pages`, each with `name`, `problems`, `notes` and `pictures`, and what the file itself prints goes to standard error.
- `alert`, `confirm` and `prompt` are answered with OK and noted. A page that asks before it is left is left.

**`stato guide`** needs no project, no config and no network. With no argument it prints an overview and the list of topics. `stato guide <topic>` prints one topic, `stato guide <code>` what a diagnostic means, code that is refused and the same code accepted, and `stato guide errors` every code with its title. Upper and lower case are the same. A name it does not know is an error that lists the topics. The text is Markdown in `docs/guide/` of this repository and is in the package, so it always describes the version that is installed. A topic is at most 6 KB and a code at most 2 KB, so that a program that reads them can afford to. The tests compile the code they show. `stato explain` with a code says to use `stato guide`.

`stato dev` defaults to `--port 5173` and `--host localhost`, and checks the `Host` header of every request by the rule below. A `--host` other than `localhost` prints a warning that source is exposed to the network. A port in use is an error.

`stato preview` defaults to `--port 4173`, `--host localhost` and `--level 1`. It serves the site below `base`, prints the address with it, and at every level answers `/`, and the base without its last slash, with a `302` to the base. On `localhost` it listens on both `127.0.0.1` and `::1`. With `--host`, a request whose `Host` header names another host is refused: `--host localhost` accepts `localhost`, `127.0.0.1` and `[::1]`, and `--host 0.0.0.0` or `--host ::` accepts those and the addresses of the machine's own network interfaces, so another device on the network can open the preview by IP address.

`stato explain <name>` takes a component's name, or `<file>#<name>` when two components share it. It takes `--config`. A behaviour is not a component and is not explained. A name that is unknown or ambiguous is an error that lists the candidates as `<file>#<name>`. Where one file declares the name twice, the first in source order is explained and a note on standard error says so. The command does not render. It prints these parts in this order, each under a line `== <title> ==`:

| Title       | Holds                                                                                                                  |
| ----------- | ---------------------------------------------------------------------------------------------------------------------- |
| `component` | The file, the name, the id, and `live` or `static`                                                                     |
| `markers`   | One line per marker: its number, the tag, and `binding`, `handler`, `ref`, `row` or `branch` for its uses              |
| `captures`  | One line per capture: its slot, its scope and the expression as written, or a context and its fields, `box { unit }`   |
| `server`    | The server module as a build emits it, before esbuild                                                                  |
| `client`    | The client module, for a live component                                                                                |

The binary is `stato`. An unrelated npm package already owns the name `stato`, so `npx stato` would run that package. The `statosphere` package therefore also exposes a `statosphere` binary, and docs write `npx statosphere` for one-off runs and `stato` inside package scripts.

### 5.5 Starting a site

`npx create-stato-site [folder]` makes a new site. It is a package of its own, in `create-stato-site/`, with no dependencies, and has the version of `statosphere`. `npm create stato-site`, `pnpm create stato-site`, `yarn create stato-site` and `bun create stato-site` run the same program. Yarn 1 cannot take a version there: `yarn create stato-site@latest` looks for a program of that name. `npx create-stato-site@latest --pm yarn` works with every Yarn.

It asks five questions, and a flag answers each: the folder; `--starter`; `--style`, plain CSS files or Tailwind CSS 4; `--tests` or `--no-tests`; and `--pm`, npm, pnpm, yarn or bun, where the first choice is the one that started it. `--yes` takes the first choice of each. It writes nothing before the last answer, and refuses a folder that holds anything but `.git`. Then it installs, unless `--no-install` is given. Without a terminal to ask in, a missing answer is an error.

| Starter | Holds |
| ------- | ----- |
| `static` | A home page and a 404 page, with no script |
| `interactive` | A counter, a converter and a list to search on the home page |
| `routes` | Also an about page, a list of notes and a page for each note |
| `store` | Also notes the visitor saves, in a store that persists |

Each starter builds on the one before it. The name of the package and the title come from the folder. A failed install leaves the files, says so and exits with 1, as does every refusal.

A site gets the settings its package manager needs: for pnpm, a `pnpm-workspace.yaml` that lets esbuild run its install script; for yarn, `nodeLinker: node-modules` and an empty `yarn.lock`, which keeps the site a project of its own when a folder above it is one. Nothing weakens a check of the package manager: Yarn 4 refuses a package younger than a day, also a new version of `statosphere`. Yarn 4.14 and older versions of Yarn 4 cannot install TypeScript 7, which they patch in a way that fails, so a site needs Yarn 1 or a later Yarn 4: 4.19 works.

The `tsconfig.json` of every site gives `src/` the short name `@/`, so `@/components/card` is `src/components/card.tsx` from any folder.

Where a name fits several keys of `paths`, the one with the longest text before its `*` counts. Two keys can agree there, as `lib/*` and `lib/*x` do: then the longer key counts, as in esbuild, which bundles the module. TypeScript takes the first of them for the types. A change of `paths` counts in dev at the next change of a file, also where it is made in a config that the `tsconfig.json` of the site extends.

Every site has an `AGENTS.md` of three lines for coding agents, which names `stato guide`, `stato check` and the tests and says that the compiled code of the package is not documentation, and a `CLAUDE.md` that only includes it. They hold no knowledge of the framework, which would go out of date in the site; `stato guide` does.

With tests, the site has a test for every component and for every page of its build, run by Node's test runner, with `jsdom` for what happens in the browser. Node runs the site and its tests under every package manager.

## 6. Pages and routing

### 6.1 Files to routes

Routes come from files under `src/pages/`. A name starting with `_` is never a route, and neither is a `.client.ts` file, which is a behaviour ([section 14](#14-behaviours-the-escape-hatch)).

| File                            | Route                       | Output (`urls: "directory"`) | Output (`urls: "file"`) |
| ------------------------------- | --------------------------- | ---------------------------- | ----------------------- |
| `index.tsx`                     | `/`                         | `index.html`                 | `index.html`            |
| `about.tsx`                     | `/about/`                   | `about/index.html`           | `about.html`            |
| `blog/index.tsx`                | `/blog/`                    | `blog/index.html`            | `blog/index.html`       |
| `blog/[slug].tsx`               | `/blog/<slug>/`             | `blog/<slug>/index.html`     | `blog/<slug>.html`      |
| `docs/[...path].tsx`            | `/docs/<a>/<b>/…/`          | `docs/<a>/<b>/…/index.html`  | `docs/<a>/<b>.html`     |
| `404.tsx`                       | none                        | `404.html`                   | `404.html`              |
| `sitemap.xml.ts`, `feed.xml.ts` | `/sitemap.xml`, `/feed.xml` | the same path                | the same path           |
| `r/[name].json.ts`              | `/r/<name>.json`            | `r/<name>.json`              | the same path           |
| `docs/[...path].md.ts`          | `/docs/<a>/<b>.md`          | `docs/<a>/<b>.md`            | the same path           |

Two files have the same route when their route patterns are equal once every param name is replaced by one placeholder: `about.tsx` and `about/index.tsx`, `[slug].tsx` and `[id].tsx` in one folder, or `[slug].json.ts` and `[id].json.ts`. Two files with the same route are an error (`SS2001`).

Route order is the order of routes by source file path, compared by UTF-16 code unit.

A catch-all may stand in any folder of a route, for a page and for a non-HTML route: `docs/[...path]/edit.tsx` is `/docs/<a>/<b>/edit/` and `docs/[...path]/meta.json.ts` is `/docs/<a>/<b>/meta.json`. It takes at least one part of the address, and every part the segments before and after it leave. Where an address matches several routes, they are compared part by part from the left: a static segment wins over a param, and a param over a catch-all. So `/docs/a/edit/` belongs to `docs/[...path]/edit.tsx` and not to `docs/[...path].tsx`. Of two that are still equal, which only an extension can tell apart, the first in route order is taken.

Only `404.tsx` at the top of `src/pages/` is the not-found page. A `404.tsx` in a folder, such as `blog/404.tsx`, is an ordinary page with the route `/blog/404/`.

### 6.2 Page modules

A page module default-exports a component. It receives `params`, `props` and `url`:

```tsx
export const paths = async () => {
  const posts = await loadPosts();
  return posts.map((post) => ({ params: { slug: post.slug }, props: { post } }));
};

export default function Post({ props }: PageProps<typeof paths>) {
  return <article>{props.post.title}</article>;
}
```

- A dynamic route (`[x]` or `[...x]`) must export `paths`. It returns every instance to build. A missing `paths` is `SS2002`. Two entries with the same params are `SS2003`, and so is a page whose output file is the output file of another page or of a non-HTML route.
- Output files are compared without regard to case, on every system, for pages and non-HTML routes alike: `Button.json` and `button.json` are one file on Windows and macOS, so they are `SS2003` on Linux too, and a build does not depend on the machine. The message says that the two differ only in case. A route with no param is compared as well, such as `about.tsx` beside `About/index.tsx` with `urls: "directory"`.
- `paths` runs once per build. `props` is passed by reference and is never serialised unless client code reads it.
- A catch-all param is a string with `/` separators. An empty catch-all value is refused, so `docs/[...path].tsx` never builds `/docs/`; that page is `docs/index.tsx`.
- A param value must be a valid URL path segment. A file name holds the param as written; only links percent-encode it. A file server decodes the request path before it looks the file up, so an encoded file name would never be found.

### 6.3 Layouts

`_layout.tsx` wraps every page in its folder and below. Layouts nest from the root down. The root layout renders the whole document:

```tsx
import { Head } from "statosphere";
import "./site.css";

export default function Root({ children, url }: LayoutProps) {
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

The build writes `<!doctype html>` and injects into `<head>`, in this order: the CSP `<meta>`, hoisted `<Head>` content, the `reflect` script of a store ([13.3](#133-stores)), stylesheet links, `modulepreload` links, the page entry and the speculation rules. A page with a stylesheet link, the author's included, and an inline module entry also gets a script at the end of `<body>` that waits for the stylesheets ([17.3](#173-page-entry)), and so does one with `scripts: "inline"` whose layout or body links a stylesheet itself. The author's `<meta charset>` and viewport tags stay first. The injected tags follow them and come before the rest of the author's head content, so the policy is in force before any author script or stylesheet. The root layout file must write `<html>`, `<head>` and `<body>` itself, with `<html>` as the outermost element. A root layout that does not is `SS2004`, and so is one whose `<head>` is rendered by a component the layout calls.

### 6.4 `<Head>`

Any component may contribute to the document head:

```tsx
<Head>
  <title>{post.title}</title>
  <meta name="description" content={post.summary} />
  <link rel="canonical" href={url.href} />
</Head>
```

Later contributions replace earlier ones with the same identity: `<title>`, `<meta>` by `name` or `property`, `<link rel="canonical">`. Everything else is appended in render order. "Later" and "render order" mean document order, not the order in which `async` components finish. `<Head>` is server-only and cannot contain bindings (`SS1030`).

### 6.5 Non-HTML routes

A `.ts` file whose name carries another extension default-exports a function returning a `string` or `Uint8Array`. It receives `{ routes, site }`, where `routes` lists every built page as `{ route, url, params }`: the route pattern, the page's URL with `base` applied in the link form of the `urls` mode, and its params. Entries are in route order, then in `paths` order. This covers sitemaps, feeds and `robots.txt`. `404.html` is not a page of `routes`, and neither is a file of a non-HTML route.

A non-HTML route may be dynamic. A folder name may be a param, as for a page, and so may the part of the file name before the extension: `r/[style]/[item].json.ts`, `docs/[...path].md.ts`. The rules of a dynamic page hold ([6.2](#62-page-modules)):

```ts
export const paths = () => items.map((item) => ({ params: { name: item.name }, props: { item } }));

export default ({ props }: { props: { item: Item } }) => JSON.stringify(props.item);
```

- It must export `paths` (`SS2002`), which runs once per build and returns every file to build. Its params take the values a page's take. Two entries with the same params, or a file that is the output file of another route, with case set aside, are `SS2003`. A `paths` of a route with no param is not called.
- The function receives `params` and `props` beside `routes` and `site`, once for each entry. With no param, `params` is empty and `props` is `undefined`. Each call has a `routes` of its own, so a function that sorts or changes it does not change what another call gets.
- A catch-all param is a string with `/` separators, and the extension follows its last part: `{ path: "forms/next" }` of `docs/[...path].md.ts` is `/docs/forms/next.md`.
- The extension is the text after the param, from its first dot. A name with a param and no extension, such as `[slug].ts` or `[...path].ts`, is no route, as `helper.ts` is none. In any other place of a file name `[x]` is plain text, as it is in the name of a page.
- The dev server gives an address first to a non-HTML route that builds it, then to a redirect, then to a page.

### 6.6 Links and redirects

- Links are plain `<a href>`. There is no link component.
- With `links: "error"`, an internal `href` or `src` that starts with `/` fails the build (`SS2010`), naming the page and the attribute, unless it matches a page, any other file the build writes (a non-HTML route, a file under `assetsDir`, `404.html`), a public file or a redirect. The query string and the fragment are removed before the comparison, and a fragment is not checked. A page link without its trailing slash, such as `/about`, matches the page `/about/`.
- With `urls: "file"`, the build rewrites internal page links in server-rendered `href` attributes to `/` plus the page's file name ([6.1](#61-files-to-routes)), so `/` becomes `/index.html` and `/blog/` becomes `/blog/index.html`. `/blog` without the slash is rewritten the same way. A link that already names the file of a page, such as `/blog/first.html`, stays as it is, and so does one that has the form of a non-HTML route, such as `/docs/start.md` with `docs/[...path].md.ts`. A query string and a fragment are kept.
- `base` is prepended to internal URLs in server-rendered attributes and to every URL the build emits. URLs set by client code are not rewritten; pass the base in as a prop where one is needed.
- Each `redirects` entry writes a stub HTML file at the old path containing `<meta http-equiv="refresh">` and a canonical link, so redirects work on any host. The entry is also listed in the manifest for hosts that can send a real `301` ([section 19.3](#193-the-deploy-manifest)).
- The old path starts with `/`, has no query or fragment, and is one path: a `*`, or a part that starts with `:`, is refused. The new one is a path that starts with `/` or an `http:` or `https:` URL. `/old/` is written to `old/index.html`, a path that ends in `.html` to that file, and `/old` to `old/index.html`, or to `old.html` with `urls: "file"`. A redirect with the path of a page or of another file the build writes, or one that leads back to itself, is an error in the config. One to a path the build does not write is a broken link of the stub (`SS2010`). A character outside ASCII is percent-encoded wherever the new address is written.
- With `urls: "file"`, a link to a redirected path is rewritten to the stub's file, and the stub points at the new page's file. With `--emit redirects` there is no stub, so such a link keeps the old path. The dev server answers an old path with a redirect, and shows the config error for one that is the path of a page or of a non-HTML route with no parameter; the paths of the others are known only to the build.

### 6.7 Languages

There is no built-in internationalisation, and routing does not know about languages. The supported pattern is a `[locale]` folder, `paths` returning one entry per language, and a build-time context ([section 13.1](#131-build-time-context)) carrying the strings. A page writes its alternate links as `<link rel="alternate" hreflang="…">` in `<Head>` ([6.4](#64-head)).

## 7. Components and the JSX dialect

### 7.1 Components

A component is a function from props to JSX. It may be `async`. Components are used only through JSX; calling one as a plain function is unsupported, because the compiler threads a hidden render context through JSX calls.

A component is **live** when its body declares `$state`, calls `$effect` or `$client`, or uses another rune that produces client code, or writes an `on*` handler on a host element or for a component, or when it is given a handler ([9.1](#91-handlers)) or has a live prop ([8.12](#812-live-props)), reads or assigns a store ([13.3](#133-stores)), or uses a live context ([13.2](#132-live-context)). `$derived` alone does not make a component live: a derived constant that no client code reads compiles to nothing ([8.3](#83-derived-constants)). `$ref` alone does not either, and a ref that no client code reads compiles to nothing ([8.5](#85-refs)). `use` does not make a component live: the element it is written on becomes a root of its own ([section 14](#14-behaviours-the-escape-hatch)). Otherwise it is **static** and leaves no trace in the browser.

A live component:

- **must** return one host element as its root, one component, or one context provider (`SS1001`). Fragments, arrays and strings are refused, because the root is where the instance lives. What a returned component and a returned provider do is below ([a component](#a-component-as-the-root), [a provider](#a-provider-as-the-root)), and so is a component that [chooses its root](#a-root-chosen-in-the-build).
- **must** be declared at the top level of its module, and write its handlers and bindings in the JSX it returns. A live component declared inside another function, and a handler or binding on JSX outside a `return`, are refused until a milestone builds them ([section 26](#26-milestones)).
- **must not** be `async` if client code reads a value computed after an `await` that the compiler cannot capture (`SS1002`). Awaiting and then capturing a plain value is fine. The rule is decided by type: `SS1002` is client code reading a build-time value whose static type has a `then` property.
- may accept `children` and other JSX-valued props. These are rendered at build time and placed as opaque HTML. Client code cannot read them (`SS1003`). The rule is decided by type: `SS1003` is a capture whose type holds `Html`, the type of rendered JSX.

#### A component as the root

```tsx
export function IconButton({ icon, ...rest }: IconButtonProps) {
  let hits = $state(0);
  return <Button {...rest} title={`${hits} clicks`} onClick={() => (hits += 1)}><Icon name={icon} /></Button>;
}
```

A live component may return another component. The element that component writes is then the root of both, and two instances live on it: the **outer** one, which returns the component, and the **inner** one.

- The inner component may be live or static, may be in another module, and may itself return a component, to any depth. The outer one passes it props, state, handlers and children by the rules of [8.12](#812-live-props) and [9.1](#91-handlers), as it does to any child.
- Each instance keeps its own state, handlers and effects. Client code is not merged: the chunk of the outer component imports the attach function of the inner one and calls it last, on the same element. The inner instance therefore attaches after the outer one and its effects run first when the outer one passes it a value. Where the inner component can be one of several, by what a use gives, a page loads the attach functions of those that it renders and of no other: a use on another page adds neither code nor an import to it.
- The root carries the id of the outermost component as `data-c`, and those of the inner ones as `data-b`, the nearest first. The captures of an inner component are in `data-p-<id>`, with its id in lower case.
- `load` belongs to a usage of the outermost component and starts all of them together. `load` on the tag a live component returns is refused.
- The compiler must find the component that is returned: a tag it cannot follow is `SS1001`, and so is `<Head>`, which writes no element. Where that component [chooses its root](#a-root-chosen-in-the-build), the outer one imports the attach functions of all its forms, and each looks at the id on the element.
- A use that passes no state and no handler, to a component with no other client code, has no instance: the returned component stands there as its own markup, and may give several elements or none, whatever another use passes.
- The element is shared where the text shows that the returned component writes one of its own. A static one may give back something else: nothing, a text, a list, several elements, the element of another live component, or, between its tags, an element that the outer component binds. Where its text and what the outer one puts between the tags show that, or do not rule it out, the outer one has [no element of its own](#a-provider-as-the-root). Where the static one chooses by a prop, `show ? <div>{children}</div> : null`, the text of the use counts: `<Maybe show>` gives one element, `<Maybe show={flag}>` may give nothing. One that returns itself gives what its other results give. A live one may be on one element several times, because it returns itself, returns one that comes back to it, or is given to itself: `depth > 0 ? <Tree depth={depth - 1} … /> : <li>…</li>`. Each instance runs once, from the outside in. Where it has first values or elements of its own on that element the script could not tell the instances apart, and the build stops with an error that names it (to be confirmed by the owner). Where the outer one hands its own prop on, `<Maybe show={props.show}>`, each use of the outer one settles it: those that come to one element share it, and those that come to something else have the template. One use never changes another: a static component that stands between two live ones is live only there, and plain HTML in every other use.
- A value that the returned component is given, `{render}`, or that a call gives, `{render(props)}`, is taken for one element. What it holds is known only at build render. More or less than one host element there, an element that is already the root of another live component, and two components that both provide a live context on the one element are build errors that name both components. They have no `SS` code.

#### A provider as the root

```tsx
export function Root({ children }: { children: Children }) {
  let open = $state(false);
  return <Menu.Provider value={{ open }}>{children}</Menu.Provider>;
}
```

A live component may return a context provider, of a live context or of one of the build. It then has no element of its own, and what it writes stands in the page as its children wrote it: no element is around them.

- Where the provider holds one host element and nothing else, `<Tabs.Provider value={{ tab }}><div>…</div></Tabs.Provider>`, that element is the root and nothing is added. Providers directly inside each other count as one.
- In every other case the build writes one empty `<template>` before the first child, and it is the root of the instance: it carries `data-c`, `data-p`, `data-o` and `data-x` as an element would. The **scope** of the instance is what follows it, up to the end of the element around it. An element is found by walking back from it, over its earlier siblings and then its parent, to the first such template of the component or context asked for.
- A scope that opens inside another scope of the same component or context ends with a second `<template>`, whose `data-x` holds the ids that end, each after a `/`. The build writes it only there. So roots may nest, stand beside each other, twice on a page, and in the children of one another.
- A live component that returns a component with no element of its own has none either: `<AlertRoot>` that returns `<Root>`. Each writes its template. So has one that returns a static component which passes on several things, `<Menu><Trigger /><Content /></Menu>` ([above](#a-component-as-the-root)).
- Its state, effects, handlers and bindings are those of any live component. An event it delegates ([9.2](#92-what-the-compiler-does-for-you)) is heard on the element around the scope.
- `load` on it is refused: nothing of it can become visible or be touched, and a provider is eager ([10.3](#103-load-strategies)).
- As a side of a branch it is `SS1120` unless it renders one element, which it never does: write an element around it. An element around it may be a side. It cannot be a row ([11](#11-lists)), for the same reason.
- It stands inside `<body>`. Directly in `<html>` it is `SS2004`: a browser moves the template into the `<head>`, where no component of the page would find it.
- What it takes: any prop, `children`, handlers and values that follow state among them. It may use them in the value of the provider, in what stands beside `{children}`, and pass them to components there.
- The template renders nothing, and structural selectors such as `:first-child` and `+` count it ([7.5](#75-reserved-attributes)). It comes first, so `:last-child`, `:not(:last-child)` and `~` see the children as they are. Where the first child matters, `:nth-child(1 of :not(template))` passes over it.

#### A root chosen in the build

```tsx
export function Badge({ render, children, ...props }: BadgeProps) {
  return render ? <Slot render={render}>{children}</Slot> : <span {...props}>{children}</span>;
}

export function FieldError({ children, ...props }: FieldErrorProps) {
  if (!children) return null;
  return <p role="alert" {...props}>{children}</p>;
}
```

A live component may choose what it returns: by `? :` and `&&` as the whole of a `return`, and by several `return` statements. Every element, component or provider it may return is one **form** of the component.

- What it chooses by is known in the build, for each use. A condition that reads state, a derived constant or a live prop is refused (`SS1900`), because the browser cannot change the root of an instance. It names the parent that passes the state. A handler prop may be tested: the build knows whether one is given.
- Each form is compiled for the root it has, as a component of its own, with an id and an attach function of its own. A page loads those of the forms it uses. In dev, an edit that gives a use another form starts it again. The first form in source order has the id the component would have alone.
- A form in which nothing is live has no id, no script and no attribute, whatever the other forms do: nothing in its JSX is bound or handled, and the component has no effect, no `$client`, no resource and provides no live context. A handler or a value that a parent passes and the form does not use is dropped, as any prop that is not read.
- A return that is no element, component or provider, such as `null`, `children`, a string or `<>{render(props)}</>`, has no instance either. Its effects do not run, and what a parent passes goes nowhere. It must not hold a handler or a binding. A component of which every return is such is `SS1001`. A live component that returns the name of an element, `const button = <Plain {...rest} />;` with `return button;`, is `SS1001` too, also where another return holds an element: the compiler follows the elements that a return holds, and the element in the constant has no place for the id. This last rule is to be confirmed by the owner.
- Where a parent passes such a use a handler or a value that follows state, the build writes one empty `<template>` in its place, which carries the mark of the parent. It is the one case in which a use of `null` adds something to the page.
- One form may have an element of its own and another none: `<Menu.Provider>` with several children, and `<div>`. What a parent passes reaches the element in the one and the template in the other. A component that returns such a component counts as one with no element in the uses that come to that form, and shares the element in the others.

#### A tag given by the user of a component

```tsx
export function Trigger({ as: Tag = Button, children, ...rest }: TriggerProps) {
  const menu = $use(Menu);
  return <Tag {...rest} aria-expanded={menu.open} onClick={() => (menu.open = !menu.open)}>{children}</Tag>;
}

<Trigger as={IconButton}>Open</Trigger>
<Trigger as="a" href="/menu">Open</Trigger>
```

A tag that is a name in the component, and not a component itself, may hold a component, the name of an element, or either: `as ?? Button`.

- In a static component, and on a tag in a live one that is given no state and no handler and is not the root, the build looks at the value when it renders. A component is called, a string is written as that element with the props as its attributes, by the rules of a spread ([7.3](#73-attribute-values)). The name is in lower case: `Object`, `SCRIPT` and `linearGradient` are errors of the build, because the rules on URLs and content go by the lower-case name. An error names the place of the tag. The type may mix both. `script` and `style` take no children this way.
- Where the tag is the root of a live component, or is given state or a handler, each value it can hold is a form, as above. Where all of them are names of elements there is one form, by the rules of a union of names below. The compiler finds them in the whole site: the components and the string literals that the name can stand for by its own text, its default included, and those that a parent writes for the prop, through any number of components that pass the prop on.
- Where a component has several such tags, only the values that some use gives together make a form, a default included where the use gives none. The compiler follows each use on its own. Two values it knows, that arrive together from a use it could not follow, are a build error at render that names both.
- Everything the outer component writes on the tag reaches the component it holds by the rules of [8.12](#812-live-props) and [9.1](#91-handlers), as if the tag had been that component's name. A component that takes its props in `...rest` and spreads them on its element therefore gets attributes that follow and handlers that work.
- A value that comes another way, such as one a program gives to a component of a library or one computed by a function, is a build error at render that names the tag, the value and the values the compiler knows. It has no `SS` code. A component is known by the name it is declared with, so one that has none, `export default () => …`, cannot be given.

#### A function that gives the root

```tsx
type Render = (props: JSX.IntrinsicElements["button"]) => JSX.Element;

export function Trigger({ render, children }: { render: Render; children?: Children }) {
  const menu = $use(Menu);
  return render({ "aria-expanded": menu.open, onClick: () => (menu.open = !menu.open), children });
}

<Trigger render={(props) => <Button variant="outline" {...props} />}>Open</Trigger>
```

A component may return the result of a call of a prop, `return render({ … })`. It means what `<Render …>` would, for a tag `Render` that holds the prop, and follows the rules [above](#a-tag-given-by-the-user-of-a-component).

- The call has one argument, an object literal. An entry is an attribute, a spread is a spread, and `children` after the last spread is what stands between the tags. The function may be the prop itself, one with a default, `render = plain`, or a name that holds a choice, `const show = render ?? plain`. A choice that is called without a name, `(render ?? plain)({ … })`, is `SS1001` in a live component. A call in another form, or inside a fragment, is a value of the build, and its result has no instance ([above](#a-root-chosen-in-the-build)).
- What is given may be a component, or a function that returns JSX: written in place, held in a `const` or declared under a lower-case name, in this module or in one it is imported from. Such a function is a component when some use in the site gives it to such a call or tag, with the forms, the id and the script of one. A function in place is named after the component it is written in and the attribute, `Page$render`, and a second one of that name is `Page$render$2`, so that its id depends on that component alone. Given to nothing that is live, it stays a function and costs nothing.
- It may read what the build knows around it, such as the props of the component it is written in, which it then captures ([8.8](#88-captures)). State of that component, a derived constant and a function that reads either is refused (`SS1900`): the function has a script of its own, which nothing there reaches. A row of a client list may write one too, that reads nothing around it but names of the module: what it would read of the row or the component is `SS1310`, because the browser makes that row and has one copy of what the function makes.
- A component whose tag or call no use in the site gives a value is built all the same, so a library may hold one that its own pages do not use. A value that reaches it at render is the build error of a tag.

#### A function that is given state

```tsx
function Root({ children }: { children?: Children | ((given: { payload: string | null }) => Children) }) {
  let payload = $state<string | null>(null);
  return <div>{typeof children === "function" ? children({ payload }) : children}</div>;
}

<Root>{({ payload }) => <p>Chosen {payload ?? ""}</p>}</Root>
```

The call [above](#a-function-that-gives-the-root) may also stand as a child of an element, and the prop may be `children`, so the function stands between the tags. It means what `<Render payload={payload} />` would in that place, for a tag `Render` that holds the prop.

- The function is a component of its own, and each entry of the object is a prop of it, live where it follows state ([8.12](#812-live-props)). The build calls the function once, with the first values. A change writes only what reads it, so no element is made again and the focus stays.
- An entry whose name starts with `on` is a handler, so a function may change the state of the component that calls it, `children({ payload, onReset: () => (payload = null) })`. A function need not take every entry.
- `typeof children === "function"` and `render ? … : …` are fixed for each use. A component may take a function or plain children, and a use without a function has the script of a component that takes none. The test may stand in another component than the call: one whose tag or function no use on the site gives is compiled without it, and the build stops if a render comes there with one after all.
- This holds where the type of the call is JSX. A function that returns a string or a number is a text ([9.1](#91-handlers)).
- Where the component that calls it is live, it returns one element, whose place does not hang on state. Several elements are `SS1001`, and so is a function whose type says that it returns only a text or nothing, at the place where it is given. Where the type does not tell, as in `value as Children`, the render of the build reports `SS1001` at the call. A root chosen by what the function is given is `SS1900`. A component without a script writes whatever the function returns.
- An argument that is not one object literal is `SS1900`, and a call in a row of a client list is `SS1310`. This holds also where no use gives the function: of the two rules, the one for the row wins over the side that a use without a function has. In a component of its own that the row starts, `<Row key={item.id} item={item} draw={draw} />`, the call is chosen for each use as anywhere else.
- A function is given as an attribute. One inside an object that is spread, `const held = { draw: … }; <List {...held} />`, is not found where the script has to start what it returns, and that is `SS1001`. Write it as an attribute as well, `<List {...held} draw={held.draw} />`.
- What it reads of the component it is written in follows the rules above: what the build knows is a capture, and state is `SS1900`, also where a handler assigns it. So is a call that the browser would make of a function of that component, a prop or one written in it: in an expression that follows state, `textOf(payload)`, in a handler, or in a component that it is passed on to. Pass the function in the object. That such a call is refused is to be confirmed by the owner.

#### An element given by the user of a component

```tsx
import { Slot } from "statosphere";

export function Trigger({ render, children, ...props }: TriggerProps) {
  const menu = $use(Menu);
  return (
    <Slot of={render ?? <button type="button" />} {...props} aria-expanded={menu.open} onClick={() => (menu.open = !menu.open)}>
      {children}
    </Slot>
  );
}

<Trigger render={<a href="/menu" class="link" />}>Open</Trigger>
<Trigger render={<Button variant="outline" />} disabled={busy}>Open</Trigger>
```

`<Slot of={render}>` writes the element that `render` holds, with the attributes, the handlers and the children that `<Slot>` has. It adds no element of its own. *Each rule of this part was decided by the coordinator on 2026-12-29 and is to be confirmed by the owner.*

- **A given element is a tag and its props.** `render={<Button variant="outline" onClick={save} />}` means the tag `Button` ([above](#a-tag-given-by-the-user-of-a-component)) and two more props of `<Trigger>`, which only `<Slot>` reads. So state and handlers in the given element reach it by the rules of [8.12](#812-live-props) and [9.1](#91-handlers), through every component that passes `render` on, and in a row of a client list. The component that wrote the element does not bind it.
- **What both have is merged.** "Own" is what the given element has, and "added" what `<Slot>` has:

  | Name | Result |
  | --- | --- |
  | `class` | Both, own first, with a space between |
  | `style` | Both, by property; own wins |
  | A handler | Both run, own first. The added one does not run when `event.defaultPrevented` is then true |
  | `children` | Own when the element has any, else added |
  | Any other | Own; an own `undefined` or `null` gives way |

  So it stays when `<Slot>` changes the same name in the browser, also where the element has a value that never changes, and where one use alone has it.
  An object or an array of class names, and a `style` given as an object, are joined as the text they make. In the browser it is made where the names are written, so a value that follows state is a string or has its names written out in place, `class={{ open: count > 0 }}`; a name for such an object is `SS1900`.

  Classes are joined and nothing more: two that contradict each other both stand on the element. A component that is given `class` as a prop may settle that itself. Where both are empty the build writes no `class`, and a change in the browser may leave `class=""`. The two count as the same: only a selector for the attribute itself, `[class]`, tells them apart.
- **`of` takes a prop**, or a prop with an element for where it is not given, `render ?? <button type="button" />` or a default in the parameter. The prop holds an element or a function as in [the part above](#a-function-that-gives-the-root), which gets what `<Slot>` has, its children, state and handlers included, as its object, with nothing joined: what the function writes after `{...props}` stands. It needs no branch of its own, and may be given to a component that is itself given, and give one. The element after `??` has attributes that the module knows and nothing else: a handler, state, a value of the component, children, `ref`, `use` and `load` go on `<Slot>`. A choice between two elements is one `<Slot>` for each: `return href ? <Slot of={<a />} …> : <Slot of={<button />} …>` (`SS1900`).
- **A given component takes what `<Slot>` adds.** An attribute that follows state, or a handler, is `SS1331` at the use where the component that is given neither names that prop nor spreads its props or the rest of them, `<Slot of={<Icon />} title={label}>` or `<Trigger render={<Icon />} title={label} />` with `const Icon = () => <i />`: nothing would put it on the element. A component that takes its props whole, `(props) =>`, takes those it reads, `props.title`, and all of them where the object itself is used, `{...props}`; a rest that nothing uses takes none. Where it gives the object or the rest to a function, `<i {...pick(rest)} />`, the compiler takes all of them for used and does not look into the function: state or a handler that `pick` leaves out is lost there without a message. It holds through every component that hands `render` on, for a function as for an element, and for the element after `??` where a use comes to it. A prop that a component which is placed as a tag, `<Nav month={month} />` with `nav={Own}`, does not read is an unread prop and builds. An attribute of `<Slot>` that never changes and that the given component does not take is left out without a message: the page and the browser agree, and every part adds such names.
- **Children that change need a place.** State, a handler, a condition or a list between the tags of a part is `SS1332` where the component that is given writes no `children`, `<Trigger render={<Icon />}>{count}</Trigger>` with `const Icon = () => <i />`. In a row of a list in state it is so for a component that is placed as a tag too, since the row has to find the place of what changes; elsewhere such children are an unread prop. The message names the component to change. Children that never change are left out without a message, and so are those that a given element has its own in place of, `render={<Icon>mine</Icon>}`: they are not in the page, so nothing of them can change.
- **The rest of the props.** What the given element has comes to the component beside `render`. So a component that writes `<Slot of={render}>`, or passes `render` on, takes the rest of its props, `({ render, ...rest })`, and each one between hands it on (`SS1900`).
- **What stands last wins** between the attributes of `<Slot>` itself, as in any JSX ([7.3](#73-attribute-values)). Every form of an attribute that an element takes, a spread that a condition fills among them, `{...(soft ? { use: press } : {})}`, is taken on `<Slot>` by the same rules. `{...rest} onClick={…}` takes the place of an `onClick` in `rest`, so a component that wants both calls `rest.onClick?.(event)`. The merge is between `<Slot>` and the given element alone. An attribute that `<Slot>` leaves `undefined` counts as not given: the element keeps its own, also where that one follows state and stands before `{...props}`. Any other value there, `data-state="open"` on `<Slot>` beside `data-state={on ? "on" : undefined} {...props}` in the given component, stops the build, as it does for a spread ([7.3](#73-attribute-values)), since the later one would win in the page and the earlier one in the browser.
- **Nested**, `render={<Item render={<a href="/x" />} />}`, the inner `render` is one more prop of the element: `Item` gets it with the rest, and its own `<Slot>` writes the `<a>`.
- Where nothing follows state and no handler is given, the page holds the element as if it had been written by hand, with no script and no attribute of the compiler. Else the element is the root of the component that has the `<Slot>`, or one it binds, as an element of its own is.
- **The element stands in the use**, `render={<a href="/x" />}`. An element by a name, a choice between elements, a fragment, a text, a list or a call that gives JSX is `SS1900`, which shows the form to write; what the compiler does not see is a build error at `<Slot>`. So is an element that comes by a way the compiler does not follow, because what it adds would be lost. A choice stands around the component: `on ? <Trigger render={<a />} /> : <Trigger render={<b />} />`.
- A given element has no `load`: write it on the component (`SS1900`).
- **`ref`** on `<Slot>` holds the element where `<Slot>` is the root of its component. On a `<Slot>` elsewhere that writes another component, and on the given element, it is `SS1900`: the component that has the ref does not write the element.
- A spread in the given element is an object of the build. A name in it that `<Slot>` changes in the browser is a build error at `<Slot>`, since the browser does not see the object, unless another use writes that name on its element, so that the script takes it from the page.
- What the element after `??` has, or the one in the parameter, stays in the browser as what a given element has does, also where a component between hands it on. Two such elements that stand on the page together, in one component and for one prop, and differ in a name that both `<Slot>`s change are a build error: that attribute goes on `<Slot>`.
- **A prop that takes an element or a function** may go to `<Slot>` as it is. A component that treats the two apart asks for the function first, `typeof render === "function" ? render({ ...rest, children }) : <Slot of={render ?? <button />} {...rest}>{children}</Slot>`, or the same with an early `return`. A given element is an object there, never a function or a text, whether it is an element of HTML or a component, so a use that gives one never comes to the side that calls.
- A handler on `<Slot>` gets the event of its name, whose `currentTarget` is `any`: the element is not known there, and a component hands the event on to handlers typed for an element of its own, `rest.onClick?.(event)`.
- **`use`** may stand on the element or on `<Slot>`. On both it is a build error, because an element has one behaviour ([14](#14-behaviours-the-escape-hatch)). A component that is the given element gets it as the prop `use`, and one that puts it on no element is a build error too, which names the `<Slot>`: it hands it on with its rest, or writes `use={own ?? rest.use}` where it has one.
- **Several components on one element**, `render={<TooltipTrigger render={<Button />} />}`, each keep their own state and handlers ([above](#a-component-as-the-root)). They may return the same component inside. The same component with the same component on it twice, `<A render={<A render={<A />} />} />`, is a build error where it is live and has first values or elements of its own there: what it holds on the element is found by those two.
- `value` and `checked` that `<Slot>` binds are `SS1900` where the element has one of its own that the script reads: a visitor's input is written back to one state.
- **`Slot` is known by its import** from `statosphere` in the module that writes it. `<stato.Slot>`, an export of it and a use as a value are `SS1900`. A `<Slot>` written in a row of a client list itself has no attribute that follows the item or state (`SS1900`): the component that has the `<Slot>` stands in the row.
- A prop that reaches `of` is not also placed as `{render}` in the same component (`SS1900`), since there it would lack what is added.
- The compiler does not make a control of an element that is none: `type`, `disabled`, `role`, and Enter and Space on an `<a>` or a `<span>` are for the component to add.

**Tags held in a variable.** A JSX tag may be a name whose value is a host element's name:

```tsx
const Heading = isH1 ? "h1" : "h2";

<Heading class="title">{text}</Heading>
```

`<Heading>` is written as that element, with its attributes and children.

- The rule is decided by type. A tag that is a name or a property access, and not a lower-case name, is a host element when every member of its static type is a string literal, and a component when no member is. Where the name is declared does not matter: it may be a `const`, a prop or an import. A tag whose type is a type parameter is judged by its constraint, and so is a type parameter that is one member of a union.
- Such a tag is a host element for every rule. It may be the root of a live component, carry handlers, bindings, `ref` and `use`, and be a branch. A React attribute name on it is `SS1010`, and `load` on it without `use` is `SS1210`.
- A rule that reads the element's name must give one answer for every member of the type. These rules are: void elements, the children of `<style>` and `<script>`, children of `<pre>`, `<textarea>` and `<listing>` that start with an expression or a component ([7.4](#74-children-and-escaping)), URL attributes (`data` on `<object>` and `src` on a media element included), the elements where a text wrapper or a branch is refused, the already-fired and passive event rules, and `<html>`, `<head>` and `<body>` in the root layout. Members that disagree, as in `"div" | "br"`, are `SS1013`.
- A member name is written in lower case, as the HTML tables are. A name with an upper-case letter, such as the SVG name `linearGradient`, is `SS1013`; write such an element directly.
- A tag whose type is neither a union of host element names, nor a component, nor a mix of both is `SS1013`. That covers `string`, `any`, `unknown`, an error type and a type parameter with no constraint. A tag that may be a component is not a host element for these rules ([above](#a-tag-given-by-the-user-of-a-component)).
- The tag's value is a build-time value, since the browser cannot rename an element. A tag that reads state or a derived constant is refused by the rules that already cover such a read: `SS1104` when the tag is itself state or a derived constant, `SS1105` when it is a plain declaration that reads one, or the positions of [section 26](#26-milestones).
- At render the value is checked against the members of the type. Any other value takes a cast to get there, and is a build error that names the usage. It has no `SS` code.

**JSX outside a component.** A function that is not a component may return JSX that uses components, and so may a function that makes a component:

```tsx
const entry = (item: Item) => <li><Icon name={item.icon} /></li>;

const slotOf = (nodes: Node[]) =>
  function Slot({ class: name }: { class?: string }) {
    return <div class={name}>{nodes.map(entry)}</div>;
  };
```

- The expressions in such JSX are evaluated where they are written. The components in it are rendered when the HTML around it is written, as everywhere else, so a build-time context reaches them ([13.1](#131-build-time-context)).
- It is build-time code. State, a handler, a binding, `ref` and `$id()` or `$use` in such a function are refused, and a live component is still declared at the top level of its module. Using a live component there is allowed, with build-time props.
- A component that calls such a function, or reads a value that may hold components, is not known to render host elements only. A live parent then checks what it owns by asking the markup, as it does for a component that takes children ([16.4](#164-client-variant)).

### 7.2 Attribute names

Attributes use HTML's names in lowercase, not React's: `class`, `for`, `tabindex`, `playsinline`, `maxlength`. Writing a React attribute name on a host element is `SS1010`, with the correct name in the message. The React names are those in the table in `src/compiler/html-tables.ts`, such as `className` and `htmlFor`. A prop passed to a component is never `SS1010`. A name with an upper-case letter that is not in the table is left alone, because SVG has such attributes. `aria-*` and `data-*` are written as in HTML.

Event handlers are the exception: `on` followed by the event name in camel case (`onClick`, `onKeyDown`, `onPointerEnter`). The compiler lowercases the event name.

A handler's event and its `currentTarget` are typed from the name and the element: `onMouseUp` on a `<button>` takes a `MouseEvent` whose `currentTarget` is an `HTMLButtonElement`, and a handler may still name a type of its own, such as `(e: Event)` or `(e: SubmitEvent)`. A type that says more than the event's own has to give `currentTarget` too, as in `(e: Event & { target: HTMLInputElement; currentTarget: HTMLFormElement })`. The names are the events elements receive in TypeScript's DOM library, each also with `Capture`. On an HTML element any other name is a type error, in the editor and in `stato check`; the build does not refuse it. `onDoubleClick` is such an error, because the event is `dblclick`, and so is `onHashChange` on `<body>`, because only the window receives it. A site adds an event of its own, whose name must be lowercase when it is dispatched and must not end in `capture`, by declaring it:

```ts
declare namespace JSX {
  interface HandlerEvents {
    onCartAdd: CustomEvent<{ sku: string }>;
  }
}
```

### 7.3 Attribute values

The same rules apply at build time and to bindings in the browser.

| Attribute kind                               | `true`         | `false`   | `null`, `undefined` | Other             |
| -------------------------------------------- | -------------- | --------- | ------------------- | ----------------- |
| HTML boolean (`hidden`, `disabled`, `open`…) | present        | absent    | absent              | present if truthy; `hidden="until-found"` keeps its word |
| `aria-*`                                     | `"true"`       | `"false"` | absent              | string            |
| `draggable`, `contenteditable`, `spellcheck`, `writingsuggestions` | `"true"` | `"false"` | absent | string |
| `data-*`                                     | present, empty | absent    | absent              | string            |
| Everything else                              | present, empty | absent    | absent              | string            |

- HTML has no `value` attribute on `<select>` and `<textarea>`. At build time `value` on a `<select>` marks the matching `<option>` as `selected`, and `value` on a `<textarea>` is written as its text. A `<textarea>` with both `value` and children is a build error with no `SS` code.
- The four names of the third row take the words `true` and `false` in HTML, and leaving them out means something else than `false`: an image without `draggable` can be dragged ([28.2](#282-decided)).
- `hidden` takes a boolean or the word `until-found`, which hides a text that the browser's own search can still find. It is written as `hidden="until-found"`, from a constant, a computed value, a spread and a binding. Any other word is `hidden`. No other HTML boolean takes a word.
- A function is the value of a handler, of `use` and of `ref` alone. As any other attribute, written or in a spread, it is a build error with no `SS` code: an attribute is a text.
- `class` accepts a string, an array (falsy entries dropped, nested arrays flattened) or an object of `name: boolean`.
- `style` accepts a string or an object. In the object form, keys are CSS property names as written in CSS, including custom properties: `style={{ "--progress": pct }}`. A name in camel case, `backgroundColor`, is no name of CSS and the browser ignores it, so it is refused in an object written in place, on every element, with a fixed value and with one that follows state (`SS1900`). The fix gives the name: `"background-color"`, and `"-webkit-line-clamp"` for `WebkitLineClamp`. A name that starts with `--` is free. The type of `style` refuses the camel-case names of the DOM too, so an editor marks them. An entry whose key is no property name, or whose value would end its declaration or run into the next one (a `;` outside quotes and brackets, an unclosed quote, bracket or comment), is left out of the HTML, as `setProperty` ignores it in the browser. Of two entries that set the same side of the element the later one decides, in the page and after every change ([8.4](#84-bindings)). A string is written as it is.
- `key` is consumed by the compiler ([section 11](#11-lists)): it is removed from the output on every tag, components included, and is required only on the rows of [section 11](#11-lists). A `key` that reads state is refused. `ref`, `use` and `load` are reserved ([sections 8.5](#85-refs), [14](#14-behaviours-the-escape-hatch), [10.3](#103-load-strategies)).

**Spread attributes.** `{...props}` on a host element gives it the entries of an object that the build evaluates, by the table above:

- A later name wins, as in an object literal: `<a class="link" {...rest} href={to}>` takes `class` from `rest` when it holds one, and never its `href`. One name is written once. A later `undefined` removes an earlier value. An attribute written before a spread becomes a value of that object, so its character references are those of JSX ([28.2](#282-decided)).
- `children` of the object are the children of the element when none are written between its tags. A `value` written on a `<select>` marks the option among them, and one written on a `<textarea>` cannot stand beside them. A void element, `<style>` and `<script>` take no children from an object: that is a build error.
- `key` is left out. A URL attribute is checked and rewritten like a written one ([21](#21-security)), and an internal link is reported at the spread.
- These are build errors with no `SS` code, at the place of the spread, because the names are known only at render: a React name of [7.2](#72-attribute-names), an `on*` handler, `ref`, `load`, a name of [7.5](#75-reserved-attributes), a name given twice in different cases, and a name HTML does not allow. An entry that is `null`, `undefined` or `false` is no error.
- `use` in the object starts the behaviour on the element that is rendered ([14](#14-behaviours-the-escape-hatch)).
- `value` in the object of a `<select>` marks the option it names, and in that of a `<textarea>` it is the text, as a written one ([8.9](#89-form-controls)). A `<textarea>` with both a `value` and children is a build error with no `SS` code.
- A handler that a parent gives ([9.1](#91-handlers)) is no such error where the object is the component's own props: the browser attaches it.
- The browser never reads the object. A spread of the props, `{...props}`, or of a rest element of them, `{...rest}`, is bound name by name for the live props it holds ([8.12](#812-live-props)). Any other spread that reads state is refused. An attribute bound to state may stand before a spread, as in `<div data-align={align} {...rest}>`, and the object must then not hold that name: the later one would win in the build and the earlier one in the browser, so it is reported at the spread: as `SS1900`, by `stato check` too, where the object is written in the module, in the spread itself or in a constant, and else as an error of the build with no `SS` code, since only the render knows the object. The same holds for an attribute of a component, `<Button aria-expanded={open} {...props}>`, that the component follows, unless a use gives that name state or a handler in the props: then it is refused where it stands (`SS1900`), as every one is in a row of a client list. And the same holds for a spread of the build after one that holds a live prop, `<button {...props} {...own}>`, judged by what the object holds in each use. A URL, a `value` or a `checked` bound to state is written after the spread ([section 26](#26-milestones)).

### 7.4 Children and escaping

- Strings and numbers are escaped (`&`, `<`, `>` in text; also `"` in attributes).
- The children of `<style>` and `<script>` are the exception: they are written as they are, because the browser does not decode character references inside these two elements, so an escaped `>` or `&` would reach the CSS or the script as `&gt;` or `&amp;`. What could end the element early is refused instead (`SS2006`): `</style` inside `<style>`, and `</script` or `<!--` inside `<script>`, in any case. For JSON in a script, write `JSON.stringify(data).replaceAll("<", "\\u003c")`.
- A character reference such as `&amp;` or `&copy;` in constant JSX text or a constant attribute on a host element is written as it stands. In a string that becomes a JavaScript value (a component prop, a URL attribute, a `<meta>` key) it is decoded as TypeScript decodes JSX strings: numeric references and the XHTML table of 253 names; any other name is left as written.
- The HTML parser ignores a newline right after `<pre>`, `<textarea>` and `<listing>`. When the first child of one is an expression or a component whose text starts with a newline, the build writes one more, so the text arrives whole.
- `true`, `false`, `null` and `undefined` render nothing.
- **What a component gets as `children`.** An only child that is one expression arrives as its value, as with `children={…}`: a string, a number, a function, an array, `null`, `undefined` or `false`. So `<Lines>{code}</Lines>` can split the string, `<Value>{(value) => …}</Value>` can call the function, and `<FieldError>{error}</FieldError>` can see that there is no error. An only child that is literal text arrives as a string, with the white space and the character references JSX gives it. Several children, and an element, arrive as markup.
  - Escaping is done where the child is written: the component gets the string as it is, and the page the escaped one.
  - Text with a reference that would be written another way, such as `&nbsp;` or `&copy;`, arrives as markup, so the page keeps the reference.
  - An only child that follows state is a text of the page that the browser writes, and arrives as markup ([8.6](#86-text-bindings)). A function between the tags is the attribute `children={…}` and may read state ([9.1](#91-handlers)), unless it makes JSX: one that reads state and makes JSX is refused there.
- Arrays render each item in order. Promises are awaited; siblings render concurrently and are written in source order.
- The build keeps places in a page, such as that of the head content, as text until the page is finished: the comment `<!--stato-head-->`, and short names between the private-use characters U+E000 and U+E001. No value can write one. In text and attributes U+E000 is written `&#xE000;`, which a browser reads as the same character. In `<style>`, `<script>` and `raw()`, where nothing is escaped, a value that spells such a place has U+FFFD there instead.
- `raw(html)` from `statosphere` inserts a string without escaping. It is build-time only; client code cannot call it (`SS1031`).
- Void elements are written without a closing tag. Children on a void element are `SS1011`.

### 7.5 Reserved attributes

The compiler owns these names. Writing one by hand is `SS1012`.

| Attribute       | On                   | Holds                                                  |
| --------------- | -------------------- | ------------------------------------------------------ |
| `data-c`        | root                 | Component id. A root is an element, or the `<template>` of a component that has none ([7.1](#a-provider-as-the-root)) |
| `data-p`        | root                 | Instance captures, or a behaviour's props, as JSON     |
| `data-b`        | root                 | Ids of the components this root's component returns, one inside the other ([7.1](#a-component-as-the-root)) |
| `data-p-<id>`   | root                 | Captures of one of those components, as JSON           |
| `data-l`        | root                 | Load strategy, when not eager                          |
| `data-w`        | root                 | Ids of the late roots around this one that start before it ([10.3](#103-load-strategies)) |
| `data-u`        | root                 | Id of a behaviour on the root of a live component, with its props in `data-p-<id>` and its strategy in `data-l-<id>` ([14](#14-behaviours-the-escape-hatch)) |
| `data-x`        | root                 | Ids of the live contexts this root provides; on the `<template>` that ends a scope, the ids that end, each after a `/` ([7.1](#a-provider-as-the-root)) |
| `data-o`        | root                 | Marker of the parent that passes this root a live prop or a handler. Without `data-c` where the component has nothing live in this use ([7.1](#a-root-chosen-in-the-build)) |
| `data-r`        | any element          | Marker: component id plus a number                     |
| `data-i`        | marked element       | Loop index                                             |
| `data-v`        | marked element       | Per-iteration captures                                 |
| `data-k`        | list row             | Row key                                                |
| `data-d`        | `<script>` in root   | Data island                                            |
| `data-t`        | `<template>` in root | Row or branch template; for a branch, its marker       |
| `data-h`        | hole                 | Name of a hole, in a mount only ([17.10](#1710-mounting-in-an-editor)) |
| `data-enhanced` | root                 | Set by the page entry after a successful attach        |

`data-enhanced` may be read in CSS and in tests. It must not be written by hand.

`data-l` holds `visible`, `idle`, `interact`, `interact:` followed by an id, or `media:` followed by the media query. The page entry reads the id and the query from the attribute.

The element of a branch is a marked element like any other. It carries `data-r`, with `data-i` and `data-v` in a loop, in the document and inside its template alike, and its `<template>` carries the same marker as `data-t` ([8.7](#87-conditional-rendering)).

Templates and data islands are children of the element they sit in. They render nothing, but structural selectors such as `:last-child` and `:nth-child` count them.

### 7.6 Ids

`$id()` returns an id that is unique in the page and stable across builds (`s1`, `s2`, … in document order, whatever order `async` components finish in). Document order is the order in which the ids first appear in the page's HTML. An id that is never written into the page is numbered after those that are, in call order. Use it to wire `label for`, `aria-controls` and `aria-labelledby`. If client code reads it, it is captured like any build-time value. The call itself is refused where the browser would run it (`SS1900`): in a handler, an effect, an expression in JSX or a `$derived` that follows state, or a row of a client list. A plain `const` of the component is not such a place, also where it follows a prop or a field of a context: for `const own = id ?? $id()` the build makes the id once, also where `id` has a value, and the browser takes that one, so what `for` and `aria-*` name does not change until `id` does. A component in a row of a client list may call it, and each new row then gets an id of its own. That holds for the plain constant too where the row passes an `id` that follows state: the build leaves out what it makes of the prop and makes the id, and the browser works the constant out from both ([8.12](#812-live-props)). It is written in the body of a component, and not as the default of its parameter (`SS1900`): `({ id: given })` with `const id = given ?? $id();` in the body. JSX in such a default is `SS1900` too when an element in it needs the render of the page, as one with an address (`href`, `src`), a spread or a `use` does: `({ link = <a href="/">Home</a> })`. A component or plain markup may be a default: `({ icon = <Star /> })`.

## 8. Reactivity

### 8.1 The model

A component body runs **once, at build time**, with every state variable at its initial value. That produces the HTML.

In the browser, three things happen and nothing else:

1. Handlers, `$client` bodies and callbacks they create run and assign state.
2. After they finish, the **flush** re-evaluates only the bindings, derived constants and effects that read the assigned state.
3. Effects run.

The compiler knows statically which binding reads which state, so the flush is straight-line code. No dependency tracking happens in the browser.

### 8.2 `$state`

```tsx
let count = $state(0);
let open = $state(props.startOpen);
let rows = $state<Row[]>([]);
```

- Declared with `let`, at the top level of a component body. Anywhere else is `SS1100`. A state variable is one name: a destructuring pattern on the left of `$state` is `SS1100` too.
- The initialiser runs at build time, and for a component in a client-list row in the browser too ([11.2](#112-client-lists)). If it is not a compile-time literal, its value is captured ([section 8.8](#88-captures)). A literal is a number, a negative number, a string, a template with no substitution, a boolean, `null`, `undefined`, or an array or object literal of those (without `undefined`); it is written into the chunk and not captured. `$state<T>()` with no argument is `$state<T | undefined>(undefined)`.
- Each instance has its own state.
- A state variable has its declared type wherever it is read. That is the type written on the variable or in `$state<T>()`, and without one the type of its first value, where `false` gives `boolean`. The first value does not narrow it: after `let name: string | null = $state(null)`, `name` is a `string | null` in the JSX and in a `$derived`. A condition around the read narrows it as usual, `{name && name.length}`.
- Assigning with `=`, `+=`, `++` and the other assignment operators triggers a flush. Assignment is allowed only in client code (`SS1101`).
- State is **replaced, never mutated**. `rows.push(x)` and `user.name = "x"` are `SS1102` with the fix in the message (`rows = [...rows, x]`). The check sees mutations written on the state variable itself. One made through an alias, or inside a function the value is passed to, is not caught at compile time; in dev, state values are frozen, deeply through plain objects and arrays, when they are initialised and at the end of each run, so it throws there.
- Assigning a value that is `Object.is`-equal to the current one does nothing. The compiler emits the check only where an effect could observe the difference: a binding writes the same value to the DOM again, which changes nothing on the page, though a `MutationObserver` is told of it. The exception is an address that the browser loads, `src`, `data` or `poster`: it is written only when it differs from the attribute, because a frame would load again and a video start from its beginning.
- An effect could observe the difference when it reads the state variable, directly or through derived constants and client functions. There an assignment compiles to `Object.is(x, <assignment>) || ($dirty |= bit)`, for `=`, the compound operators and the prefix forms. A postfix form whose value is used keeps the old value in a temporary. A destructuring assignment, and the head of a `for…of` or `for…in`, always sets the bit. So does `x = !x`, which no value leaves unchanged, with no check.
- A component may declare at most 31 state variables (`SS1103`). The flush uses one bit per variable.
- State cannot be exported, returned or passed to a non-JSX function as a reference. Reading it passes its current value.

### 8.3 Derived constants

`$derived(expression)` declares a value computed from state:

```tsx
const remaining = $derived(max - count);
const label = $derived(open ? "Hide" : "Show");
const { first, rest } = $derived(split(items));
```

- Declared with `const`, at the top level of a component body (`SS1100`). Destructuring is allowed for an object pattern of plain property names and an array pattern with no rest element. A pattern with defaults, nesting or a rest element is refused until a milestone builds it ([section 26](#26-milestones)).
- It is evaluated at build time for the HTML, and recomputed in the browser where it is read. A derived constant read once, in a binding, is inlined there; any other derived constant that client code reads is a function. A derived constant that nothing in client code reads compiles to nothing.
- **It is computed at most once for a flush** when the flush reads it three times or more, or in a row or another callback, where one read runs many times. Reads through derived constants and client functions count each time these run. In a plain component of a client-list row ([11.2](#112-client-lists)), whose source is written into the row, two reads are enough. Its value is kept, also in later flushes, until a flush in which something it reads has changed. An expression that only reads and compares, with no call, `new`, tagged template, function or spread in it, is computed at each read, because that costs less than to keep it. So is one that a flush reads exactly twice, both outside rows: to keep it costs more bytes than one computation is worth. A projection ([11.1](#111-projections)) is computed once in each flush that reads it, from two reads.
- **A value that is kept must not be changed in place.** `shown.reverse()` in a binding changes the array that every later reader gets, in this flush and in those after it. The compiler does not refuse it. A copy is the way: `shown.toReversed()`, `shown.toSorted()` or `[...shown]`.
- A read outside a flush, in a handler or an effect, computes the value again, so it is current ([8.11](#811-flush-timing)). In a client function that both a flush and other code call, it is computed again only when something it reads was assigned since the last flush, or at each read when it reads a store or a live context.
- **A plain declaration must not read state.** A top-level `const` or `let` whose initialiser, when it is evaluated, reads state, a derived constant, a live prop, a live context, a store or a resource is `SS1105`, with the `$derived` form in the message. One made from live props and fields of a build-time context that follows, and from no other state, is not refused: a component cannot know that a page gives it state, so the constant follows them as a `$derived` does ([8.12](#812-live-props)). It keeps the promise of a `const` more strictly than that: where its initialiser calls something, it is computed again only when something it reads has changed, wherever it is read, and all its readers get that one value. A handler has the new value as soon as the parent has passed it. A page that passes the same value again changes nothing: `const own = id ?? next()` stays what the build wrote while `id` is `undefined`. A field of a context is no exception for a later change, but its reader writes its bindings once when it starts ([13.2](#132-live-context)), and that is a first computation. Reads inside a function body do not count, so a client function is a plain declaration, and so is a declaration whose initialiser is itself a rune call such as `$use` or `$resource`. Everything else that is live in a component body therefore carries a `$`, and making a value of the component state never turns the code downstream of it into client code silently. A constant made from props alone is the one exception: a page that passes state makes it client code of that use.
- JSX expressions and client functions need no keyword. They are live by position.

Functions declared in the body that client code calls are **client functions**, whether or not they read state. They may be called from bindings, handlers, effects and other client functions, and the build-time values they read are captured like those of any client code ([8.8](#88-captures)). A function that only the build calls stays server code.

Top-level statements that are not declarations must not read state or a derived constant (`SS1104`): an `if (count > 3)` in the body would run once at build time and never again, which is never what the author means. Put the logic in a derived constant or an effect.

### 8.4 Bindings

Any JSX attribute value or child expression that reads state, a derived constant, a live prop, a live context, a store or a resource is a binding. The compiler marks its element and adds one statement to the flush. On a component, such an attribute is a live prop pass ([8.12](#812-live-props)).

| Written                                  | Flush statement                                                |
| ---------------------------------------- | -------------------------------------------------------------- |
| `disabled={count <= min}`                | `el.disabled = c <= lo`                                        |
| `aria-pressed={on}`                      | `el.ariaPressed = on`                                          |
| `data-selected={i === at}`               | `el.toggleAttribute("data-selected", i === at)`                |
| `class={["tab", active && "is-active"]}` | `el.className = …`                                             |
| `style={{ "--progress": pct }}`          | `el.style.setProperty("--progress", pct)`                      |
| `value={query}` on a form control        | `el.value = q` (and see [8.9](#89-form-controls))              |
| `{count}` as an only child               | `(el.childNodes[1] ? el : el.lastChild \|\| el).textContent = c`  |
| `{open && <Panel />}`                    | moves the element in or out ([8.7](#87-conditional-rendering)) |

Bindings write the DOM directly and do not compare against the previous value, except for an address that the browser loads.

The statement is fixed by the attribute, the element and the shape of the expression's static type. `el` is the element and `v` the expression. The type never decides whether an attribute binding compiles; it only allows a shorter statement. `ariaProperties`, `booleanAttributes` and `urlAttributes` are tables in `src/compiler/html-tables.ts`.

| Attribute | Element | Shape | Statement |
| --------- | ------- | ----- | --------- |
| `hidden` on a looped element, or following a context | HTML | `boolean` | `el.toggleAttribute("hidden", !!v)`, which costs the browser nothing where the value stays |
| `hidden` | HTML | any | `el.hidden = v` |
| `disabled` | `button`, `input`, `select`, `textarea`, `fieldset`, `optgroup`, `option` | `boolean` | `el.disabled = v` |
| `tabindex` | HTML | `number` | `el.tabIndex = v` |
| An `aria-*` name in `ariaProperties` | any | `boolean`, `string`, `number` | `el.ariaPressed = v` |
| An `aria-*` name in `ariaProperties` | any | general | `el.ariaPressed = v ?? null` |
| `hidden` | SVG | `string`, or more than one type | `v ? el.setAttribute("hidden", /^until-found$/i.test(v) ? "until-found" : "") : el.removeAttribute("hidden")` |
| A name in `booleanAttributes` not matched above | any | any | `el.toggleAttribute(name, !!v)`, since `undefined` as the second argument would flip the attribute, and a value typed `boolean` may be missing at run time |
| `class` | HTML | `string` | `el.className = v` |
| `class` | SVG or MathML | `string` | `el.setAttribute("class", v)` |
| `class` | any | `string` with `undefined`, `null` or `false` | `v == null \|\| v === false ? el.removeAttribute("class") : ` and the statement for a `string`, with `""` for `true` |
| `class`, an array literal or object literal | any | any | The same statement with `v` replaced by `[<entries>].filter(Boolean).join(" ")`. An array entry is a string literal, `<expression> && <string literal>` or `<expression> ? <string literal> : <string literal>`. An object entry `name: <expression>` becomes `<expression> && "name"`, and the short form `{ name }` is `{ name: name }` |
| `style` | any | `string` | `el.style.cssText = v` |
| `style` | any | `string` with `undefined`, `null` or `false` | `v == null \|\| v === false ? el.removeAttribute("style") : el.style.cssText = v` |
| `style`, an object literal | any | per entry | One statement per entry that reads state, in the short form `{ width }` too: `el.style.setProperty(key, value)` for a `string` or `number` value, otherwise `value == null \|\| value === false ? el.style.removeProperty(key) : el.style.setProperty(key, value)` |
| `style`, an object literal with two entries that set the same side, where one that follows state could leave the wrong one of them | any | any | `style(el, { … })`, once for the entries that share a side with one another: a helper that takes away their names and sets those that have a value, in the order of the object; an empty text is no value, as in the page. It runs when one of them changes, and the other entries keep a statement each |
| A URL attribute ([section 21](#21-security)); `src`, `data` and `poster` only when `el.getAttribute(name)` is not that | any | `string`, `number` | `el.setAttribute(name, safeUrl(v, media))`, where `media` says whether it is a media `src`; a number is passed as its string form |
| A URL attribute, and the same three only when it differs | any | general | `v == null \|\| v === false ? el.removeAttribute(name) : el.setAttribute(name, safeUrl(v === true ? "" : v, media))` |
| `data-*` or any other name | any | `boolean` | `el.toggleAttribute(name, !!v)` |
| `data-*` or any other name | any | `string`, `number` | `el.setAttribute(name, v)` |
| An `aria-*` name not in `ariaProperties` | any | `string`, `number` | `el.setAttribute(name, v)` |
| An `aria-*` name not in `ariaProperties` | any | `boolean`, general | `v == null ? el.removeAttribute(name) : el.setAttribute(name, v)`, which writes `"true"` and `"false"` as [7.3](#73-attribute-values) says |
| `data-*` or any other name | any | general | `v == null \|\| v === false ? el.removeAttribute(name) : el.setAttribute(name, v === true ? "" : v)` |
| Text | any | `number` | `(el.childNodes[1] ? el : el.lastChild \|\| el).textContent = v` |
| Text | any | `string`, or in an element with `contenteditable` | `(el.childNodes[1] \|\| el.querySelector("br") ? el : el.lastChild \|\| el).textContent = v` |

Two entries of a `style` object set the same side where one name holds the other (`border`, `border-top`, `border-top-color`), where both hold a third (`border-top`, `border-color`), or where one names a side of the page and the other a side of the text (`margin-left`, `margin-inline-start`). They are written together where the earlier one follows state, and where the later one does and may have no value, so that the earlier one shows again. `src/compiler/css-tables.ts` knows the names, and a browser test holds it against the three engines.

Where a statement reads `v` more than once and `v` is more than a name, the value is put in a local first, so the expression is evaluated once: `{ const u = v; (u ?? false) === false ? … : … }`.

A property row applies only where assigning the property gives the attribute the table of [7.3](#73-attribute-values) gives: `el.tabIndex = undefined` sets `0`, and `div.disabled = true` sets no attribute, so neither is emitted. The `aria-*` property rows need a browser with ARIA reflection, a floor that `target` does not express.

Refused until a milestone builds them ([section 26](#26-milestones)): a `class` binding that is neither a string, where it has a value, nor an array or object literal of the entries above, and a `style` binding that is neither a string, where it has a value, nor an object literal.

### 8.5 Refs

```tsx
const video = $ref<HTMLVideoElement>();
const tabs = $ref.all<HTMLButtonElement>();

<video ref={video} />
{items.map((item) => <button ref={tabs}>{item.label}</button>)}
```

- `$ref()` and `$ref.all()` are the whole initialiser of a `const` at the top level of a component body. `ref={name}` goes on a host element, the root included, and its value is the name of a ref of the same component. Any other form, and `ref` on a component, is refused ([section 26](#26-milestones)).
- `$ref<T>()` names one element. Using it on an element inside a loop, or on more than one element, is `SS1110`.
- `$ref.all<T>()` names every element it is placed on, as an array in document order. On an element inside a branch it is refused ([section 26](#26-milestones)).
- A ref is readable only in client code. A read anywhere the build evaluates is `SS1111`: a top-level statement, a binding expression, the initialiser of a derived constant or a server-only function. A binding also runs at build time, where the ref has no element.
- A ref compiles to one `querySelector` or `querySelectorAll` at attach.
- A ref placed on no element is `SS1112`.
- A `$ref` whose element the build did not render is `null` in the browser: one under a build-time condition, in children a component did not render, or in a branch position that has no copy. Its type stays `T`.

### 8.6 Text bindings

- When the expression is the **only child** of its element, the flush writes the text of that element. It writes into the text node that is there, because WebKit sends no `click` when the node under the pointer has left the page between `mousedown` and `mouseup`: a day of a calendar that takes the focus at the press lost its click. An empty text has no node in the HTML, so the element gets one. One that the state empties keeps its node, so a text that is emptied and filled again within one press keeps the click. Where a visitor, a translator or an extension has left the element with two or more nodes, the value takes the place of all of them. A single element around the text stays and gets the value as its text: in `<b><font><font>Bo1</font></font></b>` the next value gives `<b><font>Bo2</font></b>`. A single node without text, such as the `<br>` of an emptied field, gives way to a `string`, and to a `number` in an element that is written with `contenteditable`, or inside one. A component with two or more such texts holds the statement of a `string` in one function and writes its numbers with it too, so there a node without text gives way to a number as well. A component that only writes what it receives, with such a number on its root, takes the first two nodes as a second parameter of its receiver, `[node = root, more] = root.childNodes`, and writes `(more ? root : node).textContent = v`, which is shorter.
- When it is mixed with other children, as in `<p>Clicked {count} times</p>`, the compiler wraps the value in `<span data-r>` and updates the span. The fixed text stays in the HTML and out of the script.
- When it is a direct child of a component, as in `<Card>{count}</Card>`, the parent has no host element to own it, so it is wrapped the same way.

This is the one place the compiler wraps your content in an element. Comment anchors were rejected because proxies and HTML minifiers strip comments, which breaks principle 1. An author who needs exact markup writes the element themselves and gets the only-child case.

The wrapper is `<span data-r>` with no other attribute, except `data-i` and `data-v` when it sits in a loop ([8.8](#88-captures)).

A wrapper is refused where the HTML parser would not keep a `<span>`: anywhere inside `<svg>` or `<math>`, and as a child of `<option>`, `<textarea>` or `<title>`. There the author writes the element (a `<tspan>` in SVG text) or builds the whole text in one expression, such as ``<option>{`Item ${n}`}</option>``, and gets the only-child case.

Text bindings set text only. There is no way to set HTML from client code. A text binding's static type is `string`, `number` or a union of the two, literals of either included, so `{textOf ? textOf(count) : count}` and `{count ?? ""}` build; any other type, one with `null`, `undefined` or a `boolean` in it too, is refused until a milestone builds it ([section 26](#26-milestones)).

### 8.7 Conditional rendering

`{cond && <X />}` and `{cond ? <A /> : <B />}`, where `cond` reads state:

- **The forms.** A side of the second form may be `null`, `undefined` or `false`, or another conditional of the same form, in either side and to any depth: `{loading ? <A /> : error ? <B /> : <C />}`. The two forms mix into one chain: `a && (b ? <A /> : <B />)`, and a ternary with an `&&` side. Any other side is a JSX element; a fragment is not, and no condition holds JSX. In a chain at most one side is in the document. The conditions are evaluated in order, each only when those before it chose its side. Any other expression that reads state and holds JSX is refused ([section 26](#26-milestones)).
- **The positions.** A branch may sit anywhere a marked element may: reached through host elements only, inside a `.map()` callback, as the whole body of such a callback (an expression body or a single `return`, as in `rows.map((r) => picked === r.id ? <A /> : <B />)`), among the children of a component, under a build-time condition, and inside another branch. Where [8.8](#88-captures) says "zero or several", the instance owns one copy of the branch for each place the build rendered it. Each copy has its own element and its own placeholder and moves on its own, and a condition in a loop reads that copy's index and captures. A branch is refused inside `<svg>` or `<math>`, where the HTML parser does not make a `<template>` element, and as a child of `<textarea>` or `<title>`, whose children are text.
- **Only the active branch is evaluated.** At build time the active branch is rendered in place. An inactive branch is written into a `<template data-t>` at the same position, with its build-time content in full and its bindings left out. Build-time content is therefore evaluated whether or not the side is shown: in `{user && open && <p>{user.name}</p>}`, where `user` is a prop and `open` is state, `user.name` is read at build even when `user` is absent, and the build error names the branch. Put what a build-time value guards outside the branch: `{user && <div>{open && <p>{user.name}</p>}</div>}`.
- **A branch's bindings run only while its condition holds**, at build time and in the flush. A branch may therefore read what its condition guarantees: `{error && <p>{error.message}</p>}` never evaluates `error.message` without an error.
- The flush moves the branch's element into the document when its condition becomes true and out when it becomes false. It is the same node every time. Nothing is cloned, and a control inside it keeps its value. An element that had focus loses it when it moves out.
- When a branch moves in, every binding inside it runs, whatever state changed, since they were skipped while it was out. They run before the bindings that follow it.
- A branch that moves out leaves an empty `<template>` in its place, so it can return to the same position. For a branch that was inactive at build, that is the template it shipped in. For one that was active at build, the chunk creates the placeholder, a bare `<template>` with no attribute.
- Each branch must be one host element, or one component whose output is one host element (`SS1120`, reported at build render with the component name). The compiler adds the marker to that element as `data-r`, in the document and inside the template alike, and writes the same marker on the `<template>` as `data-t`. Without `data-r`, a delegated handler on the element would never match once the branch moved in.
- The compiler's lookups reach into the template, so markers and refs inside a branch resolve at attach whether or not the branch is active. A ref to such an element is a real element that is outside the document while the branch is inactive.
- **A side may contain live components and behaviours**, at any depth, or be one. Such an instance starts when its side is first shown: a side shown at build starts with the page, and one hidden at build starts when the flush first moves it in. From then on it is like any other instance, and it is never started twice. While the side is hidden it keeps its state and its effects are paused ([8.10](#810-effect)). A behaviour in the side is not paused: what it started goes on while its element is out of the page, the function it returned is not called, and it does not start again when the side is shown again. An eager one attaches in a microtask after the flush that shows the side, and a lazy one waits for its `load` strategy from that moment. A page that has one gets an entry with a `MutationObserver`; other pages do not change.
- **A live prop may have no value yet.** In `{data && <Results data={data} />}` there is no `data` at build. A component that is given live props inside a side is therefore rendered with its bindings on those props left out while the side is hidden at build, and its parent passes the values in the flush that shows the side, before the instance attaches. The author writes nothing for it, and the types stay those of the shown side. The same holds across a context ([section 13](#13-shared-state)): where a field of a provider reads such a prop, or what the condition of the side around it tests, the field has no value while that side is hidden, and what a reader works out from it is left out until the reader attaches. A `$state` or `$resource` whose first value reads such a prop takes that value in the browser, once, from the first values its parent passes; what the initialiser reads is then code of the browser, under the rules of any client code, and an `await` in it is refused ([section 26](#26-milestones)). Where the build has a value, the first value is that of the build, as everywhere.
- **A side may contain elements that a component outside it binds**, received through `children` or a JSX-valued prop. A text that follows state is one too, `<Box>{n}</Box>`: the element is the `<span>` that the build puts around it ([8.6](#86-text-bindings)). That component looks for its elements in the templates of sides that are not shown too, and a side that may hold such elements goes back into its template when it is hidden, so a component that attaches later still finds them. The compiler follows JSX from component to component through the whole site, so only the components that need it carry the code. JSX that reaches a side by a way the compiler cannot follow is a build error at render that names the branch; it has no `SS` code. Both sides are rendered at build time, the inactive one into its template, so `SS1120` is found whichever is active.
- In a row of a client list a side may hold live components inside its element, or be one itself ([11.2](#112-client-lists)).
- A side that is a component whose one element already carries a marker of this component, because it was passed in as `children`, is a build error at render that names the usage. It has no `SS` code.
- Conditions nest. Bindings in an inner branch run only while every enclosing condition holds.
- **In a client-list row** ([11.2](#112-client-lists)) each side keeps its `<template data-t>` in the row at all times: while the side is active its element stands right before the template, and while it is not the element is inside the template. When a row is made, the fill function reads which is the case from the row itself. A side moves only when its condition changed, and its bindings run in the fill only while the condition holds.
- A conditional that holds no JSX, such as `{open ? "Hide" : "Show"}`, is a text binding. A condition that reads only a handler prop, such as `{onPick !== undefined && <b>…</b>}`, is not one that follows state: whether a use gives a handler is known in the build, which writes the side it needs. In a row the browser makes, a handler that no use gives is absent as well.

An inactive branch is outside the document. It is not displayed whatever the site's CSS says, it is not in the accessibility tree, and its images are not fetched. Its build-time content is still in the HTML source, so do not use a branch to hold content that should not ship.

To keep an element in the document and only hide it, bind `hidden` on a host element instead: `<div hidden={!open}>{children}</div>`. That is an ordinary binding, evaluated in both states, and the live components in the element start with the page. The `hidden` attribute loses to any author `display` rule. Sites should carry `[hidden] { display: none !important; }`. The dev server warns when an element bound this way is hidden but still displayed (`SS4003`).

#### Worked example

```tsx
export function Signup() {
  let error = $state<{ message: string } | null>(null);
  const email = $ref<HTMLInputElement>();

  function submit(e: SubmitEvent) {
    e.preventDefault();
    error = email.value.includes("@") ? null : { message: `"${email.value}" is not an email address` };
  }

  return (
    <form onSubmit={submit}>
      <input ref={email} type="email" />
      {error && <p class="error" role="alert">{error.message}</p>}
      <button>Sign up</button>
    </form>
  );
}
```

The branch is inactive at build, so it ships in a template and `error.message` is never evaluated:

```html
<form data-c="g">
  <input type="email" data-r="g0">
  <template data-t="g1"><p class="error" role="alert" data-r="g1"></p></template>
  <button>Sign up</button>
</form>
```

```js
export default (r) => {
  let e = null;
  function s(ev) {
    ev.preventDefault();
    e = i.value.includes("@") ? null : { message: `"${i.value}" is not an email address` };
  }
  const i = r.querySelector("[data-r=g0]");
  const t = r.querySelector("[data-t=g1]"), p = t.content.firstElementChild;
  let on = false;
  const u = () => {
    if (!!e !== on) (on = !on) ? t.replaceWith(p) : p.replaceWith(t);
    if (on) (p.childNodes[1] || p.querySelector("br") ? p : p.lastChild || p).textContent = e.message;
  };
  r.addEventListener("submit", (ev) => { s(ev); u(); });
};
```

`error` starts as a literal `null`, so the compiler knows the branch is inactive in every instance and emits only that case. It does so when the condition is constant at build time: an expression of state variables with literal initialisers, literals, `!`, `&&`, `||`, `??` and the comparison operators. For any other condition the initial state can differ between instances, so the chunk looks for the element in the document first and creates the placeholder template itself.

The JavaScript drawn here and in [10.5](#105-worked-example) was corrected from the emitted output when Milestone 3 measured the two chunks.

### 8.8 Captures

Client code may read four kinds of name:

1. State, derived constants, live props, refs and client functions of its own component.
2. Module-scope names: imports and top-level declarations. These are **bundled** into the chunk.
3. Browser globals.
4. Build-time values: props, locals computed in the body, loop variables. These are **captured**.

A captured value is serialised into the HTML at build time and read back at attach.

| Capture                            | Written to                                                               |
| ---------------------------------- | ------------------------------------------------------------------------ |
| Instance values, small             | `data-p` on the root, a JSON array in capture order                      |
| Instance values over 2 KB in total | A data island: `<script type="application/json" data-d>` inside the root |
| Loop index                         | `data-i` on the marked element                                           |
| Other per-iteration values         | `data-v` on the marked element                                           |
| Row data for a projection          | A data island, one entry per source row ([section 11.1](#111-projections)) |

`data-v` holds the raw text when the capture is one `string` that is never `undefined`, the decimal form when it is one `number`, and a JSON array otherwise. The compiler reads the static type to choose.

- **Capture order** is the source order of the first read in client code. Two reads of the same chain share one slot. A state initialiser that is not a literal ([8.2](#82-state)) is one capture of its whole value.
- **When there is an island.** The limit is 2048 bytes of UTF-8 JSON, measured for each instance. Only a component with a capture whose type has no bound on its size, one that holds a `string` that is not a literal or an array, at any depth, can pass it, and only its chunk looks for an island. A component with a projection keeps all its instance captures in the island, whatever their size. The island is the last child of the root. A root that cannot hold a `<script>` keeps `data-p` at any size: a void element, `<textarea>`, `<title>`, `<option>`, `<colgroup>`, `<style>`, `<script>`, `<iframe>`, `<noscript>`, an SVG or MathML element, and a root whose whole text is a binding ([8.6](#86-text-bindings)).
- **Loops.** A marked element inside a `.map()` callback gets `data-i` when client code on that element reads the callback's index, and `data-v` when it reads another name of the callback. The index is always read from `data-i`, never from the element's position in a match list, which is wrong for a nested loop and for a result passed through `.filter()` or `.reverse()`. Client code that reads a name of an outer loop's callback is refused until a milestone builds it ([section 26](#26-milestones)).
- **Zero or several.** A marked element is looked up with `querySelector` when the component's `return` reaches it through host elements only. Any other marked element (in a loop, under a build-time condition, inside a component's children) is looked up with `querySelectorAll` and every statement about it runs for each match, so an element the build did not render does not break attach.

Rules:

- **Only what is read is captured.** For `p.name` and `p.team`, only `name` and `team` are serialised. A capture is the longest chain of plain property reads, and it stops before a call: `user.name.toUpperCase()` captures `user.name`, and a bare name or `items.map(f)` captures the whole value. The build evaluates the chain with `?.` at each step, so a chain under a build-time condition that is false yields `null` and does not stop the render. For a computed key such as `p[sortBy]`, the key's type must be a finite union of string literals; the compiler captures those fields, and any other field client code reads of the same value, as one object, and a read after the key (`p[sortBy].title`) narrows no further. A number as the key of an array, as in `p.pictures[index]`, reads an item, so the whole array is captured, as for `.at(index)`. Anything wider is `SS1130`.
- **Fields of an array.** When client code reads a build-time array only through a projection ([11.1](#111-projections)), each item is captured with the fields the `.filter()` and `.toSorted()` callbacks read, through plain object types to any depth. The whole item is captured when a callback is passed by name or uses the item as a whole, and when client code uses the projected array other than through `.length`, a further chain or the projection itself. Each captured field is checked as a capture of its own, so a `Date` field that no callback reads is no error.
- **Values must be JSON-serialisable**: strings, finite numbers, booleans, `null`, arrays and plain objects. The compiler checks the static type (`SS1131`) and the build checks the actual value (`SS2020`). `undefined` in an object is dropped; `Date`, `Map`, class instances, functions and JSX are refused. The accepted static types are `string`, `number`, `boolean`, `null`, literal and enum types and unions of those; arrays and tuples of accepted types; and plain object types whose properties are accepted or `undefined`, to any depth, also when they are written with `Pick`, `Omit`, `Partial` or `Record` or as an intersection of such types. Everything else is `SS1131`, including `any`, `unknown`, an error type, `undefined` as an item of an array, a type parameter and a type that holds itself, such as a tree, whose depth the type does not tell. At build time `NaN`, `Infinity`, `-Infinity`, `-0` and `undefined` where the type does not hold it are `SS2020`, because `JSON.stringify` would write another value in their place.
- **A value that may be `undefined`**, such as an optional prop with no default, arrives as `undefined`. JSON has no word for it, so a capture whose type holds `undefined` is written in an array of its own: `[]` for `undefined` and `[value]` for a value. The rule reads the type, so every other capture is written as before and costs nothing.
- **Captures are public.** They are in the page source. A capture whose value comes from `process.env` is `SS1132` unless the variable name starts with `PUBLIC_`. The check follows the value through direct `const` and `let` initialisers in the component body and through a destructuring of `process.env`; it does not follow a value passed in as a prop or held at module scope. The size report of `stato build` and `stato explain` list every captured field. The build warns when one instance captures more than 10240 bytes of JSON on its root, in `data-p` or in the island (`SS3020`). `data-v` and the places of projected rows are not counted.
- Assigning to a captured value from client code is `SS1133`. Make it state.
- Client code that references `process`, a `node:` module or a module that imports one fails with `SS1134`. A bare specifier that is also the name of a Node built-in, such as `events` or `buffer`, is resolved like any other package first: when a package of that name is installed it is bundled, and the import is a Node module only when none is.
- **Module-scope names are bundled as code, not captured as values.** The declaration goes into the chunk and its initialiser runs again in the browser. An initialiser that only the build can run, because it uses `await`, reads a file, holds JSX or reaches anything the previous rule refuses, is `SS1134` when client code reads the name. So is a name that a bare top-level statement of a module with a component changes, as listed below. To use such a value in client code, read it into a local in the component body: it is then a capture, narrowed and checked like any other. The array a projection starts from is the exception: a module-scope array there is captured, so only the fields that are read ship. Every other read of it in that component's client code then reads the same capture, and `SS1132` follows its value through module-scope initialisers too.
- **A bare top-level statement never reaches the browser** ([16.4](#164-client-variant)), which would have the value from before it, so client code that reads a name which one changes is refused (`SS1134`). A change is an assignment to the name or to what it holds, `delete`, a call of `Object.assign`, `Object.defineProperty`, `Object.defineProperties` or `Reflect.set` with it as the first argument (of a function, only of the properties that the text of the call names), and a method that changes an array, a `Map`, a `Set` or another built-in collection, by its type and not by its name; a value of type `any` is taken to change. It counts anywhere in the statement, in its callbacks, and in the functions of the module that it calls, so a cache that a bare `get();` fills is refused as well. It counts through an alias, `const all = lists.all; all.push(1);`, through both sides of `const all = given ?? list`, of `||` and of `? :`, except the one that a test on `typeof window` keeps for the browser, through the right side of `&&`, of a comma and of an assignment in brackets, each also where the change is made on it directly, `(given ?? list).push(1);`, and through the item of a `for … of` or a `forEach`. An alias that is assigned again stands for the new value from there on: `let cur = list; cur = []; cur.push(1);` leaves `list` as it was. Only an assignment that is a statement of its own and comes before the change in the same block or `case`, or in one around it, ends what the alias stood for, and so does one in every branch of an `if` that ends in an `else`, an `else if` chain among them. A `switch`, a `try` and a branch that throws or returns are not followed, so a reset in each `case` counts as one that may not have run. A function declared in a block may be called above the assignment, so for a change in it the assignment counts only where nothing before it in that block names the function, itself or through another function declared there; in a `case` it never does. A function that is stored, with its name used as anything but a call (`later = add`, `{ add }`, `on("x", add)`, `export { add }`) or without a name outside the arguments of a call, may run later, so a change in it also counts for what the alias is given after that, or in another round of a loop around both. The same holds for a generator, for what an `async` function does after its first `await` unless every call of it is awaited, and for a function that one of these calls there. After one that may not have run, in a condition, as `??=`, in a function or inside another expression, the old value still counts; a statement of its own before the change is the way out, or a copy, `let cur = [...list];`. A function that is stored or `async` may have made its change before the alias is given the value; that is refused too. An import counts by each of its names, `import { list, list as again }`, and as a name of `import * as all` from the same specifier. An `import` that the statement changes is no exception.
  Not a change: what only functions of the client do; what stands behind `typeof window !== "undefined"` or in the callback of a listener; and a property put on a function or a class, such as `fmt.label = "x"`, unless client code reads that property.
  Not seen, and so not refused: `Object.assign(config, more)` and any other function that gets the value, a function that is passed on (`names.forEach(add)`), called through a variable that holds it (`later = add; later();`) or through `fill.call()`, imported, or a method of an object or of a class of the author (`api.fill()`, `new Tracker()`, `tracker.add(1)`), a listener that is called while the module still loads, a value taken out by destructuring (`const { all } = lists; all.push(1);`), the items of a list made from another (`for (const item of items.filter(isNew))`), a value that a function gives to a name which code outside it changes (`use(); cur.push(1);`, where `use` does `cur = list`), an assignment after the change in a function that runs twice and is not stored, one after a call that keeps a function without a name (`jobs.push(() => cur.push(1)); cur = list;`), a value held in a list or an object written in place (`for (const one of [list, more])`, `const box = { list }; box.list.push(1);`), one reached by a computed key of a namespace (`all[key].push(1)`), one that its module exports by two names, and a change in the initialiser of another declaration. Nor is a change seen by client code of another module that imports the value from the module that declares it, past the one that changes it.
- Bundled module-scope data is not narrowed. An imported JSON file read by client code ships whole and counts towards the chunk budget ([25.2](#252-site-budgets)).
- The build and the browser each have their own copy of a module. A module-scope variable assigned in client code is plain shared JavaScript: it is not state and triggers no flush.

### 8.9 Form controls

`value` or `checked` bound to state on an `<input>`, `<select>` or `<textarea>` is a control binding:

```tsx
<input type="search" value={query} onInput={(e) => (query = e.currentTarget.value)} />
```

Browsers restore form values on back navigation and reload. So at attach, state bound to a control starts from **the control's current value**, not the build-time initial value. If it differs, the component flushes once. The same step runs again at `pageshow`, because Chromium puts the values back between the script and that event and fires nothing else. There is no two-way binding sugar in version 1.

- **Which state is read back.** The binding is the state variable alone, and the control has exactly one copy outside every branch. With several such controls for one variable, the first in source order is read.
- **Every other control binding** is written at attach and at `pageshow`, so a value the browser restored cannot disagree with the state: one with a longer expression, such as `checked={plan === "pro"}` on a radio button, and one in a loop or a branch.
- `value` on an `<input>` whose `type` is written as `checkbox`, `radio`, `button`, `submit`, `reset`, `hidden`, `image` or `file` is not read back, because the visitor does not edit it.
- A binding sets the property of the control, not the attribute. At build time the initial value is written as [7.3](#73-attribute-values) says.

State bound to `value` must be a `string` or a `number`, and state bound to `checked` a `boolean` (`SS1142`). The rule reads the type of the bound expression: every member of it is a string, or every member is a number, or it is a boolean. `null`, `undefined`, a mix of `string` and `number`, `any` and `unknown` are refused. A control's value is always a string, so a `number` state is read back as `+el.value`, and the control is written only when its number differs, so typing `1.` is not cut to `1`. `value` bound on a file input is refused, because a page may not set it.

**What a visitor did before the script.** Text typed, a box ticked or an option chosen before the script starts must not be lost, also where the control is not bound to a state variable of its own component. So before such a control is written, at attach and at `pageshow`, its handlers for `input` and `change` run, once each and in that order, with a new event of that type (`InputEvent` or `Event`) whose `target` and `currentTarget` are the control. Nothing is dispatched. The write then follows the state: a handler that takes the value keeps it, and one that refuses it puts the control back. This is the rule of [9.2](#92-what-the-compiler-does-for-you) for events that already fired.

- The handler runs where the control holds neither the value that is bound nor the one the HTML gave it. So a control nobody touched calls nothing, although a value may have changed since the build. A control may hold something else than what it is given: a range rounds to its step, an email is trimmed, a date refuses what is no date, and a `<select>` holds nothing while its option is missing. Such a value counts as untouched too.
- A text field that has only `onChange` and still has the focus is left alone: the browser fires `change` when the visitor leaves it, and the control follows the state again then. With `onInput` beside it, only that one runs at the start.
- While the bound value is `null` or `undefined` the control is left alone, as below, and its handlers do not run. The text or tick stays on the page, and the state does not have it.
- A control that has left the page calls nothing, so a tick that took its row out of a filtered list is not undone at `pageshow`.
- Only handlers for `input` and `change` that stand on the control itself count. One for `click`, or one on an element around it, does not run.
- A handler that throws is reported to `window` as an uncaught error. The other controls and the rest of the component start as usual.
- A control with no such handler is written, as above. In a row that the build wrote, that is not at the start but when its list next writes the rows.
- Only the radio button that is checked calls its handler, and only where the HTML did not check it. One that the state holds waits for the checked one of its group, which may be in a component that starts later, and is written once that one has called its handler. So the choice stays on the page until the state has it, and a handler that refuses it puts the first one back.
- A handler the component is given exists once the component that gives it has started. What stands in a late component waits with it, so only one with `load="eager"` starts before its giver ([10.3](#103-load-strategies)). Until each component above that passes something on has started, the control is left alone. What is typed in that time counts too, and wins over what another component wrote to the same state since: the page cannot know which came first.
- In a row of a client list ([11.2](#112-client-lists)) the handlers run with the item of the row. The rows of the build are left alone until their list changes, as they are without this, so the script looks once at the controls in them, and makes the rows only where one no longer holds what the HTML gave it. No control in a row is written before all of them have been read, so the caret and a composition stay.
  A browser puts values back by the `name` of a control, and those of one name, or of none, by their order. The list may have had other rows when the visitor left. So after a reload or a step in the history only a control in a row whose `name` no other control of its kind has calls its handlers, such as `name={`title-${task.id}`}`, and the text field that has the focus. This holds for a component in a row too. Any other is written from the state, also where the visitor typed after the reload and before the script. A group of radio buttons shares its name, so in rows of a list it is never told after a reload.
  A list whose source starts as `[]`, in `$state` or in a store, has no row in the page, so its rows have no code for this. The compiler reads that from the source: a chain of `filter`, `toSorted`, `toReversed` and `slice`, a `$derived` and a field of an imported store are followed, and any other start counts as rows.
- What is bound is one `value` or one `checked`. The options of a `<select multiple>`, the text of an element with `contenteditable` and the file of a file input are not, so what a visitor did to them before the script reaches no handler.

**A control some uses give no value.** A component of a library passes `value` or `checked` on, and many of its uses give none. Where the bound value is alone a live prop with no default ([8.12](#812-live-props)), or a spread holds it, a use that gives none does not touch the control: nothing is written at attach, at `pageshow` or when another prop changes, so typed text and the `selected` option stay. The type of the prop may therefore hold `undefined` beside the types above. The parent may pass such a prop state whose type holds `undefined` or `null`, however many components pass it on, and so may a row of a client list. While the state is `undefined` or `null` the control is left alone in the same way. So a control whose state becomes `undefined` later keeps its last text or tick; `""` and `false` empty it. `SS1142` stays where a component binds its own state or an expression directly.

### 8.10 `$effect`

```tsx
$effect(() => {
  if (inView && !paused) video.play();
  else video.pause();
});
```

- `$effect(fn)` is an expression statement at the top level of a component body, and `fn` is an inline arrow function or function expression that is neither `async` nor a generator. Any other form is refused ([section 26](#26-milestones)). A function's name in place of `fn` would hide the reads the next rules depend on.
- Runs once at attach, then after any flush in which state it reads changed.
- Its dependencies are the state, derived constants, live props, contexts, stores and resources it reads lexically, including through client functions it calls. They are fixed at compile time; a read hidden behind a dynamic call is not tracked.
- It may return a function. That function, the cleanup, runs before the next run of the same effect. In dev it also runs when hot reload replaces the instance. A build keeps it where the effect can run again. An effect has a cleanup and a `$client` body has none ([10.1](#101-client)), because only an effect runs again in a built page.
- It may assign state. That causes another flush pass. In dev the hundredth consecutive pass of one flush reports `SS4002` and ends that flush; production has no guard.
- **Effects are paused while a branch hides the component.** When the side that holds the component leaves the page, the cleanups of its effects run; when it comes back, all its effects run again, as at attach. A timer, a listener or a `showModal()` in an effect with a cleanup therefore lives as long as its component is shown. It is the same for a component deeper in the side, for children that another component places in a side, and for a component in a row of a hidden list. The state is kept, and bindings, `$resource`, `$client` code and behaviours go on. A side that is hidden and shown again in one task pauses nothing. A build keeps the cleanups of such a component.
- Effects run after all bindings in the pass, in source order.
- An effect or a cleanup that throws ends that flush. The effects after it in the pass do not run and are not kept for later, and the error propagates as it would in plain code. The next flush is not turned away, and handles the bits that were set before the throw.

### 8.11 Flush timing

A flush happens at the end of each **run** of client code:

- when an event handler returns,
- when a `$client` body returns,
- when a callback created in client code and passed elsewhere returns (an observer callback, a timer, a promise continuation),
- before each `await` of an `async` function, and when it settles, whether it returns or throws.

Several assignments in one run produce one flush. An assignment to state that nothing in the page, no effect and no reader of a context or store follows, such as a flag that only handlers read, starts none. Client functions called directly do not flush on their own; the run that called them does.

A nested function in client code that can assign state is a run each time it is called, so it flushes each time it returns. That includes a synchronous callback, such as one given to `forEach`. A generator function or a `for await` loop that can assign state is refused ([section 26](#26-milestones)).

A client function may be named as a value in client code, as in `addEventListener("resize", measure)`. When it can assign state, the value is a wrapper that calls it and flushes. There is one wrapper per function, the same object at every use, so `removeEventListener` finds it. In code the build evaluates, a client function named as a value is refused.

Four rules cover what happens inside a run and its flush:

- **A projection is computed once per flush.** Every binding of one flush reads the same array ([11.1](#111-projections)).
- **Reads are current.** A derived constant or a projection read in client code reflects every assignment made so far in the run, not the last flush. The compiler recomputes it at the read when state it depends on was assigned earlier in the run.
- **A run that throws still flushes.** The DOM then matches the state assigned before the error, and the error propagates as it would in plain code.
- **Runs nest, flushes do not.** A run started inside another run, such as a handler triggered by `focus()`, `click()` or `dispatchEvent`, flushes when it returns, and the outer run flushes again at its own end. A component's flush never re-enters itself: assignments made while it is flushing are handled by a further pass ([8.10](#810-effect)).

Order inside a flush: bindings in document order, each derived constant computed where the first binding reads it ([8.3](#83-derived-constants)), then effects in source order. Adjacent bindings that read the same state share one guarded block.

A binding expression and the initialiser of a derived constant also run once at build time, so a state assignment written in one is `SS1101`.

At attach, bindings are **not** run, because the HTML already shows the initial state. The exceptions are control bindings ([8.9](#89-form-controls)), persisted stores and live contexts, whose browser value may differ from the build-time one. A live prop the parent has already pushed is another ([8.12](#812-live-props)).

A run may happen during attach, before effects first run: the synchronous part of a `$client` body, or a handler called for an event that already fired. Its flush updates bindings as any flush does and runs no effect. Each effect then runs for the first time at step 7 of [10.2](#102-attach-order), once.

### 8.12 Live props

State crosses a component boundary downwards through a **live prop**. The author writes nothing for it: a prop is live when some parent in the site passes it an expression that reads state, and the compiler finds those parents.

```tsx
export function Badge({ count, label }: { count: number; label: string }) {
  return <span class="badge" hidden={count === 0} aria-label={label}>{count}</span>;
}

<Badge count={items.length} label="Items in cart" />
```

In the child:

- Before it compiles a module, the compiler reads the syntax of every module the pages reach and follows each value passed to a component back to where it comes from: a `$state`, a `$derived`, a `$resource`, a function of the component, a store, a live context, or a prop that is itself live. State is so followed through every component between. A module counts when a page reaches it through imports, used or not. A prop is live or not for the whole site, and the same component costs nothing where it is used with values of the build only (below).
- A parameter that shadows a state variable is not state, and what a client-list row gives a plain component does not count, because that one is inlined ([11.2](#112-client-lists)). A value read from the item of a row follows state where its list does.
- An error that a component has only because a parent passes it state names that use and its place, and each use before it, up to the one whose value is state of its own component. They may be in other files.
- A live prop is read like state. Bindings, derived constants, effects and client functions that read it follow it.
- It is read by its name in a destructured parameter, renamed or with a default, as `props.name`, or as `rest.name` where a rest element holds it. `props["name"]` reads a prop that no use gives state or a handler, such as `props["aria-label"]`. In a component with a live prop any other use of the props object or of that rest element is refused ([section 26](#26-milestones)), because a copy of it would not follow the parent, except a spread in JSX.
- `{...props}` or `{...rest}` on a host element binds each live prop it holds and the element does not write after it, by the table of [7.3](#73-attribute-values), and a live URL is checked as ever ([21](#21-security)). On an `<input>`, `<select>` or `<textarea>`, `value` and `checked` are bound as properties, and a use that gives none leaves the control alone ([8.9](#89-form-controls)). On a component it passes them on. The compiler knows the names from the parents, so it refuses at compile time a name the build would refuse in a spread. A live `class` or `style` in a spread must be a string.
- It is read-only. Assigning it is `SS1141`.
- Top-level statements must not read it (`SS1104`), and a plain `const` made from it follows it as a `$derived` does, where its name or pattern is one that `$derived` takes and it holds no JSX; elsewhere it is `SS1105`. In a row of a list in state and in a side that is hidden at build, where the prop has no value yet, the build leaves the constant out and the browser works it out. A constant made from the prop itself so follows everywhere, while one made from its first value, `let first = $state(value)`, is refused in such a row or side and wants `$derived(first …)`. A `$state` initialiser that reads it takes the build-time value and does not follow later changes, so a prop such as `start` gives a first value only, taken in the browser where the build has none ([8.7](#87-conditional-rendering)); the same holds for a field of a store or of a live context. Where nothing assigns that state it is the first value for good: a plain `const` and a statement may read it.
- `open === undefined` and `open !== undefined`, where `open` is a prop, ask whether a use gives it. Such a test is fixed for each use and follows nothing, where every use that gives state gives a value that the build knows and that is never `undefined`. The compiler settles that from the text: literals, a `$state` that starts with a literal and has no type arguments, a `$derived`, and operators and other such props. In doubt, as with `$state<boolean | undefined>(…)` or in a side of a branch, the test follows as any other read.
- A form of a component that is chosen by whether a prop is given, `render ? <Part … /> : <button … />` ([7.1](#a-root-chosen-in-the-build)), takes the state and the handlers of the uses that give that prop, and of no other. What stands between the tags is the prop `children`. What a spread gives is read from the text of the site and not from its type, which may be wider or narrower than the value (chosen by the builder, to be confirmed by the owner): an object literal and a `const` that holds one, an item of an array of such objects, a choice among these, and the props of the component around it, `{...props}`, which hold what the uses of that component give. Any other spread counts as giving every prop. A name written after the spread stands in its place, and `render={undefined}` gives none. What the other uses pass does not make its values follow. A build in which such a use comes to a form that was compiled without it stops and names the form.
- A `$state` made from it that nothing assigns, `let first = $state(value)`, is that first value and never changes. The page has no binding for it, and it is in the captures only where client code reads it; it makes nothing live. Two reads keep it a state: `value` or `checked` of a control, which a browser may restore, and what another component is given. So does a side that is hidden at build and a row of a list in state, where the prop follows state and its value is still to come: the browser takes the first value it is given, a plain constant from it is `SS1105` and wants a `$derived`, and in a build-time provider of it, a component that reads the field takes that first value once, when its row or side starts, and does not follow it. A provider that has the value in the build gives its readers nothing to follow, so they are as static there as without such a row. One that gives a function beside it, `{ first, key: (one) => … }`, is not: give functions by a provider of their own. Nor is one in whose own elements something else is written. A use to which nothing that follows is given is at rest as a whole, whatever other uses and other pages give the component, and also where it writes in elements of its own: the page has no data, no mark and no script for it, unless something in it runs for another reason, such as a reader with a handler that calls a function of the provider. Elsewhere a plain constant and a statement may read it, and in the value of a build-time provider it makes nothing follow. A component that works out its markup once, from a prop a page may control, says so with this form. A value that is changed in place, `rows.push(x)` or `box.n += 1`, is no first value either, and is `SS1102`.
- A component with a live prop is live, so it returns one host root. Each live prop takes one of the 31 bits ([8.2](#82-state)). A name that such a component hands on by `{...props}`, and that follows state in the part below only by another use, is no state here: where a component has more than 31 of both, those take one bit together.
- **A prop declared `unknown`**, or an array of it, says nothing about what it holds, so each use answers for its own value. Where a script of the component reads the prop, or that of one it hands the prop to, or a reader of a context it goes into, the page has to hold the first value: a use that passes state must then give every prop of that declaration which some use passes state to a value whose type is JSON-serialisable. Any other type is `SS1131` at that use, with the prop named: `unknown`, `any`, an error type, a class, a function, a `Date`. Where the component only writes a text or an attribute with it, the browser gets the value from the push, and it may be anything the type takes. A value is judged once, where it is first given: a live prop declared `unknown` that is passed on unchanged was judged there. A use that passes no state may give anything the type takes. If the component has a script of its own that reads the prop in such a use, the build checks the value itself (`SS2020`), whether or not another use passes state. The error stands at the use that gives the value, and the message names the use that makes the prop follow state, if there is one. Inside the component the value stays `unknown`, and a prop declared `any` is refused there. A field of a build-time context declared `unknown` is judged the same way, at its provider ([13.1](#131-build-time-context)). A prop whose type is a type parameter of the component, `function Gen<T>({ value }: { value: T })`, or an array of one, is judged in the same way, and so is what that component passes on.
- The type of any other live prop must be JSON-serialisable (`SS1131`), because the initial value may be captured. It is captured only when client code can read the prop before a push arrives: in a handler, an effect, `$client`, a client function, a constant that computes its value with a call, a client list, a binding that also reads other state, or a side of a branch whose condition does. A prop that is not captured has no value in the browser before the push, and nothing that reads it is written until then, whatever else a flush writes: the first pass of the rows of a list, a control that is put back, a change of the component's own state. `children` and a prop given JSX are never live: state inside that JSX is bound by the component that wrote it.

In the parent:

- **A function that a use gives and only the build can call**, `{children ? children(value) : value}` or the same in two `return`s, is called by the build, and the browser gets the other side alone. The call is the whole child of a host element, or one side of a condition that is fixed for each use, and it reads live props and fields of a build-time context that follows, no state of the component. So a use that gives the function is not refused for what another page passes. A use that gives both, the function and a value that follows state there, stops the build with `SS2070`, which names that use and the ones around it: which provider stands around a use is known only at render. A use that gives the function beside something else that follows, such as a class, keeps the text of the build while the rest follows. In a side that is hidden the function gets the value of its use as well, also where a component in between passes both on. A function that stands inside an object that is spread is subject to the limit of [7.1](#a-root-chosen-in-the-build).
- Any prop of a component may be passed an expression that reads state, a derived constant, a live prop, a live context, a store or a resource. State the compiler finds in such an expression and cannot follow to the component is refused ([section 26](#26-milestones)). A function of another module that reads a store is not looked into, here as in every binding: read the store in the component.
- A build-time value passed to a live prop is fine and costs nothing extra.
- A live value passed to a tag the compiler cannot follow ([10.3](#103-load-strategies)), or beside a spread of anything but the component's own props, is refused ([section 26](#26-milestones)).
- The pass is a binding of the parent. The build writes the parent's marker on the child's root as `data-o`, with `data-i` and `data-v` when the child is inside a loop, and the parent's flush has one statement per child.

In the browser:

- When any live prop of a child changes, the parent pushes all of that child's live props in one call, in the order of their names; one the usage does not pass is `undefined`, and the default of the parameter, which must be a literal, applies to it as it does in the build. The child flushes once. It leaves out the values that are `Object.is`-equal to the ones it holds wherever that can be observed: when it has an effect, or blocks that read different props. A child whose bindings all read the same props writes them again, which changes nothing on the page.
- A push to a child that has not attached is kept for it.
- The child flushes inside the parent's binding pass, so the child's effects run before the parent's effects of the same pass.
- A child that has not attached yet, because its `load` is lazy or because the parent flushed during its own attach, takes the kept values at step 2 of its attach ([10.2](#102-attach-order)) and flushes once. Until then its HTML shows the build-time value.
- Pushed values are passed by reference. Nothing is serialised after the initial capture.
- The channel is one shared module of about 120 bytes holding a `WeakMap` from root to pending values and receiver. Only components that pass or have a live prop import it.

An instance attaches only when it has to. If a component's only client code is bindings, branches, projections and client lists on its live props, the handlers it is given and passing either on, and a usage passes build-time values to all of its live props and no handler, that instance is written without `data-c`, with no marker, with only the side of a branch that is shown and only the rows of a list that are shown, with no `data-k` and no `<template>`, and the page does not load the chunk for it. A `load` on that usage still holds for what stands inside ([10.3](#103-load-strategies)). The components it passes them to are then written in the same way. A handler of a host element that does nothing but call a handler prop with `?.`, as in `onClick={(event) => onPick?.(event, id)}`, counts as one that is given: where the prop is absent, JavaScript does not evaluate the arguments either. Anything more in its body, or a parameter with a pattern or a default, keeps the script. The wrapper `<span>` of a text binding stays, so the elements are the same in both forms. A component one of whose rows holds a component with a handler, state or work of its own that the list starts ([11.2](#112-client-lists)) always attaches; one that the row holds whole starts by itself, as anywhere.

Live props go one way. A child reaches its parent through a handler the parent gives it ([9.1](#91-handlers)), or through a live context or a store ([section 13](#13-shared-state)).

#### Worked example

```tsx
export function Stepper({ max }: { max: number }) {
  let count = $state(0);

  return (
    <div class="stepper">
      <button onClick={() => (count = Math.min(max, count + 1))}>Add</button>
      <Badge count={count} label="Items" />
    </div>
  );
}
```

With the `Badge` above, `<Stepper max={3} />` builds to:

```html
<div class="stepper" data-c="s" data-p="[3]">
  <button data-r="s0">Add</button>
  <span class="badge" hidden aria-label="Items" data-c="b" data-o="s1">0</span>
</div>
```

```js
// stepper chunk
import { push } from "/_stato/props-1C2D3E4F.js";
export default (r) => {
  const [m] = JSON.parse(r.dataset.p);
  const b = r.querySelector("[data-o=s1]");
  let c = 0;
  r.querySelector("[data-r=s0]").addEventListener("click", () => {
    c = Math.min(m, c + 1);
    push(b, [c]);
  });
};
```

```js
// badge chunk
import { receive } from "/_stato/props-1C2D3E4F.js";
export default (r) => {
  receive(r, ([c], [n = r, m] = r.childNodes) => { r.hidden = c === 0; (m ? r : n).textContent = c; });
};
```

`Badge` reads `count` only in bindings that a push triggers, so its root has no `data-p`. `label` is read only at build time. `receive` registers the function and calls it at once if a push is already waiting.

Used elsewhere as `<Badge count={3} label="New" />`, the same component builds to `<span class="badge" aria-label="New">3</span>`, with no `data-c` and no script.

## 9. Events

### 9.1 Handlers

```tsx
<button onClick={() => (count += 1)}>Add</button>
<input onKeyDown={onKey} />
```

A handler is an inline function, the name of a client function, or a resource's `refresh` ([12.4](#124-resource)). On a host element it may also be the name of an import, of a module-scope function or of a module-scope `const`, such as `const save = debounce(store)`, which cannot assign the state of a component: it is attached as it is, direct and not passive, and gets the event. A module-scope `let` is refused, because the listener would keep the value of the moment it is attached. Any other expression is `SS1200`. On a host element a handler is attached.

**Handlers given to a component.** An `on*` prop of a component takes a handler too, and that component decides where it goes:

```tsx
function Choice({ value, onPick }: { value: string; onPick?: (value: string) => void }) {
  return <button onClick={() => onPick?.(value)}>{value}</button>;
}

<Choice value="red" onPick={(value) => (picked = value)} />
```

- The prop's name starts with `on` and a capital letter. A function under another name, such as `textOf`, is a function of the page (below). A value that is no function under such a name, `onSale={count > 2}`, is a prop like any other and may follow state. The name says so on a component or an element alone: a function in a field of a context, `value={{ value, onPick: (n) => { … } }}`, is one of the page under any name.
- The handler runs in the parent, reads and assigns the parent's state, and flushes the parent. It may take any arguments and return a value.
- It may be written in the parent, be the name of one of its client functions, of a module-scope function or of an import that is a function, be a `refresh` alone, be a handler the parent was itself given, or be chosen among these but a `refresh` by a condition (`busy ? undefined : save`), which is read at each call.
- The child may call it in client code, attach it to a host element (`onClick={onClick}`), pass it on to another component, or let `{...props}` or `{...rest}` do either. It is read-only and takes no default. Code that the build runs may test it, not call it or hand it to a function.
- In the build the prop holds a function that stops the build with an error when it is called, so `{onRemove && <button onClick={onRemove}>…</button>}` renders by whether the parent gives one. Where a condition chooses the handler and reads only props and constants of the component, or a literal constant of the module, `onRemove={locked ? undefined : remove}`, the prop holds what the condition gives. Where it reads anything else, such as state, a global of the browser or an import, or calls a handler, the prop holds the function. The build has no state to run a handler on. A function of another kind that reaches such a prop is a build error with no `SS` code.
- Whether an import is a function is read from the site module that declares it: a function declaration, or a `const` whose value is written as a function or names one. A `const` that a condition chooses is one where each side is. A member of a `const` object, `formats.price`, also of `Object.freeze({…})`, is read in the same way, also through a namespace, `library.formats.price`, and an object that another module passes on. An import that is anything else, `onSale={SALE}`, is a value. The compiler does not look into a package that is no source package, nor at what a call returns, `const save = debounce(store)`: a function from there is `SS1131` where it is given, and is written `onPress={() => save()}`. What no type tells to be a function is the build error above.
- The parent leaves its handlers on the child's root when it attaches, and the child reads them at each call. Until the parent has attached, a call does nothing. Roots attach in document order ([10.2](#102-attach-order)), so with the same `load` an effect of the child already finds them.
- A child whose only client code attaches given handlers or passes them on attaches only where a parent gives it something, like one with live props ([8.12](#812-live-props)). One that writes a handler of its own in a condition, `onSave ?? (() => …)`, always attaches. A child may leave a handler it is given unused.
- The listener of a given handler is direct and never passive, because the child cannot see what the handler does.
- A client-list row gives handlers to its components too, and such a handler reads the current item of its row ([11.2](#112-client-lists)).

**A function of the page.** A function given under any other name, `<List textOf={(one) => one.name}>`, is called by the build, which writes the first HTML with it, and by the browser where client code calls it.

- It is a value of the build, and costs nothing, until a component that a page renders calls it in the browser: in a handler, an effect or a client function, or in an expression that also reads something that changes. The compiler follows it there through every component that passes it on, and through a field of a context ([13.1](#131-build-time-context)). The component tells which uses give it to the browser: where its own script calls the function, in a handler, an effect or beside state of its own, every use does; where it only makes a text or an attribute that follows a prop, a use that passes state does, and any other use stays as the build wrote it, with a function in any form, whatever another page passes. So does a provider that holds a function, with the components that hand one to it: they have a script on a page only where something inside takes the function there. A use that passes only a handler counts as one that passes state where a context lies between. Where the component reads the value from a context, a use passes state if a provider of a context that the component reads follows around it; the nearest provider counts, also one that a component writes around what it is given ([13.1](#131-build-time-context)). A plain component that a client-list row writes in place ([11.2](#112-client-lists)) gets it as any other prop.
- The component that writes it then has a script and leaves it on the child's root, as a handler. It may be written in place, be the name of a function of the component or the module or of an import that is a function, or be chosen among these by a condition. A `const` of the module that names one, and a member of a `const` object of the module, an import or a namespace, `textOf={formats.name}`, are followed too. What it reads of the build is captured.
- Any other form of a value whose type may be a function is `SS1131` where it is given, to a component or in the value of a provider, if a script of the component calls it, or a reader of a context it goes into: a call, `textOf={make(1)}`, an index, `formats["name"]`, a name taken out of an object, another constant of the component, a static method, and a function in a spread. An object whose type says only that it may hold a function, `<Box {...root} />` with `root?: BoxProps`, and a member of an object prop, `onPick={root?.onPick}`, are judged by what each use gives: without a function they build, and with one the render stops at the use that gives the object (`SS2026`). The compiler does not look into what these give, and the browser would find no function. In the row of a client list, a component that the row writes in place runs the expression itself, so any form will do. The build checks once more what each such component got, and stops at a function that the browser would not have (`SS2025`), or has another of (`SS2022`): one that `arm(formats)`, `Object.assign(formats, …)` or another module put in the place of the declared one while the modules loaded. Not seen, as for any value ([8.8](#88-captures)): a handler, `onPick={formats.pick}`, whose object was set again in a way that the text of the module does not show, since the build does not read it, and a `const` that another module exports, `export const price = formats.price`.
- A default in the parameter is `SS1900`: `(textOf ?? plain)(one)` chooses where it is called.
- What it reads may follow state, and so may the item of a row: `<Days disabled={(day) => day > last} />`. Everything that the component makes with it, a text, a derived constant, an effect, a context, then follows that state as well, as with a live prop ([8.12](#812-live-props)), also in a component that nothing else makes live. Where the components that get it only write a text or an attribute with it, and read no state of their own there, a push may bring it as a live prop. It may then have any form whose type says that it is a function, `textOf={make(1)}` or `formats[0]`, unless it takes its name from inside a component: those of a `const` of the component stay `SS1131`. Where a script of the component calls it, in a handler, an effect or beside state of its own, or a reader of a context does, a push says only that it may answer otherwise: the component reads the function itself at each call, also before the first push. The value of a control, a row of a list over state of its own and a side that such state shows count as calls of a script. A function of the component may call it, `const label = () => textOf(1)`, and what reads that function follows the state too; in a component with state, a handler or an effect of its own it is `SS1131` where only a text or an attribute that reads no other state calls that function. So is a `const` that is made with a call. The way out of both is the call in its place. Given on beside other state of the component, `<Row k={k} textOf={textOf} />` or `children({ k, textOf })`, it is sent with that state, by its name as in a function around it, `textOf={(n) => textOf(n)}`, or in one of the component that calls it.
- It changes no state (`SS1900`), because the build calls it too: that is a handler, with a name that starts with `on`.
- Its prop may hold a value as well, `boolean | ((day: number) => boolean)`: such a value is captured where a use gives it. One that follows state is `SS1900` in a site where another use gives a function, because the two reach the browser by different ways. There it is `disabled={() => isOff}`.
- It must run in both places. One that reaches a Node module or `process` is `SS1134`, and the message names the component that calls it.
- `load="eager"` on a component that is given one is `SS1900`, because it could start before the component that gives it.
- A function alone between the tags, `<List>{(n) => …}</List>`, or the name of one of the module or the component, `{upper}` or `{fmt.low}`, is the attribute `children`. One that is imported or comes from a prop is known only as a value there: where the browser has to call it, the build stops with `SS2025` and asks for a prop with a name of its own. One that makes JSX is a value of the build, and `SS1900` where it reads state.

`onClickCapture` (any event name plus `Capture`) listens in the capture phase.

An inline arrow function whose body is an expression, or a block with no `return`, `var` or function declaration, is spliced into the listener. Any other inline handler is kept as a function and called with the event. A kept `function` expression is called with its element as `this`, as a listener is, whether its listener is direct or delegated.

### 9.2 What the compiler does for you

**Delegation.** When several elements of a component handle the same bubbling event, or the element is inside a loop, the compiler attaches one listener to the root and matches with `closest`. A single element gets a direct listener, except in a component in a row, whose handlers are heard on the parent of the list ([11.2](#112-client-lists)). Delegation must be unobservable: `e.currentTarget` is rewritten to the matched element, and a handler that calls `stopPropagation` or passes the event object elsewhere is attached directly. So is a handler that names a client function, because rewriting `currentTarget` inside a function other code also calls would be wrong for one of its callers. Elements that handle the same event and nest in the component's JSX all get direct listeners, so the bubbling order is the browser's own.

**Events that do not bubble** are always attached directly: `focus`, `blur`, `mouseenter`, `mouseleave`, `pointerenter`, `pointerleave`, `load`, `error`, `scroll`, `scrollend`, `toggle`, `beforetoggle`, `invalid`, `cancel`, `close`, `command`, `contextlost`, `contextrestored`, `cuechange`, `interest`, `loseinterest`, `scrollsnapchange`, `scrollsnapchanging`, `webglcontextcreationerror`, `webglcontextlost`, `webglcontextrestored` and all media events. So is an event of the author's own, one that the types of `statosphere` do not have: whether it bubbles is known only to the code that dispatches it.

**Events that already fired.** An image may have loaded before the script attached. For these events the compiler checks the element's state at attach and, if the event already happened, calls the handler once, right after its listener is registered, with a new `Event` of that type whose `target` and `currentTarget` are the element (no event is made for a handler written in place that takes no parameter and does not read `arguments`):

| Event            | Element          | Already fired when               |
| ---------------- | ---------------- | -------------------------------- |
| `load`           | `img`            | `complete && naturalWidth > 0`   |
| `error`          | `img`            | `complete && naturalWidth === 0` |
| `loadedmetadata` | `video`, `audio` | `readyState >= 1`                |
| `loadeddata`     | `video`, `audio` | `readyState >= 2`                |
| `canplay`        | `video`, `audio` | `readyState >= 3`                |

The listener stays registered. No event is dispatched, so listeners the author added by hand do not run a second time.

- The test reads the element's state as the table gives it and nothing more. An `<img>` with no `src` is complete with no width, so its `onError` is called at attach. Where a browser has set the state and still holds the event in its queue, the handler runs at attach and again for the event; write such a handler so that a second call does no harm.
- The call is part of attaching: a handler that throws there ends that component's attach, as any error in it does ([10.2](#102-attach-order)).

**Passive listeners.** `scroll`, `wheel`, `touchstart` and `touchmove` handlers are registered passive unless the handler, or the client function it names, calls `preventDefault` on the event, assigns its `returnValue`, or passes the event elsewhere. A delegated listener is passive only when every handler in it is. For these four events the option is always written, `passive: true` or `passive: false`, because browsers make such a listener on `<html>` and `<body>` passive when the option is absent.

### 9.3 Listeners outside the component

Listeners on `window`, `document` or any element the component did not render are written by hand in `$client` with `addEventListener`. The compiler does not wrap them.

## 10. Lifecycle and load strategies

A static page has a short life: the HTML arrives, each live component attaches once, and nothing unmounts, because every navigation loads a new document.

### 10.1 `$client`

```tsx
$client(() => {
  const io = new IntersectionObserver(([entry]) => (inView = entry.isIntersecting));
  io.observe(video);
});
```

- `$client(fn)` is an expression statement at the top level of a component body, and `fn` is an inline arrow function or function expression. Any other form is refused ([section 26](#26-milestones)).
- Runs once per instance, at attach, after refs resolve and before effects first run.
- May be `async`.
- It returns nothing. A built page never removes an instance, so a cleanup would have no caller; hot reload in dev and a mount in an editor undo what the instance set up by themselves ([18.3](#183-hot-reload), [17.10](#1710-mounting-in-an-editor)). A `return` with a value in the body, or an expression body that is a function, is `SS1150`. An expression body that is anything else, such as a call, is allowed and its value is ignored.
- What the promise of an `async` body resolves to is ignored.
- Several `$client` calls run in source order.

Observers, timers, `matchMedia` and `window` listeners are plain browser code inside `$client`.

### 10.2 Attach order

For one instance:

1. Read captures.
2. Initialise state. Live props take any value the parent has already pushed ([8.12](#812-live-props)).
3. Resolve refs and markers.
4. Read control-bound state from the DOM ([8.9](#89-form-controls)), before a listener or anything the author wrote can run. Flush once if it differs, and write the controls that are not read, each after its handler has taken what a visitor did before. No effect runs in this flush. The first pass of a client list whose rows hold a component with state, or a control that a visitor may have changed, is part of it ([11.2](#112-client-lists)).
5. Register listeners.
6. Run `$client` bodies.
7. Run each effect once.
8. The page entry sets `data-enhanced` on the root.

Across instances, eager roots attach in document order. A parent therefore attaches before any live component inside it. A root in a branch that is hidden attaches when the branch is first shown ([8.7](#87-conditional-rendering)). When a live component returns another one, both attach on the one root, the outer one first ([7.1](#a-component-as-the-root)).

What the browser makes after the page has started, rows and sides together, attaches in two passes where a behaviour stands around a live component in one of them: first every eager root up to step 5, so all have their first values and hear their contexts, then the behaviours and steps 6 to 8, in the same document order. So a behaviour finds the components inside its element written, and what starts keeps its order. A page without that is as it was, but a component with an effect or a `$client` that stands in such a row or side on one page has a slightly longer script on every page. A component whose script is still on its way, by a `load`, and what a component inside makes itself, such as the rows of its own list, may still come after the behaviour.

A component that throws during attach is reported with `reportError` and skipped. Other instances still attach.

`data-enhanced` means the attach function returned. An `async` `$client` body may still be running at that point. A component that needs a later signal, such as "the first frame is playing", sets its own attribute through a binding.

`$dev` is a global boolean: `true` on the dev server, replaced by `false` and removed with its branch in a build.

### 10.3 Load strategies

`load` is written where a live component is used and decides when its chunk is fetched and attached:

```tsx
<AmbientVideo load="visible" src={src} />
```

| `load`              | The page entry                                                                                    |
| ------------------- | ------------------------------------------------------------------------------------------------- |
| `"eager"` (default) | Imports the chunk statically and attaches as soon as the document is parsed                       |
| `"visible"`         | Observes the root; imports the chunk when it comes within `load.visibleMargin` (default `200px`)  |
| `"idle"`            | Imports in `requestIdleCallback`, at the latest after `load.idleTimeout` (default 2000 ms), and after that time where it is unsupported |
| `"interact"`        | Imports on the first `pointerenter`, `focusin` or `touchstart` on the root                        |
| `{ media: "(…)" }`  | Imports when the media query first matches                                                        |
| `{ interact: id }`  | As `"interact"`, on the element with that id as well as the root                                  |

- `"eager"` written on what stands in a late component also says that it does not wait for that one (below).
- Module scripts run after parsing, so no component ever waits for `DOMContentLoaded`.
- `load` is evaluated at build time and may differ per usage. It is not passed to the component.
- A value that is none of the above is a build error at render that names the usage. It has no `SS` code, because `stato check` reports it first as a type error.
- `load` on a component needs the compiler to find that component: a component function declared in the module, or imported from a site module by a named, renamed or default import, through `export … from` and `export *` re-exports. On a tag it cannot follow (a member expression, a local alias such as `const V = Video`, a package component) `load` is refused ([section 26](#26-milestones)). A component whose only client code is a handler or a binding on a tag held in a variable is live by a type, which another module cannot read from its syntax; `load` on such a component is refused by position too.
- `load` on a static component is `SS1210`, and so is `load` on a host element without `use`. Where the element has a spread, only the build knows whether that brings a `use` ([14](#14-behaviours-the-escape-hatch)): `load` is accepted there, and is `SS1210` when the page is rendered and no `use` arrives. A `load` that is `undefined` or `"eager"` asks for nothing and is no error there.
- A component used with two strategies on one page, one of them eager, is imported statically, once. Its lazy roots still wait for their trigger.
- **The code of a late component is not in the first script because of its module.** Where a page starts a component late and its module holds others, each live component of that module is a file of its own, and what they share of the module scope is one more, so there is still one of each `const`, store and function. A module that declares a `let` or `var` that client code reads stays in one file, since an imported name cannot be assigned; so does one that a plugin writes. A library, which does not know the pages, is built by module as before.
- **A late start costs one round trip.** Where the chunk of a late component imports others that the first script does not have, the page entry asks for all of them together, and not for one level after the other. It holds each address once, in a table. A page whose late chunks import nothing new has the entry it had.
- Only the strategies a page uses appear in its entry.
- **Until it starts, a late component shows what the build wrote.** Where a parent changes a prop or a context before the script has come, the text of the build stays, and the component takes the newest values when it starts. That is what `load` asks for.
- **`load` on what the browser makes with values of its own** is `SS1330`: a component with a `load` in a row of a list, or in a side that the page does not show at first, that shows what follows state, from a prop or a field of a live context, itself or in a component that waits with it. The build has no text for it, so it would stand there empty, or with the value of an earlier one, until its script came. Write the `load` on a component that holds the whole row or side, or the list, or leave it out. Only the render knows whether a side is shown at first, so the build and dev report it, and `stato check` does not. A component whose values are all fixed keeps its `load` there. So does one that shows none that follows state and gives them to effects, handlers and behaviours alone: nothing on the page is wrong before it starts. When it does, an effect and a handler read the newest value, and a behaviour gets the first one, that of the moment when the row or the side was made ([14](#14-behaviours-the-escape-hatch)).
- `"interact"` does not replay the event that triggered the import. A first tap on a touch device can arrive before the chunk does. Use it for hover and keyboard paths, not where the first tap must count.
- **What stands in a late component waits with it.** A live component or a behaviour that a component with a `load` writes in its own markup is not in the first script because of that place. Its chunk is fetched together with that of the outer one, and it starts straight after it, so a prop or a handler that the outer one gives is there when it does. This holds at any depth, through components with no script too.
  - One with a `load` of its own keeps it. Its trigger is watched once the outer one has started, never before.
  - A component that is used elsewhere on the page as eager is imported once, statically. Its places in a late component still wait.
  - **`load="eager"`** written on one means "do not wait". It is in the first script and starts with the page, before the outer one, so a handler or a live prop that the outer one gives is not there until the outer one has started. What it writes in its own markup does not wait either. It still waits for a late provider whose live context it reads. A behaviour on the element of a component starts with that component at the earliest, whatever its `load`.
  - It holds too where the outer one has nothing to start in this use, because it is given no handler and no state ([8.12](#812-live-props)). Its element then has the `load`, `data-c="-<id>"` in place of its own id, and no script: only the time at which the others start. So `<Command load="visible">` in a closed dialog waits, with or without an `onChange`. The build writes it only where a live component or a behaviour inside waits for it, in whatever module or package that is, and otherwise the `load` leaves no trace. A behaviour on the element itself takes that `load` when it has none of its own, or `"eager"`.
  - Where the outer one fails to load or to start, those inside start all the same.
  - JSX that is given to the late component as a child or a prop belongs to the one that wrote it, and does not wait: `<Panel load={{ media: "(min-width: 60rem)" }}><Theme /></Panel>` in a page starts `Theme` at once, since on a narrow screen `Panel` never starts and the button of `Theme` would do nothing for good. What the outer component does hand to such a child is a live context, and a component that reads one waits for its provider. JSX inside an object, or made by a function that the late component calls, counts as its own.
- **`{ interact: id }`** is for a part of the page that is hidden until another is used, such as the list of a select: `<div id={list} popover="auto" use={listbox} load={{ interact: trigger }}>`. Hidden, it is never `"visible"` and is not touched itself. The id may come from `$id()`. The element is looked up at each event, so it may come later, in a branch or a row. The root itself is watched too, so a popup that a shortcut or a script opens starts when it is touched. If one of them is hovered or holds the focus when the watch begins, that counts: so does the first hover of a trigger that stands in the same late component. Nothing is replayed, so the popup may be open by the time the script runs: the code sees that in the page, with `root.matches(":popover-open")` or the `open` of a `<dialog>`.
- A provider of a live context may be late. Each component that reads the context waits for it as above. A component in a row of a client list has no start of its own, so where only the row reads the context of a late provider, and the component with the list is not in the markup of that provider and does not read the context itself, it is `SS2030`.
- `load` on a component that has no element of its own ([7.1](#a-provider-as-the-root)) is refused. Such a component may stand in a late one, and then waits as any other. What stands in it waits for the same late roots, not for it: its mark is no element around them.

### 10.4 Back/forward cache

A page restored from the back/forward cache keeps its DOM and its script state, so nothing re-runs. A component that needs to react listens for `pageshow` in `$client`.

### 10.5 Worked example

```tsx
export function AmbientVideo({ src, poster, label }: Props) {
  let inView = $state(false);
  let paused = $state(false);
  const video = $ref<HTMLVideoElement>();

  $client(() => {
    const io = new IntersectionObserver(([entry]) => (inView = entry.isIntersecting));
    io.observe(video);
  });

  $effect(() => {
    if (inView && !paused) video.play();
    else video.pause();
  });

  return (
    <figure>
      <video ref={video} src={src} poster={poster} muted loop playsinline />
      <button aria-label={label} aria-pressed={paused} onClick={() => (paused = !paused)} />
    </figure>
  );
}
```

Production chunk, unminified:

```js
export default (r) => {
  let v = false, p = false, d = 0, busy, live;
  const el = r.querySelector("[data-r=v0]"), b = r.querySelector("[data-r=v1]");
  const u = () => {
    if (busy) return;
    busy = 1;
    try {
      do {
        const m = d;
        d = 0;
        if (m & 2) b.ariaPressed = p;
        if (live && m & 7) { if (v && !p) el.play(); else el.pause(); }
      } while (d);
    } finally { busy = 0; }
  };
  b.addEventListener("click", () => { d |= 2, p = !p; u(); });
  {
    const io = new IntersectionObserver(([e]) => u(Object.is(v, v = e.isIntersecting) || (d |= 1)));
    io.observe(el);
  }
  d = live = 4;
  u();
};
```

`src`, `poster` and `label` are read only at build time, so nothing is captured and the root has no `data-p`.

## 11. Lists

A `.map()` in JSX over a build-time array with no state involved is plain build-time rendering and has no rules. This section covers lists that change in the browser. There are two kinds, and they cost very different amounts.

The callback of a `.map()` that the build renders, over plain data or in a projection, may name values before its `return`, state or not:

```tsx
{weekdays.map((name, i) => {
  const day = days[i]!;
  return <button aria-label={day.text} onClick={() => pick(day.date)}>{day.text}</button>;
})}
```

A `const` that reads no state is a value of the build, and a capture where client code reads it ([8.8](#88-captures)). One that reads state follows the rules of a derived constant ([8.3](#83-derived-constants)), with a pattern of plain names too. Each element that reads it computes it, in the flush and in a handler, where it has the value of the moment the event arrives and does not change when the handler assigns state. What it reads of the callback, the item and the index, is a capture of that element, so an element of an inner loop cannot read one that is made from a name of the outer loop. A `let`, another statement that reads state and a function that reads state are refused in such a callback (`SS1900`), and so is every statement in the callback of a client list.

A text in a row keeps its text node in every kind of list, so a press on a row whose texts are written again keeps its click ([8.6](#86-text-bindings)).

### 11.1 Projections

A projection shows, hides and reorders rows that were all rendered at build time. No element is created in the browser.

```tsx
const shown = $derived(
  people
    .filter((p) => (team === "all" || p.team === team) && p.name.toLowerCase().includes(query))
    .toSorted((a, b) => (a[sortBy] < b[sortBy] ? -1 : a[sortBy] > b[sortBy] ? 1 : 0) * dir),
);

<output>{shown.length} of {people.length}</output>
<tbody>
  {shown.map((p) => (
    <tr key={p.id}>
      <td>{p.name}</td>
      <td>{p.team}</td>
    </tr>
  ))}
</tbody>
<p hidden={shown.length > 0}>No matches</p>
```

A projection is a build-time array followed by any chain of `.filter()`, `.toSorted()`, `.toReversed()` and `.slice()` whose arguments read state, ending in a `.map()` in JSX. The chain is written inline in JSX or in a `$derived`, and may start from another `$derived` that is itself such a chain, so a page of the filtered rows is `shown.slice(from, from + size)`. `.sort()` and `.reverse()` mutate and are `SS1102`.

- The array is a name, or a chain of property reads, that holds a build-time value or a module-scope value.
- A first link that reads no state belongs to the build: in `people.filter((p) => !p.retired).filter(…)` the rows start from the first filter, and what it leaves out reaches neither the page nor the island. A `$derived` that reads no state is such a link too. Other client code of the component may then read neither that `$derived` nor the whole of the array behind it: both are refused, because they would ship what the build left out. A plain `const` has no such limit and is the better place for a build-only filter.
- The `.map()` is the whole of a `{…}` child, and its callback is written in place and returns the row, with constants before the `return` if it needs them.
- A projection may sit anywhere a branch may ([8.7](#87-conditional-rendering)), except in a loop and inside `<svg>` or `<math>`, where it is refused. In the children of a component, at any depth of components, it is written as often as the component writes them, and each copy orders its own rows. In a component that returns another component the places of the rows are written with the other captures of the root, in `data-p`.

At build time:

- **Every source row is rendered.** Rows in the initial projection come first, in projected order. The rest follow with `hidden`.
- Each row is one host element, or one component that returns one host element (`SS1300`), with a `key` (`SS1301`). A fragment or a conditional is not one. A component is followed to its declaration, so one held in a variable, one with several `return`s and one that returns another component are refused. A component that returns `<Slot of={render ?? <span />}>` counts by the element that the row comes to: the one after `??` where the row gives no `render`, or an element of HTML that the row gives. A `render` that holds a component is refused (`SS1300`). `hidden` is refused on `<Slot>` and on that element. *Decided by the coordinator on 2026-12-29, to be confirmed by the owner.* It is a component like any other in a loop, with its own root and state, and the projection adds its marker to the element the component writes. Keys must be unique strings or numbers, and the same value may not appear twice in the array (`SS2040`), because the browser finds a row through its item.
- `hidden` on a row root is refused, in the row and in the component that writes it: the projection owns it. A component that is the row may put its own props on its root with a spread, `<tr {...props}>`, since the row shows which it gives: `hidden` there, or a spread, which may hold it, is refused. Another use of the component may pass it `hidden` from state: the row then gives the component the `hidden` that the projection has set, so its script changes nothing. That is refused, with the place of the other use, only where the row passes state as well and the component reads `hidden` for more than this spread, such as `props.hidden` in a test, because the row has no `hidden` of its own to follow.
- The fields that the filter and sort callbacks read are written to a data island, one entry per row, in the order of the source array, with the place of each row in the page beside them. A sort that finds two rows equal keeps them in source order, so the browser needs it. Fields used only for rendering are not included ([8.8](#88-captures)).

In the browser, a flush that touches the projection:

1. Recomputes the projected order from the island.
2. Sets `hidden` on every row not in it.
3. Moves the rows that are in it into order, relative to the list's static siblings. Only a visible row that is out of place is moved; a hidden row stays where it is. A row that is moved loses the focus inside it, as any node the DOM moves does.

Other reads of the projection, such as `shown.length`, use the same recomputed array.

Row content is build-time only. A binding inside a projected row may read state and the row's index and captures, like any element in a loop. The index of a row is its position in the page as built, hidden rows included, and never changes. The item of a row, read in a binding or a handler of the row, is a capture ([8.8](#88-captures)) and so a copy: compare rows by a field such as the key, never with `===` or `indexOf`.

Limits: every row ships in the HTML, and each flush touches every row. This is right for hundreds of rows and acceptable for a few thousand. Past that, the data belongs behind an API and a client list. The build warns above 2000 rows (`SS3030`).

### 11.2 Client lists

A client list is a `.map()` whose source array **is state**, a resource value, a store field or a `$derived` computed from them. Rows can appear in the browser, so the compiler emits a template. The source starts at a state variable, a live prop, a field of a store or of a live context, or at the `value` of a resource, and may go on through property reads, `.filter()`, `.toSorted()`, `.toReversed()`, `.slice()` and `$derived` constants; the browser evaluates all of it. The source may also start at a `$derived` that reads state in any other way, such as `const rows = $derived(search(films, query))` or `$derived(items.flatMap((item) => item.tags))`, or at a field of one: the browser runs the code and makes the rows, and a build-time array that the code reads is a capture ([8.8](#88-captures)). A `$derived` that is a chain of [11.1](#111-projections) on a build-time array stays a projection. The same code written in the JSX, `{search(films, query).map(…)}`, is refused, and its fix is to name it. The `.map()` is the whole of a `{…}` child and sits where a projection may ([11.1](#111-projections)).

```tsx
let products = $state<Product[]>(initial);

<ul>
  {products.map((p) => (
    <li key={p.id}>
      <img src={p.image} alt="" />
      <span>{p.name}</span>
      <data value={p.price}>{formatPrice(p.price)}</data>
    </li>
  ))}
</ul>
```

The compiler splits the row into:

- **A `<template data-t>`** in the HTML holding the row's static skeleton.
- **A fill function** in the chunk that is called once for each row. It finds the elements that vary and returns the function that sets them: their text, attributes and properties.

Build output:

```html
<ul>
  <li data-k="p1"><img src="/img/lamp.jpg" alt="" data-r="p1"><span data-r="p2">Lamp</span><data value="40" data-r="p3">€40</data></li>
  <template data-t="p0"><li><img alt="" data-r="p1"><span data-r="p2"> </span><data data-r="p3"> </data></li></template>
</ul>
```

```js
const tpl = root.querySelector("[data-t=p0]");
const fill = (li) => {
  const q = (n) => li.querySelector("[data-r=p" + n + "]");
  const img = q(1), name = q(2), price = q(3);
  let v0 = li, v1 = li, v2 = li, v3 = li;
  return (p) => {
    if (v0 !== (v0 = p.image)) {
      let u = v0;
      if ((u ?? false) === false) img.removeAttribute("src");
      else if ((u = safeUrl(u === true ? "" : `${u}`, 1)) !== img.getAttribute("src")) img.setAttribute("src", u);
    }
    if (v1 !== (v1 = p.name)) text(name, v1);
    if (v2 !== (v2 = p.price)) price.setAttribute("value", v2);
    if (v3 !== (v3 = formatPrice(p.price))) text(price, v3);
  };
};
const list = reconcile(tpl, () => products, (p) => p.id, fill);
```

The HTML and the JavaScript drawn here follow the emitted output, as Milestone 8B left it, with shorter names: the emitted names start with `$`, and `fixtures/client-list` holds the text as emitted.

Rules:

- The row template is written inside the list's parent, right after the last row. The rows of a list are the run of elements with `data-k` that ends at its template, so a list may have static siblings on both sides. The template is an element of that parent, so `:last-child`, `:only-child` and `:nth-last-child()` do not see the last row as last; `:last-of-type` does.
- Rows rendered at build time carry `data-k`, so the first assignment reuses them instead of rebuilding. A row the browser makes carries it where the client code looks for it, which is in a list with handlers in its rows or with a component that starts work, and in dev. `data-k` is the last attribute of a row, after `data-r` where the row has one. In a row an element carries `data-r` only when client code finds it by that marker: the row's root and the element of a branch are reached without one unless a handler is delegated to them. A key must be a string or a number and may not repeat (`SS2040`); the same item twice is allowed, since a row is found by its key.
- A source written with `?.map` that is `null` or `undefined` is an empty list, at build and in the browser.
- A list inside a branch runs while its side is shown and when the side moves in. At build a side that is not shown writes the row template and no rows.
- The callback is written in place, takes at most two parameters, and its body is an expression or one `return`. The row is one host element, or one component that returns one host element, with a `key` (`SS1301`), as in `{todos.map((todo) => <TodoItem key={todo.id} todo={todo} />)}`. It may also be a condition with such an element on every side, each with its own `key`: `part.type === "text" ? <p key={part.id}>…</p> : <pre key={part.id}>…</pre>`. A condition that can give nothing is `SS1300`: the list leaves the item out with `.filter()`. A row that is a component follows the rules of a component in a row below; its element is the row, so `data-k` is written on it. A `key` may read the callback's parameters and captures, never state.
- `reconcile` reuses rows by key, clones the template for new keys, removes rows whose key is gone and moves as few rows as it can, so a focused row keeps focus. Keys are compared as strings. The longest run of rows that are already in order stays and the others move, so two rows that swap are two moves; the row that holds the focus is never moved, and the run is then the longest one that holds it. New rows go in from the first to the last. When no row stays and the list is alone in its parent, the parent is emptied at once and, where the browser has `moveBefore`, put back in its own place before the new rows go in, so the browser lays them out as one piece; focus, scrolling and animations are kept. The element around the parent sees the move: a `MutationObserver` on it gets two records, a slot that holds the parent fires `slotchange`, and a `Range` around the parent collapses. A parent that is a custom element, has an `is` or a spread, or is not a plain element of the same component is never moved. It is one shared module, imported only by components with a client list.
- The list runs in a flush when state read by its source, by its key or by anything in its row changed. When the state its source reads changed, it reconciles the rows and evaluates everything in each row whose item is not the same value as before, so a row that keeps its key keeps its element and shows the item's new values. A row whose item is the same value evaluates only what reads other state that changed, and its key is not asked for: state is replaced, never mutated ([8.2](#82-state)), so an item changed in place is not seen. A list whose rows read the index, read state that the source reads too, hold a control or start work evaluates every row. When only other state changed, such as which row is selected, no row comes, goes or moves, and only what reads that state is evaluated, as everywhere else in a component, except that a row in which a side of a branch came in or went out is evaluated from there to its end; a list with a component that starts work (below) always takes the whole pass. Nothing runs at attach unless a flush does; a list whose source is a field of a store or of a live context runs once then ([13.3](#133-stores)). A component whose blocks all read the same state has no mask ([16.4](#164-client-variant)), and its list then runs in every flush.
- **A value is written when it is not the one the row was last given.** Each row keeps the last value of each of its bindings, and an equal one is not written again. The first pass writes all of them, except a class that the element already has. The `value` and `checked` of a control and `open` of a `<details>` or `<dialog>` are written in every pass that evaluates them, because the visitor changes them in the element. After a pass that threw, the next one is a whole one. A text is written into the text node of its element, or over the element's whole content where something else, such as a page translator, has replaced that node.
- When items have the same key at run time each still gets a row, and the dev server warns (`SS4005`). Which of them keeps the element it had is not defined: rows with an equal key may be replaced at every pass. An item that is not an object makes the key expression throw, as it would anywhere; the pass ends there.
- A literal written in braces in a row, such as `{" "}`, is part of the row's static HTML and no binding.
- The fill uses the statements of [8.4](#84-bindings) and [8.6](#86-text-bindings). They differ in a row in what the rule above leaves out, and in that a URL attribute always takes the general form with its value as a string, because the data comes from outside the program, and it is written only when it differs from the attribute the element has, so a pass does not reload a `<video>` or an `<iframe>`.
- A control's `value` or `checked` in a row is written by the fill only. In a row the build wrote, a handler for `input` or `change` on it takes what a visitor did before the script, and what the browser puts back at the first `pageshow` ([8.9](#89-form-controls)).
- A client list makes the flush re-entrant ([8.11](#811-flush-timing)): removing a row that holds the focus fires `blur` and `focusout` in the middle of the pass. A component in the row may handle these too, and reach the list through a store, a live context or a live prop.
- **Everything in the row must compile for the browser** (`SS1310`). Every `{…}` child and every attribute whose value is not a literal is evaluated in the browser by the fill function, whether or not it reads state; literal text and literal attributes are the skeleton. A value of the instance that the row reads is a capture ([8.8](#88-captures)). Functions such as `formatPrice` are bundled through the import graph. `SS1310` is a child expression whose type is or may hold JSX, `any`, `unknown` or an error type, an expression in an HTML element that holds JSX and is neither a branch nor a `.map()`, and `await` in a row. A function that makes JSX and is given to a component in the row, as an attribute or between its tags, is called by the build, and each row has a copy of what it made. So it may read what the build knows and names of the module; what it reads of the row or of state is `SS1310`.
- **A row may use components, at its root and at any depth, and gives them what a component takes elsewhere**: children, JSX in a prop, handlers, a spread of the component's own props, other components inside. The compiler writes each of them in one of three forms and chooses by the source alone:
  - One that gets nothing the browser computes, and has no script of its own, is HTML of the row template. It costs no script.
  - A **plain** one is inlined, by the rule below.
  - Every other one is a **whole** component: the one that has its own script on any page, with its own root, live props ([8.12](#812-live-props)) and handlers ([9.1](#91-handlers)). In the row template it stands as in a side that is not shown ([8.7](#87-conditional-rendering)): its first values come from the pass that makes the row, and it starts when the row is in the page. So everything a component may do elsewhere it may do in a row, with the same rules: conditions, a component as its root, `$ref`, `$client`, `$id`, a build-time context, a list of its own.
- **A plain component** is one the row gives text, numbers and other values only, no children, no JSX, no handler and no spread, that is no side of a branch and stands in no other component, and whose source keeps to the rules that follow. Inlined means that the row's fill calls a fill function compiled from the component, which sets what varies in its element; the component's own body and elements follow the rules of a row. It is not `async` and reads no build-time context. Before its `return` it holds only `$state`, `$derived`, `$effect`, `$resource`, `$use` and functions. It holds no branch, no other component, no spread, no `ref` and no `use`, takes no default that is not a literal, and a text beside other children is written as one template literal. Its root carries the row's `data-r`, unless it is the row itself, which is found by its `data-k`; its other elements carry no marker and are found by their place. A URL that a row fills in a component is refused on a site with a `base` or with `urls: "file"`, because the browser would write another URL than the build. The element of a whole component carries `data-o` where the row passes it something.
- **A component in a row may keep state.** A whole one is an instance as elsewhere, for as long as its row is in the list. A plain one with `$state` or handlers has an instance for each row too. The build writes its first HTML in the row, with no root, marker or captures of its own. The first pass of the list makes the instance from the row's element, for a built row and for a new one alike, so a list with such a component runs once at attach. Its state belongs to the key: it stays while the row stays, wherever the row moves and also while a branch hides the list, and a row that is removed and comes back starts again. Each later pass that evaluates its props gives it the new ones, and it writes the bindings whose value changed; a `$state` initialiser runs in the browser in the first pass, with the props of that pass, so one that reads the clock or a random number changes what the build wrote. A control the visitor changed in a built row before the first pass keeps its value, which its state takes. A handler of an event that the compiler delegates is heard once, on the parent of the list, and runs before the listeners of the component that owns the list, with `currentTarget` as the element it is written on; the others, and all those of a component that starts work, are attached to their elements. `value` or `checked` may be bound to its state. A live prop is a plain prop there. The code is a variant of the component that only lists import, so a component used in a row and outside one ships in both forms. For the same reason a module-scope value of the component's own file that the file changes is refused when the variant reaches it: each form would have its own. It moves to a module of its own, which both import.
- **A component in a row may start work.** The effects, the requests and the subscriptions of a whole component end when its row leaves the list; what a `$client` body or a behaviour started goes on, as it does when an element is removed on any page. A plain one may call `$effect` and `$resource`, read a live context with `$use`, and read and write stores. Each instance starts and stops with its row:
  - Its effects and first requests run once the pass that made the row has put every row in the page, and before the listeners of the component that owns the list when that pass is the one at attach. Later changes of its props reach its bindings and its effects at that same point of a pass.
  - An item that is gone stops its row before the row is removed: subscriptions end, a request in flight is aborted, and the cleanup of each effect runs. After that a handler or a timer that is still running changes no binding of the row and starts no request, but what it assigns to a store or a context still reaches the others. A row whose key another item has too is stopped when it is replaced.
  - An effect or a cleanup of a row that throws is reported with `reportError`, and the other rows and the component that owns the list go on.
  - An effect, and a fetcher, also follows the props it reads, because a pass can give a row new ones. A cleanup sees the current value of a prop, as it does of state. The props are then read as `props.name` or through a pattern of names with literal defaults.
  - While a branch hides the list its rows keep their state and pause their effects ([8.10](#810-effect)), and no store or context asks them; they catch up when the list shows again.
  - A row follows a store or a context after the code that changed it has ended, in a microtask, so the list has first removed the rows that go. A row that assigns tells the others before it writes its own bindings, because the list may remove it.
  - A component in a side of a branch in the row starts when the side is first shown, and runs until the row is removed.
  - The run-time checks of the dev server (`4xxx`) do not look inside such a component. An effect in a row that changes what it reads each time it runs never ends, there as in a build.
  - A live context comes from a provider above the component that owns the list. A provider that is missing is `SS2050` only when the build rendered a row.
  - A provider written in the callback itself, `<li><Ctx.Provider value={…}>…</Ctx.Provider></li>`, is `SS1900`: what it gives is kept on the root of the component that writes it, and the row is none. Write a component that returns the row with the provider in it, and that component in the callback.
- **`$id` in a row** gives each instance an id of its own. The row template holds ids that end in `-r0_`, once for each list around the component, and a new row replaces the first of those numbers, wherever an attribute of the row holds such an id. A row the build wrote keeps the id the build gave it.
- **A component whose rows hold itself**, directly or through others, is a build error: its row template would have no end.
- **A component that is the row gives back one element.** A live one with no element of its own ([7.1](#a-provider-as-the-root)) is `SS1300`. Where it chooses by its props, `render ? <Two>…</Two> : <li>…</li>`, what counts is the result that this row comes to by the props its text gives: a row without `render` is an `<li>`, whatever another use gives. This holds through every component that hands the prop on. The text is read for a test of the prop alone, with `!`, `&&`, `||`, or against a literal, in `? :`, `if`, an early `return` and `switch`. The error names the prop. `load` on such a component goes by the same rule. A value or a test that the text does not settle is looked at in the finished page, and what else gives back several elements or a text is a build error: write the element in the callback and the component inside it.
- **A function that the parent gives and that makes JSX**, as `children(item)` in a row or as the row, is `SS1310`: the browser has no copy of its elements. The parent makes the rows, `<List>{items.map((item) => <li key={item.id}>…</li>)}</List>`, and the component writes `{children}`. In a list that no state changes, the build calls it. In a component of its own for the row, it is called with one object as in [7.1](#a-root-chosen-in-the-build).
- A component writes what the row gives it as `children`, or as JSX in a prop, exactly once where the row follows it; one that leaves it out or repeats it is a build error that names both.
- **What a row that the build wrote leaves out.** The first pass gives a whole component in a row its live props, as it gives them to a new row. So its root holds `null` in place of each prop that the row computes, and the list holds the item once. The first value of its `$state` stays, because the build may have read a clock for it. A list that has a `load`, or that waits for one around it, leaves nothing out: the components in its rows start without it when its script does not arrive ([10.3](#103-load-strategies)), and then need their own data. That data is in the page twice. The template of a list in a row is empty in a built row: the first pass copies it from the row template. It is written in full where a component in it asks for an id, where the inner list is in a branch of the row, and where the outer list is in a branch or in the children of a component.
- Handlers in a row are delegated on the root, as every handler in a loop is ([9.2](#92-what-the-compiler-does-for-you)). The row is the closest element with `data-k`, and its item is the first item of the source's current value whose key, as a string, equals `data-k`; the index is that item's place. When no item has the row's key the handler does not run. A handler that 9.2 attaches directly is attached to the element of each row when the row is made, and reads the row's current item: one whose event does not bubble, a `Capture` one, a name, a `refresh`, one that passes its event on or stops it, and one that stands around or inside another of the same event. Events then bubble through a row as through any element. In a list whose rows hold a list, every handler of the inner rows is attached this way. A list with no such handler has one listener for all rows, as before.
- URL attributes filled in the browser pass through `safeUrl` ([section 21](#21-security)).
- The template is filled with properties, attributes and text, as `textContent` or as the `data` of a text node. No markup is ever built from strings.
- A row may contain a conditional. The row template holds each branch as a nested template, and the fill function moves the active one in ([8.7](#87-conditional-rendering)).
- **A client list may sit anywhere a branch may** ([8.7](#87-conditional-rendering)), except in a loop outside a row, and inside `<svg>` or `<math>`. In the children of a component, at any depth of components and in a branch or around one, it is there as often as the component writes its children: not at all, once or several times, and each copy has its own rows and their state.
- **A row may hold a list of its own**, at any depth: a `.map()` that holds JSX, over any array the browser can compute from the item, from state or from both, such as `message.parts` or `message.parts.filter((part) => part.shown)`. It is a client list whatever its source, because the browser makes the row it stands in. It follows the rules of a client list, and each outer row keeps the inner rows by their own keys. The inner template stands in the outer one.
- **A tag read from the item**, `<item.tag>`, stays refused ([section 26](#26-milestones)): the browser copies one template for every row. So is `<item.icon />` in a list in a row, also where that list is a constant. A condition with an element for each tag says the same, in the row and as the row; and a constant list may stand in a component of its own, `<Links at={row.id} />`, whose rows the build writes with their tags.
- A `ref` in a row, and a control whose `value` or `checked` is bound to a state variable alone, are refused ([section 26](#26-milestones)): [8.9](#89-form-controls) reads such state back from one control, and rows come and go.

Assign a new array to change the list: `products = [...products, item]`.

### 11.3 Tabs: loops, markers and delegation

```tsx
export function Tabs({ items }: { items: Tab[] }) {
  let selected = $state(0);

  return (
    <div class="tabs">
      <div role="tablist">
        {items.map((item, i) => (
          <button
            role="tab"
            aria-selected={selected === i}
            tabindex={selected === i ? 0 : -1}
            onClick={() => (selected = i)}
          >
            {item.label}
          </button>
        ))}
      </div>
      {items.map((item, i) => (
        <section role="tabpanel" hidden={selected !== i}>{item.body}</section>
      ))}
    </div>
  );
}
```

```html
<div class="tabs" data-c="t">
  <div role="tablist">
    <button role="tab" aria-selected="true" tabindex="0" data-r="t0" data-i="0">One</button>
    <button role="tab" aria-selected="false" tabindex="-1" data-r="t0" data-i="1">Two</button>
  </div>
  <section role="tabpanel" data-r="t1" data-i="0">…</section>
  <section role="tabpanel" hidden data-r="t1" data-i="1">…</section>
</div>
```

```js
export default (r) => {
  let s = 0;
  const a = r.querySelectorAll("[data-r=t0]"), b = r.querySelectorAll("[data-r=t1]");
  const u = () => {
    a.forEach((e) => { const i = +e.dataset.i; e.ariaSelected = s === i; e.tabIndex = s === i ? 0 : -1; });
    b.forEach((e) => { const i = +e.dataset.i; e.hidden = s !== i; });
  };
  r.addEventListener("click", (e) => {
    const t = e.target.closest("[data-r=t0]");
    if (t) { s = +t.dataset.i; u(); }
  });
};
```

`items` is never read by client code, so nothing is captured. Every looped element whose client code reads the index carries `data-i`, the panels included ([8.8](#88-captures)).

## 12. Fetching data

### 12.1 At build time

A component may be `async`. Its data is baked into the HTML and nothing reaches the browser:

```tsx
export async function Products({ category }: Props) {
  const products = await loadProducts(category);
  return <ul>{products.map((p) => <li>{p.name}</li>)}</ul>;
}
```

This is the default. Rebuild when content changes. Fetch in the browser only for data that is per visitor or changes faster than the site is rebuilt.

The build caches nothing between runs. Identical concurrent `fetch` calls within one build are not deduplicated by the framework; share a promise at module scope.

### 12.2 In the browser, into existing bindings

Fetched data assigned to state updates bindings like any other assignment:

```tsx
let stock = $state(initialStock);

$client(async () => {
  stock = (await fetch(`/api/stock/${id}`).then((r) => r.json())).count;
});
```

The flush rules of [8.11](#811-flush-timing) apply: one flush before each `await` and one at the end.

### 12.3 In the browser, into a list

Assign the fetched array to state that feeds a client list ([11.2](#112-client-lists)). That is the whole mechanism.

### 12.4 `$resource`

Hand-written fetching gets three things wrong: loading state, error state, and a slow earlier request overwriting a newer one. `$resource` handles them.

```tsx
const products = $resource(
  ({ signal }) => fetch(`/api/products?c=${category}`, { signal }).then((r) => r.json() as Promise<Product[]>),
  { initial },
);

<section aria-busy={products.loading}>
  <button onClick={products.refresh}>Refresh</button>
  <p hidden={!products.error}>Could not load</p>
  <ul>{products.value.map((p) => <li key={p.id}>{p.name}</li>)}</ul>
</section>
```

| Member      | Type                                       | Notes                                         |
| ----------- | ------------------------------------------ | --------------------------------------------- |
| `value`     | `T`, or `T \| undefined` without `initial` | The last successful result                    |
| `loading`   | `boolean`                                  | `false` at build time                         |
| `error`     | `unknown`                                  | The last failure, cleared on the next success |
| `refresh()` | `() => void`                               | Starts a request and aborts the one in flight |

- The form is `const name = $resource(fetcher, options)`, the whole initialiser of a top-level `const` of a component body. The fetcher is an inline arrow function or function expression. The options may be left out; when given they are an object literal, and `when` is a string literal. Any other form is refused ([section 26](#26-milestones)).
- A resource makes its component live.
- Options: `initial` (the build-time value) and `when: "attach" | "manual"` (default `"attach"`). `initial` is a capture, as the initial value of state is ([8.8](#88-captures)).
- A resource is read only as `name.value`, `name.loading`, `name.error` and `name.refresh`. `error` is typed `unknown`, so a branch on it is written `name.error ? <p>…</p> : null` or with a comparison; `name.error && <p>…</p>` compiles but `stato check` reports its type. Any other use of the name, and an assignment to a member, is refused. `refresh` is called, or is the whole value of an `on*` attribute; named as a value anywhere else it is refused, so write `() => name.refresh()`. `value` or `checked` bound to a member alone is refused, and a mutating method on `name.value` is `SS1102`.
- A call of `refresh()` has no value: code that awaits it does not wait for the response.
- A call of `refresh()` is an assignment of `loading` for the rules of [8.11](#811-flush-timing), so the code that calls it flushes as it would after any assignment, and the three members follow [8.2](#82-state): a write that does not change a value marks nothing. The call adds no dependency to an effect that makes it.
- At build the fetcher is not evaluated: `value` is `initial`, `loading` is `false`, `error` is `undefined` and `refresh` does nothing.
- With `when: "attach"` the first request starts with the effects ([10.2](#102-attach-order), step 7), in source order among them.
- If the fetcher reads state, the resource refreshes when that state changes: with the effects of the flush in which it changed, in source order among them. The fetcher's dependencies are found as an effect's are ([8.10](#810-effect)); the resource's own members do not count.
- With `when: "manual"` only a call of `refresh()` starts a request: none starts at attach, and none when state the fetcher reads changes.
- `refresh()` aborts the request in flight, sets `loading` and calls the fetcher with `{ signal }`. When the request settles and no newer one has started, a result sets `value` and clears `error` and `loading`; a rejection, or a fetcher that throws, sets `error`, clears `loading` and keeps `value`. One flush follows either way.
- A request that is aborted, or that finishes after a newer one started, is ignored.
- It compiles to three state variables and one `AbortController`, inline in the component that uses it. It counts as three towards the limit of 31.
- A non-2xx response is not an error unless the fetcher throws.
- `name.refresh` as the whole value of an `on*` attribute is a handler ([9.1](#91-handlers)) with a direct listener. The event is not passed to it.
- A fetcher may assign state, as an effect may; one that assigns state it also reads refetches at every pass, which is the loop of [8.10](#810-effect).
- `refresh()` aborts only a request that is still in flight: a request that has settled is over and its `signal` is left alone. A fetcher that throws synchronously counts as a rejection, which arrives after the code that called `refresh()` has ended.
- In dev, a fetcher that returns or throws without having read `signal` from its argument is reported (`SS4006`); a fetcher that first reads it after an `await` has returned by then. Disposing an instance on hot reload aborts the request in flight, which then changes nothing.

### 12.5 Branches on fetched data

A conditional branch is not evaluated until its condition holds ([8.7](#87-conditional-rendering)), so markup that needs fetched data goes in a branch on that data:

```tsx
{products.value && (
  <ul>{products.value.map((p) => <li key={p.id}>{p.name}</li>)}</ul>
)}
```

Without `initial`, the `<ul>` ships inside a template and moves into the document on the first successful response. The list inside it is a client list ([11.2](#112-client-lists)).

### 12.6 Where the API lives

A static host runs no code. The API is another origin with CORS, or a path on the same hostname routed elsewhere by the CDN. The default CSP allows `connect-src 'self'`; other origins are added in config.

## 13. Shared state

Passing state down to a child is a live prop ([8.12](#812-live-props)). For anything wider there are three mechanisms, in order of cost. Check for a native answer first: an accordion with one open item is `<details name="group">` and needs no script.

### 13.1 Build-time context

```tsx
export const Site = $context<{ locale: string; strings: Strings }>();

<Site.Provider value={{ locale, strings }}>{children}</Site.Provider>

export function Footer() {
  const { strings } = $use(Site);
  return <footer>{strings.copyright}</footer>;
}
```

- `$context<T>(fallback?)` is declared at module scope, as the whole initialiser of a `const`; so is `$context.live<T>()`. The provider is written `<Name.Provider value={…}>` and takes `value` and children only. `$use(Name)` is the whole initialiser of a `const` at the top level of a component, or is followed there by names of fields and nothing else: `const size = $use(Name)?.at.size` stands for `const value = $use(Name)` and `const size = value?.at.size`, and a `$context.live` is read in the two lines. `!`, `as`, `satisfies` and parentheses may stand around it, `$use(Name)!`, and change nothing.
- The value is passed down during the build render through the hidden render context. Nothing reaches the browser.
- The build renders from the top down. The expressions around a component call are evaluated where they are written, and the component itself is rendered when the HTML around it is written, so a provider's value reaches its children and the provider of a root layout reaches the page. A component whose `children` are never written does not render them, and children written twice are rendered twice, each with its own `$id`s.
- `$use` with no provider above and no fallback fails the build with the component stack (`SS2050`).
- If client code reads a field of a context value, that field is captured like a prop.

#### A build-time context that follows state

A value that follows state is followed by the consumers, as a prop is. The author writes nothing for it:

```tsx
export const Bar = $context<{ value: number }>({ value: 0 });

export function Progress({ value, children }: { value: number; children: Children }) {
  return <div role="progressbar"><Bar.Provider value={{ value }}>{children}</Bar.Provider></div>;
}

export function Value() {
  const bar = $use(Bar);
  return <span>{bar.value}</span>;
}
```

- **It follows field by field.** A field follows when some provider of the context in the site gives it a value that reads state, a derived constant, a live prop, a handler a parent gives, a store, a resource, a live context or another context that follows, outside JSX. The compiler finds those providers, as it finds the parents of a live prop ([8.12](#812-live-props)). A value that is no object literal, or a spread in it, stands for every field. A field that no provider makes follow is a value of the build, and a context with no other compiles as before.
- Only a component that reads a field that follows is a live consumer. One that reads other fields is what it would be if nothing followed, and what it provides or passes on from them follows nothing. A test of the value itself, `slot ? … : …`, `!slot`, `slot?.field` or `slot === null`, reads no field: an object literal is always there. In client code such a test takes the answer of the build, which knows for each use whether there is a value; the page holds that answer and not the value. `!`, `as`, `satisfies` and parentheses change nothing: `slot!.field` and `(slot as Slot).field` are `slot.field`, and `value={{ field } satisfies Slot}` is an object literal. A provider whose value is no object literal and follows state could give it or not, so such a reader makes it `SS1400`.
- For a field that follows, the context has the forms and the browser code of a live context ([13.2](#132-live-context)): a provider whose value follows gives an object literal (`SS1400`), and a live consumer reads `const bar = $use(Bar)` and `bar.field`. A name in a pattern, `const { value } = $use(Bar)`, follows as `bar.value` does. It may have another name than the field, `{ value: now }`, and a default that is a literal, `{ value = 4 }`, which stands wherever the field is `undefined`, as in JavaScript. Another default, a second name for a field where one of them has a default, a rest or a nested pattern of a field that follows, and any other use of `bar`, are refused there ([section 26](#26-milestones)), and so is a statement that reads the field (`SS1104`), with the provider and the use that passes state in the message. A spread in the literal is allowed where what it holds follows nothing and it comes before the fields that follow.
- A field declared `unknown`, or an array of it, that follows state may hold what JSON cannot carry, a `RegExp` or a function: the provider makes the value in the browser and hands it over there. What the script of a reader takes from the page is still checked by the build (`SS2020`).
- A field that holds a function of the page ([9.1](#91-handlers)), whatever its name, and no state is followed only by the components that call it in the browser. For any other it is a value of the build, and such a component may read the context whole. A call in the browser of a function that the compiler cannot find there, because the provider's value is a constant or the reader takes it out of a constant, is `SS1131`, and the fix names both forms.
- Its fields are read-only for consumers (an assignment is `SS1900`), a `$state` of the provider included.
- A function in a field follows the state it reads where some component of the site reads that field while it writes the page, in a derived constant or in an effect: `{ textOf: (item) => item.name + n }` with state `n`. Those readers are told when `n` changes and call it again. Where it is read in handlers alone nobody is told, and a call finds the newest values. The same is so in a live context. One that reads no state follows nothing, so a component that the browser runs cannot call it (`SS1131`): the provider gives what it makes as a field, `{ text: show(value) }`.
- A field is made once for each change of what it reads, so its readers can compare it and an effect that assigns state comes to rest. Only what is certain to be the same at every read is read as it stands: a literal, a `$state`, a prop, a field of a store, a constant, a choice among these by `?:`, `??`, `||` or `&&`, and an expression whose type is no object and that holds no call, `new` or tagged template, in it or in a derived constant that it reads, such as `value + 1`. A constant that follows state, from `$derived` or not, is one of them only where what it is made from is. So `{ shown: items ?? [] }` and `{ shown }` with `const shown = $derived(items.filter(…))` are made once, and so are a member, `box.all`, and a field of another context, since code may run where they are read. A field that calls something is made once whatever its type, `` { made: `f-${value}-${next()}` } `` or `{ at: value + Math.random() }`, because it may be another string or number at each read. In doubt it is made once. A field that reads no state is made once for the life of the provider. *Decided by the coordinator on 2026-12-29, to be confirmed by the owner.*
- A field whose value is a function that no component of the site takes, `value={{ size, grow: () => { size += 1; } }}` where nothing reads `grow`, is in no script, and what it reads or assigns makes nothing follow and is no error. A library gives a handler to parts that a site may not use.
- A `$state` that takes its first value from a field that follows, `let first = $state(bar.open)`, is refused (`SS1900`) in a component that may stand in a branch or a row shown later: the browser would show the value of the build, and the reader would have to find its provider before its state begins. The message offers `$derived`, or to keep the part in the page and hide it by an attribute. Where a component there hands the field on as a prop, `<Switch checked={form.on} />` with `let on = $state(checked ?? false)` in `Switch`, the prop has no value until the part is shown. Then the parent gives it the field as it is by then, and that is the first value. Later changes of the field do not touch the state, as for any prop ([8.12](#812-live-props)).
- A consumer that has a script and stands where nothing follows gets the fields it reads from the page, as JSON. A function in one of them is `SS2020`, with the provider that makes the context follow in the message.
- A consumer whose nearest provider follows nothing, or that has none and reads the fallback, keeps those values. If its only client code is what [8.12](#812-live-props) allows for an instance with no script, it is written with no marker and no script; otherwise the fields it reads are captured. The same holds for a provider that is given build-time values: its use ships nothing.
- `SS2030` holds for a provider that follows state and not for one that does not.
- A component that reads such a context may stand in a client-list row. It is a whole one ([11.2](#112-client-lists)), and stops following when its row leaves.

### 13.2 Live context

For components that share state because one contains the other:

```tsx
export const Config = $context.live<{ size: Size; colour: Colour }>();

export function Configurator({ children }: { children: Children }) {
  let size = $state<Size>("m");
  let colour = $state<Colour>("black");

  return (
    <form>
      <Config.Provider value={{ size, colour }}>{children}</Config.Provider>
    </form>
  );
}

export function SizePicker() {
  const config = $use(Config);

  return (
    <fieldset>
      {SIZES.map((s) => (
        <button type="button" aria-pressed={config.size === s} onClick={() => (config.size = s)}>
          {s}
        </button>
      ))}
    </fieldset>
  );
}
```

- The context is declared live, so a consumer compiles without knowing its provider.
- The provider's `value` must be an object literal, with a name for each field and no spread (`SS1400`). A component provides each live context once.
- A field that is a `$state` variable of the provider, `{ size }` or `{ size: chosen }`, is read and assigned by consumers. A field that is any other expression, such as a live prop, a derived constant, a handler prop, a function of the component or a value of the build, is client code of the provider, with the captures of [8.8](#88-captures), and is read-only: an assignment to a field that some provider in the site gives this way is `SS1900`. This is how a component is controlled by its parent: `value={{ open, onOpenChange }}`, where the consumer calls `menu.onOpenChange?.(!menu.open)`.
- A read-only field is computed when a consumer reads it. Consumers are told when the state it reads has changed, after the provider's own flush. A handler is `undefined` in the browser where the parent gives none. A function in a field updates the page of its own component when it is called, as one given to a child does.
- The consumer writes `const config = $use(Config)` and reads `config.field`. A pattern and any other use of `config` are refused ([section 26](#26-milestones)).
- A component that uses a live context it also provides reads the outer provider. A component inside the provider's root but outside its `Provider` element has no provider (`SS2050`), even when an outer one exists, because the browser finds a provider with `closest`.
- Consumers read fields as bindings and may assign them. An assignment flushes the component that made it at the end of the run ([8.11](#811-flush-timing)), then the provider and every other consumer in the order they attached. A consumer writes its bindings, branches and client lists on the context once at attach, before its listeners and with no effect.
- At build time, consumers see the initial values through the render context.
- In the browser, the provider registers its fields on its root (marked with `data-x`, the ids of the contexts it provides: six letters of the hash of [16.5](#165-component-ids-and-markers), from the module path and the export name), and each consumer finds the nearest provider with `closest` and subscribes. On a site with a component that has no element of its own ([7.1](#a-provider-as-the-root)) the helper looks among the earlier siblings of each ancestor too; on every other site it does not hold that code. Live contexts, live props and stores are the only places the browser holds a list of subscribers. This one is a shared module of about 120 bytes, imported only by components that use a live context.
- Providers attach before consumers, because eager roots attach in document order and a provider must be eager.
- A consumer with no provider at build time is `SS2050`.

### 13.3 Stores

For components with no common parent, such as a cart badge in the header and buttons in product cards:

```ts
export const cart = $store({ items: [] as CartItem[] }, { persist: "local" });
```

```tsx
<span hidden={cart.items.length === 0}>{cart.items.length}</span>
<button onClick={() => (cart.items = [...cart.items, item])}>Add</button>
```

- The initial value and `migrate` of a store run in the browser too, so what they reach is client code: `process`, a Node module or a value only the build can compute is `SS1134` there, whether or not a live component reads the store.
- `$store(initial, options?)` is declared at module scope and exported, as `export const name = $store({ … }, { … })` with the options written in place. Components import it.
- Fields are read as bindings and assigned in client code. Fields are replaced, never mutated. A component uses the store only as `store.field`; any other use of it there is refused ([section 26](#26-milestones)). Another module of the site may read and assign its fields too, for example a function `addItem` beside the store.
- An assignment in a component flushes that component at the end of the run ([8.11](#811-flush-timing)), then every other reader in the order they attached. An assignment in another module reaches the readers at once.
- A component writes its bindings, branches and client lists on a store once at attach, before its listeners and with no effect, because another component, another tab or the visitor's storage may have changed the value since the build.
- `value` or `checked` bound to a store field, a field of a live context or a live prop alone is written like any other expression and never read back from the control ([8.9](#89-form-controls)): the value has another owner.
- An ES module is a singleton, so there is one store per page. The bundler puts it in a shared chunk, loaded only on pages with a consumer.
- At build time, a store has its initial value.

Options:

| Option    | Values                        | Effect                                                                                          |
| --------- | ----------------------------- | ----------------------------------------------------------------------------------------------- |
| `persist` | `"local"`, `"session"`        | Read from storage at load, write on change, follow `storage` events from other tabs, and read again on `pageshow` |
| `key`     | string                        | Storage key. Required with `persist` (`SS1420`), used as written                                |
| `version` | number, default `1`           | Stored beside the value. Stored data with another version is migrated or discarded              |
| `migrate` | `(old, version) => value`     | Converts stored data of an older version. Without it, such data falls back to the initial value |
| `reflect` | `{ field: "data-attribute" }` | Mirror a field onto `<html>`, applied by a blocking inline script before first paint            |

Every navigation is a document load, so memory dies with the page. State that should outlive a page must be persisted.

The build cannot see the visitor's storage. A persisted store renders its initial value in the HTML and corrects it at attach, which can flash. Render a neutral initial state (a hidden badge). For values that affect styling, such as a theme, `reflect` removes the flash. Storage contents are untrusted input: a value that fails to parse falls back to the initial value.

The stored text is the JSON of `[version, fields]`. Only the fields of the initial value are taken from it, and one that is missing keeps its initial value. An older version goes through `migrate`, whose result is written back at once; a version that is not a number counts as older when it compares as lower. Text that does not parse or has another shape, a missing key, storage that cannot be read, a newer version, an older version with no `migrate` and a `migrate` that throws all leave the store at its initial value, and the stored text is not touched until the next assignment. A write that fails, because storage is blocked or full, is ignored: the store keeps its values for as long as the page lives, and a later read of storage that fails, or finds the text of the last read, changes nothing.

`reflect` writes the attribute by the table of [7.3](#73-attribute-values). Its script stands on every page that renders a component whose own code names the store, after the hoisted `<Head>` content and before the stylesheets. It always writes the attribute: the stored value when there is one of the current version, and the initial value otherwise, which is also all it writes for a store without `persist`. A value of another version therefore shows the initial value until the store has migrated it. With script off, `<html>` has no such attribute, so the styles must work without it. The attribute follows the field in the browser. An object is never written: the attribute is left out. A component that reaches the store only through a function of another module does not bring the script to its page.

Stored data outlives the deploy that wrote it. Raise `version` whenever the shape of a persisted store changes, or client code will read last release's shape. The key has no default, because a key derived from the file path would lose every visitor's data when the file moves, and two sites on one origin would share it.

### 13.4 Not provided

Selectors, derived stores, middleware and cross-component context rendered in the browser are out of scope ([section 2](#2-goals-and-non-goals)).

## 14. Behaviours: the escape hatch

For third-party widgets and anything the compiler refuses, write the client code by hand.

```ts
// carousel.client.ts
export default (root: HTMLElement, props: { interval: number }) => {
  const timer = setInterval(next, props.interval);
  return () => clearInterval(timer);
};
```

```tsx
import carousel from "./carousel.client.ts";

<div use={carousel.with({ interval: 4000 })} load="visible">…</div>
```

- A `.client.ts` file default-exports `(root, props) => void | (() => void)`. The returned cleanup is used in dev and in a mount only ([17.10](#1710-mounting-in-an-editor)), and is optional there too: both undo what the call set up ([18.3](#183-hot-reload)).
- The import may name the file with or without its `.ts` ending. With the ending, `stato check` needs `allowImportingTsExtensions` in the site's `tsconfig.json`, which the config of [5.2](#52-tsconfigjson) does not set; without it, write `"./carousel.client"`.
- Imported from a component, it is a reference. Its code never runs at build time. Only the default export is a reference: a named import from a `.client.ts` file in server code fails the server build with esbuild's own "No matching export".
- The stylesheets it imports are linked on the pages that render it, as for any import only client code uses ([15.1](#151-css)).
- `use={ref}` or `use={ref.with(props)}` goes on a host element. Its values are of the build: state in it is `SS1900`, and a first value, `let first = $state(open)` that nothing assigns, may be given, as may a field of a context that no provider changes once it has given it ([8.12](#812-live-props)). In a row of a list in state and in a side that is hidden at build, where the build has none, the browser writes what `with` is given to `data-p` before the behaviour starts, as the build writes it elsewhere. There it is written as `ref.with(props)` itself, since which behaviour starts is of the build (`SS1900`), and its type must be one that JSON holds (`SS1131`). A behaviour on the root of a component that has a `load` starts with that component there. The value stays that of the moment when the row or side was made, as for the `$state` itself: a side that is closed and opened again keeps its element, and the behaviour does not start again. `props` must be JSON-serialisable and is written to `data-p` as the JSON of that one value, checked at render like a capture (`SS2020`). Without `.with` there is no `data-p`.
- `.with` type-checks through a method that the package's global types add to function types. Its argument is checked against the behaviour's second parameter. `use` accepts a behaviour function or the result of `with`.
- `use` on a component is refused ([section 26](#26-milestones)). A `use` value that is not a behaviour reference at render is a build error with no `SS` code.
- The element becomes a root: it gets `data-c`, takes `load`, and receives `data-enhanced`. Its id is that of [16.5](#165-component-ids-and-markers) with the export name `default`. The page entry calls the default export with the root and the parsed props.
- **On the root of a live component.** The element starts both, the component and the behaviour. It does not matter which of the two wrote it: `use` stands on the element that a live component returns, or a live component returns the element of a behaviour ([7.1](#a-component-as-the-root)), and `use` is written or comes in a spread.
  - The component keeps `data-c`, `data-p` and `data-l`. The behaviour has `data-u`, with its props in `data-p-<id>` and its strategy in `data-l-<id>`. The code of both is what it is elsewhere: while the behaviour is called, and only then, `data-p` holds its props.
  - Each has its own `load`: the one of the component on its tag, the one of the behaviour beside `use`.
  - The component starts first, so the behaviour sees what it wrote. A behaviour whose trigger comes waits for a component whose trigger has come too, also while that one is still fetched, and starts all the same if it fails. With the same `load` on both, they share one trigger. It does not wait for a component whose own trigger has not come: an eager behaviour on a component with `load="interact"` starts with the page.
  - `data-enhanced` tells that the component has started.
  - In dev and in a mount both stop when the element leaves, the behaviour first.
  - A page with no such element ships nothing for this.
- **In a row of a client list** a component gets a behaviour in its spread as elsewhere ([11.2](#112-client-lists)). It starts for each row, for a new one once it is in the page, with the props the build wrote, which are the same in every row but for a first value given to it, which is that of the row. It stays with its element while the row moves, and what it started goes on when the row leaves the list, as with an element that is removed on any page.
- `use` may come in a spread on a host element ([7.3](#73-attribute-values)), since the build knows it as it does every other attribute. The last one written wins, and a later `undefined` removes it. The element that is rendered with it becomes the root, also when a function of the author renders it: `render({ ...props, use: bar.with({ loop: true }) })` with `render={(props) => <nav {...props} />}`. A `load` written on the element holds for the `use` that wins, also where the only one comes in the spread, and is `SS1210` where none arrives ([10.3](#103-load-strategies)); `load` in a spread is refused. The errors are those of a written `use`, at the place of the spread: a spread that reads state is refused. A page whose spreads hold no `use` ships nothing for this.
- A behaviour must not write HTML strings. This is kept by lint guidance, not by the compiler.
- **It starts before the components inside its element**, since roots attach in document order ([10.2](#102-attach-order)). In a new row of a list in state, and in a side that is shown later, these may not have written their first values yet: a text, an attribute or a list in them can be missing. So a behaviour reads what is inside its element when it needs it, at an event for example, and not at its start.
- A behaviour's markup must be usable before it attaches ([section 22](#22-accessibility-and-no-javascript-behaviour)).

## 15. Styles and assets

### 15.1 CSS

StatoSphere has no styling system. Components import CSS files, and the build ships each file only where it is needed.

```tsx
import "./tabs.css";
```

- A CSS file imported by a module is needed on a page when a component from that module renders on that page, or when the module is that page or one of its layouts. A CSS file imported by a non-component module belongs to that module's importers. JSX that a helper function of a module gives brings that module's CSS as a component of it does ([7.1](#71-components)): in a site when the module holds a component too, in a library always, because a program may call the helper itself.
- `css: "split"` (default): CSS imported by layouts is bundled into one file per layout chain. Each component module's CSS is its own hashed file, linked only on pages that render the component. A page links its layout chain's file first, then its components' files. A CSS file the layout chain already holds is left out of the component files on that page, so no page links a CSS file twice.
- `css: "site"`: one stylesheet for the whole site.
- **Order is global and deterministic.** All CSS files have one site-wide order (import order from the root layout down, ties broken by path). Inside every stylesheet the files keep that order. With `css: "site"` the same two files never swap between pages. With `css: "split"` the layout chain's CSS always comes before the components' CSS, so a component file can come after a layout file that follows it in the site-wide order. Use `@layer` for anything order-sensitive.
- esbuild bundles and minifies CSS and resolves `@import` and `url()`.
- Class names are not scoped. Scoping is the author's convention, or native `@scope`.
- Preprocessors and utility frameworks plug in through `esbuildPlugins`. In dev the CSS build and those plugins run again after an edit to any module of the site, because a plugin may write rules for class names it finds there. On a site with plugins, so does an edit to a watched file no build reads, such as Markdown a plugin scans.

### 15.2 Assets

```tsx
import logo from "./logo.svg";

<img src={logo} alt="" />
```

- An imported image, font or other file resolves to its hashed URL under `assetsDir`. The same file yields the same URL in build-time and client code. A file of an installed package is imported the same way, `import sans from "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2"`; only its code stays outside the server build ([16.1](#161-shape)).
- `public/` is copied unchanged and referenced by absolute path. Public files are not hashed and get the short cache policy. A public file with the output path of a file the build writes (a page, a non-HTML route, a stylesheet or an asset) is an error (`SS2005`), because the built file would replace it.
- No image resizing or format conversion. A separate optional package may add it later ([28.2](#282-decided)).

## 16. The compiler

### 16.1 Shape

The compiler is one esbuild plugin. It handles `.tsx` files (and `.ts` files that declare a store or context) and produces one of two variants of each module:

| Variant | Runs           | Contains                                                                              |
| ------- | -------------- | ------------------------------------------------------------------------------------- |
| Server  | Node, at build | Components as functions returning HTML strings, with markers and captures written in  |
| Client  | Browser        | One exported attach function per live component, plus the module-scope names they use |

Parsing and type queries use TypeScript 7, the native compiler, through its programmatic API. That API first ships in 7.1; 7.0 has none. StatoSphere carries its own dependency on `typescript` 7.1 or later for this, so the project's own TypeScript, the one its editor and `tsc` use, may be 6 or 7 and is not a peer requirement. The compiler does not rely on TypeScript to print code: it writes its output by splicing source ranges with generated code, and esbuild strips the types.

The API talks to the native compiler in another process. The compiler therefore asks for a module's types in one batched request, not one request per node. Types are required for capture narrowing, serialisability checks, attribute encoding and recognising stores and contexts across modules, so the compiler holds a full `Program`.

Where a rule needs a type and the compiler finds `any`, `unknown` or an error type, it refuses with that rule's diagnostic (`SS1013`, `SS1130`, `SS1131`, `SS1142`) and never guesses. For a live prop declared `unknown`, the type that the rule needs is that of the value each use passes ([8.12](#812-live-props)). The dev server does not report type errors in general, but one that blocks emit surfaces this way.

Packages are external to the server graph and are not compiled, except their assets ([15.2](#152-assets)) and with one exception for code. A package whose `package.json` sets `"statosphere": true` ships TSX source. It is bundled and compiled with the site in both graphs, and its components, stores and contexts behave like the project's own. Such a package exports `.tsx` files, not built JavaScript, and lists `statosphere` as a peer dependency. A site that imports one by a path ending in `.tsx` sets `allowImportingTsExtensions` and `noEmit` in its `tsconfig.json`; a package can avoid that with an `exports` entry that leaves the extension out. A file belongs to it when the nearest `package.json` above the file sets the field, whether the package is installed or linked. The packages it imports are external like any other. The dev server watches its folder.

A package is found from the file that imports it, then from the site, by the rules of Node, in the server build, the client build, dev and tests. A source package, or any other file outside the site, therefore gets the packages that Node finds from its real path, beside it or above it, as npm, pnpm and a workspace install them. It may have another version than the site, and each keeps its own; where both lead to one folder it is one instance. The exception is `statosphere`, which is always the site's own copy, because a component and the page around it must share one. A package that is installed nowhere beside or above the file is looked for from the site: a linked library often has a peer dependency only there. Where the site does not have it either, the error names the file that imports it and the package. A package that is installed for the file and cannot be read is an error, and the site is not asked. An import that starts with `#` belongs to the package that writes it and is never looked for from the site. TypeScript looks for types from the library alone: what comes from a package that only the site has is `any` in the library, `stato check` reports the import, and a component of such a package is refused (`SS1013`). A source package among them must also be imported by a module of the site, or its import is refused (`SS1900`), since TypeScript does not read its files. An `import()` whose name is computed stays as it is written, so Node looks for the package from the site.

The server modules run from the cache folder, where Node would look from the wrong place. So a server module names such a package together with the file that asks, as a path from the cache folder, and the render worker gives both to Node's own resolver. The packages are neither bundled nor copied: bundling gives a package a second instance and breaks one that reads files beside itself, and a path found at build time goes stale with the next install and holds the folder of the machine. None of this reaches `outDir`: a library ([17.8](#178-libraries)) writes the plain name, for whoever installs it.

A module may be written by a plugin of `esbuildPlugins`: one its `onResolve` puts in a namespace, or a file of any ending but `.ts`, `.tsx`, CSS and the assets of [15.2](#152-assets), for which its `onLoad` gives JavaScript or TypeScript. The compiler follows such a module as it follows a file: what a site compiles to does not depend on whether an import goes through one. Rules:

- The text comes from the plugin's `onLoad`. A build may ask for it several times, so the plugin gives the same text for the same files. The imports in it are resolved as esbuild does, from the `resolveDir` and with the `pluginData` the plugin gives. A compiled module that comes with no `resolveDir` and is no file has the root of the site as its folder. The modules a file imports are asked for at once.
- A module that holds JSX or a rune is compiled as a file of the site is, whichever of `js`, `jsx`, `ts` and `tsx` its loader is. Any other is left as the plugin gives it. A text that imports nothing, exports nothing from another module and holds neither JSX nor a rune is not read by the compiler at all, so a module that is only data costs nothing.
- While it compiles, TypeScript has the module as a file beside the site's own, so its types and those of its importers are the real ones. The author's `declare module` is what `stato check` and the editor check types against. A type error in the module itself is not reported, because the author did not write it; where a rule needs a type and the text has none, the rule's code refuses it.
- A diagnostic, a syntax error, an unresolved import and a stack trace name the module: a file by its path, any other as `namespace:path`, where `^` stands for each `..` of a path above the site, with a frame of the text the plugin gave. A diagnostic adds which plugin that is.
- Its id comes from that name ([16.5](#165-component-ids-and-markers)).
- The CSS it imports, and the CSS of what it imports, is linked as if the module were a file ([15.1](#151-css)), also where only a behaviour imports it.
- In dev, a file in the plugin's `watchFiles`, or one that comes or goes in its `watchDirs`, builds the modules again when it changes, and reloads the page.
- `stato check`, the build, dev and the test helpers follow it alike.

### 16.2 Pipeline

For each component module:

1. **Parse** with TypeScript.
2. **Find components**: exported or local functions that return JSX.
3. **Classify** every statement and expression of each component body as server or client ([8.1](#81-the-model) to [8.3](#83-derived-constants)). Build the dependency graph: which bindings, derived constants and effects read which state.
4. **Resolve captures** and their projections ([8.8](#88-captures)).
5. **Assign markers** to elements that carry a binding, a handler, a ref, a list, a conditional branch or a live prop pass.
6. **Plan the flush**: one bit per state variable, one group per binding or effect with its dependency mask. Groups with identical masks merge. A component with one group has no mask, unless it has an effect: a component with an effect always has a dirty variable, because an effect runs only when state it reads changed.
7. **Plan events**: delegation, direct listeners, already-fired checks, passive flags.
8. **Emit the server variant.**
9. **Emit the client variant.**
10. **Report diagnostics** with file, line, column, code, message and a suggested fix.

### 16.3 Server variant

- JSX compiles to string concatenation with escaping calls. There is no JSX runtime function per element.
- A value that is already HTML is a branded object, so strings are escaped exactly once.
- Each component takes a hidden second parameter, the render context. It carries context values, the id counter, and what the page has used: live components and their load strategies, CSS modules, and `<Head>` content. It also carries the parent's marker to write on a child's root as `data-o`. The load strategy of each usage reaches that instance's root, which carries it as `data-l`. Both sides of a branch are rendered, and a side may hold a marker of a component whose root is outside it ([8.7](#87-conditional-rendering)).
- A live component takes up to two more hidden parameters: the load strategy of its usage and, when it may have a data island, the object that carries the data of the instance to the end of its root.
- `$state(x)` and `$derived(x)` become `x`. Handlers, `$client` and `$effect` are removed. `$ref(…)` becomes `undefined`.
- Bindings evaluate once with initial state. Those inside an inactive branch are left out ([8.7](#87-conditional-rendering)).
- Captures are validated and serialised here. JSON placed in an attribute is attribute-escaped; JSON in a data island has `<` written as `<`.
- Imports used only by removed client code are pruned. The stylesheets those imports reach are still recorded, so the page links them ([15.1](#151-css)).

### 16.4 Client variant

- The component function is replaced by an attach function with the signature `(root) => void`. In dev it returns a dispose function.
- Only the module-scope declarations and imports that client code reaches are kept, each with the declarations its own initialiser reads. An exported module-scope declaration, or the value of `export default`, is kept too when it is inert: its reach meets no import and no call, `new` or tagged template evaluated when the module loads, nor anything a reached declaration may not hold (`await`, `process`, a Node name, JSX). So client code of another module can import a constant or a function from a module that holds a live component, and esbuild drops the ones nothing imports. It keeps an unused one whose value it cannot tell to be without effect, since a getter or an iterator could run: `own.size`, `[...list, 3]` and `{ ...own }` cost their own text and what they read, some 20 to 50 bytes each. An export that is not inert is left out, as an `enum` and a `namespace` are, and so is one that a bare top-level statement changes ([8.8](#88-captures)), or that reads such a name: after `export let size = 1; size = 2;` the browser would have 1. A client import of one fails the build, also behind a re-export, with the line of the export and why it is left out. A re-export is left out too, `export … from`, `export *` or an import that is exported again; client code that imports such a name gets it from the module that declares it, so what the build alone re-exports is never loaded for the browser. A name that stands for a whole module, `export * as name from` or an `import * as name` that is exported, is not followed: a client import of it fails the build, with that reason. A bare top-level statement is never kept, because esbuild keeps any declaration whose initialiser is a call, and a module-scope `fetch` or file read would otherwise ship and run in the browser. A side-effect import (`import "./x"`) in a component module is server-only.
- A reached declaration whose initialiser uses `await`, reads `process`, calls into a Node module or holds JSX is `SS1134` at the read in client code ([8.8](#88-captures)). An import of a bare built-in name that no installed package satisfies is found by the client build and reported at the import.
- An exported `$store` is always kept, with what it reaches, although its initialiser is a call, and becomes a call of the store helper. A module that declares a store always goes through this step, also when it holds no live component.
- Any other site module that client code imports is bundled as it is written, and its own module-scope code runs in the browser. `SS1134` covers a Node import anywhere in that graph and nothing else.
- Generated names start with `$`. A declaration whose name starts with `$` in a module that holds a live component is refused.
- State variables become locals. Assignments set the dirty bit; run boundaries call the flush.
- A projection finds the row of an item by the item's place in its source ([11.1](#111-projections)). A `$derived` projection that several bindings of a flush read is held in one variable, cleared at the start of a pass and computed at the first read.
- Three or more lookups by marker, on the root or in one delegated listener, share a local function. A run needs no `try` when nothing after its first assignment can throw.
- Element lookups use `querySelector` on the root with the marker, and on the content of a branch template for elements inside an inactive branch ([8.7](#87-conditional-rendering)).
- **Ownership.** A lookup must match only elements this instance rendered. When a component has `children` or JSX-valued props, or renders another component, a nested instance of the same component can sit inside its root. In that case the emitted lookup also checks that the element's nearest root of the same component, `closest("[data-c=<id>]")`, is this root. The test names the component's own id, because an element this instance rendered may sit inside the root of another live component it was passed to as children. The check is skipped when the component's props type holds no `Html` and every component in its own JSX is known to render host elements only, since no instance can then sit inside another. An element inside a branch template belongs to whichever instance owns the template. In a side that also holds an instance of the same component, the lookup checks the owner there as well. On a root that two components share, the test reads `data-b` too. A component that has no element of its own ([7.1](#a-provider-as-the-root)) searches the element around its scope, always with the test, which walks to the nearest template of the component. The same test guards delegated listeners: a delegated handler ignores an event whose matched element belongs to a nested instance.
- Framework helpers are imported from internal modules only where used ([section 25](#25-size-and-speed-budgets)).

### 16.5 Component ids and markers

- In a build, each live component gets an id of four letters, taken from a hash of its module path relative to `srcDir` (or its package name and path inside the package) and its export name (its function name when it is not exported). An id therefore depends only on the component itself: adding or removing another component changes no existing id, chunk or page. If two components collide, both take a fifth letter from their hashes; two ids still equal at five letters stop the build with an error that names both components. A form of a component ([7.1](#a-root-chosen-in-the-build)) is hashed with what makes it: the result it returns and the values of the tags in it. The form with the defaults of the component itself is hashed as the component is. So a use on one page changes no id and no chunk name on another by the forms it adds. One thing changes once: where a site had one form of each component and gets the first further one, the code that components share is cut anew, so a shared chunk, and the pages that load it, may get other file names. Ids, markup and what the code does stay. Nobody can rename a form, so where its id is taken it takes more letters, seven and up, until no other form has it. A marker is the id followed by a decimal number, so ids and markers cannot be confused.
- The examples in this document use one-letter ids for readability.
- In dev, the id is the component name, `_` and the letters of its build id (`Counter_uhwz`), and a marker is the id, a dot and the number (`Counter_uhwz.1`).
- An element that only gives a `load` to what stands inside has the id of its component with a `-` before it ([10.3](#103-load-strategies)). No component or behaviour has such an id.
- A behaviour's id is made the same way, with the export name `default`. In dev it starts with the file's base name up to the first dot (`carousel_abcd`).
- In a library the hash is taken from the package name and the path inside the package, as for a source package, so two libraries give different ids to files of the same path ([17.8](#178-libraries)).
- An element has at most one marker. All of its bindings, handlers and refs share it. The root has no marker: its bindings and handlers use the attach function's parameter.
- The compiler's attributes follow the author's: `data-c`, `data-p`, `data-l`, `data-w`, `data-x` with its ids separated by spaces, then `data-o` on a root, with `data-i` and `data-v` after `data-o` when the child is in a loop of its parent; `data-r`, `data-i`, `data-v` on a marked element. On a root that several components share, `data-p-<id>` of each inner one comes before `data-c`, and `data-b` after `data-p` and `data-l` of the outermost. `data-u` with its `data-p-<id>` and `data-l-<id>` comes before those of the component.
- Marker numbers follow source order.

### 16.6 Determinism

The same sources, config and dependency versions must produce byte-identical output. No timestamps, no random ids, no dependence on file-system order or on render concurrency. Ids from `$id()` follow document order, not completion order.

### 16.7 Source maps

Dev serves source maps for client chunks. Handler, effect and `$client` bodies keep their original positions, so breakpoints set in the `.tsx` file work. Generated glue maps to the component's declaration. Builds emit no source maps unless `--sourcemap` is passed; it writes a `.map` file beside each chunk. A map holds the full source of the module.

**Code that runs at build time** (M7). When the author's code throws while a build or the dev server runs it, in a component, a page's `paths` or at the top level of a module, the stack trace names the file, line and column the author wrote, in the terminal and in the dev overlay. Rules:

- It is always on, in `stato build` and in dev, and has no flag. `--sourcemap` is about client chunks only.
- A frame in code the compiler copied maps to its original position. A frame in code it generated maps to the nearest code it does have a position for: the element or the component's declaration.
- It covers every module the compiler compiles for the build, source packages included. Frames in other packages and in Node stay as they are.
- The maps are made when an error needs them. Nothing of them reaches `outDir`, and the output is the same bytes with and without them ([16.6](#166-determinism)).
- An edit that only moves code within a module still gives the right lines, and does not make dev reload modules that did not change. An edit pays nothing for them.

## 17. Build output

### 17.1 Steps

1. Load config. Discover routes.
2. Start the TypeScript compiler and load the project.
3. Build the **server graph** with esbuild (platform `node`, packages external except source packages, [16.1](#161-shape)) through the compiler plugin. It is written as one file per module, with a content hash in each file name, so an edit reloads only the modules that changed.
   - Modules run in the order of ES modules, here, in the scripts of a page and in a library: a module after what it imports, and those in the order of the `import` statements, also one imported for its effect alone and also in a circle. esbuild sorts the imports between its files by a number of its own, so the build orders them again. A module that must run between others is put in a script of its own, but only where the order can be seen: where both do something as they load. Modules that only declare things may run in any order.
   - A circle of modules stays in one file. Where another module is to run between two of its members, or pages enter it at different places, the build puts those modules into functions that run once and are called in the order of the imports, in that script or build alone. A module with a top-level `await`, or one that imports such a module, cannot stand in a function: there the build warns (`SS2021`) and names two modules. As in every script of the build, a name that is read before its module has run is `undefined`, and no error.
4. Run the **CSS build**, from the stylesheet imports the server build recorded ([15.1](#151-css)).
5. Run every `paths` function, those of non-HTML routes too. Render every page with the server modules, then every file of the non-HTML routes. A page whose scripts read what the modules of another page changed is rendered in a worker that loads its own modules alone ([28.2](#282-decided)). Each render returns the HTML plus what the page used. Then bundle the **client graph** with esbuild (ESM, splitting, minified, platform `browser`), with one entry per live component and behaviour that some page rendered, and for a component that returns one of several, one per set of them that a page shows; a store is a module those entries import. It runs after render because a component no page renders could otherwise move a helper into a shared chunk that a rendered page then loads; its entry list still comes from the server build. A build starts with one render worker, or one per dynamic route up to four, and opens more only while pages or `paths` are still waiting after as long as opening a worker took, up to `workers`. The number never changes the output.
6. For each page, write the entry, preloads, stylesheet links and CSP into the head.
7. Check links, budgets and reserved names.
8. Write `outDir`: pages, the chunks and CSS that at least one page references, assets, `public/`, redirect stubs and the manifest. The build writes to a fresh directory and replaces `outDir` only on success, so no file from an earlier build survives.
9. Print the report.

Any error in any step fails the build and writes nothing.

### 17.2 Directory

```
dist/
  index.html
  about/index.html
  blog/first-post/index.html
  404.html
  sitemap.xml
  stato-manifest.json
  _stato/
    counter-4F1A2B3C.js
    tabs-91BC77DE.js
    chunk-AA10F3E2.js           a helper that two components share, such as `reconcile`; a helper one component uses is inside that component's file
    site-77DE0B1A.css
    tabs-0C3D9E4F.css
    logo-5E6F7A8B.svg
```

Everything under `_stato/` has a content hash in its name and never changes once written. The hash is esbuild's own, or made from it where the build changed the order of the imports: eight characters, upper-case letters and digits.

### 17.3 Page entry

The entry is generated per page from what that page rendered.

- **No live component, no behaviour:** no entry and no `<script>` added by the compiler, unless the site asks for speculation rules ([5.3](#53-statoconfigts)). A `<script>` the author writes in JSX, such as `<script type="application/ld+json">`, is the author's own markup and is written as it stands ([7.4](#74-children-and-escaping)).
- **Eager components:** static imports and one pass over `[data-c]:not([data-l])` in document order ([section 4](#4-at-a-glance)). When every component of the page is eager, the pass is over `[data-c]` with the `try` inside the loop and no `A` function; the `A` function below arrives with the first lazy strategy on the page.
- **Both on one page:** a component used eagerly and lazily is imported statically, once, and its lazy roots still wait for their trigger ([10.3](#103-load-strategies)).
- **Lazy strategies:** only the code for the strategies present. For example, with one `visible` component:

```html
<script type="module">
const L = { v: "/_stato/ambient_video-1A2B3C4D.js" },
  A = (f, r) => { try { f(r); r.dataset.enhanced = ""; } catch (e) { reportError(e); } },
  F = async (r) => A((await import(L[r.dataset.c])).default, r),
  Q = (s, f) => document.querySelectorAll(s).forEach(f);
Q("[data-l^=v]", (r) => new IntersectionObserver((s, o) =>
  s.some((e) => e.isIntersecting) && F(r, o.disconnect()), { rootMargin: "200px" }).observe(r));
</script>
```

- **Roots that wait for a root around them** ([10.3](#103-load-strategies)): a page with one has an entry that looks for roots again after each late start and passes over those whose `data-w` names a root that has not started. A late root fetches its own chunk and those of the roots without a `load` that wait for it, and all of them start in one task, so no click falls between.
- **A behaviour on the root of a live component:** a page with one ([14](#14-behaviours-the-escape-hatch)) has an entry of another form, which passes over `[data-c]` and then over `[data-u]` and keeps for each root the start of its component, which the behaviour waits for.
- `entry: "inline"` puts the entry in the HTML. `entry: "file"` writes it to `_stato/entry-<hash>.js`, shared by pages with the same component set, and allows a CSP with no script hashes, unless the page also holds an inline script of the author's, a `reflect` script or speculation rules. The page then preloads its eager chunks too, which the HTML no longer names.
- The entry sits in `<head>`. Module scripts are deferred, so it does not block parsing.
- **No component starts before the stylesheets.** Chromium and Firefox run a module script after the stylesheets above it. WebKit does not wait, so an effect that measured found an element without its styles. It does hold back a classic script, and with it the end of the document, which module scripts wait for. So where the page links a stylesheet, the build's or one of the author's (an `@import` in a `<style>` is no link), `<script>document.currentScript.remove()</script>` stands last in `<body>`. It takes itself out, so no `:last-child` sees it. Without JavaScript it stays, not shown and last in `<body>`: `body > :last-child`, `:last-of-type` for a script and `:nth-last-child()` count it, `body:empty` does not match, and a rule that gives `body > *` a `display` shows its text.
  - A stylesheet that fails to load ends the wait. While one hangs nothing starts and nothing is painted, as in the other browsers.
  - A stylesheet that a script inserts while the page is read, as a font loader or a widget does, holds the components back in WebKit too, and in no other browser. To let it pass would need the script before the content, where every browser would stop reading the page.
  - Dev writes it where the build does, and with `scripts: "inline"` too, since its entry is a module in every mode. With `entry: "file"` it is left out, because that mode promises a page without inline script: there a component may still start first in WebKit. `scripts: "inline"` gets none in a build, since its one script is a classic one ([17.5](#175-inline-scripts-mode)).
- The build adds `<link rel="modulepreload">` for chunks an eager chunk imports statically, so the browser does not discover them one round trip at a time. Lazy chunks are not preloaded. An import that names nothing, of the chunk that holds the helpers of the bundler alone, is left out of the script and so of the page: esbuild writes it where another script needs them. A build with source maps keeps it, since the maps count on the text.

### 17.4 Stylesheets

Each page gets `<link rel="stylesheet">` tags for its CSS subset in the global order ([15.1](#151-css)).

### 17.5 Inline scripts mode

`scripts: "inline"` bundles each page's client code into the page itself as one classic inline script, with no imports.

- No script requests at all. The page works from `file://` and on a host that serves the wrong MIME type for `.js`. Stylesheet links are relative to the page, except in `404.html`, which a host serves at any path. Links and image URLs that start with `/` stay as they are, so those need a host.
- The script stands in the head and starts when the document becomes interactive, just before module scripts would run. As a classic script it waits in every browser for the stylesheets above it: the build's and those in `<Head>`. A stylesheet that the layout links itself stands below it. Only a page with one also gets the script that waits at the end of `<body>` ([17.3](#173-page-entry)): the document does not become interactive before that script has run.
- It cannot be combined with `entry: "file"`. `--sourcemap` has nothing to write. A module that client code imports cannot use a top-level `await`.
- Lazy strategies still delay attaching, though the code is already present.
- Pages repeat shared code, so this suits small sites, single documents and hostile hosts. It is not the default.

### 17.6 Content Security Policy

The default policy, written as `<meta http-equiv="Content-Security-Policy">` in `<head>`, straight after the charset and viewport tags ([6.3](#63-layouts)):

```
default-src 'self'; script-src 'self' 'sha256-…'; style-src 'self'; style-src-attr 'unsafe-inline'; img-src 'self' data:;
connect-src 'self'; base-uri 'none'; form-action 'self'; object-src 'none'
```

- A bucket cannot issue a nonce per response. The build knows every inline script it wrote, so it adds a `sha256` hash for each.
- Config directives are merged over the defaults, and `false` removes one. `csp: false` writes no policy.
- `'unsafe-inline'` in `default-src` or a script directive is refused: a browser ignores it beside a hash. Where a style directive holds it, no style hash is added, for the same reason.
- A `<meta>` policy cannot carry `frame-ancestors`, `sandbox` or reporting. The same policy is written to the manifest for hosts that can send it as a header. Those directives, when the config gives them, are in the manifest only.
- An inline `<script>` or `<style>` written by the author in JSX is hashed too. One inside `raw()` is not, so the policy blocks it. A `<meta>` policy acts only on what follows it: `raw()` markup in `<head>` before the charset or viewport tag runs on a host that does not send the header. The hash of a `<style>` is that of its first text: a site that binds the text of a `<style>` to state adds `'unsafe-inline'` to `style-src`.
- Inline `style` attributes are allowed by default through `style-src-attr 'unsafe-inline'`, because `style` is a documented attribute ([7.3](#73-attribute-values)) whose values the build escapes. A site that removes the directive gets `SS3010` on every page that renders a `style` attribute.
- The dev server sends the same policy as a header with inline scripts and styles allowed, so a blocked origin shows in dev.

### 17.7 Report

Where standard error is a terminal, `stato build` says there what it is doing. The step that runs is one line that is drawn again as it goes on, with how many modules or pages are done where that is known; a step that ended leaves a line with its time. `NO_COLOR` takes the colour away. Elsewhere, as in a log, the steps are not printed and there is no control character, so an error comes first. Then come the warnings and a summary: the number of pages, or of live components for a library, and the largest value measured against each budget. More than three warnings are printed in a line each with their place, by their code; errors are always printed whole.

`--verbose` prints every warning whole, and in place of the summary, per page: HTML bytes, script bytes (raw and gzip), the chunks referenced, and the captures written. A last line gives the largest value measured against each budget ([25.2](#252-site-budgets)). The script bytes are what the page loads before any lazy trigger: the entry and the chunks of eager roots. The chunks are listed eager first, then lazy. `--report json` prints one JSON document to standard output in place of the text report: `{ "pages": [{ "url", "file", "htmlBytes", "htmlGzipBytes", "scriptBytes", "scriptGzipBytes", "chunks", "captures", "captureGzipBytes" }], "budgets" }`, with pages in route order. An entry of `captures` is `{ "component", "file", "fields", "bytes" }`, one for each component of the page that captures. `budgets` maps each budget to `{ "limit", "largest", "at" }`, where `at` is the component or the page of the largest value, or `null` where there is none. Everything else the build prints goes to standard error.

### 17.8 Libraries

Some programs render pages from content they store, such as a site builder that publishes its customers' sites. They have components but no `src/pages/`, and cannot start a compiler for each page. A library is those components, built once:

```ts
export default defineConfig({
  library: { entries: { index: "src/index.ts", previews: "src/previews.ts" } },
});
```

`stato build` then writes to `outDir`:

| Path                 | Holds                                                                                                     |
| -------------------- | --------------------------------------------------------------------------------------------------------- |
| `<entry>.js`         | One per entry: a module with the exports of its source file, whose components are the server variant ([16.3](#163-server-variant)) |
| `chunks/`            | The modules the entries share, so that a component imported through two entries is one function           |
| `<assetsDir>/`       | The client chunks, stylesheets and assets, with a content hash in each name. With `mount: true` also a second set of chunks, `<name>.mount-<hash>.js`, for an editor ([17.10](#1710-mounting-in-an-editor)) |
| `stato-library.json` | The library manifest: for each live component and behaviour its id, name, chunk and the chunks that one imports; for each component module its stylesheets and the length of each line of its source; the assets; the files each file loads later; the options a page entry needs; with `mount: true` the chunks for an editor and the script that loads them; the name of the package and the version of the format. It names files by their path inside `<assetsDir>` |

- The compiler, the diagnostics and the rules on output are those of a site: ids ([16.5](#165-component-ids-and-markers)), determinism ([16.6](#166-determinism)), a fresh folder swapped in on success ([17.1](#171-steps)). A library has a client chunk for every live component its entries reach, since no render says which are used.
- `site` is not required. An option that is about pages (`site`, `base`, `srcDir`, `urls`, `entry`, `redirects`, `links`, `speculation`, `csp`, `publicDir`, `workers`, and the page budgets) is refused beside `library`, and so is `scripts: "inline"`. `css: "split"` gives each component module its stylesheet and `"site"` one for the library. With `"split"`, a stylesheet that no component module brings is an error, because no page would link it.
- An entry is a TypeScript module inside the package and outside `outDir`. `assetsDir` is a folder of its own, not `chunks`, so that a caller serves it without serving the server modules. The package needs a `name` in its `package.json`.
- The report lists each live component and behaviour with its chunk and its size, and holds the budget `component`. With `--report json` it has `components`: `{ "component", "file", "chunk", "bytes", "gzipBytes" }`, and an empty `pages`.
- A library is closed: which props follow state ([8.12](#812-live-props)) is found among its own components. So is what its uses give: where the program gives a component of the library a prop that no use in the library gives, and that leads to a root which cannot take the state or the handler of the use, the render stops with an error that names the file and the line. A site that wants to pass state to a package's components uses a source package ([16.1](#161-shape)). A library may itself use source packages, which are compiled into it. Every other package stays an import.
- The build writes no type declarations. A package gives its types from its source, or writes them with `tsc --emitDeclarationOnly`.
- `stato build --watch` builds again after an edit, for the watcher of the program that uses the library. `stato dev`, `stato preview` and `--emit` are refused; `stato check` and `stato explain` work.
- With `--sourcemap` the server modules get maps too, so a program run with Node's `--enable-source-maps` shows the author's lines.

### 17.9 Rendering a page on demand

A program renders a page of a library with one call:

```ts
import { renderPage } from "statosphere/library";
import { Page } from "@acme/blocks";
import library from "@acme/blocks/stato-library.json" with { type: "json" };

const { html, files } = await renderPage(library, Page, { content }, { assets: "/_system/4f1a/" });
```

- `renderPage` takes the manifest, a component, its props and options. The component writes the whole document, by the rules of a root layout ([6.3](#63-layouts), `SS2004`), except that any component it uses may write the `<head>`. Which components stand in the page may be decided by data: a tag may be read from a map of components.
- `html` is the page as a build would write it: the doctype, `<Head>` content, stylesheet links, `modulepreload` links and the page entry, in the order of [6.3](#63-layouts), for what the page rendered and nothing more. A page with no live component and no behaviour gets no script.
- `files` lists the files of the library that the page needs, sorted. The caller serves the folder, or only those files. `assets` is the URL they are served under, a path that starts with one `/` or an http or https address, and the caller may serve them from another origin. The address of an imported asset is made from it too; in client code it is made from the address of the script, as a path when that is on the origin of the page, so that it equals the one in the markup when `assets` is a path. Until the page is finished, code that runs at render sees a placeholder: it may write the address or pass it on, not take it apart.
- It starts no compiler, no bundler, no process and no worker, and reads no file. The program needs `statosphere` when it runs, and nothing of it but the render code is loaded.
- Pages may render at the same time. The same library, component and props give the same bytes, whatever else is rendering.
- What stops a build at render rejects the promise, with the diagnostic as [section 20](#20-diagnostics) prints it, without the code frame, and its code as `code`. The library ships no source, so the frame is what is missing; the file, line and column are there. Warnings are in `warnings`, each with `code` and `message`. No other page is affected.
- Links are the caller's: nothing is prefixed, rewritten or checked, since the library does not know the pages. `safeUrl` applies as ever ([21](#21-security)).
- `csp` in the options takes the directives of [17.6](#176-content-security-policy) and writes the policy into the page. When `assets` is on another origin, that origin stands beside `'self'` in the defaults of `default-src`, `script-src`, `style-src` and `img-src`. Without `csp` no policy is written, because the caller may add markup or send its own header. `policy` in the result is `{ scripts, styles }`, the hashes of the inline scripts and styles the page has. A policy given in `csp` that blocks a `style` attribute of the page is `SS3010` in `warnings`.
- All components of a page come from the library whose manifest is given. A component of a module the manifest does not list, static or live, is an error that names it. So is one of another library, also where that has a module with the same path: each component says which library it was built in. Two versions of one library in a program are not told apart.
- A value at the top of a module that a statement changes as the modules of the library load, and that a script on the page keeps as it is declared, is `SS2022` ([28.2](#282-decided)) at each render, with the statement's file and line. A copy of it that another component's script may make too early or too late is `SS2027`. Where the program or a page changes it later, `SS2023` is in `warnings`: a page is never refused for what was rendered before it, and its bytes are the same; only the warning differs.

### 17.10 Mounting in an editor

An editor shows the page its user is building with the same components that will be published, and changes their props as the user works. `mount` renders one component of a library into an element of the editor's page:

```ts
import { hole, mount } from "statosphere/mount";

const hero = await mount(library, element, Hero, { title: hole("title", { tag: "span" }), look }, { assets, onHoles });
await hero.update({ title: hole("title", { tag: "span" }), look: "dark" });
hero.dispose();
```

This is a tool for editors. Client code of a site may import `statosphere/mount`, in a component or a behaviour, so an editor can be a page of a site; it may import nothing else of the package. No other page that `stato build` or `renderPage` writes holds any of it, so principle 4 stands for every page whose own client code does not import it.

**Rendering**

- The library's server modules run in the browser as they are, so the editor and the published page share one transform. The render code uses nothing of Node. A component that itself uses Node cannot be mounted, and neither can one that writes a whole document or one of a module the manifest does not list.
- The library is built with `library: { mount: true }`, which also writes the client chunks in a form that can be removed: each attach function returns its dispose function, as in dev ([18.3](#183-hot-reload)). They hold no dev checks, and `$dev` is `false`. They stand beside the chunks a page loads and `files` of `renderPage` never lists them, so no page changes with the option. Without it `mount` rejects.
- `mount` owns the children of the element it is given and touches nothing else. The editor links the stylesheets, which the manifest lists. `<Head>` content is left out, and `<noscript>` holds text, as in any page whose scripts run.
- A live component attaches when its chunk has arrived, by its load strategy, as on a page. The eager ones that one call brings attach together, in document order, and one that waits for its strategy never attaches before them. A chunk that does not arrive is reported as an error of the window, and the HTML stays.
- A mount on an element that holds one takes its place, and the older one is disposed at once.
- A mount is a tree of its own: a context provided in another mount does not reach it. Stores are shared by the mounts of one window. The ids of `$id()` carry a prefix that differs for each mount in a document.
- An author's `<script>` in a mount does not run. One inside an `<svg>` is left out, because WebKit would run it.

**Updating**

- `update` renders the component again with the new props, compares the new HTML with the last one, not with the live DOM, and applies the differences by the rules of the `html` diff ([18.3](#183-hot-reload)): what did not change keeps its elements, and a live root or behaviour whose HTML did not change keeps its state. One whose HTML changed is removed and attached again.
- `mount` and `update` return promises. Without an `async` component they are settled before the browser paints. When one settles the content is in place; its client chunks may still be loading. Of several updates in flight the last one asked for wins, and the promise of one that was overtaken resolves. An earlier one stands when the later fails.
- When a script changed the content so that a difference has no place to go, the content is written again, with the holes kept.
- `update` after `dispose` does nothing.
- A component that throws rejects the promise and leaves the last good content in place, which for a first call is what the element held before. A diagnostic found at render rejects as in `renderPage`, with a `RenderPageError` ([17.9](#179-rendering-a-page-on-demand)). Warnings are left to `renderPage`.
- `dispose` removes the content, runs the cleanups and undoes what each instance set up, by the table of [18.3](#183-hot-reload), with the same limits.

**Holes**

- `hole(name, { tag, class })` is a value for a prop that takes JSX. It renders one empty element with `data-h`, a `<div>` unless `tag` says otherwise, and the editor puts its own content there, such as a text field or a drop zone of its framework.
- What is inside a hole is never read, compared or changed. A hole keeps its element from one update to the next while the component still renders its name, so a caret or a focus inside it survives an update that does not move it. A hole that moves takes its content along; the focus and the caret in it stay only in a browser with `moveBefore`. Attributes the editor adds to the element stay. A hole that gets another name or another tag is another hole.
- `onHoles` is called with a new `Map` of the elements by name after a pass in which one came or went. An error it throws is reported and stops nothing.
- A name rendered twice in one mount is an error. So is a hole in `renderPage` or `stato build`, and one with a tag that holds nothing or that the HTML parser drops where it stands, such as a `<td>` in an `<h2>`. One the parser moves, such as a `<div>` in a `<tr>`, ends up where the parser puts it, as any element would.
- Another component may be mounted in a hole. The editor removes it before the mount around it. A live one in a hole of a branch that starts hidden does not run, which is reported; `renderPage` refuses it too ([8.7](#87-conditional-rendering)).

**Frames**

- The element may be in another document of the same origin, such as the frame an editor draws its canvas in. Client chunks, and the wrappers that record what they set up, run in the window of that document: `document`, `window` and media queries are those of the frame, and the editor's own window is not changed. A script of the library, loaded once into the document from `assets`, does this, so a policy that allows scripts from there is enough.
- When that document is replaced, its mounts are gone, and the editor mounts again.

## 18. Dev server

### 18.1 Architecture

- One process, built on `node:http`.
- Three esbuild contexts (server graph, client graph and CSS) kept warm and rebuilt incrementally. The server modules are written to a cache folder, one file per module; client chunks and stylesheets stay in memory.
- One TypeScript 7 project kept open and updated incrementally for the compiler's type queries. The dev server does **not** report type errors; `stato check` and the editor do. If the compiler process exits, the dev server starts it again and reloads the project.
- After an edit, the edited module is compiled again. A module that imports it, directly or not, is compiled again only when it could see the edit: when anything changed outside the bodies of the module's top-level functions whose result type does not come from their body, when a component of it became live or static or the like, when its imports changed, or when the importer has it as the component of a row. A function's result type does not come from its body when it is written, or, except in a generator, when every `return` gives JSX and the last statement is one. A body that declares a name the function's parameters or result type read counts too, because the name may be the one they mean, and so does every body of a function with a function in its parameters, such as a default handler. In a module with a `let` or `var` at module scope, any edit counts.
- The CSS build starts with the server build, and runs again after it when what the modules import, or ask a plugin for, changed. On a site where a plugin of `esbuildPlugins` loads a file in the server build, or acts at its start or end, the CSS build waits for the server build, because the plugin may write rules from what it saw there.
- An edit runs the modules again whose file it changes, and those that import them; the others keep what they hold, so a count that pages made goes on. Where a module that runs again, or is gone, had changed a value of one that stays as it loaded, or now changes one, all modules run anew in a fresh render worker. So `list.push("b")` stands once in the list, as in a build.
- A page request renders that page with the current server modules. `paths` results are cached until the route's page module or anything it imports changes, any project file outside the import graph changes, or the render worker is recycled.
- Updates are pushed over Server-Sent Events at `/_stato/events`. No WebSocket, no extra dependency.
- The dev server's own paths sit under `base` and `assetsDir`, which is `/_stato/` by default.
- It compiles every live component, whether or not a page renders it. It does not run the checks that need the whole site: `SS2005`, `SS2010`, and `SS2003` between two dynamic routes. A value that a page changes as it renders (`SS2023`) is known once that page has been asked for. `SS3010` is about the policy of a build, and is left to it.
- A page asked for by another form of its URL (`/about`, `/about/index.html`) is redirected to its own URL. An unknown path gets the 404 page. Before that the dev server compares the files with what it saw last, waits for the rebuild when one differs, and looks the path up once more, so a page can be asked for in the moment it is written. It looks at once, but after a look it waits for as long as that took, and for 50 ms at least: the requests of that time share the next one. Requests for what is there wait for none.
- The watcher ignores `node_modules`, `outDir`, and names that start with a dot, except `.env` files.
- The dev client, about 900 lines with its overlay, checks and record, is served at `/_stato/dev.js` and loaded only in dev.

### 18.2 What differs from a build

The transform is the same. These are the only differences:

| Dev                                                 | Build                   |
| --------------------------------------------------- | ----------------------- |
| Readable component ids and markers                  | Short ids               |
| Unminified chunks with source maps                  | Minified, no maps       |
| Attach functions return a dispose function, and what an instance sets up is recorded | Nothing recorded        |
| The functions and constructors listed in [18.3](#183-hot-reload) are replaced by wrappers for the whole page | The browser's own |
| `$dev` is `true`; dev checks are present            | `$dev` branches removed |
| State values are frozen ([8.2](#82-state))          | Not frozen              |
| Entry is a served file that includes the dev client | Inline or hashed entry  |
| No CSP hashes; a permissive dev policy              | Hashed policy           |
| No speculation rules                                | Written with `speculation: true` |
| Budgets are reported by `?explain`                  | Budgets warn (`SS2060`) |

`stato preview` serves a real build, for checking anything on the right-hand side.

### 18.3 Hot reload

The dev client keeps the last server HTML it received for the page. Updates are computed against **that**, not against the live DOM, which scripts have changed.

| Change                              | Event       | The dev client                                                                                      |
| ----------------------------------- | ----------- | --------------------------------------------------------------------------------------------------- |
| Build-time markup or data           | `html`      | Fetches the page, diffs old server HTML against new, applies only the differences                   |
| Client code of a component          | `component` | Disposes each instance, restores its root to the server HTML, imports the new chunk, attaches again |
| Both, in one component              | both        | Applies `html` first, then `component`                                                              |
| CSS                                 | `css`       | Swaps the stylesheet's URL                                                                          |
| Config, routes, the `<html>` or `<body>` tag or the `<head>` element of the root layout, any watched file no build reads | `reload`    | Reloads the page. The CSS is rebuilt first when the site has plugins |
| Compile or render error             | `error`     | Shows an overlay with the code, message, code frame and fix. Cleared by the next good build         |

Rules for the `html` diff:

- A live root whose server HTML did not change is left alone, with its state.
- A live root whose server HTML changed is disposed, replaced and attached fresh. Its state goes to the new one by the rules below.
- Everything else is patched in place: same tag, sync attributes and recurse; different tag, replace. Equal children at both ends of a list are matched first, so an inserted element does not disturb its neighbours.
- A new or changed `<script>` the author wrote reloads the page, and so does a change to a part of the document the dev client can no longer match with the server HTML.

Rules for `component`:

- A component has changed when the code of its chunks has. Source maps and hashed file names do not count, so moving a component within its file keeps its state.
- When its root holds elements that an enclosing live component rendered, that component's root is restored too.
- Disposing an instance runs the cleanups its effects returned, and then undoes what the instance set up, which the dev client recorded while the instance's client code ran:

  | Set up with | Undone with |
  | ----------- | ----------- |
  | `addEventListener` on any target, and `addListener` on a media query list | `removeEventListener`, `removeListener` |
  | `setTimeout`, `setInterval`, `requestAnimationFrame`, `requestIdleCallback` | the matching `clear…` or `cancel…` |
  | `IntersectionObserver`, `ResizeObserver`, `MutationObserver`, `PerformanceObserver` | `disconnect()` |
  | `WebSocket`, `EventSource`, `BroadcastChannel` | `close()` |
  | `Worker` | `terminate()` |

- The instance's client code is its attach function and everything that runs from it: handlers, effects, `$client` bodies, the callbacks of what the table lists, and the code after an `await`. The author writes no cleanup for any of it.
- The record exists in dev and in the window of a mount ([17.10](#1710-mounting-in-an-editor)), never on a page that is built. The functions and constructors of the table are replaced once, when the dev client or the script of the library loads, for the life of the page, and pass straight through for code that is no instance's. `instanceof`, statics and subclassing work as before; `new WebSocket(url).constructor === WebSocket` is false in dev. What the table does not list is not undone: a library's own state, a change to the document outside the root, a global the code wrote. After an edit to such a component, reload the page.
- Code after an `await` is recorded when its function is written in the component's body. It is not in a module-scope or imported function, in a `.client.ts` file, or in a function that holds `for await` or `await using` or is a generator. A callback given to something the table does not list, such as `.then` or `element.onclick`, is not recorded either, though an effect its flush runs is.
- The edges are decided as follows:
  - A function the page registered as a listener first and an instance registers again runs twice in dev, and one `removeEventListener` removes only the instance's copy.
  - A listener function two instances share on one target belongs to the first.
  - What instance code sets up for module state, as in `socket ??= new WebSocket(url)`, is undone with that instance.
  - The `on…` handlers of a replaced instance's sockets, channels and workers no longer run.
  - What a replaced instance sets up later is undone at once.
  - A listener of the page's own that an instance triggers synchronously counts as that instance's.
- A behaviour's call is recorded the same way. The cleanup a behaviour returns, if it returns one, runs first ([section 14](#14-behaviours-the-escape-hatch)).

A lazy root is imported and attached on its trigger, as in a build. When the dev client applies an edit, it leaves a root that has not attached yet alone.

While there are errors, pages come from the last good build with the overlay over them. Before the first good build, every page is an error page that reloads when one arrives.

**State is kept** when a component's client code or markup changes and the component is replaced, as long as the edit leaves alone what the state stands on. The new instance takes the values of the old one when all of these hold:

- The declarations of its `$state` variables are the same text: the names, the types and the initial values, in the same order. White space does not count.
- The types and interfaces declared in its module are the same. A type of another module that changed is not seen; reload the page after such an edit.
- The initial values are equal as JSON, so state that starts from a prop is reset when the prop changed.
- Every value is plain data: a primitive, or an array or object of plain data without a cycle. An element, a function or an instance of a class belongs to the instance that made it, and one of them resets all the state of that component.
- The page has as many instances of the component as before. They are paired in document order.

The values are put back when attach has finished: bindings, branches, lists and live props follow in one flush, and effects that read the state run again. Otherwise the state is reset, silently, as on a new page. A `$resource` fetches again. The state of a component in a client-list row is reset, though the row stays, and so is that of a component in a side that was hidden at build, which has no place in the page the dev client compares with. State a component holds outside runes, in a `let` of its module or in a behaviour, is not kept. A mount in an editor ([17.10](#1710-mounting-in-an-editor)) does not keep state across a change of its HTML.

### 18.4 Dev checks

These run only in dev and are reported as warnings, in the console and in a panel of the overlay that does not cover the page:

| Code     | Check                                                                                     |
| -------- | ----------------------------------------------------------------------------------------- |
| `SS4001` | A binding's value computed in the browser from initial state differs from the server HTML |
| `SS4002` | An effect loop: the hundredth consecutive pass of one flush, which ends there             |
| `SS4003` | An element toggled with `hidden` is still displayed                                       |
| `SS4004` | A marker or data island the chunk expects is missing from the DOM                         |
| `SS4005` | A client-list key is duplicated or missing at run time                                    |
| `SS4006` | A `$resource` fetcher ignored its `signal`                                                |

A binding that reads a store, a live context or a live prop is left out of `SS4001`, because its value may rightly differ from the build's by the time the component attaches.

`SS4001` catches reactive expressions that are not pure functions of state and captures, such as one that reads the clock or the visitor's locale.

### 18.5 Dev conveniences

- `?nojs` on any URL serves the page with no scripts, to check the no-JavaScript experience. The compiler's script is left out and a `sandbox` policy turns scripting off, so the author's scripts do not run and `<noscript>` is shown.
- `?explain` shows each live root's component, bytes, captures and load strategy as an overlay, with a part for each component that shares the root ([7.1](#a-component-as-the-root)). The bytes are those of a build.

## 19. Hosting and deploy

### 19.1 Host levels

| Level | The host can                                                            | What StatoSphere uses it for                             |
| ----- | ----------------------------------------------------------------------- | -------------------------------------------------------- |
| 0     | Return a file's bytes for its exact path, with a MIME type by extension | Everything, with `urls: "file"`                          |
| 1     | Also serve `index.html` for a folder path                               | Clean URLs (`urls: "directory"`, the default)            |
| 2     | Also set headers, send redirects, serve a custom 404, compress          | Long caching, real `301`s, also for a folder path without its slash, header CSP, smaller transfers |

**The site must be fully functional at level 1, and at level 0 with `urls: "file"`.** Level 2 only improves it. A host that cannot even label `.js` as JavaScript is covered by `scripts: "inline"`.

A bucket's plain object endpoint is level 0. It returns an object for its exact key and does not resolve `index.html` for a folder path, unless the store has a website or index-document feature and it is switched on. The default `urls: "directory"` therefore needs that feature, a CDN rule that does the same, or a real file server. Without one, use `urls: "file"`.

CI serves the example site from `python3 -m http.server` and `busybox httpd` and runs the browser tests against both. That is the Doom test.

### 19.2 What a good host should send

| Files                 | `Cache-Control`                       |
| --------------------- | ------------------------------------- |
| `_stato/**`           | `public, max-age=31536000, immutable` |
| HTML and other routes | `no-cache`                            |
| `public/**`           | `public, max-age=3600`                |

JavaScript must be served as `text/javascript`, or module scripts will not run.

### 19.3 The deploy manifest

`stato-manifest.json` describes the output so any tool can deploy it correctly:

```json
{
  "version": 1,
  "files": {
    "index.html": { "type": "text/html; charset=utf-8", "cache": "no-cache", "csp": "default-src 'self'; …" },
    "_stato/tabs-91BC77DE.js": { "type": "text/javascript; charset=utf-8", "cache": "public, max-age=31536000, immutable" }
  },
  "redirects": [{ "from": "/old/", "to": "/new/", "status": 301 }],
  "notFound": "404.html"
}
```

`files` lists every file of the output but the manifest itself and the files of `--emit`, with those of `public/`. `csp` is on the pages the build renders and on redirect stubs. Redirects carry `base`. `notFound` is left out when the site has no 404 page.

The manifest must not be served publicly, and `stato preview` never serves it. At level 2 it sends the types, cache policies, policies and redirects the manifest lists.

Hosts that read `_headers` and `_redirects` files are covered by `stato build --emit headers,redirects`, or one of the two. With `redirects` the stub files are not written, because some of these hosts serve a file that exists and skip its redirect. `_redirects` has a line for the old path with its slash and one without, as these hosts compare the path as it is written, unless the path ends in `.html` or `urls` is `"file"`. The two files hold paths of the host, with `base`, so they are for a site that is uploaded at the root of the host.

### 19.4 Upload order

StatoSphere does not upload the output. Any tool that does should follow this order:

- Upload with the content type and cache policy from the manifest, and leave the manifest itself out.
- **Assets first, HTML last**, so no page ever points at a chunk that is not there yet.
- **Never delete hashed files during an upload.** Browsers holding an older page still request them.
- Delete HTML and other unhashed files that are no longer in the manifest only after the upload, so a removed page stops being served.

### 19.5 What a bucket cannot do

- Run an API ([12.6](#126-where-the-api-lives)).
- Refresh build-time data. That needs a rebuild, triggered by a schedule or a webhook.
- Choose a language from `Accept-Language`. Serve the default at `/` and the rest under a prefix.
- Compress on the fly. A CDN in front does this.

## 20. Diagnostics

Every diagnostic has a code, a one-line message, the source location and a suggested fix. Codes are stable. `1xxx` are compile errors, `2xxx` build errors found while rendering, `3xxx` warnings and `4xxx` dev run-time checks ([18.4](#184-dev-checks)). `SS2060` keeps its number and is a warning, because a site may accept a size over its budget ([25.2](#252-site-budgets)). One `1xxx` code, `SS1120`, is reported at build render, because it depends on what a component outputs. A syntax error is TypeScript's own: it stops the build with TypeScript's message at its place in the source, and has no `SS` code.

| Code     | Meaning                                                                                           |
| -------- | ------------------------------------------------------------------------------------------------- |
| `SS1001` | A live component returns no host element, context provider or component the compiler can follow |
| `SS1002` | Client code reads a value computed after `await` that cannot be captured: its static type has a `then` property |
| `SS1003` | Client code reads `children` or a JSX-valued prop: a capture whose type holds `Html`              |
| `SS1010` | React attribute name (`className`, `htmlFor`, [7.2](#72-attribute-names)) on a host element; use the HTML name |
| `SS1011` | Children on a void element                                                                        |
| `SS1012` | A reserved `data-*` attribute written by hand                                                     |
| `SS1013` | A tag held in a variable whose type is neither a list of host element names nor a component, nor both, or whose members a rule treats differently ([7.1](#71-components)) |
| `SS1020` | A hook or another component function of React: a call of `useState` and the like that nothing in the site declares, or an import of one from `react`, `react-dom` or `preact`. Other imports of those packages, such as `react-dom/server` at build time, are allowed |
| `SS1030` | A binding inside `<Head>`                                                                         |
| `SS1031` | `raw()` called from client code                                                                   |
| `SS1100` | `$state` not declared with `let`, or `$derived` not with `const`, at the top level of a component |
| `SS1101` | State assigned in server code                                                                     |
| `SS1102` | State, or the array of a projection, mutated in place                                             |
| `SS1103` | More than 31 state variables in one component                                                     |
| `SS1104` | A top-level statement reads state or a derived constant, or a prop or a field that follows state in some use |
| `SS1105` | A plain top-level declaration reads state; use `$derived`. One made from props follows by itself ([8.12](#812-live-props)) |
| `SS1110` | `$ref` used inside a loop or on more than one element; use `$ref.all`                             |
| `SS1111` | A ref read in server code                                                                         |
| `SS1112` | A ref that is placed on no element                                                                |
| `SS1120` | A conditional branch is not a single host element                                                 |
| `SS1130` | A computed key on a capture whose type is not a finite union of string literals, except a number on an array |
| `SS1131` | A capture whose type is not JSON-serialisable                                                     |
| `SS1132` | A capture derived from a non-`PUBLIC_` environment variable                                       |
| `SS1133` | Client code assigns to a build-time value                                                         |
| `SS1134` | Client code reaches `process`, a Node module or a module-scope value only the build can compute or changes |
| `SS1140` | Retired before 1.0, never reused: every prop may follow state ([8.12](#812-live-props))           |
| `SS1141` | A live prop assigned in the component that receives it                                            |
| `SS1142` | State bound to `value` or `checked` has a type the control cannot hold                            |
| `SS1150` | A `$client` body returns a value                                                                  |
| `SS1151` | `$effect` or `$client` given anything but one inline function, such as a list of dependencies ([8.10](#810-effect)) |
| `SS1200` | A handler that is neither an inline function nor the name of a function                           |
| `SS1201` | Retired, never reused: a component takes handlers ([9.1](#91-handlers))                            |
| `SS1210` | `load` on a static component, or on a host element without `use`                                  |
| `SS1300` | A projection or client-list row is neither one host element, nor a component that returns one, nor, in a client list, a condition with one on every side |
| `SS1301` | A projection or client-list row has no `key`                                                      |
| `SS1310` | A client-list row uses something that cannot run in the browser                                   |
| `SS1311` | Retired, never reused: a component in a row may call `$client` ([11.2](#112-client-lists))         |
| `SS1312` | Retired, never reused: a row may hold a list ([11.2](#112-client-lists))                          |
| `SS1320` | Retired, never reused: a side may hold what other components bind, and first values that wait ([8.7](#87-conditional-rendering)) |
| `SS1330` | `load` on a component in a row or a side that the browser makes, where it shows what follows state ([10](#10-lifecycle-and-load-strategies)) |
| `SS1331` | State or a handler is given to a component that does not take it ([7.1](#71-components)) |
| `SS1332` | What can change stands between the tags of a component that writes no `children` ([7.1](#71-components)) |
| `SS1400` | The value of a context that holds or follows state is not an object literal                       |
| `SS1410` | Retired, never reused: a behaviour and a live component share an element ([14](#14-behaviours-the-escape-hatch)) |
| `SS1420` | A persisted store without a `key`                                                                 |
| `SS1900` | Code that is valid but in a form this version does not compile. The message names the form and the fix names one that compiles. Every refusal "by position" of this document has this code |
| `SS2001` | Two files have the same route once param names are set aside ([6.1](#61-files-to-routes))         |
| `SS2002` | A dynamic route, a page or a non-HTML one, without `paths`                                        |
| `SS2003` | `paths` returned the same params twice, or two routes write one output file. Paths that differ only in case are one file ([6.2](#62-page-modules)) |
| `SS2004` | The root layout file does not itself write `<html>` (outermost), `<head>` and `<body>`, or the component given to `renderPage` does not give such a document |
| `SS2005` | A file in `public/` has the output path of a file the build writes                                |
| `SS2006` | The text inside `<style>` or `<script>` could end the element early                               |
| `SS2010` | A broken internal link                                                                            |
| `SS2020` | A value that the browser gets is not JSON                                                         |
| `SS2021` | Two modules of a circle do not run in the order of their imports, because one waits ([17.1](#171-steps)) |
| `SS2022` | A value or a function that client code reads was changed while the modules loaded ([28.2](#282-decided)) |
| `SS2023` | A value that client code reads was changed as a page was rendered ([28.2](#282-decided)) |
| `SS2024` | A value that client code reads was changed by a timer or a promise ([28.2](#282-decided)) |
| `SS2025` | A use gives a function that the browser calls and that stands in no script ([8.12](#812-live-props)) |
| `SS2026` | An object that a component hands on holds a function that the browser calls ([8.12](#812-live-props)) |
| `SS2027` | A module copies a value as it loads, and the script of another component changes it, before or after ([28.2](#282-decided)) |
| `SS2028` | A module that only client code needs changes a value that the page shows, and the build does not run it ([28.2](#282-decided)) |
| `SS2030` | A row of a client list reads the live context of a provider that starts later than the list        |
| `SS2040` | Duplicate or invalid keys in a list                                                               |
| `SS2050` | `$use` with no provider and no fallback                                                           |
| `SS2060` | A budget is exceeded                                                                              |
| `SS2070` | A use gives a function that only the build can call, and what the build calls it with follows state there ([8.12](#812-live-props)) |
| `SS2080` | Code threw in a side that the page does not show at first, or in a row without an item ([8.7](#87-conditional-rendering)) |
| `SS3010` | Inline `style` attributes under a policy that blocks them                                         |
| `SS3020` | A capture over 10 KB in one instance                                                              |
| `SS3030` | A projection with more than 2000 rows                                                             |

What a module or a component does wrong is told everywhere. These checks need the pages, the files or the values of a whole build, so they do not run everywhere:

| Check | Build of a site | `stato dev` | `render` of `statosphere/test` | `renderPage` | `mount` |
| ----- | --------------- | ----------- | ------------------------------ | ------------ | ------- |
| Links (`SS2010`) | yes | no | no | no, they are the caller's | no |
| Budgets (`SS2060`) | yes, and the build of a library checks `component` | no | no | no | no |
| Files that meet, repeated params (`SS2003`, `SS2005`) | yes | no | no | no, it writes none | no |
| The document (`SS2004`) | yes | yes | no | yes | no, it is the editor's |
| `style` attributes under the policy (`SS3010`) | yes | no | no | with `csp`, in `warnings` | no |
| A value of the module scope that changed as the modules loaded (`SS2022`, `SS2027`) | yes | yes | no | yes | yes |
| One that only the browser changes as its modules load (`SS2028`, `SS2027` as a warning) | yes, and the build of a library with `mount` | yes | no | in `warnings` | no |
| One that changed later (`SS2023`, `SS2024`) | yes | yes | no | `SS2023` in `warnings` | no |

Example of the expected quality:

```
SS1102  src/components/cart.tsx:14:5

  14 |     items.push(item);
     |     ^^^^^^^^^^^^^^^^
  State is replaced, never mutated. `push` changes the array in place,
  so nothing would update.

  Fix:  items = [...items, item];

  Docs: npx statosphere guide SS1102
        https://statosphere.dev/diagnostics/ss1102
```

A fix is code that compiles where it is pasted. Where the right code depends on a type, as the `key` of a row does, the fix follows the type.

## 21. Security

- **Escaping.** All text and attribute values are escaped at build time. `raw()` is the only bypass and is build-time only. The children of `<style>` and `<script>` are written unescaped, and any text that could end those elements early is a build error (`SS2006`, [7.4](#74-children-and-escaping)).
- **No HTML from strings in the browser.** Generated client code sets text, properties and attributes, and clones templates. It never assigns `innerHTML` or calls `insertAdjacentHTML`. A test over the compiler's output enforces this. `srcdoc` is HTML in an attribute, so `srcdoc` bound to state is refused. A `<script>` element runs what it holds, so a binding on one is refused in client code: its text, and its `src`, `href` or `xlink:href`.
- **URL attributes.** A non-constant value written to `href`, `src`, `action`, `formaction` or `poster`, at build time or in the browser, passes through `safeUrl`. It allows `http:`, `https:`, `mailto:`, `tel:`, relative URLs and fragments, plus `data:image/` and `blob:` on media `src` (`img`, `video`, `audio`, `source` and `track`). Anything else becomes `#`. `xlink:href` is a URL attribute like `href`, and so is `data` on `<object>`. URL attribute names are matched in any case and written in lower case. A first path segment that holds a colon is read as a scheme, as RFC 3986 section 4.2 does, so `a_b:c` becomes `#`. In a client-list row the value is passed as its string form, so a response that leaves a field out cannot stop a flush. A URL attribute bound to state, or filled in a client-list row, is set with `setAttribute` through `safeUrl` and removed when the value is `null`, `undefined` or `false`; the build writes such an attribute the same way, with no `base`, no `urls: "file"` rewrite and no link check ([6.6](#66-links-and-redirects)).
- **Captures are public** and minimised by construction ([8.8](#88-captures)). The compiler refuses to serialise more than it can prove is read.
- **Secrets.** Client code cannot reach `process.env`. A capture tainted by a non-`PUBLIC_` variable is refused. The check follows direct assignments in the component body; it is a guard against accidents, not a proof.
- **Named elements.** A browser lets a form control named `x` stand in for the property `x` of its `<form>`, and an `<img>`, `<form>`, `<iframe>`, `<embed>` or `<object>` named `x` for the property `x` of the document. Client code reads such properties (`previousElementSibling`, `activeElement`, `setAttribute`), so a `name` or `id` on these elements that comes from data the site does not control can stop a list from updating, though it cannot run code. Give such a value a prefix (`name={"qty-" + item.id}`); the compiler does not check it.
- **Data islands** escape `<` so a value cannot close the script element.
- **Mounts.** `mount` parses the HTML the render code wrote in a document that runs and loads nothing, and moves nodes. That HTML went through the same escaping and `safeUrl` as a page. `raw()` markup in it is trusted as in a build, though a parsed `<script>` does not run; an event attribute inside it would ([17.10](#1710-mounting-in-an-editor)).
- **CSP** is on by default. Scripts are allowed by hash and never by `'unsafe-inline'`; only `style` attributes are allowed inline ([17.6](#176-content-security-policy)).
- **Storage** contents are parsed defensively and fall back to the initial value.
- **Dev server** binds to `localhost` by default and serves only the project.

## 22. Accessibility and no-JavaScript behaviour

- The build-time HTML is the baseline experience. With scripts blocked or failed, every page shows its initial state with all content readable.
- Controls that do nothing without script should be hidden until the root has `data-enhanced`:

  ```css
  .counter:not([data-enhanced]) button { display: none; }
  ```

  A root with `load="interact"` is the exception: its controls stay visible, because the first focus or pointer on one of them is what loads the chunk. Hide them under `@media (scripting: none)` only.

- Collapsed states should also key on `[data-enhanced]`, so content is expanded when the script never arrives.
- A row a projection hides at build has the `hidden` attribute. Show it with `:not([data-enhanced]) tr[hidden] { display: table-row; }`, or the like for its element, so that every row is readable when the script never arrives.
- A conditional branch that is inactive at build is not part of the no-script page. Content that must be readable without script is rendered in the document and collapsed with CSS as above, not put in a branch.
- Prefer native elements, which work with no script: `<details>` (with `name` for exclusive groups), `<dialog>`, `popover`, form validation, scroll snap.
- The compiler does not add ARIA. Authors write `role`, `aria-*` and `tabindex`, and bindings keep them in sync.
- An inactive branch is outside the document, so it is not in the accessibility tree. An element bound with `hidden` is removed from it the same way.
- `reconcile` preserves focus on rows that survive.
- `$id()` gives stable ids for label and description wiring.
- `stato dev` offers `?nojs` to test all of this.

## 23. Testing

### 23.1 For sites

`statosphere/test` works with `node:test`, or with another runner that leaves the loading of modules to Node:

```ts
import { render, attach } from "statosphere/test";

const { html, live, captures } = await render(<Counter start={5} />);
```

- `render` takes one piece of JSX and returns a promise of the HTML, the live components used and the captures written. `html` is what a build writes for that JSX, ids and markers included; what `<Head>` holds is not in it. `live` holds the name of each live component, once, sorted. `captures` holds `{ component, values }` for each live instance that captures something, in document order, with `values` in slot order; a value that differs in each turn of a loop is on its own element, in `html`.
- JSX in a module that imports `statosphere/test` may stand outside a component, as in the example above. It is evaluated when `render` writes it.
- What stops a build as it compiles a module or renders a component stops the test: the import or `render` fails with the diagnostic as `stato build` prints it. A warning goes to standard error. What the client build refuses, such as an import of a Node module in client code, comes with `attach`. Left to the build is what needs its pages: the document (`SS2004`), links, budgets, the files, the policy, and a value of the module scope that another place changed (`SS2022` to `SS2024`), which a test may do on purpose. The table in [section 20](#20-diagnostics) has them all.
- `attach(element, Component)` runs the compiled client function on a DOM element. The DOM comes from the test's environment: a DOM library the project chooses, whose `document` and other globals the test sets first. It returns a promise that resolves when the function has returned. The element must be the root of an instance of the component. The function is the one a build ships, so `load`, `data-enhanced` and the other components inside the root are the page entry's work and are left to the test. A test in a real browser needs neither function: it opens a page of `stato preview`.
- `statosphere/register` is a Node module hook that compiles `.tsx` on import, so tests need no bundler: `node --import statosphere/register --test "src/**/*.test.tsx"`. It compiles every TypeScript module of the site a test reaches, and gives imported stylesheets, assets and behaviours the values a build gives them. It compiles each module by itself, so a type a module passes on needs the word `type`, which a build does not ask for. It works in a runner that loads modules with Node's own loader. Vitest 4.1.12 is one with `experimental.viteModuleRunner: false` and `--import statosphere/register` in `execArgv`: the suite `vitest` of `npm run upstream` runs `render`, `attach` in a DOM and `vi.mock` that way, and the guide Testing of the site lists what Vitest cannot do in that mode. In a library the hook compiles as for a site, with the ids of the library.
- The hook reads `stato.config.ts` and `tsconfig.json` from the folder the tests run in. Without a config file it uses the defaults of [5.3](#53-statoconfigts), with `http://localhost` as `site`.
- A test file is compiled as a page is: a component is live because of its own code, or because a component the test file reaches passes it a live prop ([8.12](#812-live-props)). Each module is compiled once in a process, for the first file that reaches it.
- Server and client code are separate copies in a test, as they are in a site. After `attach`, a store the test imports still has its first value.
- The hook serves a library as it does a site ([17.8](#178-libraries)). A program that uses a built library tests against its output and needs no hook.

### 23.2 For the framework

- **Fixtures.** Each compiler feature has a folder with `input.tsx` and expected `server.ts`, `client.ts` and `page.html`. `server.ts` and `client.ts` are the emitters' own output, before esbuild. A flag regenerates them; review catches regressions.
- **Diagnostics.** Every code in [section 20](#20-diagnostics) has at least one fixture that triggers it and one near miss that does not.
- **Size.** The reference components have byte ceilings ([section 25](#25-size-and-speed-budgets)).
- **Invariants over all output:** a page with no live component has no `<script>` the compiler adds; no generated chunk contains `innerHTML`; no generated client code uses a name that it neither declares nor imports and that is no global of the browser; output is byte-identical across two builds; no reserved attribute appears without its owner; every `<script>` and `<style>` is closed exactly once, and no `<script>` holds `<!--`.
- **Browser tests** drive the example site in real browsers, including with scripts disabled, on both reference hosts ([19.1](#191-host-levels)).
- **Parity.** The same interaction script runs against `stato dev` and `stato preview` and must leave the same DOM.

## 24. The framework's own repository

```
create-stato-site/ the package that makes a new site, with its templates
src/
  cli/             command parsing, one file per command
  config/          defineConfig, defaults, validation
  compiler/
    ts/            the TypeScript session and type queries
    analyse/       classification, dependency graph, captures
    emit-server/
    emit-client/
    diagnostics/   one file per code: message, fix, docs link
  render/          HTML string helpers, escaping, render context, Head
  router/          route discovery, paths, redirects
  build/           the three esbuild builds (server, client and CSS), page finalising, CSP, report, manifest
  library/         renderPage, and what it shares with mount
  mount/           mount and hole, and the script that runs in the document of a mount
  dev/             HTTP server, events, dev client, overlay
  client/          the internal helpers: reconcile, safe-url, context, deep, pause, props, store, style
  test/            the public test helpers
  types/           runes.d.ts, jsx.d.ts
test/              the framework's own tests
scripts/           repository scripts, such as the jsx.d.ts generator
lint-rules/        the repository's own lint rules
fixtures/
examples/
  site/            the reference site used by browser tests
  todomvc/         the app the TodoMVC suite tests
  js-framework-benchmark/  the table js-framework-benchmark drives
  edge-cases/      small components for the edge cases of lists, controls, events and escaping
  block-kit/       a library and a small publisher and editor that use it (M10, M11)
docs/
  guide/           what `stato guide` prints: a file per topic, and errors/ with a file per code
evals/agents/      the task fresh agents build, and the program that grades it (M15)
AGENTS.md          the rules for coding agents that work on this repository
```

Rules:

- **Dependencies:** `esbuild` and `typescript` 7.1 or later, both direct. There is no peer requirement on the project's TypeScript version. Nothing else at run time. Development may add a browser test driver, Biome as the linter and `@types/node` (types only, because `tsc` cannot check code that imports `node:fs` without it), and nothing more; tests use `node:test`.
- **Node 22 or later.**
- Every module in `src/client/` has no top-level side effects and no module-level mutable state except one `WeakMap` each in `context` and `props`. The package declares `sideEffects: false`. A lint rule enforces this, because tree shaking depends on it.
- `jsx.d.ts` (element and attribute types) is generated by a script from TypeScript's DOM library, with a hand-kept exception table, and checked in. The table also holds the attributes and events of the HTML standard and of other web standards that the library lacks, and `interestfor` with its two events, which Chromium has. The generator stops when the library has one of them too.
- Public entry points: `statosphere` (`defineConfig`, `Head`, `raw`, types), `statosphere/jsx-runtime` (types only), `statosphere/test`, `statosphere/register`, `statosphere/library` (`renderPage`), `statosphere/mount` (`mount`, `hole`). The compiler's API is internal until 1.0.
- Every public name has a doc comment, which an editor shows on hover: the runes, the config options with their defaults, the attributes `load`, `use`, `ref` and `key`, and what the public entry points export. A test asks TypeScript's language server for each.
- The package also exports `statosphere/render`, which emitted server code imports. It is internal, and site code must not import it.

## 25. Size and speed budgets

### 25.1 Framework ceilings

These are tests in the framework's repository. Sizes are minified, before compression.

| Artefact                                                      | Ceiling        |
| ------------------------------------------------------------- | -------------- |
| Compiler-added scripts on a page with no live component       | 0 bytes        |
| Page entry, one eager component                               | 200 bytes      |
| Page entry, all five strategies in use                        | 900 bytes      |
| Added to a page entry when a live component stands in a branch | 200 bytes     |
| Added to a page entry when a root waits for a late one around it | 550 bytes   |
| Added to a page entry when a late component needs more than one chunk, beside their addresses | 50 bytes   |
| The script that waits for the stylesheets, in a page with both, without its hash in the policy; to be confirmed by the owner | 50 bytes |
| `Counter` chunk ([section 4](#4-at-a-glance))                 | 300 bytes      |
| `Tabs` chunk ([11.3](#113-tabs-loops-markers-and-delegation)) | 450 bytes      |

Measured in Milestone 1 on the reference site (2026-11-22, esbuild 0.28.2): 0 bytes on a page with no live component, 181 bytes for the entry with one eager component, 260 bytes for `Counter` and 356 bytes for `Tabs`, or 449 with the ownership check on ([16.4](#164-client-variant)). The ceilings stand as written. Of the rows below, Milestone 3 measured `AmbientVideo` and `Signup`, Milestone 4 the table, Milestone 5 `safeUrl` and `$resource`, and Milestone 8B `reconcile` and `text`; the others are still design targets: The row for a branch is of Milestone 14, which measured 137 bytes with eager components only and 179 with lazy ones (2026-12-27, esbuild 0.28.2) and chose 200. The row for a root that waits ([10.3](#103-load-strategies)) was measured at 548 bytes, also on a page where a behaviour is on the root of a component (2026-12-29); its ceiling is to be confirmed by the owner.

| Artefact                                                      | Ceiling        |
| ------------------------------------------------------------- | -------------- |
| `AmbientVideo` chunk ([10.5](#105-worked-example))            | 400 bytes      |
| `Signup` chunk ([8.7](#87-conditional-rendering))             | 460 bytes      |
| `Stepper` and `Badge` chunks ([8.12](#812-live-props))        | 300, 150 bytes |
| Sortable, filterable table chunk                              | 1200 bytes     |
| `reconcile` helper                                            | 1400 bytes     |
| `text` helper, which writes a text of a row                   | 120 bytes      |
| `safeUrl` helper                                              | 150 bytes      |
| Live props helper                                             | 150 bytes      |
| `deep` helper, which looks for elements in hidden sides      | 150 bytes      |
| `turn` helper, for components on one element that return the same one ([7.1](#an-element-given-by-the-user-of-a-component)). *To be confirmed by the owner* | 250 bytes |
| `pause` helper, which pauses effects in a hidden side         | 200 bytes      |
| `style` helper, which writes entries that share a side in order | 300 bytes    |
| `early` helper, which runs a handler for what came before it  | 750 bytes      |
| `early-hard`, for a radio button, a field with only `change` and a row | 550 bytes |
| `early-rows`, for a control in a row                          | 400 bytes      |
| `wake` helpers, which tell a component that its givers started | 150 bytes      |
| Live context helper                                           | 150 bytes      |
| Live context helper with scopes ([7.1](#a-provider-as-the-root)) | 420 bytes   |
| Store helper, without and with `persist`                      | 250, 500 bytes |
| `$resource`, inline cost per use                              | 350 bytes      |

A component's size is the byte length of its entry file plus every chunk that file imports statically. `Stepper` and `Badge` are measured as their entry file alone, because the channel they share has a row of its own. An entry's size is the byte length of the text inside its `<script>` element.

Milestone 1 measured the rows of the first table; each later row is measured, and corrected if need be, by the milestone that builds its artefact.

Measured in Milestone 3 on the reference site (2026-12-22, esbuild 0.28.2): 394 bytes for `AmbientVideo`, 401 bytes for `Signup`, and 833 bytes for the entry of the media page, which has three components under all five strategies; an entry with five different components, one per strategy, is 899 bytes, and 897 since 2026-12-29. `AmbientVideo` was first given 350 bytes. The rules of [8.2](#82-state), [8.10](#810-effect) and [8.11](#811-flush-timing) cost it the re-entry guard, the further pass and the `Object.is` check, about 60 bytes, so its ceiling was corrected to 400 (owner: the rules win over the first figure).

Measured in Milestone 4 on the reference site (2026-12-22, esbuild 0.28.2): 1192 bytes for the table, which filters, sorts by three columns in both directions and paginates. The other chunks keep their sizes.

Measured in Milestone 5 (2026-12-23, esbuild 0.28.2): 440 bytes for `reconcile`, as it was then, and 149 bytes for `safeUrl`, each its module bundled alone and minified; 242 bytes for a `$resource`, as the difference between a component with one resource and its twin with three state variables. On the reference site the product list of the shop page is 2436 bytes in one file, both helpers inside, since no other component uses them. The other chunks keep their sizes. The ceiling of `reconcile` was 450 then. `safeUrl` was first written at 302 bytes and was rewritten to meet its 150.

Measured in Milestone 8B (2026-12-23, esbuild 0.28.2): 1170 bytes for `reconcile` in its first round, 1399 in its second (2026-12-24), and 114 for `text`, each bundled alone and minified. The owner set the ceiling of `reconcile` at 1400 and confirmed that of `text` at 120 ([28.2](#282-decided)).

Measured in Milestone 6 (2026-12-23, esbuild 0.28.2): 251 bytes for `Stepper` and 121 for `Badge` on the reference site, each its entry file alone; each helper bundled alone and minified is 145 bytes for live props, 135 for live contexts, 133 for a store and 497 for one with `persist`. The other chunks keep their sizes.

Measured on 2026-12-29 (esbuild 0.28.2), after a text keeps its node ([8.6](#86-text-bindings)): 293 bytes for `Counter`, 148 for `Badge`, 447 for `Signup` and 1197 for the table. The table was 1225 before the function of a projection that only a flush reads kept its array itself, and before the search for the place of a row went through `firstChild` and `nextSibling`. `Tabs`, `Stepper` and `AmbientVideo` keep their sizes.

### 25.2 Site budgets

A value over its key in `budgets` is the warning `SS2060`. The build succeeds. A site accepts a size by raising the key in its config, and the warning goes. Sizes are gzip. `pageJs` takes the entry and every chunk the page loads at the start as one text and compresses that. A browser fetches the chunks as files of their own, which compress less well together, so what is sent is more than the number. A budget that several pages of one page file exceed is reported once, for the largest.

| Key         | Default | Applies to                                |
| ----------- | ------- | ----------------------------------------- |
| `component` | 2 KB    | Any one component chunk                   |
| `pageJs`    | 15 KB   | All script a page loads eagerly           |
| `pageHtml`  | 150 KB  | Any one HTML file                         |
| `captures`  | 20 KB   | All captures and data islands on one page |

### 25.3 Speed targets

On a 200-component, 500-page site on a current laptop, with or without plugins in `esbuildPlugins`, whose own work counts too:

| Measure                                  | Target       |
| ---------------------------------------- | ------------ |
| Dev server cold start to first page      | under 3 s    |
| Edit to updated browser, 95th percentile | under 300 ms |
| Full build                               | under 20 s   |
| Render, per page                         | under 5 ms   |

Type queries cross a process boundary to the native compiler. A spike measured that round trip at a few milliseconds per edited module, far inside the first two targets ([section 28](#28-open-questions)).

Milestone 8 measured edits at 348 ms without plugins and 370 ms with them (2026-12-25). Milestone 9 brought them under the target; its file holds the figures. The edits measured change a page, the markup of a component and a handler. An edit that changes what other modules can see of a module, such as the type of a prop, compiles its importers again and takes about 310 to 370 ms at the median on the bench site, where one component has 40 of them ([18.1](#181-architecture)).

Two targets are for programs that use a library:

| Measure                                                                  | Target                                              |
| ------------------------------------------------------------------------ | --------------------------------------------------- |
| `renderPage`, to the bytes of the page                                   | not slower than React 19's `renderToStaticMarkup`, to bytes, on the same page |
| `update` of one mounted component to the changed DOM, 95th percentile    | under 16 ms, one frame                              |

The first is measured by hand on a page of all the blocks of litetile ([26](#26-milestones)), both sides in production mode. In Milestone 9 that page took 3.4 to 3.5 ms against 4.1 to 4.2 ms, through the test helper and without a document head (2026-12-25). Milestone 10 measured `renderPage` itself on the same port, built as a library: all 103 blocks and site parts in a whole document of 459 KB with its head, against the React source of the same day under React 19.3.1. It took 3.8 to 4.2 ms against 4.6 to 4.9 ms to the bytes, and 3.2 to 3.4 against 3.3 to 3.6 ms for the string alone, at the median of 1,000 pages for each side, in three runs with both sides in one process and three with each in its own (2026-12-26). Both write the same DOM but for two `data-` attributes that are `""` here and `"true"` there, and one image preload that React adds. Milestone 12 measured the finished port through the renderer of litetile, which also resolves the links, the images and the structured data of the page: 94 blocks with a header and a footer, 489 KB, to the bytes, took 11.8 to 11.9 ms at the median and 13.8 to 14.1 ms at the 95th percentile, against 12.3 to 12.5 ms and 14.5 to 15.0 ms for the same page from the last version on React, over 1,000 pages for each side in three runs, each in its own process (2026-12-26).

The second was measured in Milestone 11 in the editor of `examples/block-kit`, whose blocks are small, from the input event of a prop in its side panel to the changed DOM in the canvas, React included: 1.4 ms at the median and 1.9 ms at the 95th percentile of 400 changes, and 8.0 and 11.4 ms with the processor slowed four times, in headless Chromium (2026-12-26). Milestone 12 measured `update` itself on the 94 blocks of litetile, from the call to the changed DOM with its layout not counted, over 4,015 changes from one option of a block to another, on the second pass over the blocks: 0.3 ms at the 95th percentile and 7.4 ms at most, and 1.8 and 40.3 ms with the processor slowed four times, in headless Chromium (2026-12-26).

### 25.4 Speed in the browser

The output is as close to hand-written HTML and JavaScript as the compiler can make it, and that is measured. For every operation js-framework-benchmark times, the median of `examples/js-framework-benchmark` is at most 5% above the median of that project's own `vanillajs` entry, taken in the same run on the same idle machine. The aim is 2%. The target holds for each operation alone, not for their mean. It is not met: Milestone 8B ([26](#26-milestones)) brought the ratios from between 1.13 and 18.6 to between 1.00 and 1.07, and its file names what is left.

## 26. Milestones

Estimates are for one person and are rough. Each milestone ends with its exit test passing in CI, except that the timings of M8B and M9 to M12 are taken by hand, as those of [25.3](#253-speed-targets) are, because a shared CI machine cannot resolve them; CI holds what each operation writes and moves. The exit test of M12 passes in the CI of litetile, which is another repository, and that of M13 is walked by hand.

| #   | Scope                                                                                                                                                                                                     | Weeks | Exit test                                                                                                                                                  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M0  | CLI skeleton with both binaries, config, routing, layouts, `<Head>`, static build, CSS and assets, link check, `urls: "file"`, report. The TypeScript 7 layer: project session, batched type queries, source splicing, string JSX | 4     | A static multi-page site builds, has no `<script>` and passes on both reference hosts                                                                      |
| M1  | Compiler core: `$state`, `$derived`, bindings, text bindings, handlers, loops with index and delegation, captures, markers, page entry                                                                    | 6     | `Counter` and `Tabs` work in browsers and meet their ceilings                                                                                              |
| M2  | Dev server: incremental builds, events, HTML diff, component swap, overlay, source maps, dev checks, frozen state, compiler process restart                                                               | 3     | Parity test passes; edits hold the 300 ms target on the example site                                                                                       |
| M3  | Tags held in a variable ([7.1](#71-components)), conditional branches, `$ref`, `$effect`, `$client`, the run and flush rules ([8.11](#811-flush-timing)), event rules ([section 9](#9-events)), load strategies, behaviours, `stato explain`               | 5     | `AmbientVideo`, `Signup` and one ported hand-written behaviour work with every strategy                                                                    |
| M4  | Projections, data islands, capture narrowing by type, control bindings                                                                                                                                    | 3     | The table example filters, sorts and paginates under its ceiling                                                                                           |
| M5  | Client lists, `reconcile`, branches in rows, `safeUrl`, `$resource`                                                                                                                                       | 5     | A product list refetches, reorders with focus kept, and survives hostile API data                                                                          |
| M6  | Live props, build-time context, live context, stores with `persist`, `version`, `migrate` and `reflect`                                                                                                   | 5     | `Stepper` and `Badge` meet their ceilings; a configurator and a persisted cart work across pages, with no flash on the theme and a store migration applied |
| M7  | CSP, manifest, redirect stubs, `scripts: "inline"`, budgets, with budgets and captures added to the report, source packages, source maps for build-time code ([16.7](#167-source-maps))                                                                               | 4     | The example site, using one source package, runs at host levels 0, 1 and 2                                                                                 |
| M8  | Test helpers, docs, error-message review, performance pass                                                                                                                                                | 3     | A new user builds the tutorial site from the docs alone and uploads it by hand                                                                             |
| M8B | Native speed: rounds of measuring, finding the cause and removing it, on js-framework-benchmark ([25.4](#254-speed-in-the-browser)) | open | No operation of js-framework-benchmark takes more than 5% longer than its `vanillajs` entry, and the aim is 2% |
| M9  | Edits in dev within their target: importers kept when they cannot see an edit ([18.1](#181-architecture), [25.3](#253-speed-targets)) | 1 | `npm run bench` meets every target of 25.3, with and without plugins, and a dev site after an edit gives what a new one gives |
| M10 | Components without a site: libraries ([17.8](#178-libraries)), `renderPage` ([17.9](#179-rendering-a-page-on-demand)), JSX outside a component ([7.1](#71-components)), the test hook under Vitest ([23.1](#231-for-sites)) | 4 | A small publisher in `examples/block-kit` renders pages from stored JSON with no compiler running; they pass on both reference hosts, with and without script, and are the same bytes twice |
| M11 | Components in an editor: `mount`, holes, removable client chunks, render code that runs in a browser ([17.10](#1710-mounting-in-an-editor)) | 5 | In a React editor with its canvas in a frame, a user types in a hole, changes props, moves and removes blocks and undoes it; the caret stays, nothing removed keeps running, and the canvas has the DOM of the published page |
| M12 | litetile on StatoSphere: its blocks, publisher, previews and editor canvas, and what that shows to be missing here | open | litetile publishes, previews and edits its sites with no React in what it renders, with its own checks passing |
| M13 | The first release: package, version policy, changelog, release from a tag, documentation site with a page for each diagnostic | 2 | On Windows, macOS and Linux, a new user installs the package from npm and builds the tutorial site from the published docs |
| M14 | Composition: a component as the root of a live component ([7.1](#a-component-as-the-root)), live components in branches ([8.7](#87-conditional-rendering)), state kept across hot reload ([18.3](#183-hot-reload)) | 2 | In three browsers, two components that share a root keep their own state, a component in a branch starts when it is shown and keeps its state while it is hidden, and an edit to a handler keeps the count |
| M15 | StatoSphere for coding agents: `stato guide`, `stato check` over every module with all its errors ([5.4](#54-cli)), a code and a fix for every refusal of the compiler ([20](#20-diagnostics)), `AGENTS.md` in new sites ([5.5](#55-starting-a-site)) and in this repository | 1 | Ten fresh agents, two for each of the five sites of `evals/agents/scenarios/`, build it from `npx create-stato-site`, with no network but the package registry, no help in the prompt and no sight of this repository; each result passes `evals/agents/grade.ts`: it checks, builds, passes its tests, does in a browser what its brief says, uses the features its site is made for and works around none |

Each diagnostic code is built in the milestone that builds its feature.

**Refused before their milestones.** A construct the current milestone does not compile is refused at its location, since Milestone 15 with the code `SS1900`, before it with a plain error. Until Milestone 8 it also named the milestone that builds the construct; it now says that the construct is not supported. From Milestone 1 the refusal is by position, not by a list of constructs. State, derived constants and client functions may be used only here:

| Name | Allowed position |
| ---- | ---------------- |
| State or derived constant, read | In a binding: the whole value of an attribute on a host element, or a child expression of a host element or of a component, where the expression holds no JSX. In the body of an inline handler. In the body of a client function. In the initialiser of a derived constant |
| State, assigned | Directly in the body of an inline handler or a client function: not inside a function nested in it, and not after an `await` |
| Client function, named | As the callee of a call in client code, or as the whole value of an `on*` attribute on a host element |

A use in any other position is refused, with the `SS` code that covers it where one exists. The two tables are the state at Milestone 1. It refuses these by name:

| Refused in Milestone 1 | Built by |
| ---------------------- | -------- |
| A call of `$effect`, `$client`, `$ref` or `$use`; a `ref`, `use` or `load` attribute | M3 |
| A JSX expression that reads state and holds JSX (a branch) | M3 |
| State assigned inside a function nested in client code, or after an `await`; a client function named anywhere but as a callee or as an `on*` value. Of [8.11](#811-flush-timing), M1 flushes when a handler returns | M3 |
| A handler for `load` or `error` on `img`, or for `loadedmetadata`, `loadeddata` or `canplay` on `video` or `audio`; a handler for `scroll`, `wheel`, `touchstart` or `touchmove`. Of [9.2](#92-what-the-compiler-does-for-you), M1 builds delegation, non-bubbling events and the `Capture` suffix | M3 |
| A `key` attribute; a `.map()` over a projection of a build-time array ([11.1](#111-projections)); `value` or `checked` bound to state on a form control; a computed key on a captured value | M4 |
| A `.map()` over an array held in state | M5 |
| A call of `$resource`; a URL attribute bound to state, `data` on `<object>` included | M5 |
| A call of `$context` or `$store`; state read in an attribute passed to a component; a component that is not live in a client-list row | M6 |
| A live component declared inside another function, or with a handler or binding on JSX outside its `return`; a `class`, `style` or text binding outside the forms of [8.4](#84-bindings) and [8.6](#86-text-bindings); a derived constant with a pattern outside [8.3](#83-derived-constants); client code that reads a name of an outer loop's callback; a marked element inside a nested function that is not the inline callback of a `.map()` call; `srcdoc` bound to state; an `on*` handler on a host element outside every component function | not assigned |
| A declaration whose name starts with `$` in a module with a live component. Its error says the names are reserved for the compiler, since no milestone lifts it | never: the names are reserved |
| JSX in a module-scope declaration that client code reads. Until then the client build fails with esbuild's own error, a known limit of M1 | M3 |

**From Milestone 3.** The rows built by M3 are built, except `$use`, which arrives with contexts in M6. JSX in a module-scope declaration that client code reads is `SS1134`. The allowed positions grow to match: state and derived constants may be read in every function of client code, effects and `$client` bodies included, and in the condition of a branch; state may be assigned in every function of client code, after an `await` too; a client function may be named as a value in client code. Milestone 3 still refuses these by position, and no milestone is assigned to them:

- An expression that reads state and holds JSX in a form other than those of [8.7](#87-conditional-rendering): `||`, `??`, an array, or a side that is none of those 8.7 allows, such as text.
- A branch inside `<svg>` or `<math>`, or as a child of `<textarea>` or `<title>`.
- `$effect` or `$client` outside the forms of [8.10](#810-effect) and [10.1](#101-client), and an `async` or generator function given to `$effect`.
- `$ref` or `$ref.all` outside the form of [8.5](#85-refs), `ref` on a component or with a value that is not a ref, and `$ref.all` on an element inside a branch.
- A generator function or a `for await` loop in client code that can assign state.
- State read in the value of `use` or `load`, which the build alone evaluates.
- State assigned in a class field initialiser in client code.
- A `ref` that client code reads, on JSX outside the `return` of a live component.
- A client function named as a value in code the build evaluates.
- `load` on a tag the compiler cannot follow ([10.3](#103-load-strategies)), and `use` on a component.

**From Milestone 4.** The rows built by M4 are built. Milestone 4 still refuses these by position, and no milestone is assigned to them:

- A `.map()` over a value that depends on state and is not a chain of [11.1](#111-projections), such as `.flatMap()` or a call that returns an array.
- `value` bound to state on a file input.
- A third parameter on the callback of a projection, a projection that is a child of a fragment or of a prop, and one in a component whose root is an element that cannot hold a `<script>`.
- Client code that reads the whole of an array the build cuts before a projection starts from it, or a `$derived` with no state that a projection starts from ([11.1](#111-projections)).
- A projection in a loop, or inside `<svg>` or `<math>`.
- `hidden` on the row of a projection, and a `key` that reads state.

**From Milestone 5.** The rows built by M5 are built. A component that is not live in a client-list row is refused until M6, which inlines it ([11.2](#112-client-lists)). Milestone 5 still refuses these by position, and no milestone is assigned to them:

- A client list in a loop, inside `<svg>` or `<math>`, or a child of a fragment or of a prop.
- A callback of a client list with a third parameter, a parameter with a default value, a rest parameter, a `function` that reads `this` or `arguments`, or statements before its `return`, and a `key` that reads state.
- In a client-list row: a `ref`, `use`, `load`, `value` or `checked` bound to a state variable alone, and a tag read from the item. A handler that is attached directly is compiled since the decisions of 2026-12-28 ([11.2](#112-client-lists)).
- A binding on a `<script>` element, in a row or outside one ([section 21](#21-security)). This one is not waiting for a milestone.
- `$resource` outside the form of [12.4](#124-resource), a use of a resource other than its four members, an assignment to a member, `refresh` named as a value outside an `on*` attribute, and `value` or `checked` bound to a member alone.

**From Milestone 6.** The rows built by M6 are built. Milestone 6 still refuses these by position, and no milestone is assigned to them:

- In a component with a live prop or a handler, a use of the props object, or of a rest element that holds it, other than `props.name`, `props["name"]` of a prop that no use gives state or a handler, and `{...props}` in JSX. State passed to a component by a way the compiler does not follow.
- A live value or a handler passed to a tag the compiler cannot follow, and a live value beside a spread of anything but the component's own props.
- A handler given outside a component function, a default of a handler or an assignment to it, a call of it by the build, a `refresh` inside a condition, and, for a function under a name that does not start with `on`, a default and a value that follows state beside it in another use ([9.1](#91-handlers)).
- A spread that holds a live prop: before another spread where one of its live props is a URL, a `value` or a `checked`, or where the other holds a live prop too, after an attribute of the same name, in a client-list row, on a tag held in a variable whose elements treat the name differently, or where the prop is `children`, `srcdoc`, the source of a `<script>`, the `value` of a file input, or a `class` or `style` that is not a string.
- `load` on the component a live component returns.
- `$context`, `$context.live`, `$use` and `$store` outside the forms of [section 13](#13-shared-state), a live context read through a pattern, a field that follows state of a build-time one read in a pattern by another form than its plain name, a spread that reads such a field, and a use of a store or of such a context in a component other than `name.field`, one read through `import * as` included. A `const` at module scope that only gives a store or a context another name, and an `export { cart }` of an imported one, stand for it. A store held in an object at module scope is not seen: a component that reads it there gets its build-time value.
- On a component in a client-list row: `load`, a spread of anything the row or state gives but the component's own props, and a row that holds the component whose list it is in. Of a plain one: a derived constant read in the initialiser of a `$state`, and a store of its own module that its code reaches. An `export default` function with no name is not a component outside a page, so a row cannot use it.
- A default of a live prop that is not a literal.

**From Milestone 9.** A spread attribute on a host element is built ([7.3](#73-attribute-values)). These are still refused by position, and no milestone is assigned to them:

- A spread that reads state, other than one of the component's own props, and a URL, a `value` or a `checked` bound to state before a spread.
- A spread on an element in a client-list row, or on the row of a projection, other than one of the component's own props on the element of a component that is the row ([11.1](#111-projections)).
- A spread on an entry of `<Head>`, whose name decides what it replaces. An entry inside an expression replaces nothing, so it may have one.

**Milestones 10 to 13** lead to the first release. Its condition is the owner's: StatoSphere must first be able to replace React in litetile, a site builder, in everything litetile renders for its customers. That is its blocks, the pages its publisher writes, their previews, and the same blocks inside its editor. The dashboard and the editor around the canvas stay in React. A trial on a copy of its blocks (2026-12-25) compiled all 100, after renamed attributes and a few dozen edits by hand, and gave the markup React gives but for harmless differences and the image preloads React adds, so what is missing is ways to use components outside `stato build`, more than language.

- **M10** comes first because M11 and M12 both stand on a built library. `examples/block-kit` has what the trial met: blocks chosen by data from a map, blocks inside blocks, spreads, helper functions that return JSX, a live component and a behaviour. The Vitest check runs with the suites of `npm run upstream`, because Vitest is not a dependency of this repository.
- **M11** holds the largest risk, so it starts with a prototype on a real Puck canvas: one block with a text edited in place and one with a drop zone. The prototype answered two open questions ([28.2](#282-decided)) and stays as a suite of `npm run upstream`, because Puck is not a dependency of this repository.
- **M12** is work in both repositories. In litetile: port the blocks and the renderer, make rendering asynchronous, host mounts in its canvas, and write the preload links for images that React added by itself. The switch is one pull request. The old and the new render are compared from two checkouts, on every block, option and site part and on whole pages, and must parse to the same DOM except for differences the milestone file lists. Its behaviours may stay as they are. Publisher, previews and canvas switch together, because they share the blocks. Here: only what the port shows to be missing, each decided in this document first. A switched page loads no more script than before.
- **M13** publishes. Every error of the compiler links to a page of its own on www.statosphere.dev, so the release stops when one does not answer. A page that is written and waits for its publication is listed in `docs/drafts.md`, and the release warns about it and goes on. The guides are pages of that site too, under `/docs`, with the version policy among them. The code they show is in `examples/guides/`, where the tests build it, and the release stops when a guide shows other code, unless the list names the file. `docs/releasing.md` describes the release.

M10 to M12 refuse by position what they do not build, like the milestones before them.

1.0 is M0 to M6, about 31 weeks. M7, M8, M8B and M9 to M15 follow it. M0 to M3, about 18 weeks, is the first version worth showing: static sites with self-contained interactive components.

The order is chosen so each milestone tests the riskiest unproven idea next. The TypeScript 7 layer comes first because every later milestone stands on it; the spike in [section 28](#28-open-questions) covers its feasibility, and M0 turns it into code. M1 answers whether the compiler approach holds at all: if `Counter` and `Tabs` cannot meet their ceilings with readable diagnostics, the design is revisited before anything else is built. M3 does the same for branches, the one mechanism that moves nodes.

M0 depends on TypeScript 7.1. It was a beta until M13, which moved the range to `^7.1.2`: stable releases only.

## 27. Prior art

| Project                   | Shares                                                        | Differs                                                                               |
| ------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Astro                     | Static output, zero script by default, load strategies        | Its islands hydrate a component from another framework, with that framework's runtime |
| Svelte 5                  | Rune syntax, assignment as update, compile-time reactivity    | Hydrates, re-creates structure in the browser, and ships a runtime                    |
| Marko                     | Compiling components so only reactive parts reach the browser | Supports request-time rendering and a broader client model                            |
| Qwik                      | Avoiding hydration                                            | Serialises closures and application state, and needs a loader on every page           |
| Stimulus, GitHub Catalyst | Attaching behaviour to server HTML through attributes         | Hand-written controllers, no JSX, no compile-time dependency analysis                 |
| Alpine                    | Small, HTML-first                                             | Evaluates expressions at run time and ships its runtime to every page                 |
| Eleventy                  | Static files, any host                                        | A template engine with no reactivity model                                            |

StatoSphere's position: JSX authoring with a Svelte-like state syntax, compiled to per-component DOM code with no shared runtime, for sites whose structure is known at build time. The restriction to build-time structure is what makes the compiler small.

## 28. Open questions

### 28.1 Open

- **A spread of a field that follows state.** `<Trigger render={…} disabled={state}>` passes `disabled` through a context into `{...slot?.attributes}` of the element that `render` gives. It is refused with `SS1900` ([26](#26-milestones)), because an object does not show its names. A helper in the browser that compares the object at each change would allow it, at a cost for each such element.
- **What modules leave outside themselves for other pages.** The build loads the modules of all pages in one process, and makes a page with its own alone where another page's have changed what its scripts read ([28.2](#282-decided)). It sees that in the variables of the site's modules. It does not see it in `globalThis`, nor inside a package that is not compiled: with `(globalThis.order ??= []).push("a");` in a module of one page, a component of another that shows `globalThis.order.join()` has the `a` in the HTML, and not in the browser. Keep the list in a module of the site.
- **The first click on a component whose script is on its way.** With `load="visible"` on a card, a visitor who scrolls to it and clicks at once clicks before its handler is there, and the click is lost; the same click works a second later. Three cards of the port's `/preview/preview-02/` stay in the first script for that reason. The entry could keep the click and send it again when the component has started. But a native control has acted on it already: a checkbox would change twice, a link would be followed, a form sent. Which clicks are replayed, if any, is for the owner. Until then a component that must take the first click has no `load`, or does it with HTML alone.
- **A change of a module-scope value that the build does not see either.** Every other one of a site is an error since 0.11.0, and of a library an error or, where it comes after the modules have loaded, a warning of `renderPage` ([28.2](#282-decided)). A mount says nothing of such a late change. Not compared are a test, which may change a value on purpose, a library that an older version built, until it is built again, and a package that is not compiled. In what is compared, three stay silent, and the browser has the value as it is declared:
  - What an object keeps to itself: a private field, the content of a `WeakMap`, and the inside of an object whose class comes from a package or from Node, such as the listeners of an `EventTarget`, which may be a cache that the build cannot tell from a change. `class Box { #n = 1; set(n: number) { this.#n = n; } get() { return this.#n; } }` with `const box = new Box();` and `box.set(2);` in another module: client code that calls `box.get()` gets 1.
  - A variable inside a function that made another. `const make = () => { let n = 0; return () => (n += 1); };` with `const next = make();` and `next();` in another module: the first `next()` of the browser is 1, and the build has had that.
  - A cache or a counter that the pages used as they were rendered: a value, or a field of a class, that is read only in functions that fill it too, as `const id = () => (count += 1);` or `this.all ??= make()`. The browser starts its own, which is right for a cache. Where a component called `id()` in the build, the browser gives the same numbers again. While the modules load, only a cache that grew is quiet, and `id();` there is refused.

- **A function of a live context, given on by its name.** `<Leaf fn={c.fn} />`, where `c` is `$use` of a `$context.live` and `Leaf` calls `fn` in a handler or gives it to another context, is `SS1131`, and the message says to write `fn={(n) => c.fn(n)}`, which builds. The name could be taken as that function is.
- **What the text of a change does not show.** `SS2028`, and `SS2027` as a warning, judge a module that the build does not run by its text ([28.2](#282-decided)): an assignment, `delete`, a method that is known to change, `push` or `set`, `Object.assign`, also in a function of the same script that the statement calls, or in a callback of `forEach` and the like. A call into a package, `sortInPlace(held.list)`, and a method of an object of your own, `held.grow()`, are not seen. Such a page shows one value first and another after its script has written it, without a message. In a mount the two are looked for as the library is built, and for all its components together.
- **What stands beside a library on the page.** `renderPage` knows every component of the page it makes, and `mount` those of its own element. A second mount in the same window shares the modules of the library with the first. Where a component of the first changes a value as its module loads, `held.seen += 1;`, and one of the second has `export const start = held.seen;` in a module of its own, the order in which an editor mounts them decides what `start` is, and nothing is said ([28.2](#282-decided)). Such a library declares the value with its content.
- **Components that come back to each other.** Where two do, the page that closes the circle adds 44 to 673 bytes to the pages of both.
- **More files for a small page.** Since a page loads only the forms it shows ([17.1](#171-steps)), a component with an early return that one page uses in two forms becomes several scripts that all load at the start: in one case 5 files with 923 bytes, gzip, where 0.9.0 had 1 with 495, and in another 12 with 2,112 where it had 3 with 877. 17 of 480 small sites of the review have more files; the pages of the component library are level. To try: keep the forms in one chunk where every page that loads one of them loads all.
- **A `null` from the part around.** `<Slot of={render} title={null}>` is refused where the given part writes `title` from state before its props, while `undefined` counts as not given. For an attribute of the given element the two are alike ([7.1](#71-components)). Proposed: `null` counts as not given there too, to be confirmed by the owner.
- **A module of many parts.** One that is split for its pages is analysed whole once for each part, so its time grows with the square of its components. A page of some 200 components with styles and lists takes 1.19 of the processor time of 0.9.0. To do: analyse it once, and write the parts from that.
- **An attribute that both parts take from state.** Where the given part writes an attribute from state before its props and the one with `<Slot>` adds the same, the refusal holds for the component, also at a use that would not need it, and the message names the use and not the component whose `<Slot>` adds it. To do: judge each use, as a spread is judged since 0.9.0. The guide has to say two things of it: the attribute stands after `{...rest}` in the given part, and an attribute of the element in `<Slot of>` wins over one of the `<Slot>`, while a prop passed as `undefined` takes away the default of a given component.
- **Script that a page has and does not need.** esbuild leaves imports in chunks that name nothing, 1.45 % of the script of the documentation of the component library. The helper for what is typed before the script starts, 743 bytes, loads on pages without a control: the three toast pages and the one of the select. Some pages with rows or dates grew from 0.9.0 to 0.10.0 by 1.3 to 1.8 kB with the same source, while all 698 pages together became 0.7 % smaller.
- **The time of a large site by the clock.** The documentation of the component library took 1.17 of the time of 0.9.0 by the clock and 1.03 by the processor, in four pairs on a busy machine. The main process computes the same and waits in longer stretches, probably for esbuild. Small sites do not show it. To do: measure again on a quiet machine, with the time of esbuild for itself.
- **A crash of Node in CI.** Once, on Node 22.18.0 under Linux, the process of a test file ended with a segmentation fault after a second, with no stack. It did not come back in 5,347 runs of that file and 9,939 builds of `examples/site` with the same version, nor in 3,764 and 5,608 with 22.24.0. The cause is not known. CI now keeps the core file and prints its stack. A build that such a crash meets ends with exit code 139 and leaves the last output as it was, because the new one is swapped in at the end ([17.1](#171-steps)).
- **Neighbouring rules with one selector.** The CSS step could join them, which keeps the cascade. It would take 2.7 % off the CSS of the component library, gzip.
- **A first value that a provider gives, on the other pages of the site.** A component has one script for the whole site, so where one page has it in a row and its first value goes to a build-time provider ([8.12](#812-live-props)), every page on which the component runs for another reason, a state of its own or a value that follows, loads the code that takes the value there, as with a live prop. A use at rest loads nothing. In a small example, a component with a state of its own went from 192 to 639 bytes of script, gzipped, on such a page. A script for each kind of use would keep it off those pages, and a page with both kinds would load both.
- **A value for the build alone.** A part whose behaviour draws everything from its own data, such as a select, needs its value in the build and no component that follows it in a new row. Proposed: `const known = $built(value);`, of the type `T | undefined`, is the value where the build has it and `undefined` in a row or a side that the browser makes; it is no state, and the behaviour gets the value by `use={name.with({ … })}`. Against it: a component that shows such a value with no behaviour to write it shows an empty text in a new row, and the compiler cannot see that. Until this is decided, such a part gives the value to a provider ([8.12](#812-live-props)) and its readers take it.
- **A called function with no element around it.** `<>{children(picked)}</>`, where only the build can call `children` ([8.12](#812-live-props)), is `SS1001` as soon as `picked` follows state in some use: the call has to be the whole child of a host element. Nothing in such a component moves, and a use where the value does is `SS2070`, so it could do without an element and cost nothing. But rows, sides and the search over the site expect one of a component that follows something. Until this is decided, an element with `display: contents` goes around the call.
- **What a row makes from constants alone.** `{Array.from({ length: 5 }, (_, index) => <Item key={index} />)}` between the tags of a component in a row of a list in state is `SS1310`, although it reads neither the row nor state; so is a row of an inner constant list with two elements or a fragment ([11.2](#112-client-lists)). The build could write all of it into the template of the row. A component with state in it would need ids and a start of its own in each new row.

The other questions once listed here are answered in [28.2](#282-decided).

### 28.2 Decided

- **Binary name.** `stato`, with a second `statosphere` binary for `npx` ([5.4](#54-cli)).
- **Derived constants.** Explicit `$derived`. A plain declaration that reads state is an error ([8.3](#83-derived-constants)).
- **The TypeScript 7 API.** TypeScript 7 is the only parser and type checker, which keeps the dependency list at two. A spike on `typescript@7.1.0-beta` (2026-11-21, a synthetic project of 200 components, Windows x64) confirmed the API is enough: exact source positions for splicing, literal-union members, property types, `any` detection and declarations across modules. It measured about 185 ms to start the compiler and load the project, about 12 ms at the 95th percentile from an edit to a fresh syntax tree with every type in the module, of which 2 to 3 ms is the type query, and about 50 ms for a full semantic check. A compiler written in Rust, considered as the alternative, is not needed for speed. Two risks remain. 7.1 is a beta, so the API can still change before it is stable. And a malformed request made the compiler process panic instead of returning an error, which is why the dev server restarts that process ([18.1](#181-architecture)).
- **Build order.** The client build starts after the server build, because its entry list comes from it ([17.1](#171-steps)).
- **Caching `paths` in dev.** `paths` results are cached until the route's page module or anything it imports changes, any project file outside the import graph changes, or the render worker is recycled ([18.1](#181-architecture)).
- **Dev contexts.** The dev server keeps three esbuild contexts: server, client and CSS ([18.1](#181-architecture)).
- **Three builds.** The build runs three esbuild builds: server, client and CSS ([24](#24-the-frameworks-own-repository)).
- **JSX runtime entry point.** The package adds the public entry point `statosphere/jsx-runtime`, which holds types only ([24](#24-the-frameworks-own-repository)).
- **Linter.** Development adds Biome as the linter ([24](#24-the-frameworks-own-repository)).
- **Source of `jsx.d.ts`.** It is generated from TypeScript's DOM library, with a hand-kept exception table that adds what the library lacks of the web standards ([24](#24-the-frameworks-own-repository)).
- **Repository tree.** The repository has `test/`, `scripts/`, `lint-rules/` and `src/compiler/ts/` ([24](#24-the-frameworks-own-repository)).
- **Loading the config.** The config file is bundled on its own, before the site's builds ([5.3](#53-statoconfigts)).
- **Diagnostics by milestone.** Each diagnostic code is built in the milestone that builds its feature ([26](#26-milestones)).
- **TypeScript before 7.1 is stable.** The dependency range admitted betas and release candidates but no nightly build. Since 7.1.2 it is `^7.1.2`, stable releases only (owner, 2026-12-27, [26](#26-milestones)).
- **Dev output.** The server modules are written to a cache folder, one file per module; client chunks and stylesheets stay in memory ([18.1](#181-architecture)).
- **Hashes in file names.** The hash is esbuild's own: eight characters, upper-case letters and digits ([17.2](#172-directory)).
- **Edit to fresh types.** About 12 ms at the 95th percentile, of which 2 to 3 ms is the type query (the TypeScript 7 API entry above).
- **Server graph files.** The server graph is written as one file per module with a content hash in its name, so an edit reloads only what changed ([17.1](#171-steps)).
- **Fixture files.** The expected files of a compiler fixture are `server.ts` and `client.ts`, the emitters' own output before esbuild, with `page.html` ([23.2](#232-for-the-framework)).
- **Scope of 1.0.** 1.0 is M0 to M6, about 31 weeks; M7, M8, M8B and M9 to M14 follow it ([26](#26-milestones)).
- **No upload command.** StatoSphere does not upload the output. Section 19 gives the upload order as guidance for any tool ([19.4](#194-upload-order)).
- **Render entry point.** The package also exports `statosphere/render`, which emitted server code imports. It is internal, and site code must not import it ([24](#24-the-frameworks-own-repository)).
- **The `routes` entries.** Each entry is `{ route, url, params }`: the route pattern, the page's URL with `base` applied in the link form of the `urls` mode, and its params. Entries are in route order, then `paths` order ([6.5](#65-non-html-routes)).
- **Document order of ids.** `$id()` numbers ids in the order they first appear in the page's HTML. An id never written into the page is numbered after those that are, in call order ([7.6](#76-ids)).
- **Output files with `urls: "file"`.** A page is written as `index.html`, `about.html`, `blog/index.html`, `blog/<slug>.html`, `docs/<a>/<b>.html` or `404.html`; non-HTML routes are unchanged. A page link is rewritten to `/` plus that file name, keeping a query string and a fragment ([6.1](#61-files-to-routes), [6.6](#66-links-and-redirects)).
- **Params in file names.** A file name holds the param as written; only links are percent-encoded, because a file server decodes the request path before it looks the file up ([6.2](#62-page-modules)).
- **Output file clashes.** `SS2003` also covers a page or a file of a route whose output file is the output file of another ([6.2](#62-page-modules)). Since 0.5.0 paths that differ only in case are the same output file on every system, because Windows and macOS keep one of the two and a build must not depend on the machine.
- **A catch-all that is not last.** It takes every part the segments after it leave, at least one, for pages and non-HTML routes ([6.1](#61-files-to-routes)). Before 0.5.0 such a route was built and no address matched it.
- **The same route.** Two files have the same route when their route patterns are equal once every param name is replaced by one placeholder (`SS2001`, [6.1](#61-files-to-routes)).
- **The root layout's document.** `<html>`, `<head>` and `<body>` are written in the root layout file itself, with `<html>` outermost. A `<head>` rendered by a component the layout calls is `SS2004` ([6.3](#63-layouts)).
- **What an internal link may match.** A page, any other file the build writes, a public file or a redirect. The query string and the fragment are removed before the comparison, and a fragment is not checked ([6.6](#66-links-and-redirects)).
- **React attribute names.** `SS1010` is any name in the compiler's table of React attribute names, on a host element. A prop passed to a component is never `SS1010`, and an upper-case name not in the table is left alone ([7.2](#72-attribute-names)).
- **Preview defaults.** `stato preview` defaults to `--port 4173`, `--host localhost` and `--level 1`, below `base`, with `/` sent there ([5.4](#54-cli)).
- **Preview hosts.** On `localhost` the preview listens on `127.0.0.1` and `::1`. With `--host 0.0.0.0` or `::` it accepts a `Host` header naming a loopback name or an address of the machine's own interfaces, and refuses any other name ([5.4](#54-cli)).
- **The JSON report.** `--report json` prints one JSON document to standard output in place of the text report, and everything else goes to standard error ([17.7](#177-report)).
- **`urls: "file"` and the report.** Both are built in M0, because the reference hosts and the gate need them. M7 adds budgets and captures to the report ([26](#26-milestones)).
- **Speed in the browser.** At most 5% above vanilla JavaScript in every operation of js-framework-benchmark, with 2% as the aim, worked towards in rounds in Milestone 8B, by the owner's decision of 2026-12-23 ([25.4](#254-speed-in-the-browser)).
- **What a list writes in a pass.** A list may leave out a write whose value the row already has, every move but the fewest that give the order, and, when its source did not change, whatever does not read what did. When its source did change, it also leaves out a row whose item is the same value, because state is replaced and never mutated ([8.2](#82-state)). Milestone 8B had first kept that evaluation, so that an item changed in place was seen; its second round gave it up for speed, and the owner accepted that on 2026-12-24. No use of a list is recognised by its shape. A row the browser makes carries `data-k` only where the client code looks for it, and always in dev, whose tools do. Chosen by Milestone 8B on 2026-12-23, which the owner had asked to decide for itself ([11.2](#112-client-lists)).
- **Exit tests of M7 and M8.** M7: the example site, using one source package, runs at host levels 0, 1 and 2. M8: a new user builds the tutorial site from the docs alone and uploads it by hand ([26](#26-milestones)).
- **No upload settings.** The config has no upload option, the manifest section names no upload tool, and the repository tree has no folder for one ([5.3](#53-statoconfigts), [19.3](#193-the-deploy-manifest), [24](#24-the-frameworks-own-repository)).
- **Node types.** Development adds `@types/node`, types only, because `tsc` cannot check code that imports `node:fs` without it ([24](#24-the-frameworks-own-repository)).
- **Route order.** Routes are ordered by source file path, compared by UTF-16 code unit ([6.1](#61-files-to-routes)).
- **No script on a static page.** The rule means no `<script>` added by the compiler. A `<script>` the author writes in JSX, such as structured data, is allowed on any page ([17.3](#173-page-entry), [23.2](#232-for-the-framework)).
- **Closed raw-text elements.** An invariant over all output checks that every `<script>` and `<style>` is closed exactly once and that no `<script>` holds `<!--`, so compiler-written scripts are held to the rule `SS2006` holds author text to ([23.2](#232-for-the-framework)).
- **`<style>` and `<script>` children.** They are written without escaping, and text that could end the element early (`</style`, `</script`, `<!--` in a script) is `SS2006` ([7.4](#74-children-and-escaping), [20](#20-diagnostics)).
- **Split CSS order.** With `css: "split"`, a page links its layout chain's stylesheet first, then its components' stylesheets, and a file the layout chain holds is left out of the component stylesheets on that page ([15.1](#151-css)).
- **Public files that clash.** A public file with the output path of a file the build writes is `SS2005`, not a silent replacement ([15.2](#152-assets), [20](#20-diagnostics)).
- **Links without a trailing slash.** `/about` matches the page `/about/` in the link check and in the `urls: "file"` rewrite ([6.6](#66-links-and-redirects)).
- **Media `src` and URL attribute names.** `data:image/` and `blob:` pass on `src` of `img`, `video`, `audio`, `source` and `track`. `xlink:href` is a URL attribute. URL attribute names are matched in any case and written in lower case ([21](#21-security)).
- **`hidden`.** It is an HTML boolean that also takes the word `until-found` ([7.3](#73-attribute-values)). Until 0.6.0 that word rendered as `hidden`; changed on 2026-12-29, because the browser's search then never finds the text, and nothing said so.
- **`csp`, `budgets` and `load` before their milestones.** Only their defaults are accepted until the milestone that builds each one fixes its shape ([5.3](#53-statoconfigts), [26](#26-milestones)).
- **Route edge cases.** An empty catch-all value is refused. Only the top-level `404.tsx` is the not-found page; a nested one is an ordinary page. `404.html` is not in the `routes` of a non-HTML route, which may have params since 0.5.0 ([6.1](#61-files-to-routes), [6.2](#62-page-modules), [6.5](#65-non-html-routes)).
- **Character references.** A string that becomes a JavaScript value decodes numeric references and the XHTML table of 253 names, as TypeScript's JSX does; constant HTML text keeps them as written ([7.4](#74-children-and-escaping)).
- **Before their milestones.** A custom element and the type of `use` arrive with the milestones that build them; until then a custom element is a type error and `use` is typed `unknown` ([26](#26-milestones)).
- **Refusal by position.** From M1 a construct the milestone does not compile is refused by position (since M15 as `SS1900`, before it as a plain error with no code): state, derived constants and client functions are used only in the allowed positions of [section 26](#26-milestones), which also lists what M1 refuses by name.
- **Sections 9 and 8.11 across M1 and M3.** M1 builds handlers, delegation, non-bubbling events, the `Capture` suffix and the flush when a handler returns. M3 builds already-fired events, passive listeners and the other runs of 8.11 ([26](#26-milestones)).
- **One delegated listener.** Two fixed elements that handle the same event share one listener on the root, and the chunk of section 4 is drawn that way: 260 bytes against 291 for two direct listeners ([4](#4-at-a-glance), [9.2](#92-what-the-compiler-does-for-you)).
- **Named and nested handlers.** A handler that names a client function gets a direct listener, and from Milestone 15 so does one that names an import, a module-scope function or a module-scope `const`. Elements that handle the same event and nest in the JSX all get direct listeners. An inline arrow with an expression body or a simple block is spliced into the listener ([9.1](#91-handlers), [9.2](#92-what-the-compiler-does-for-you)).
- **Shape of a live component.** Declared at the top level of its module, with one `return` that holds its handlers and bindings ([7.1](#71-components)).
- **What makes a component live.** Declaring `$state`, calling `$effect` or `$client`, or an `on*` handler on a host element; from Milestone 5 a `$resource` too, as a rune that produces client code. `$derived` or `$ref` alone does not, and a ref no client code reads compiles to nothing ([7.1](#71-components)).
- **`SS1002` and `SS1003` by type.** `SS1002` is a build-time value whose static type has a `then` property; `SS1003` is a capture whose type holds `Html` ([7.1](#71-components), [20](#20-diagnostics)).
- **Literal initialisers.** A number, string, boolean, `null`, or an array or object literal of those is inlined and not captured ([8.2](#82-state)).
- **The `Object.is` check.** Emitted only where an effect could observe the difference ([8.2](#82-state)).
- **Derived constants in the browser.** Recomputed at each read: inlined when read once in a binding, otherwise a function. Object patterns of plain names and array patterns with no rest element are supported ([8.3](#83-derived-constants)).
- **Binding statements.** One statement per attribute kind, element and type shape, with the forms of `class`, `style` and text that are refused ([8.4](#84-bindings), [8.6](#86-text-bindings)).
- **Capture order and chains.** Slots follow the source order of the first read. A state initialiser that is not a literal is one capture. A chain stops before a call and is evaluated with `?.` ([8.8](#88-captures)).
- **Capture types and values.** The accepted static types, to any depth since 2026-12-28 and to three levels before, and the values `SS2020` refuses: `NaN`, the infinities, `-0` and `undefined` outside an object property ([8.8](#88-captures)).
- **Captures before M4.** Every instance capture goes to `data-p` ([8.8](#88-captures)).
- **The loop index.** `data-i` is written on every looped element whose client code reads the index, so the panels of 11.3 carry it, and the index is never taken from a position. A name of an outer loop is refused ([8.8](#88-captures), [11.3](#113-tabs-loops-markers-and-delegation)).
- **Reach of `SS1132`.** Direct initialisers in the component body and a destructuring of `process.env` only ([8.8](#88-captures)).
- **Lookups that may match zero or several.** `querySelectorAll`, with each statement run per match ([8.8](#88-captures), [16.4](#164-client-variant)).
- **Flush order.** Bindings in document order; a state assignment in a binding or a derived initialiser is `SS1101` ([8.11](#811-flush-timing)).
- **Module scope in the client variant.** Only what client code reaches is kept; an initialiser only the build can run is `SS1134`; an imported site module is bundled as written; names that start with `$` are reserved in a module with a live component ([16.4](#164-client-variant)).
- **The ownership check.** On unless the component's JSX holds host elements only and its props hold no `Html` ([16.4](#164-client-variant)).
- **Ids and markers.** The root has no marker. A colliding pair takes a fifth letter; a pair still equal is a build error ([16.5](#165-component-ids-and-markers)).
- **The eager entry.** With eager components only, the `try` sits in the loop and there is no attach helper (`A` in 17.3): 181 bytes against 199 ([17.3](#173-page-entry)).
- **A pattern on `$state`.** `let { a, b } = $state(...)` is `SS1100`; a state variable is one name ([8.2](#82-state)).
- **`SS1104` and derived constants.** A top-level statement that reads a derived constant is `SS1104`, like one that reads state ([8.3](#83-derived-constants), [20](#20-diagnostics)).
- **Reserved `$` names.** The refusal of a `$`-prefixed declaration in a module with a live component has its own text, because no milestone lifts it ([26](#26-milestones)).
- **Module-scope JSX read by client code.** Left to M3; until then the client build fails with esbuild's own error ([26](#26-milestones)).
- **`aria-*` without a reflecting property.** Its binding writes `"true"` and `"false"` and removes the attribute only for `null` and `undefined`, as the table of 7.3 says ([8.4](#84-bindings)).
- **The ownership test.** It is `closest("[data-c=<id>]") === root`, the nearest root of the same component, so elements passed as children into another live component still belong to the instance that rendered them ([16.4](#164-client-variant)).
- **`srcdoc` and `object data`.** `srcdoc` bound to state is refused, because it is HTML from a string. `data` on `<object>` is a URL attribute ([21](#21-security)).
- **Exports of a module with a live component.** The client variant keeps an exported module-scope declaration only when it is inert: no import and no call evaluated at module load in its reach. Re-exports are left out of the module and followed to where they lead ([16.4](#164-client-variant)).
- **Stylesheets reached through client code.** A stylesheet imported by a module that only client code imports is still recorded by the server build, so the page that renders the component links it ([15.1](#151-css), [16.3](#163-server-variant)).
- **When the client build runs.** After render, with one entry per live component some page rendered ([17.1](#171-steps)).
- **Runes and handlers outside a component.** `$state` or `$derived` called inside no component function is `SS1100`; an `on*` handler on a host element inside no component function is refused ([8.2](#82-state), [26](#26-milestones)).
- **What a size measures.** A component's size is its entry file plus every chunk it imports statically; an entry's size is the text inside its `<script>` element ([25.1](#251-framework-ceilings)).
- **Where the text wrapper is refused.** A text binding that needs the `<span>` wrapper inside `<svg>` or `<math>`, or as a child of `<option>`, `<textarea>` or `<title>`, is refused, because the HTML parser would not keep the span ([8.6](#86-text-bindings)).
- **Bare names of Node built-ins.** `events`, `buffer` and the like are resolved as packages first; `SS1134` is for a `node:` specifier and for a bare built-in name no installed package satisfies ([8.8](#88-captures)).
- **`this` in a kept handler.** A kept `function` expression handler is called with its element as `this`, direct or delegated ([9.1](#91-handlers)).
- **`stato dev` defaults.** Port 5173 on `localhost`; the `Host` header is always checked ([5.4](#54-cli)).
- **Dev ids.** `Counter_uhwz`, with markers `Counter_uhwz.1`, so two components of one name never match each other's markers ([16.5](#165-component-ids-and-markers)).
- **When a component has changed.** When the code of its chunks has, not its source map or file name ([18.3](#183-hot-reload)).
- **What dev compiles and leaves out.** Every live component; not the whole-site checks ([18.1](#181-architecture)).
- **Freezing state.** Deeply, at initialisation and at the end of each run ([8.2](#82-state)).
- **Reload from the root layout.** Only for its `<html>` or `<body>` tag or its `<head>` element ([18.3](#183-hot-reload)).
- **The dev server's own paths.** Under `base` and `assetsDir`, `/_stato/` by default ([18.1](#181-architecture)).
- **Other forms of a page's URL in dev.** Redirected to its own URL ([18.1](#181-architecture)).
- **What the watcher ignores.** `node_modules`, `outDir` and names that start with a dot, except `.env` files ([18.1](#181-architecture)).
- **A component inside another's root.** Swapping it restores the enclosing root too, when that one rendered elements inside it ([18.3](#183-hot-reload)).
- **Author scripts in dev.** A new or changed one reloads the page, and so does a part of the page the client can no longer match ([18.3](#183-hot-reload)).
- **`?nojs` and `?explain`.** `?nojs` forbids every script; `?explain` measures bytes as a build does ([18.5](#185-dev-conveniences)).
- **Dev checks.** Warnings, in the console and in a panel that does not cover the page ([18.4](#184-dev-checks)).
- **Utility CSS frameworks.** Through `esbuildPlugins` only, in a build and in dev; the CSS build runs again on every module edit, and `css` is sent when its output changed ([15.1](#151-css), [18.3](#183-hot-reload)).
- **Files a plugin scans.** On a site with `esbuildPlugins`, an edit to a watched file no build reads rebuilds the CSS before the page reloads ([15.1](#151-css), [18.3](#183-hot-reload)).
- **Imports on a site with plugins.** Each import is offered to the plugins' own `onResolve` callbacks, and one that no plugin claims is found on disk, so the targets of [25.3](#253-speed-targets) hold with plugins too. A callback may therefore run more than once for one import.
- **Assets of a package.** An import with the ending of an asset goes through both builds, wherever the file is (decided 2026-12-28). The server build left it to Node, which cannot load one ([15.2](#152-assets)).
- **Packages of a library.** Found from the file that imports them, as Node does, and from the site only where nothing is installed for that file (decided 2026-12-29). With pnpm no site could use a library of its workspace that has a dependency of its own ([16.1](#161-shape)).
- **Modules a plugin writes.** They are part of the module graph the compiler follows (decided 2026-12-28 for the port of a component library, whose examples are reached through one). Before, a component that only such a module imports was refused as soon as a prop of it held a handler or state, though `stato check` accepted it ([16.1](#161-shape)). One with JSX or runes is compiled, because an `.mdx` file otherwise stopped with "React is not defined".
- **Render workers.** The number grows with the work; `workers` in the config sets the most ([5.3](#53-statoconfigts), [17.1](#171-steps)).
- **Errors in dev.** Pages come from the last good build, under the overlay ([18.3](#183-hot-reload)).
- **Syntax errors.** TypeScript's message, at its place in the source, in a build and in dev; the parser's recovered tree is never compiled ([20](#20-diagnostics)).
- **`SS4002`.** Built in M3 with `$effect`, by the rule that each code is built with its feature ([26](#26-milestones)).
- **Form of `$effect` and `$client`.** An expression statement at the top level of a component body, given an inline function. The function of `$effect` is not `async` and not a generator ([8.10](#810-effect), [10.1](#101-client)).
- **Form and placement of refs.** A `const` at the top level of a component body, named by `ref` on a host element of the same component, the root included. A `$ref` on two elements is `SS1110`, like one in a loop; one whose element the build did not render is `null`, and its type stays `T` ([8.5](#85-refs)).
- **Where a ref may be read.** Only in client code. A read in a binding or in the initialiser of a derived constant is `SS1111`, because both also run at build time ([8.5](#85-refs)).
- **Form of the `Object.is` check.** Emitted for an assignment to state that some effect reads, directly or through derived constants and client functions. The rule wins over a byte ceiling: a chunk that misses its ceiling because of it is measured, and the ceiling is proposed for correction ([8.2](#82-state)).
- **Nested functions flush.** A nested function in client code that can assign state flushes each time it returns, a synchronous callback included. An `async` function flushes before each `await` and when it settles ([8.11](#811-flush-timing)).
- **Client functions as values.** One wrapper per function that can assign state, the same object at every use, so `removeEventListener` finds it ([8.11](#811-flush-timing)).
- **Runs during attach.** They flush bindings and run no effect; effects first run at step 7, once each ([8.11](#811-flush-timing), [10.2](#102-attach-order)).
- **An effect that throws.** It ends that flush, the effects after it in the pass do not run, and the next flush is not turned away, and handles the bits that were set before the throw ([8.10](#810-effect)).
- **Effect loops in dev.** The hundredth consecutive pass of one flush reports `SS4002` and ends that flush, so the tab does not hang before the warning can be read ([8.10](#810-effect), [18.4](#184-dev-checks)).
- **Cleanups.** An effect's cleanup runs before its next run and, in dev and in a mount, when the instance is replaced or removed. A `$client` body has none: returning a value from it is `SS1150`, and in dev the dev client records what an instance sets up and undoes it when hot reload replaces the instance (owner, 2026-12-22: the author does not write for hot reload) ([8.10](#810-effect), [10.1](#101-client), [18.3](#183-hot-reload)).
- **Edges of the record in dev.** The wrappers stay for the life of the page and pass through for code that is no instance's. Which instance owns a shared listener, module state, a listener of the page's own and what a replaced instance does later is listed in the section ([18.3](#183-hot-reload)).
- **Events that already fired.** The handler is called once, right after its listener is registered, with a new `Event`; nothing is dispatched ([9.2](#92-what-the-compiler-does-for-you)).
- **Passive listeners.** The rule looks into a client function the handler names, and a delegated listener is passive only when every handler in it is ([9.2](#92-what-the-compiler-does-for-you)).
- **Module-scope JSX in client code.** From M3 it is `SS1134`: the browser could build it only from an HTML string ([8.8](#88-captures), [16.4](#164-client-variant)).
- **Lazy roots in dev.** Imported and attached on their trigger, as in a build. A root that has not attached yet is left alone when an edit is applied ([18.3](#183-hot-reload)).
- **Branch forms.** `&&` and the ternary, with chains to any depth, and `null`, `undefined` or `false` as a side. Any other expression that holds JSX is refused ([8.7](#87-conditional-rendering)).
- **Branch positions.** Anywhere a marked element may sit, `.map()` callbacks and the children of a component included, with one independent copy per place the build rendered. Refused inside `<svg>` and `<math>`, and as a child of `<textarea>` or `<title>` ([8.7](#87-conditional-rendering)).
- **Markers of a branch.** Its element carries `data-r` in the document and in the template alike, and its `<template>` carries the same marker as `data-t` ([7.5](#75-reserved-attributes), [8.7](#87-conditional-rendering)).
- **When a branch's initial case is known.** When its condition is constant at build time; any other condition looks in the document first ([8.7](#87-conditional-rendering)).
- **Checking both sides of a branch.** Both are rendered at build time, so `SS1120` is found whichever is active ([8.7](#87-conditional-rendering), [16.3](#163-server-variant)).
- **A branch that moves in.** Every binding inside it runs, whatever state changed ([8.7](#87-conditional-rendering)).
- **The value of `data-l`.** `visible`, `idle`, `interact`, or `media:` and the query, which the page entry reads from the attribute ([7.5](#75-reserved-attributes)).
- **`load` values and tags.** An unknown value is a build error at render with no `SS` code. The compiler must be able to find the component `load` is written on; a host element without `use` is `SS1210` ([10.3](#103-load-strategies)).
- **Eager and lazy use of one component.** One static import; the lazy roots still wait for their trigger ([10.3](#103-load-strategies), [17.3](#173-page-entry)).
- **The `load` option.** `visibleMargin` has the syntax of `rootMargin`, each length in `px` or `%` as browsers require, and `idleTimeout` is a whole number of milliseconds of at least 0 ([5.3](#53-statoconfigts)).
- **Build-time content in a side that is not shown.** It is evaluated; the build error names the branch ([8.7](#87-conditional-rendering)).
- **Events that already fired, at the edges.** An `<img>` with no `src` gets `onError`; a queued event can give a second call; a handler that throws ends the attach ([9.2](#92-what-the-compiler-does-for-you)).
- **The passive option is always written** for `scroll`, `wheel`, `touchstart` and `touchmove`, and an assignment to `returnValue` counts as cancelling ([9.2](#92-what-the-compiler-does-for-you)).
- **A handler may type its event itself.** `onSubmit={(e: SubmitEvent) => …}` passes `stato check`: the handler type compares its parameter both ways. A type narrower than the event's own names `currentTarget` too ([7.2](#72-attribute-names), [9.1](#91-handlers)).
- **The import of a behaviour.** With or without the `.ts` ending; the first needs `allowImportingTsExtensions` under `stato check` ([14](#14-behaviours-the-escape-hatch)).
- **A control on an `interact` root.** It stays visible before the root attaches, since it is what receives the first focus ([22](#22-accessibility-and-no-javascript-behaviour)).
- **A behaviour file under `src/pages/`.** A `.client.ts` file is never a route ([6.1](#61-files-to-routes)).
- **Lazy chunks in the report.** `chunks` lists a page's eager chunks and then its lazy ones; the script bytes count only what an eager root loads ([17.7](#177-report)).
- **`load={undefined}`.** It is the default, eager ([10.3](#103-load-strategies)).
- **Ids, props and imports of a behaviour.** Its id uses the export name `default`, its `data-p` is the JSON of the props given to `.with`, only its default export is a reference, and its stylesheets are linked like those of a client-only import ([14](#14-behaviours-the-escape-hatch), [16.5](#165-component-ids-and-markers)).
- **Typing `.with`.** The package's global types add a `with` method to function types, so a behaviour stays a plain function ([14](#14-behaviours-the-escape-hatch)).
- **Wrong uses of `use`.** On a component it is refused; a value that is not a behaviour reference is a build error at render ([14](#14-behaviours-the-escape-hatch)).
- **`stato explain`.** It takes a name or `<file>#<name>`, does not render, and prints the component, its markers and captures, its server module as emitted, before esbuild, and its client module ([5.4](#54-cli)).
- **Tags held in a variable.** A tag whose static type is a union of host element names is that host element, for every rule. The type decides, not the declaration ([7.1](#71-components)).
- **`SS1013`.** A tag in a variable whose type is not a union of host element names, or whose members a rule treats differently. A value outside the type at render is a build error with no `SS` code ([7.1](#71-components), [20](#20-diagnostics)).
- **A root chosen in the build.** A live component may return one of several elements, components or providers, or nothing, by a condition the build knows. Each is a form with an id and an attach function of its own, so a page loads only what it uses and a use in which nothing is live ships nothing. A condition that follows state is refused ([7.1](#a-root-chosen-in-the-build)).
- **An only child is its value.** `<Value>{x}</Value>` gives the component `x`, as `children={x}` does, and literal text alone is a string. In 0.4.0 it was always markup, so a function arrived as its source and `typeof children === "string"` was never true. The markup of pages does not change, except where a component tests its `children`, which was always true before ([7.4](#74-children-and-escaping)).
- **A component as the value of a tag.** `as: Tag = Button` compiles in a live component too: each component or element name that the site gives is a form. The compiler reads the values from the source of the whole site, not from the type, because a type such as `(props: any) => JSX.Element` names no component. A value it did not see is a build error at render ([7.1](#a-tag-given-by-the-user-of-a-component)).
- **State in a tag.** The tag's value is a build-time value, because the browser cannot rename an element ([7.1](#71-components)).
- **`key`.** Removed from the output on every tag and required only on a projected or client-list row ([7.3](#73-attribute-values)).
- **`value` on `<select>` and `<textarea>`.** Written as a selected option and as text at build time ([7.3](#73-attribute-values)).
- **What a projection may start from.** A build-time or module-scope array by name or property chain, or a derived constant that is itself a chain ([11.1](#111-projections)).
- **Where a projection may sit.** Under host elements and branches with one copy ([11.1](#111-projections), [section 26](#26-milestones)).
- **The order of the island.** Source order, with the place of each row beside it: a stable sort needs it ([11.1](#111-projections)).
- **The index of a projected row.** Its position in the page as built ([11.1](#111-projections)).
- **Equal values in a projected array.** `SS2040`, like equal keys ([11.1](#111-projections)).
- **Focus in a moved row.** Lost for a projection in M4; `reconcile` in M5 settles it for every list ([11.1](#111-projections)).
- **One computation per flush.** For projections only; every other derived constant is still computed where it is read ([8.11](#811-flush-timing)).
- **When there is an island.** Over 2048 bytes in one instance, or always with a projection; never in a root that cannot hold a `<script>` ([8.8](#88-captures)).
- **Fields of a projected array.** Those the callbacks read; the whole item when a use cannot be followed ([8.8](#88-captures)).
- **What `SS3020` counts.** The JSON of the instance captures, over 10240 bytes, without the places of rows: a list of 2000 rows would pass it with no field read ([8.8](#88-captures)).
- **When a control is read.** Before the listeners and the `$client` bodies, so that nothing can overwrite what a visitor typed first, and again at `pageshow`: measured on 2026-12-22, Chromium restores a page's values just before `pageshow`, Firefox and WebKit before the script ([8.9](#89-form-controls)).
- **Which control is read.** The first with one copy whose binding is the state alone; every other control is written from the state ([8.9](#89-form-controls), [10.2](#102-attach-order)).
- **The types of `SS1142`.** All strings or all numbers for `value`, a boolean for `checked`, nothing else ([8.9](#89-form-controls)).
- **Types of handlers.** Taken from the event's name and the element, and an unknown name is a type error, not a diagnostic, so an event the DOM library does not know yet can be declared ([7.2](#72-attribute-names)).
- **What a client list is.** A `.map()` whose source starts at state or a resource value, through property reads, the four chain methods and `$derived` constants, in the positions of a projection. From Milestone 15 a `$derived` that computes an array from state in any way is a source too ([11.2](#112-client-lists)).
- **Where the row template sits.** Inside the list's parent, after the last row, where it also marks the place of the rows among static siblings ([11.2](#112-client-lists)).
- **What the fill function sets.** Every expression of a row, and it runs on every row at each pass in which the source changed, so a row that keeps its key shows its item's new values ([11.2](#112-client-lists)).
- **Focus in a row that moves.** The row that holds the focus is never moved; the rows around it are. Projections keep the rule of [11.1](#111-projections) ([11.2](#112-client-lists)).
- **Equal keys at run time.** Each item still gets a row, and the dev server warns ([11.2](#112-client-lists), [18.4](#184-dev-checks)).
- **Handlers in a row.** Delegated on the root, the item found by its key; a handler that must be direct is refused ([11.2](#112-client-lists)).
- **The codes of a row, before the decisions of 2026-12-28 below.** `SS1310` for JSX, `any` or `unknown` as a child, JSX outside a branch, and `await`; `SS1311` for a component that calls `$client`; `SS1312` for any `.map()` that holds JSX ([11.2](#112-client-lists)).
- **Static components in a row.** Inlined from Milestone 6; refused by position in Milestone 5 ([26](#26-milestones)).
- **State and work in a row.** Allowed after Milestone 6, by the owner's decisions of 2026-12-23: a component in a row keeps its own state by key, and may use effects, resources, live contexts and stores. The component that owns the list starts and stops them, so `reconcile` keeps its size and a list whose rows use none of these pays nothing ([11.2](#112-client-lists)).
- **A component as the row.** Allowed after Milestone 6, by the owner's decision of 2026-12-23, in client lists and in projections, when it returns one host element ([11.1](#111-projections), [11.2](#112-client-lists)).
- **`class={{ name }}` and `style={{ width }}`.** The short form of an object entry is compiled like the long one, by the owner's decisions of 2026-12-23 ([8.4](#84-bindings)).
- **A branch in a row.** Its template stays in the row, and holds the element while the side is not shown ([8.7](#87-conditional-rendering)).
- **URLs set in the browser.** Through `safeUrl` with `setAttribute`, and written the same way at build, with no `base` and no rewrite ([21](#21-security)).
- **A colon in the first path segment.** `safeUrl` reads it as a scheme, which keeps the helper under its ceiling ([21](#21-security)).
- **The form of `$resource`.** A top-level `const`, an inline fetcher, literal options, and four members that are the only way to read it ([12.4](#124-resource)).
- **`when: "manual"`.** Only `refresh()` starts a request, also when state the fetcher reads changes ([12.4](#124-resource)).
- **When a resource refreshes by itself.** With the effects at attach, then at the end of a flush that changed state its fetcher reads ([12.4](#124-resource)).
- **One listener for the rows of a list, and moving its parent.** The delegated handlers of a component in a row are heard once, on the parent of the list, and an emptied parent is put back in its place before the first rows go in. Chosen by the second round of Milestone 8B on 2026-12-24, for which the owner had opened the rules to change ([11.2](#112-client-lists)).
- **The ceilings of `reconcile` and `text`.** 1400 and 120 bytes. The owner raised the first from 1200 on 2026-12-24, for the 1394 bytes, now 1399, of the second round of Milestone 8B; the second was chosen by that milestone and confirmed by the owner on 2026-12-27. Milestone 5 had proposed 450, for a helper of 440 that wrote and moved every row. It now remembers its rows, passes on what changed, and finds the longest run in order, which alone is about 380 bytes. Leaving that out would move many rows in the orders that are not a swap or a single move ([25.1](#251-framework-ceilings)).
- **A binding on `<script>`.** Refused in client code, like `srcdoc`: the default policy of [17.6](#176-content-security-policy) would block what it loads, but a site may turn that policy off ([21](#21-security)).
- **Named elements.** A `name` or `id` from untrusted data on a form control, or on an `<img>`, `<form>`, `<iframe>`, `<embed>` or `<object>`, can shadow a DOM property that client code reads. It is recorded as the author's care and not checked; a refusal would also stop `name={"qty-" + item.id}` ([21](#21-security)).
- **The value of `refresh()`.** None: the call cannot be awaited ([12.4](#124-resource)).
- **A resource under the state rules.** It makes its component live, `refresh()` counts as an assignment of `loading`, and its members follow the unchanged-value rule ([12.4](#124-resource)).
- **Controls and URLs in a row.** A control is written by the fill only; a URL is written as a string and only when it differs ([11.2](#112-client-lists)).
- **An empty source.** `?.map` over `null` or `undefined` is an empty list ([11.2](#112-client-lists)).
- **The size of a helper.** That of its module bundled alone and minified; the inline cost of a resource is a component with one less the same component with three state variables ([25.1](#251-framework-ceilings)).

The answers below were chosen by Milestone 6 with the owner away. Each is a proposal until the owner merges its pull request, and `docs/milestones/m6-shared-state.md` gives the other option of each.

- **No `Live` annotation.** By the owner's decision of 2026-12-23 the compiler finds which props follow state, from what the parents pass, and the type `Live<T>` and `SS1140` are gone. A prop is live for the whole site or not at all, rather than compiled once for each kind of use, so a component keeps one id and one chunk ([8.12](#812-live-props)).
- **What a push holds.** Every live prop of the child, in the order of their names ([8.12](#812-live-props)).
- **When a child compares.** Only where it can be observed, since comparing costs `Badge` a third of its ceiling ([8.12](#812-live-props)).
- **An instance with no script.** Bindings and branches on live props alone, all given build-time values ([8.12](#812-live-props)).
- **The order of the build's render.** From the top down, so that a provider reaches children written outside it, and a layout reaches its page ([13.1](#131-build-time-context)).
- **The provider a consumer finds.** The nearest root that provides, as `closest` finds it ([13.2](#132-live-context)).
- **When other readers flush.** After the component that assigned, in the order they attached; at once for an assignment outside a component ([13.3](#133-stores)).
- **The stored form.** The JSON of `[version, fields]`, and only known fields are taken ([13.3](#133-stores)).
- **Back/forward cache and stores.** A persisted store reads its key again on `pageshow` ([13.3](#133-stores)).
- **Where the `reflect` script stands.** On pages that use the store, before the stylesheets ([6.3](#63-layouts), [13.3](#133-stores)).
- **Controls on shared values.** Written, never read back ([13.3](#133-stores)).
- **Source maps for build-time code.** Stack traces of code that runs in a build or in dev name the author's file and line, always on and never written to `outDir`; built in M7 ([16.7](#167-source-maps)).
- **Static components in a row.** Compiled to a fill function of their own ([11.2](#112-client-lists)).
- **The size of `Stepper` and `Badge`.** Their entry file alone ([25.1](#251-framework-ceilings)).

The answers below were chosen by Milestone 7 with the owner away. Each is a proposal until the owner merges its pull request, and `docs/milestones/m7-policy-and-packages.md` gives the other option of each.

- **Removing a directive.** `false`; directives a `<meta>` cannot carry go to the manifest only; `'unsafe-inline'` is refused for scripts ([17.6](#176-content-security-policy)).
- **The dev policy.** The site's own, with inline scripts and styles allowed ([17.6](#176-content-security-policy)).
- **Redirects.** Where a stub is written, what is an error and what is a broken link, and no stubs with `--emit redirects` ([6.6](#66-links-and-redirects), [19.3](#193-the-deploy-manifest)).
- **What the manifest lists.** Every file but itself and those of `--emit` ([19.3](#193-the-deploy-manifest)).
- **The inline script.** In the head, started when the document is interactive, with stylesheet links relative to the page ([17.5](#175-inline-scripts-mode)).
- **Speculation rules.** The one script the compiler adds to a static page, and only when asked ([5.3](#53-statoconfigts)).
- **Budgets.** One report for each budget and page file; dev reports them in `?explain` ([25.2](#252-site-budgets)).
- **Whose packages.** What a source package imports is found from the file that imports it, then from the site ([16.1](#161-shape)).
- **When maps of build-time code are made.** When an error needs them ([16.7](#167-source-maps)).

The answers below were chosen by Milestone 8 with the owner away. Each is a proposal until the owner merges its pull request, and `docs/milestones/m8-tests-and-docs.md` gives the other option of each.

- **What `render` returns.** The bytes of a build, names of live components, and captures by instance ([23.1](#231-for-sites)).
- **What `attach` runs.** The client function of a build, on a DOM the test provides, and nothing of the page entry ([23.1](#231-for-sites)).
- **What the hook compiles.** Every TypeScript module of the site, with the config of the folder the tests run in ([23.1](#231-for-sites)).
- **What a command refuses.** A flag or a name it has no use for; and `--help` and `--version` exist ([5.4](#54-cli)).
- **Constructs with no `SS` code.** Their error says that they are not supported, and names no milestone ([26](#26-milestones)).

The answers below were chosen by Milestone 9 with the owner away. Each is a proposal until the owner merges its pull request, and `docs/milestones/m9-fast-edits.md` gives the other option of each.

- **What Milestone 9 is.** The target for edits of 25.3, the only one of that section not met ([26](#26-milestones)).
- **When the importers of an edited module are compiled again.** When they could see the edit, decided from syntax alone, and in doubt always ([18.1](#181-architecture)).
- **Spread attributes on a host element.** An object of the build, where a later name wins as in an object literal. `children` in it are the element's when it has none of its own. A name the element could not be given by hand is a build error at the spread, not dropped ([7.3](#73-attribute-values)).
- **When CSS is built in dev.** Beside the server build, except on a site where a plugin loads a file in the server build or acts at its start or end ([18.1](#181-architecture)).
- **What the target covers.** The edits the bench has always timed. One that changes a prop is timed and printed, and held to nothing ([25.3](#253-speed-targets)).

The answers below were chosen when Milestones 10 to 13 were written (2026-12-26). That the first release waits for litetile is the owner's decision; each of the others is a proposal until the owner merges the pull request that adds it.

- **What comes before the first release.** StatoSphere can replace React in what litetile renders, the canvas of its editor included ([26](#26-milestones)).
- **A library is built, not compiled by its user.** A publisher renders with no compiler running. A source package stays the way to share components between sites ([17.8](#178-libraries)).
- **The manifest is an argument.** `renderPage` and `mount` read no file, so the same call works in Node and in a bundled browser program ([17.9](#179-rendering-a-page-on-demand)).
- **No policy unless asked.** A page of `renderPage` has a `<meta>` policy only when the caller gives directives, unlike a page of `stato build` ([17.9](#179-rendering-a-page-on-demand)).
- **An editor renders in the browser.** Rendering each edit on a server would add a round trip to every key press, and keeping React copies of the components would mean two sources for one markup ([17.10](#1710-mounting-in-an-editor)).
- **A mount is patched like dev.** The rules of hot reload for differences and for removing an instance serve the editor too, rather than a second set ([17.10](#1710-mounting-in-an-editor)).
- **Holes, not foreign components.** The editor's framework gets an element to fill. StatoSphere renders no component of another framework ([17.10](#1710-mounting-in-an-editor)).

The answers below were chosen by Milestone 10 with the owner away. Each is a proposal until the owner merges its pull request, and `docs/milestones/m10-libraries.md` gives the other option of each.

- **Which options a library refuses.** Those about pages, and those that would do nothing ([17.8](#178-libraries)).
- **Which stylesheet a helper's JSX brings.** That of its module ([15.1](#151-css)).
- **Text that looks like a place of the build.** It stays text ([7.4](#74-children-and-escaping)).
- **What a parent owns when a helper may give components.** It asks the markup ([7.1](#71-components)).
- **A stylesheet no component brings.** An error with `css: "split"` ([17.8](#178-libraries)).
- **How files are named.** By their path inside `<assetsDir>`, and `assets` is the URL of that folder ([17.8](#178-libraries), [17.9](#179-rendering-a-page-on-demand)).
- **Addresses of imported assets.** Filled in at render, and in client code taken from the address of the script ([17.9](#179-rendering-a-page-on-demand)).
- **An error of `renderPage`.** File, line and column, and no code frame ([17.9](#179-rendering-a-page-on-demand)).
- **Components of another library.** An error, static ones too ([17.9](#179-rendering-a-page-on-demand)).
- **The report of a library.** Its live components with their sizes, and the budget `component` ([17.8](#178-libraries)).
- **What `stato build` prints.** The steps and a summary, and the report of each page with `--verbose` ([17.7](#177-report)).
- **What `--watch` does.** The whole build again ([17.8](#178-libraries)).
- **What `policy` holds.** Two lists of hashes, not the text of a policy ([17.9](#179-rendering-a-page-on-demand)).
- **Who writes `<head>`.** Any component of the page ([17.9](#179-rendering-a-page-on-demand)).
- **The default policy when assets have their own origin.** It allows that origin ([17.9](#179-rendering-a-page-on-demand)).
- **Where an entry and the assets may be.** An entry outside `outDir`, the assets in a folder of their own ([17.8](#178-libraries)).

The answers below were chosen by Milestone 11 with the owner away. Each is a proposal until the owner merges its pull request, and `docs/milestones/m11-mounting.md` gives the other option of each.

- **Holes under a real editor.** They work. In Puck 0.24.3, in its frame, a text edited in place keeps its caret, a drop zone takes blocks from its palette and from elsewhere on the page, and undo brings them back. Client chunks run in that frame. `npm run upstream -- puck` holds it ([17.10](#1710-mounting-in-an-editor)).
- **State across an update of a mount.** A live root whose HTML changed is reset, as in dev; every other one keeps its state, also when its block moves within its element. In the prototype that happens when the user changes a prop of that very block, and not when they edit the text, a prop or the blocks around it. A block dragged into another drop zone is mounted anew, because React makes a new element for it. Keeping the state there stays question 2 ([17.10](#1710-mounting-in-an-editor)).
- **When a mount is ready.** Its promise settles with the content in place, before the client chunks have arrived ([17.10](#1710-mounting-in-an-editor)).
- **A second mount on one element.** It takes the place of the first, because React runs an effect twice in development ([17.10](#1710-mounting-in-an-editor)).
- **Updates that overtake each other, and one after `dispose`.** Their promises resolve ([17.10](#1710-mounting-in-an-editor)).
- **A hole that moves.** It keeps its content, and its focus only where the browser has `moveBefore` ([17.10](#1710-mounting-in-an-editor)).
- **A hole with another name or tag.** Another hole ([17.10](#1710-mounting-in-an-editor)).
- **What cannot be mounted.** A whole document, and a component the manifest does not list ([17.10](#1710-mounting-in-an-editor)).
- **Diagnostics of a mount.** The error of `renderPage`; no warnings ([17.10](#1710-mounting-in-an-editor)).
- **Content that a script changed.** Written again, with the holes kept ([17.10](#1710-mounting-in-an-editor)).
- **`<noscript>` in a mount.** Text ([17.10](#1710-mounting-in-an-editor)).
- **A first call that fails.** The element keeps what it held ([17.10](#1710-mounting-in-an-editor)).
- **Where the chunks for a mount go.** Beside those of a page, under names of their own, so that a page never carries the code that removes ([17.10](#1710-mounting-in-an-editor)).

The answers below were chosen by Milestone 12 with the owner away. Each is a proposal until the owner merges its pull request, and `docs/milestones/m12-litetile.md` gives the other option of each.

- **`false` on an attribute that takes the word.** `draggable`, `contenteditable`, `spellcheck` and `writingsuggestions` are written `"true"` and `"false"`, like `aria-*`. Before, `draggable={false}` left the attribute out and `draggable={true}` wrote it empty, and HTML reads both as its default ([7.3](#73-attribute-values)).
- **Comparing the old and the new render of litetile.** From two checkouts, one before the switch and one after it. Milestone 12 first asked for a publisher that renders both ways, which would have kept every block twice in one tree ([26](#26-milestones)).

The answers below belong to Milestone 13. The first four are the owner's (2026-12-27). Each of the others was chosen with the owner away and is a proposal until the owner merges its pull request; `docs/milestones/m13-first-release.md` gives the other option of each.

- **TypeScript.** `^7.1.2`: the beta is left behind, and the range admits stable releases only ([26](#26-milestones)).
- **The name on npm.** `statosphere`, with no scope. Packages that come later are published as `@statosphere/<name>`.
- **`0.0.1`.** An early preview that holds the name on npm, marked deprecated.
- **The documentation site.** www.statosphere.dev, made in litetile, not with StatoSphere. Each diagnostic has a page there ([26](#26-milestones)).
- **The number of the first release.** `0.1.0`. "1.0" in this document names a scope, M0 to M6, and not a version ([26](#26-milestones)).
- **What a version may change before 1.0.** A minor version may change behaviour and output, a patch version only corrects. A diagnostic code keeps its meaning in both ([26](#26-milestones)).
- **Where the guides are.** On www.statosphere.dev, under `/docs`, and not in `docs/`: the owner's decision of 2026-12-27. The files they show are in `examples/guides/` ([26](#26-milestones)).
- **What a release waits for.** The whole gate, a page for each diagnostic, guides that show the code the tests build, and dated notes in `CHANGELOG.md` ([26](#26-milestones)). It does not wait for a page that is written and not published yet, if `docs/drafts.md` lists it: the pages of the site are published by hand, all at once. Until then the link of such a message leads to no page, which the release says. *Decided by the owner on 2026-12-29.*
- **The release.** A tag is published by trusted publishing, and no token is stored. CI installs the packed package on Linux and Windows on every push. It does not on macOS, the owner's decision of 2026-12-27: GitHub often had no macOS machine, which held up every pull request and the release of `0.1.0`. The package passed there each time the test ran, last on `0.1.0`.
- **The licence.** `LICENSE` names eDonec as the holder.

The owner gave the answers below on 2026-12-27.

- **How a site is started.** `npx create-stato-site`, with npm, pnpm, yarn or bun, questions, plain CSS or Tailwind CSS, tests or none, and four starters of growing complexity ([5.5](#55-starting-a-site)).
- **Its name on npm.** `create-stato-site`, with no scope, because `npx create-stato-site` and `npm create stato-site` need that name. Other packages keep the scope `@statosphere`.
- **Its version.** By the owner's decision of 2026-12-27, that of `statosphere`, published from the same tag, so that a site starts with the version its starter was tested with. A version and a tag of its own was the other option.
- **The DOM of its tests.** By the same decision, `jsdom`. In `happy-dom` 21.0.4 `textContent = 0` gives an empty text and `ariaPressed` sets no attribute, so correct components fail their tests.
- **Handlers given to a component.** By the owner's decision of 2026-12-27 a component takes handlers and `SS1201` is retired. The parent leaves them on the child's root as a property, which costs no helper, no bit and nothing in the HTML, and the child reads them at each call, so a handler is never out of date ([9.1](#91-handlers)).
- **Live props in a rest and in a spread.** By the same decision `{...rest}` and `{...props}` follow state. The parents say which names are live, so each becomes a binding of its own and the browser still never reads an object of attributes ([8.12](#812-live-props)).
- **Budgets warn.** By the same decision `SS2060` is a warning, and a site accepts a size by raising its budget ([25.2](#252-site-budgets)).
- **The text wrapper stays.** By the owner's decision of 2026-12-27 mixed text keeps its `<span>`, with no option for comment anchors: they work only on hosts that keep comments, which breaks principle 1. An author who needs exact markup writes the element ([8.6](#86-text-bindings)).
- **No replay for `load="interact"`.** By the same decision the event that triggered the import is never replayed, because a replay can activate a link, a form or a checkbox twice ([10.3](#103-load-strategies)).
- **Stylesheets are not merged.** By the same decision `css: "split"` stays the default and small files are not merged, because a merged file ships CSS that a page does not use. A site that wants fewer requests sets `css: "site"` ([15.1](#151-css)).
- **Languages.** By the same decision routing does not know about languages. The `[locale]` folder is the pattern, and alternate links are written in `<Head>` ([6.7](#67-languages)).
- **The reserved names are fixed.** By the same decision the prefix of `data-c`, `data-r` and the others cannot be configured. `SS1012` reports a collision ([7.5](#75-reserved-attributes)).
- **Images stay out of the package.** By the same decision `statosphere` never resizes or converts images, which would need a third dependency. A separate optional package may do it later, with a specification of its own ([15.2](#152-assets)).
- **State across hot reload.** By the same decision state is kept when the names, types and initial values of the component's state variables are the same after the edit, and reset otherwise ([18.3](#183-hot-reload)). It exists in dev only. Built in Milestone 14.
- **A component as the root, and a live component in a branch.** By the same decision both are supported. Built in Milestone 14.

The owner left the rules of those two to the builder on 2026-12-27. The rows below are proposals, which stand until the owner merges their pull request.

- **Two instances on one root.** The inner component is not compiled away into the outer one, as 28.1 had supposed: it keeps its own attach function, which the outer one calls. Merging would need the source of both in one module, would share the 31 bits of state between them, and would ship the inner component twice when a page also uses it alone. So every component can be returned that can be used, with the few exceptions of [7.1](#a-component-as-the-root).
- **A hidden instance pauses its effects.** An instance in a branch starts when it is first shown. By the owner's decision of 2026-12-28 its effects stop when the branch hides it and run again when it is shown, so a timer does not go on in a dialog that is closed ([8.10](#810-effect)). Its state is kept, because the element of a branch is the same node each time and a control in it keeps its value ([8.7](#87-conditional-rendering)). The proposal had been to keep it running. A component pays for the pause only where it has effects and some use of it may be hidden.
- **A prop with no value yet.** What binds it waits, and nothing is rendered in its place. Rendering `undefined` would throw in `data.length`, and asking the author for a fallback would make every component aware of where it is used.
- **A first value that waits.** The owner asked on 2026-12-27 for a way around `SS1320`, which refused a `$state` whose first value reads such a prop. The browser computes it once, from the first values the parent passes. `SS1320` is retired.
- **An element of another component in a side.** By the same request it is allowed, whether or not the side is shown at build. The component that binds it looks into templates, with a helper of at most 150 bytes that only such components import ([25.1](#251-framework-ceilings)). The other way was to keep such a side in the document under `hidden`, which an author's `display` rule can defeat.
- **Behaviours in a branch** are lifted with components, by the same rules.
- **The entry of such a page** grows by up to 200 bytes, a ceiling chosen by Milestone 14 ([25.1](#251-framework-ceilings)). The other way was an import in each component that has a branch, which costs every page that uses the component.
- **What keeps state across an edit.** The text of the declarations and of the module's own types, not the resolved types, which would need the compiler to compare two versions of a program at each edit ([18.3](#183-hot-reload)).

The owner asked for Milestone 15 on 2026-12-28, after a trial of the programming language Blood, whose compiler carries its own documentation: "Combine both plans from both answers into one milestone file and build all of them". The first two rows are the owner's. The others were chosen by the builder and are proposals until the owner merges the pull request.

- **`stato look`** was added by the owner the same day, after a trial in which an agent spent about 16 of 34 minutes on tests of its own in three browsers. It reports and takes pictures. It did not click or type at first. Two trials then showed agents that ran it and still wrote a harness of their own, to click, to type, to start with stored data and to turn script off, so it also runs visits.
- **The documentation is in the package.** `stato guide` prints it with no network ([5.4](#54-cli)). It is written for this repository in short topics. The site keeps the longer guides: its page of runes alone is 29 KB, too much for a lookup.
- **What proves it.** Ten fresh agents build five different sites, two agents each, with no other help. The owner replaced one site for all ten on 2026-12-28, because different sites meet different faults ([26](#26-milestones)).
- **One code for a form that is not compiled.** `SS1900`, with a message and a fix of its own at each place. The other way was a code for each of about 125 forms, most of which exist only until a milestone builds them.
- **React.** `SS1020` names the rune for each hook. It refuses names and not packages, so that a site may still render a React component to a string at build time.
- **Unused components are errors in `stato check`**, and not warnings: a check that passes is taken to mean that the code is right. A build still ignores them.
- **`AGENTS.md` in a new site is three lines.** A table of rules would stay in the site when the version changes.
- **Names as handlers, and numbers as keys.** The owner decided on 2026-12-28 that a handler may be the name of an import or of a module-scope function, on an element and on a component ([9.1](#91-handlers)), and that a number is a key of an array ([8.8](#88-captures)). Four of the ten trial agents wrote each, and the fixes named code that compiles to the same.
- **Lists that a `$derived` computes.** It may compute the array in any way ([11.2](#112-client-lists)). All ten trial agents wrote it, and the way around the refusal compiled to the same.
- **An editor as a page of a site.** Client code may import `statosphere/mount` ([17.10](#1710-mounting-in-an-editor)). The refusal said that nothing of the package is in the browser, which is not true of `mount`.
- **A handler called by the build is an error.** It did nothing before, so a formatter given as `onFormat` left its text empty with no message ([9.1](#91-handlers)).
- **Non-HTML routes with params.** The owner asked for them on 2026-12-28, for the Markdown copy of each page, a registry of thousands of JSON files and pictures for link previews ([6.5](#65-non-html-routes)). They take the rules and the codes of a dynamic page, so there is one way to learn. The param is the whole name before the extension, because a param inside a name, such as `og-[slug].png.ts`, has no counterpart in a page. Bytes were allowed before. `.md` is served as `text/markdown`.
- **A handler in a value.** A value that reads a handler prop, as in `$derived(onPick ? value : own)`, is a value and is followed as one ([8.12](#812-live-props)). Only a prop whose name starts with `on` holds a handler ([9.1](#91-handlers)). In a field of a context the name decides nothing, `onPick` no more than `pick`; to be confirmed by the owner.
- **One computation of a `$derived` for a flush.** It was a function called at each read, so a month of 42 days with six bindings each computed its 42 days 252 times for a click ([8.3](#83-derived-constants)). The value is made at the first read and not at the start of the flush, because a binding in a closed branch may guard what it reads. Expressions with no call are left as they were: to keep them costs more bytes than it saves time. So was a value read exactly twice outside rows, which also keeps the output of most components as it was.
- **A kept value changed in place** is stated and not refused ([8.3](#83-derived-constants)). The build cannot tell every such change, since a function of another module can make it. Decided by the coordinator of the port on 2026-12-29, to be confirmed by the owner.
- **The short name `@/` in a new site.** `create-stato-site` writes `"paths": { "@/*": ["./src/*"] }` into `tsconfig.json` ([5.5](#55-starting-a-site)). Tools that copy components into a site, such as `init` of `@statosphere/ui-cli`, stop where it is missing. Decided by the coordinator of the port on 2026-12-29, to be confirmed by the owner.
- **The type of a state variable** is the declared one wherever it is read ([8.2](#82-state)). TypeScript narrows a `let` to the type of its first value, and this was taken over, so `title={!on && "a"}` wrote "false" and sound code after `let name: string | null = $state(null)` was refused. The declaration of `$state` cures it, and not the compiler, because an editor and `stato check` read the same declaration. Decided by the coordinator of the shadcn port on 2026-12-29, to be confirmed by the owner.
- **`use` in a spread.** The build refused it as a name the compiler reads, so a part of a library could not hand its behaviour to an element that its author puts in place of the one of the library ([14](#14-behaviours-the-escape-hatch)). `ref` stays refused, because a ref names an element for the compiler, and so does `load`.
- **A behaviour on the root of a live component.** It was `SS1410`, which is retired. The author of a library cannot know which page passes state or a handler to an attribute, and one page that did made the build of the whole site fail. The element starts both, the component first ([14](#14-behaviours-the-escape-hatch)). Each has its own `load`, so a behaviour does not wait for a component whose trigger may never come. The props are passed through `data-p` for the length of the call, because a chunk is written before the pages are, and to read another name there would cost every site that has a behaviour.
- **Re-exports of a module with a live component.** Client code may import a function that such a module re-exports, as the users of a library expect a function beside the component it belongs to. The import is led to the module that declares the name ([16.4](#164-client-variant)). To keep the re-exports in the module would load all of them for the browser, a Node module among them.
- **An idle root starts in the end.** A browser that is busy puts `requestIdleCallback` off without end. In headless Chromium on a loaded computer 5 of 58 pages had not called it after 25 s, and a component that never starts is a fault. `load.idleTimeout` is therefore the `timeout` of the call as well ([10.3](#103-load-strategies)), which costs a page with `load="idle"` 15 bytes, 9 after gzip. The entry with all five strategies stood one byte under its ceiling, so the code of the other three is written 17 bytes shorter and does the same.
- **Constants in the callback of a list.** `const day = days[i]!;` before the `return` was refused in a list of the build, where the way around it was to repeat the read or to add a component ([11](#11-lists)). A handler reads such a constant as it was when the event came, because that is what the line says in JavaScript.

Decided on 2026-12-29, for the same library:

- **A given element that takes more.** `render={<Button variant="outline" />}` and `render={<a href="/x" />}` are what the documentation of shadcn shows, and a component could only place such an element, not add to it. It is read as a tag and props, because state and handlers then use the channels that exist. The other two ways were to read it as a function, `(props) => <Button {...props} />`, which costs a script for each use and may read no state of the page, and to let the rest of the props through a context, which does nothing for a plain element ([7.1](#an-element-given-by-the-user-of-a-component)). Several triggers on one element, each with the same component of the library inside, are what the same documentation nests, so the browser tells such instances apart by their order on the element; it costs a helper of about 200 bytes on the pages of a site that nests them. *Decided by the coordinator on 2026-12-29, to be confirmed by the owner: the names `Slot` and `of`, the merge rules, the plain join of classes, `use` on both as an error, and the refusals.*
- **A function that gives the root.** `render={(props) => <Button {...props} />}` is the main form of the `render` prop of Base UI, on which the library stands, and what it is called with follows state. It is read as the tag it stands for, so there is one set of rules, and nothing is sent that a tag would not send. The other way, HTML that the browser makes from the function, would need a second compiler of JSX in the browser. The function sees no state of the component around it, because it is started like any component, from the page ([7.1](#a-function-that-gives-the-root)).
- **A function that is given state.** `children: (given: { payload }) => …` is how the popups of Base UI hand on what the trigger that opened them holds. It is the same component as a function that gives the root, in another place, so it needs no code in the browser of its own. A component has a form of its own for the uses that give no function, so these pay nothing. It returns one element, because a script starts on one ([7.1](#a-function-that-is-given-state)). Decided by the coordinator of the port on 2026-12-29, to be confirmed by the owner.
- **`undefined` in a capture.** `open?: boolean` is how every controlled part of such a library is typed, and `null` in its place would differ from the build, where a default and a test for `undefined` see `undefined`. An array around the value costs a few bytes, and only where the type asks for it. Leaving items out at the end of the list of captures would cost less there, but it says nothing about one in the middle ([8.8](#88-captures)).

Decided on 2026-12-28, for a port of shadcn/ui, whose owner had authorised extending the framework. Its chat could not be written: a row took one component, with no children, no handler and no list.

- **What a row may hold.** Everything a component may hold elsewhere, with the meaning it has there ([11.2](#112-client-lists)). `SS1311` and `SS1312` are retired. A `ref` on an element of the row stays refused: it names one element.
- **An attribute bound to state before a spread.** `<div data-align={align} class={…} {...props}>` is how every component of such a library is written, and it was refused as soon as `align` followed state, because only the build knows whether the object holds the name. So the build checks it ([7.3](#73-attribute-values)).
- **How.** A component the row did not take before is the component every page has, started like one in a branch. The other way was to compile every component into the row. That needs a second form of each feature, and a component used in a row and outside one would ship each of them twice.
- **A list in the children of a component.** `<Card>{items.map(…)}</Card>` was refused, because the browser found the rows by the elements between them and the root. A binding there was found by its marker, however often the component writes its children, and a list, of either kind, now is too. A list reached through host elements is found as before and keeps its bytes.
- **What costs nothing.** The components a row took before are compiled as before, so js-framework-benchmark, the ceilings of [25.1](#251-framework-ceilings) and every list that was compiled keep their bytes. What is new is paid by the lists that use it.
- **`$client` in a row** was refused because its body has no cleanup. It has none anywhere, and a component that works on a page should work in a row. The guide says to use `$effect` for what must stop.
- **Captures of any depth.** JSON has no limit, so the limit of three levels is gone ([8.8](#88-captures)). It refused `modifiers={{ booked: [{ dayOfWeek: [0, 6] }] }}`. A type that holds itself stays refused, as it was.
- **`load` and what stands inside.** A component in the markup of a late component was in the first script and started before it: it cost its bytes at once, and a click in between called a handler that was not there yet. It waits now ([10.3](#103-load-strategies)). JSX that another component gives as a child or a prop does not wait, because of `media` and `"interact"`: such a child would do nothing for a visitor for whom the outer one never starts. A reader of a live context waits for its provider, so a provider may be late, and `SS2030` is left for a row of a client list. An inner component that worked at once before is dead until the outer one starts, with `media` perhaps for good, so `load="eager"` on it says that it does not wait. Decided by the coordinator of the port on 2026-12-29, to be confirmed by the owner.
- **The data of the rows of a late list.** A row leaves its data to the list only where the two start together ([11.2](#112-client-lists)). Under a list whose script fails its components start all the same, and with `null` in place of their props a click emptied the row. Not to start them would take away what still works. Decided by the coordinator of the port on 2026-12-29, to be confirmed by the owner.
- **A `load` on a use with nothing to start.** 8.12 dropped it with the root. An author who writes `load="visible"` around a menu got its script at once as soon as no handler was given, and without a word. Keeping the root would load the chunk of a component that has nothing to do, so its element is a place in time alone. The render decides it, since only there it is known what waits inside. Decided by the coordinator of the port on 2026-12-29, to be confirmed by the owner.
- **A module split for a late component.** Two components of one file met in one chunk, so a late one came with the first script when the other was there. Splitting every module would change the files of every site for nothing, so only a module of which some page starts a component late is split ([10.3](#103-load-strategies)). Decided by the coordinator of the port on 2026-12-29, to be confirmed by the owner.
- **`load={{ interact: id }}`** ([10.3](#103-load-strategies)). The behaviour of a select stands on the list, which is hidden until the trigger is used, so none of the other values fits it. It replays nothing, as `"interact"`. The events are heard on the document, since the triggers of a component library stand in branches and rows that come later. The root is watched beside the trigger, or a popup that opens another way would stay dead without a word. Decided by the coordinator of the port on 2026-12-29, to be confirmed by the owner.
- **No file that only passes a name on.** Where the code of a component is in a chunk that others share, its entry file held nothing but `import` and `export`. The page entry now imports the name from the chunk itself, and a table `H` names the export of the late ones. A library and dev keep the files, since their addresses are used by others. The budget `component` ([25.2](#252-site-budgets)) measures the components that have a file, as it measured only the short file before. Decided by the coordinator of the port on 2026-12-29, to be confirmed by the owner.
- **The stylesheets before the first component** ([17.3](#173-page-entry)). WebKit started components without them in 877 of 7200 loads. To wait for `load` in the page entry costs every form of it more, and a stylesheet that had failed before would never report. `blocking="render"` and a module at the end of `<body>` change nothing in WebKit. The script stands last in `<body>` and not in `<head>`, where every browser would stop reading the page. Decided by the coordinator of the port on 2026-12-29, to be confirmed by the owner.
- **All chunks of a late component at once** ([10.3](#103-load-strategies)). A form in a dialog had chunks five imports deep and took 2.9 s to be ready at 400 ms of latency. `modulepreload` for them would fetch them for every visitor. Decided by the coordinator of the port on 2026-12-29, to be confirmed by the owner.

The owner asked on 2026-12-28 for components in the shape of a library such as shadcn/ui, and left the details to the builder. The behaviours are the owner's; the rows say how each is built.

- **A provider as the root.** The mark is an empty `<template>` before the children ([7.1](#a-provider-as-the-root)). A comment would escape `:first-child`, but a host may drop comments, which breaks principle 1, and every lookup of a root would need a second form. An attribute on the first child would leave the page with that child when a branch hides it.
- **A template where the root is not surely one element.** A live component around a static one that gives back several things was accepted by `stato check` and stopped the build, also of a page that had nothing to do with it. The compiler now reads what each static component gives back, with what the use says of the props that choose it, and takes the template in doubt, which is always right and costs about 50 bytes of HTML. A value it cannot see, `{render(props)}`, stays shared, because a template there would be paid by every button of a library, and in practice it is one element. Which result a use comes to is read from the props in its own text, so a part with `render ? … : …` may still be the row of a list that gives no `render`, as in 0.9.0. *Decided by the coordinator on 2026-12-29, to be confirmed by the owner.*
- **The end of a scope** is written only where the same scope is open around it, because only there can a lookup go wrong.
- **Fields that are not state** are getters in the provider ([13.2](#132-live-context)). A copy in each consumer would need the provider to push, and a list of what each consumer reads.
- **An assignment to a read-only field is an error for the whole site**, when any provider gives the field so. A consumer cannot know which provider is around it, and the assignment would be lost under one of them.
- **A build-time context that follows state** becomes a live one for the compiler ([13.1](#131-build-time-context)). It was silent before: the consumer kept the first value. To refuse it would have been the other way, but a component library cannot know whether a page gives it state.
- **The whole value** stays refused where a field of it follows. The browser would compare a new object at each change.
- **The names of a pattern** follow as `bar.value` does. A name that kept the first value would be stale without an error, and to refuse it would stop a library because of one page. *Decided by the coordinator of the port on 2026-12-29, to be confirmed by the owner.*
- **A statement that reads a field that follows** is `SS1104`, as for a prop. It ran once and never again. *Decided by the coordinator, to be confirmed by the owner.*
- **A context follows field by field.** First the whole context followed as soon as one provider read state. A library passes its parts through one context, so one `<Progress value={state}>` made every reader of every part live, and refused patterns and bare names that had compiled. An id beside the value is still an id.
- **A plain constant from a live prop follows it.** The author of a library wrote `const first = value ?? defaultValue`, which was right until a page passed state. An error in the library helps neither author. State of the component itself keeps `SS1105`, because there the `$` is what tells the reader. In a row or a branch hidden at build the prop has no value yet, so the build leaves the constant out there, as it does a `$derived`. It was refused there first, which made every component of a library with such a constant useless in the row of a table. A statement that reads the prop stays `SS1104` in both places. *Decided by the coordinator, to be confirmed by the owner.*
- **One value for a constant that follows a prop.** `const own = id ?? next()` gave the label and the input two ids, because each binding computed it. A `const` promises one value, so where the initialiser calls something it is computed once for a flush, however often it is read, and a handler gets the same value. Without a call the readers cannot tell, and it is computed in place. *Decided by the coordinator on 2026-12-29, to be confirmed by the owner.* It compares what it reads by `Object.is` and does not count flushes: a handler read the old value after a push, and a page that passed the same `undefined` again gave a new id. *The comparison is to be confirmed by the owner.*
- **A function child beside state.** `<ProgressValue>{(text) => …}</ProgressValue>` was refused at every use as soon as one page changed the value of a `Progress`, and two `return`s did not help, because a context follows for the whole site. The build can call the function wherever the value is fixed, so only a use with both is an error, `SS2070`. *Decided for the coordinator of the port on 2026-12-29, to be confirmed by the owner.*
- **The text that a given function made** stays in an instance whose other bindings follow. The instance carries `1` or `0` for whether the build made the call, and the browser leaves such a text alone. Two forms of the component, as for two `return`s, would have doubled its script for every such text. *Decided on 2026-12-29, to be confirmed by the owner.*
- **A first value from a context in a part shown later** is refused where the component reads the context itself. It would have to find its provider before its state begins. It was wrong with no error, and `hidden` or `$derived` say what is meant. Where a component in the part hands the field on as a prop, the parent has the value to give, and gives it. `<Switch checked={form.on} />` in a dialog that opens later is what a library is for, and the message named the library's file for a page that did nothing unusual. *Decided on 2026-12-29, to be confirmed by the owner.*
- **A function in a provider that nothing reads** is left out of every script, and what it reads or assigns is no error. A library gives a handler to parts that a site may not use, and `SS1101` named the library's file for it. *Decided on 2026-12-29, to be confirmed by the owner.*
- **A function in a context follows** where the page calls it, rather than being refused there. The handlers that most contexts carry are not called while the page is written, so they cost nothing. *Decided on 2026-12-29, to be confirmed by the owner.*
- **The first value of a prop** is `let first = $state(value)` with no assignment. The form was there, and it says what is meant. *Decided by the coordinator, to be confirmed by the owner.*
- **A test for `undefined`** is fixed where the state of the page cannot be `undefined`. `value={{ open: open === undefined && defaultOpen }}` is how a popup says that it begins open, and it made every part of a controlled one live. Fixed in every case would go stale for a page whose state becomes `undefined`.
- **A form follows only what its own uses give.** `isActive={state}` on a menu button that gives no `render` made the slot of every other button follow. Which props a use gives is in the source, so the compiler compares them with the condition of the form.
- **The combinations of tags** are those of the uses. The product of three tags with 16 values is 4096 forms, of which a site used 48.
- **A name in a tag is lower case**, since `<Object data>` is an `<object>` to a browser and passed every table of names.
- **`children` in `<style>` and `<script>`** are written unescaped where a component puts them there: `<Css>{rules}</Css>`. An only child is now its value, and a value is raw in these two elements ([7.4](#74-children-and-escaping)). It came as markup before, escaped once, which broke a `>` in CSS.
- **One host element in a provider is the root**, since that element is already where an author expects the instance to be, and it costs nothing.
- **A text keeps its node.** `el.textContent = v` puts a new text node in the place of the old one, and Safari then loses the click of a press in progress. The statement writes into the node that is there, for 33 bytes with a number and 46 with a string ([8.6](#86-text-bindings)). `Counter` went from 260 to 293 bytes, `Signup` from 401 to 447 and the table from 1192 to 1197. A string costs 10 bytes more since 2026-12-30, because an emptied text keeps its node: a text that was emptied and filled again within one press lost its click. `Signup` is 457, and its ceiling went from 450 to 460. *Decided by the coordinator, to be confirmed by the owner.*
- **A style name in camel case is refused.** `style={{ backgroundColor: x }}` compiled and did nothing ([7.3](#73-attribute-values)). Turning it into `background-color` was the other way: it would give two spellings of each name.
- **No comparison with the last value.** A binding still writes a value that did not change, unless it is an address that the browser loads ([8.4](#84-bindings)).
- **A `style` or a `class` without a value** is no attribute, as `title` and `data-*` have it.
- **A handler that only serves an absent prop** ships no script ([8.12](#812-live-props)). `onClick={onPick && ((event) => …)}` on a host element stays `SS1200`: the optional call says the same.

Decided on 2026-12-29, for the same port, whose inputs are one component each.

- **A text in a row keeps its node**, and so do one in the children given to a component and one that follows a live prop ([8.6](#86-text-bindings)). In Safari the first click on any day of a `Calendar` did nothing, because the focus moves at the press and each of the 42 days is then written again. Client lists wrote into the node already. Writing a text only when it changed was the other way: it would lose the click where the text does change with the press. It costs 27 to 33 bytes for a number and 46 for a string, in the components that have such a text. This was set by the coordinator of the port and is to be confirmed by the owner.
- **A prop declared `unknown` is judged where it is given.** The value of an option, `<SelectItem value={…}>`, has no type that its component could name. One page that passed state made it `SS1131` for every page, and a narrower type would have refused the dates and objects of static uses. The type at each use that passes state is known, so that use is judged by it and nothing is guessed. A component whose own script reads such a prop is judged by the value in the page where no use passes state, so that no page decides what another may give. A type parameter that each use fills is the same case. *Decided by the coordinator on 2026-12-29, to be confirmed by the owner.*
- **A function of the page runs in the build and in the browser.** `itemToStringLabel`, `filter` and `isItemEqualToValue` of a select are given once, by the page, and each row uses them. A function under a name other than `on*` was a value of the build alone, so no row that comes from state could call it (`SS1131`), nor could a handler. Whether the browser calls it is found for the whole site, as state is, so a page whose components use it in the build only ships what it did. A form that is not followed is refused where it is given, because the page would be right until the first change and then lose the text. One page does not decide for another: a use that passes no state gives nothing to the browser where only what follows state would call it there, and has the bytes it would have alone. Whether a provider of a function is needed shows only once its children are rendered, so the build writes its root last. A use that passes some state gives every function that such a text needs, also where the value of that text is a constant, since the first push writes every prop of the child. A component that calls the function beside state of its own asks it of every use. Most such functions of a page read its state, `disabled={(day) => day > last}` of a calendar, so what is made with one follows that state. Where the child only writes with it, the function is pushed as any value, and there a form that the compiler cannot follow is a value like any other. A script of the child may call it before anything was pushed, so there it stays with the page, whose variables it reads, and the push is a mark ([9.1](#91-handlers)). *Decided by the coordinator on 2026-12-29, to be confirmed by the owner.*
- **A function that reads state is called where the browser writes before a push.** To be confirmed by the owner. The value of a control, a row over state of the component's own and a side that such state shows are written at the start or after a click, when the page may have pushed nothing yet, so `<input value={textOf(1)} />` was `SS1131`. The function stands on the root for handlers already, so these three read it there ([9.1](#91-handlers)). A `const` made with a call of it would need its first value in the page, and stays refused.
- **A page whose modules another page's have changed.** The modules of all pages load once, in one process, so a list that each page's modules fill as they load holds the words of all of them, and a browser has those of its page. Where a script of a page reads such a value, and its own modules lack one that changed it or run in another order, the build makes that page in a worker of its own, which loads its page module and layouts and nothing else. Its HTML, its `paths` and what is compared are then those of that page. The result depends neither on the number of workers nor on the other pages. What a module keeps on purpose for the whole build, such as a cache, a file it reads once or a connection, works there too, and is made anew in each such worker. A value that only server code reads, such as a menu that every page adds to, is no reason for it and holds what all pages gave. The non-HTML routes always see the modules of all pages. The dev server does the same, with at most four such workers at a time, which end at the next build. A site without the case starts no worker more ([17.1](#171-steps)).
- **A value of the module scope that the build finds changed.** The browser starts from the declaration of a value, and the build from what all its modules and pages have made of it. So the build notes what each `const` and `let` at the top of a module holds where it is declared, to any depth, and compares that once all modules have loaded and once the pages are rendered, in every worker. Where something differs that a script of a page keeps, by any way, a handler, an effect, a behaviour, a function of another module, it is `SS2022`. For the message the modules are loaded once more, with a look at the value after each statement, so it names the statement: `list` and `fill(list);`. It names one only where nothing else can have run since the look before: where a module waits at its top, with `await`, the change stands at the declaration, as one made while the modules were loading. A change that no statement at the top of a module makes, as a page is rendered or by a timer or a promise, stands at the declaration with a code of its own, `SS2023`, since the way out is another: a prop, `$state(…)` or code in the browser. By a timer or a promise it is `SS2024`, a warning, because the build cannot know when it comes, and nothing where the browser runs the statement that started it. The comparison comes after the last page, so a page that shows such a change always has its warning. A timer that fires only after that has changed no page: the HTML holds the declared value, as the browser does, and nothing is said. Nor is anything said where a page had made the same change before it, since the browser has that value once its own timer runs. So the same site can have the warning in one build and not in the next. For that the second run follows what each statement starts, with timers of at most 20 ms and for at most half a second. Compared is what the client code reads, and when. Where each use names a fixed member, `stats.word`, only those members are compared, with all that they lead to. The whole value is, where it is handed on, spread, listed or read by a computed name, and where the member is a getter or a function that asks for `this`. `list[0]` and `list.length` are fixed members too. A `Map` or a `Set` is always compared as a whole. Where only a part changed, the message names one that can be read by its name. A read that happens only as the modules load, `export const start = box.at;`, counts where the change came before it, and not where the change came after, because the browser then has the same value. That holds as long as the scripts of the page run the two modules in that order. Where two components bring them, the build puts the scripts that start with the page in the order of the imports. Where one of the two has `load`, or the order cannot be had, it is `SS2027`: a copy made before the change in a component that starts after the one that changes the value, and any two that both start later, since `"visible"`, `"idle"`, a media query and a touch come in an order that the visitor and the browser decide. A copy made after the change that starts with the page, while the change comes later, is `SS2022`. Each change counts for itself, so a second module that changes the value later is found beside a first that is in order. Two scripts that start later and each read the value inside their own change, `all.set("seen", all.get("seen") + "b")`, are refused (`SS2022`) although a copy made before both is right: the read in one counts as one that misses the change of the other. Declare the value with its final content there. Refused as well (`SS2027`), although every script starts with the page, is a page that imports the two modules itself after its components, the change and then the copy, where the components need them in handlers alone. By the source the component brings its module first, and the browser runs it so. The build leaves such an import out and meets the two in the lines of the page, so its copy is another, and a part of the page that shows it would have the wrong text. It is the same where another component of the page brings the change into the build. The message says in which order the build ran the two and in which the browser runs them. Write the import lines of the two in the page before those of its components, the one that the browser runs first at the top. Modules that only declare are not looked at. A module that only client code needs, such as a handler, does not run in the build, and the browser runs it. So where its text shows that it changes a value as it loads, and a component of the page shows that value or a copy made after the change, it is `SS2028`, a warning: the page has the value from before and the first write of the script the one from after. Where such a change meets a copy in an order that is not known, `SS2027` is a warning too, since neither or only one of the modules ran. A statement that asks for `window` or `document` is meant for the browser and is left alone. The way out is the final value where it is declared, or an import of the module for its effect in the page, before what reads the value. The place of such a module among the others is that of the imports in the source, and such a read is quiet where it takes a text or a number, or copies a list or an object that holds nothing deeper. Where the declaration keeps something that may read the value again, a function or an object that was handed to one, any change counts. A use that only writes, `count += 1;` or `list.push(n);`, reads nothing. Quiet is a statement that the browser runs too, because the script that reads the value loads its module whole, or another script of the page that starts at once, a value that the page holds, a cache ([28.1](#281-open)), and a statement that asks for `typeof window` or `typeof document`, which is for one side on purpose. A declaration that no client code reads counts as such a statement where its own text makes the change, `const size = list.push(2);`. Where a function that it calls does, `const two = add(2);`, it is a warning with the same code, because it may be a cache. The result does not depend on the number of workers. `stato dev` says the same. The build notes only modules that a script can reach, so a large file of data that the build alone reads costs nothing. Dev notes them all, because it has to know after an edit which modules changed a value of another. The build of a library loads none of its modules, since they may need the program that uses them. It writes into the manifest which values the script of each component keeps, and into the server modules what notes those alone; `renderPage` and `mount` compare them for the components they show ([17.9](#179-rendering-a-page-on-demand)). *Decided by the coordinator on 2026-12-30, to be confirmed by the owner.*
- **A function that the modules set again** as they load, `formats.price = …`, is another in the browser, which has the one of the declaration. Where the text of the module shows it, client code that reads the object is refused, as for any value (`SS1134`). For what no text shows, the render compares the function that a use gives with the one that its name was declared with, and stops where they differ (`SS2022`). The build runs no handler, so for the members that one is or names in its own text, `onPick={formats.pick}` or `onClick={() => formats.pick()}`, the comparison stands at the start of the component that writes the handler; an import counts there only where the build loads it for that module anyway, and an object of the module itself only where the module asks nowhere for `typeof window` or `typeof document`, because it may then have a function for the build alone. A test, which may put another function in its place, is not compared. Of a library the object is compared as a value, as above. A change in a module without client code of its own is fine: the browser runs that module whole. To be confirmed by the owner.
- **A control some uses give no value.** `Input`, `Textarea` and `NativeSelect` take an optional `value`, and `SS1142` refused it as soon as one page passed state. A default of `""` compiled, but then every other use wrote `""` over what the visitor typed. Whether a use gives a value is known in the build and does not change, so the browser needs one test for `null` and no new state ([8.9](#89-form-controls)). A value that becomes `undefined` or `null` later leaves the control as it is, in a spread and in a live prop passed on. This was set by the coordinator of the port and is to be confirmed by the owner. A spread on an `<input>` did this in 0.6.0, and refusing it would have stopped sites that compiled. A control has no value of its own to go back to, so it keeps its last text or tick, and `""` or `false` empties it.
- **`value` in a spread on a `<select>` or `<textarea>`.** It was a build error, because it is no attribute. The render helper takes it from the object as it takes the children ([7.3](#73-attribute-values)).
- **An address that the browser loads** is written only when it differs from the attribute: `src`, `data` and `poster`. The same address written again loaded a frame, an `<embed>` or an `<object>` again and started a video from its beginning, in all three engines ([8.2](#82-state), [8.4](#84-bindings)). To be confirmed by the owner.
- **`hidden` that one change writes on many elements** is a toggle: on a looped element, and in a reader of a context. Chromium gives an element a new style when the property is set to what it is, so a click in a set of 500 tabs restyled 502 elements where 4 are enough. The value is made a boolean first, since a missing key of a `Record<string, boolean>` is `undefined`, which `toggleAttribute` takes for no second argument. Elsewhere the property stays, because it is shorter and one element costs nothing ([8.4](#84-bindings)). To be confirmed by the owner.
- **A list of the build stays plain HTML.** `<List items={["a"]} />` got a marker, its data, a `<template>` and a script as soon as another page passed `items` from state, although a text or a condition in its place did not. The rule of [8.12](#812-live-props) now holds for client lists and projections too. The chunk of a use that follows state keeps its bytes.
- **A text may be a `string` or a `number`.** `{textOf ? textOf(count) : count}` in a component whose `count` follows state built in 0.9.0 and showed the right text, and was `SS1900` once a function given to a component was followed into the browser. The statement for a `string` writes a number as well, so the union takes that one and no other script changes ([8.6](#86-text-bindings)). `null`, `undefined` and `boolean` stay refused. Decided by the coordinator of the port on 2026-12-30, to be confirmed by the owner.
- **A function around a given one.** `<Row k={k} textOf={(n) => textOf(n)} />` in a component with the state `k` was `SS1131` where `textOf={textOf}` built, and no author would expect one without the other. Both are sent now, as a new function each time `k` changes ([9.1](#91-handlers)). Decided by the coordinator of the port on 2026-12-30, to be confirmed by the owner.
- **A row that passes its props on.** `<TableRow key={row.id}>`, where `TableRow` ends in `<tr {...props}>`, was refused as the row of a projection, because the object could hold `hidden`. No table of a component library could sort. The use names the props it gives, so only one that gives `hidden`, or an object, is refused ([11.1](#111-projections)). A use elsewhere that hides the component from state was a reason to refuse it too, so one page could stop the table of another. The row now passes on the `hidden` it has, which costs that row a few bytes and every other use nothing. *Decided by the coordinator on 2026-12-29, to be confirmed by the owner.*
- **A built row holds no data.** Each row of 1000 repeated its item in `data-p`, and a list in a row its template: 661 KB and 962 KB of HTML, where the list alone needs 335 KB and 591 KB. The first pass runs in any case ([11.2](#112-client-lists)).
- **A handler hears what came before it.** A `Checkbox`, an `Input` or a `RadioGroup` of a library binds its control to a prop, and at attach the state of the page was written over what the visitor had typed. The control now calls its own handler first, as an image that has already loaded does ([8.9](#89-form-controls)). Leaving the control alone would have kept the text on the screen while the state said something else. Only a component with such a control, to which some use in the site gives both a value and a handler, gets code for it, and so do the uses that give it a value.
- **The ceilings of the `early` and `wake` helpers.** 750 bytes, 550 for `early-hard`, 400 for `early-rows` and 150 for `wake` ([25.1](#251-framework-ceilings)) were set by the agents that built them, from the measured size, and are to be confirmed by the owner. They are modules of their own, and a page loads those its uses need: a page with text fields alone has `early`. A component that is given its handlers does not load them either. The parent that gives one of its own hands the function over, so a page that only shows such a control pays for nothing. A list that starts empty does not load them for its rows, so the `TodoList` of `examples/todomvc` keeps its 2047 bytes with gzip.
- **Two keys of `paths` that agree up to their `*`.** The compiler took the first, as TypeScript does, and esbuild the longer one, so a component was compiled from one file and bundled from another, with no error. It now goes with esbuild, whose choice is in the output ([5.5](#55-starting-a-site)). The types still come from the first key. To be confirmed by the owner.
- **A changed config that `tsconfig.json` extends** counts in dev at the next change of a file. It may have any name and lie above the site, where dev watches nothing, so dev looks at the dates of these configs whenever a file changes ([5.5](#55-starting-a-site)). To be confirmed by the owner.
- **A module-scope value that a bare statement changes** is refused where client code reads it (`SS1134`), and an export of it fails the build of a client module that imports it. `let size = 1; size = 2;` gave 2 in the page and 1 in the browser. The value is written where it is declared, or made by a function ([8.8](#88-captures), [16.4](#164-client-variant)). To be confirmed by the owner.
- **A function between the tags of a component in a row** is treated as the same function in an attribute. `<List children={(item) => <Item value={item} />} />` built in a row and `<List>{(item) => <Item value={item} />}</List>` was `SS1310`, though nobody would expect one without the other. The build calls it, so it cannot read the row, and the message says to give the component what it reads ([11.2](#112-client-lists)). *Decided on 2026-12-30, to be confirmed by the owner.*
- **A first value in what a behaviour is given** works in a row and in a side that is shown later. A select with a value in each row of a form is everyday code, and it was refused, because the build has no value there. The browser has one before the behaviour starts, so it writes it to the element. A site without such a row or side stays as it was ([14](#14-behaviours-the-escape-hatch)). *Decided on 2026-12-30, to be confirmed by the owner.*
- **A first value that a component gives to a build-time provider** works there too: its readers take it once. The alternative, to give the live prop itself, would make them follow it on every page. It costs what a live prop costs, on each page where the component runs, and nothing where a use is at rest or on a site without such a row or side ([8.12](#812-live-props)). *Decided on 2026-12-30, to be confirmed by the owner.*
- **`$id()` in code that the browser runs** is refused (`SS1900`). The call was copied into the script, where nothing answers it, so a handler, an effect or a new row stopped with "$id is not defined". An id that is read there is a constant of the component, and a row that needs one of its own is a component. The one call that compiles beside a value that follows state is that in a plain `const`, `const own = id ?? $id()`, from a prop or a field of a context: the build makes the id and the browser keeps it. In a `$derived` it stays refused, since that is code of the browser wherever it stands ([7.6](#76-ids)). To be confirmed by the owner.
- **The order of a style's entries holds after a change.** `style={{ margin: size, "margin-top": 3 }}` showed 3 at the top in the page, and the size after the first change, because the browser wrote `margin` alone. The page and the browser have to show the same, and CSS lets the later of two entries decide, so the entries of such an object are now written together, in their order ([8.4](#84-bindings)). Refusing the shape would refuse right code. An object with no two such entries compiles as before. Where a fixed entry comes first, the later one is still written alone if its type or its text shows that it always has a value and holds no `!important`: a number, a template with fixed text, texts that are all known. A plain `string` may be empty, so it is written with the others. An `!important` in an object that is written this way counts as in the page; elsewhere a script still cannot set one. The helper has a ceiling of its own, 300 bytes. To be confirmed by the owner.
- **A page loads the inner components that it renders.** A component that returns one of several, by what its uses give, called the attach function of each, so one `render={<Counter />}` on one page put the script of `Counter` on every page with that part. The render knows which ones a page shows, so the build gives the outer script those and no other ([7.1](#a-component-as-the-root), [17.1](#171-steps)). A library, dev and `stato check` have no pages to ask and keep all of them. To be confirmed by the owner.

Decided on 2027-01-02.

- **Docs in the editor.** The public API has doc comments, although the repository keeps comments out of its code: a hover is where an author looks first, and nothing else can fill it ([24](#24-the-frameworks-own-repository)). They are short and point to `stato guide`, which stays the documentation. *Decided by the owner.*
