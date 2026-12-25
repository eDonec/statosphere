# Milestone M9: fast edits

- **Written against:** `06a1350` on `master`
- **Approved by the owner:** 2026-12-25, in advance and unread: "design and build the next milestone in one go do not ask me any question I'll review everything in the PR". Every row of "Decisions" is a proposal until the owner merges the pull request.
- **Readiness review:** none. The file was written and built in one run, and the reviews read the decisions with the diff.

A milestone file never introduces a decision. The questions M9 met are the rows of "Decisions"; each is recorded in `SPEC.md` (section 28.2 and the section it changes) or in the 1.0 design.

## Objective

An edit in `stato dev` reaches the browser in under 300 ms at the 95th percentile on the bench site, with and without plugins (`SPEC.md` 25.3), and the page it gives is the one a new dev server would give.

No milestone followed M8, and M8B waits for the owner's word on its target. This one takes the only target of 25.3 that was missed. Milestone 8 had found the cause and left it as question 10 of `SPEC.md` 28.1.

## Scope

- In: a rule for when the importers of an edited module need not be compiled again (18.1).
- In: what else an edit spends time on that the profile shows to be ours.
- In, added by the owner on 2026-12-25 while the pull request was open: a page renders faster than React renders it, and `{...props}` works on a host element (7.3).
- Out: the speed of js-framework-benchmark: M8B.
- Out: keeping state across an edit to a component (28.1, 2), and every other open question.
- Out: the output of a build, which does not change by a byte.

## Open questions this milestone meets

| Question | Answer |
| -------- | ------ |
| `SPEC.md` 28.1, 10: when two sets of exported types are the same | They are not compared. The rule asks whether the edit lies where no importer can see it, which the syntax alone answers. Moved to 28.2 |

## Decisions

Kind **B**: behaviour, recorded in `SPEC.md`. Kind **S**: structure, recorded in the design.

| # | Kind | Decision | Other option, and why it was not chosen |
| - | ---- | -------- | --------------------------------------- |
| E1 | B | M9 is the target for edits | Images, the reverse of live props, or live components in branches (28.1, 6, 4 and 9): each needs the owner to say what the feature is; this one is already specified |
| E2 | B | An edit is hidden from importers when it lies in the body of a top-level function whose result type is written or is always JSX, whose head reads no name the body declares, and whose parameters hold no function | Ask TypeScript for the exported types and compare them: a printed type is not the type, two of one name may differ, and each question is a round trip |
| E3 | B | In doubt the importers are compiled again: methods, nested functions, generators, and any module with a `let` or `var` at module scope | Follow the assignments: more code to be wrong in, for modules that are rare |
| E4 | B | In dev the CSS build starts with the server build, and runs again when what the modules import, or ask a plugin for, changed. It waits where a site plugin loads a file in the server build or acts at its start or end | Leave it after the server build: with plugins the target was missed by about 30 ms. Start it early always: a plugin that collects names in the server build and writes their rules in the CSS build would be one edit behind, which a test shows |
| E5 | B | An edit that changes a prop is timed and printed by the bench, and held to no target | Hold it to 300 ms: it takes about 310 to 370 ms at the median where a component has 40 importers. Leave it out: the figure would then hide the case the rule does not help |
| E6 | S | The render worker resolves the build's own modules with a hook, from their names | Keep Node's resolver: about 30 ms of file system calls after an edit that renames 41 modules |
| E7 | S | The files a compile reads the tree of are noted by the session it is given | List them by hand in analyse: a later read would be forgotten, and stale output is how it would show |
| E8 | B | A spread on a host element is an object of the build, where a later name wins and `children` count | Merge `class` values: React and object literals do not, and `class` already takes an array |
| E9 | B | A name an element cannot take by hand (`className`, `onClick`, `ref`, a reserved name) is a build error at the spread, with no code | Drop it, or translate React's names: the first hides a lost handler, the second gives the dialect two spellings. A code of its own: `$n` and `$l` report values of the build without one |
| E10 | B | An attribute bound to state must stand after the spread, and a spread is refused in client-list rows and on entries of `<Head>` | Decide at render which one wins: the browser would need to know the answer |
| E11 | S | Markup is written into one output per page, not joined at each element | Keep the joins and only make escaping cheaper: slower than React by about a third |

## Target files

