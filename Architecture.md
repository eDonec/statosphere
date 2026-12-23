# StatoSphere architecture

The map of what is built today. It binds nothing: behaviour is in `SPEC.md`, the plan for all of 1.0 is in `docs/designs/statosphere-1.0.md`, and rules and gotchas are in `docs/code-notes.md`.

## Overview

StatoSphere is one npm package, `statosphere`, that compiles JSX and TypeScript into plain HTML plus one small script per interactive component. Milestones 0 to 6 are built: the static build, the compiler core, the dev server, what completes a self-contained interactive component, projections with form controls, client lists with resources, and state shared between components. A live component may hold state, derived constants, bindings, handlers, refs, effects, `$client` bodies and branches on state, and its DOM is brought up to date when a handler or a callback returns and before each `await`. A projection filters, sorts and cuts a list whose rows the build rendered. A client list makes, removes and reorders rows in the browser from an array held in state or fetched by a `$resource`, and its rows may hold branches. A URL attribute may be bound to state, and one the browser fills is checked first. `value` and `checked` on a form control may be bound to state, which starts from what the browser restored. A parent passes state down through a prop its child declares `Live`; components under one provider share a live context, and components anywhere share a store, which may persist, migrate and mirror a field onto `<html>`. A build-time context passes a value down the render. A client-list row may use a component with state, handlers, effects, resources, live contexts and stores, which start and stop with the row. Only the fields client code reads of a captured value are written into the page. A handler is called for an event that fired before the script attached, and listeners that can be passive are. A tag may be held in a variable. A usage picks when its chunk loads with `load`, and a hand-written behaviour in a `.client.ts` file attaches to an element with `use`. `stato build` builds a site whose live components each ship one small script, `stato check` reports errors without writing, `stato explain` prints what one component compiles to, `stato preview` serves the output, and `stato dev` serves the site from memory and applies each edit to the open pages.

- Node: 22.18 or later to work on the repository; tests and scripts are TypeScript files that Node runs by stripping types.
- `typescript`: `>=7.1.0-beta <7.1.0-c || >=7.1.0-rc <7.1.0-s || >=7.1.0`, the native compiler.
- `esbuild`: `^0.28.2`.

Last updated: 2026-12-23.

## Repository layout

| Folder | Holds |
| ------ | ----- |
| `src/` | The package source, compiled by `tsc` to `dist/` |
| `test/` | `node:test` files, `test/helpers/` for writing test sites under `.tmp/`, and `test/browser/` for the Playwright tests |
| `scripts/` | Repository scripts run with Node, such as the generator of `src/types/jsx.d.ts` |
| `examples/site/` | The reference site: a root layout with a stylesheet, static pages, a blog route with `paths`, a sitemap route, a 404 page, the live `Counter` and `Tabs` on the home page, a heading whose tag is held in a variable on the about page, and a media page with `AmbientVideo`, `Signup` and the carousel behaviour, each under all five load strategies, a people page with a table that filters, sorts and paginates, a shop page with a product list that refetches a JSON file, sorts and pins its rows, and a configurator page and a cart page that share a persisted cart and a theme. The browser tests, the invariants and the size ceilings build it |
| `fixtures/` | Compiler feature fixtures (input and expected output) and one folder per diagnostic code |
| `lint-rules/` | The Biome plugin that keeps `src/client/` free of side effects at load and of module-level state |
| `docs/` | The design, the milestone files and the code notes |
| `.github/workflows/` | CI |

## Parts

