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

This document covers the whole 1.0 release: the compiler, the build, the dev
server, the deploy command and the test helpers. The behaviour of each feature
is specified in [SPEC.md](./SPEC.md) (Draft 0.2). This document says how that
behaviour is built: which parts exist, how they connect, and which files hold
them. Where the two disagree, SPEC.md describes the intended behaviour and this
document must be corrected.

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
    behaviour contains no `<script>` element. A test over all build output
    checks this.
*   **Small scripts for interactive components.** The reference components stay
    under their byte ceilings, minified and before compression: `Counter` 300
    bytes, `Tabs` 450 bytes, `AmbientVideo` 350 bytes, and a page entry for one
    eager component 200 bytes (SPEC.md section 25.1).
*   **No shared runtime.** No scheduler, dependency tracker or component tree
    reaches the browser. Shared helpers exist for five features only (client
    lists, URL checking, live props, live context, stores), and each is loaded
    only by pages that use that feature.
*   **Works on a file server.** The reference site passes its browser tests when
    served by `python3 -m http.server` and by `busybox httpd`, with no headers,
    redirects or rewrites configured.
*   **Readable without script.** With scripts disabled, every page of the
    reference site shows its initial state with all build-time content
    readable.
*   **Fast edit loop.** On a site of 200 components and 500 pages, the time from
    saving a file to the browser showing the change is under 300 ms at the 95th
    percentile.
*   **Repeatable output.** Two builds of the same sources, config and dependency
    versions produce byte-identical files.
*   **Errors over fallbacks.** Every construct the compiler cannot turn into
    direct DOM code is a build error with a stable code, a source location and
    a suggested fix. Each code has a test that triggers it and a near miss that
    does not.
*   **Two dependencies.** The published package depends on `esbuild` and
    `typescript` and on nothing else. Nothing from the package runs in the
    browser except code the compiler emitted for that page.

## Non-Goals

*   **Client-side routing.** Every navigation loads a new document.
*   **Request-time rendering.** No server rendering per request, no streaming,
    no server functions. All rendering happens in `stato build`.
*   **Applications that are mostly client state.** Editors and dashboards are
    out of scope. A client framework fits those better.
*   **Live components inside lists built in the browser.** A row created in the
    browser cannot contain a component with its own state.
*   **Live components inside conditional branches.** A branch that can leave the
    document cannot contain a component with its own state. This is a limit of
    1.0, recorded as an open question.
*   **Hydrating components from another framework.**
*   **A state library** with selectors, middleware or time travel.
*   **Markdown and MDX.** Authors convert Markdown themselves at build time.
*   **Image resizing and format conversion.**
*   **A plugin system.** The only extension point is a list of esbuild plugins
    for CSS and asset loading.
*   **Replacing an existing product.** StatoSphere is a standalone tool. It is
    not designed to be the rendering layer of the site builder project that
    motivated it.

## Open Questions

These are unresolved. The first three can change the plan; the rest are feature
questions carried over from SPEC.md section 28.1.

*   **TypeScript 7.1 is a beta.** The compiler depends on a programmatic API
    that first ships in 7.1. If the API changes before the stable release, the
    TypeScript layer changes with it. If 7.1 is withdrawn or delayed for long,
    the fallback is the TypeScript 6 API, which puts the 300 ms goal at risk.
*   **The byte ceilings are unmeasured.** The example chunks in SPEC.md were
    written by hand. Compiled output may be larger. Milestone 1 is the first
    point where this is known.
*   **The estimate is rough.** 38 weeks for one person, with no allowance for
    the design being revisited after Milestone 1.
*   **Content files are not tracked in dev.** A file that a `paths` function
    reads from disk is outside the import graph, so editing it does not refresh
    the page until the render worker is recycled. Content sites hit this
    constantly. The likely answer is a way for a route to declare the files or
    folders it reads.
*   **The linter on TypeScript 7 is unverified.** ESLint with typescript-eslint
    is expected to need a TypeScript 6 copy installed beside TypeScript 7. The
    first implementation step confirms that this works.
*   **The text wrapper.** Mixed text and state adds a `<span>`. Whether to offer
    comment anchors as an opt-in.
*   **State across hot reload.** Whether to keep component state when its client
    code changes.
*   **Replay for `load="interact"`.** The event that triggers a lazy load is not
    replayed.
*   **Handlers across components.** Passing a callback to a child is refused.
*   **Per-row state in client lists.** Workable but verbose.
*   **CSS strategy default.** Whether to merge small stylesheets.
*   **Images.** The most likely first request from real sites.
*   **Internationalisation.** Whether routing needs to know about languages.
*   **Reserved attribute prefix.** Whether `data-c`, `data-r` and the others
    need a configurable prefix.
*   **Live components in conditional branches.** What it would take to lift the
    limit listed under Non-Goals.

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
*   **Then**: The text changes in the browser within 300 ms, the page does not
    reload, and the counter still shows 7.

### CUJ 5: The site deploys to a host that only serves files

*   **Given**: A built site and a bucket that returns objects by exact key.
*   **When**: The author sets `urls: "file"` and runs `stato deploy`.
*   **Then**: Hashed assets upload before HTML. Every page, link and script
    works from the bucket with no rewrite rules. A later deploy that removes a
    page deletes its HTML and leaves hashed files in place.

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
helper processes it does not write itself, and one or more worker threads.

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
 │   │                               load the server bundle, run        │
 │   │                               `paths`, return HTML + usage       │
 │   ├─ page finaliser: entry script, head tags, CSP, link check        │
 │   └─ writer: fresh output folder, manifest, report                   │
 │                                                                      │
 │  dev server: HTTP, file watcher, change classifier, event stream     │
 │  deploy: reads the manifest, calls the AWS CLI                       │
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
| Render worker      | Imports the server bundle and runs it                                                 |
| Page finaliser     | Completes each page's `<head>`, checks links and budgets                              |
| Writer             | Writes the output folder, the manifest and the report                                 |
| Dev server         | Serves pages and chunks from memory, watches files, pushes update events              |
| Deploy             | Uploads the output folder in the order SPEC.md 19.4 requires                          |

