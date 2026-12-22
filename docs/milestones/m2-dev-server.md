# Milestone M2: the dev server

- **Written against:** `2ec0af1` on `master`
- **Approved by the owner:** 2026-12-21, in advance and unread: "write the step file and build it in one go for M2, choose the best option whenever you have to make a decision, if something is too drastic then move it to M3 and keep a note of it in the PR". The decisions below are therefore proposals until the owner merges the pull request.
- **Readiness review:** see "Review" at the end of this file.

A milestone file never introduces a decision. The questions M2 met are the rows of "Decisions"; each is recorded in `SPEC.md` (section 28.2 and the section it changes) or in the 1.0 design, in the first commit of the branch.

"`SPEC.md` 18.3" is a section of [`SPEC.md`](../../SPEC.md). "The design" is [`docs/designs/statosphere-1.0.md`](../designs/statosphere-1.0.md).

## Objective

M2 delivers `stato dev`. Its row in `SPEC.md` 26 is: "Dev server: incremental builds, events, HTML diff, component swap, overlay, source maps, dev checks, frozen state, compiler process restart", with the exit test "Parity test passes; edits hold the 300 ms target on the example site". In the design it builds the dev server, the watcher, the change classifier, the dev client and source maps.

## Scope

**In:**

- `stato dev` with `--config`, `--port` and `--host` (5.4, 18.1).
- Incremental server, client and CSS builds kept warm, and the model cache (18.1).
- One long-lived render worker, recycled by count, heap, timeout and outside changes (18.1; design, "Rendering in worker threads").
- The watcher, the change classifier and the event stream (18.1, 18.3).
- The dev client: HTML diff, component swap, stylesheet swap, reload, overlay (18.3).
- Dev ids and markers, the dispose function, `$dev` as `true`, frozen state (8.2, 16.4, 16.5, 18.2).
- `SS4001`, `SS4003` and `SS4004` (18.4).
- `?nojs` and `?explain` (18.5).
- Source maps for client chunks in dev, and `stato build --sourcemap` (16.7).
- The parity test, the edit-time test and the bench (23.2, 25.3).
- CSS plugins given in `esbuildPlugins` that generate rules from class names in other files, such as Tailwind's, in `stato build` and `stato dev` (15.1), and a Tailwind recipe in `docs/`.

**Out:**

- **`SS4002`, the effect loop.** M3, with `$effect`, which can cause it. The design listed it under M2, but `SPEC.md` 26 says each code is built with its feature, and nothing in M2 can trigger it.
- **`SS4005` and `SS4006`.** M5, with client lists and `$resource`.
- **Cleanup functions of `$client` and `$effect`.** M3. M2's dispose function removes the listeners, which is all an M1 component adds.
- **Keeping state when a component's client code changes.** Not planned (`SPEC.md` 28.1, question 2).
- **A built-in Tailwind integration.** Never in core: no config option and no dependency, development dependencies included.
- **Budgets reported in dev, and a dev policy.** M7, with budgets and the policy.
- **Source packages in the watcher.** M7.
- **Source positions of site code in a render error's stack.** Not assigned; the overlay shows the message and the emitted module's stack.

## Open questions this milestone meets

- **Question 2 of 28.1, state across hot reload.** Not built; state resets when client code changes, as 18.3 says.
- The others concern later milestones.

## Decisions

Kind **B**: behaviour, recorded in `SPEC.md`. Kind **S**: structure, recorded in the design.

