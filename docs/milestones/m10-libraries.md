# Milestone M10: components without a site

- **Written against:** `3e17e5b` on `master`
- **Approved by the owner:** 2026-12-26, in advance and unread: "write the milestone file and then build M10 in one go, do not ask me any questions I'm not around to answer I'll see everything in the PR". Every row of "Decisions" is a proposal until the owner merges the pull request.
- **Readiness review:** none. The file was written and built in one run, and the reviews read the decisions with the diff.

A milestone file never introduces a decision. The questions M10 met are the rows of "Decisions"; each is recorded in `SPEC.md` (section 28.2 and the section it changes) or in the 1.0 design.

## Objective

A program that keeps its pages as data renders them with components that were compiled once. `stato build` builds a library from a config with `library` (`SPEC.md` 17.8), `renderPage` writes a page of it with no compiler running (17.9), a function that is not a component may return JSX that uses components (7.1), and the test hook is tried under Vitest (23.1).

## Scope

- In: JSX outside a component (7.1).
- In: the `library` option, the library build, its manifest, `--watch`, and what the other commands do with a library (5.3, 5.4, 16.5, 17.8).
- In: `statosphere/library` with `renderPage` (17.9).
- In: `examples/block-kit`, a library and a small publisher (24, 26).
- In: the test hook on a library, and under Vitest (23.1).
- Out: `mount`, `library: { mount: true }` and render code that runs in a browser: M11.
- Out: the editor half of `examples/block-kit`: M11.
- Out: litetile itself: M12.

## Open questions this milestone meets

None of `SPEC.md` 28.1. What 17.8 and 17.9 left open is in "Decisions".

## Decisions

Kind **B**: behaviour, recorded in `SPEC.md`. Kind **S**: structure, recorded in the design.

| # | Kind | Decision | Other option, and why it was not chosen |
| - | ---- | -------- | --------------------------------------- |
| L1 | S | A render helper that needs the page is called later with values that were evaluated at once: `$y($u, "href", href, $at, …)` | Wrap the whole expression in a function, as JSX in a test file is: its expressions would then run when the page is written, which 7.1 rules out |
| L2 | B | A component that calls or reads something that may give components is not known to hold host elements only, so a parent checks what it owns | Keep the rule from before M10: a live component that arrives through a helper function would then be taken for the parent's own markup |
| L3 | B | A stylesheet that only an entry imports, and no component, is a build error with `css: "split"` | Leave it out in silence, or link it on every page: the first loses styles, the second is `css: "site"` |
| L4 | B | `files` and the manifest name a file by its path inside `<assetsDir>`, and `assets` is the URL of that folder | Paths from `outDir`: the caller would serve the server modules too |
| L5 | B | The address of an imported asset is filled in by `renderPage`; in client code it is taken from the address of the script | Fix it in the build: `assets` could then not be chosen at render |
| L6 | B | A diagnostic of `renderPage` gives file, line and column with no code frame. The manifest holds the length of each line of a component module | Ship the source in the manifest, or read it from disk: 17.9 rules out reading, and a library may not want to ship its source |
| L7 | B | `srcDir`, `workers` and `library.mount` are refused with `library`, until M11 for the last | Accept what does nothing |
| L8 | B | A component of another library is an error in `renderPage`, static ones too when their module is not in the manifest | Only live ones: a static one would lose its stylesheet in silence |
| L9 | B | The report of a library lists its live components and behaviours with the size of each chunk, and holds the budget `component` | No report: a library is where a component's size is decided |
| L10 | B | `--watch` runs the whole build again | Keep the graphs warm, as dev does: faster, and a second way to be stale. A build of the example takes about a second |
| L11 | B | `policy` is `{ scripts, styles }`, two lists of hashes. With `csp`, a policy that the browser would not apply to a `style` attribute is `SS3010` in `warnings` | The text of a policy: the caller that wants one gives `csp` |
| L12 | B | Any component of a page of `renderPage` may write the `<head>` | The rule of a root layout, whose own file writes it: the compiler cannot know which component a program will render as a page |
| L13 | B | An entry inside `outDir`, and `assetsDir` at `.` or in `chunks`, are refused | Accept them: a build would replace its own source, or the caller would serve the server modules |
| L14 | B | When `assets` is on another origin, the default policy of `csp` allows that origin | Leave `'self'` alone: the policy would block the files of the page itself |
| L15 | B | JSX of a helper brings the stylesheet of its module: in a site when the module holds a component too, in a library always | Only components bring one, as before: a helper called by the program itself would lose its styles in silence. In a site the page's own module already brings it |
| L16 | B | A value cannot spell a place the build keeps in a page: U+E000 is written as a character reference, or as U+FFFD where nothing is escaped | Leave it, as before: with stored content it let text end a `<style>` and inject a script |

## Target files

