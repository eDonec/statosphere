# Milestone M0: static build

- **Written against:** `8bb10e2` on `master`, which holds `SPEC.md` and `docs/designs/statosphere-1.0.md` as of 2026-11-21.
- **Approved by the owner:** nader.zouauoi, 2026-11-21.
- **Readiness review:** round 1 run on 2026-11-21. The report was removed from the repository afterwards; it is `m0_implementation_readiness_report.md` at commit `8bb10e2`. Its 4 Blockers and 22 Majors were then answered in the design and in this file. No second round has been run.

A milestone file never introduces a decision. A question that `SPEC.md` does not answer stops the milestone and goes to the owner, and the answer lands first in `SPEC.md` (section 28.2 and the section it changes) for behaviour, or in `docs/designs/statosphere-1.0.md` for structure.

In this file, "the design" is `docs/designs/statosphere-1.0.md`. "The spike" is the set of measurements run for the design on 2026-11-21; its scripts were removed, and the design keeps the results. Four names with a leading slash are skills under `.claude/skills/`: `/implement-task`, `/add-diagnostic`, `/add-invariant` and `/keep-architecture-updated`.

## Objective

M0 delivers a static site build: the CLI, config, router, TypeScript session, emit-server for static JSX, the server and CSS builds, the render pool, the page finaliser and the writer. At the end, a static multi-page site builds, has no `<script>`, and passes its browser tests on both reference hosts.

## Scope

In:

- The `SPEC.md` edits the design lists, made before any code (design, "Changes this plan makes to SPEC.md").
- The repository toolchain: package layout, two TypeScript projects, Biome, the `verify` script and CI (design, "Choices made here that SPEC.md leaves open" and "Verification Plan").
- The TypeScript session (design, "The compiler" and the session contract).
- Config loading, defaults and validation (`SPEC.md` 5.3), and the CLI with `stato build` and `stato preview` under both binary names (`SPEC.md` 5.4).
- Route discovery, both `urls` modes, layouts and non-HTML routes (`SPEC.md` 6.1, 6.2, 6.3, 6.5).
- The render helpers: escaping, attribute values, children, promises, `raw()`, `$id()`, `<Head>` (`SPEC.md` 6.4, 7.3, 7.4, 7.6, 21; design, "Render helpers and emitted code").
- Emit-server for modules with no live component: JSX to string concatenation, the render context, the head token (design, "The compiler"; `SPEC.md` 7.1, 7.2, 16.3).
- The esbuild plugin for the server and CSS builds, CSS order and per-page subsets, and asset imports (`SPEC.md` 15.1, 15.2).
- The server build with one file per module, the module store, the render workers, `paths` and the usage record (design, "The esbuild plugin and the three graphs" and "Rendering in worker threads").
- Page finalising, the link check, the writer and the report (`SPEC.md` 6.3, 6.6, 17.1, 17.4, 17.7).
- The generated JSX types and the rune declarations (`SPEC.md` 5.2, 7.2).
- Seven diagnostics and four feature fixture folders (below).
- The reference site, the two reference hosts and the browser tests (`SPEC.md` 19.1, 23.2).
- `README.md`, `Architecture.md`, and the `docs/code-notes.md` bullets for the session rules and the M0 invariants.

Out:

- Analyse, the module model, emit-client, the client build and the page entry: M1. A module with a call to any rune other than `$id`, an `on*` attribute, or a `key`, `ref`, `use` or `load` attribute is not compiled in M0.
- `stato check`: M1. `stato dev`, the watcher, the model cache, source maps, `--sourcemap` and the dev checks: M2. `stato explain`: M3.
- `SS1012` (a reserved attribute written by hand) and `SS1030` (a binding inside `<Head>`): M1.
- The Biome plugin for client helpers and its test: M5. `src/client/` holds only `safe-url.ts` in M0.
- The policy tag, the manifest, redirect stubs, budgets, `scripts: "inline"`, `entry: "file"`, `speculation`, source packages and the browser run at host level 0: M7, after 1.0.
- The test helpers, `statosphere/register` and the docs: M8, after 1.0. The `./test` and `./register` exports are not in `package.json` until then.

## Open questions this milestone meets