### The compiler

The compiler has three stages. Only the first talks to TypeScript.

**1. TypeScript session.** One object wraps the `typescript/sync` API. It opens
the project's `tsconfig.json` once and keeps it open. It offers four calls:
give me the syntax tree of a file, give me the types of these nodes in one
request, tell the compiler this file's text changed, and close. The API runs
the compiler in a child process, so every call is a message. Analyse therefore
collects all the nodes it needs types for in a module and asks once. If the
child process exits, the session starts it again, reopens the project and
repeats the request.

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

All SPEC.md rules numbered `SS1xxx` are checked here, and nowhere else.

Analyse needs a few facts about other modules: whether an imported component
is live, which of its props are declared `Live`, whether an imported name is a
store or a context. Each module therefore also produces a small **facts**
record holding exactly those answers. A module's model depends on its own text
and on the facts of the modules it imports. It does not depend on their bodies.
This is what lets a parent compile "knowing only the child's declaration", and
it keeps re-analysis after an edit to one file.

The model is cached by file path. It is recomputed when the file's text
changes or when the facts of an imported module change.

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
    context.
*   **Emit-client** replaces each live component with an attach function and
    keeps the module-scope code those functions use.

### The esbuild plugin and the three graphs

One plugin serves three esbuild builds. It is created per build with a mode.

| Build  | Entries                                                                    | Plugin returns for a `.tsx` file | Output                          |
| ------ | -------------------------------------------------------------------------- | -------------------------------- | ------------------------------- |
| Server | One render entry, plus one `paths` entry per dynamic route                 | The server variant               | ESM files, held in memory       |
| Client | One per live component, behaviour and store found by the server build      | The client variant               | Hashed chunks, held in memory   |
| CSS    | One per component stylesheet and one per layout chain, or one for the site | Nothing; CSS only                | Hashed stylesheets              |

The server build runs first. While it runs, analyse registers every live
component, behaviour and store it meets. That registry is the entry list of the
client build, so the client build cannot start before the server build ends.
The CSS build uses the list of stylesheet imports recorded per module and can
run alongside the client build.

The plugin also defines virtual modules: one entry module per live component
that re-exports its attach function, the render entry that maps routes to page
modules, the `paths` entries, and the internal helpers (`reconcile`, `safeUrl`,
live props, live context, store), which resolve to files inside the package.

The server build writes nothing to disk. Its output files are kept in memory
under a version number that rises with each rebuild. A render worker loads them
through a Node module hook registered in the worker. The hook serves the
bundle's own files from memory and resolves package imports against the
project folder, as Node would for a file in that folder.

### Rendering in worker threads

The server bundle never runs in the main process. A **render worker** imports
it and answers three requests:

| Request             | Returns                                                                |
| ------------------- | ---------------------------------------------------------------------- |
| `paths(route)`      | The route's list of `{ params, props }`                                |
| `render(page)`      | The page's HTML and a usage record                                     |
| `renderFile(route)` | The text or bytes of a non-HTML route such as a sitemap                |

The **usage record** is everything the main process needs to finish the page:
which live components rendered and with which load strategy, which stylesheet
modules were used, the hoisted `<Head>` content, every internal link and its
source attribute, the captures written, and any `SS2xxx` error found during
render.

**Where `paths` results live.** In the worker that ran the function. Props are
passed to the page by reference and are never copied, as SPEC.md 6.2 requires.
Only the list of params crosses to the main process, which needs it to name the
output files.

In `stato build` the pool holds several workers, sized to the machine. All
pages of one route render in the worker that ran that route's `paths`, so
`paths` runs once per build. Work is uneven when one route holds most of the
pages. The result does not depend on which worker rendered a page: `$id()`
counts per page, and component ids come from a hash of the component's path
and name.

In `stato dev` the pool holds one worker, and it stays alive across rebuilds.
After each rebuild of the server graph the worker loads the new version of the
bundle beside the old ones. It keeps each route's `paths` result with a key,
and reuses the result while the key is unchanged. The key is a hash of the
output files of the route's `paths` entry, taken from the server build's
metafile. Editing a component that the page renders does not change that key,
because the `paths` entry does not include it.

A worker cannot unload code it has loaded. Old bundle versions therefore stay
in memory until the worker is **recycled**: ended and replaced by a new one.
The pool recycles the worker after 50 rebuilds or when its heap passes 512 MB,
whichever comes first. Both numbers are starting values to be tuned in
Milestone 2. A recycle also ends a worker that stops answering.

Three consequences follow:

*   The first request after a recycle runs `paths` again, so that edit is as
    slow as the `paths` function.
*   Timers and open handles started by user modules at module scope pile up
    between recycles, one set per bundle version.
*   A file that `paths` reads from disk at run time, such as a folder of
    content, is not part of the import graph. Changing it does not change the
    key, so the stored result is not refreshed until the next recycle. This is
    listed under Open Questions.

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
 server build (incremental) ──► render worker loads the new version
     │
     ▼
 client build (incremental), CSS build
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

The watcher uses `node:fs` recursive watching. No watcher library is added.

### Deploy, tests and the Node hook

*   **Deploy** reads `stato-manifest.json` and nothing else from the build. It
    plans uploads in three groups (hashed assets, other files, HTML), then
    deletions of unhashed files that left the manifest, and runs the AWS CLI
    for each.
*   **`statosphere/test`** exposes `render`, which calls the same compiler and
    runs the server variant in the test's own process, and `attach`, which runs
    a component's client variant on an element the test supplies.
*   **`statosphere/register`** is a Node module hook. It compiles `.tsx` files
    on import with the same analyse and emit stages, using one TypeScript
    session for the process.

### What runs in the browser

Only three kinds of code reach the browser, all produced per site by the client
build: the attach functions emitted from the site's own components, the site's
own behaviour files, and the helper modules a page's components import. The
helpers are plain modules with no state at module level apart from one
`WeakMap` each in the live props and live context helpers.

### Changes this plan makes to SPEC.md

Each row was decided by the owner when the draft was reconciled with SPEC.md.