| Path | Create, modify or delete | Why |
| ---- | ------------------------ | --- |
| `src/compiler/analyse/surface.ts` | Create | What importers see of a module |
| `src/dev/surfaces.ts` | Create | Compares it before and after a change, and knows when it cannot |
| `src/compiler/analyse/cache.ts` | Modify | Keeps the importers of a module that looks the same; drops those that read its tree |
| `src/compiler/plugin.ts` | Modify | Notes the trees read; keeps emitted client code |
| `src/compiler/site-resolve.ts`, `src/build/server-graph.ts` | Modify | Say whether a site plugin may have carried something out of the server build |
| `src/compiler/ts/nodes.ts` | Modify | The names a function's head reads |
| `src/dev/site.ts` | Modify | Uses both, and starts the CSS build early |
| `src/build/css-graph.ts` | Modify | One build at a time |
| `src/build/module-resolve.ts` | Create | The resolve hook |
| `src/build/worker.ts` | Modify | Registers it |
| `test/surface.test.ts`, `test/module-resolve.test.ts` | Create | Their tests |
| `src/compiler/analyse/components.ts` | Modify | Exports `returnsOf` |
| `test/dev.test.ts` | Modify | The new field of a cached module |
| `examples/site/src/components/clip.mp4`, `clip.webm` | Create, delete | The owner asked for the time-outs of the media page to be fixed: WebKit on Windows hangs on WebM |
| `src/compiler/ts/session.ts` | Modify | On Linux a compiler that died between two edits was not started again |
| `test/bench.test.ts` | Modify | Times an edit that importers see |
| `src/render/spread.ts`, `src/compiler/analyse/spreads.ts`, `test/spread.test.ts`, `fixtures/spread/` | Create | The spread on a host element |
| `src/compiler/emit-server/jsx.ts` | Modify | Emits it |
| `src/render/html.ts`, `src/render/context.ts`, `src/render/branch.ts`, `src/render/attributes.ts` | Modify | One output per page, and escaping that looks first |

## Diagnostics and fixtures

No new code, and no change to an existing fixture: the emitted text is the same. `fixtures/spread/` is new.

## Tasks

1. Measure, on the commit before.
2. The rule, from two tables: edits importers cannot see, and edits they can.
3. The warm site against a new one: after each kind of edit both give the same models, code and chunks, and the test names the modules that must be kept and those that must not.
4. Profile again and remove what is ours, until both configurations are under the target with room.
5. Every module of the example sites, changed in eight ways and changed back, against a new site each time. By hand, since it takes minutes.
6. The spread on a host element, from `test/spread.test.ts` and `fixtures/spread/`.
7. Escaping that looks first and one output per page, measured against React on the same blocks.

## Gate

| Check | Expected | Observed |
| ----- | -------- | -------- |
| `npm run bench` | the targets of `SPEC.md` 25.3 | Met in three runs of three on the final code with the machine idle, and missed with plugins when it was busy. See below |
| A dev site after an edit gives what a new one gives | equal | Equal: `test/surface.test.ts`, and by hand 687 comparisons over the four example sites, with 55 more that stopped on the same errors |
| Fixtures and byte ceilings | unchanged | Unchanged |
| A page of 100 blocks of a real site builder, ported from React, against React 19 | faster | 3.4 to 3.5 ms against 4.1 to 4.2 to the bytes, 3.0 to 3.1 against 3.2 to 3.3 for the call of render alone. It was 5.9 before. By hand: medians of three alternating runs on the Windows laptop, both in production mode; the blocks are not in this repository |
| `{...props}` on a host element | `test/spread.test.ts` | Passes. The review found children lost beside a written `value`, and a component that read the data of another inside it; each has a test now |
| `npm run verify` | green | Every part passes on the final code, on the Windows laptop, run one by one because a whole run was stopped when the machine ran out of memory: build, types and lint clean; 1739 unit tests, 2 skipped; Chromium 404, Firefox 403, WebKit 403 and the edit-time test, with three workers: with more, the parity test, which takes 15 of its 30 seconds in WebKit on Windows, can time out, as it does without the changes of 2026-12-25. Nothing is left out in WebKit any more: the clip of the media page is an MP4 now |

Times are in milliseconds, 95th percentile for edits, 2026-12-25. "Before" is two runs on `06a1350`; "after" is three runs on the final code.

| | Target | Before, without plugins | After | Before, with plugins | After |
| - | ------ | ----------------------- | ----- | -------------------- | ----- |
| Edits | 300 | 362, 372 | 250, 244, 241 | 420, 429 | 285, 294, 292 |
| Cold start | 3000 | 1600 to 1700 | 1603 to 1690 | 1600 to 1700 | 1617 to 1742 |
| Full build | 20000 | 3200 to 3600 | 3160 to 3348 | 3200 to 3600 | 3256 to 3546 |
| A prop of a component with 40 importers, median (E5) | none | not measured | 307 to 328 | not measured | 355 to 366 |

- With plugins the margin is 6 to 15 ms, so a busy machine misses. With other programs at 55 to 70% of the processor, five runs gave 254 to 306 ms without plugins (one 236) and 307 to 380 ms with them. Before the fixes of the last review four idle runs gave 277 to 285 ms with plugins; whether those fixes cost the difference could not be told from the noise.
- The render worker still starts again after 50 rebuilds, and that one edit takes 400 to 510 ms.
- A site where a plugin loads files in the server build does not get the early CSS build (E4).

## Walked

| Date | Commit | Walked by | Notes |
| ---- | ------ | --------- | ----- |
| 2026-12-25 | `feat/m9`, before its merge | The agent that built it | The reviews found a crash of `require` in server modules and four ways to stale output, after the first version had passed its own tests. Each has a test now. The first CI run hung: on Linux the compiler ignores the signal a test sent, and behind that the session did not start a dead compiler again. No person has used it on a real site |