No entry of `SPEC.md` 28.1 needs an answer for M0:

| `SPEC.md` 28.1 entry | Why M0 does not need it |
| --- | --- |
| 1. The text wrapper | Text bindings arrive in M1. |
| 2. State across hot reload | There is no dev server. |
| 3. Replay for `load="interact"` | Load strategies arrive in M3. |
| 4. Handlers across components | Handlers arrive in M1. |
| 5. Per-row state in client lists | Client lists arrive in M5. |
| 6. CSS strategy default | M0 builds `css: "split"` and `css: "site"` as `SPEC.md` 15.1 states them, with no merging by size. |
| 7. Images | Imported images are copied and hashed, as `SPEC.md` 15.2 states, and nothing more. |
| 8. Internationalisation | The `[locale]` pattern needs no support from the router. |
| 9. Reserved attribute prefix | The compiler writes no reserved attribute in M0. |
| 10. Live components in conditional branches | Branches arrive in M3. |

Design questions closed before this file was written:

| Question | Answer | Recorded in |
| --- | --- | --- |
| How the worker loads server code | From a cache folder, one file per module | Design, "The esbuild plugin and the three graphs"; Alternatives K and Q |
| Whether rebuild, load and render fit inside the 300 ms edit target | They take 50 to 56 ms at the 95th percentile on one Windows machine. TypeScript analysis, the client and CSS builds and the HTML diff are not in that figure and are measured in M2 | Design, "The esbuild plugin and the three graphs" |
| The linter | Biome; the client-helper rule is a plugin | Design, Alternative M |
| The `typescript` range | Betas, release candidates and stable releases; no nightly | Design, Alternative N |
| The package layout | The planned `exports` map and type files load under the author-side `tsconfig.json` | Design, "Choices made here that SPEC.md leaves open" |
| The session's API calls | Listed in the session contract | Design, "Contracts to write before the code that depends on them" |
| What emitted server code looks like | Listed with a worked example | Design, "Render helpers and emitted code" |
| The interfaces the build's parts share | Listed | Design, "Build interfaces" and "Rules the M0 build follows" |

Behaviour `SPEC.md` did not state, now decided by the owner and applied to `SPEC.md` in task 1: the `urls: "file"` outputs, file names of params, the reach of `SS2001`, `SS2003`, `SS2004` and `SS1010`, the link check's allowed targets, the `stato preview` defaults, the report format, the shape of a `routes` entry, and document order for `$id()`. Each is a row of the design's "Changes this plan makes to SPEC.md".

The worker spike ran on Windows only. M0 does not repeat it: the first Linux figure for the edit loop is taken in M2 by `test/bench.test.ts`.

## Target files

Every path is a row of the design's "Target Files to Create/Modify" with **M0** in its M column.