| # | Kind | Decision | Other option, and why it was not chosen |
| - | ---- | -------- | --------------------------------------- |
| E1 | B | `stato dev` defaults to `--port 5173` and `--host localhost`. A port in use is an error that names `--port` | Try the next free port: a bookmarked address would sometimes reach another project |
| E2 | B | The `Host` header is always checked, by the rule of `stato preview` (5.4). With a `--host` other than `localhost` the server also warns that source is exposed to the network | The design switched the check off with `--host`, which leaves the exposed server open to DNS rebinding; the house rules already say it is checked |
| E3 | B | The dev server's own paths (`events`, `dev.js`, `entry.js`, `page`, `report`) sit under `<base><assetsDir>/`, which is `/_stato/` by default | Fixed at `/_stato/`: could clash with a site's page when `assetsDir` is something else |
| E4 | B | A dev id is the component's name, `_` and the four letters of its build id (`Counter_uhwz`). A marker is the id, a dot and the number (`Counter_uhwz.1`) | Markers without the hash (`Counter.1`), as 16.5 reads: two components of one name could match each other's markers when nested |
| E5 | B | A component counts as changed when the code of its chunks changes, with source maps and hashed file names left out of the comparison | Compare file names: esbuild hashes the source map too, so moving a component down one line would reset its state |
| E6 | B | Dev compiles every live component the server build finds, not only the rendered ones | Only rendered ones, as the build does: which ones render is known only page by page. A refusal in a component no page renders shows in dev and in `stato check`, and not in `stato build` |
| E7 | B | Replacing a root is widened to the enclosing live root when the root holds elements that instance rendered | Always replace only the changed root: the parent would keep references to elements no longer in the page |
| E8 | B | State is frozen when it is initialised and at the end of each run, deeply through plain objects and arrays | Freeze at each assignment: code that builds a value after assigning it, in the same run, works in a build and would throw in dev |
| E9 | B | `reload` for the root layout is sent when its `<html>` or `<body>` tag or its `<head>` changes. A change in the rest of the layout is `html` | Reload for any edit of the layout: state would be lost for a changed navigation link |
| E10 | B | A changed or new `<script>` the author wrote reloads the page. So does a change to a part of the page the dev client can no longer match with the server HTML | Patch it in place: the browser does not run a script inserted that way, and a wrong match would corrupt the page |
| E11 | B | While there are errors, pages are served from the last good build and the overlay is shown over them. Before any good build, every page is an error page | Refuse to serve: an author could not look at the page while fixing it |
| E12 | B | Dev does not run the checks that need the whole site: broken links (`SS2010`), public file clashes (`SS2005`), and `SS2003` between two dynamic routes. A link to a missing page shows the 404 page | Run every `paths` function on every edit: this alone can take longer than 300 ms |
| E13 | B | A page asked for by another form of its URL (`/about`, `/about/index.html`) is redirected to its own URL | 404, as `stato preview` does: correct for a host, unhelpful while writing a page |
| E14 | B | `?nojs` sends the page without the dev script under a `sandbox` policy without `allow-scripts`, so author scripts do not run and `<noscript>` is shown | Only leave out the compiler's script: author scripts would still run |
| E15 | B | `?explain` measures bytes by compiling the page's components as a build does | Show the dev chunk's size: it holds checks and is not minified, so it answers the wrong question |
| E16 | B | The watcher ignores `node_modules`, `outDir`, and files and folders whose name starts with a dot, except `.env` files | Watch everything: editor and version control files would reload the page |
| E17 | B | The dev checks are warnings, shown in the console and in a panel of the overlay that does not cover the page | Full overlay: it would hide the page the warning is about |
| E18 | S | `src/dev/site.ts` holds the warm builds and one rebuild from change to events; `src/dev/renderer.ts` holds the one worker. The design's `server.ts` keeps HTTP only | All in `server.ts`: the build loop could not be tested without HTTP |
| E19 | S | The dev checks are exported by `dev.js`, which emitted code imports as an external module, and send a component id and an index. The server finds the source position and formats the message | Bundle them into chunks: each chunk would hold its own copy, and source offsets in the code would make every line shift a component change (E5) |
| E20 | S | The model cache drops a changed module and, of the modules that import it, those with a live component. A static module's output does not depend on types | Drop every importer: more work per edit, for the same output |
| E21 | S | On Linux each folder is watched on its own; on Windows and macOS each top folder is watched recursively | Recursive everywhere: Node's Linux version misses files replaced by rename. Per folder everywhere: Windows then refuses to rename a watched folder's parent |
| E22 | S | The edit-time check of the exit test runs in Chromium as the last Playwright project, alone. The large bench runs by `npm run bench` | Run it beside the other browser tests: they would compete for the processor and make the figure meaningless |
| E23 | B | Owner's decision during M2: utility CSS frameworks work through `esbuildPlugins` in build and in dev. Every edit to a module in the graphs reruns the CSS build with the user's plugins, whatever file changed, and the `css` event is decided by comparing the built stylesheets | Rerun it only for a `.css` edit: a plugin's output can change when only a `.tsx` file did |
| E24 | S | Dev keeps its server modules in `node_modules/.cache/statosphere-dev/<port>/` | The build's folder: `stato build` and `stato check` remove it, which would break a running dev server |
| E25 | B | Owner's decision, 2026-12-22: on a site with plugins, an edit to a watched file no build reads rebuilds the CSS too. It builds while the new worker loads, so the edit takes no longer | Leave the stylesheet stale until the next module edit |
| E26 | S | Owner's decision, 2026-12-22: the targets of 25.3 hold with plugins. Each import is offered to the plugins' own `onResolve` callbacks and found on disk when none claims it; module files are written in parallel; the worker imports them while the client and CSS builds run; the watcher acts 10 ms after the last event | Use the disk only without plugins: a cold start of 7 to 8 s on the bench site |
| E27 | B | Owner's decision, 2026-12-22: the number of render workers grows with the work, and the config option `workers` sets the most | A fixed number: on the bench site one worker renders in 0.4 s and 23 in 0.95 s, while a site with slow `paths` needs many |
| E28 | S | `stato build` retries the swap of the output folder on Windows for a little over a second | Fail at once: Windows refuses the rename while another program has a file of the folder open, and two bench builds in a row failed that way |