| SPEC.md says                                                         | This plan needs                                                                                              |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| 17.1: the server and client builds run in parallel                   | The client build starts after the server build, because its entry list comes from it                         |
| 18.1: `paths` results are cached until a file they depend on changes | Cached until the route's `paths` entry changes or the worker is recycled; files read at run time are not tracked |
| 24: "the two esbuild builds"                                         | Three builds: server, client and CSS                                                                         |
| 24: public entry points are `statosphere`, `/test` and `/register`   | Adds `statosphere/jsx-runtime`, types only                                                                   |
| 24: development adds a browser test driver "and nothing more"        | Also adds ESLint, typescript-eslint and a TypeScript 6 copy that the linter's parser needs                   |
| 26: Milestone 1 covers "diagnostics 10xx to 11xx"                    | Each code is built in the milestone that builds its feature                                                  |

Three points where the draft first differed now follow SPEC.md as written:
props are passed by reference, all rebuilt output is held in memory, and the
`typescript` dependency is the range "7.1 or later".

### How the plan maps to the milestones

| Milestone | Parts built                                                                                         |
| --------- | --------------------------------------------------------------------------------------------------- |
| M0        | CLI, config, router, TypeScript session, emit-server for static JSX, server and CSS builds, render pool, page finaliser, writer |
| M1        | Analyse, the module model and facts, emit-client, the client build, the page entry                  |
| M2        | Dev server, watcher, change classifier, dev client, source maps                                     |
| M3        | Branches, refs, effects, `$client`, load strategies, behaviours, `stato explain`                    |
| M4        | Projections, data islands, type-based capture narrowing, control bindings                           |
| M5        | Client lists, the `reconcile` and `safeUrl` helpers, `$resource`                                    |
| M6        | Live props, contexts, stores and their helpers                                                      |
| M7        | Policy tag, manifest, deploy, redirect stubs, the two output modes, budgets, source packages        |
| M8        | Test helpers, the Node hook, docs                                                                   |

## Alternatives Considered

No brainstorm record exists as a file. These alternatives come from the design
discussion that produced SPEC.md Draft 0.2 and from the two choices made while
drafting this plan. Where the owner chose between options without stating a
reason, the entry says so and records the trade-off that was accepted, not an
invented reason.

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
    TypeScript 7 API returns what the compiler needs, with about 2 to 3 ms from
    an edit to fresh types for a module. Speed was the only reason to consider
    Rust, and the measurement removed it. The spike used a synthetic project,
    so this is revisited if real projects are much slower.

### Alternative D: Use whichever TypeScript version the project has installed

*   **Pros**: One copy of TypeScript in the project. Works for projects on
    TypeScript 6.
*   **Cons**: The TypeScript 6 and 7 APIs are unrelated. Supporting both means
    two front ends for the compiler, each with its own syntax tree types.
*   **Reason for Rejection**: StatoSphere carries its own `typescript` 7.1
    dependency instead, and the project's own version can be 6 or 7. This reading
    of the owner's instruction ("compatible with TypeScript 7, not a minimum
    requirement") was stated to the owner and not disputed; it has not been
    explicitly confirmed.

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
*   **Reason for Rejection**: It breaks on the most common use of a
    conditional. Two replacements were offered. One kept the markup in the
    document and skipped a branch's bindings while its condition was false. The
    owner chose the other: inactive branches ship in a `<template>` and move in
    and out. No reason was recorded. The trade-off accepted is that a branch
    cannot contain a live component (`SS1320`).

### Alternative G: Refuse state passed to a child component

*   **Pros**: No channel between components, so no helper module and no
    subscription path. Components stay fully independent.
*   **Cons**: Common cases such as a badge or an icon that depends on parent
    state must be written as host elements inside the parent.
*   **Reason for Rejection**: The owner chose live props, a one-way channel from
    parent to child. A middle option, inlining static children into the parent,
    was also declined. No reason was recorded. The trade-off accepted is one
    more shared helper and a `Live<T>` marker that child components must
    declare.

### Alternative H: Import the server bundle into the main process

*   **Pros**: Fewest moving parts. Ordinary stack traces. Props pass by
    reference with no copying.
*   **Cons**: Node cannot unload an imported module. Each rebuild in dev leaves
    the previous module graph and its data in memory, and a hang in user code
    hangs the dev server.
*   **Reason for Rejection**: The owner chose a worker thread. No reason was
    recorded. A third option, Node's `vm` modules, was also declined; it
    depends on an experimental API. The worker was first planned as one per
    rebuild and became long-lived during reconciliation with SPEC.md (see the
    next two alternatives), so old bundle versions do stay in memory, but only
    until the worker is recycled.

### Alternative I: Keep `paths` results in the main process and copy them

*   **Pros**: Results survive any number of worker replacements, so `paths`
    reruns only when its own code changes.
*   **Cons**: Props cross a thread boundary. They must survive a structured
    clone, so functions are refused and class instances lose their methods.
*   **Reason for Rejection**: The owner chose this first, then reversed it
    because it contradicts SPEC.md 6.2, which passes props by reference. Props
    now stay in the worker that produced them.

### Alternative P: A new worker for every rebuild

*   **Pros**: Memory is fully freed on every edit. No recycle rule to tune.
*   **Cons**: With props held in the worker, every server edit reruns `paths`
    for the page being viewed, which contradicts SPEC.md 18.1 and misses the
    300 ms goal when `paths` is slow.
*   **Reason for Rejection**: The owner chose a long-lived worker that is
    recycled. The trade-off accepted is memory that grows between recycles and
    a slow first edit after each one.

### Alternative L: Write the server bundle to a cache folder

*   **Pros**: Plain Node module loading with no custom loader. Real file paths
    in stack traces.
*   **Cons**: A disk write on every edit, old folders to clean up, and slow
    writes on some machines.
*   **Reason for Rejection**: The owner chose the SPEC.md position, output held
    in memory, loaded through a module hook. No reason was recorded. The
    trade-off accepted is a custom loader that must match Node's resolution of
    external packages.

### Alternative M: A discovery pass so both builds run in parallel

*   **Pros**: A shorter full build. Matches SPEC.md 17.1 as written.
*   **Cons**: The compiler would walk the import graph itself, and its walk can
    disagree with esbuild's when an alias or a resolver plugin is in use.