| Part | Folder | Job |
| ---- | ------ | --- |
| CLI | `src/cli/` | Parses the command and flags and runs `build`, `check`, `dev`, `explain` or `preview` |
| Config | `src/config/` | Bundles `stato.config.ts` with esbuild on its own, validates it and fills the defaults |
| Router | `src/router/` | Maps files under the pages folder to routes, output files and URLs in both `urls` modes; a `.client.ts` file is never a route; reports `SS2001` |
| TypeScript session | `src/compiler/ts/` | Keeps one project open in the TypeScript compiler; returns syntax trees, batched types, the declarations of names and the walks over a type; answers the type questions the rules ask (`queries.ts`); restarts the compiler once if it dies |
| Analyse | `src/compiler/analyse/` | Runs before the emitters on every site module: asks the types of the tags held in a variable and settles which are host elements, refuses what no built milestone compiles, finds the components and decides live or static, reads state, derived, ref, resource, effect and `$client` declarations, resolves names through the checker, finds bindings, branches, projections and client lists (`lists.ts`), resources (`resource.ts`), live props (`live-props.ts`, with `passes.ts` to find over the whole site which props receive state), contexts (`context.ts`), stores (`stores.ts`, and `shared.ts` for what a component reads and assigns of either), components in rows (`parts.ts`), control bindings (`controls.ts`), handlers and captures with the fields read of each, checks `load` and `use`, numbers the marked elements, finds the runs that flush by themselves, plans the flush and gives each live component and behaviour its id. For `load` it reads the facts of imported modules, such as which exports are live, from their syntax alone. It returns the module model, plain data both emitters read, and the `SS1xxx` diagnostics |
| Diagnostics | `src/compiler/diagnostics/` | The diagnostic type, the registry of codes, one file per code, and the formatter with its code frame |
| Emit-server | `src/compiler/emit-server/` | Writes the server variant of every site module by splicing its source: JSX becomes string concatenation with escaping calls, and every component gains the render context; in a live component the root gets `data-c` and its captures, each marked element its `data-r` (with `data-i` and `data-v` in a loop), a text binding mixed with other children its `<span>` wrapper, a branch on state both its sides through `$b`, a projection all its rows through `$list`, and a client list its rows with their keys through `$rows`, followed by the template of a row; a component inside another is a part of the HTML (`$k`) that runs when the HTML around it is written, so contexts pass down; a resource becomes an object that holds its initial value; `key` is left out; the name of a tag held in a variable goes through `$n`, an element with `use` through `$use`, and `load` on a component becomes a hidden third argument that its root writes as `data-l`; effects, `$client` bodies and refs are left out; reports `SS1010` and `SS1011` |
| Emit-client | `src/compiler/emit-client/` | Writes the client variant of a module with a live component by splicing its source: the module-scope code client code reaches, and one attach function `$<Name>(root)` per live component with its captures, state, lookups, flush function (which also moves the sides of a branch in and out, shows and orders the rows of a projection, brings the rows of a client list up to date and runs the effects), the function that fills a row, the code of a resource inline (`resource.ts`), what it receives, provides, consumes and tells (`shared.ts`), the row variant of a component, a fill function or one that keeps an instance for each row (`parts.ts`), the step that reads the controls back, listeners (passive where they can be, with the call for an event that already fired) and `$client` bodies; the dev form adds the dev checks, a dispose function and the calls that name the running instance to the dev client |
| Splice | `src/compiler/splice.ts` | Builds output text from copied source ranges and generated text, recording each copied range |
| Source maps | `src/compiler/sourcemap.ts` | Turns the copied ranges into a source map, for dev chunks and `stato build --sourcemap` |
| Site resolve | `src/compiler/site-resolve.ts` | Asks the site's esbuild plugins whether they claim an import, so any other is found on disk |
| Types | `src/types/` | The hand-written public type entry, the rune globals, the JSX runtime module and the generated element and attribute types |
| HTML tables | `src/compiler/html-tables.ts` | The hand-kept HTML lists the compiler and the render helpers share |
| Render helpers | `src/render/` | The code emitted server modules call: escaping, attributes, URLs, `<Head>`, ids, the capture attributes `$c` (`data-c` and `data-p` on a live root) and `$v` (`data-v` in a loop) with `serialise`, which checks and writes a captured value, `$pick`, which keeps the captured fields, `$island` and `$d`, which put the captures of an instance in a data island at the end of its root when it has a projection or they pass 2048 bytes (`SS3020`), `$list` and `$row`, which write the rows of a projection and check their keys and number (`SS2040`, `SS3030`), `$rows`, which writes those of a client list, `$select` and `$textarea`, which write the value of those controls, `$b`, which writes the sides of a branch, the hidden ones in `<template data-t>`, and reports `SS1120` and `SS1320` with the help of a small tag scanner, `$n` and `$e`, which check and write a tag held in a variable, `$l`, which checks a `load` value, `$use`, which writes the root attributes of a behaviour, and `finish`, which resolves a page's tokens into its HTML and usage record |
| Browser helpers | `src/client/` | Helpers that also reach the browser, in their own TypeScript project: `reconcile`, which matches the rows of a client list with its items by key, `safeUrl`, which the render helpers use too, `push` and `receive` for live props, `provide` and `consume` for live contexts, and `store`, `persist` and `reflect` for stores. A client module imports one as `stato:helper/<name>`, which the compiler's esbuild plugin resolves, so a helper is in a page only when a component on it uses it |
| Build | `src/build/` | Drives a build: the server graph and its module store, the CSS build, the render pool and its workers, the client graph (one chunk per live component or behaviour a page rendered, and the assets its code imports), the page entry, written from the ids and load strategies in the page's usage record, the page finaliser, which also writes the blocking script of a store's `reflect` (`reflect.ts`), the link check, the writer and the report |
| Dev server | `src/dev/` | `server.ts` answers HTTP; `site.ts` holds the warm graphs and turns a batch of file changes into a build and its events; `watch.ts` collects changes; `classify.ts` picks the events; `renderer.ts` holds the one render worker; `page.ts` writes a page's entry module, which imports the eager chunks, and the data the dev client gets, which holds the URL of every chunk; `static.ts` holds the HTTP helpers and the server of `stato preview` |
| Dev client | `src/dev/browser/` | Runs in the page, in dev only, in its own TypeScript project: applies the difference between two server HTMLs, imports and attaches a lazy root on its trigger, swaps components and stylesheets, records what an instance's client code sets up (`record.ts`) and, when it replaces the instance, runs its effects' cleanups and undoes the rest, shows the overlay and runs the dev checks `SS4001` to `SS4006` |