| Path | Create, modify or delete | Why |
| ---- | ------------------------ | --- |
| `SPEC.md` | Modify | Every row of "Changes this plan makes to SPEC.md" |
| `package.json`, `package-lock.json`, `tsconfig.json`, `tsconfig.check.json`, `biome.json`, `playwright.config.ts` | Create | Toolchain |
| `.gitignore` | Modify | Ignores build and test output |
| `.github/workflows/ci.yml` | Create | CI |
| `README.md`, `Architecture.md` | Create | Usage, and the map of what is built |
| `src/index.ts`, `src/types/index.d.ts`, `src/types/runes.d.ts`, `src/types/jsx.d.ts`, `src/types/jsx-runtime.d.ts` | Create | Public entry and types |
| `scripts/gen-jsx-types.ts`, `scripts/jsx-attribute-exceptions.ts` | Create | Generator of `jsx.d.ts` and its exception table |
| `scripts/gen-bench-site.ts` | Create | The generated site of 200 components and 500 pages, static in M0 |
| `src/cli/main.ts`, `src/cli/args.ts`, `src/cli/commands/build.ts`, `src/cli/commands/preview.ts` | Create | CLI |
| `src/config/define.ts`, `src/config/defaults.ts`, `src/config/load.ts`, `src/config/validate.ts` | Create | Config |
| `src/compiler/ts/session.ts`, `src/compiler/ts/nodes.ts` | Create | TypeScript session and syntax helpers |
| `src/compiler/html-tables.ts`, `src/compiler/splice.ts`, `src/compiler/plugin.ts`, `src/compiler/diagnostics/index.ts` | Create | Shared compiler pieces |
| `src/compiler/diagnostics/ss1010.ts`, `ss1011.ts`, `ss2001.ts`, `ss2002.ts`, `ss2003.ts`, `ss2004.ts`, `ss2010.ts` (all in that folder) | Create | One file per code |
| `src/compiler/emit-server/index.ts`, `src/compiler/emit-server/jsx.ts`, `src/compiler/emit-server/head.ts` | Create | Server variant for static modules |
| `src/render/index.ts`, `src/render/html.ts`, `src/render/attributes.ts`, `src/render/context.ts`, `src/render/head.ts`, `src/render/raw.ts` | Create | Code that runs in the render worker |
| `src/client/tsconfig.json`, `src/client/safe-url.ts` | Create | The URL allow-list, shared with the build, and its project |
| `src/router/discover.ts`, `src/router/routes.ts` | Create | Routes |
| `src/build/index.ts`, `server-graph.ts`, `module-store.ts`, `css-graph.ts`, `protocol.ts`, `worker.ts`, `render-pool.ts`, `paths-store.ts`, `finalise.ts`, `links.ts`, `write.ts`, `report.ts` (all in `src/build/`) | Create | The build |
| `src/dev/static.ts` | Create | File server for `stato preview` |
| `test/helpers/site.ts` | Create | Writes a test site under `.tmp/` and links the package into it |
| `test/session.test.ts`, `config.test.ts`, `router.test.ts`, `render.test.ts`, `fixtures.test.ts`, `diagnostics.test.ts`, `build.test.ts`, `output.test.ts`, `preview.test.ts`, `invariants.test.ts` (all in `test/`) | Create | Unit and build tests |
| `test/browser/hosts.ts`, `test/browser/site.spec.ts` | Create | Browser tests |
| `fixtures/static-jsx/`, `fixtures/attributes/`, `fixtures/head/`, `fixtures/async-children/`, `fixtures/raw-text/` | Create | Feature fixtures |
| `fixtures/diagnostics/ss<code>/` for the seven codes | Create | Diagnostics fixtures |
| `examples/site/package.json`, `examples/site/tsconfig.json`, `examples/site/stato.config.ts`, `examples/site/public/robots.txt`, `examples/site/src/site.css` | Create | The reference site |
| `examples/site/src/pages/_layout.tsx`, `index.tsx`, `about.tsx`, `404.tsx`, `blog/[slug].tsx`, `sitemap.xml.ts` (all in `examples/site/src/pages/`) | Create | The reference site's pages |
| `docs/code-notes.md` | Modify | The session rules and the M0 invariants |

## Diagnostics and fixtures

Each code goes through `/add-diagnostic`. A diagnostics folder has one of the shapes of the design, "Target Files", section 15: single file (`trigger.tsx` and `near-miss.tsx`) or project (`trigger/` and `near-miss/`, each a small site). The trigger produces the code. The near miss is the closest input that must not.

| Code | SPEC section | Shape | Detected in | Trigger | Near miss |
| ---- | ------------ | ----- | ----------- | ------- | --------- |
| `SS1010` | 7.2, 20 | Single file | `emit-server/jsx.ts` | `className` on a `<div>` | `className` passed as a prop to a component, and `viewBox` on an `<svg>` |
| `SS1011` | 7.4, 20 | Single file | `emit-server/jsx.ts` | `<br>text</br>` | `<br />`, and a `<p>` with children |
| `SS2001` | 6.1, 20 | Project | `router/discover.ts` | `about.tsx` and `about/index.tsx` | `about.tsx` and `blog/about.tsx` |
| `SS2002` | 6.2, 20 | Project | `build/worker.ts` | `blog/[slug].tsx` with no `paths` export | `paths` that returns an empty list |
| `SS2003` | 6.2, 20 | Project | `build/render-pool.ts` | Two entries with the same params | Two entries with the same props and different params |
| `SS2004` | 6.3, 20 | Project | `build/finalise.ts` | A root layout with no `<head>` | A root layout with `<html>`, `<head>` and `<body>` but no charset or viewport tag |
| `SS2005` | 15.2, 20 | Project | `build/write.ts` | A public file at `public/about/index.html` beside `src/pages/about.tsx` | A public file at `public/about.html` beside `src/pages/about.tsx` |
| `SS2006` | 7.4, 20 | Project | `render/html.ts` | JSON with `</script>` in a string, written into `<script type="application/ld+json">` | The same JSON with `<` replaced by its `\u003c` escape |
| `SS2010` | 6.6, 20 | Project | `build/links.ts` | A link to a page that does not exist | A link to a public file |

