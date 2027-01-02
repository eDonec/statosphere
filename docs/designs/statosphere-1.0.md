# StatoSphere 1.0

*   **Author:** nader.zouauoi
*   **Status:** Draft
*   **Date:** 2026-11-21

--------------------------------------------------------------------------------

## Overview

StatoSphere is a build tool for websites. An author writes pages and components
in JSX and TypeScript. The `stato build` command turns them into plain HTML
files, plus one small script per interactive component. Each script is loaded
only by the pages that render its component. A page with no interactive
component gets no `<script>` tag at all.

The output is a folder of files. It must work on a server that does nothing
except return the bytes of a file for a path.

This document covers the 1.0 release: the compiler, the build and the dev
server, which are milestones M0 to M6 of SPEC.md section 26. Milestones M7 and
M8 (the policy tag, the manifest, budgets, the two extra output modes, source
packages, the test helpers and the docs) come after 1.0 and get their own
design. They appear below only where a 1.0 part must leave room for them.
`stato deploy` is not planned.

The behaviour of each feature is specified in [SPEC.md](../../SPEC.md) (Draft
0.2). Its section 3 is the glossary for terms such as live component, capture,
marker, flush, attach function and page entry. This document says how that
behaviour is built: which parts exist, how they connect, and which files hold
them. Where the two disagree, SPEC.md describes the intended behaviour and this
document must be corrected, except for the changes listed under "Changes this
plan makes to SPEC.md", which SPEC.md will be edited to match.

Nothing is implemented yet. One spike has been run, against the TypeScript 7.1
beta, to confirm the compiler can get the syntax trees and types it needs
(SPEC.md section 28.2).

## The Problem

A site that is mostly content needs very little script: a menu, a set of tabs, a
filter on a table, a cart badge. The author has three ways to add that script
today, and each has a cost.

1.  **Write the browser code by hand.** One file per widget, attached to
    server-made HTML through `data-` attributes. The script is small and loads
    only where it is used. The cost is that the markup and the script are two
    separate descriptions of the same widget. A selector in the script and an
    attribute in the markup can drift apart, and nothing reports it until a
    visitor clicks. Each widget also repeats the same DOM plumbing: find the
    elements, attach listeners, write the new state back.
2.  **Use a component framework with hydration.** The author writes one
    description, in JSX or a template. The cost is that the browser receives
    the framework's runtime and re-runs each component to rebuild what the
    HTML already shows. A page with one counter pays for the whole runtime.
3.  **Use an islands tool.** Static pages ship no script, and only marked
    components load. The cost moves but stays: each island still brings the
    runtime of the framework it was written in.

The gap is a tool where the author writes one description of a component, as in
option 2, and the browser receives what a careful person would have written by
hand, as in option 1.

StatoSphere fills that gap with a compiler. Site structure is known at build
time, so the compiler can work out, before the browser is involved, which
element each piece of state affects. It then writes direct DOM code for those
elements only.

**How well the problem is established.** The evidence is one earlier site
builder project by the same author. It used option 1 and ended with seven
hand-written behaviour files, a registry kept in sync by a test, and a list of
documented pitfalls. That is a real case, but it is one project. There are no
measurements of how often authors hit this problem, and no users asking for the
tool. The size figures in the goals are targets from hand-written examples and
have not been measured on compiled output.

## Goals

Each goal has a test that decides whether it is met.

*   **No script on static pages.** A page that renders no live component and no
    behaviour contains no `<script>` element added by the compiler. A
    `<script>` the author writes in JSX is the author's markup and is
    allowed. A test over all build output checks this.
*   **Small scripts for interactive components.** The reference components stay
    under their byte ceilings, minified and before compression: `Counter` 300
    bytes, `Tabs` 450 bytes, `AmbientVideo` 350 bytes, and a page entry for one
    eager component 200 bytes (SPEC.md section 25.1).
*   **No shared runtime.** No scheduler, dependency tracker or component tree
    reaches the browser. Shared helpers exist for five features only (client
    lists, URL checking, live props, live context, stores), and each is loaded
    only by pages that use that feature. A test over all build output fails if
    a page loads a helper for a feature it does not use, or if any script in
    the output comes from a package file other than those five helpers.
*   **Works on a file server.** The reference site passes its browser tests when
    served by `python3 -m http.server` and by `busybox httpd`, with no headers,
    redirects or rewrites configured.
*   **Readable without script.** With scripts disabled, every page of the
    reference site shows its initial state with all build-time content
    readable.
*   **Fast edit loop.** On a site of 200 components and 500 pages, the time from
    saving a file to the browser showing the change is under 300 ms at the 95th
    percentile. It is measured by `test/bench.test.ts` on the generated site,
    by hand with `npm run bench` on the owner's development machine. CI checks
    the same limit on the example site, in `test/browser/edit-time.spec.ts`.
*   **Repeatable output.** Two builds of the same sources, config and dependency
    versions produce byte-identical files.
*   **Errors over fallbacks.** Every construct the compiler cannot turn into
    direct DOM code is a build error with a stable code, a source location and
    a suggested fix. Each code has a test that triggers it and a near miss that
    does not.
*   **Two dependencies.** The published package depends on `esbuild` and
    `typescript` and on nothing else. A test reads `package.json` and fails on
    any other entry under `dependencies`. Nothing from the package runs in the
    browser except the code listed under "What runs in the browser".

## Non-Goals

*   **Client-side routing.** Every navigation loads a new document.
*   **Request-time rendering.** No server rendering per request, no streaming,
    no server functions. All rendering happens in `stato build`.
*   **Applications that are mostly client state.** Editors and dashboards are
    out of scope. A client framework fits those better.
*   **Live components inside lists built in the browser.** A row created in the
    browser cannot contain a component with its own state.
*   **Hydrating components from another framework.**
*   **A state library** with selectors, middleware or time travel.
*   **Markdown and MDX.** Not supported and not planned. `raw()` is an escape
    hatch that inserts trusted markup unchanged, in the way `innerHTML` does.
    It is not a content pipeline: markup passed to it gets no escaping, no link
    check, no `base` prefix, no `.html` rewrite and no policy hash.
*   **A deploy command.** The output is a folder. The hosting notes give the
    upload order for a bucket; no `stato deploy` is built.
*   **Image resizing and format conversion.**
*   **A plugin system.** The only extension point is a list of esbuild plugins
    for CSS and asset loading.
*   **Replacing an existing product.** StatoSphere is a standalone tool. It is
    not designed to be the rendering layer of the site builder project that
    motivated it.

## Open Questions