## Design

### From a saved file to the browser

1. The watcher collects changes until 10 ms pass without an event, at most 50 ms, and compares each touched path with the size and time it last saw, giving lists of added, changed and removed files.
2. `site.update(changes)` decides how much to redo:

   | Changed | Work |
   | ------- | ---- |
   | The config, a file it imports, or `tsconfig.json` | Everything is opened again; `reload` |
   | A site module added or removed | The server graph is opened again with the new routes; `reload` when the route list changed |
   | A file in one of the three graphs | Incremental rebuild; the classifier picks the events |
   | A `.d.ts` file, or a `.ts` file no module imports | Every cached model is dropped, all is rebuilt and the worker is recycled; `reload` |
   | Any other watched file | The worker is recycled and the CSS is rebuilt when the site has plugins; `reload`. Nothing else is rebuilt |

3. The TypeScript session is told, the model cache drops what is stale, and the server graph rebuilds.
4. The client and CSS graphs rebuild together, on every such edit. A user plugin's `onLoad` therefore always runs again. The worker imports the new modules meanwhile, and switches to the new render entry only when all three succeeded, so pages keep coming from the last good build.
5. The classifier compares the new build with the last good one and the events go out.

Page requests wait for a rebuild in progress. An error thrown while a page renders belongs to that page: its request gets an error page, or the overlay when the dev client asked, and the next good fetch clears it.

### Events

`src/dev/events.ts` defines the payloads. Every payload has `server` (a value for this server process) and `version` (counted up by each good build).

| Event | Payload besides `server` and `version` |
| ----- | -------------------------------------- |
| `html` | none |
| `component` | `components: { id, url, code }[]`, `code` being the hash of E5 |
| `css` | `changes: { from, to }[]` |
| `reload` | none |
| `error` | `errors: { title, text }[]`; an empty list clears the overlay |

`error` is also the first event on every connection, so a page learns the current state and whether it missed a build. A page that did fetches itself again and applies the difference; a page from another server process reloads.

### The dev client

The page's one dev script is `entry.js?t=<n>`, where `n` names one served page. It imports `dev.js` and the page's chunks and passes on the HTML that was served. Before attaching anything, the client pairs each node of that HTML, parsed again, with the node in the document. Later diffs compare server HTML with server HTML and write to the paired node, so nothing a script added is touched.

Children are compared after removing the equal ones at both ends, so inserting an element does not move the state of its neighbours.

### Emitted code in dev

The client variant is the one of a build with these additions, all from one `dev` flag:

- `$find(…)` after the lookups, for each element rendered exactly once (`SS4004`).
- `$same(…)` for each binding, which runs the binding's own statement on a copy of the element and compares the two (`SS4001`).
- `$shown(…)` for each `hidden` binding, at attach and after a flush (`SS4003`).
- `$freeze([…])` after the state and at the start of the flush.
- A `signal` on every listener, and `return () => $stop.abort();`.