| Path | Create, modify or delete | Why |
| ---- | ------------------------ | --- |
| `src/compiler/emit-server/` | Modify | JSX outside a component; a head token in every document of a library |
| `src/render/html.ts`, `src/render/context.ts`, `src/render/index.ts` | Modify | `$y`, `$at` and `$f`; asset tokens |
| `src/render/tokens.ts` | Create | The tokens of `<head>` and of assets, which render code reads without the compiler |
| `src/compiler/analyse/`, `src/compiler/ts/nodes.ts` | Modify | L2 |
| `src/compiler/diagnostics/print.ts` | Create | A diagnostic without its source |
| `src/config/library.ts`, `src/config/csp.ts` | Create | The option; the check of directives for the config and for `renderPage` |
| `src/config/define.ts`, `src/config/validate.ts`, `src/config/load.ts`, `src/config/defaults.ts` | Modify | The option |
| `src/compiler/source-packages.ts`, `src/compiler/plugin.ts` | Modify | Ids of a library; addresses that are not fixed |
| `src/build/library.ts`, `src/build/library-manifest.ts` | Create | The build and the manifest |
| `src/build/` | Modify | The three graphs for a library; `finalisePage` for a page without a layout; the gzip size of captures moves to the worker |
| `src/library/index.ts`, `src/library/render-page.ts` | Create | `statosphere/library` |
| `src/cli/`, `src/dev/watch.ts` | Modify | `--watch`, and refusals |
| `src/test/compiler.ts` | Modify | The hook on a library |
| `examples/block-kit/` | Create | The library and the publisher |
| `scripts/upstream-suites.ts`, `test/vitest/` | Modify, create | The Vitest suite |
| `test/outside.test.ts`, `test/library-config.test.ts`, `test/library.test.ts`, `test/library-commands.test.ts`, `test/render-page.test.ts`, `test/block-kit.test.ts`, `test/browser/block-kit.spec.ts` | Create | Their tests |
| `test/invariants.test.ts`, `test/browser/hosts.ts` | Modify | What `statosphere/library` imports; the published pages on both hosts |
| `docs/libraries.md` | Create | The guide |
| `src/render/css.ts` | Modify | The check of a style value takes time that grows with its length |
| `fixtures/outside-component/` | Create | What emit-server writes outside a component |
| `package.json`, `.github/workflows/ci.yml`, `biome.json`, `tsconfig.check.json`, `.gitignore` | Modify | The entry point, the example in CI, the Vitest project left out of the checks |
| `test/docs.test.ts`, `test/fixtures.test.ts`, `test/helpers/library.ts`, `docs/testing.md`, `docs/reference/` | Modify, create | The guide builds as written; the rest of the documents |

## Diagnostics and fixtures

No new code. `SS2004` gets a wording for `renderPage`.

## Tasks

1. JSX outside a component, from `test/outside.test.ts`.
2. The option and its refusals.
3. The library build, from `test/library.test.ts`.
4. `renderPage`, from `test/render-page.test.ts`.
5. `--watch`, `check`, `explain` and the test hook.
6. `examples/block-kit` and its browser tests.
7. Vitest.
8. The speed of `renderPage` against React, by hand.
9. The documents.

## Gate

| Check | Expected | Observed |
| ----- | -------- | -------- |
| Exit test: `examples/block-kit` renders pages from stored JSON with no compiler running, on both reference hosts, with and without script, the same bytes twice | passes | Passes on `python3 -m http.server` in the three browsers. The busybox half was skipped on the laptop, where busybox is not installed; CI runs it |
| JSX outside a component | `test/outside.test.ts`, `fixtures/outside-component/` | Passes |
| The test hook under Vitest, with `npm run upstream` | passes | Passes, 4 tests with each of the pools `forks` and `threads`; the TodoMVC and js-framework-benchmark suites pass too |
| `renderPage` against `renderToStaticMarkup` of React 19.3.1, on a page of all 103 blocks and site parts of litetile, 459 KB | not slower, to the bytes | Faster: 3.8 to 4.2 ms against 4.6 to 4.9 ms to the bytes, 3.2 to 3.4 against 3.3 to 3.6 for the string alone. By hand, medians of 1,000 pages in six runs on the Windows laptop, both in production mode, on the port of the trial of 2026-12-25 built as a library with no change to its components. 101 of 103 have the same DOM; `CodeBlock` and `Tabs` differ in a `data-` attribute that is `""` here and `"true"` in React. The comparison leaves out one image preload that React adds. On 100 small generated blocks, 60 KB, it was 0.43 against 0.44 ms |
| Fixtures and byte ceilings | unchanged | Ceilings unchanged. One expected line changed, in `fixtures/head/layout.server.ts`: the text of the head place |
| `npm run verify` | green | Every part passes on the final code: build, types and lint clean; 1880 unit tests, 2 skipped; 1238 browser tests with one worker, 230 skipped, mostly for busybox. Run whole, with the default workers, it failed on one test each time: the parity test in WebKit passes its 30 seconds under load. It takes 14 seconds alone, here and on `master`, and fails on `master` too under the same load |

Known limits:

- A helper that another module puts into a map or registry at run time is not followed when a parent decides whether to check what it owns (`docs/code-notes.md`).
- `renderPage` does not notice a component of another library whose module has the same path in its package.
- With an absolute `assets` on the page's own origin, the markup has the full address of an imported asset and a script has the path.
- After a build that failed with a plain error and not a diagnostic, `--watch` learns of no new source package.

## Walked

| Date | Commit | Walked by | Notes |
| ---- | ------ | --------- | ----- |
| 2026-12-26 | `feat/m10`, before its merge | The agent that built it | The reviews found that stored text could stand for a place of the build and so inject a script, which sites could do before M10 too; callbacks with a capital name taken for components; and live parents that took a helper's component for their own markup. Each has a test now. No person has used it with a real program |