These can change the plan; "Risks and mitigations" says what is done about
each. The feature questions once listed here are answered in SPEC.md section
28.2.
Three earlier questions (the dev
worker's cost, how the worker loads the server code, and the lint rule) were closed
by spikes run for this plan.

*   **TypeScript 7.1 was a beta.** Closed in Milestone 13. The compiler depends
    on a programmatic API that first shipped in 7.1. The range is `^7.1.2`,
    stable releases only. There is no fallback to the TypeScript 6 API, because
    the two APIs are unrelated (Alternative D).
*   **The byte ceilings are unmeasured.** The example chunks in SPEC.md were
    written by hand. Compiled output may be larger. Milestone 1 is the first
    point where this is known.
*   **The estimate is rough.** About 31 weeks for one person for M0 to M6
    (SPEC.md section 26), with no allowance for the design being revisited
    after Milestone 1.

## Critical User Journeys (CUJs)

### CUJ 1: A static page ships no script

*   **Given**: A project with a layout and a page that use only static
    components.
*   **When**: The author runs `stato build`.
*   **Then**: The output folder contains one HTML file for the page and its
    stylesheet. The HTML has no `<script>` element. The build report shows 0
    bytes of script for the page.

### CUJ 2: One interactive component costs only its own script

*   **Given**: The site from CUJ 1, with a second page.
*   **When**: The author adds `<Counter start={5} />` to the second page and
    builds.
*   **Then**: The second page's HTML shows `5`, carries a page entry, and loads
    one chunk under 300 bytes. Clicking the buttons changes the number. The
    first page is byte-identical to its previous build.

### CUJ 3: The compiler refuses code it cannot compile well

*   **Given**: A component that changes state in place, such as
    `items.push(item)`.
*   **When**: The author builds, or saves the file while `stato dev` runs.
*   **Then**: The build fails with `SS1102`, the file, line and column, a
    one-line reason, and the fix `items = [...items, item]`. No output is
    written. In dev, the same message appears in an overlay and clears on the
    next good save.

### CUJ 4: An edit shows up without losing state

*   **Given**: `stato dev` is running and the browser shows a page with a
    counter at 7.
*   **When**: The author edits build-time text elsewhere on that page and
    saves.
*   **Then**: The text changes in the browser within the edit-loop target, the
    page does not reload, and the counter still shows 7.

### CUJ 5: The site works on a host that only serves files

*   **Given**: A built site and a server that only returns files and serves
    `index.html` for a folder, such as `python3 -m http.server`.
*   **When**: The author copies the output folder to that server.
*   **Then**: Every page and script works with no headers, redirects or rewrite
    rules configured, and so does every link written through an attribute.
    Links inside markup passed to `raw()` are the author's responsibility. A
    host that returns objects by exact key only, such as a bare bucket, needs
    `urls: "file"`. File names and link rewriting for that mode are built in
    M0; its browser run at host level 0 joins the test suite in M7.

### CUJ 6: A visitor without script can read the page

*   **Given**: A built page with tabs, and a browser with scripts disabled.
*   **When**: The visitor opens the page.
*   **Then**: All build-time content is readable. Controls that need script are
    hidden by the site's CSS until the component's root has `data-enhanced`.

## Technical Plan (Architecture)

SPEC.md defines what each feature does. This section defines the parts that
produce that behaviour and how data moves between them.

### The parts

StatoSphere is one npm package. At run time it uses one main process, two
child processes that run third-party programs (the TypeScript compiler and
esbuild), and one or more worker threads.

```text
 main process (Node)
 ┌──────────────────────────────────────────────────────────────────────┐
 │  CLI ── config ── router                                             │
 │                                                                      │
 │  compiler                                                            │
 │   ├─ TypeScript session ◄────► TypeScript 7 compiler (child process) │
 │   ├─ analyse  ──► module model (cached per file)                     │
 │   ├─ emit-server ─┐                                                  │
 │   └─ emit-client ─┤                                                  │
 │                   ▼                                                  │
 │  build ── esbuild plugin ◄───► esbuild (child process)               │
 │   │        server graph, then client graph, then CSS                 │
 │   │                                                                  │
 │   ├─ render pool ◄── messages ──► render worker(s) (worker threads)  │
 │   │                               load the server modules, run       │
 │   │                               `paths`, return HTML + usage       │
 │   ├─ page finaliser: entry script, head tags, CSP, link check        │
 │   └─ writer: fresh output folder, manifest, report                   │
 │                                                                      │
 │  dev server: HTTP, file watcher, change classifier, event stream     │
 └──────────────────────────────────────────────────────────────────────┘
```

| Part               | Job                                                                                   |
| ------------------ | ------------------------------------------------------------------------------------- |
| CLI                | Parses the command and flags, loads config, calls one command function                |
| Router             | Maps files under `src/pages/` to routes; holds redirects                              |
| TypeScript session | Keeps one project open in the TypeScript 7 compiler; returns syntax trees and types   |
| Analyse            | Turns one module's syntax tree and types into a module model, plus diagnostics        |
| Emit-server        | Writes the module variant that returns HTML strings                                   |
| Emit-client        | Writes the module variant that holds one attach function per live component           |
| esbuild plugin     | Hands the right variant to esbuild for each file; defines the virtual modules         |
| Render pool        | Owns the render workers; sends them `paths` and `render` requests                     |
| Render worker      | Imports the server modules and runs them                                              |
| Page finaliser     | Completes each page's `<head>`, checks links and budgets                              |
| Writer             | Writes the output folder, the manifest and the report                                 |
| Dev server         | Serves pages and chunks from memory, watches files, pushes update events              |

### The compiler

The compiler has three stages. Only the first talks to TypeScript.

**1. TypeScript session.** One object wraps the `typescript/sync` API. It opens
the project's `tsconfig.json` once and keeps it open. It offers four calls:
give me the syntax tree of a file, give me the types of these nodes in one
request, tell the compiler this file's text changed, and close. The API runs
the compiler in a child process, so every call is a message. Analyse therefore
collects all the nodes it needs types for in a module and asks once. If the
child process exits, the session starts it again, reopens the project and
repeats the request once. A second exit on the same request is an error that
names the file, so a request that always crashes the compiler cannot loop.

**2. Analyse.** Input: one module's syntax tree, and types on request. Output:
a **module model**, a plain data structure that both emitters read. For each
component it records:

*   state variables, derived constants, live props, refs, client functions,
    effects and `$client` bodies, each with its source range;
*   every binding, with the element it sits on, what it writes (attribute,
    property, text, branch, list, live prop pass) and which state it reads;
*   every handler, with its event, its element and its delegation decision;
*   every capture, with the fields to serialise and where they are written;
*   the marker number of each marked element;
*   conditional branches and lists, with their nesting;
*   the flush plan: one bit per state variable and one group per dependency
    mask.

SPEC.md rules numbered `SS1xxx` are checked here, with four exceptions.
`SS1010` and `SS1011` need only the syntax tree, or from M3 the model for a
tag held in a variable, and are reported by emit-server, which exists a
milestone before analyse. `SS1120`
depends on what a component outputs and is reported during render, as SPEC.md
section 20 says. The code ranges are: `1xxx` compile errors, `2xxx` errors
found while rendering, `3xxx` warnings, `4xxx` dev run-time checks.

Analyse needs a few facts about other modules: whether an imported component
is live, which of its props follow state, whether an imported name is a
store or a context. Each module therefore also produces a small **facts**
record holding those answers. Which props follow state is the one fact a
module's own syntax does not hold: it depends on what every parent passes, so
the plugin reads it from the syntax of all the modules the pages reach before
it compiles the first one (Alternative Y). M1 reads no fact across modules. M3 builds the facts
record, because `SS1210` is the first rule to read one. A module's facts are
read from its syntax tree alone. Reading the other module's model instead
would need types, and two modules that import each other would wait for one
another. Analyse is synchronous and the plugin's resolver is not, so the
plugin resolves a module's imports first, reads the facts of each, and hands
analyse a map from import specifier to facts. In M1 the models of
a build sit in one map that the server graph creates and returns, and the
client build reads it, so no module is analysed twice.

The model is cached by file path. It is recomputed when the file's own text
changes or when any module it imports, directly or through other modules,
changes. Facts alone are not a safe key, because analyse also reads types that
come from other modules' bodies, such as the inferred return type of an
imported function. A change to `tsconfig.json` or to an ambient declaration
file drops every cached model. A one-shot build analyses each module once and
needs no cache, so the cache is built with the dev server in M2. A module that
writes `load` on a component reads facts, so the cache treats it as it treats
a module with a live component. The files that relative imports name on disk are
kept beside it, until a file is added or removed.

A tag held in a variable (SPEC.md 7.1) is a host element or a component by its
type. `analyse/tags.ts` adds each tag that is not a lower-case name to the
module's one batched type request and records, per tag, the member names or
that it is a component. It detects `SS1013`. The other stages and both
emitters ask the model whether a tag is a host element; the test by spelling
in `ts/nodes.ts` stays for lower-case names only.

**3. Emit.** Each emitter takes the model and the original source text and
writes new source text. It copies the author's code by source range and
inserts generated code around it. It does not rebuild code from the syntax
tree. The output is TypeScript without JSX; esbuild strips the types. Each
emitter also returns a source map built from the ranges it copied, so esbuild
can chain it.

*   **Emit-server** turns JSX into string concatenation with escaping calls,
    replaces `$state(x)` and `$derived(x)` with `x`, drops handlers, effects
    and `$client` bodies, and writes markers and captures into the HTML it
    produces. Every component gains a hidden second parameter, the render
    context. From M3 a live component also gains a hidden third parameter, the
    load strategy of its usage, which `$c` writes on the root as `data-l`. It
    is not a field of the render context, because a child rendered before its
    parent's root would read its parent's strategy. The name of a tag held in
    a variable is written through the render helper `$n`.
*   **Emit-client** replaces each live component with an attach function and
    keeps the module-scope code those functions use.

### The esbuild plugin and the three graphs

One plugin serves three esbuild builds. It is created per build with a mode.

| Build  | Entries                                                                    | Plugin returns for a `.tsx` file | Output                          |
| ------ | -------------------------------------------------------------------------- | -------------------------------- | ------------------------------- |
| Server | The render entry, plus every page, layout and component module on its own  | The server variant               | One hashed ESM file per module, in the cache folder |
| Client | One per live component and behaviour that some page rendered               | The client variant               | Hashed chunks, held in memory   |
| CSS    | One per component stylesheet and one per layout chain, or one for the site | Nothing; CSS only                | Hashed stylesheets              |

The server build runs first. While it runs, analyse registers every live
component and behaviour it meets. The client build's entries are the
registered components that some page rendered, taken from the usage records,
so it runs after render and before finalise: a component no page renders could
otherwise move a helper into a shared chunk that a rendered page then loads.
`stato check`, which does not render, builds an entry for every registered
component. The CSS build uses the list of stylesheet imports recorded per
module and runs before render.

The plugin also defines virtual modules: one entry module per live component
that re-exports its attach function, the render entry that maps routes to page
modules, and the internal helpers (`reconcile`, `safeUrl`, live props, live
context, store), which resolve to files inside the package.

**Behaviours.** A `.client.ts` import in the server graph loads a stub whose
default export is the behaviour reference, because the file's code must never
run at build time (SPEC.md 14). The behaviour has an entry in the server
graph's registry, so the fifth-letter rule of SPEC.md 16.5 covers its id. In
the client graph it is an entry like a live component, and that entry calls
the file's default export with the root and the parsed props.

**The server build keeps modules apart.** It does not produce one bundle.
Every server-variant module is an entry point, and esbuild's code splitting
writes each module's code to its own file, named with a hash of its content
and of the files it imports. The files go to a cache folder inside the
project, `node_modules/.cache/statosphere/`, or in dev
`node_modules/.cache/statosphere-dev/<port>/`, because a build removes the
first when it ends. A render worker imports the
render entry from there by file URL. Node loads the files as it loads any file
in the project, so package imports resolve with no custom loader and stack
traces show real paths.

The reason is what happens on an edit. A module that did not change, and
imports nothing that changed, keeps its file name. Node has already loaded
that file and does not load it again. An edit therefore reloads the edited
module and the modules that import it, up to the pages, and nothing else.
Module-scope data in unchanged modules is not copied, and a class defined in
an unchanged module stays the same class.

After each rebuild the build writes only the files that are new, and deletes
files that none of the three newest versions use. It deletes the folder when
it ends. Client chunks and stylesheets are held in memory.

The spike compared this with one bundle per rebuild. On a site with heavy
module-scope work, an edit took 56 ms instead of 175 ms at the 95th
percentile, and the worker's heap after 50 edits was 175 MB instead of
3430 MB. On a light site it took 50 ms instead of 31 ms, because an edit
writes and loads about 15 small files (Alternatives K and Q).

### Rendering in worker threads

A dynamic route's page module exports a `paths` function (SPEC.md 6.2). The
author writes it. It runs at build time, decides which pages the route
produces, and returns one `{ params, props }` entry per page. It may read
files or fetch data, so it can be slow.

The server modules never run in the main process. A **render worker** imports
them and answers three requests:

| Request             | Returns                                                                |
| ------------------- | ---------------------------------------------------------------------- |
| `paths(route)`      | The params of each entry; the worker keeps the `props`                 |
| `render(page)`      | The page's HTML and a usage record                                     |
| `renderFile(file)`  | The text or bytes of one file of a non-HTML route such as a sitemap    |

A worker holds no site-wide knowledge of its own, so two things reach it in
messages. The `load` request carries the site's `site`, `base` and `urls`
values, which the URL helper needs during render. The `renderFile` request
carries the list of every built page, which SPEC.md 6.5 passes to the route's
function as `routes`, with the first file each worker renders. The main process
builds that list from the `paths` answers of all workers, in route order and
then in `paths` order, and sends `renderFile` requests only after every `paths`
request has been answered. A non-HTML route with no param can therefore render
in any worker. One with params renders its files in the worker that ran its
`paths`, as a dynamic page does, because the `props` stay there and are passed
by reference.

The **usage record** is everything the main process needs to finish the page:
which live components rendered and with which load strategy, which stylesheet
modules were used, the hoisted `<Head>` content, every internal link and its
source attribute, the captures written, and any `SS2xxx` error found during
render. From M3 `Usage.components` holds one entry per pair of id and load
strategy the page rendered, and only the chunks an eager root loads are
preloaded and counted as eager script.

**Branches, behaviours and tags in render.** From M3 three helpers write what
depends on a value or on a component's output:

*   `$b` in `src/render/branch.ts` renders a branch. It receives both
    renderings as functions of a branch context, wraps the inactive one in its
    template, marks a component branch's element, and reports
    `SS1120`. It reads tags with a small scanner in `src/render/scan.ts`, not
    with an HTML parser.
*   `$use` in `src/render/behaviour.ts` writes the attributes of a behaviour's
    root. The same file holds the reference type.
*   `$n(value, members, $file, position)` in `src/render/html.ts` writes
    the name of a tag held in a variable, after checking the value against the
    members of its type; `position` is `"line:column"`, since a render error
    has no source text to count lines in. `$e(name, ...parts)` writes the
    element around it, so the tag expression is evaluated once.

**Where `paths` results live.** In the worker that ran the function. Props are
passed to the page by reference and are never copied, as SPEC.md 6.2 requires.
Only the list of params crosses to the main process, which needs it to name the
output files.

In `stato build` the pool grows with the work. Each worker imports the whole
site, so on a quick site a second one costs more than it saves: rendering the
generated site took 0.4 s with one worker and 0.95 s with 23. The pool opens
one worker, or one per dynamic route up to four, because a dynamic route cannot
move once its `paths` has run. While routes still wait after as long as the
first load took, it doubles, up to the `workers` option. A free worker takes
the next waiting route, dynamic routes first. All
pages of a dynamic route render in the worker that ran its `paths`, so
`paths` runs once per build. Work is uneven when one route holds most of the
pages. The result does not depend on which worker rendered a page: `$id()`
counts per page, and component ids come from a hash of the component's path
and name.

In `stato dev` the pool holds one worker, and it stays alive across rebuilds.
After each rebuild the worker imports the new render entry, which loads only
the module files that are new. The worker keeps each route's `paths` result
together with the page module that produced it, and reuses the result while
that page module is still the loaded one. A page module is replaced when its
own file, or anything it imports, changes. `paths` then runs again, with the
new code, so a stored result is never rendered by a different copy of the
module that made it.

A worker cannot unload code it has loaded. The old copy of each edited module
therefore stays in memory until the worker is **recycled**: ended and replaced
by a new one. The pool recycles the worker after 50 rebuilds or when its heap
passes 512 MB, whichever comes first. A recycle also ends a worker that has
not answered a request for 30 seconds. In the spike's heaviest case the heap
reached 175 MB after 50 edits, so the heap limit is a guard and the rebuild
count is what normally triggers a recycle.

Four consequences follow:

*   Editing a component that a dynamic route's page renders replaces that
    page module, so its `paths` runs again on that edit. A `paths` function
    that does slow work on every call makes those edits slow. The remedy is
    the pattern of SPEC.md 12.1: load the data in a separate module and keep
    the promise at module scope. That module is not replaced by an edit to a
    component, so the data is loaded once and `paths` returns at once. The dev
    server prints the time of any `paths` call over 100 ms with this advice.
*   The first request after a recycle runs `paths` again and reloads all
    module-scope data.
*   Timers and open handles started by user modules at module scope pile up
    between recycles, one set per copy of an edited module.
*   A file that site code reads from disk at run time, such as a folder of
    content, is not part of the import graph. The watcher therefore treats any
    change to a project file outside the import graph, the output folder and
    `node_modules` as a change to the site's data: the worker is recycled and
    the browser gets `reload`. Recycling, not only dropping `paths` results,
    is needed because the data may be held at module scope. This is slower
    than it needs to be and never shows stale content. When the site has
    `esbuildPlugins` the CSS is rebuilt too, while the new worker loads the
    site, because a plugin may scan such a file for class names.

### Finishing a page without an HTML parser

The build never parses the HTML it wrote. Three mechanisms make that possible:

*   **The head.** Emit-server knows where the root layout's `<head>` is in the
    source. It writes a placeholder after the charset and viewport tags. The
    page finaliser replaces the placeholder with the policy tag, the hoisted
    head content, the stylesheet links, the preloads and the page entry.
*   **Links.** The helper that writes `href` and `src` attributes during render
    applies `base`, rewrites to the `.html` form when `urls` is `"file"`, and
    records the link in the usage record. Link checking reads that record.
*   **Policy hashes.** The finaliser hashes the inline scripts it wrote itself.
    An inline `<script>` or `<style>` written by the author is recorded by
    emit-server at the point it is rendered.
*   **Document order.** `async` components finish in any order, but `$id()`
    numbers and `<Head>` contributions follow document order (SPEC.md 6.4,
    7.6). During render, `$id()` and `<Head>` each write a short token into
    the HTML. When the page's HTML is complete, the worker reads the tokens
    from left to right, numbers the ids, merges the head contributions in
    that order and removes the tokens. The contract "Render helpers and
    emitted code" gives the token format.

The page entry is generated from the usage record: static imports for eager
components, and only the loader code for the strategies that page used.

### The dev server

```text
 file saved
     │
     ▼
 watcher ──► TypeScript session: text changed
     │
     ▼
 server build (incremental); the CSS build beside it
     │
     ▼
 client build (incremental), CSS build again if the module imports changed;
 the render worker imports the new modules
     │  all three succeeded
     ▼
 render worker switches to the new version
     │
     ▼
 change classifier ──► event stream ──► dev client in the browser
```

The **change classifier** decides which event to send by comparing hashes
before and after the rebuild:

| What changed                                    | Event       |
| ----------------------------------------------- | ----------- |
| A component's server variant, or a page's data  | `html`      |
| A live component's client chunk                 | `component` |
| A stylesheet                                    | `css`       |
| Config, the route list, the root layout's shell | `reload`    |
| Any diagnostic                                  | `error`     |

A page request renders that one page through the worker and finalises it the
same way a build does. Client chunks and stylesheets are served from memory.
The dev client diffs the previous server HTML against the new one in the
browser, using the browser's own parser.

The watcher uses `node:fs`: recursive watching on Windows and macOS, one
watcher per folder on Linux. No watcher library is added.

### Test helpers and the register hook (after 1.0)

Both arrive with M8. They are described here because they reuse the compiler
stages unchanged.

*   **`statosphere/test`** exposes `render`, which calls the same compiler and
    runs the server variant in the test's own process, and `attach`, which runs
    a component's client variant on an element the test supplies.
*   **`statosphere/register`** is a Node module hook for an author's own test
    runner. It compiles `.tsx` files on import with the same analyse and emit
    stages, using one TypeScript session for the process. It is a different
    hook, and the build itself uses none. Node calls the hook synchronously and
    esbuild's plugins are asynchronous, so the compiler runs in a worker thread
    that the hook waits for. The worker bundles from the test file with the
    server plugin to find and compile what it reaches, and the hook gives Node
    each module by itself, so a module keeps its own URL.

### What runs in the browser

Four kinds of code reach the browser from a build. The page finaliser writes
the page entry. The client build produces the other three: the attach
functions emitted from the site's own components, the site's own behaviour
files, and the helper modules a page's components import. The helpers are the
only hand-written package code that reaches the browser. They are plain
modules with no state at module level apart from one `WeakMap` each in the
live props and live context helpers. In dev, the dev client, the overlay and
the run-time checks are added.

### Changes this plan makes to SPEC.md

Each row is a decision of the owner, who is the author of both documents.
SPEC.md is edited to match in M0.

| SPEC.md says                                                         | This plan needs                                                                                              |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| 17.1: the server and client builds run in parallel                   | The client build starts after the server build, because its entry list comes from it                         |
| 18.1: `paths` results are cached until a file they depend on changes | Cached until the route's page module or anything it imports changes, any project file outside the import graph changes, or the worker is recycled |
| 18.1: "Two esbuild contexts"                                         | Three contexts: server, client and CSS                                                                       |
| 24: "the two esbuild builds"                                         | Three builds: server, client and CSS                                                                         |
| 24: public entry points are `statosphere`, `/test` and `/register`   | Adds `statosphere/jsx-runtime`, types only                                                                   |
| 24: development adds a browser test driver "and nothing more"        | Also adds Biome as the linter                                                                                |
| 24: `jsx.d.ts` is generated "from web platform data"                 | Generated from TypeScript's DOM library, with a hand-kept exception table                                    |
| 24: the repository tree                                              | Gains `test/`, `scripts/`, `lint-rules/` and `src/compiler/ts/`                                              |
| 5.3: the config loads "through the same esbuild pass as the site"    | The config is bundled on its own, before the site's builds                                                   |
| 26: Milestone 1 covers "diagnostics 10xx to 11xx"                    | Each code is built in the milestone that builds its feature                                                  |
| 26: if 7.1 is not stable, "the work pins the beta"                   | A range that admits betas and release candidates but no nightly build; the owner follows each beta           |
| 18.1: rebuilt output is "held in memory"                             | The server modules are written to a cache folder, one file per module; client chunks and stylesheets stay in memory |
| 17.2: file names such as `counter-4f1a2b3c.js`                       | The hash is esbuild's own: eight characters, upper-case letters and digits                                   |
| 28.2: "2 to 3 ms from an edit to fresh types"                        | About 12 ms at the 95th percentile, of which 2 to 3 ms is the type query                                     |
| 17.1, steps 3 and 5: the server graph is one bundle                  | One file per module with a content hash in its name, so an edit reloads only what changed                    |
| 23.2: expected fixture files `server.js` and `client.js`             | `server.ts` and `client.ts`: the emitters' own output before esbuild                                         |
| 26: 1.0 is M0 to M8, about 38 weeks                                  | 1.0 is M0 to M6, about 31 weeks; M7 and M8 follow                                                            |
| 19.4, 5.4 and `SS2070`: `stato deploy`                               | Removed. Section 19 keeps the upload order as guidance for any tool                                          |
| 24: public entry points                                              | Also adds `statosphere/render`, which emitted server code imports. It is internal and site code must not import it |
| 6.5: `routes` "lists every built page", with no entry shape          | Each entry is `{ route, url, params }`: the route pattern, the page's URL with `base` applied in the link form of the `urls` mode, and its params. Entries are in route order, then `paths` order |
| 7.6: `$id()` gives `s1`, `s2`, … "in document order"                 | Document order is the order in which the ids first appear in the page's HTML. An id that is never written into the page is numbered after those that are, in call order |
| 6.1: the output column covers `urls: "directory"` only               | Gains a column for `urls: "file"`: `index.html`, `about.html`, `blog/index.html`, `blog/<slug>.html`, `docs/<a>/<b>.html`, `404.html`, and non-HTML routes unchanged. A page link is rewritten to `/` plus that file name, so `/` becomes `/index.html` and `/blog/` becomes `/blog/index.html`. A query string and a fragment are kept |
| 6.2: the build percent-encodes a param "in file names and links"     | A file name holds the param as written; only links are percent-encoded. A file server decodes the request path before it looks the file up, so an encoded file name would never be found |
| 6.2, 20: `SS2003` is two `paths` entries with the same params        | `SS2003` also covers a page or a file whose output file is the output file of another route. Paths that differ only in case are one output file |
| 6.1, 20: `SS2001`, "the same route"                                  | Two files have the same route when their route patterns are equal once every param name is replaced by one placeholder: `about.tsx` and `about/index.tsx`, or `[slug].tsx` and `[id].tsx` in one folder |
| 6.3, 20: `SS2004`, a root layout that "renders no" `<html>`, `<head>` or `<body>` | The three elements must be written in the root layout file itself, with `<html>` as the outermost element. A `<head>` rendered by a component the layout calls is `SS2004` |
| 6.6: an internal link must match a "route, public file or redirect"  | It must match a page, any other file the build writes (a non-HTML route, a file under `assetsDir`, `404.html`), a public file or a redirect. The query string and the fragment are removed before the comparison, and a fragment is not checked |
| 7.2, 20: `SS1010` names `className` and `htmlFor`                    | `SS1010` is any name in the table of React attribute names in `src/compiler/html-tables.ts`, on a host element. A prop passed to a component is never `SS1010`. A name with an upper-case letter that is not in the table is left alone, because SVG has such attributes |
| 5.4: `stato preview` flags have no defaults                          | `--port` 4173, `--host` `localhost`, `--level` 1                                                             |
| 17.7: "`--report json` writes the same data"                         | It prints one JSON document to standard output in place of the text report: `{ "pages": [{ "url", "file", "htmlBytes", "scriptBytes", "scriptGzipBytes", "chunks", "captures" }] }`, pages in route order. Everything else the build prints goes to standard error |
| 26: M7 covers `urls: "file"` and "report"                            | Both are built in M0, because the reference hosts and the gate need them. M7 adds budgets and captures to the report |
| 26: the exit tests of M7 and M8 say "deploys"                        | M7: "The example site, using one source package, runs at host levels 0, 1 and 2". M8: "A new user builds the tutorial site from the docs alone and uploads it by hand" |
| 5.3, 19.3, 24: other mentions of `stato deploy`                      | Removed with it: the `deploy` option row in 5.3, "`stato deploy` skips it" in 19.3 and the `deploy/` folder in the tree of 24 |
| 24: development adds a browser test driver "and nothing more"        | Also adds `@types/node`, types only. `tsc` cannot check code that imports `node:fs` without it               |
| 5.3: no option for the number of render workers                       | `workers`, by default `"auto"`: the most a build opens, the number growing with the work                    |
| 16.7: maps of build-time code stay in the build's cache               | Made in memory when an error needs them. esbuild counts a map in the hash of a file name, so a stored one would make dev reload modules whose lines only moved |
| 23.1: what `render`, `attach` and the hook do in detail               | Written out in 23.1 by M8                                                                                    |
| 26: a refusal names the milestone that builds the construct           | From M8 it says that the construct is not supported                                                          |

### How the plan maps to the milestones

| Milestone | Parts built                                                                                         |
| --------- | --------------------------------------------------------------------------------------------------- |
| M0        | CLI, config, router, TypeScript session, emit-server for static JSX, server and CSS builds, render pool, page finaliser, writer |
| M1        | Analyse, the module model, emit-client, the client build, the page entry, `stato check`             |
| M2        | Dev server, watcher, change classifier, dev client, source maps                                     |
| M3        | Tags held in a variable, branches, refs, effects, `$client`, load strategies, behaviours, `stato explain`                    |
| M4        | Projections, data islands, type-based capture narrowing, control bindings                           |
| M5        | Client lists, the `reconcile` and `safeUrl` helpers, `$resource`                                    |
| M6        | Live props, contexts, stores and their helpers                                                      |
| M7 (after 1.0) | Policy tag, manifest, redirect stubs, the level-0 browser run of `urls: "file"`, `scripts: "inline"`, budgets, source packages, source maps for build-time code |
| M8 (after 1.0) | Test helpers, the register hook, docs                                                          |
| M8B (after 1.0) | Native speed: the client-list emitter and `reconcile`, against js-framework-benchmark |
| M9 (after 1.0) | Fast edits: the surface of a module, CSS beside the server build in dev, the resolve hook of the render worker |
| M10 (after 1.0) | The library build and its manifest, `renderPage`, JSX outside a component, the test hook under Vitest |
| M11 (after 1.0) | `mount`: the patching, disposing and recording of the dev client, shared with an editor; removable client chunks |
| M12 (after 1.0) | What the port of litetile showed to be missing, in files that exist: the attributes that take the words `true` and `false` (`src/compiler/html-tables.ts` and the four writers of attributes), and the file of a `.js` import found without esbuild (`src/compiler/plugin.ts`) |
| M13 (after 1.0) | TypeScript 7.1.2, the release process and the pages of the diagnostics |
| M14 (after 1.0) | A component as the root of a live component, live components in branches, state kept across hot reload |
| M15 (after 1.0) | `stato guide` and its text, `stato check` over every module with all its errors, `SS1020`, `SS1151` and `SS1900`, `AGENTS.md` here and in new sites, the task that ten fresh agents build |

1.0 ends with M6. Until M8, the only documentation is `README.md` and the
diagnostic messages.

## Alternatives Considered

These alternatives come from the design discussion that produced SPEC.md Draft
0.2 and from the review of this plan. "The owner" is the author of both
documents. Where the owner chose between options, the entry records the
decision and the trade-off that was accepted. These decisions are closed
unless an entry says it is open.

### Alternative A: Use an existing islands tool with a component framework

*   **Pros**: Exists today. Static pages already ship no script. Large
    ecosystems, including Markdown and image handling.
*   **Cons**: Each island loads the runtime of the framework it is written in
    and re-runs the component in the browser to take over the HTML.
*   **Reason for Rejection**: It does not meet the "no shared runtime" goal. A
    page with one counter still pays for a runtime. This is the gap the project
    exists to fill, so accepting it means not building the project.

### Alternative B: Hand-written behaviour files only

*   **Pros**: No compiler to build. Output is as small as the author makes it.
    Proven in the site builder project that motivated this work.
*   **Cons**: Markup and script describe the same widget twice and can drift
    apart. Every widget repeats the same DOM plumbing.
*   **Reason for Rejection**: It is the problem statement. It is kept as the
    escape hatch (behaviours, SPEC.md section 14) for third-party widgets and
    for anything the compiler refuses.

### Alternative C: A compiler written in Rust, or a separate fast parser

*   **Pros**: Full control over parse speed. No dependency on a TypeScript API
    that is still in beta.
*   **Cons**: A parser alone gives no types, and the compiler needs types for
    capture narrowing and serialisation checks. A third dependency, or a second
    codebase in another language.
*   **Reason for Rejection**: A spike on `typescript@7.1.0-beta` showed the
    TypeScript 7 API returns what the compiler needs, with about 12 ms at the
    95th percentile from an edit to fresh types for a module, on a generated
    project of 200 components. Speed was the only reason to consider Rust, and
    the measurement removed it. This is revisited if that figure passes 50 ms
    on the reference site.

### Alternative D: Use whichever TypeScript version the project has installed

*   **Pros**: One copy of TypeScript in the project. Works for projects on
    TypeScript 6.
*   **Cons**: The TypeScript 6 and 7 APIs are unrelated. Supporting both means
    two front ends for the compiler, each with its own syntax tree types.
*   **Reason for Rejection**: StatoSphere carries its own `typescript` 7.1
    dependency instead, and the project's own version can be 6 or 7. One front
    end is built, not two.

### Alternative E: Plain `const` declarations that are reactive when they read state

*   **Pros**: Nothing extra to type. Looks like ordinary JSX component code.
*   **Cons**: A reader cannot tell a live value from a build-time one. Turning a
    value into state silently turns every declaration downstream of it into
    browser code, which starts shipping helpers and data with no visible
    change at those lines.
*   **Reason for Rejection**: The owner chose explicit `$derived`. The silent
    shipping case conflicts with two stated principles: pay only for what you
    use, and refuse what cannot be compiled well.

### Alternative F: Render both branches of a conditional and toggle `hidden`

*   **Pros**: No node is ever moved or created. Simplest generated code. This
    was the original design in SPEC.md Draft 0.1.
*   **Cons**: The inactive branch is evaluated at build time and in every
    flush, so `{error && <p>{error.message}</p>}` throws while `error` is
    empty. TypeScript's narrowing tells the author the code is safe.
*   **Reason for Rejection**: It throws on `{x && <p>{x.field}</p>}` whenever
    `x` is empty. The owner chose that inactive branches ship in a `<template>`
    and move in and out. The trade-off accepted was that a branch cannot
    contain a live component. Milestone 14 lifted it: the page entry of a page
    with such a branch watches the document and attaches a root when it arrives.

### Alternative G: Refuse state passed to a child component

*   **Pros**: No channel between components, so no helper module and no
    subscription path. Components stay fully independent.
*   **Cons**: Common cases such as a badge or an icon that depends on parent
    state must be written as host elements inside the parent.
*   **Reason for Rejection**: The owner chose live props, a one-way channel from
    parent to child. A middle option, inlining static children into the parent,
    was also declined. The trade-off accepted is one
    more shared helper. The `Live<T>` marker that a child first had to declare
    is gone (Alternative Y).

### Alternative H: Import the server bundle into the main process

*   **Pros**: Fewest moving parts. Ordinary stack traces. Props pass by
    reference with no copying.
*   **Cons**: Node cannot unload an imported module. Each rebuild in dev leaves
    the previous module graph and its data in memory, and a hang in user code
    hangs the dev server.
*   **Reason for Rejection**: The owner chose a worker thread, so a hang in
    user code cannot hang the dev server and memory can be freed by replacing
    the worker. A third option, Node's `vm` modules, was also declined; it
    depends on an experimental API. The worker is long-lived (see Alternatives
    I and J), so old copies of edited modules stay in memory until it is
    recycled.

### Alternative I: Keep `paths` results in the main process and copy them

*   **Pros**: Results survive any number of worker replacements, so `paths`
    reruns only when its own code changes.
*   **Cons**: Props cross a thread boundary. They must survive a structured
    clone, so functions are refused and class instances lose their methods.
*   **Reason for Rejection**: The owner chose this first, then reversed it
    because it contradicts SPEC.md 6.2, which passes props by reference. Props
    now stay in the worker that produced them.

### Alternative J: A new worker for every rebuild

*   **Pros**: Memory is fully freed on every edit. No recycle rule to tune.
    Stored props never outlive the modules that made them, so `instanceof`
    holds. The spike measured it at about 30 ms slower per edit than a
    long-lived worker, and still under 240 ms in the heaviest case tried.
*   **Cons**: With props held in the worker, every server edit reruns `paths`
    for the page being viewed, which contradicts SPEC.md 18.1 and misses the
    300 ms goal when `paths` is slow.
*   **Reason for Rejection**: The owner holds the 300 ms goal as fixed, and
    this option misses it whenever `paths` is slow. The long-lived worker that
    is recycled stays. The trade-off accepted is memory that grows between
    recycles and a slow first edit after each one. With one file per module
    the long-lived worker measured 50 to 56 ms for its part of the loop, less
    than a new worker per rebuild in the heavy case, and class identity holds
    without replacing the worker.

### Alternative Q: One server bundle per rebuild

*   **Pros**: One file to write and load. About 20 ms faster per edit on a
    site with little module-scope work. This was the plan before the spike.
*   **Cons**: Every rebuild loads the whole site again. The worker keeps one
    copy of all module-scope data per rebuild: 3430 MB after 50 edits in the
    spike's heavy case, against a 512 MB recycle limit. A stored `paths`
    result is rendered by a newer copy of its own classes, so
    `props instanceof SomeSiteClass` fails after an edit.
*   **Reason for Rejection**: The owner found the memory use excessive. One
    file per module removes the cause: 175 MB in the same case, a faster edit
    there, and no class-identity limit. The trade-off accepted is about 20 ms
    per edit on light sites, some hundreds of small files in the cache folder,
    and `paths` rerunning when a component its page renders is edited.

### Alternative K: Keep the server bundle in memory and load it through a module hook

*   **Pros**: No disk write and no folder to clean up. Matches SPEC.md 18.1 as
    written.
*   **Cons**: A custom loader that must match Node's resolution of external
    packages. Stack traces show made-up URLs. `module.registerHooks` is marked
    "active development" in Node 22, which is the reason `vm` modules were
    declined.
*   **Reason for Rejection**: The owner asked for a measurement before
    choosing. The spike found the cache folder 1 to 10 ms slower per edit, with
    a disk write under 2 ms, on Windows. That is too small to pay for a custom
    loader. Linux was not measured; its file writes are not expected to be
    slower.
*   **Since M9**: The cache folder stays, and a render worker registers a
    resolve hook with `module.registerHooks` all the same
    (`src/build/module-resolve.ts`). It loads nothing and matches no package
    resolution: it answers only imports between the build's own hash-named
    modules, with the URL Node would give, and leaves the rest to Node. It
    saves about 30 ms of file system calls after an edit that renames 41
    modules, on Windows.
*   **After M15**: The same hook gives Node the file that a package of a
    library is imported from (SPEC.md 16.1). A build of a site that uses such
    a library needs it, so it can no longer be taken out.

### Alternative L: A discovery pass so both builds run in parallel

*   **Pros**: A shorter full build. Matches SPEC.md 17.1 as written.
*   **Cons**: The compiler would walk the import graph itself, and its walk can
    disagree with esbuild's when an alias or a resolver plugin is in use.
*   **Reason for Rejection**: The owner chose to run the client build after the
    server build, so esbuild's walk is the only one and the two cannot
    disagree.

### Alternative M: ESLint with typescript-eslint, or a test with no linter

*   **Pros**: ESLint has the longest-used API for custom rules. A test alone
    adds no dependency.
*   **Cons**: typescript-eslint needs the TypeScript 6 API, so the repository
    would carry a second TypeScript copy, and lint and build would read the
    code with different versions. A test alone lints nothing else and shows
    nothing in the editor.
*   **Reason for Rejection**: The owner chose Biome. A framework's own code
    needs enforced rules, and Biome brings them as one package with its own
    parser and no TypeScript copy. The spike wrote the client-helper rule as a
    Biome plugin of 12 lines and it reported every violation in the test file.
    The spike found module-level state by the text of a declaration, so state
    returned from a function call was not caught. The rule built in M5 reports
    every top-level call and `new`; what it still accepts is a `const` holding
    an array or object literal with no call in it.

### Alternative N: Pin an exact TypeScript version until 7.1 is stable

*   **Pros**: Every install gets the compiler the code was tested with.
*   **Cons**: Each new beta needs a deliberate bump.
*   **Reason for Rejection**: The owner chose a range and will follow each beta
    release. The plain range `>=7.1.0-0` cannot be used: the spike found that
    npm resolves it to a nightly build. The range is therefore
    `>=7.1.0-beta <7.1.0-c || >=7.1.0-rc <7.1.0-s || >=7.1.0`, which admits
    betas, release candidates and stable releases and no nightly. The
    trade-off accepted is that a later beta which changes the API can break a
    fresh install until StatoSphere is updated.
*   **Since Milestone 13**: 7.1 is stable, and the range is `^7.1.2`.

### Alternative O: Built-in Markdown, or a contract for source loaders

*   **Pros**: Many content and documentation sites are written in Markdown.
*   **Cons**: A Markdown parser is a third dependency. MDX output calls a JSX
    runtime, which StatoSphere does not have.
*   **Reason for Rejection**: The owner does not plan to support Markdown.
    `raw()` exists to insert trusted markup unchanged, as `innerHTML` does. It
    is not a route for content, so the build does not check what it inserts.

### Alternative P: Component ids assigned by a site-wide sort

*   **Pros**: Ids of one or two letters, so slightly smaller HTML.
*   **Cons**: Adding one component renames others. Every affected chunk gets a
    new hash, which defeats long-lived caching of unchanged components.
*   **Reason for Rejection**: Ids now come from a hash of the component's path
    and name, four letters long, so they depend only on the component itself.
    The one exception is a collision, where both components take a fifth
    letter (SPEC.md 16.5). With 26 letters and 200 components the chance that
    a site has any collision is about 4 percent.

### Alternative Q: A stack in the render context for data islands

*   **Pros**: No parameter is added to a component function.
*   **Cons**: Components may be async. Two siblings that await between their
    root's attributes and its end would take each other's entry off the stack.
*   **Reason for Rejection**: A live component that may have an island takes
    a hidden last parameter, `$data = $island()`, so each call has its own.

### Alternative S: A resource as a fourth kind of reactive value

A resource could be its own entry in the module model, beside state,
derived constants and refs. M5 models it instead as three state variables
with a record that ties them to the resource's name, plus one entry among
the effects when it refreshes by itself. The flush plan, the masks and the
limit of 31 then need no new case, and the emitter adds only the inline
request code. `src/dev/browser/checks.ts` gains `$keys` and `$signal`, which
only dev chunks call, and `test/sizes.test.ts` measures each helper by
bundling its module alone.

### Alternative R: A shared browser helper for projections

*   **Pros**: Two projections on one page would share about 150 bytes.
*   **Cons**: One table on a page is the usual case, and it would pay for an
    import and an export, or for a second request.
*   **Reason for Rejection**: The code is written into the chunk, and
    `src/client/` gains nothing in M4. `reconcile` in M5 is shared, because it
    is several times larger.

A smaller structure decision of M4: controls that are only written get a dirty
bit of their own beside an effect, so that writing them at `pageshow` does not
run it.

### Alternative T: Children passed to a component as a function

A context provider has to be rendered before the components inside it, and those
components are written in its `children`. Emitted code could pass `children` as
a function. Every expression in them would then run later than the author wrote
it, and a counter raised in a loop would show its last value in every row. The
plan delays only the component call: its props are evaluated in place, and the
component is rendered when the HTML around it is written (`$k` in
`src/render/html.ts`). A part of the HTML is a string, a promise of one, a
list of parts, or a function that writes to the page's one output.

### Alternative T2: Joining the markup at each element

Each element first joined its parts into one string, which the element around it
joined again, so text deep in a page was copied once per level. With cheaper
escaping alone a page of 100 blocks was still slower than React by about a third.
Every part now writes to the one output of its page (`Output` in
`src/render/html.ts`), and only a helper that must read finished text joins it.

### Alternative U: One copy of a shared value per component

A reader of a store or a live context could keep its own copy, as a component
does with its state. A function of another module, called in the same handler,
would then read an old value. Each store and each live context is a channel
instead, `[values, readers]`, behind an object with one accessor per field:
reads stay as the author wrote them and are always current.

### Alternative V: Static components copied into a client-list row

The source of a static component could be copied into the row that uses it. The
names of its own module would have to be renamed in the copy, and the types the
compiler asks for belong to the component's file. The client build compiles a
fill function from the component's module instead, under the name
`stato:part/<file>#<Name>`, which the row's fill calls with the props. The build
renders the component as it does anywhere else and only adds the row's marker to
its root; the row's template gets the component's literal markup.

### Alternative W: State of a component in a row

A component with state could run its ordinary attach function on the copied row.
That function writes only what follows state or a live prop, and it reads its
first values from what the build wrote in the root, so a new row would need its
captures written by the browser and its other props would never be filled. The
row variant of Alternative V fills everything already. With state it also keeps
one function by element, which takes the next props, and nothing in the list or
in `reconcile` changes. (Since Milestone 8B the row of the list keeps that
function, and only the dev server looks it up by element.) The price is a second copy of a component that is used in
a row and outside one.

### Alternative X: Stopping a row

`reconcile` could call a function for each row it removes, at the cost of bytes
in every list. An observer on the list could report removed rows, but only after
they are gone and after the code that is running. The component that owns the
list keeps a function for each row that started something instead. It stops the
rows whose key is gone before `reconcile` removes them, so an event of the
removal finds the row stopped, and starts the new ones after it, when they are in
the page. Rows run the author's code, which may change the list, so each step of a
pass looks whether it did and starts the pass again rather than going on with
items that are gone.

### Alternative Y: Which props follow state

Milestone 6 had the child declare it, as `Live<T>`, so that a parent compiled
knowing only the child's declaration. The compiler already saw each place where
the mark was missing, and reported it as `SS1140`, so the owner had it removed.

Compiling a component once for each kind of use would ship its code more than
once and give it more than one id. Following values with the type checker would
ask types of every module before any is compiled. `analyse/passes.ts` reads the
syntax instead: it notes, for each module, what each component passes and where
that comes from, and follows the notes from parents to children until nothing
changes. The notes of a module are kept until its text changes. A dev rebuild
compiles a module again when the live props of a component it holds or imports
change, though no file it imports did. Where the syntax and the checker
disagree, analyse refuses the use.

### Alternative Z: What a pass over a list may leave out

Milestone 5 wrote every binding of every row at each pass and moved each row
that did not stand before its successor. Against the `vanillajs` entry of
js-framework-benchmark a selection took 19 times as long and a swap 7 times.

Comparing each value with the page would read the page once for each value of
each row. Each row therefore remembers the values it was given.

A row is skipped when its item is the same value as before. The first round of
Milestone 8B refused that, because an item changed in place then stays as it was
on the page and a build says nothing. The second round took it: state is replaced
and never mutated (SPEC 8.2), the dev server freezes its plain objects and
arrays, though not a `Date`, a `Map` or a class instance, and evaluating every row
kept a swap and a removal well above `vanillajs`.

A selection leaves the source alone. The flush already has a mask of the state
that changed, so it passes that on and each row evaluates what follows it. A
special case for a comparison with the key would be faster again, but it would
be a pattern the compiler knows and the author does not.

For the moves, comparing both ends of the list finds a swap and a single move in
fewer bytes, but gives many moves for other orders and has no place for the rule
that the focused row stays. The longest run in order gives the fewest moves for
every order, and holds that rule by leaving out the rows that would cross it.

### Alternative AA: When importers are compiled again after an edit

*   **Ask TypeScript for the exported types and compare them**: declined. A
    printed type is not the type, two of one name may differ, and each question
    is a round trip. The rule of M9 reads the syntax: an edit is hidden when it
    lies where no importer can see it.
*   **List by hand which trees a compile reads**: declined for a session that
    notes them, because a later read would be forgotten, and stale output is
    how it would show.

### Alternative AB: JSX outside a component

*   **Wrap the whole expression in a function of the render context**, as JSX
    in a test file is: declined. SPEC.md 7.1 evaluates its expressions where
    they stand, so a loop variable or a `throw` acts there. Only the call of a
    helper that needs the context waits, with values already evaluated:
    `$y($u, "href", href, $at)`.
*   **Give every function a hidden context parameter**: declined. The compiler
    cannot change a call it does not see, such as `items.map(entry)`.

### Alternative AC: Addresses in a library

*   **Fix `assets` in the config**: declined. One build of a library serves
    pages of many sites, each with its own address.
*   **Rewrite the finished HTML**: declined. It needs a parser. The build
    writes a token for each address, as for `<head>`, and `finish` fills it.

### Alternative AD: The client chunks of a mount

*   **One set of chunks for pages and mounts**: declined. Every published page
    would carry the code that removes a component. A library built with
    `mount: true` has a second set, `<name>.mount-<hash>.js`, from a client
    build of its own.
*   **Import the chunks from the editor's window**: declined. They would see
    the `document` of the editor and not of its canvas. A script of the library
    is loaded into the document of the mount and imports them there.
*   **`eval` or an inline script in the frame**: declined. A policy without
    `'unsafe-eval'` or `'unsafe-inline'` blocks both.
*   **Leave the format of the manifest at 1**: declined. A program of an older
    version would not know why `mount` is missing. The format is 2.

## Risks and mitigations

| Risk | What is done about it |
| ---- | --------------------- |
| Compiled chunks miss the byte ceilings | Decided at the end of M1 on `Counter` and `Tabs`. At or under the ceiling: continue. Up to 25 percent over: the ceiling in SPEC.md 25.1 is raised to the measured size with the cause recorded, and work continues. More than 25 percent over: work stops and the emitted code's design is revisited before M2. The 25 percent line is the owner's to change |
| The TypeScript API changes in a later 7.x release | Only `src/compiler/ts/` imports `typescript`, and a lint rule enforces that. The version range, `^7.1.2`, admits stable releases only. A fresh install can break until StatoSphere is updated; the owner accepts this |
| The edit loop misses 300 ms | The worker's share is measured: 50 ms on a light site, 56 ms on one with heavy module-scope work. The whole loop was measured at M2 (see the milestone file): under the target with and without plugins, after the module files were written in parallel and the worker imported them early |
| The dev worker's memory grows | One file per module keeps growth to the edited modules: 175 MB after 50 edits in the heaviest case measured. Recycled after 50 rebuilds or 512 MB. Each recycle is logged with the heap size |
| A slow `paths` reruns when a component on its page is edited | The dev server reports any `paths` call over 100 ms and points to the module-scope pattern of SPEC.md 12.1 |
| An edit to a module that most of the site imports reloads most of the site | Accepted. It costs what one bundle per rebuild cost on every edit |
| A site's code hangs or crashes a worker | A request with no answer for 30 seconds ends the worker. In a build that is an error naming the route; in dev the worker is replaced |
| One route holds most of a site's pages | All its pages render in one worker, so that route gets no parallel speed-up and its props sit in one heap. This is a stated limit of 1.0, not a defect to fix |
| Shared data fetched at module scope differs between build workers | Module-scope code runs once per worker. A site that needs one snapshot for the whole build fetches it in `paths` of one route or reads a file it wrote beforehand. Documented with the build |
| The estimate of 31 weeks has no allowance | The M1 decision above is the planned point to revise it |
| No real site has used the tool | Two widgets from the site builder project that motivated the work are rewritten as components and compared with the hand-written originals for size and source length. Planned before M4 and not done: the owner decides when |

--------------------------------------------------------------------------------

## Non-Functional Requirements

### Security and privacy

*   **Captured values are public.** Anything client code reads from build-time
    data is written into the page source. The compiler serialises only the
    fields it can prove are read, refuses values taken from environment
    variables without a `PUBLIC_` prefix, and lists every captured field in the
    build report. The environment check follows direct assignments only. It
    guards against accidents and is not a proof.
*   **No HTML from strings in the browser.** Generated code sets text,
    properties and attributes. A test over all emitted chunks fails if one
    contains `innerHTML` or `insertAdjacentHTML`. Hand-written behaviour files
    are outside this check.
*   **URL attributes** set from non-constant values pass through `safeUrl`, at
    build time and in the browser.
*   **`raw()` is unchecked.** It is the one bypass of escaping and is for
    trusted markup only. Markup inserted with it is not escaped and its links
    are not checked. From M7, inline scripts inside it get no policy hash, so
    the default policy blocks them.
*   **Render workers run the site's own code** with the same access as the
    user who started the build. The worker boundary is for memory and
    recovery. It is not a sandbox.
*   **The dev server binds to `localhost`** unless `--host` is given, and serves
    only the project and its own dev client. When bound to loopback it answers
    only requests whose `Host` header is `localhost`, `127.0.0.1` or `[::1]`,
    which stops another site from reading source through DNS rebinding. It
    sends no cross-origin headers and resolves every served path inside the
    project folder. With `--host` the header must name that host, and the server
    prints a warning that source is exposed to the network. No config option
    is added for this.

### Performance

*   The byte ceilings in SPEC.md section 25 are tests, and so is the 300 ms
    limit for an edit to the example site: a change that breaks one fails CI.
    The targets for the generated site are measured with `npm run bench`.
*   The edit loop has three costs that add up: re-analysis of the changed
    modules, three incremental esbuild rebuilds (server, client, CSS), and
    loading the changed modules into the render worker, including their
    module-scope work. The spike measured the first at about 12 ms and the
    server rebuild plus the worker load at 50 to 56 ms. The client and CSS
    rebuilds and the browser's diff are measured in Milestone 2.
*   The render worker's memory grows with each rebuild until it is recycled.
    The dev server logs each recycle with the heap size that triggered it, so a
    site that recycles often is visible.

### Release and rollback

*   The first release is `0.1.0`, of Milestone 13. Before 1.0 a minor version may
    change any behaviour and a patch only corrects (the page Versions of the site);
    diagnostic codes are kept stable from their first release.
*   A tag is published through npm's trusted publishing, and no token is
    stored. The job runs in the environment `npm`, whose settings decide who may
    publish.
*   The `typescript` dependency is `^7.1.2`: stable releases of 7.x. A newer
    one that changes the API can break a fresh install with no change on
    StatoSphere's side. The smoke test of a release installs the newest one.
*   A site rolls back by uploading an earlier build. This works as long as the
    upload never deletes hashed files.

--------------------------------------------------------------------------------

## Additional Resources

*   [SPEC.md](../../SPEC.md), Draft 0.2: the behaviour this plan implements.
*   SPEC.md section 28.2: the result of the first TypeScript 7.1 spike, whose
    scripts were not kept.
*   The spikes run for this plan on 2026-11-21. They cover the dev worker,
    the bundle loader, the TypeScript session, the Biome rule, the package
    layout and the version range. They ran on Windows and Node 24 only. Their
    scripts were removed before the build started; this document keeps the
    results.
*   The site builder project that motivated the work. It is referred to as
    evidence for the problem only; no code is shared with it.

## Future Improvements

*   **Finer content file tracking**: let a route declare the files or folders
    its `paths` function reads, so a content edit refreshes that route only
    and not every route.

--------------------------------------------------------------------------------

## Detailed Implementation Plan

Every file below is new unless marked Modify. The tracked files today are
`SPEC.md` and `LICENSE`. The **M** column is the milestone that creates the
file. Where a later milestone adds to a file, the row says so.

This plan is detailed enough to start M0. Before each later milestone starts,
its files get a short plan of their own with exported signatures and an ordered
task list, written against the code that exists by then.

1.0 is M0 to M6. Rows marked M7, M8, M8B or M9 are built after 1.0. They are listed so
that the 1.0 files leave room for them, and they are not part of this plan's
commitment.

Choices made here that SPEC.md leaves open:

*   The package's own source is TypeScript, compiled to `dist/` by the `tsc`
    that ships with the `typescript` dependency. No other build tool is added.
*   Type-checking the package's own source needs Node's type declarations,
    so `@types/node` is a third dev dependency. A `tsc` run on a file that
    imports `node:fs` without it fails with error TS2591.
*   Tests use `node:test`. Browser tests use Playwright (`@playwright/test`).
    Tests and scripts are TypeScript files that Node runs directly by stripping
    types, so the minimum Node version for working on this repository is 22.18,
    the release where Node 22 enables type stripping by default. The
    repository's source therefore uses no `enum`, `namespace`, parameter
    property or import alias, and writes relative imports with the `.ts`
    extension; `tsc`
    rewrites the extension in `dist/` (`rewriteRelativeImportExtensions`). A
    second config, `tsconfig.check.json`, type-checks `test/` and `scripts/`
    with no output.
*   The repository is linted with Biome (`@biomejs/biome`), which has its own
    parser and needs no TypeScript copy. The lint rule of SPEC.md section 24
    (no side effects in client helpers) is a Biome plugin kept in the
    repository. A spike wrote a working version of it in 12 lines of GritQL.
    The rule built in M5 accepts the two allowed `WeakMap`s itself, by the
    path of their files, so they carry no comment. A second rule, Biome's
    built-in restricted-imports rule, lets only `src/compiler/ts/` import
    `typescript`.
*   Element and attribute types are generated from TypeScript's own DOM library
    through the TypeScript session, so no data package is needed. This changes
    SPEC.md section 24, which names web platform data as the source. The DOM
    library lists script properties, not HTML attributes, so the generator
    keeps a property only when it is writable and has a string, number or
    boolean type, lowercases its name, and then applies a hand-kept table of
    renames (`className` to `class`, `htmlFor` to `for`, `httpEquiv` to
    `http-equiv`, the ARIA properties to `aria-*`), additions (attributes with
    no property) and removals (properties that are not attributes, such as
    `innerHTML`). The output is checked in.
*   The package exports `statosphere/jsx-runtime` as types only. TypeScript
    looks there for JSX types when `jsxImportSource` is `statosphere`.
*   The package is ESM (`"type": "module"`). Its layout:

    ```json
    {
      "bin": { "stato": "./dist/cli/main.js", "statosphere": "./dist/cli/main.js" },
      "files": ["dist", "!dist/**/*.tsbuildinfo", "src/types"],
      "exports": {
        ".": { "types": "./src/types/index.d.ts", "default": "./dist/index.js" },
        "./test": { "types": "./dist/test/index.d.ts", "default": "./dist/test/index.js" },
        "./register": "./dist/test/register.js",
        "./jsx-runtime": { "types": "./src/types/jsx-runtime.d.ts" },
        "./render": "./dist/render/index.js"
      }
    }
    ```

    The `./test` and `./register` entries are added in M8, when their files
    exist. The `./render` entry is what emitted server code imports. Packages
    are external to the server build, so Node resolves `statosphere/render`
    from the cache folder through the project's `node_modules`, and the
    helpers are the same module instances as the `Head` and `raw` a site
    imports from `statosphere`. `src/types/index.d.ts` is hand-written. It re-exports the declarations of
    `dist/index.d.ts` and references `runes.d.ts` and `jsx.d.ts`, so
    `types: ["statosphere"]` (SPEC.md 5.2) loads the rune globals and the JSX
    types. The hand-written type files ship from `src/types/` because `tsc`
    does not copy `.d.ts` inputs. Compiled browser helpers are in
    `dist/client/`; the plugin resolves helper imports there. A spike
    checked this layout with the author-side
    `tsconfig.json` of SPEC.md 5.2: the rune globals and the JSX types load,
    and `className` and unknown elements are refused.

### Order of work in M0

Each step ends with `npm run build`, `npm run lint` and `npm test` passing.

1.  The `SPEC.md` edits, so the two documents agree before any code exists.
    Then the toolchain: `package.json`, the `tsconfig.json` files,
    `biome.json`, `.gitignore`, the CI workflow. The dependency versions the spikes ran on
    are the starting versions: `typescript` 7.1.0-beta, `esbuild` 0.28.2,
    `@biomejs/biome` 2.6.8. The worker spike ran on Windows only and its
    scripts are gone, so the first Linux figure for the edit loop is the one
    `test/bench.test.ts` takes in M2.
2.  The TypeScript session (`src/compiler/ts/session.ts`, `nodes.ts`) with
    `test/session.test.ts`. Also `src/compiler/diagnostics/index.ts` and
    `test/diagnostics.test.ts`, which every later step that adds a code
    needs. With no fixture folder yet, the test passes with nothing to run.
3.  Config and CLI (`src/config/`, `src/cli/main.ts`, `args.ts`).
4.  Router (`src/router/discover.ts`, `routes.ts`) with `test/router.test.ts`.
5.  Render helpers (`src/render/`), `src/client/safe-url.ts`,
    `src/compiler/html-tables.ts` and `src/build/protocol.ts`, with
    `test/render.test.ts`.
6.  The static compiler path: `splice.ts`, `emit-server/`, `plugin.ts`, the
    M0 feature fixtures, `test/fixtures.test.ts`, and the single-file
    diagnostics folders for `SS1010` and `SS1011`.
7.  The build: `server-graph.ts`, `module-store.ts`, `worker.ts`, `render-pool.ts`, `paths-store.ts`, `css-graph.ts`,
    `finalise.ts`, `links.ts`, `write.ts`, `report.ts`, with
    `test/build.test.ts` and `test/invariants.test.ts`. When
    `src/build/index.ts` exists, the project-shape diagnostics folders for
    `SS2001`, `SS2002`, `SS2003`, `SS2004`, `SS2005`, `SS2006` and `SS2010` are added.
8.  `stato preview`, `examples/site` and the browser tests on both reference
    hosts.
9.  `README.md`, `Architecture.md` and the first bullets of
    `docs/code-notes.md`.

**When a diagnostic's parts arrive.** `test/diagnostics.test.ts` runs a
single-file folder by compiling `trigger.tsx` and `near-miss.tsx` with
emit-server, and a project folder by calling the build of
`src/build/index.ts` on `trigger/` and `near-miss/`. A project folder cannot
run before step 7. A project-shape code is therefore built in two parts. Its
`ss<code>.ts` file, its detection and a unit test of the rule arrive in the
step that builds the detecting file: `SS2001` in step 4 with
`test/router.test.ts`, and `SS2002`, `SS2003`, `SS2004`, `SS2005`, `SS2006` and `SS2010` in step 7
with `test/build.test.ts`. Its fixture folder arrives in step 7, once the
build can run it. In M0 this is the one exception to the rule that a code's
fixture is written before its detection.

### Contracts to write before the code that depends on them

The M0 contracts are declared below the table. The session contract comes from
the spike, which ran every call it names. The other five are this plan's
choices and may change while M0 is built; a change is made here first. The M1
and M2 contracts are written into their milestone plans.

| Contract               | File                                | Needed by | Must state |
| ---------------------- | ----------------------------------- | --------- | ---------- |
| TypeScript session     | `src/compiler/ts/session.ts`        | M0 step 2 | The `typescript/sync` calls behind each of the four operations; sync or async; the node handle type; the result of a batched type request; how a dead child process is detected |
| Splice                 | `src/compiler/splice.ts`            | M0 step 6 | The builder's methods and the recorded-range type |
| Diagnostic             | `src/compiler/diagnostics/index.ts` | M0 step 2 | The diagnostic type, the registry, what a per-code file exports, the docs link format |
| Render helpers and emitted code | `src/render/index.ts`      | M0 step 5 | The helpers emitted server code calls and their signatures; the import specifier; the hidden parameter; what `$id()` and `<Head>` compile to; the token format; one worked example |
| Plugin                 | `src/compiler/plugin.ts`            | M0 step 6 | Virtual module names and esbuild namespaces |
| Worker protocol        | `src/build/protocol.ts`             | M0 step 5, because the render helpers use its `SiteInfo` and `Usage` types | Request and response types for `load`, `paths`, `render` and `renderFile`; the site values and the page list a worker is sent; the usage record; how an error crosses the thread boundary |
| Module model           | `src/compiler/analyse/model.ts`     | M1        | Field names, the source-range type, the binding kinds, the flush plan, the capture shape. The types are in `docs/milestones/m1-compiler-core.md`, "The module model". The facts record is written by the milestone that first reads facts across modules |
| Dev events             | `src/dev/events.ts`                 | M2        | Payloads of `html`, `component`, `css`, `reload` and `error` |

```ts
// src/compiler/ts/session.ts. Only files in src/compiler/ts/ import `typescript`;
// nodes.ts re-exports the `Node` and `SourceFile` types for the rest of src/.
import type { Node, SourceFile } from "typescript/ast";
import type { API, Type } from "typescript/sync";

export interface Session {
  /** Every file of the program, TypeScript's own library files included. */
  files(): readonly string[];
  /** The syntax tree of a file in the project. */
  tree(file: string): SourceFile;
  /** The types of these nodes of one file, in one request, in the same order. */
  types(nodes: readonly Node[]): readonly Type[];
  typeToString(type: Type): string;
  /** Tells the compiler these files changed on disk. Trees and types fetched before are stale. */
  changed(files: readonly string[]): void;
  close(): void;
}
// Added in M1. Each goes through the same restart-and-repeat wrapper.
export interface DeclarationSite {
  /** Absolute path of the declaring file. */
  file: string;
  kind: SyntaxKind;
  /** Offsets, present only when the declaration is in `ownFile`. */
  start: number | undefined;
  end: number | undefined;
}
export interface Session {
  /** The declarations of each node's symbol, in one request, in the same order. Names are resolved by the checker, not by a scope walk. */
  declarations(nodes: readonly Node[], ownFile: string): readonly (readonly DeclarationSite[])[];
  /** The members of a union type, or undefined. No request. */
  unionMembers(type: Type): readonly Type[] | undefined;
  /** The properties of an object type with their types, its signature count and its declaring file. */
  properties(type: Type): { members: readonly { name: string; type: Type }[]; signatures: number; declaredIn: string | undefined };
  /** The element types of an array or tuple type, or undefined. */
  elementTypes(type: Type): readonly Type[] | undefined;
  /** Goes up by one each time the compiler process restarts. */
  generation(): number;
  /** TypeScript's own diagnostics for every project file, for `stato check`. */
  diagnostics(): readonly { file: string; start: number; end: number; code: number; message: string }[];
}
/** `createApi` replaces `new API({ cwd })`. Tests pass one whose calls throw an EPIPE error, once or always. */
export function openSession(tsconfigPath: string, options?: { createApi?: (cwd: string) => API }): Session;
// The error after a second failure names the file of `tree`, the source file of
// the nodes of `types`, and every file of `changed`.
// The project is opened on the first call, not in openSession, so a compiler that
// never starts fails the call that needed it. After a restart, `types` re-parses
// the nodes' file in the new process and finds each node by kind, pos and end.
// `typeToString` is not repeated after a restart, because a type cannot move to
// the new process: it restarts and throws an error asking for the types again.
/** The default `createApi`. Exported so tests, which cannot import `typescript`, can wrap it. */
export function startApi(cwd: string): API;

// Built on these calls of `typescript/sync`, all synchronous:
//   new API({ cwd })                                   starts the compiler as a child process
//   project.program.getSourceFileNames()               behind files()
//   api.createSnapshot({ openProjects: [tsconfig] })
//   snapshot.getConfiguredProject(tsconfig)            gives .program and .checker
//   project.program.getSourceFile(file)
//   project.checker.getTypeAtLocation(nodes)           array in, array out
//   snapshot.update({ fileNotifications: { changed }, ensurePrograms: true }), then dispose the old snapshot
//   api.close()
// A dead child process shows as an Error whose code is "EPIPE" or "EBADF". The session then
// builds a new API, reopens the project and repeats the request once.

// src/compiler/splice.ts
export interface Splice {
  /** Copies source text [start, end) to the output and records the range. */
  copy(start: number, end: number): void;
  /** Adds generated text. `mapTo` is the source offset it is attributed to. */
  insert(text: string, mapTo?: number): void;
  finish(): { text: string; ranges: readonly CopiedRange[] };
}
export interface CopiedRange { sourceStart: number; sourceEnd: number; outputStart: number; }
export function createSplice(source: string): Splice;

// src/compiler/diagnostics/index.ts
export interface Diagnostic {
  code: `SS${number}`;
  severity: "error" | "warning";
  file: string;
  start: number;
  end: number;
  message: string;
  fix?: string;
}
/** What each `ss<code>.ts` file exports as its default. */
export interface DiagnosticDefinition<Args extends readonly unknown[] = readonly unknown[]> {
  code: `SS${number}`;
  severity: "error" | "warning";
  message(...args: Args): string;
  fix?(...args: Args): string;
}
/** The docs link is `https://statosphere.dev/diagnostics/ss<code>`, a page of the site made in litetile. */
export function format(diagnostic: Diagnostic, sourceText: string): string;

// src/compiler/plugin.ts: virtual modules, all in the esbuild namespace "stato"
//   stato:render-entry              maps each route to its page module
//   stato:component/<component id>  re-exports one live component's attach function (from M1): the client variant exports it as `$<Name>` and the entry re-exports that as default
//   stato:helper/<name>             resolves to dist/client/<name>.js (from M5)
//   stato:own/<file>#<name>         one live component of a module that a page starts late in part, or with no name the scope that they share

// src/build/protocol.ts: messages between the main process and a render worker
export type Request =
  | { id: number; kind: "import"; url: string }
  | { id: number; kind: "load"; url: string; site: SiteInfo }
  | { id: number; kind: "paths"; route: string }
  | { id: number; kind: "render"; route: string; index: number }
  | { id: number; kind: "renderFile"; route: string; index: number; pages?: readonly BuiltPage[] };
/** The config values render needs inside a worker. */
export interface SiteInfo { site: string; base: string; urls: "directory" | "file"; assetsDir: string; routes: readonly Route[]; }
/** One entry of the `routes` list a non-HTML route receives (SPEC.md 6.5). */
export interface BuiltPage {
  /** The route pattern, such as `/blog/[slug]`. */
  route: string;
  /** The page's URL with `base` applied, in the link form of the `urls` mode. */
  url: string;
  params: Readonly<Record<string, string>>;
}
export type Response =
  | { id: number; ok: true; kind: "import" }
  | { id: number; ok: true; kind: "load" }
  | { id: number; ok: true; kind: "paths"; params: readonly Record<string, string>[] }
  | { id: number; ok: true; kind: "render"; html: string; usage: Usage }
  | { id: number; ok: true; kind: "renderFile"; body: string | Uint8Array }
  | { id: number; ok: false; error: WorkerError };
/** `import` imports a render entry ahead of its `load` and changes nothing else. `load` gives the file URL of the newest render entry and the site values; later requests use both. `index` in a `render` or `renderFile` request is the position of the page or file in its route's `paths` result. `pages` lists every built page in route order, then `paths` order; it comes with the first `renderFile` of each worker, which keeps it and passes it to the route's function as `routes`, with `site` from the `load` request. */
export interface Usage {
  components: readonly { id: string; load: string }[];
  stylesheets: readonly string[];
  head: string;
  links: readonly { href: string; attribute: string; file: string; start: number }[];
  captures: readonly { component: string; fields: readonly string[]; bytes: number }[];
  diagnostics: readonly Diagnostic[];
}
/** An error thrown by site code, or a crash. Sent as plain data, never as an Error object. */
export interface WorkerError { message: string; stack: string; diagnostic?: Diagnostic; }
```

**Render helpers and emitted code.** Emitted server code imports its helpers
from `statosphere/render`, which is `src/render/index.ts`. The names start
with `$` so they cannot collide with a site's own names.

```ts
// src/render/index.ts: everything emitted server code imports
import type { SiteInfo, Usage } from "../build/protocol.ts";

/** A string that is already HTML (SPEC.md 16.3). `raw()` and every JSX expression produce one. */
export class Html {
  readonly html: string;
  constructor(html: string);
}
/** One piece of output: HTML text, or a promise of it. */
export type Part = string | Promise<string>;

/** Joins the parts of one JSX expression in source order. Returns a promise only when a part is one; the parts are then awaited together. */
export function $h(...parts: readonly Part[]): Html | Promise<Html>;
/** A child value (SPEC.md 7.4): escapes strings and numbers, passes `Html` through, drops `true`, `false`, `null` and `undefined`, flattens arrays, awaits promises. */
export function $t(child: unknown): Part;
/** The children of `<style>` or `<script>` (SPEC.md 7.4): like `$t` but unescaped. Reports `SS2006` into the usage record when the joined text holds `</style` in a style, or `</script` or `<!--` in a script, in any case; `start` and `end` are the children's source range. */
export function $r(ctx: RenderContext, tag: string, file: string, start: number, end: number, ...children: readonly unknown[]): Part;
/** One non-constant attribute by the table of SPEC.md 7.3, with its leading space, or an empty string when the attribute is absent. Handles `class` and `style` by name. */
export function $a(name: string, value: unknown): string;
/** One URL attribute, constant or not: applies `safeUrl` and `base`, and for `href` the `.html` rewrite; an internal `href` or `src` is recorded as a link with its source position. */
/** `element` is the host element's tag name; `data:image/` and `blob:` pass only on `src` of a media element of `html-tables.ts`. Under `urls: "file"` an internal link is matched against `site.routes` with `matchRoute` and rewritten to the page's file form; a link that matches no route is left for the link check. */
export function $u(name: string, value: unknown, ctx: RenderContext, file: string, start: number, element: string): string;
/** One `<Head>` element. Each entry is a direct child with its identity key, or `null` when it has none. Returns a head token. */
export function $head(ctx: RenderContext, entries: readonly (readonly [key: string | null, html: Html | Promise<Html>])[]): string;

export interface RenderContext {
  /** What `$id()` compiles to. Returns an id token. */
  id(): string;
  /** Records that a component of this module rendered, for the page's stylesheets. */
  used(file: string): void;
  readonly site: SiteInfo;
}
/** One context per page render. */
export function createContext(site: SiteInfo): RenderContext;
/** Called by the worker on the complete HTML of a page: resolves the tokens and returns the page with its usage record. */
export function finish(ctx: RenderContext, html: string): { html: string; usage: Usage };
```

What emit-server writes:

*   **One `$h` call per JSX expression, not per element.** Nested host
    elements are flattened into the call, and neighbouring constant text is
    merged into one string literal. A constant attribute is part of that
    literal, already escaped.
*   **An expression child** `{x}` becomes `$t(x)`. JSX inside it is compiled
    in place, so `{ok && <b>yes</b>}` becomes `$t(ok && $h("<b>yes</b>"))`.
*   **The children of `<style>` and `<script>`** become one
    `$r($ctx, tag, $file, start, end, …)` call, with each constant text child
    as a decoded string literal and each expression child copied, so a
    closing sequence split over two children is still found.
*   **Outside a component** there is no `$ctx`. A helper that takes it is
    called through `$y`, with `$at` where the context goes: `$y($r, $at, …)`
    gives a part that calls it when the HTML around it is written
    (Alternative AB).
*   **A component** `<C a={1}>…</C>` becomes
    `$k(C, { a: 1, children: $h(…) })`, which calls `C` when the HTML around
    it is written, with a context made at that place (Alternative T). A
    component may return any child value, so `$k` passes its result through
    `$t` like any other child.
*   **The hidden parameter** is named `$ctx`, has the type `RenderContext` and
    is the second parameter of every component function. A component written
    with no parameter gains `$props: unknown, $ctx: RenderContext`. JSX in a
    function nested inside a component uses that component's `$ctx`. From M3
    a live component has a hidden third parameter, its load strategy.
*   **`$id()`** becomes `$ctx.id()`.
*   **`<Head>`** is recognised by its import from `statosphere`, under any
    local name, and becomes a `$head` call. The key of a direct child is
    `"title"` for `<title>`, `"meta:" + value` for a `<meta>` with a `name`
    or `property` attribute, `"link:canonical"` for `<link rel="canonical">`,
    and `null` for anything else. The `Head` export of `statosphere` exists so
    the import resolves; emitted code never calls it.
*   **The source file** is written once per module as
    `const $file = "<path>"`, relative to the project root with `/`
    separators. `$u` receives it with the source offset of the attribute.
*   **Stylesheet use.** Every component function gains `$ctx.used($file);`
    as its first statement, whether or not its module imports CSS, because
    CSS can reach a component module through a module with no component. An
    arrow function with an expression body gets `($ctx.used($file), <body>)`.
    The call runs at build time only and adds no browser bytes.
    `Usage.stylesheets` is the list of recorded `$file` values, sorted. The
    CSS build maps each one to the CSS of that module, which may be empty.
*   **Reserved attributes.** In M0 `key`, `ref`, `use` and `load` on an
    element are refused with the same plain error as a rune call, because
    their features arrive in M1 and M3.

**Tokens.** A token is the character U+E000, a kind, a number and the
character U+E001. Both characters are in Unicode's private-use area, and
neither HTML escaping nor `JSON.stringify` changes them, so a token survives
being written as text, as an attribute value or inside a capture.

| Token     | Written by                         | Resolved by    | Becomes                                                     |
| --------- | ---------------------------------- | -------------- | ----------------------------------------------------------- |
| `i<n>`    | `$ctx.id()`, `n` in call order     | `finish`       | `s1`, `s2`, … in order of first appearance in the page's HTML |
| `h<n>`    | `$head`, `n` in call order         | `finish`       | Nothing. Its entries are merged into `Usage.head` in order of appearance, a later key replacing an earlier equal key |
| `head`    | Emit-server, in the root layout    | `finalise.ts`  | The injected head tags (SPEC.md 6.3)                        |

`finish` resolves only tokens whose number its context issued. Any other
private-use character in a page is left as it is. After the document's ids
are numbered, `finish` replaces the id tokens inside `Usage.head` with the
same numbers.

A worked example, with `urls: "directory"` and an empty `base`:

```tsx
// input.tsx
import { Head, type PageProps } from "statosphere";

function Field({ label }: { label: string }) {
  const id = $id();
  return (
    <p>
      <label for={id}>{label}</label>
      <input id={id} />
    </p>
  );
}

export default function Page({ url }: PageProps) {
  return (
    <main class="page">
      <Head>
        <title>Contact</title>
      </Head>
      <a href="/about/">About</a>
      <Field label="Name & surname" />
    </main>
  );
}
```

```ts
// server.ts
import { $a, $h, $head, $t, $u, type RenderContext } from "statosphere/render";
import { Head, type PageProps } from "statosphere";
const $file = "input.tsx";

function Field({ label }: { label: string }, $ctx: RenderContext) {
  const id = $ctx.id();
  return (
    $h("<p><label", $a("for", id), ">", $t(label), "</label><input", $a("id", id), "></p>")
  );
}

export default function Page({ url }: PageProps, $ctx: RenderContext) {
  return (
    $h("<main class=\"page\">", $head($ctx, [["title", $h("<title>Contact</title>")]]), "<a", $u("href", "/about/", $ctx, $file, 377, "a"), ">About</a>", $k(Field, { label: "Name & surname" }), "</main>")
  );
}
```

`377` stands for the offset of the `href` attribute in `input.tsx`. The
rendered page fragment, after `finish`:

```html
<main class="page"><a href="/about/">About</a><p><label for="s1">Name &amp; surname</label><input id="s1"></p></main>
```

`Usage.head` is `<title>Contact</title>`, and `Usage.links` holds one entry
for `/about/`.

**Build interfaces.** The types and functions the M0 parts share.

```ts
// src/config/define.ts
export interface Config {
  site: string;
  base?: string;
  srcDir?: string;
  outDir?: string;
  publicDir?: string;
  assetsDir?: string;
  urls?: "directory" | "file";
  css?: "split" | "site";
  target?: string;
  links?: "error" | "warn" | "off";
  esbuildPlugins?: readonly import("esbuild").Plugin[];
  workers?: number | "auto";
  // scripts, entry, csp, budgets, redirects, load and speculation: typed as SPEC.md 5.3 gives them
}
export type ResolvedConfig = Required<Config>;
export function defineConfig(config: Config): Config;

// src/config/load.ts and validate.ts
/** Bundles and imports the config file, validates it and fills the defaults. Throws an error whose message names the option. */
export function loadConfig(root: string, configPath?: string): Promise<ResolvedConfig>;
export function validateConfig(value: unknown): ResolvedConfig;

// src/router/routes.ts
export interface Route {
  kind: "page" | "notFound" | "file";
  /** The route pattern: `/`, `/about/`, `/blog/[slug]/`, `/docs/[...path]/`, `/sitemap.xml`. */
  pattern: string;
  /** The source file, relative to the project root with `/` separators. */
  file: string;
  /** Layout files from the root layout down. Empty for a non-HTML route. */
  layouts: readonly string[];
  /** Param names in pattern order. Empty for a static route. */
  params: readonly string[];
}
/** The URL of one page of a route, without `base`, in the link form of the `urls` mode. */
export function pageUrl(route: Route, params: Readonly<Record<string, string>>, urls: "directory" | "file"): string;
/** The output file of that page, relative to `outDir`. */
export function outputFile(route: Route, params: Readonly<Record<string, string>>, urls: "directory" | "file"): string;
/** The page route and params a URL path (no `base`, no query, no fragment) belongs to, or `undefined`. Static segments match exactly, `[name]` one segment, `[...name]` one or more, at any place of the pattern. Used by `$u` for the `.html` rewrite. */
export function matchRoute(routes: readonly Route[], path: string): { route: Route; params: Record<string, string> } | undefined;

// src/router/discover.ts
/** Routes sorted by `file`, compared by UTF-16 code unit. Reports SS2001. `root` is the project root that `Route.file` is relative to. */
export function discoverRoutes(pagesDir: string, root: string): { routes: readonly Route[]; diagnostics: readonly Diagnostic[] };

// stato:render-entry, generated by the plugin; imports are static
export const routes: Readonly<Record<string, {
  /** The page module, or the module of a non-HTML route. */
  module: Record<string, unknown>;
  /** Layout modules from the root layout down. */
  layouts: readonly Record<string, unknown>[];
}>>;

// src/build/index.ts
export interface BuildOptions {
  /** The project folder that holds the config file. */
  root: string;
  configPath?: string;
  /** Exactly this many workers, at most one per route. Default: the pool grows, up to the config's `workers`. */
  workers?: number;
  /** How long a worker may take to answer one request. Default: 30000. */
  renderTimeoutMs?: number;
}
export interface BuildResult { ok: boolean; diagnostics: readonly Diagnostic[]; report: Report; }
export function build(options: BuildOptions): Promise<BuildResult>;

// src/build/server-graph.ts
export interface ServerBuild {
  /** The file URL of the render entry. */
  entryUrl: string;
  /** The files written this time, relative to the cache folder, sorted. */
  written: readonly string[];
  /** Each site module by root-relative path, sorted: whether it has a component function, and its runtime imports in source order. */
  modules: ReadonlyMap<string, ModuleRecord>;
  /** Imported assets, held in memory: `path` is `<assetsDir>/<name>-<hash>.<ext>`. */
  assets: readonly OutputAsset[];
  /** SS1010 and SS1011 from emit-server, sorted by file and offset. */
  diagnostics: readonly Diagnostic[];
}
export interface ServerGraph {
  /** Builds or rebuilds. */
  rebuild(): Promise<ServerBuild>;
  /** Removes the cache folder. */
  close(): Promise<void>;
}
/** `root` is the project root, because `ResolvedConfig` holds none. */
export function createServerGraph(config: ResolvedConfig, routes: readonly Route[], session: Session, root: string): ServerGraph;

// src/compiler/plugin.ts
export type ModuleImport = { kind: "css"; file: string } | { kind: "module"; file: string };
export interface ModuleRecord { component: boolean; imports: readonly ModuleImport[]; }
export interface OutputAsset { path: string; contents: Uint8Array; }

// src/build/css-graph.ts
export interface CssBuild {
  /** Every CSS file in the site-wide order. */
  order: readonly string[];
  /** Stylesheets and their assets, held in memory, paths relative to `outDir`. */
  files: readonly OutputAsset[];
  /** The stylesheet URLs a page links, with `base`, from its route and `Usage.stylesheets`. */
  stylesheets(route: Route, used: readonly string[]): readonly string[];
}
export function buildCss(config: ResolvedConfig, root: string, routes: readonly Route[], modules: ReadonlyMap<string, ModuleRecord>): Promise<CssBuild>;

// src/build/render-pool.ts
/** Opens `workers` workers at once when given, otherwise grows from one up to `maxWorkers`, by default `os.availableParallelism() - 1`; never more than one per route. A dynamic route renders in the worker that ran its `paths`. The worker file is resolved as dist/build/worker.js from both src/ and dist/, so it always uses the dist copy of the render helpers. */
export function createRenderPool(options: { entryUrl: string; site: SiteInfo; workers?: number; maxWorkers?: number; renderTimeoutMs?: number }): RenderPool;
export interface RenderPool {
  /** Loads the render entry in the first workers and runs every `paths`. SS2002 and SS2003 come back in `diagnostics`. */
  paths(): Promise<{ pages: readonly PlannedPage[]; diagnostics: readonly Diagnostic[] }>;
  /** Refused until a `paths()` has returned no diagnostic. */
  render(): Promise<readonly RenderedPage[]>;
  /** Sends `renderFile` only after every `paths` answer. */
  renderFiles(): Promise<readonly RenderedFile[]>;
  close(): Promise<void>;
}
export interface PlannedPage { route: Route; index: number; params: Readonly<Record<string, string>>; url: string; file: string; }
export type RenderedPage = PlannedPage & { html: string; usage: Usage };
export interface RenderedFile { route: Route; file: string; body: string | Uint8Array; }
// A site error, a crash or a timeout rejects with an Error naming the page URL,
// the route pattern and the file, carrying the original stack. Results and
// errors are reported in route order, then paths order.

// src/build/report.ts
export interface Report {
  pages: readonly { url: string; file: string; htmlBytes: number; scriptBytes: number; scriptGzipBytes: number; chunks: readonly string[]; captures: readonly string[] }[];
}

// src/index.ts: the public types
/** What a component receives in `children` and may return: rendered HTML or any child value of SPEC.md 7.4. TypeScript checks each JSX child by its own type, so this is a union; at run time `children` is what `$h` returns. */
export type Children = Html | string | number | boolean | null | undefined | Promise<Children> | readonly Children[];
type PathsEntry<F> = F extends () => infer R ? Awaited<R> extends readonly (infer E)[] ? E : never : never;
export interface PageProps<F = undefined> {
  params: F extends undefined ? Record<string, string> : PathsEntry<F> extends { params: infer P } ? P : Record<string, string>;
  props: F extends undefined ? undefined : PathsEntry<F> extends { props: infer P } ? P : undefined;
  /** The page's address: `site`, `base` and the page URL. */
  url: URL;
}
export interface LayoutProps { children: Children; params: Record<string, string>; url: URL; }
```

`workers` and `renderTimeoutMs` are options of `build()` for the tests, and have
no CLI flag. The config option `workers` is the most workers a build opens.

**How a page is rendered.** From Milestone 6, from the top down (Alternative
T). The worker calls the root layout with a new context, and passes the next
layout or the page as `children`, a part of the HTML that is worked out when
the layout's HTML is written. It passes the finished text to `finish`. A part is
`string | Promise<string> | ((ctx: RenderContext) => string | Promise<string>)`,
and a component call is `$k(C, { … }[, load][, own])`. A helper that needs
finished text, such as `$b` or `$row`, waits for its parts with the context of
the place where they are written.

**Rules the M0 build follows.**

*   **Server module files.** The server build sets `entryNames` to
    `[dir]/[name]-[hash]`, `chunkNames` to `chunks/[name]-[hash]` and the
    output extension to `.mjs`, so Node loads each file as an ES module
    whatever the site's `package.json` says. It runs with `write: false`, and
    the module store writes the code files.
*   **Entries.** Every site module is an entry, so that code splitting gives
    each one a chunk of its own. The entry list starts with the route and
    layout files. When the plugin loads a site module that is not an entry,
    the graph reopens its esbuild context with the new entries and builds
    again. The list only grows.
*   **Written files.** Each module's code is in `chunks/chunk-<hash>.mjs`,
    because esbuild names every chunk `chunk`. esbuild's runtime helpers get
    a chunk of their own. Only the render entry and the chunks it reaches are
    written. The per-module entry files only re-export a chunk, are never
    loaded, and are dropped.
*   **The module store.** It writes only files that are new, and deletes the
    files that none of the three newest versions use. It deletes only files
    it wrote itself, because `loadConfig` puts its temporary bundle in the
    same folder. `close()` removes the folder.
*   **`$dev`.** The server build defines `$dev` as `false` and sets
    `minifySyntax`, because esbuild keeps an `if (false)` branch without it.
*   **Assets.** The server build sets no `publicPath`, because esbuild also
    puts it in front of the import paths between chunks, which Node then
    cannot load. The plugin loads each imported asset with a small esbuild
    build of its own, which uses the `file` loader with `assetNames` set to
    `<assetsDir>/[name]-[hash]` and `publicPath` set to `base`. An imported
    asset is therefore the URL `<base><assetsDir>/<name>-<hash>.<ext>`. The
    CSS build sets both options directly and gives the same URL for the same
    file. Asset output files are not written to the cache folder. The server
    graph keeps them in memory and `write.ts` writes them under `outDir`.
    `$u` does not prepend `base` to a URL that already starts with
    `<base><assetsDir>/`.
*   **CSS order.** The plugin records each module's imports in source order.
    The order of all CSS files is their order of first visit in one walk of
    that record. The walk starts at the root layout, then takes every other
    layout, page and non-HTML route sorted by `file`. It is depth-first and
    follows a module's imports in source order, a CSS import at its own
    position. "Ties broken by path" in SPEC.md 15.1 is that sort by `file`.
*   **CSS of a module.** A module's CSS files are those it imports, plus those
    of every module it imports that has no component function, followed
    through further modules of that kind.
*   **CSS entries.** With `css: "split"`, the CSS build has one entry per
    distinct layout chain and one per component module that has CSS, and
    one more per pair of a chain and a component module that shares CSS
    files with it, holding the component's files without the chain's. With
    `css: "site"` it has one entry. An entry is a virtual module that imports
    its CSS files in the site-wide order. Output names are
    `<assetsDir>/[name]-[hash].css`, where `[name]` is the base name of the
    entry's first CSS file.
*   **The output folder.** `write.ts` writes to `<outDir>.stato-new`. On
    success it renames `outDir` to `<outDir>.stato-old`, renames the new
    folder to `outDir` and deletes the old one. On a failure it deletes
    `<outDir>.stato-new` and leaves `outDir` alone. At the start of a build,
    a `<outDir>.stato-new` left by an earlier crash is deleted. A
    `<outDir>.stato-old` is renamed back to `outDir` when `outDir` is
    missing, because a crash between the two renames left the previous
    output only there, and is deleted otherwise.
*   **`SS2004`.** In the root layout module, which the plugin names to
    emit-server by its path, emit-server writes the `head` token after the
    last `<meta charset>` or viewport `<meta>` that is a direct child of
    `<head>`, or straight after the opening `<head>` tag when the layout has
    neither. A root layout with no `<head>` element in its own source gets no
    token. `finalise.ts` reports `SS2004` when a page does not start with
    `<html`, has no `head` token, or has no `<body` after the token.
*   **Config options of later milestones.** `scripts`, `entry`, `csp`,
    `budgets`, `redirects`, `load` and `speculation` are refused when the
    given value is not deeply equal to the default.
*   **Commands not built yet.** `stato dev`, `stato check` and
    `stato explain` print one line naming the milestone that builds them and
    exit with code 1.
*   **`stato preview`.** Level 0 serves a file for its exact path. Level 1
    also serves `index.html` for a folder path. Level 2 also answers a
    missing path with the content of `404.html`, and compresses HTML, CSS,
    JavaScript, JSON, XML, SVG and plain text with gzip when the request
    accepts it. A missing path is status 404 at every level, with a plain
    "Not found" body when there is no `404.html` or the level is below 2. A
    request path that resolves outside the output folder is a 404. The MIME
    type comes from a fixed table by extension in `static.ts`, with
    `application/octet-stream` for the rest. On `localhost` the server
    listens on `127.0.0.1` and on `::1` (skipped where the machine has no
    IPv6 loopback). With `--host`, a request whose `Host` header names
    another host is refused with status 403; `localhost` accepts the three
    loopback names, and `0.0.0.0` or `::` also accepts the addresses of the
    machine's network interfaces, read on each request.
*   **The text report.** One line per page, in route order: the output file,
    the HTML bytes and the script bytes.
*   **Running a feature fixture.** `test/fixtures.test.ts` compiles
    `input.tsx` with emit-server and compares the result with `server.ts`. It
    then writes the emitted text to a folder under `.tmp/`, imports it, and
    renders the default export as a page with empty params, no props and the
    URL `https://example.com/`. `page.html` is the result of `finish`. A
    folder may also hold `layout.tsx`, which is compiled as the root layout
    with the expected file `layout.server.ts`; `page.html` is then the
    finished page, with the head tags injected. This is the one place a
    server module runs outside a worker. `UPDATE_FIXTURES=1 npm test`
    rewrites the expected files; `node --test` passes no flag on to a test
    file, so the switch is an environment variable.
*   **Sites the tests build.** A test site lives under `.tmp/` in the
    repository, which `.gitignore` lists. `test/helpers/site.ts` writes the
    files, or copies a project fixture, and links
    `.tmp/<name>/node_modules/statosphere` to the repository root as a
    junction. The site then resolves `statosphere` like an installed package,
    so `npm test` needs `npm run build` to have run.
*   **The JSX type generator.** `scripts/gen-jsx-types.ts` finds
    `lib.dom.d.ts` in `session.files()` and reads its syntax tree with
    `session.tree`. It needs no type query: it reads `HTMLElementTagNameMap`,
    each element interface with its `extends` clauses, and each property's
    `readonly` modifier and type annotation. SVG and MathML elements get an
    open attribute type in M0. `key`, `ref`, `use` and `load` are written by
    the generator from a fixed header. The `on*` handlers come from the
    library's event maps, with a hand-kept table of their camel-case names. The type-check
    test runs the `tsc` program on a test site and reads its output, as the
    layout spike did.

### Target Files to Create/Modify

#### 1. Repository root, `lint-rules/` and `.github/`

| File                       | M  | Purpose                                                                                                                         |
| -------------------------- | -- | ------------------------------------------------------------------------------------------------------------------------------- |
| `package.json`             | M0 | Package name `statosphere`; binaries `stato` and `statosphere`; exports `.`, `./test`, `./register`, `./jsx-runtime`, `./render`; `esbuild` (`^0.28.2`) and `typescript` (`^7.1.2` since M13, a range that admitted betas before) as dependencies; `@playwright/test`, `@biomejs/biome` (`^2.6.8`) and `@types/node` (`^22`) as dev dependencies; `sideEffects: false`; `engines.node` `>=22.18`; scripts `build` (`tsc --build`), `check` (`tsc -p tsconfig.check.json`), `lint` (`biome lint .`), `test` (`node --test "test/*.test.ts"`), `test:browser` (`playwright test`, with `--pass-with-no-tests` until the first browser test exists), `verify` (`build`, `check`, `lint`, `test` and `test:browser` in that order, stopping at the first failure) |
| `package-lock.json`        | M0 | Written by `npm install` and committed, because CI runs `npm ci`                                                                |
| `biome.json`               | M0 | Lint setup for the repository; ignores `dist/`, `fixtures/`, `examples/` and `.tmp/`; the restricted-imports rule refuses `typescript` and every `typescript/*` path, type-only imports included, outside `src/compiler/ts/`; M5 adds the custom rule for `src/client/` |
| `lint-rules/no-client-side-effects.grit` | M5 | The custom rule, as a Biome plugin: no top-level side effect and no module-level state in `src/client/` beyond the one `WeakMap` each in `props.ts` and `context.ts` |
| `tsconfig.json`            | M0 | Compiles `src/` for Node to `dist/`, with declarations, in strict mode. Excludes `src/client/` and `src/dev/browser/`, which have their own configs and are referenced as projects                                    |
| `tsconfig.check.json`      | M0 | Type-checks `test/` and `scripts/` with no output                                                                               |
| `.gitignore`               | M0 | Ignores `dist/`, `node_modules/`, `.tmp/`, `test-results/` and `playwright-report/`; also the working files an EGM review writes to the repository root, `/*_report.md` and `/design_draft.md`                                                                                |
| `Architecture.md`          | M0 | The map of what is built: parts, processes, build graphs, entry points and dependencies. Kept by the `keep-architecture-updated` skill |
| `README.md` | M0 | What the project is and a small getting started, without a status since 0.1.0 |
| `CONTRIBUTING.md` | M13 | How to run the build and the tests |
| `AGENTS.md`, `CLAUDE.md` | M15 | The rules for coding agents, moved from `.claude/CLAUDE.md`, and a file that includes them |
| `evals/agents/` | M15 | `scenarios/`, a brief, given files and checks for each of five sites, `run.ts`, which starts agents on a local registry, `grade.ts` with what the checks share in `grading.ts`, and `audit.ts`, which reads a transcript |
| `scripts/notes.ts` | M15 | `npm run notes -- <file>`: the bullets of `docs/code-notes.md` about a file |
| `.github/workflows/ci.yml` | M0 | Runs on `ubuntu-latest` with Node 22.18.0 and Node 24, on each push. The legs of `npm run verify` run side by side: one job builds, checks, lints and runs `npm test`, and the browser tests have a job for Chromium and two each for Firefox and WebKit. Other jobs run `npm run upstream`, `npm run starters`, and `npm run smoke` on Linux and Windows. M1 adds the size test and M2 the parity test |
| `SPEC.md` (Modify)         | M0 | Applies every row of "Changes this plan makes to SPEC.md". The edits are made on top of the uncommitted changes `SPEC.md` has today                                                                             |

#### 2. `src/` top level, `src/types/` and its generator

| File                           | M  | Purpose                                                                                                         |
| ------------------------------ | -- | --------------------------------------------------------------------------------------------------------------- |
| `src/index.ts`                 | M0 | The public entry: `defineConfig`, `Head`, `raw`, and the types `PageProps`, `LayoutProps`, `Children`, from M15 `Visitor`           |
| `src/real-path.ts` | after M15 | The one name of a file: the path behind a link, a `subst` drive or a short name of Windows |
| `src/types/index.d.ts`         | M0 | The package's types entry: re-exports the public types and references `runes.d.ts` and `jsx.d.ts`               |
| `src/types/imports.d.ts`       | M1 | Declares the imports the plugin handles so author code type-checks under `stato check`: `*.css` as a side-effect import, and each asset extension of SPEC.md 15.2 as a module whose default export is the hashed URL string. Added in M1 because `stato check` prints TypeScript's diagnostics, and without it the reference site reports TS2882 for `import "./site.css"` |
| `src/types/runes.d.ts`         | M0 | Declares the runes as globals so author code type-checks: `$state`, `$derived`, `$effect`, `$client`, `$ref`, `$id`, `$dev`, `$resource`, `$context`, `$use`, `$store`. The whole file is written in M0, because `index.d.ts` references it and `$id` is compiled in M0. A rune declared here before its milestone type-checks and is then refused by the compiler |
| `src/types/jsx.d.ts`           | M0 | Generated element and attribute types, including `key`, `ref`, `use`, `load` and the `on*` handlers             |
| `src/types/jsx-runtime.d.ts`   | M0 | Types-only module that points TypeScript at `jsx.d.ts` for the `statosphere` JSX import source                  |
| `scripts/jsx-attribute-exceptions.ts` | M0 | The hand-kept renames, additions and removals the generator applies                                      |
| `scripts/gen-jsx-types.ts`     | M0 | Reads the syntax tree of TypeScript's DOM library through the session, applies the mapping and the exception table, and writes `jsx.d.ts`. Run by hand when the TypeScript version changes; CI fails if the checked-in file differs from a fresh run    |

#### 3. `src/cli/` and `src/config/`

| File                          | M  | Purpose                                                                                                |
| ----------------------------- | -- | ------------------------------------------------------------------------------------------------------ |
| `src/cli/main.ts`             | M0 | Entry for both binaries. Reads the command name and calls its command function. Exit code 0 on success and 1 on any error, an unknown command included. A command a later milestone builds prints one line naming that milestone and exits with code 1 |
| `src/cli/args.ts`             | M0 | Parses flags (`--config`, `--port`, `--host`, `--report`, `--level`, from M2 `--sourcemap`, from M7 `--emit`, and from M15 `--width`) with `parseArgs` from `node:util` |
| `src/cli/commands/build.ts`   | M0 | Runs the build and prints the report                                                                   |
| `src/cli/commands/check.ts`   | M1 | Runs TypeScript's diagnostics and the server and client builds with no render, so it reports no render-time code; writes nothing to `outDir` |
| `src/cli/commands/dev.ts`     | M2 | Starts the dev server                                                                                  |
| `src/cli/commands/preview.ts` | M0 | Serves the output folder at host level 0, 1 or 2 (SPEC.md 19.1)                                                       |
| `src/cli/commands/explain.ts` | M3 | Prints one component's two variants, markers and captures                                              |
| `src/cli/commands/look.ts` | M15 | Opens built pages in an installed browser, or runs a file of visits, and prints what went wrong |
| `src/cli/inspect.ts` | M15 | What a page and a visit share: listening for problems, waiting for components, their names, pictures |
| `src/cli/visits.ts` | M15 | Reads a file of visits and runs each: finding a target by its name, mouse and keys, answers to requests |
| `src/cli/visitor.ts` | M15 | The public types of a visit: `Visitor` and what it needs |
| `src/cli/keys.ts` | M15 | The keys `press` and `type` know, with their codes |
| `src/cli/browser.ts` | M15 | Finds the browser, starts it and speaks the DevTools protocol over a pipe |
| `src/cli/commands/guide.ts` | M15 | Prints a file of `docs/guide/`, and the lists made from them |
| `src/config/define.ts`        | M0 | `defineConfig` and the config type, one field per option in SPEC.md 5.3, without the `deploy` options. Both `urls` values work from M0 |
| `src/config/defaults.ts`      | M0 | The default value of every option, in one place                                                        |
| `src/config/library.ts`       | M10 | The `library` option: its checks, what is refused beside it, the package it is |
| `src/config/csp.ts`           | M10 | The default policy and the check of directives, for the config and for `renderPage` |
| `src/cli/build-output.ts`     | after M15 | What `stato build` prints: the steps as they run, the short warnings and the summary (SPEC.md 17.7) |
| `src/build/progress.ts`       | after M15 | The steps of a build, and how it tells of them |
| `src/cli/interrupted.ts`      | M10 | Waits for Ctrl+C, for `stato dev` and `--watch` |
| `src/config/load.ts`          | M0 | Bundles `stato.config.ts` with esbuild into the cache folder and imports it by file URL                |
| `src/config/validate.ts`      | M0 | Rejects unknown keys and wrong types with a message naming the option. An option whose feature a later milestone builds (`scripts`, `entry`, `csp`, `budgets`, `redirects`, `load`, `speculation`) accepts only a value deeply equal to its default until then; another value is a config error that names the option |

#### 4. `src/compiler/`: TypeScript layer and shared pieces

| File                                | M  | Purpose                                                                                                      |
| ----------------------------------- | -- | ------------------------------------------------------------------------------------------------------------ |
| `src/compiler/ts/session.ts`        | M0 | The TypeScript session: open project, get tree, batched types, notify change, close; after the child process exits, one restart and one repeat of the request; a second exit on the same request is an error that names the file   |
| `src/compiler/ts/configs.ts`        | 0.8.1 | The configs that a `tsconfig.json` extends, each with a mark that changes when the file does, so that dev asks TypeScript again only then |
| `src/compiler/ts/queries.ts`        | M1 | Type questions the rules need: members of a literal union, fields of a type, whether a type is serialisable, whether it is `any`, `unknown` or an error type |
| `src/compiler/ts/nodes.ts`          | M0 | Syntax helpers: walk a tree, recognise JSX forms, rune calls and component functions                         |
| `src/compiler/css-tables.ts`        | M15 | The longer names that each CSS shorthand fills in, and whether two names set the same side |
| `src/compiler/ts/calls.ts`          | after M15 | Reads `return render({ … })` as the element `<render …>`, in the tree itself |
| `src/compiler/ts/elements.ts`       | after M15 | Reads `<Slot of={render}>` and an element given to it as one element with the attributes of both, in the tree itself |
| `src/compiler/html-tables.ts`       | M0 | Hand-kept lists the emitters and render helpers share: void elements (SPEC.md 7.4), boolean attributes (7.3), URL attributes (21), the media elements whose `src` admits `data:image/` and `blob:` (`img`, `video`, `audio`, `source`, `track`; 21), the React attribute names of `SS1010` with the HTML name of each (`className`, `htmlFor`, `tabIndex`, `readOnly`, `maxLength`, `minLength`, `autoFocus`, `autoComplete`, `autoPlay`, `playsInline`, `colSpan`, `rowSpan`, `srcSet`, `srcDoc`, `crossOrigin`, `httpEquiv`, `acceptCharset`, `charSet`, `encType`, `noValidate`, `formAction`, `spellCheck`, `contentEditable`, `inputMode`, `enterKeyHint`, `useMap`, `dateTime`, `allowFullScreen`, `referrerPolicy`, `hrefLang`), from M1 the non-bubbling events (9.2), the reflected properties and ARIA properties of the binding statements (8.4) and the compiler's own attributes (7.5), and from M3 the already-fired and passive events (9.2). Each list names the HTML specification section it was copied from |
| `src/compiler/splice.ts`            | M0 | Builds output text by copying source ranges and inserting generated text, recording each copied range        |
| `src/compiler/aliases.ts` | after M15 | Where the `paths` of the nearest `tsconfig.json` lead an import |
| `src/compiler/rootless-load.ts` | after M15 | Why a `load` on a component with no element of its own is refused, for the compiler and the render |
| `src/compiler/sourcemap.ts`         | M2 | Turns the recorded ranges into a source map; from M7 also for server variants (SPEC.md 16.7)                                                                  |
| `src/compiler/site-resolve.ts`      | M2 | Records the `onResolve` callbacks of the site's plugins and asks them about one import, so that an import no plugin claims is found on disk; asks their `onLoad` callbacks for the text of a module, and lets the compiler replace what they give esbuild |
| `src/compiler/plugin-modules.ts`    | after M15 | The modules the site's plugins write: their paths, their texts, the folder their imports start from, whether each is compiled and under which name TypeScript has it (SPEC.md 16.1) |
| `src/compiler/reexports.ts`         | after M15 | Leads an import of the client graph past the re-exports of a client variant to the module that declares the name (SPEC.md 16.4) |
| `src/compiler/package-from.ts`      | after M15 | How a server module names a package that a file outside the site imports, and how the render worker reads that (SPEC.md 16.1) |
| `src/compiler/source-packages.ts`   | M7 | Which files belong to a source package, the name of a module inside one, and the file an import of one leads to (SPEC.md 16.1). The ids, the plugin and the dev server ask it |
| `src/compiler/plugin.ts`            | M0 | The esbuild plugin: picks the variant by build mode, defines the virtual modules, strips CSS imports from the server and client graphs and records them; resolves imported assets to hashed URLs (SPEC.md 15.2) with esbuild's `file` loader for `.svg`, `.png`, `.jpg`, `.jpeg`, `.gif`, `.webp`, `.avif`, `.ico`, `.woff`, `.woff2`, `.ttf`, `.otf`, `.mp4`, `.webm`, `.mp3` and `.pdf`, other types being the job of `esbuildPlugins`; keeps packages external in the server build (SPEC.md 17.1); sets `$dev` to `false` in builds so esbuild removes its branches (SPEC.md 18.2); from M7 compiles source packages marked `"statosphere": true` |
| `src/compiler/diagnostics/print.ts` | M10 | Prints a diagnostic from a line and a column, with no source, for `renderPage` |
| `src/compiler/diagnostics/index.ts` | M0 | The diagnostic type, the registry of codes, and the formatter that prints the code frame and the fix         |

#### 5. `src/compiler/analyse/`

| File                                   | M  | Purpose                                                                                                 |
| -------------------------------------- | -- | ------------------------------------------------------------------------------------------------------- |
| `src/compiler/analyse/model.ts`        | M1 | The types of the module model; the facts record joins it with `facts.ts`. The emitters and the fixture tests read these |
| `src/compiler/analyse/index.ts`        | M1 | Runs the stages below in order for one module and returns its model and diagnostics, and its facts once `facts.ts` exists; throws the refusals by position of SPEC.md 26 |
| `src/compiler/analyse/cache.ts`        | M2 | Holds compiled modules by file; recomputes one when its text changes, when a module whose tree analyse or emit-server read for it does or, when it holds a live component or writes `load` on a component, when any module in its transitive imports changes in a way its importers can see (M9); drops everything when `tsconfig.json` or an ambient declaration file changes                 |
| `src/compiler/analyse/surface.ts`      | M9 | What the importers of a module can see of it, read from its syntax, and whether two versions show the same |
| `src/compiler/analyse/spreads.ts`      | M9 | The bindings of a spread of the props, and where a spread attribute on a host element is refused: when it reads other state, after a bound attribute, and on an entry of `<Head>` |
| `src/compiler/analyse/facts.ts`        | M3 | Builds a module's facts from its syntax tree alone: which exports are components, which are live, stores and contexts |
| `src/compiler/analyse/components.ts`   | M1 | Finds components, decides live or static, checks the single-root rule                                   |
| `src/compiler/analyse/classify.ts`     | M1 | Marks each statement and expression of a component body as server or client code                        |
| `src/compiler/analyse/state.ts`        | M1 | `$state` and `$derived` declarations and their rules (`SS1100` to `SS1105`)                             |
| `src/compiler/analyse/bindings.ts`     | M1 | Finds bindings in JSX, decides what each one writes, applies the attribute and text rules               |
| `src/compiler/analyse/events.ts`       | M1 | Handlers: direct or delegated, capture phase, non-bubbling events (SPEC.md 9.2); from M3 passive and already-fired checks; after 0.2.1 the handlers given to components |
| `src/compiler/analyse/captures.ts`     | M1 | Which build-time values client code reads, which fields, and where each is written; type narrowing arrives in M4 |
| `src/compiler/analyse/markers.ts`      | M1 | Gives each marked element its number in source order                                                    |
| `src/compiler/analyse/flush.ts`        | M1 | The flush plan: bits, dependency masks, merged groups, read-time recomputation of derived values        |
| `src/compiler/analyse/ids.ts`          | M1 | Component ids from a hash of path and name, with the collision rule (SPEC.md 16.5). The hash input is the module's path relative to `srcDir` (SPEC.md 16.5), with forward slashes on every platform, then `#`, then the export name, or the function name when the component is not exported. The hash is SHA-256. Letter n of the id is byte n of the hash modulo 26, as `a` to `z`; a colliding pair takes byte 4 as a fifth letter                                     |
| `src/compiler/analyse/branches.ts`     | M3 | Conditionals on state: branch elements, nesting, which bindings each branch guards                      |
| `src/compiler/analyse/refs.ts`         | M3 | `$ref` and `$ref.all` and their rules                                                                   |
| `src/compiler/analyse/effects.ts`      | M3 | `$effect` and `$client`: dependencies, order, cleanup                                                   |
| `src/compiler/analyse/load.ts`         | M3 | The `load` attribute and `use` on host elements                                                         |
| `src/compiler/analyse/tags.ts`         | M3 | Tags held in a variable: host element or component by type, the member names, and `SS1013`              |
| `src/compiler/analyse/runs.ts`         | M3 | The runs of SPEC.md 8.11: nested functions, awaits, and the wrappers of client functions named as values |
| `src/compiler/analyse/lists.ts`        | M4 | Recognises projections and client lists, their keys and row rules                                       |
| `src/compiler/analyse/controls.ts`     | M4 | Control bindings on form elements and the `SS1142` type rule                                            |
| `src/compiler/analyse/resource.ts`     | M5 | `$resource`: its three state variables, its dependencies and its options                                |
| `src/compiler/analyse/live-props.ts`   | M6 | The live props of a component, the state a parent passes to them (`SS1141`) and the handlers it takes, by name, as `props.name` or in a rest |
| `src/compiler/analyse/changed.ts`      | M15 | The names that a bare top-level statement changes, which the browser would have with an older value (SPEC.md 8.8) |
| `src/compiler/analyse/given.ts`        | M15 | The names whose value another name may stand for at a place in the code, for `changed.ts`                |
| `src/compiler/analyse/unarrived.ts`    | M15 | Whether a flush at the start would write a live prop that has no value yet, and the bit that keeps it from it |
| `src/compiler/analyse/passes.ts`       | M6 | Which props of which components receive state or a handler, over all the modules the pages reach, from syntax alone |
| `src/compiler/analyse/shapes.ts`       | M14 | What each component gives back, from its text: one element, its children, or something else |
| `src/compiler/analyse/places.ts`       | M14 | Where the site uses a component: as the root of a live one, or with live props in a side of a branch, or with elements in a side of another one, over all the modules the pages reach |
| `src/compiler/analyse/first.ts`        | M15 | Which `$state` only keeps the first value of a prop or of a context |
| `src/compiler/analyse/react.ts`        | M15 | Finds the names of React in a module: `SS1020` |
| `src/compiler/analyse/context.ts`      | M6 | `$context`, `$context.live`, `$use`; the provider rule (`SS1400`) is in `analyse/shared.ts` |
| `src/compiler/analyse/parts.ts`        | M6 | A component as part of a client-list row, or as the row of a list: the model of its row variant, whether it keeps an instance, and what a row refuses in it |
| `src/compiler/analyse/stores.ts`       | M6 | `$store` declarations and their options, the `key` rule (`SS1420`)                                      |
| `src/compiler/analyse/forms.ts`        | after M15 | The forms of a component that chooses its root in the build, and the values a tag can hold |
| `src/compiler/analyse/gifts.ts`        | after M15 | What a use of a component gives by its text, spreads included |
| `src/compiler/analyse/failed.ts` | after M15 | The names of a declaration that has an error, so that no later stage reports a use of them |
| `src/compiler/analyse/heard.ts` | after M15 | How a component hears what a visitor did to a control in it, at any depth, before its script started |
| `src/compiler/analyse/settle.ts` | after M15 | Runs steps over the whole site until none has news, each only where what it reads has changed |
| `src/compiler/analyse/starts.ts` | after M15 | Whether the build renders no row of a list, and what a part that is shown later begins with |
| `src/compiler/analyse/shared.ts`       | M6 | The fields of stores and live contexts a component reads and assigns, as state variables, and its channels |

#### 6. `src/compiler/emit-server/` and `src/compiler/emit-client/`

| File                                      | M  | Purpose                                                                                            |
| ----------------------------------------- | -- | -------------------------------------------------------------------------------------------------- |
| `src/compiler/emit-server/index.ts`       | M0 | Writes a module's server variant from its model, or from the syntax tree alone for a static module. In M0 a module with a call to any rune other than `$id`, or with an `on*` attribute, is refused with a plain error saying live components arrive in M1; M1 replaces that error with the refusals by position of SPEC.md 26, thrown by `analyse/index.ts`. `$id` is the one rune M0 compiles (SPEC.md 7.6) |
| `src/compiler/emit-server/jsx.ts`         | M0 | JSX to string concatenation with escaping calls; component calls with the render context; reports `SS1010` and `SS1011`, which need only the syntax tree, or from M3 the model for a tag held in a variable |
| `src/compiler/emit-server/head.ts`        | M0 | The head placeholder in the root layout and the hoisting of `<Head>` content                       |
| `src/compiler/emit-server/markers.ts`     | M1 | Writes `data-c`, `data-r`, `data-i`, `data-v` and the capture attributes into the output; from M3 `data-l` and the attributes for `use` and behaviours; from M4 control bindings and data islands; from M6 `data-o`, `data-x` and build-time context providers           |
| `src/compiler/emit-server/branches.ts`    | M3 | Active branch in place, inactive branch in a template with its bindings left out                   |
| `src/compiler/emit-server/lists.ts`       | M4 | Projection rows in order with their data island; client-list rows with keys and the row template   |
| `src/compiler/emit-server/parts.ts`       | M6 | The skeleton of a component inside a row's template                                                |
| `src/compiler/emit-client/index.ts`       | M1 | Writes a module's client variant: kept module-scope code plus one attach function per live component |
| `src/compiler/emit-client/attach.ts`      | M1 | The attach function: reading captures, element lookups, the ownership check, the attach order (SPEC.md 10.2)      |
| `src/compiler/emit-client/compose.ts` | after M15 | The module that starts a component with those that a page shows inside it, where it can return one of several |
| `src/compiler/emit-client/flush.ts`       | M1 | The flush function and the call to it at the end of a handler; from M3 the other runs of SPEC.md 8.11 |
| `src/compiler/emit-client/bindings.ts`    | M1 | One statement per binding, by kind; from M4 control bindings                                                                 |
| `src/compiler/emit-client/events.ts`      | M1 | Listener registration and delegation (SPEC.md 9.2); from M3 already-fired calls and passive listeners |
| `src/compiler/emit-client/branches.ts`    | M3 | Moving a branch in and out, the placeholder, guarded bindings                                      |
| `src/compiler/emit-client/effects.ts`     | M3 | Effects and their cleanups, `$client` bodies                                                       |
| `src/compiler/emit-client/controls.ts`    | M4 | Reads and writes controls at attach and at `pageshow`                                              |
| `src/compiler/emit-client/lists.ts`       | M4 | Projection recomputation; in M5 the fill function and the call to `reconcile`                      |
| `src/compiler/emit-client/resource.ts`    | M5 | The inline code of a resource: request, abort, stale-result check                                  |
| `src/compiler/emit-client/shared.ts`      | M6 | What a component does with live props, live contexts and stores: receive, provide, consume, compare, tell the other readers. One file, because the three share the flush |
| `src/compiler/emit-client/parts.ts`       | M6 | The row variant of a component: a fill function, with state one that makes an instance, or with effects, resources, contexts or stores one that its list also starts and stops |
| `src/compiler/emit-client/stores.ts`      | M6 | A module's `$store` calls, written as calls of the store helpers                                   |

#### 7. `src/compiler/diagnostics/`: one file per code

Each file holds one code's message, its fix text and its docs link, as SPEC.md
section 24 requires. Files are named `ss<code>.ts` and are created in the
milestone that implements the rule.

| Milestone | Files (`src/compiler/diagnostics/ss<code>.ts`)                                                           |
| --------- | -------------------------------------------------------------------------------------------------------- |
| M0        | 1010, 1011, 2001, 2002, 2003, 2004, 2010                                                                 |
| M1        | 1001, 1002, 1003, 1012, 1030, 1031, 1100, 1101, 1102, 1103, 1104, 1105, 1131, 1132, 1133, 1134, 1200, 1201 (retired after 0.2.1), 2020 |
| M2        | 4001, 4003, 4004                                                                                         |
| M3        | 1013, 1110, 1111, 1112, 1120, 1150, 1210, 1410 (retired after 0.5.0), 4002                                                           |
| M4        | 1130, 1142, 1300, 1301, 2040, 3020, 3030                                                                 |
| M5        | 1310, 4005, 4006                                                                                         |
| M6        | 1141, 1400, 1420, 2030, 2050                                                                       |
| M7        | 2060, 3010 (`SS2070` is removed with `stato deploy`)                                                     |
| M15       | 1020, 1151, 1900 |

Codes are listed in SPEC.md section 20. Each is detected in one file:

| Detected in                              | Codes                                      |
| ---------------------------------------- | ------------------------------------------ |
| `emit-server/jsx.ts`                     | 1010, 1011                                 |
| `analyse/components.ts`                  | 1001                                       |
| `analyse/captures.ts`                    | 1002, 1003, 1130, 1131, 1132, 1133, 1134   |
| `analyse/bindings.ts`                    | 1012, 1030                                 |
| `analyse/classify.ts`                    | 1031                                       |
| `analyse/state.ts`                       | 1100 to 1105                               |
| `analyse/refs.ts`                        | 1110, 1111, 1112                           |
| `analyse/effects.ts`                     | 1150, 1151                                 |
| `analyse/react.ts`                       | 1020                                       |
| any analyse stage and `emit-client/`, through `refuse` in `analyse/index.ts` | 1900 |
| `analyse/events.ts`                      | 1200                                       |
| `analyse/load.ts`, and `render/spread.ts` for a `use` that only a spread could bring | 1210 |
| `analyse/tags.ts`                        | 1013                                       |
| `analyse/lists.ts`                       | 1300, 1301, 1310                           |
| `analyse/controls.ts`                    | 1142                                       |
| `analyse/live-props.ts`                  | 1141                                       |
| `analyse/shared.ts`                      | 1400                                       |
| `analyse/stores.ts`                      | 1420                                       |
| `render/branch.ts` (at render)           | 1120                                       |
| `render/context.ts` (at render)          | 2030, 2050                                 |
| `render/serialize.ts` (at render)        | 2020, 3020                                 |
| `router/discover.ts`                     | 2001                                       |
| `build/worker.ts`                        | 2002                                       |
| `build/render-pool.ts`                   | 2003, for equal params and for equal output files |
| `build/finalise.ts`                      | 2004, by the rule under "Rules the M0 build follows" |
| `build/links.ts`                         | 2010                                       |
| `render/keys.ts` (at render)             | 2040, 3030                                 |
| `build/budgets.ts`                       | 2060                                       |
| `build/csp.ts` (M7, after 1.0)           | 3010                                       |
| `dev/browser/checks.ts`                  | 4001 to 4006                               |

#### 8. `src/render/`: code that runs inside the render worker

| File                       | M  | Purpose                                                                                                   |
| -------------------------- | -- | --------------------------------------------------------------------------------------------------------- |
| `src/render/index.ts`      | M0 | The `statosphere/render` entry: re-exports the helpers emitted server code calls, as the contract "Render helpers and emitted code" lists them |
| `src/render/html.ts`       | M0 | Escaping, the value type that marks a string as already HTML, which `raw()` and rendered children return (SPEC.md 7.4), joining children, awaiting promises in source order, and the unescaped children of `<style>` and `<script>`, reporting `SS2006`; from M3 `$n`, the name of a tag held in a variable |
| `src/render/attributes.ts` | M0 | Attribute encoding by kind, `class` and `style` forms, and the URL helper that applies `base`, the `.html` rewrite and `safeUrl`, and records each link. From M5 a URL attribute that is a binding gets `safeUrl` alone |
| `src/render/context.ts`    | M0 | The render context: context values, the id counter, the usage record, the parent marker; `createContext` and `finish`, which resolves the id and head tokens |
| `src/render/tokens.ts`     | M10 | The tokens that stand for the head and for the address of an asset until a page is finished |
| `src/render/head.ts`       | M0 | The `Head` export, `$head`, and the replace-by-identity rule (SPEC.md 6.4), applied in document order when the page is finished |
| `src/render/slot.ts`       | after M15 | The `Slot` export, and `$slot`, which joins the attributes of a given element with those of `<Slot>` |
| `src/render/hidden.ts` | after M15 | Renders a part that is not shown yet, a side or the row of a list, and gives an error in it a place and a way out |
| `src/render/raw.ts`        | M0 | `raw()`                                                                                                   |
| `src/render/keys.ts`       | M4 | Called by the list code emit-server writes: checks row keys are unique and valid (`SS2040`) and warns over 2000 rows (`SS3030`) |
| `src/render/list.ts` | M4 | `$list`, which writes the rows of a projection in projected order and the rest with `hidden`, and gives the island the place of each row, and `$row`, a row with its key. Kept apart from `keys.ts`, which holds the key checks only. From M5 also `$rows`, which writes the rows of a client list with `data-k` and then the row template |
| `src/render/controls.ts` | M4 | `value` on `<select>` and `<textarea>` at build time, which HTML has no attribute for |
| `src/render/spread.ts` | M9 | `$s` and `$w`: the attributes of a spread on a host element, and the element's children when the object holds them |
| `src/render/handlers.ts` | after 0.2.1 | `$given`, what a handler from a parent is in the build, and `$takes`, which refuses any other function there |
| `src/render/serialize.ts`  | M1 | Checks a captured value is JSON-serialisable (`SS2020`) and writes it for an attribute or a data island; holds `$c` and `$v`, the helpers that write a root's and a marked element's capture attributes |
| `src/render/branch.ts`     | M3 | `$b`: renders both sides of a branch, wraps the inactive one in its template, marks a component branch's element, reports `SS1120`. From M5 it also writes the standing template of a branch in a client-list row |
| `src/render/scan.ts`       | M3 | A small scanner over the tags of rendered HTML, for `branch.ts`                                           |
| `src/render/behaviour.ts`  | M3 | The behaviour reference type and `$use`, which writes the attributes of a behaviour's root                |

#### 9. `src/router/`

| File                      | M  | Purpose                                                                                          |
| ------------------------- | -- | ------------------------------------------------------------------------------------------------ |
| `src/router/discover.ts`  | M0 | Walks `src/pages/`, builds the route list and the layout chain of each page, reports `SS2001`    |
| `src/router/routes.ts`    | M0 | Route types, URL and output file name for each `urls` mode, percent-encoding of params           |
| `src/router/redirects.ts` | M7 | Checks the `redirects` option; the stub HTML file for a redirect and where it leads |

#### 10. `src/build/`

| File                        | M  | Purpose                                                                                                    |
| --------------------------- | -- | ---------------------------------------------------------------------------------------------------------- |
| `src/build/index.ts`        | M0 | Runs the build steps in order and stops at the first error                                                 |
| `src/build/server-graph.ts` | M0 | The server esbuild build: one entry per server-variant module plus the render entry, code splitting on, hashed file names; hands its output files to the module store                       |
| `src/build/module-store.ts` | M0 | Writes the server build's new output files to `node_modules/.cache/statosphere/`, returns the file URL of the render entry, deletes files that none of the three newest versions use, and removes the folder when the build or the dev server ends |
| `src/build/css-graph.ts`    | M0 | The CSS build, the site-wide order, and each page's subset                                                 |
| `src/build/protocol.ts`     | M0 | The message types between the main process and a render worker, including the usage record                 |
| `src/build/worker.ts`       | M0 | The worker's entry: imports the newest render entry by its file URL, reports `SS2002`, answers `paths`, `render` and `renderFile`; since M9 registers the resolve hook of `module-resolve.ts` |
| `src/build/module-resolve.ts` | M9 | The resolve hook of a render worker: finds the build's own modules from their names, without asking the disk, and gives Node the file that a package of a library is imported from |
| `src/build/render-pool.ts`  | M0 | Starts and ends workers. A build grows from one worker up to the config's `workers`; dev uses one, through `src/dev/renderer.ts`, which holds the recycle rules. A free worker takes the next waiting route, and all pages of a dynamic route go to the worker that ran its `paths`. Turns a worker crash or a 30-second timeout in a build into a build error naming the route. Reports `SS2003`. (The recycle limits rest on the spike's memory figures; the 30 seconds is a starting value.) |
| `src/build/paths-store.ts`  | M0 | Runs inside the worker: keeps each route's `paths` result by reference together with the page module that produced it, and reuses it while that module is still the one the render entry exports; reports the time of a `paths` call over 100 ms |
| `src/render/css.ts`         | M6 | Whether an entry of a `style` object is one whole declaration (SPEC.md 7.3) |
| `src/render/store.ts`       | M6 | `$store`, a store's values in the build, and `$reflects`, which notes the stores a page mirrors |
| `src/build/reflect.ts`      | M6 | The text of the blocking script of a store's `reflect`, shared by the build and the dev server |
| `src/build/finalise.ts`     | M0 | Replaces the head placeholder with the tags a page needs, in the order of SPEC.md 6.3; writes `modulepreload` links (SPEC.md 17.3); from M6 the blocking inline script for store `reflect` (SPEC.md 13.3); from M7 the `speculation` rules (SPEC.md 5.3)                      |
| `src/build/links.ts`        | M0 | Checks recorded internal links against pages, the other files the build writes, public files and redirects |
| `src/build/write.ts`        | M0 | Writes pages, stylesheets and assets to a fresh folder, copies `public/`, swaps it in for `outDir` on success. Reports `SS2005` |
| `src/build/report.ts`       | M0 | The per-page size report, as text and as JSON                                                              |
| `src/build/client-graph.ts` | M1 | The client esbuild build, run after render: entries from the registry of live components and behaviours, limited to those a page rendered. When a module holds more than one live component, each entry's name is followed by `_` and the component name in lower case. Output names are `_stato/[name]-[hash]` for entries, chunks and assets, where `[name]` is the source file's base name in lower case with every character outside `a-z0-9` replaced by `_`, and `[hash]` is esbuild's content hash              |
| `src/build/entry.ts`        | M1 | Generates a page's entry script from its usage record; lazy strategies arrive in M3; `entry: "file"` arrives in M7                        |
| `src/build/csp.ts`          | M7 | Builds the policy of a page from the config's directives and the hashes of its inline scripts and styles, which `src/render/html.ts` records as it renders them (`sourceHash` in `src/render/context.ts`)                                         |
| `src/build/manifest.ts`     | M7 | Makes `stato-manifest.json` and holds the MIME table and cache policies it shares with `stato preview` |
| `src/build/budgets.ts`      | M7 | Measures gzip sizes against `budgets`                                                                      |
| `src/build/inline.ts`       | M7 | `scripts: "inline"`: one classic script per page with no imports                                           |
| `src/build/host-files.ts`   | M7 | Writes `_headers` and `_redirects` for `--emit`                                                            |
| `src/build/library.ts`      | M10 | Builds a library: the CSS, a chunk for every live component, the entries, and the manifest |
| `src/build/library-manifest.ts` | M10 | The type of `stato-library.json`, and the lengths of source lines that place an error without the source |
| `src/library/render.ts` | M11 | What `renderPage` and `mount` share: the component written with a fresh context, and its diagnostics as an error |
| `src/build/hash.ts`, `src/compiler/asset-token.ts` | M11 | The hashes that need `node:crypto`, out of `src/render/` |
| `src/mount/index.ts`, `src/mount/hole.ts`, `src/mount/mount.ts`, `src/mount/window.ts`, `src/mount/tsconfig.json` | M11 | `statosphere/mount`: `mount` and `hole`, and the loading of client chunks into the document of a mount |
| `src/mount/frame.ts` | M11 | The script of a library that runs in that document: the wrappers of `record.ts`, and the import of chunks |
| `src/library/render-page.ts`, `src/library/index.ts` | M10 | `statosphere/library`: `renderPage`, from the manifest to a finished page |
| `src/build/stack-map.ts`    | M7 | Rewrites the frames of an error thrown by server code to the author's files (SPEC.md 16.7), from a second build with maps made only when an error needs it. A part of its own, because the build and the dev server both use it |