Without the flag the output is byte for byte what M1 wrote; the feature fixtures hold that.

### Source maps

`src/compiler/sourcemap.ts` turns the ranges the emitter copied into a version 3 map, one segment per word, so columns are exact. Generated text maps to the component's declaration. The plugin hands the map to esbuild inline, and esbuild joins it with its own.

## Target files

The rows marked M2 in the design, plus `src/dev/site.ts`, `src/dev/renderer.ts`, `src/dev/page.ts` and `test/browser/hot-reload.spec.ts`, `test/browser/edit-time.spec.ts` and `test/helpers/dev.ts`, `test/helpers/dev-site.ts`, `test/helpers/edit-time.ts`, `test/helpers/utility-css.ts` and `docs/tailwind.md`, which this milestone adds to it.

## Diagnostics and fixtures

| Code | Trigger | Near miss |
| ---- | ------- | --------- |
| `SS4001` | A binding that reads `navigator.userAgent` | The same text from a capture, with `style`, `class` and attribute bindings whose server text the browser writes differently |
| `SS4003` | A `hidden` binding on an element with an author `display` | The same binding with the `display` on its parent |
| `SS4004` | A marked `<div>` inside a `<p>` root, which the browser's parser moves out | The same inside a `<div>` root |

No feature fixture folder is added, as the design says.

## Tests for CSS plugins

They use a small stand-in plugin defined in the tests, not Tailwind. It loads a `.css` file that holds a marker, scans `src/` for class names of the form `u-red` and returns one rule per class, sorted.

| Where | Test |
| ----- | ---- |
| `test/build.test.ts` | The stylesheet a page links holds the rules of the classes used |
| `test/dev.test.ts` | A new class in a `.tsx` file updates the stylesheet and sends `css` |
| `test/dev.test.ts` | A `.tsx` edit that leaves the generated CSS unchanged sends no `css` |
| `test/dev.test.ts` | An error thrown or returned by the plugin is sent as `error`, the last good build stays served, and a fix clears it |
| `test/browser/hot-reload.spec.ts` | An edit that adds a class and its rule gives the page both, with no reload and with the state of the other components kept |

## Tasks

1. Record the decisions in `SPEC.md` and the design.
2. Dev ids, the `dev` flag of the client emitter, source maps, `--sourcemap`. Tests: `test/dev-emit.test.ts`, `test/output.test.ts`.
3. Warm client and CSS graphs, the model cache, the server graph under edits. Tests: `test/dev.test.ts`.
4. The renderer, the watcher, the classifier, `site.ts`. Tests: `test/dev.test.ts`.
5. The server, the dev client, the overlay, the checks, `stato dev`. Tests: `test/dev.test.ts` over HTTP, then `test/browser/hot-reload.spec.ts`, `dev-checks.spec.ts` and `parity.spec.ts`.
6. The edit-time test and the bench, measured.
7. Review, gate, documents.

## Gate

| Check | Expected | Observed |
| ----- | -------- | -------- |
| `npm run verify` on CI, Node 22.18.0 and Node 24 | passes | passed on both, run 50911868764 of pull request 5: 682 unit tests, 211 browser tests, none skipped but the bench, which `npm test` leaves out |
| Parity test, `stato dev` against `stato preview`, three browsers | same DOM | same DOM |
| Edit to updated browser on `examples/site`, 95th percentile | under 300 ms | markup 134 ms, component 116 ms, stylesheet 107 ms, on the owner's Windows 11 desktop; at most 80 ms on CI |
| Edit to updated browser on the bench site, 95th percentile (25.3) | under 300 ms | 193 ms without plugins, 220 and 226 ms with a utility CSS plugin and a plugin that sees every import, in two runs each, same machine; earlier runs of the same day gave up to 234 and 263 ms. The figures first recorded here, 211 to 248 ms, came from edits that returned to an earlier text, which the worker had already loaded; with a new text each time, before the parallel writes and the early import, an edit took about 335 ms without plugins and 380 ms with them to the event alone |
| Dev server cold start to first page on the bench site (25.3) | under 3 s | 1.1 to 1.6 s with and without plugins, same machine. One early run, on files written moments before, took 8.0 s; it could not be repeated |
| `Counter`, `Tabs` and page entry in a build | 260, 356 and 181 bytes, as in M1 | 260, 356 and 181 bytes |
| Codes with a trigger and a near miss | 3 of 3 | 3 of 3, in three browsers |
| The compiler process is killed between two edits | the next edit is applied | applied in 177 ms, by a new process |

