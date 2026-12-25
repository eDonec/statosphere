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
| T9 | S | The diagnostics page takes each example from the code's own fixture, run through the compiler | Examples by hand: they would drift from the messages |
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
| `src/render/context.ts`, `src/render/serialize.ts` | Modify | Captures keep the component they belong to |
| `src/build/server-graph.ts` | Modify | The list of live components is shared with the hook |
| `package.json` | Modify | The `./test` and `./register` entries |
| `src/compiler/analyse/*.ts`, `src/compiler/diagnostics/*.ts`, `src/compiler/plugin.ts`, `src/compiler/ts/session.ts`, `src/router/discover.ts`, `src/cli/*.ts` | Modify | The message review |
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
| A `.test.tsx` file runs under `node --test` with the hook, and `render` gives the bytes of a build | pass | |
| `attach` runs a component on a DOM library | pass | |
| `docs/reference/diagnostics.md` is what its generator writes | pass | |
| The site of the tutorial builds from its code blocks | pass | |
| A new user builds the tutorial site from the docs alone and uploads it by hand | pass | |
| The byte ceilings of 25.1 | unchanged, met | |
| `npm run verify` | green | |
| `npm run bench`, on an idle machine: cold start, edits and full build of the bench site | the targets of `SPEC.md` 25.3 | |

## Walked

| Date | Commit | Walked by | Notes |
| ---- | ------ | --------- | ----- |