#### 11. `src/dev/`

| File                   | M  | Purpose                                                                                                     |
| ---------------------- | -- | ----------------------------------------------------------------------------------------------------------- |
| `src/dev/static.ts`    | M0 | A file server with host levels 0, 1 and 2 (SPEC.md 19.1), used by `stato preview`, with the defaults `--port` 4173, `--host` `localhost` and `--level` 1. In M0 level 2 adds the custom 404 page and gzip; headers and redirects arrive in M7 with the manifest                                          |
| `src/dev/server.ts`    | M2 | The HTTP server: renders the requested page, serves chunks and stylesheets from memory, handles `?nojs` and `?explain`; checks the `Host` header of every request, sends no cross-origin headers, confines served paths to the project, warns when `--host` is not `localhost` |
| `src/dev/site.ts`      | M2 | The warm site: config, routes, session, the three graphs and the renderer, and one rebuild from a batch of changes to a list of events |
| `src/dev/surfaces.ts`  | M9 | Tells the session of changed files and answers which of them look the same to their importers; trusts nothing the compiler may have read before its notice |
| `src/dev/renderer.ts`  | M2 | The one long-lived render worker: imports a new render entry while the client and CSS builds run, switches to it when they succeed, renders one page or file on request, is recycled after 50 rebuilds, above 512 MB of heap, after 30 seconds with no answer, or on an outside change |
| `src/dev/page.ts`      | M2 | The data a page sends to the dev client, its entry module, the error page and what `?explain` shows                                                    |
| `src/dev/watch.ts`     | M2 | File watching, recursive on Windows and macOS and folder by folder on Linux, where Node's recursive mode misses files replaced by a rename. Changes are collected until 10 ms pass without an event, at most 50 ms, and handled as one batch, with duplicates removed. A change to a project file outside the import graph, the output folder and `node_modules` recycles the worker, rebuilds the CSS when the site has plugins, and sends `reload`                                                                |
| `src/dev/classify.ts`  | M2 | The change classifier: compares hashes before and after a rebuild and picks the events                      |
| `src/dev/events.ts`    | M2 | The Server-Sent Events endpoint                                                                             |
| `src/dev/browser/tsconfig.json` | M2 | Compiles this folder for the browser with the DOM library. The dev server bundles `client.ts` with esbuild at start and serves it at `/_stato/dev.js` (SPEC.md 18.1) |
| `src/dev/browser/client.ts` | M2 | The dev client that runs in the browser: keeps the last server HTML, applies the `html` diff, swaps components and stylesheets |
| `src/dev/browser/patch.ts`, `src/dev/browser/roots.ts` | M11 | The difference of two server HTMLs put on the live DOM, with holes, and the live roots that run or wait. Shared by the dev client and `mount` |
| `src/dev/browser/look.ts` | M15 | What `stato look` runs in the page: the scroll, what has not started, what is too wide, and for visits what an element is, where to click it and how a field is set. Here because this folder compiles with the DOM library; the dev client does not import it |
| `src/dev/browser/overlay.ts` | M2 | The error overlay and the `?explain` overlay, in the browser                                                |
| `src/dev/browser/checks.ts` | M2 | The dev-only run-time checks that emitted code calls (`SS4001` to `SS4006`), and state freezing             |
| `src/dev/browser/record.ts` | M3 | Records what an instance's client code sets up (listeners, timers, observers, sockets, workers) and undoes it on dispose (SPEC.md 18.3) |