The `SS1010` message names the HTML attribute to use, from the table in `src/compiler/html-tables.ts`.

A project folder needs the whole build to run, so it is added in task 11. Until then a unit test of the rule covers the code (design, "When a diagnostic's parts arrive").

| Feature folder | SPEC section | Holds |
| -------------- | ------------ | ----- |
| `fixtures/static-jsx/` | 7.1, 7.4 | Elements, text, nested components, `children`, void elements, `true`/`false`/`null`/`undefined` children, arrays |
| `fixtures/attributes/` | 7.3 | Every row of the attribute table, `class` as string, array and object, `style` as string and object, a URL attribute through `safeUrl` |
| `fixtures/head/` | 6.3, 6.4 | The head token after charset and viewport; `<Head>` from two components; replacement by identity. Has a `layout.tsx` |
| `fixtures/async-children/` | 7.4, 7.6 | An `async` component, sibling promises written in source order, `$id()` in document order |
| `fixtures/raw-text/` | 7.4 | `<style>` and `<script>` children written unescaped, constant text with a reference decoded, a `<p>` beside them still escaped |

Each feature folder holds `input.tsx`, the expected `server.ts` and the expected `page.html`; `fixtures/head/` also holds `layout.tsx` and `layout.server.ts`. None has a `client.ts`, because M0 compiles no live component. How the test runs a folder is in the design, "Rules the M0 build follows".

## Tasks

Tasks 2 to 13 run through `/implement-task`: the test is written first and fails, then the code makes it pass, and the task ends with `npm run verify` passing. Task 1 has no code and no test. `npm test` needs `npm run build` to have run, which `verify` does first.

1. **Agree the documents.** No code.
   1. Apply every row of the design's "Changes this plan makes to SPEC.md" to `SPEC.md`. Each row gets one entry in section 28.2 that states the new rule and does not quote the removed text.
   2. Commit the edited `SPEC.md` on a feature branch. The design, this file and the house files under `.claude/` are already on `master`.
   3. Check: a search of `SPEC.md` for `stato deploy`, `SS2070` and "pins the beta" finds nothing.

2. **Toolchain.**
   1. Test first: `test/config.test.ts` holds one case that imports `defineConfig` from `src/index.ts` and fails because the file does not exist.
   2. Write `package.json` as the design's row gives it: the name, both binaries, the `exports` map with `.`, `./jsx-runtime` and `./render`, `files`, `sideEffects: false`, `engines.node`, the two dependencies, the three dev dependencies (`@playwright/test`, `@biomejs/biome`, `@types/node`), and the six scripts `build`, `check`, `lint`, `test`, `test:browser` and `verify`. The `test:browser` script carries `--pass-with-no-tests` until task 12. Run `npm install` and commit `package-lock.json`.
   3. Write `tsconfig.json` with `rewriteRelativeImportExtensions`, `erasableSyntaxOnly` and `verbatimModuleSyntax`, and `tsconfig.check.json` for `test/` and `scripts/`. The project reference to `src/client/` is added in task 6, when that folder has its first file.
   4. Write `biome.json`: recommended rules; `dist/`, `fixtures/`, `examples/` and `.tmp/` ignored; and the restricted-imports rule that refuses `typescript` and every `typescript/*` path outside `src/compiler/ts/`. This invariant goes through `/add-invariant`; its guard case is in `test/invariants.test.ts`, which this task creates with that one case.
   5. Write `playwright.config.ts` with `testDir` set to `test/browser`.
   6. Write `.github/workflows/ci.yml` with the steps the design's row lists.
   7. Add `src/config/define.ts` with `defineConfig` and the config type, and `src/index.ts` that re-exports it, so the test passes.

