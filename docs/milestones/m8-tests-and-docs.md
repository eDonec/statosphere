# Milestone M8: test helpers, docs, error messages and performance

- **Written against:** `9955d4c` on `master`
- **Approved by the owner:** 2026-12-25, in advance and unread: "Okay get to building setup the milestone file and build it in one go I won't be around to answer your questions". Every row of "Decisions" is a proposal until the owner merges the pull request.
- **Readiness review:** none. The file was written and built in one run, and the final review reads the decisions with the diff.

A milestone file never introduces a decision. The questions M8 met are the rows of "Decisions"; each is recorded in `SPEC.md` (section 28.2 and the section it changes) or in the 1.0 design.

## Objective

M8 lets someone who has never seen StatoSphere build a site with it, and test it. Its row in `SPEC.md` 26 is: "Test helpers, docs, error-message review, performance pass", with the exit test "A new user builds the tutorial site from the docs alone and uploads it by hand".

## Scope

**In:**

- `statosphere/test` with `render` and `attach`, and `statosphere/register` (23.1).
- The docs of the design's section 17: getting started, tutorial, concepts, hosting and the reference, with a page on testing.
- `docs/reference/diagnostics.md`, generated and checked (20).
- A review of every error message a site author can meet (20).
- A performance pass over the targets of 25.3.

**Out:**

- The speed of js-framework-benchmark: M8B, which stays open.
- Publishing the package to npm, and a home for the docs: the owner's.
- Uploading the output: not planned (19.4).

## Open questions this milestone meets

None of `SPEC.md` 28.1.

## Decisions

Kind **B**: behaviour, recorded in `SPEC.md`. Kind **S**: structure, recorded in the design.

| # | Kind | Decision | Other option, and why it was not chosen |
| - | ---- | -------- | --------------------------------------- |
| T1 | B | `render` writes the ids and markers of a build | Dev's readable ids: a test would then check HTML no visitor gets |
| T2 | B | `live` is a list of names; `captures` is `{ component, values }` for each instance | Ids: four letters mean nothing in an assertion |
| T3 | B | `render` rejects with the printed diagnostic where a build would stop | Return the diagnostics: a test could pass while its site does not build |
| T4 | B | `attach` runs the build's client function, returns a promise and does no work of the page entry | Return dev's dispose function: it is not the code that ships |
| T5 | B | The hook compiles every TypeScript module of the site, not only `.tsx` | `.tsx` alone: stores and contexts live in `.ts` files and need the compiler |
| T6 | B | The hook reads the config of the folder the tests run in, and does without one | Require it: a source package has none, and its tests need none |
| T7 | S | The compiler of the hook runs in a worker thread, which the hook waits for | In the test's thread: `module.registerHooks` is synchronous and esbuild's plugins are not |
| T8 | S | `docs/testing.md` is added to the design's list | A section of the tutorial: the reference for two public entry points needs a page |
| T9 | S | The diagnostics page takes each example from the code's own fixture, run through the compiler; `SS2060` and the dev checks use sample values | Examples by hand: they would drift from the messages |
| T10 | S | `test/docs.test.ts` builds the site of `docs/tutorial.md` from its code blocks | Trust the prose: the exit test depends on every line of it |
| T11 | B | An error with no `SS` code says "is not supported" and names no milestone | Keep "no milestone builds it yet": milestones mean nothing to a site author |
| T12 | B | Every command refuses a flag or a name it does not use, and `--help` and `--version` exist | Keep `build` and `preview` ignoring them: `stato build --port 3` looked as if it worked |

## Target files

| Path | Create, modify or delete | Why |
| ---- | ------------------------ | --- |
| `src/test/index.ts` | Create | `render` and `attach` |
| `src/test/register.ts` | Create | Registers the hook |
| `src/test/hook.ts` | Create | The `resolve` and `load` hooks, and the wait for the worker |
| `src/test/compiler.ts` | Create | The worker: compiles a test file's modules, and the client chunks for `attach` |
| `src/test/registry.ts` | Create | Which function is which live component |
| `src/render/context.ts`, `src/render/serialize.ts` | Modify | Captures keep the component they belong to and their place in the page |
| `src/render/html.ts`, `src/render/index.ts`, `src/compiler/emit-server/index.ts`, `src/compiler/ts/nodes.ts` | Modify | JSX outside a component in a test |
| `src/build/server-graph.ts` | Modify | The list of live components is shared with the hook, and a refusal comes before the error of what it emitted |
| `package.json` | Modify | The `./test` and `./register` entries |
| `src/compiler/analyse/*.ts`, `src/compiler/diagnostics/*.ts`, `src/compiler/plugin.ts`, `src/compiler/ts/session.ts`, `src/router/discover.ts`, `src/build/index.ts`, `src/dev/site.ts`, `src/cli/main.ts`, `src/cli/commands/*.ts` | Modify | The message review |
| `src/dev/browser/checks.ts` | Modify | A false `SS4001` on a checkbox, found while writing the tutorial |
| `scripts/gen-diagnostics-doc.ts` | Create | Writes the diagnostics page |
| `docs/getting-started.md`, `docs/tutorial.md`, `docs/concepts.md`, `docs/hosting.md`, `docs/testing.md`, `docs/reference/*.md` | Create | The docs |
| `test/test-helpers.test.ts`, `test/docs.test.ts` | Create | Their tests |