#### 12. `src/client/`: helpers that reach the browser

| File                       | M  | Purpose                                                                                          |
| -------------------------- | -- | ------------------------------------------------------------------------------------------------ |
| `src/client/tsconfig.json` | M0 | Compiles this folder for the browser to `dist/client/`, with the DOM library and no Node types. The root config references it as a TypeScript project reference                     |
| `src/client/reconcile.ts`  | M5 | Keyed list update: reuse, clone, remove, the fewest moves; since M8B it keeps its rows between passes and holds `text`, which writes the text of a row |
| `src/client/safe-url.ts`   | M0 | The URL allow-list. Uses no DOM and no Node API, so `src/render/attributes.ts` imports it at build time and the browser helpers import it from M5 |
| `src/client/props.ts`      | M6 | `push` and `receive` for live props, with one `WeakMap`                                          |
| `src/client/turn.ts`       | after M15 | Which form of a component runs next, where one element holds the component more than once |
| `src/client/deep.ts`       | M14 | The lookup of a component whose elements may stand in a hidden side of another: it enters templates |
| `src/client/pause.ts`      | M14 | Runs the cleanups and the effects of a component when a branch hides and shows it |
| `src/client/style.ts`      | M15 | Writes the entries of a style that share a side in the order of the object |
| `src/client/early.ts`      | after M15 | Runs the handler of a control for what a visitor did before the script |
| `src/client/early-hard.ts` | after M15 | What `early` needs for a radio button, a field with only `change` and a control in a row |
| `src/client/early-rows.ts` | after M15 | Looks for changed controls in the rows of the build, and makes the rows only then |
| `src/client/wake.ts`       | after M15 | Tells a component when all above it have started, and hands it the function of `early` |
| `src/client/context.ts`    | M6 | Provider registry and consumer lookup for live contexts, with one `WeakMap`                      |
| `src/client/context-scopes.ts` | after M15 | Finds the provider of a live context for a root, among the elements before and around it |
| `src/client/store.ts`      | M6 | Store subscription, persistence, versions and migration, storage events                          |