*   **Reason for Rejection**: The owner chose to run the client build after the
    server build, so esbuild's walk is the only one. No reason was recorded.

### Alternative N: Check the browser helpers with a test, or a linter with its own parser

*   **Pros**: A test adds no dependency. Biome and Oxlint each add one package
    and do not need the classic TypeScript API.
*   **Cons**: A test shows nothing in the editor. The two newer linters have
    less proven ways to write a custom rule.
*   **Reason for Rejection**: The owner chose ESLint with typescript-eslint. No
    reason was recorded. The trade-off accepted is several development
    packages, including a TypeScript 6 copy, so lint and build read the code
    with different TypeScript versions.

### Alternative O: Pin an exact TypeScript version until 7.1 is stable

*   **Pros**: Every install gets the compiler the code was tested with.
*   **Cons**: Each new beta needs a deliberate bump.
*   **Reason for Rejection**: The owner chose the SPEC.md wording, "7.1 or
    later", from the start. No reason was recorded. The trade-off accepted is
    that a later beta which changes the API can break a fresh install.

### Alternative J: Built-in Markdown, or a contract for source loaders

*   **Pros**: Content and documentation sites are a stated target, and most of
    them are written in Markdown.
*   **Cons**: A Markdown parser is a third dependency. MDX output calls a JSX
    runtime, which StatoSphere does not have.
*   **Reason for Rejection**: The owner made Markdown a non-goal for 1.0.
    Authors convert it at build time and insert it with `raw()`. No reason was
    recorded. This sits badly with the stated audience and with the "no HTML
    parser" bet in the Technical Plan, because `raw()` content is not checked.

### Alternative K: Component ids assigned by a site-wide sort

*   **Pros**: Ids of one or two letters, so slightly smaller HTML.
*   **Cons**: Adding one component renames others. Every affected chunk gets a
    new hash, which defeats long-lived caching of unchanged components.
*   **Reason for Rejection**: Ids now come from a hash of the component's path
    and name, four letters long, so they depend only on the component itself.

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
*   **`raw()` is unchecked.** Markup inserted with `raw()` is not escaped, its
    links are not checked, and inline scripts inside it get no policy hash, so
    the default policy blocks them.
*   **Render workers run the site's own code** with the same access as the
    user who started the build. The worker boundary is for memory and
    recovery. It is not a sandbox.
*   **Deploy passes arguments to the AWS CLI as an argument list, never
    through a shell string,** so a bucket name or path from config cannot
    inject a command.
*   **The dev server binds to `localhost`** unless `--host` is given, and serves
    only the project and its own dev client.

### Performance

*   The byte ceilings and speed targets in SPEC.md section 25 are tests in the
    repository. A change that breaks one fails CI.
*   The edit loop has three costs that add up: re-analysis of the changed
    modules, two incremental esbuild rebuilds, and loading the new bundle
    version into the render worker, including its module-scope work. Only the
    first has been measured. Milestone 2 measures the rest.
*   The render worker's memory grows with each rebuild until it is recycled.
    The dev server logs each recycle with the heap size that triggered it, so a
    site that recycles often is visible.

### Release and rollback

*   Nothing is published before Milestone 3. Versions before 1.0 may change any
    behaviour; diagnostic codes are kept stable from their first release.
*   The `typescript` dependency is the range "7.1 or later" from the start.
    While 7.1 is a beta, a newer beta that changes the API can break a fresh
    install with no change on StatoSphere's side. This risk is accepted.
*   A site rolls back by deploying an earlier build. This works because hashed
    files are never deleted during a deploy.

--------------------------------------------------------------------------------

### Additional Resources

*   [SPEC.md](./SPEC.md), Draft 0.2: the behaviour this plan implements.
*   SPEC.md section 28.2: the result of the TypeScript 7.1 spike. The spike
    scripts were run from a temporary folder and are not in the repository.
*   The site builder project that motivated the work. It is referred to as
    evidence for the problem only; no code is shared with it.

### Future Improvements

*   **Content file tracking**: let a route declare the files or folders its
    `paths` function reads, so the dev server can refresh stored results when
    they change.
*   **Checked `raw()` content**: scan inserted markup for links and inline
    scripts, which needs the HTML parser the build currently avoids.
*   **Live components in branches** and **handlers passed to children**: both
    are refused in 1.0 and listed under Open Questions.

--------------------------------------------------------------------------------

## Detailed Implementation Plan

Every file below is new unless marked Modify. The repository today holds only
`SPEC.md` and `LICENSE`. The **M** column is the milestone that creates the
file; later milestones extend it.

Choices made here that SPEC.md leaves open:

*   The package's own source is TypeScript, compiled to `dist/` by the `tsc`
    that ships with the `typescript` dependency. No other build tool is added.
*   Tests use `node:test`. Browser tests use Playwright.
*   The lint rule of SPEC.md section 24 (no side effects in client helpers) is
    a custom ESLint rule kept in the repository. ESLint runs with
    typescript-eslint, whose parser needs a TypeScript 6 copy installed under
    an alias beside TypeScript 7.
*   Element and attribute types are generated from TypeScript's own DOM library
    through the TypeScript session, so no data package is needed.
*   The package exports `statosphere/jsx-runtime` as types only. TypeScript
    looks there for JSX types when `jsxImportSource` is `statosphere`.

### Target Files to Create/Modify

#### 1. Repository root