3. **TypeScript session and the diagnostics base.**
   1. Test first, `test/session.test.ts`, on a project of three files written under `.tmp/`:
      - `files` lists the project's files and `lib.dom.d.ts`;
      - `tree` returns a source file whose text equals the file on disk;
      - `types` returns one type per node, in order, for 50 nodes in one call;
      - after a file is rewritten and `changed` is called, `tree` returns the new text and `types` the new types;
      - after a change to an imported module's function body, the type of a call to it in an unedited importer changes;
      - with a `createApi` whose first call throws an EPIPE error, the call succeeds;
      - with a `createApi` whose calls always throw an EPIPE error, `tree` throws an error that names the file;
      - `close` ends the child process.
   2. Write `src/compiler/ts/session.ts` to the contract in the design, with the calls it lists.
   3. Write `src/compiler/ts/nodes.ts`: a tree walk; predicates for JSX elements, JSX attributes, component functions and rune calls; and the re-exported `Node` and `SourceFile` types. M0 uses the rune predicate only to refuse a module it cannot compile yet.
   4. Write `test/helpers/site.ts`, which the session test uses first.
   5. Write `src/compiler/diagnostics/index.ts` to its contract and `test/diagnostics.test.ts`, which runs every folder under `fixtures/diagnostics/` in its shape and checks that the trigger reports exactly its code and the near miss reports nothing. With no folder yet it runs nothing and passes.
   6. Add the code-notes bullets for the session: the batching rule, the restart rule, and that snapshots are disposed after an update.

4. **Config and CLI.**
   1. Tests first, `test/config.test.ts`:
      - a config with only `site` gets every default of `SPEC.md` 5.3;
      - a missing `site`, an unknown key and a wrong type are each refused with a message that names the option;
      - `urls: "file"` is accepted;
      - a value of `scripts`, `entry`, `csp`, `budgets`, `redirects`, `load` or `speculation` that is not deeply equal to its default is refused with a message that names the option;
      - `stato.config.ts` written in TypeScript loads;
      - flag parsing: `--config`, `--port`, `--host`, `--report json`, `--level`; an unknown flag, `--sourcemap` included, is refused;
      - an unknown command exits with code 1;
      - `dev`, `check` and `explain` each print the milestone that builds them and exit with code 1.
   2. Write `src/config/defaults.ts`, `validate.ts` and `load.ts`, and complete `define.ts`.
   3. Write `src/cli/args.ts`, using `parseArgs` from `node:util`, and `src/cli/main.ts`, which serves both binaries. Until task 11, `build` and `preview` answer like the commands of later milestones, naming task 11.

5. **Router.**
   1. Tests first, `test/router.test.ts`, on folders written under `.tmp/`:
      - every row of the table in `SPEC.md` 6.1, for `urls: "directory"` and for `urls: "file"`;
      - a file or folder whose name starts with `_` is not a route;
      - the layout chain of a nested page lists its layouts from the root down;
      - a catch-all param with `/` separators;
      - a param with a space and a non-ASCII letter is percent-encoded in the URL and written as it is in the file name;
      - `about.tsx` with `about/index.tsx`, and `[slug].tsx` with `[id].tsx`, each give `SS2001` naming both files; `about.tsx` with `blog/about.tsx` gives none;
      - routes are sorted by file path, the same on two runs whatever order the directory lists them in.
   2. Write `src/router/routes.ts` and `src/router/discover.ts` to the design's "Build interfaces".
   3. Add `src/compiler/diagnostics/ss2001.ts` and its detection. Its fixture folder is added in task 11.