#### 13. `src/test/` (after 1.0)

| File                   | M  | Purpose                                                                                               |
| ---------------------- | -- | ----------------------------------------------------------------------------------------------------- |
| `src/test/index.ts`    | M8 | `render` and `attach` for site authors                                                                |
| `src/test/register.ts` | M8 | Registers the Node module hook                                                                        |
| `src/test/hook.ts`     | M8 | The hook itself: compiles `.tsx` on import through analyse and emit; registered with `module.registerHooks`, which Node 22 marks as in active development                                   |
| `src/test/compiler.ts` | M8 | The worker the hook waits for: one TypeScript session, the server plugin for a test file, the client build for `attach` |
| `src/test/registry.ts` | M8 | Which function is which live component, filled by a line the hook adds to a compiled module           |

#### 14. `test/` and `playwright.config.ts`: the framework's own tests

| File                               | M  | Purpose                                                                                                |
| ---------------------------------- | -- | ------------------------------------------------------------------------------------------------------ |
| `test/router.test.ts`              | M0 | Route discovery, duplicate routes, file names for both `urls` modes                                    |
| `test/render.test.ts`              | M0 | Escaping, attribute encoding, head replacement, async order                                            |
| `test/session.test.ts`             | M0 | The TypeScript session: batched types, change notification, restart after the process is killed        |
| `test/helpers/site.ts`             | M0 | Writes a test site, or copies a project fixture, under `.tmp/` and links `statosphere` into it. Used by every test that builds a site |
| `test/build.test.ts`               | M0 | A static site builds; the fresh-folder swap; link errors; `paths` runs once per build; a module in the cache folder resolves a package import; the cache folder is gone after the build; a second `rebuild()` of one server graph after an edit writes only the changed modules' files; an `esbuildPlugins` entry runs |
| `test/preview.test.ts`             | M0 | The file server at each host level: exact paths, folder paths, the 404 page, gzip, MIME types, a path outside the folder, the `Host` check |
| `test/invariants.test.ts`          | M0 | Over the HTML files of the output: no `<script>` on static pages and no reserved attribute (SPEC.md 7.5) on an element the compiler did not mark. Over every output file: no `innerHTML`, two builds byte-identical. Over the repository: `dependencies` in `package.json` holds `esbuild` and `typescript` only, and `biome lint` refuses a file outside `src/compiler/ts/` that imports `typescript`. Each scan has a guard case fed bad input |
| `test/fixtures.test.ts`            | M0 | Compiles every fixture folder and compares with its expected files; `UPDATE_FIXTURES=1` rewrites them  |
| `test/diagnostics.test.ts`         | M0 | Every code has a trigger that produces it and a near miss that does not                                |
| `test/sizes.test.ts`               | M1 | The byte ceilings of SPEC.md 25.1                                                                      |
| `test/analyse.test.ts`             | M1 | Analyse by name: component discovery, bits, masks, markers, capture slots, module-scope reach, ids, the refusals by position and the request counts, so a wrong mask is not only a fixture diff |
| `test/dev-emit.test.ts`            | M2 | The dev form of the client variant and its source map                                                  |
| `test/explain.test.ts`             | M3 | `stato explain`: its parts in order, and the error for an unknown or ambiguous name                    |
| `test/record.test.ts`              | M3 | The record of `src/dev/browser/record.ts` against a scope of its own: the current instance, what leaves the record and what dispose undoes |
| `test/runs.test.ts`                | M3 | The emitted text of each kind of run and assignment of SPEC.md 8.11                                    |
| `test/load.test.ts`                | M3 | Facts, the `load` attribute, `data-l` and the usage record per id and strategy                         |
| `test/behaviour.test.ts`           | M3 | The behaviour stub, `$use`, its props and its client entry                                             |
| `test/helpers/dev.ts`              | M2 | Starts `stato dev` on a test site and waits for its address                                            |
| `test/helpers/dev-site.ts`, `edit-time.ts`, `utility-css.ts` | M2 | The sites the dev tests use, the edit timer, and a stand-in for a utility CSS plugin |
| `test/browser/hot-reload.spec.ts`  | M2 | Each row of SPEC.md 18.3 in a browser: what changes, and which state survives                          |
| `test/browser/edit-time.spec.ts`   | M2 | The time from a saved file to an updated browser on the reference site, run alone after the others     |
| `test/test-helpers.test.ts` | M8 | `render`, `attach` and the hook of `statosphere/register`, in a site of their own |
| `test/docs.test.ts` | M8 | The sites, the library and the test that the guides show, from `examples/guides/`; the links to files in the readme, the changelog and the release guide |
| `test/dev.test.ts`                 | M2 | The change classifier; `paths` results reused while the page module is unchanged and rerun when it or one of its imports changes; a class instance in a stored result passes `instanceof` after an edit elsewhere; a content file change recycles the worker |
| `test/surface.test.ts`             | M9 | What importers see of an edit and what they do not; a warm dev site gives what a new one gives after each kind of edit |
| `test/module-resolve.test.ts`      | M9 | The resolve hook of the render worker |
| `test/library-packages.test.ts`    | after M15 | The packages a library of a workspace imports, in the layout pnpm leaves |
| `test/lint-rule.test.ts`           | M5 | The custom lint rule reports a side effect and module-level state, and accepts the two allowed `WeakMap`s |
| `test/config.test.ts`              | M0 | Defaults, unknown keys, wrong types; flag parsing                                                      |
| `test/hosting.test.ts`             | M7 | The policy, redirects, the manifest, `--emit`, `entry: "file"`, inline scripts, speculation and budgets, on built sites |
| `test/source-packages.test.ts`     | M7 | A source package, installed and linked, in a build and in dev |
| `test/stack-map.test.ts`           | M7 | Stack traces of build-time code, in a build and in dev |
| `test/browser/hosting.spec.ts`     | M7 | The example site at host levels 0, 1 and 2 with nothing its policy blocks, and an inline page opened from disk |
| `test/output.test.ts`              | M0 | Head tag order, CSS order and per-page subset, the report; from M2 source maps |
| `test/bench.test.ts`               | M2 | Runs the edit loop and a full build on the generated site and compares with SPEC.md 25.3; run by `npm run bench`, skipped by `npm test` |
| `scripts/gen-bench-site.ts`        | M0 | Writes a StatoSphere site to `.tmp/bench-site`: 200 components, 20 static pages and one dynamic route of 480 pages, the sizes the worker spike used. Static components in M0; M1 makes some of them live |
| `scripts/upstream-suites.ts` | after M6 | Checks out TodoMVC and js-framework-benchmark at fixed commits under `.tmp/upstream/` and runs their own tests on the two examples of those names; since M8B, `npm run upstream -- time` times the second against its `vanillajs` entry |
| `test/browser/hosts.ts`            | M0 | Builds `examples/site`, then starts and stops `python3 -m http.server`, `busybox httpd -f -p <port>` and `stato preview --level 2` on the build output, each on a free port. When a host program is missing, as on Windows, its tests are skipped with a message that names the program. When the `CI` environment variable is set, a missing program is an error and not a skip                    |
| `test/outside.test.ts`, `test/library-config.test.ts`, `test/library.test.ts`, `test/library-commands.test.ts`, `test/render-page.test.ts`, `test/helpers/library.ts` | M10 | JSX outside a component; the option; the build and its manifest; the commands; `renderPage` |
| `test/block-kit.test.ts`, `test/browser/block-kit.spec.ts` | M10 | Build and publish `examples/block-kit`: the same bytes twice, and the pages on both reference hosts |
| `test/library-mount.test.ts`, `test/helpers/mount-page.ts`, `test/browser/mount.spec.ts` | M11 | The chunks for a mount and the manifest; every rule of `mount` and `hole` in three browsers, under a policy |
| `test/browser/editor.spec.ts` | M11 | Drives `examples/block-kit/editor/` and compares its canvas with the published page |
| `.github/workflows/release.yml` | M13 | Releases a tag: calls `ci.yml`, runs the release check, publishes with provenance, runs the smoke test on Linux and Windows and makes the GitHub release |
| `scripts/release-check.ts`, `test/release.test.ts` | M13 | What a release waits for: the tag, the notes and a published page for each diagnostic |
| `scripts/smoke.ts` | M13 | Installs the package in an empty folder and builds the site of the tutorial there, from the packed checkout or from npm |
| `CHANGELOG.md`, `docs/releasing.md` | M13 | What each version changed, and how one is released |
| `test/puck/` | M11 | The Puck editor the suite `puck` of `scripts/upstream-suites.ts` bundles and drives |
| `test/vitest/`                     | M10 | The project the suite `vitest` of `scripts/upstream-suites.ts` installs and runs |
| `test/browser/todomvc.spec.ts`, `test/browser/js-framework-benchmark.spec.ts` | after M6 | Drive the two examples in three browsers, offline, with what the upstream suites ask |
| `test/browser/edge-cases.spec.ts`, `test/browser/reconcile-orders.spec.ts` | after M6 | Edge cases of escaping, controls, events and rows, chosen from the test lists of React, Solid and Svelte, and every order of a small list with each focus |
| `test/browser/site.spec.ts`        | M0 | Drives the reference site in real browsers on both hosts, with and without script                        |
| `test/browser/helpers.spec.ts`     | M5 | The client helpers in a real browser: list reconciling with focus, URL checking, stores across tabs    |
| `test/browser/bindings.spec.ts`    | M1 | Runs each binding statement of SPEC.md 8.4 in a blank page and compares the attribute with what `$a` writes for the same value |
| `test/browser/ownership.spec.ts`   | M1 | Attaches the roots of `fixtures/ownership/page.html` with its `client.ts` and checks that elements passed as children into another live component still answer to the instance that rendered them |
| `test/browser/parity.spec.ts`      | M2 | The parity test: the same pages from `stato dev` and from `stato preview` give the same DOM and the same behaviour |
| `test/browser/dev-checks.spec.ts`  | M2 | Runs the browser-shaped diagnostics fixtures against `stato dev`                                       |
| `test/browser/media.spec.ts`       | M3 | `AmbientVideo`, `Signup` and the carousel under each load strategy, on both hosts, with and without script |
| `test/browser/entry.spec.ts`       | M3 | The trigger of each load strategy in the page entry                                                    |
| `test/browser/reactivity.spec.ts`  | M3 | Attaches the expected `client.ts` of `branch-nested`, `effect` and `events` to their `page.html` and drives the branch, run and event rules |
| `test/helpers/attach.ts` | M4 | Attaches the expected `client.ts` of a fixture to its `page.html` in a browser page, for `reactivity.spec.ts` and `lists.spec.ts` |
| `test/browser/lists.spec.ts` | M4 | Attaches the expected `client.ts` of `projection`, `data-island`, `capture-narrowing` and `control-binding` to their `page.html` and drives filters, sorts, static siblings and restored controls |
| `test/browser/shop.spec.ts` | M5 | The product list on both hosts: refetch, reorder with the focus kept, hostile API data, and no script |
| `test/client-lists.test.ts` | M5 | Client lists by name: the model of a list and its row, every refusal with its place, `SS1310`, and the emitted fill, key and handler code. Added in M5 because `test/analyse.test.ts` holds analyse by stage and a list crosses all of them |
| `test/resource.test.ts` | M5 | `$resource` by name: its three bits, every refusal with its place, the build form and the emitted request code. Added in M5 for the same reason |
| `test/browser/client-lists.spec.ts` | M5 | A small site built for real: rows added, removed, moved and refilled, branches in rows, the focus kept, hostile values in items. Added in M5 because `lists.spec.ts` attaches fixture output and a client list needs the bundled `reconcile` |
| `test/browser/resource.spec.ts` | M5 | A small site built for real: the first request, `loading` and `error`, an aborted request, `when: "manual"`, a fetcher that reads state. Added in M5 because the requests need a served site |
| `test/contexts.test.ts` | M6 | Contexts by name: the render from the top down, both kinds of context, their refusals and `SS2030` and `SS2050` |
| `test/live-props.test.ts` | M6 | Live props by name: which values make a prop live, how they are read, every refusal with its place, leaves and passive components |
| `test/handler-props.test.ts` | after 0.2.1 | Handlers given to components and live props in a spread: what is written on both sides, and every refusal |
| `test/composition.test.ts` | M14 | Components that share a root and live components in branches: what is written on both sides, and every refusal |
| `test/api-docs.test.ts`, `test/helpers/hover.ts` | after M15 | The docs an editor shows for each public name, asked of TypeScript's language server, and the defaults they name |
| `test/guide.test.ts`       | M15 | The text of `stato guide`: its size, a page for every code, and that the code it shows compiles or is refused as it says |
| `test/agent-audit.test.ts` | M15 | What `evals/agents/audit.ts` counts as a breach and as reading the guide |
| `test/browser/look.spec.ts`, `test/browser/visits.spec.ts` | M15 | `stato look` on a small site, in Chromium: each kind of problem, and each thing a visit can do or be told |
| `test/check.test.ts`       | M15 | `stato check`: unused modules, all errors at once, the JSON report and a missing install |
| `test/stores.test.ts` | M6 | Stores by name: options and their refusals, the emitted calls, and the `reflect` script against stored text of every kind |
| `test/shared-edges.test.ts` | M6 | The refusals and emitted code the reviews of M6 asked for |
| `test/browser/row-components.spec.ts` | M6 | Components with state in the rows of a client list: state by key, new and removed rows, new props, a list that never changes, and one in a branch |
| `test/browser/live-props.spec.ts` | M6 | State followed through several components, and a page that passes only build values, which has no script |
| `test/browser/handler-props.spec.ts` | after 0.2.1 | Handlers and spreads through several components in three browsers, and a page that gives none, which has no script |
| `test/browser/component-root.spec.ts`, `test/browser/branch-roots.spec.ts`, `test/browser/branch-effects.spec.ts` | M14 | Two instances on one root, and components that start when their branch is shown and pause their effects while it is hidden, on a built page and in dev |
| `test/browser/row-lifecycle.spec.ts` | M6 | Effects, resources, live contexts and stores of components in the rows of a client list: start, stop, props, hidden lists, rows that remove themselves |
| `test/browser/shared-edges.spec.ts` | M6 | A small site built for real: one page for each fault the reviews of M6 found |
| `test/browser/configure.spec.ts` | M6 | The configurator of the example site on both hosts: live props, a live context, and no script |
| `test/browser/shared-state.spec.ts` | M6 | The cart and the theme on both hosts: across pages and tabs, after Back, from an older version, and before the first paint |
| `test/browser/combinations.spec.ts`, `test/helpers/combinations.ts` | 0.9.0 | Small components made from a seed, of all that can follow: after each change the page is what the build writes for those values |
| `test/browser/people.spec.ts` | M4 | The people table on both hosts: filter, sort, paginate, reload with a restored control, and no script |
| `playwright.config.ts`             | M0 | Sets `testDir` to `test/browser`, so Playwright never picks up the `node:test` files. Runs Chromium, Firefox and WebKit against the two reference hosts                                                               |