| File                       | M  | What and why                                                                                                                    |
| -------------------------- | -- | ------------------------------------------------------------------------------------------------------------------------------- |
| `package.json`             | M0 | Package name `statosphere`; binaries `stato` and `statosphere`; exports `.`, `./test`, `./register`, `./jsx-runtime`; `esbuild` and `typescript` 7.1 or later as dependencies; Playwright, ESLint, typescript-eslint and an aliased TypeScript 6 copy as dev dependencies; `sideEffects: false`; Node 22 or later |
| `eslint.config.js`         | M0 | Lint setup for the repository; points the parser at the TypeScript 6 copy; turns on the custom rule for `src/client/`            |
| `eslint-rules/no-client-side-effects.js` | M5 | The custom rule: no top-level side effect and no module-level state in `src/client/` beyond the two allowed `WeakMap`s |
| `tsconfig.json`            | M0 | Compiles `src/` (except `src/client/`) for Node to `dist/`, with declarations, in strict mode                                    |
| `.gitignore`               | M0 | Ignores `dist/`, `node_modules/` and test output                                                                                |
| `README.md`                | M0 | What the project is, its status, and how to run the build and the tests                                                         |
| `.github/workflows/ci.yml` | M0 | Runs the build, the linter, the unit tests and the browser tests on each push; later milestones add the size and parity tests    |
| `SPEC.md` (Modify)         | M0 | Applies the six changes listed in the Technical Plan                                                                             |

#### 2. `src/` top level and `src/types/`

| File                           | M  | What and why                                                                                                    |
| ------------------------------ | -- | --------------------------------------------------------------------------------------------------------------- |
| `src/index.ts`                 | M0 | The public entry: `defineConfig`, `Head`, `raw`, and the types `PageProps`, `LayoutProps`, `Children`, `Live`   |
| `src/types/runes.d.ts`         | M1 | Declares the runes as globals so author code type-checks: `$state`, `$derived`, `$effect`, `$client`, `$ref`, `$id`, `$dev`, `$resource`, `$context`, `$use`, `$store` |
| `src/types/jsx.d.ts`           | M0 | Generated element and attribute types, including `key`, `ref`, `use`, `load` and the `on*` handlers             |
| `src/types/jsx-runtime.d.ts`   | M0 | Types-only module that points TypeScript at `jsx.d.ts` for the `statosphere` JSX import source                  |
| `scripts/gen-jsx-types.ts`     | M0 | Reads TypeScript's DOM library through the session and writes `jsx.d.ts` with lowercase HTML attribute names    |

#### 3. `src/cli/` and `src/config/`

| File                          | M  | What and why                                                                                           |
| ----------------------------- | -- | ------------------------------------------------------------------------------------------------------ |
| `src/cli/main.ts`             | M0 | Entry for both binaries. Reads the command name and calls its command function; sets the exit code     |
| `src/cli/args.ts`             | M0 | Parses flags (`--config`, `--port`, `--host`, `--report`, `--level`, `--dry-run`, `--prune`, `--emit`, `--sourcemap`) with no library |
| `src/cli/commands/build.ts`   | M0 | Runs the build and prints the report                                                                   |
| `src/cli/commands/check.ts`   | M1 | Runs TypeScript's diagnostics and the compiler's, writing no output                                    |
| `src/cli/commands/dev.ts`     | M2 | Starts the dev server                                                                                  |
| `src/cli/commands/preview.ts` | M0 | Serves the output folder at host level 0, 1 or 2                                                       |
| `src/cli/commands/explain.ts` | M3 | Prints one component's two variants, markers and captures                                              |
| `src/cli/commands/deploy.ts`  | M7 | Runs the deploy                                                                                        |
| `src/config/define.ts`        | M0 | `defineConfig` and the config type, one field per option in SPEC.md 5.3 plus `deploy.indexDocuments`   |
| `src/config/defaults.ts`      | M0 | The default value of every option, in one place                                                        |
| `src/config/load.ts`          | M0 | Bundles `stato.config.ts` with esbuild and imports the result                                          |
| `src/config/validate.ts`      | M0 | Rejects unknown keys and wrong types with a message naming the option                                  |

#### 4. `src/compiler/`: TypeScript layer and shared pieces

| File                                | M  | What and why                                                                                                 |
| ----------------------------------- | -- | ------------------------------------------------------------------------------------------------------------ |
| `src/compiler/ts/session.ts`        | M0 | The TypeScript session: open project, get tree, batched types, notify change, close, restart after a crash   |
| `src/compiler/ts/queries.ts`        | M1 | Type questions the rules need: members of a literal union, fields of a type, whether a type is serialisable, whether it is `any`, `unknown` or an error type |
| `src/compiler/ts/nodes.ts`          | M0 | Syntax helpers: walk a tree, recognise JSX forms, rune calls and component functions                         |
| `src/compiler/splice.ts`            | M0 | Builds output text by copying source ranges and inserting generated text, recording each copied range        |
| `src/compiler/sourcemap.ts`         | M2 | Turns the recorded ranges into a source map                                                                  |
| `src/compiler/plugin.ts`            | M0 | The esbuild plugin: picks the variant by build mode, defines the virtual modules, strips CSS imports from the server and client graphs and records them |
| `src/compiler/diagnostics/index.ts` | M0 | The diagnostic type, the registry of codes, and the formatter that prints the code frame and the fix         |

#### 5. `src/compiler/analyse/`