## Diagnostics and fixtures

No new code and no new fixture folder.

## Tasks

1. The message review.
2. `render`, `attach` and the hook, each from a failing test.
3. The diagnostics generator and its check.
4. The docs, with the tutorial built by a test.
5. The performance pass: measure, find the cause, remove it.
6. The exit test, walked by a reader who has only the docs.

## Gate

| Check | Expected | Observed |
| ----- | -------- | -------- |
| A `.test.tsx` file runs under `node --test` with the hook, and `render` gives the bytes of a build | pass | Pass: `test/test-helpers.test.ts`, and the first example of `docs/testing.md` in `test/docs.test.ts` |
| `attach` runs a component on a DOM library | pass | Pass with happy-dom, by hand, from the packed package. The test in the repository uses a stand-in, since a DOM library would be a new dependency |
| `docs/reference/diagnostics.md` is what its generator writes | pass | Pass: `test/docs.test.ts` |
| The site of the tutorial builds from its code blocks | pass | Pass, with the sizes and the file list the page shows |
| A new user builds the tutorial site from the docs alone and uploads it by hand | pass | Pass by an agent that had only the docs and the packed package. **No person has walked it.** See "Walked" |
| The byte ceilings of 25.1 | unchanged, met | Unchanged, met |
| `npm run verify` | green | Its parts, on the Windows laptop: build, types and lint clean; 1650 unit tests; Chromium 404, Firefox 403, WebKit 340 passed, and the edit-time test. Left out in WebKit: the 103 tests selected by name that open the media page or its components, which time out on that system (`docs/code-notes.md`). CI runs it whole |
| `npm run bench`, on an idle machine: cold start, edits and full build of the bench site | the targets of `SPEC.md` 25.3 | **Edits miss their target.** See "Performance pass" |

### Performance pass

`npm run bench`, 2026-12-25, on the Windows laptop. Runs differ: earlier the same day edits took 550 and 395 ms without and with plugins, and 402 ms in a run between.

| | Target | Without plugins | With plugins |
| - | ------ | --------------- | ------------ |
| Cold start to the first page | under 3 s | 1612 ms | 1733 ms |
| Edits, 95th percentile | 300 ms | **348 ms** | **370 ms** |
| Full build | under 20 s | 3111 ms | 3294 ms |

Milestone 7 measured 340 and 376 ms for edits, so nothing moved. No change of code came out of this pass. A page edit is inside the target (228 ms). An edit to a component is not (358 ms), and the profile shows why:

- The server build takes about 155 of some 280 ms, against 70 for a page. The component has about 40 importers on the bench site. Each is analysed and written again, because a type can cross a module's body ([the model cache](../code-notes.md)). An edit to a handler does this too, and then writes no file.
- TypeScript takes 11 to 18 ms to take in the change, and its answers for the 40 importers about 35 ms more.

Tried, and not kept: no CSS rebuild when no stylesheet changed gave about 10 ms, inside the spread of the runs; loading the server modules with `require` in place of `import` gave nothing.

What would close the gap is to keep the models of the importers when the types a module exports did not change. That needs a rule for when two sets of exported types are the same, and a wrong rule gives stale output. It is a question for the owner (`SPEC.md` 28.1), not for this pass.

## Walked

| Date | Commit | Walked by | Notes |
| ---- | ------ | --------- | ----- |
| 2026-12-25 | `95473d5` | An agent with the docs and the package, and nothing else | The site was built, copied by hand to a folder in the order the tutorial gives, and served by `python -m http.server`. The filter, the wanted list, every link and the pages without script worked in Chromium. Not tried: a real host, a bucket, another system than Windows. What it stumbled on was fixed after: the examples of `docs/testing.md` used a component the docs never showed, the fix of `SS1301` named a field the row did not have, and two pages said too much |
