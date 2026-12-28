# Milestone M15: coding agents

- **Written against:** `0624042d6` on `master`
- **Approved by the owner:** 2026-12-28: "Combine both plans from both answers into one milestone file and build all of them." The owner saw the two plans, not this file. The rows of "Decisions" marked as a proposal stand until the owner merges the pull request.
- **Readiness review:** none. The file was written with the code in one run, as Milestone 14 was.

A milestone file never introduces a decision. The rows of "Decisions" are recorded in `SPEC.md`, section 28.2 and the section each changes.

## Objective

A coding agent that has never seen StatoSphere builds a site with it, using only what `npx create-stato-site` puts on the disk, and an agent that works on this repository finds what it needs without reading it whole.

## Where it starts from

Two trials on 2026-12-28. In a scratch site, a component written with React habits showed that `stato check`:

- exits 0 with an error in a component no page uses;
- stops a module at the first error it finds, so `SS1301` hid `SS1102` in the same component;
- answers `useState` from `react` with "cannot find module" and then `SS1131`, whose fix does not help;
- answers `$effect(fn, [items])` with "is not supported" and no code, frame or fix, as at about 125 places in `src/compiler/analyse/`;
- suggests `key={i.id}` where `i` is a string;
- prints 16 type errors before the real one when the package is not installed.

In Blood 0.0.25, `blood guide` prints short topics that ship with the compiler, `blood new` writes an `AGENTS.md` of three lines that names it, errors name the habit they come from ("`String` is `str`"), and `blood check` covers functions nothing calls. Not taken over: its syntax errors come one at a time, its guide does not know its error codes, and its JSON holds each error as one text among internal counters.

## Scope

- In: `stato guide` and its text (5.4).
- In: `stato check` over every module, all errors at once, `--report json`, one error for a missing install (5.4).
- In: `SS1020`, `SS1151`, `SS1900`, and a `key` fix that follows the type (20).
- In: `AGENTS.md` and `CLAUDE.md` in new sites (5.5).
- In: this repository's own instructions: `AGENTS.md`, a session start that fits, `npm run notes`, the inner loop.
- In: the five sites that ten fresh agents build, two agents each, their runner and their graders (26).
- In: `stato look` (5.4).
- In: visits, which let `stato look` click and type (5.4, decision A9).
- Out: codes for the build errors that are found at render and have none in `SPEC.md`.
- Out: an incremental store. `stato check` takes about 0.8 s on `examples/todomvc`.
- Out: the pages of the new codes on www.statosphere.dev. A release stops without them, a pull request does not.

## Open questions this milestone meets

None in `SPEC.md` 28.1.

## Decisions

| # | By | Decision | Other option, and why it was not chosen |
| - | -- | -------- | --------------------------------------- |
| A0 | Owner | The documentation ships in the package and is read offline | The site only: an agent may have no network, and the site describes another version |
| A1 | Owner | The exit test is ten fresh agents with no help, whose prompt does not tell them to use the framework's features | Ten small tasks with a pass rate, the first plan |
| A10 | Owner | Five sites, two agents each | One site for all ten, the first plan: ten times the same way through the framework finds fewer faults |
| A2 | Proposal | Topics written for this repository, at most 6 KB, the site keeps the long guides | Copy the pages of the site: the runes page is 29 KB |
| A3 | Proposal | One code, `SS1900`, with a message and a fix at each place | A code for each of about 125 forms |
| A4 | Proposal | `SS1020` refuses names, not packages | Refuse `react`: a site may render React to a string at build time |
| A5 | Proposal | An error in an unused component fails `stato check` | A warning: a check that passes is taken as proof |
| A8 | Owner | `stato look` opens built pages in the browser of the computer and reports (5.4) | Leave it to each agent: the first trial spent about 16 of 34 minutes on a harness of its own |
| A9 | Proposal | `stato look <file>` runs visits: exported functions that open pages, click, type and take pictures (5.4) | Flags for a theme, a width and no script: they cover pictures but no click, and the harness stays. Playwright: a dependency of about 10 MB and a browser of its own |
| A11 | Proposal | A `$derived` that computes an array from state in any way is a source of a client list (11.2) | Refuse it, as before: all ten trial agents wrote it, the fix named what they had written, and the way out was to pass the array to a child component, which compiles to the same |
| A12 | Decided by the owner, 2026-12-28 | A handler may be the name of an import or of a module-scope function, on an element and on a component (9.1), and a number is a key of an array (8.8) | Keep `SS1200` and `SS1130` for them: four of the ten trial agents wrote each, and the fixes named code that compiles to the same |
| A13 | Proposal | A handler that a component is given stops the build when the build calls it (9.1) | Let it do nothing, as before: `onFormat={price}` left empty text and no message |
| A7 | Proposal | Client code may import `statosphere/mount`, so an editor is a page of a site (17.10) | Behaviours only, as before: the refusal said nothing of the package is in the browser, which is not true of `mount` |
| A6 | Proposal | `AGENTS.md` of three lines in a new site | A table of rules: it goes out of date in the site |

## Target files