6. **Render helpers.**
   1. Tests first, `test/render.test.ts`:
      - text escapes `&`, `<`, `>`; attribute values also escape `"`;
      - `true`, `false`, `null` and `undefined` children render nothing; arrays render in order;
      - two promise children that resolve in reverse order are written in source order;
      - every cell of the attribute table in `SPEC.md` 7.3;
      - `class` as string, nested array with falsy entries, and object; `style` as string and as object with a custom property;
      - `safeUrl`: each allowed scheme of `SPEC.md` 21 passes, `javascript:` becomes `#`, `data:image/` passes only on a media `src`;
      - `$u` prepends `base`, rewrites an internal page link to its `.html` form under `urls: "file"` and keeps its query string and fragment, leaves an external URL and an asset URL alone, and records each internal link with its attribute name, file and offset;
      - `raw()` output is not escaped;
      - `$ctx.id()` gives `s1`, `s2` in order of appearance in the page when the first caller resolves last, and an id that is never written is numbered last;
      - `$head`: a later `<title>`, a later `<meta>` with the same `name` or `property`, and a later canonical link each replace the earlier one; anything else is appended; "later" follows the order of the head tokens in the page;
      - `finish` leaves a private-use character it did not issue as it is;
      - `$ctx.used` fills `Usage.stylesheets`, sorted and without duplicates.
   2. Write `src/compiler/html-tables.ts` (void elements, boolean attributes, URL attributes, the React attribute names), `src/client/tsconfig.json`, `src/client/safe-url.ts`, and `src/render/index.ts`, `html.ts`, `attributes.ts`, `context.ts`, `head.ts`, `raw.ts`, to the contract "Render helpers and emitted code". Add the project reference to `src/client/` in the root `tsconfig.json`.
   3. Write `src/build/protocol.ts` to its contract, because the render helpers use its `SiteInfo` and `Usage` types.
   4. Export `Head`, `raw` and the types `PageProps`, `LayoutProps`, `Children` and `Live` from `src/index.ts`.

7. **Emit-server for static modules.**
   1. Tests first: `test/fixtures.test.ts` compiles every folder under `fixtures/` except `diagnostics/`, compares with the expected files, renders each as the design's "Running a feature fixture" says, and rewrites the expected files when `UPDATE_FIXTURES` is `1`. Add the four feature folders with hand-written expected files that follow the design's worked example, and the `SS1010` and `SS1011` folders.
   2. Write `src/compiler/splice.ts` to its contract. A splice test in `test/fixtures.test.ts` checks that copied ranges are recorded with their output offsets.
   3. Write `src/compiler/emit-server/jsx.ts`: one `$h` call per JSX expression, `$t`, `$a` and `$u` calls, component calls with `$ctx`, `$ctx.id()`, `$ctx.used($file)` in a module that imports CSS, and void elements with no closing tag.
   4. Write `src/compiler/emit-server/head.ts`: the `$head` call for `<Head>`, and the `head` token in the root layout.
   5. Write `src/compiler/emit-server/index.ts`: the server variant of a module, from its syntax tree alone. A module with a call to any rune other than `$id`, an `on*` attribute, or a `key`, `ref`, `use` or `load` attribute is refused with an error that says the feature arrives in a later milestone. This error has no `SS` code and is removed in M1.
   6. Add `SS1010` and `SS1011` through `/add-diagnostic`.

8. **JSX types.**
   1. Test first, in `test/fixtures.test.ts`: `tsc` run on a test site whose file uses `class`, `for`, `tabindex`, `playsinline`, `maxlength`, `charset`, `aria-label`, `data-note`, `http-equiv` and `$id()` reports no error; `className`, `htmlFor` and an unknown element each give an error. A second case fails when `src/types/jsx.d.ts` differs from a fresh run of the generator.
   2. Write `scripts/jsx-attribute-exceptions.ts` and `scripts/gen-jsx-types.ts` as the design's "The JSX type generator" says, and check in the generated `src/types/jsx.d.ts`.
   3. Write `src/types/runes.d.ts`, which declares every rune of the design's row, and `src/types/jsx-runtime.d.ts` and `src/types/index.d.ts` in the layout the design gives.