## Processes

| Process | Started by | What crosses the boundary |
| ------- | ---------- | ------------------------- |
| Main process | The `stato` or `statosphere` binary | |
| TypeScript compiler | The TypeScript session, through `typescript/sync` | The project's `tsconfig.json`, file change notices, node handles in and types out |
| Render workers | The render pool, from one (or one per dynamic route, at most four) up to the `workers` option as work waits, at most one per route; in dev the renderer, one, kept across rebuilds and recycled | The render entry's file URL and the site values in; `paths` params, page HTML with its usage record, and non-HTML route bodies out; errors as plain data |
| esbuild | Config loading, the server graph, the client graph and the CSS build | Source in through the plugin (`src/compiler/plugin.ts`), which hands esbuild the server variant of each module and a stub for each `.client.ts` file, or in the client build the client variant of each module with a live component or a store, the fill function of each static component a row uses, and the behaviour files as written; bundled code, CSS and assets out |

## Build graphs

| Build | Entries | Output |
| ----- | ------- | ------ |
| Server | The render entry (`stato:render-entry`), and every page, layout and component module. A `.client.ts` file is a stub that exports a reference to the behaviour, so its code never runs at build time | One ESM file per module with a content hash in its name, written to `node_modules/.cache/statosphere/`; imported assets kept in memory |
| Client | One virtual entry `stato:component/<id>` per live component or behaviour that some page rendered: it re-exports the component's attach function as default, or calls the behaviour with the root and its props | Minified ESM chunks under `<assetsDir>/`, named after the source file with esbuild's content hash, and the assets client code imports, held in memory until the write |
| CSS | One per layout chain and one per component or behaviour module with CSS, or one for the site | Hashed stylesheets in the site-wide order |

The server build runs first; the CSS build uses the stylesheet imports it recorded per module. Config loading runs one esbuild build of its own before both. The client build runs after render, because its entries are the live components and behaviours some page rendered.