| File                                   | M  | What and why                                                                                            |
| -------------------------------------- | -- | ------------------------------------------------------------------------------------------------------- |
| `src/compiler/analyse/model.ts`        | M1 | The types of the module model and the facts record. Every emitter and test reads these                  |
| `src/compiler/analyse/index.ts`        | M1 | Runs the stages below in order for one module and returns its model, facts and diagnostics              |
| `src/compiler/analyse/cache.ts`        | M1 | Holds models by file; recomputes one when its text or an imported module's facts change                 |
| `src/compiler/analyse/facts.ts`        | M1 | Builds a module's facts: which exports are components, which are live, their `Live` props, stores and contexts |
| `src/compiler/analyse/components.ts`   | M1 | Finds components, decides live or static, checks the single-root rule                                   |
| `src/compiler/analyse/classify.ts`     | M1 | Marks each statement and expression of a component body as server or client code                        |
| `src/compiler/analyse/state.ts`        | M1 | `$state` and `$derived` declarations and their rules (`SS1100` to `SS1105`)                             |
| `src/compiler/analyse/bindings.ts`     | M1 | Finds bindings in JSX, decides what each one writes, applies the attribute and text rules               |
| `src/compiler/analyse/events.ts`       | M1 | Handlers: direct or delegated, capture phase, passive, already-fired checks                             |
| `src/compiler/analyse/captures.ts`     | M1 | Which build-time values client code reads, which fields, and where each is written; type narrowing arrives in M4 |
| `src/compiler/analyse/markers.ts`      | M1 | Gives each marked element its number in source order                                                    |
| `src/compiler/analyse/flush.ts`        | M1 | The flush plan: bits, dependency masks, merged groups, read-time recomputation of derived values        |
| `src/compiler/analyse/ids.ts`          | M1 | Component ids from a hash of path and name, with the collision rule                                     |
| `src/compiler/analyse/branches.ts`     | M3 | Conditionals on state: branch elements, nesting, which bindings each branch guards                      |
| `src/compiler/analyse/refs.ts`         | M3 | `$ref` and `$ref.all` and their rules                                                                   |
| `src/compiler/analyse/effects.ts`      | M3 | `$effect` and `$client`: dependencies, order, cleanup                                                   |
| `src/compiler/analyse/load.ts`         | M3 | The `load` attribute and `use` on host elements                                                         |
| `src/compiler/analyse/lists.ts`        | M4 | Recognises projections and client lists, their keys and row rules                                       |
| `src/compiler/analyse/controls.ts`     | M4 | Control bindings on form elements and the `SS1142` type rule                                            |
| `src/compiler/analyse/resource.ts`     | M5 | `$resource`: its three state variables, its dependencies and its options                                |
| `src/compiler/analyse/live-props.ts`   | M6 | `Live` declarations in a child and state passed by a parent (`SS1140`, `SS1141`)                        |
| `src/compiler/analyse/context.ts`      | M6 | `$context`, `$context.live`, `$use` and the provider rule (`SS1400`)                                    |
| `src/compiler/analyse/stores.ts`       | M6 | `$store` declarations, field reads and assignments, the `key` rule (`SS1420`)                           |

#### 6. `src/compiler/emit-server/` and `src/compiler/emit-client/`

| File                                      | M  | What and why                                                                                       |
| ----------------------------------------- | -- | -------------------------------------------------------------------------------------------------- |
| `src/compiler/emit-server/index.ts`       | M0 | Writes a module's server variant from its model, or from the syntax tree alone for a static module |
| `src/compiler/emit-server/jsx.ts`         | M0 | JSX to string concatenation with escaping calls; component calls with the render context           |
| `src/compiler/emit-server/head.ts`        | M0 | The head placeholder in the root layout and the hoisting of `<Head>` content                       |
| `src/compiler/emit-server/markers.ts`     | M1 | Writes `data-c`, `data-r`, `data-i`, `data-v` and the capture attributes into the output           |
| `src/compiler/emit-server/branches.ts`    | M3 | Active branch in place, inactive branch in a template with its bindings left out                   |
| `src/compiler/emit-server/lists.ts`       | M4 | Projection rows in order with their data island; client-list rows with keys and the row template   |
| `src/compiler/emit-client/index.ts`       | M1 | Writes a module's client variant: kept module-scope code plus one attach function per live component |
| `src/compiler/emit-client/attach.ts`      | M1 | The attach function: reading captures, element lookups, the ownership check, the attach order      |
| `src/compiler/emit-client/flush.ts`       | M1 | The flush function and the calls to it at the end of each run                                      |
| `src/compiler/emit-client/bindings.ts`    | M1 | One statement per binding, by kind                                                                 |
| `src/compiler/emit-client/events.ts`      | M1 | Listener registration, delegation, already-fired calls                                             |
| `src/compiler/emit-client/branches.ts`    | M3 | Moving a branch in and out, the placeholder, guarded bindings                                      |
| `src/compiler/emit-client/effects.ts`     | M3 | Effects, `$client` bodies, dev-only cleanup                                                        |
| `src/compiler/emit-client/lists.ts`       | M4 | Projection recomputation; in M5 the fill function and the call to `reconcile`                      |
| `src/compiler/emit-client/resource.ts`    | M5 | The inline code of a resource: request, abort, stale-result check                                  |
| `src/compiler/emit-client/live-props.ts`  | M6 | The parent's push and the child's receive                                                          |
| `src/compiler/emit-client/context.ts`     | M6 | Provider registration and consumer subscription                                                    |
| `src/compiler/emit-client/stores.ts`      | M6 | Store reads, assignments and subscription                                                          |

#### 7. `src/compiler/diagnostics/`: one file per code

Each file holds one code's message, its fix text and its docs link, as SPEC.md
section 24 requires. Files are named `ss<code>.ts` and are created in the
milestone that implements the rule.

| Milestone | Files (`src/compiler/diagnostics/ss<code>.ts`)                                                           |
| --------- | -------------------------------------------------------------------------------------------------------- |
| M0        | 1010, 1011, 2001, 2002, 2003, 2004, 2010                                                                 |
| M1        | 1001, 1002, 1003, 1012, 1030, 1031, 1100, 1101, 1102, 1103, 1104, 1105, 1131, 1132, 1133, 1134, 1200, 1201, 2020 |
| M2        | 4001, 4002, 4003, 4004                                                                                   |
| M3        | 1110, 1111, 1112, 1120, 1210, 1320, 1410                                                                 |
| M4        | 1130, 1142, 1300, 1301, 2040, 3020, 3030                                                                 |
| M5        | 1310, 1311, 1312, 4005, 4006                                                                             |
| M6        | 1140, 1141, 1400, 1420, 2030, 2050                                                                       |
| M7        | 2060, 2070, 3010                                                                                         |

#### 8. `src/render/`: code that runs inside the server bundle

| File                       | M  | What and why                                                                                              |
| -------------------------- | -- | --------------------------------------------------------------------------------------------------------- |
| `src/render/html.ts`       | M0 | Escaping, the branded "already HTML" value, joining children, awaiting promises in source order           |
| `src/render/attributes.ts` | M0 | Attribute encoding by kind, `class` and `style` forms, and the URL helper that applies `base`, the `.html` rewrite and `safeUrl`, and records each link |
| `src/render/context.ts`    | M0 | The render context: context values, the id counter, the usage record, the branch flag, the parent marker  |
| `src/render/head.ts`       | M0 | The `Head` component and the replace-by-identity rule                                                     |
| `src/render/raw.ts`        | M0 | `raw()`                                                                                                   |
| `src/render/serialize.ts`  | M1 | Checks a captured value is JSON-serialisable (`SS2020`) and writes it for an attribute or a data island   |