#### 15. `fixtures/`

Each feature folder holds `input.tsx` and the expected `server.ts`, `client.ts`
and `page.html`. The expected files are the emitters' own output before
esbuild, not minified, with build-mode ids. A static feature has no
`client.ts`. `UPDATE_FIXTURES=1 npm test` rewrites them.

A diagnostics folder has one of three shapes:

*   **Single file** (the compile-time codes): `trigger.tsx` and
    `near-miss.tsx`.
*   **Project** (codes that need several files or config: `SS2001`, `SS2002`,
    `SS2003`, `SS2004`, `SS2005`, `SS2006`, `SS2010`, from M3 `SS1120`, from M4 `SS2040`, `SS3020` and `SS3030`, from M7 `SS2060` and `SS3010`, and since 0.9.0 `SS2070`): `trigger/` and
    `near-miss/`, each a small site with its own `stato.config.ts`.
*   **Browser** (`SS4001` to `SS4006`): `trigger.tsx` and `near-miss.tsx`, run
    by `test/browser/dev-checks.spec.ts` against `stato dev`.

| Milestone | Folders under `fixtures/`                                                                                   |
| --------- | ----------------------------------------------------------------------------------------------------------- |
| M0        | `static-jsx`, `attributes`, `head`, `async-children`, `raw-text`                                            |
| M1        | `counter`, `tabs`, `text-binding`, `derived`, `captures`, `delegation`, `bindings`, `ownership`, `exports`  |
| M2        | none; M2 adds no compiler feature                                                                           |
| M3        | `branch-signup`, `branch-nested`, `refs`, `effect`, `finally`, `ambient-video`, `load-strategies`, `behaviour`, `dynamic-tag`, `events` |
| M4        | `projection`, `data-island`, `capture-narrowing`, `control-binding`                                         |
| M5        | `client-list`, `client-list-branch`, `resource`                                                             |
| M6        | `live-props`, `live-props-static-use`, `build-context`, `live-context`, `store`, `store-persist`            |
| after M6  | `client-list-parts`, `client-list-state`, `client-list-started`, `kept-this`, `first-newline`, `row-root`, `style-shorthand` |
| M7        | none: neither inline scripts nor source packages change what the emitters write, which is what a fixture holds |
| M8        | none                                                                                                        |
| M14       | `component-root`, `branch-live`, `branch-effects`                                                                             |
| All       | `diagnostics/ss<code>/`, one folder per code, created with that code's file                                 |

