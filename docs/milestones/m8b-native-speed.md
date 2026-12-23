# Milestone M8B: native speed

- **Written against:** the branch `feat/framework-suites`, which adds the benchmark; to be set to a commit on `master` before approval
- **Approved by the owner:** not yet. The target is the owner's, of 2026-12-23. Work does not start before this line is filled.
- **Readiness review:** not yet

A milestone file never introduces a decision. A question that `SPEC.md` does not answer stops the milestone and goes to the owner, and the answer lands first in `SPEC.md` (section 28.2 and the section it changes) for behaviour, or in `docs/designs/statosphere-1.0.md` for structure.

## Objective

StatoSphere claims to be as close to native HTML and JavaScript as possible. This milestone makes the claim true and measured: in every operation of js-framework-benchmark, stato takes at most 5% longer than the project's own `vanillajs` entry, with 2% as the aim (`SPEC.md` 25.4). It works in rounds, because each cause that is removed shows the next one.

## Where we start

Medians in milliseconds, upstream's runner with its default counts, headless Chromium on the owner's Windows laptop, 2026-12-23. The machine was not fully idle, so these place the work and are not the baseline of the gate. Task 1 takes that.

| Operation | vanillajs | stato | Ratio |
| --------- | --------- | ----- | ----- |
| `01_run1k` | 34.4 | 43.6 | 1.27 |
| `02_replace1k` | 43.9 | 54.3 | 1.24 |
| `03_update10th1k_x16` | 30.8 | 123.9 | 4.02 |
| `04_select1k` | 6.5 | 156.0 | 24 |
| `05_swap1k` | 39.2 | 256.9 | 6.55 |
| `06_remove-one-1k` | 32.5 | 73.0 | 2.25 |
| `07_create10k` | 425.9 | 671.8 | 1.58 |
| `08_create1k-after1k_x2` | 41.0 | 73.9 | 1.80 |
| `09_clear1k_x8` | 21.2 | 30.9 | 1.46 |

The geometric mean of the nine ratios is 2.76. In the same run it is 1.15 for Solid, 1.26 for Svelte, 1.29 for Vue and 1.79 for React with hooks, so none of them meets the target of this milestone either. Stato is ahead in size, at 2.0 kB compressed against 2.5 for `vanillajs`, and level in memory with 1000 rows, at 1.08 times.

Two causes are counted, with `reconcile` alone on 1000 rows:

- **Every row is written at every pass.** A pass over an unchanged list rewrites 1000 texts, and so does a swap. A selection needs one or two class names.
- **A swap moves 997 rows** where two moves are enough, because `reconcile` walks from the last row to the first and moves whatever does not stand before its successor.

What costs the 24 to 27% of `01_run1k` and `02_replace1k`, where every row is new and has to be written, is not known yet.

## Scope

- In: a repeatable measurement of stato against `vanillajs`, with its spread (`SPEC.md` 25.4).
- In: rounds on the client-list emitter, `reconcile`, the instances of row components and stores (`SPEC.md` 11.2, 13.3).
- In: projections, where a round shows the same cost (`SPEC.md` 11.1).
- In: tests in CI that count what a pass writes and moves, which do not depend on the speed of the machine.
- Out: anything only the benchmark would gain from. No pattern is recognised because the benchmark uses it, and the example stays code an author would write.
- Out: a runtime, a virtual DOM or a scheduler (`SPEC.md` 1, principle 4).

## Open questions this milestone meets

| Question | Answer |
| -------- | ------ |
| `SPEC.md` 28.1, 10: which writes and moves a list may leave out, what that may weigh, and whether an item changed in place is still seen | needed before task 3; open |
| Does the target cover the memory, size and start-up figures of the benchmark too? | `SPEC.md` 25.4 names the timed operations only; the owner confirms or widens it |

## Target files

| Path | Create, modify or delete | Why |
| ---- | ------------------------ | --- |
| `scripts/upstream-suites.ts` | modify | A mode that times stato and `vanillajs` in one run and prints ratios with their spread |
| `src/client/reconcile.ts` | modify | Moves and fills |
| `src/compiler/emit-client/lists.ts`, `src/compiler/emit-client/parts.ts` | modify | What the fill of a row and of a row component writes |
| `test/browser/reconcile-orders.spec.ts` | modify | The number of moves, beside the order, identity and focus it checks today |
| `test/browser/js-framework-benchmark.spec.ts` | modify | What each operation writes in the document |

## Diagnostics and fixtures

No new code is planned. `fixtures/client-list*` and `fixtures/row-root` change with the emitted code, and each change is read line by line.

## Tasks

1. **Measure.** Add the timing mode. Alternate the two entries, repeat until the interval around each ratio is narrower than the 5% it has to judge, and record the baseline here. Runs so far vary by 5 to 10%, so upstream's default counts cannot tell 2% from noise.
2. **Count.** Add the tests in CI on writes and moves for each operation, first at today's numbers.
3. **Rounds.** Until the gate holds: take the operation with the worst ratio, profile it, name the cause with its evidence, bring the owner any change of a rule or a ceiling, write the failing count test, fix it, run `npm run verify`, measure again, and add a line to the log. A change that gains nothing measurable is taken out again.
4. **Stop and report** if an operation stays above 5% and the profile shows only work that `SPEC.md` requires. The owner then decides between the rule and the target; the target is not edited to pass.

### Log of rounds

| Round | Operation | Cause, with its evidence | Change | Ratio before | Ratio after | Bytes |
| ----- | --------- | ------------------------ | ------ | ------------ | ----------- | ----- |

## Gate

Timings are taken by hand on an idle machine, as `npm run bench` is, because a shared CI machine cannot resolve 5%. CI holds the counts of task 2.

| Check | Expected | Observed |
| ----- | -------- | -------- |
| Each timed operation of js-framework-benchmark, `01` to `09`, against `vanillajs` | at most 1.05, aim 1.02 | |
| Count tests on writes and moves | pass in CI | |
| `npm run upstream` | TodoMVC all pass, still keyed | |
| Ceilings of `SPEC.md` 25.1 | met, or changed by the owner | |
| `npm run bench`, on an idle machine: cold start, edits and full build of the bench site | the targets of `SPEC.md` 25.3 | |

## Walked

| Date | Commit | Walked by | Notes |
| ---- | ------ | --------- | ----- |