## Data flows

`stato build`: load and validate the config; discover the routes; open the TypeScript session on the project; build the server graph into the cache folder; build the CSS; the render workers import the render entry, run every `paths`, render every page and then every non-HTML route, each page returning the live components and behaviours it used, one entry per id and load strategy; build the client chunks for those; finalise each page (doctype, head tags, `modulepreload` links and the inline page entry); check the links; write everything with `public/` into `<outDir>.stato-new` and swap it in for `outDir`; print the report. The cache folder is removed at the end. Any error diagnostic stops the build before anything is written.

The page entry imports the chunk of every eager root and attaches those roots in document order. For lazy roots it holds the URLs of the chunks it does not already import, one `import()` they share, and the code of only the strategies the page uses; each root attaches on its own trigger. Lazy chunks are not preloaded and do not count in the page's script bytes, but the report lists them after the eager ones.

`stato check`: load the config; discover the routes; open the session and print TypeScript's own diagnostics; build the server graph, with its id collision check, and the client chunks for every live component and behaviour; print the compiler's diagnostics. Nothing is rendered and nothing is written to `outDir`, so codes found at render are not reported.

`stato explain <name>`: the same server and client builds as `stato check`, without TypeScript's own diagnostics; find the component by its name or `<file>#<name>` among the modules the pages reach; print its file and id, its markers, its captures, its server module and, when it is live, its client module.

`stato dev`: listen; open the config, the session and the three graphs; build; render a page when it is requested. A saved file: collect changes until they pause, at most 50 ms; tell the session and drop stale models, and the kept import lookups when a file came or went; rebuild the server graph, then the client and CSS graphs together while the worker imports the new modules; switch the worker to the new render entry; compare with the last good build and send `css`, `html`, `component` or `reload` over the event stream. The page fetches its new HTML and applies the difference; a lazy root that has not attached yet keeps waiting for its trigger. A file no graph reads recycles the worker, rebuilds the CSS when the site has plugins, and sends `reload`. While there are errors, pages come from the last good build. Server modules sit in `node_modules/.cache/statosphere-dev/<port>/`, everything else in memory.

## Public surface

- Binaries: `stato` and `statosphere`, both `dist/cli/main.js`, with the commands `dev` (`--config`, `--port`, `--host`), `build` (`--config`, `--report json`, `--sourcemap`), `check` (`--config`), `explain <name>` or `explain <file>#<name>` (`--config`) and `preview` (`--config`, `--port`, `--host`, `--level`).
- `statosphere`: `defineConfig`, `Head`, `raw`, and the types `Config`, `PageProps`, `LayoutProps` and `Children`. Its types also declare the runes and the JSX types as globals, and a `with` method on functions, which types `carousel.with(props)`.
- The config options in `stato.config.ts`, `load` (`visibleMargin` and `idleTimeout`) among them. `scripts`, `entry`, `csp`, `budgets`, `redirects` and `speculation` accept only their defaults so far.
- `statosphere/render`: the helpers emitted server code imports. Internal; site code does not import it.
- `statosphere/jsx-runtime`: types only.

## Build, test and CI

`npm run verify` runs, in order and stopping at the first failure: `npm run build` (`tsc --build`), `npm run check` (`tsc -p tsconfig.check.json` over `test/` and `scripts/`), `npm run lint` (Biome), `npm test` (`node --test "test/*.test.ts"`) and `npm run test:browser` (Playwright: builds `examples/site`, serves it from `python3 -m http.server`, `busybox httpd` and `stato preview --level 2`, and drives it in Chromium, Firefox and WebKit with and without script; a missing host program is skipped locally and is an error on CI; the dev server's specs start `stato dev` on copies of test sites, and `edit-time.spec.ts` runs alone after the rest). `npm run bench` is run by hand.

CI (`.github/workflows/ci.yml`) runs on every push on `ubuntu-latest` with Node 22.18.0 and Node 24: busybox, `npm ci`, the Playwright browsers, `npm run build`, `npm install` in `examples/site`, then `npm run verify`.