#### 16. `examples/`: the reference site and its source package

| File                                             | M  | Purpose                                                                   |
| ------------------------------------------------ | -- | ------------------------------------------------------------------------- |
| `examples/site/package.json`                     | M0 | Depends on the package as `file:../..` and, from M7, on the kit as `file:../ui-kit`; CI runs `npm install` in this folder after the root build; scripts for dev and build                   |
| `examples/todomvc/`, `examples/js-framework-benchmark/`, `examples/edge-cases/` | after M6 | The apps of those tests, each split into components as a real site is |
| `examples/site/tsconfig.json`                    | M0 | The author-side config of SPEC.md 5.2                                     |
| `examples/site/stato.config.ts`                  | M0 | `site`, and in M7 the redirects and budgets                               |
| `examples/site/stato.file.config.ts`             | M7 | The same site with `urls: "file"`, in its own output folder, for the browser run at host level 0 |
| `examples/site/public/robots.txt`                | M0 | Lets the build test check that `public/` is copied unchanged                                      |
| `examples/site/src/site.css`                     | M0 | Site styles, including the `[hidden]` rule and the `data-enhanced` rules  |
| `examples/site/src/pages/_layout.tsx`            | M0 | The root layout                                                           |
| `examples/site/src/pages/index.tsx`              | M0 | A static page; from M1 it hosts `Counter` and `Tabs`                      |
| `examples/site/src/pages/about.tsx`              | M0 | A page that stays static, for the no-script invariant                     |
| `examples/site/src/pages/404.tsx`                | M0 | The not-found page                                                        |
| `examples/site/src/pages/blog/[slug].tsx`        | M0 | A dynamic route with `paths`                                              |
| `examples/site/src/pages/sitemap.xml.ts`         | M0 | A non-HTML route                                                          |
| `examples/site/src/components/counter.tsx`       | M1 | The `Counter` of SPEC.md section 4                                        |
| `examples/site/src/components/tabs.tsx`          | M1 | The `Tabs` of SPEC.md 11.3                                                |
| `examples/site/src/components/tabs.css`          | M1 | A component stylesheet, for per-page CSS                                  |
| `examples/site/src/components/ambient-video.tsx` | M3 | The `AmbientVideo` of SPEC.md 10.5, used with each load strategy          |
| `examples/site/src/components/signup.tsx`        | M3 | The `Signup` of SPEC.md 8.7                                               |
| `examples/site/src/components/carousel.client.ts` | M3 | A hand-written behaviour                                                 |
| `examples/site/src/components/clip.mp4`          | M3 | The video file `AmbientVideo` plays                                       |
| `examples/site/src/pages/media.tsx`              | M3 | Hosts the video, the signup form and the carousel                         |
| `examples/site/src/components/people-table.tsx`  | M4 | A sortable, filterable, paginated table                                   |
| `examples/site/src/pages/people.tsx`             | M4 | Hosts the table                                                           |
| `examples/site/src/components/product-list.tsx`  | M5 | A client list fed by `$resource`                                          |
| `examples/site/src/pages/shop.tsx`               | M5 | Hosts the product list                                                    |
| `examples/site/public/api/products.json`         | M5 | A static file standing in for the API                                     |
| `examples/site/src/components/stepper.tsx`       | M6 | The `Stepper` of SPEC.md 8.12                                             |
| `examples/site/src/components/badge.tsx`         | M6 | The `Badge` of SPEC.md 8.12, used live and static                         |
| `examples/site/src/components/configurator.tsx`  | M6 | A live context provider and two consumers                                 |
| `examples/site/src/stores/cart.ts`               | M6 | A persisted store with a version and a migration                          |
| `examples/site/src/stores/theme.ts`              | M6 | A store with `reflect`                                                    |
| `examples/site/src/components/theme-toggle.tsx`  | M6 | Reads and assigns the theme                                               |
| `examples/site/src/components/cart-badge.tsx`    | M6 | The number of units in the cart, on both pages                            |
| `examples/site/src/components/cart-lines.tsx`    | M6 | A client list whose source is a store field                               |
| `examples/site/src/components/money.tsx`         | M6 | A static component, used on a page and in a row                           |
| `examples/site/src/pages/configure.tsx`          | M6 | Hosts the configurator, the stepper and the badge                         |
| `examples/site/src/pages/cart.tsx`               | M6 | Hosts the cart                                                            |
| `examples/ui-kit/package.json`                   | M7 | A source package with `"statosphere": true`                               |
| `examples/ui-kit/src/notice.tsx`                 | M7 | One component the reference site imports from that package                  |
| `examples/ui-kit/src/notice.css`                 | M7 | Its stylesheet, for CSS that comes from a package |
| `examples/block-kit/editor/`, `examples/block-kit/src/editor.tsx` | M11 | A small editor in React: its canvas in a frame, texts and drop zones in holes, props, moves, removal and undo |
| `examples/block-kit/`                            | M10 | A library of blocks chosen by data, its content as JSON, and `publish.ts`, which writes its pages with `renderPage` |