## Review

A fresh-context readiness review of this file ran on 2026-12-21, before the build graphs were written. It gave 11 findings. All were accepted:

| Finding | Settled by |
| ------- | ---------- |
| `stato build` and `stato check` delete a running dev server's modules | E24; the watcher also ignores `<outDir>.stato-new` and `.stato-old` |
| Type-only imports leave stale compiled code | The model cache follows every import, type imports included |
| The worker switches builds before the build is known to be good | "From a saved file to the browser", step 4 |
| Failed rebuilds evict the last good modules from disk | A build with an error writes nothing to the module store |
| Render errors have no path to the overlay | "From a saved file to the browser", last paragraph |
| The session cannot be told of added or removed files | `session.changed` takes them and has the compiler read the project again |
| Old chunks attach to new HTML | The page's new chunks are loaded before its HTML is applied |
| `SS4001` misfires on `style` | Styles are compared as the browser parsed them |
| State is not frozen without a flush | In dev every component whose handlers assign state has a flush |
| `?explain` has no source for captures | Names come from the module model, values from `data-p` |
| Smaller gaps: `?nojs` origin, logging, non-HTML routes | `allow-same-origin`; the `paths` and recycle log lines; a non-HTML route runs every `paths` |

The finished diff was reviewed on 2026-12-21 through three separate lenses. Every finding was reproduced before it was fixed, and each fix has a test:

| Lens | Outcome |
| ---- | ------- |
| Correctness | 12 findings, all fixed: the error of a module no longer imported; a crash of the render worker; a folder replaced on Linux; the last good build's files deleted; two stylesheet imports swapped; changes behind type-only and client-only modules; page names that need encoding; a data file saved with a new module; a page asked for during a rebuild; the place of a syntax error; an element beside one a script inserted; a fixed check's warning left in the panel |
| Security | 4 findings, all low, all fixed: control characters from `/_stato/report` in the terminal; an event connection closed during start-up; the encoded page names above; `?nojs` on an error page |
| Over-engineering | 11 items; 8 applied. Kept: the wire types written on both sides of the browser project, the `SS4xxx` messages picked by name, which keeps their arguments typed, and two assertions in `test/dev-emit.test.ts` |

One final review of the whole diff followed. It confirmed the fixes above and gave 11 findings, all fixed: the direct lookup of imports never used from a lower-case drive letter; every `.json` edit rebuilding the site; an edit inside a `<template>` lost; a syntax error printed badly by `stato build` and twice by `stato check`; decisions missing from `SPEC.md` 28.2; figures for the open question measured only on a small site; documents that did not match the code; JavaScript modules not tracked; the cache invalidated after the session instead of before; the import walk repeated per module; and behaviour without a test.

### Known limits

- A plugin that changes esbuild's own resolve options (`resolveExtensions`, `preserveSymlinks`, `external`) puts every relative import on the slow path, about 6 ms each. So does an import through a `paths` alias of `tsconfig.json`, with or without plugins.
- A plugin's own time counts toward the targets: one that reads 200 files on each edit adds that time to every edit.
- **For the owner:** an edit to a file no build reads takes about 315 ms to a rendered page on the bench site, 338 ms at the 95th percentile, with or without plugins. That is over the target, because the new worker imports every module again. The bench does not time this kind of edit.
- A project opened through a link, such as a junction, takes that slower import path too.
- Each open page holds one connection for events, and a browser opens at most six to one host, so a seventh tab waits.
- `SS4002` is built in M3, with `$effect`.

## Walked

| Date | Commit | Walked by | Notes |
| ---- | ------ | --------- | ----- |
| 2026-12-21 | `bcff325` | Claude Code, in the owner's session, for the owner to confirm at merge | CI green on Node 22.18.0 and Node 24. The bench figures are from the owner's desktop. The question under "Open" and the first known limit wait for the owner |