9. **Plugin, server build and CSS build.**
   1. Tests first, `test/build.test.ts`, on a site of one layout, two pages and three components under `.tmp/`:
      - `rebuild()` of a server graph writes one `.mjs` file per module to `node_modules/.cache/statosphere/`, each with a hash in its name;
      - after one component is edited, a second `rebuild()` of the same graph writes new files for that module and its importers only;
      - `close()` removes the cache folder;
      - a server module that imports an installed package resolves it;
      - an imported `.svg` resolves to the same hashed URL under `assetsDir` in two builds;
      - a CSS import is removed from the server module and recorded for it;
      - a plugin given in `esbuildPlugins` runs.
   2. Tests first, `test/output.test.ts`: the site-wide CSS order follows the walk the design gives; each page links only its subset, in that order; CSS imported by a module with no component belongs to its importers; `css: "site"` gives one stylesheet.
   3. Write `src/compiler/plugin.ts` (server and CSS modes, the `stato:render-entry` virtual module, asset loaders, packages external), `src/build/server-graph.ts`, `src/build/module-store.ts` and `src/build/css-graph.ts`, to "Build interfaces" and "Rules the M0 build follows".

10. **Render workers.**
    1. Tests first, in `test/build.test.ts`:
       - `paths` runs once per build for a dynamic route;
       - props reach the page by reference: a class instance returned by `paths` passes `instanceof` in the page;
       - a dynamic route without `paths` gives `SS2002`; equal params give `SS2003`; two pages with one output file give `SS2003`;
       - a non-HTML route returns its text and receives every built page in `routes`, in route order, when the build runs with four workers;
       - the usage record of a page lists its stylesheets, its hoisted head content and its internal links;
       - an error thrown by site code fails the build with the route named and the original stack;
       - with `renderTimeoutMs: 200`, a page that never resolves fails the build with the route named;
       - a build with `workers: 1` and a build with `workers: 4` give byte-identical HTML.
    2. Write `src/build/worker.ts`, `src/build/paths-store.ts` and `src/build/render-pool.ts`.
    3. Add `ss2002.ts` and `ss2003.ts` with their detection. Their fixture folders are added in task 11.

11. **Finalise, link check, write, report, and the two commands.**
    1. Tests first, `test/output.test.ts`: each page starts with `<!doctype html>`; the injected tags sit after the author's charset and viewport tags and before the rest of the author's head, in the order hoisted head content then stylesheet links; the report gives HTML bytes and 0 script bytes per page, as text and as the JSON document of the design.
    2. Tests first, `test/build.test.ts`:
       - a root layout with no `<head>`, one whose outermost element is not `<html>`, and one with no `<body>` each give `SS2004`;
       - a link to a missing page gives `SS2010` naming the page and the attribute; a link to a public file, to an imported asset, to `/sitemap.xml` and to a page with a fragment do not;
       - `links: "warn"` and `"off"` behave as `SPEC.md` 5.3 says;
       - `public/` is copied unchanged;
       - a failed build leaves the previous `outDir` untouched and no `.stato-new` folder;
       - a successful build leaves no file from the previous one;
       - the cache folder is gone after the build.
    3. Tests first, `test/preview.test.ts`, the cases the design's row lists.
    4. Write `src/build/finalise.ts`, `links.ts`, `write.ts`, `report.ts` and `src/build/index.ts`.
    5. Write `src/cli/commands/build.ts`, and `src/dev/static.ts` with `src/cli/commands/preview.ts`.
    6. Add `ss2004.ts` and `ss2010.ts` with their detection, then the five project folders `fixtures/diagnostics/ss2001/`, `ss2002/`, `ss2003/`, `ss2004/` and `ss2010/`.

12. **Reference site and browser tests.**
    1. Write `examples/site/` as the design lists it: a root layout with a stylesheet, a static index page, an about page, a 404 page, a blog route with `paths` returning three posts, a sitemap route, and `public/robots.txt`. Run `npm install` in `examples/site`.
    2. Tests first, `test/invariants.test.ts`, which builds `examples/site` into a folder under `.tmp/`: no `<script>` element in any HTML file; no `innerHTML` in any output file; two builds are byte-identical; no reserved attribute of `SPEC.md` 7.5 is written on an element of any HTML file; `dependencies` in `package.json` holds `esbuild` and `typescript` only. Each scan has a guard case fed bad input. These invariants go through `/add-invariant`.
    3. Tests first, `test/browser/site.spec.ts`, on each reference host, with script on and with script off: every page returns 200 and shows its heading; every internal link reaches a page; the stylesheet is applied; `/sitemap.xml` lists every page. One more case runs against `stato preview --level 2`: an unknown path shows the 404 page.
    4. Write `test/browser/hosts.ts`, and complete `playwright.config.ts` with the three browsers. Remove `--pass-with-no-tests` from the `test:browser` script.