#### 17. `docs/` and the guides

| File                             | M  | Purpose                                                                   |
| -------------------------------- | -- | ------------------------------------------------------------------------- |
| `docs/code-notes.md` (Modify)    | M0 | Gains a bullet for each rule and gotcha a milestone adds, from M0 on      |
| `docs/guide/` | M15 | What `stato guide` prints: one file per topic, and `errors/ss<code>.md` |
| `create-stato-site/` | after M13 | The package that makes a new site: `src/` and `templates/`. Its tests are `test/create-site.test.ts` and `scripts/starters.ts` |
| `examples/guides/` | M13 | The files and the build reports that the guides show. The guides are pages of www.statosphere.dev under `/docs`; until M13 they were files of `docs/`, with a generated page of the diagnostics |

### Verification Plan

*   **One command**: `npm run verify` runs the `build`, `check`, `lint`,
    `test` and `test:browser` scripts in that order and stops at the first
    failure. It is what a contributor runs before a pull request and what CI
    runs.
*   **Compilation/Build**: `npm run build` runs `tsc --build` on the root
    `tsconfig.json`, which compiles `src/` and its referenced projects
    (`src/client/` from M0, `src/dev/browser/` from M2). It must finish with no
    errors.
*   **Unit Tests**: `npm test` runs `node --test "test/*.test.ts"`. The pattern
    leaves out `test/browser/`, which Playwright runs.
*   **Static Analysis & Linting**: The framework's own source passes `tsc` in
    strict mode, and `npm run lint` exits with no errors and no warnings,
    including the custom rule over `src/client/`.
*   **Test Coverage Requirement**: No percentage. Coverage is by rule: every
    diagnostic code has a trigger and a near miss, every compiler feature has a
    fixture folder, and every artefact listed in SPEC.md 25.1 has a size test.
*   **E2E/Integration**: `npx playwright test` builds `examples/site`, serves it
    from `python3 -m http.server` and from `busybox httpd`, and runs the same
    checks on both, once with script and once without.
*   **Per milestone**: each milestone is finished when its exit test in SPEC.md
    section 26 passes. For M0 to M6, which make up 1.0, that is a CI run.
*   **Measured at M1 and M2**: At M1, `test/sizes.test.ts` checks `Counter` and
    `Tabs` against their ceilings in SPEC.md 25.1. At M2, `test/bench.test.ts`,
    run by hand, checks that the time from a saved file to an updated browser is under
    300 ms at the 95th percentile on the generated site of 200 components and
    500 pages. If either fails, the matching goal and SPEC.md section 25 are
    revised, or the design is, before the next milestone starts.

--------------------------------------------------------------------------------

*Drafted with EGM*