#### 9. `src/router/`

| File                      | M  | What and why                                                                                     |
| ------------------------- | -- | ------------------------------------------------------------------------------------------------ |
| `src/router/discover.ts`  | M0 | Walks `src/pages/`, builds the route list and the layout chain of each page, reports `SS2001`    |
| `src/router/routes.ts`    | M0 | Route types, URL and output file name for each `urls` mode, percent-encoding of params           |
| `src/router/redirects.ts` | M7 | The stub HTML file for a redirect and its manifest entry                                         |

#### 10. `src/build/`

| File                        | M  | What and why                                                                                               |
| --------------------------- | -- | ---------------------------------------------------------------------------------------------------------- |
| `src/build/index.ts`        | M0 | Runs the build steps in order and stops at the first error                                                 |
| `src/build/server-graph.ts` | M0 | The server esbuild build: its entries, its in-memory output by version, the metafile                       |
| `src/build/loader-hook.ts`  | M0 | The Node module hook a worker registers: serves bundle files from memory, resolves package imports against the project |
| `src/build/css-graph.ts`    | M0 | The CSS build, the site-wide order, and each page's subset                                                 |
| `src/build/protocol.ts`     | M0 | The message types between the main process and a render worker, including the usage record                 |
| `src/build/worker.ts`       | M0 | The worker's entry: registers the hook, loads each bundle version, answers `paths`, `render` and `renderFile` |
| `src/build/render-pool.ts`  | M0 | Starts and ends workers; sends all pages of a route to the worker that ran its `paths`; recycles the dev worker by rebuild count, heap size or silence; turns a worker crash into a build error |
| `src/build/paths-store.ts`  | M0 | Runs inside the worker: keeps each route's `paths` result by reference with its key and reuses it while the key is unchanged |
| `src/build/finalise.ts`     | M0 | Replaces the head placeholder with the tags a page needs, in the order of SPEC.md 6.3                      |
| `src/build/links.ts`        | M0 | Checks recorded internal links against routes, public files and redirects                                  |
| `src/build/write.ts`        | M0 | Writes to a fresh folder, copies `public/`, swaps it in for `outDir` on success                            |
| `src/build/report.ts`       | M0 | The per-page size report, as text and as JSON                                                              |
| `src/build/client-graph.ts` | M1 | The client esbuild build: entries from the registry of live components, behaviours and stores              |
| `src/build/entry.ts`        | M1 | Generates a page's entry script from its usage record; lazy strategies arrive in M3                        |
| `src/build/csp.ts`          | M7 | Builds the policy, hashes inline scripts and styles, merges config                                         |
| `src/build/manifest.ts`     | M7 | Writes `stato-manifest.json`                                                                               |
| `src/build/budgets.ts`      | M7 | Measures gzip sizes against `budgets`                                                                      |
| `src/build/inline.ts`       | M7 | `scripts: "inline"`: one classic script per page with no imports                                           |
| `src/build/host-files.ts`   | M7 | Writes `_headers` and `_redirects` for `--emit`                                                            |

#### 11. `src/dev/`

| File                   | M  | What and why                                                                                                |
| ---------------------- | -- | ----------------------------------------------------------------------------------------------------------- |
| `src/dev/static.ts`    | M0 | A file server with host levels 0, 1 and 2, used by `stato preview`                                          |
| `src/dev/server.ts`    | M2 | The HTTP server: renders the requested page, serves chunks and stylesheets from memory, handles `?nojs` and `?explain` |
| `src/dev/watch.ts`     | M2 | Recursive file watching with change batching                                                                |
| `src/dev/classify.ts`  | M2 | The change classifier: compares hashes before and after a rebuild and picks the events                      |
| `src/dev/events.ts`    | M2 | The Server-Sent Events endpoint                                                                             |
| `src/dev/client.ts`    | M2 | The dev client that runs in the browser: keeps the last server HTML, applies the `html` diff, swaps components and stylesheets |
| `src/dev/overlay.ts`   | M2 | The error overlay and the `?explain` overlay, in the browser                                                |
| `src/dev/checks.ts`    | M2 | The dev-only run-time checks that emitted code calls (`SS4001` to `SS4006`), and state freezing             |

#### 12. `src/client/`: helpers that reach the browser

| File                       | M  | What and why                                                                                     |
| -------------------------- | -- | ------------------------------------------------------------------------------------------------ |
| `src/client/tsconfig.json` | M5 | Compiles this folder for the browser, with the DOM library and no Node types                     |
| `src/client/reconcile.ts`  | M5 | Keyed list update: reuse, clone, remove, move only what is out of place                          |
| `src/client/safe-url.ts`   | M5 | The URL allow-list for the browser; the build-time copy in `src/render/attributes.ts` imports it |
| `src/client/props.ts`      | M6 | `push` and `receive` for live props, with one `WeakMap`                                          |
| `src/client/context.ts`    | M6 | Provider registry and consumer lookup for live contexts, with one `WeakMap`                      |
| `src/client/store.ts`      | M6 | Store subscription, persistence, versions and migration, storage events                          |

#### 13. `src/deploy/` and `src/test/`

| File                   | M  | What and why                                                                                          |
| ---------------------- | -- | ----------------------------------------------------------------------------------------------------- |
| `src/deploy/plan.ts`   | M7 | Turns the manifest and the bucket listing into ordered uploads, deletions and prunes; applies `SS2070` |
| `src/deploy/s3.ts`     | M7 | Runs the AWS CLI with an argument list for each planned step                                          |
| `src/deploy/index.ts`  | M7 | Loads the manifest, builds the plan, prints it for `--dry-run` or runs it                             |
| `src/test/index.ts`    | M8 | `render` and `attach` for site authors                                                                |
| `src/test/register.ts` | M8 | Registers the Node module hook                                                                        |
| `src/test/hook.ts`     | M8 | The hook itself: compiles `.tsx` on import through analyse and emit                                   |