13. **Close the milestone.**
    1. Write `README.md` and `Architecture.md` (`/keep-architecture-updated`), and check that every invariant added in M0 has its bullet in `docs/code-notes.md`.
    2. Write `scripts/gen-bench-site.ts`. On the owner's laptop, build its site once with `stato build` and record the wall time and the machine in the gate table.
    3. Run each check of the gate table and fill the Observed column. Every row is read from the CI run of the final commit, except the timing row, which names its own source.
    4. Open the pull request.

## Gate

The exit test of `SPEC.md` section 26 for M0 is: "A static multi-page site builds, has no `<script>` and passes on both reference hosts". No byte ceiling of 25.1 applies, because no script is emitted. Of the speed targets of 25.3, the full build is the one M0 can measure; the per-page render time is inside it and gets its own measurement with `test/bench.test.ts` in M2.

| Check | Expected | Observed |
| ----- | -------- | -------- |
| `npm run verify` on CI, Node 22.18.0 | passes | passes: 286 node tests, 51 browser tests, none failed or skipped (CI run 44934684453 on `dca7615`) |
| `npm run verify` on CI, Node 24 | passes | passes: 286 node tests, 51 browser tests, none failed or skipped (CI run 44934684453 on `dca7615`) |
| `stato build` in `examples/site` | exit code 0; writes 5 HTML pages (index, about, three posts), and also `404.html`, `sitemap.xml` and `robots.txt` | exit code 0; writes `index.html`, `about/index.html`, `blog/first-post/index.html`, `blog/second-post/index.html`, `blog/third-post/index.html`, `404.html`, `sitemap.xml`, `robots.txt` and the one stylesheet `_stato/site-FDX5BET6.css` |
| `statosphere build` in `examples/site` | same output, byte for byte | same output, byte for byte (`diff -r`), and the same through `npx stato build` |
| `<script>` elements in the output | 0 | 0, held by `test/invariants.test.ts` |
| Script bytes in the build report, every page | 0 | 0 on every page, held by `test/output.test.ts` |
| Two builds of `examples/site` | byte-identical | byte-identical file list and bytes, held by `test/invariants.test.ts` |
| Browser tests on `python3 -m http.server`, script on and off | pass, none skipped | pass in Chromium, Firefox and WebKit, none skipped (CI run 44934684453 on `dca7615`) |
| Browser tests on `busybox httpd`, script on and off | pass, none skipped | pass in Chromium, Firefox and WebKit, none skipped (CI run 44934684453 on `dca7615`) |
| Diagnostics with a trigger and a near miss | 9 of 9: `SS1010`, `SS1011`, `SS2001`, `SS2002`, `SS2003`, `SS2004`, `SS2005`, `SS2006`, `SS2010` | 9 of 9 pass in `test/diagnostics.test.ts` |
| Feature fixtures | 5 of 5 pass | 5 of 5 pass in `test/fixtures.test.ts` |
| Files under `src/` that import `typescript` outside `src/compiler/ts/` | 0, held by the lint rule and its guard case | 0; `npm run lint` clean, guard case passes |
| `dependencies` in `package.json` | `esbuild` and `typescript` only, held by a test | `esbuild` and `typescript` only; `test/invariants.test.ts` passes |
| `SPEC.md` rows of "Changes this plan makes to SPEC.md" applied | all | all 34, each with its entry in 28.2 (`a49d705`); no `stato deploy`, `SS2070` or "pins the beta" left |
| Wall time of one `stato build` of the generated site (200 components, 500 pages), on the owner's laptop, against `SPEC.md` 25.3 | under 20 s | 3.5 s (3489 ms), 500 HTML pages, on the owner's Windows 11 desktop (AMD Ryzen 9 7900X, 24 threads, 32 GB), Node 24.22.2, 2026-11-21. Not the laptop the row names; to be repeated there |

## Walked

Filled when every check of the gate table has been run and its result recorded. After that this file is not edited.

| Date | Commit | Walked by | Notes |
| ---- | ------ | --------- | ----- |