| Path | Create, modify or delete | Why |
| ---- | ------------------------ | --- |
| `docs/guide/*.md`, `docs/guide/errors/*.md` | Create | What `stato guide` prints |
| `src/cli/commands/guide.ts` | Create | |
| `src/cli/`, `src/build/server-graph.ts` | Modify | The command, `check` |
| `src/compiler/analyse/react.ts` | Create | `SS1020` |
| `src/compiler/analyse/`, `src/compiler/emit-client/`, `src/compiler/diagnostics/` | Modify | Refusals as diagnostics, all errors at once |
| `create-stato-site/src/site.ts` | Modify | The two files |
| `AGENTS.md`, `CLAUDE.md`, `scripts/notes.ts` | Create | |
| `.claude/CLAUDE.md` | Delete | Moved to `AGENTS.md` |
| `.claude/hooks/session-context.sh` | Modify | It printed 111 KB, of which 2 KB arrived |
| `evals/agents/scenarios/`, `run.ts`, `grade.ts`, `grading.ts`, `audit.ts`, `results.md` | Create | The exit test |
| `test/guide.test.ts`, `test/check.test.ts`, `test/inspect.test.ts` | Create | |
| `package.json` | Modify | `docs/guide` in the package, `npm run notes` |

## Diagnostics and fixtures

| Code or fixture folder | SPEC section | Notes |
| ---------------------- | ------------ | ----- |
| `SS1020` | 20 | Fix from a table of hooks and what stands in their place |
| `SS1151` | 8.10, 10.1 | Fix drops the second argument |
| `SS1900` | 20, 26 | `refuse(work, node, what, fix)`: `fix` is required |
| `SS1301` | 11 | `key={item}` for a string or a number, `key={item.<field>}` for an object with an `id`, `key`, `slug` or `name` |

## Tasks

1. **Compiler.** A refusal is a diagnostic; the stages of analyse go on after an error where what follows does not depend on it, and no fixture gains a code that follows from another; `SS1020`, `SS1151`; the `key` fix.
2. **Command line.** `guide`; `check` over every module, `--report json`, the missing install; the `Docs:` line; `AGENTS.md` and `CLAUDE.md` in new sites.
3. **Guide text.** The topics, a page per code, and `test/guide.test.ts`, which compiles what they show.
4. **Repository.** `AGENTS.md`, the session start, `npm run notes`, the inner loop, `Architecture.md`, `CHANGELOG.md`.
5. **Exit test.** The task, the runner, the grader. The task says what the product does and nothing about how: it does not ask for the framework's features, forbid workarounds or name the documentation, because the test is of the documentation. The grader looks for them, and the runner reports what each agent read; a trial with one agent, whose troubles are fixed in the guide or in the compiler and never in the prompt; then ten.
6. **`stato look`.** `src/cli/browser.ts`, `inspect.ts`, `visits.ts`, `visitor.ts`, `keys.ts`, `src/cli/commands/look.ts`, `test/browser/look.spec.ts`, `test/browser/visits.spec.ts`.

### The format of the guide

The first line is `# Title`, the third a summary of one line, which the lists use. A code block opened with ` ```tsx ` or ` ```ts ` is a whole module and is compiled. With a path after the language, as in ` ```tsx src/components/cart.tsx `, all such blocks of the file are one site. A block opened with ` ```text `, ` ```sh `, ` ```json ` or ` ```css ` is not compiled, except that one with a path is written into that site. In `errors/`, the block after `## Refused` gives exactly the code of the page and the one after `## Accepted` gives nothing.

## Gate

| Check | Expected | Observed |
| ----- | -------- | -------- |
| `npm run verify` | green | green at `a9fbc54`: 2,551 unit tests and 1,722 browser tests pass, none fails |
| Every ceiling of 25.1 | unchanged and met | unchanged and met |
| `stato look /` on `examples/site` | under 3 s | 1.3 s |
| `stato guide` | answers in under 0.3 s with no network | 0.05 s |
| The size of the guide in the package | at most 200 KB | 138 KB |
| `stato check` on `examples/todomvc` | at most 1.0 s (0.8 s before) | not met on the computer of the walk: 1.16 s, where `master` takes 1.24 s. The 0.8 s was not measured on it |
| Session start | at most 2 KB, so that all of it arrives | 1.0 KB |
| Ten fresh agents, `evals/agents/run.ts` | ten pass `grade.ts`, and no transcript shows the network, this repository or a published page used | not met in full: nine of ten pass every check, and the site of the tenth passes all of its own; that agent read compiled code of the package. None used the network, this repository or a published page. That a site "uses the features its site is made for" (`SPEC.md` 26) is noted by the graders and fails none, because the briefs do not ask for it. See `evals/agents/results.md` |

## Walked

| Date | Commit | Walked by | Notes |
| ---- | ------ | --------- | ----- |
| 2026-12-28 | `a9fbc54` | Claude Code, for the owner | On a Linux server with 2 cores (arm64) and Node 24.24. The ten agents ran on packages from `db23ba6`; two more ran later, and none on the last commit |