#### 14. `test/`: the framework's own tests

| File                               | M  | What and why                                                                                           |
| ---------------------------------- | -- | ------------------------------------------------------------------------------------------------------ |
| `test/router.test.ts`              | M0 | Route discovery, duplicate routes, file names for both `urls` modes                                    |
| `test/render.test.ts`              | M0 | Escaping, attribute encoding, head replacement, async order                                            |
| `test/session.test.ts`             | M0 | The TypeScript session: batched types, change notification, restart after the process is killed        |
| `test/build.test.ts`               | M0 | A static site builds; the fresh-folder swap; link errors; `paths` runs once per build; the loader hook resolves a package import |
| `test/invariants.test.ts`          | M0 | Over all output: no `<script>` on static pages, no `innerHTML`, two builds identical, no stray reserved attribute |
| `test/fixtures.test.ts`            | M1 | Compiles every fixture folder and compares with its expected files; a flag rewrites them               |
| `test/diagnostics.test.ts`         | M1 | Every code has a trigger that produces it and a near miss that does not                                |
| `test/sizes.test.ts`               | M1 | The byte ceilings of SPEC.md 25.1                                                                      |
| `test/dev.test.ts`                 | M2 | The change classifier; the parity test between `stato dev` and `stato preview`; `paths` results reused across rebuilds and rerun after a recycle |
| `test/lint-rule.test.ts`           | M5 | The custom lint rule reports a side effect and module-level state, and accepts the two allowed `WeakMap`s |
| `test/deploy.test.ts`              | M7 | The deploy plan: order, deletions, prune, the bucket refusal, with the AWS CLI replaced by a recorder  |
| `test/browser/hosts.ts`            | M0 | Starts and stops `python3 -m http.server` and `busybox httpd` on the example output                    |
| `test/browser/site.spec.ts`        | M0 | Drives the example site in real browsers on both hosts, with and without script                        |
| `test/browser/helpers.spec.ts`     | M5 | The client helpers in a real browser: list reconciling with focus, URL checking, stores across tabs    |
| `playwright.config.ts`             | M0 | Browser list and the two reference hosts                                                               |

#### 15. `fixtures/`

Each feature folder holds `input.tsx` and the expected `server.js`, `client.js`
and `page.html`. Each diagnostics folder holds `trigger.tsx` and
`near-miss.tsx`.

| Milestone | Folders under `fixtures/`                                                                                   |
| --------- | ----------------------------------------------------------------------------------------------------------- |
| M0        | `static-jsx`, `attributes`, `head`, `async-children`                                                        |
| M1        | `counter`, `tabs`, `text-binding`, `derived`, `captures`, `delegation`                                      |
| M3        | `branch-signup`, `branch-nested`, `refs`, `effect`, `ambient-video`, `load-strategies`, `behaviour`         |
| M4        | `projection`, `data-island`, `capture-narrowing`, `control-binding`                                         |
| M5        | `client-list`, `client-list-branch`, `resource`                                                             |
| M6        | `live-props`, `live-props-static-use`, `build-context`, `live-context`, `store`, `store-persist`            |
| M7        | `inline-scripts`, `source-package`                                                                          |
| All       | `diagnostics/ss<code>/`, one folder per code, created with that code's file                                 |

#### 16. `examples/site/`: the reference site

| File                                             | M  | What and why                                                              |
| ------------------------------------------------ | -- | ------------------------------------------------------------------------- |
| `examples/site/package.json`                     | M0 | Depends on the local package; scripts for dev and build                   |
| `examples/site/tsconfig.json`                    | M0 | The author-side config of SPEC.md 5.2                                     |
| `examples/site/stato.config.ts`                  | M0 | `site`, and in M7 the redirects, budgets and deploy target                |
| `examples/site/public/robots.txt`                | M0 | Proves `public/` is copied unchanged                                      |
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
| `examples/ui-kit/package.json`                   | M7 | A source package with `"statosphere": true`                               |
| `examples/ui-kit/src/notice.tsx`                 | M7 | One component the example site imports from that package                  |

#### 17. `docs/`

| File                             | M  | What and why                                                              |
| -------------------------------- | -- | ------------------------------------------------------------------------- |
| `docs/getting-started.md`        | M8 | Install, create a page, run dev and build                                 |
| `docs/tutorial.md`               | M8 | Builds and deploys a small site; the exit test of M8 uses only this file  |
| `docs/concepts.md`               | M8 | Build time and browser time, live and static, what ships                  |
| `docs/reference/runes.md`        | M8 | Every rune                                                                |
| `docs/reference/config.md`       | M8 | Every config option                                                       |
| `docs/reference/cli.md`          | M8 | Every command and flag                                                    |
| `docs/reference/diagnostics.md`  | M8 | Generated from the diagnostics files, one section per code                |
| `docs/hosting.md`                | M8 | Host levels, buckets, cache headers                                       |
| `scripts/gen-diagnostics-doc.ts` | M8 | Writes `docs/reference/diagnostics.md` from the registry                  |

### Verification Plan

*   **Compilation/Build**: `npm run build` runs `tsc` over `src/` and
    `src/client/`. It must finish with no errors.
*   **Unit Tests**: `node --test` runs everything under `test/` except
    `test/browser/`.
*   **Static Analysis & Linting**: The framework's own source passes `tsc` in
    strict mode, and `npx eslint .` reports nothing, including the custom rule
    over `src/client/`.
*   **Test Coverage Requirement**: No percentage. Coverage is by rule: every
    diagnostic code has a trigger and a near miss, every compiler feature has a
    fixture folder, and every reference component has a byte ceiling.
*   **E2E/Integration**: `npx playwright test` builds `examples/site`, serves it
    from `python3 -m http.server` and from `busybox httpd`, and runs the same
    checks on both, once with script and once without.
*   **Per milestone**: each milestone is finished when its exit test in SPEC.md
    section 26 passes in CI.
*   **Measured at M1 and M2**: compiled size of `Counter` and `Tabs` against
    their ceilings, and the time from a saved file to an updated browser on the
    example site. These decide whether the goals stand as written.
