# Milestone M8B: native speed

- **Written against:** `17dbab0` on `master`
- **Approved by the owner:** 2026-12-23, by asking for it to be built together with Milestone 7 while away: "I want you to rebase on master and add M8B to your work". The two answers under "Open questions" were therefore chosen here and are for the owner to confirm.
- **Readiness review:** none. The final reviews read the file with the diff.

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
| `SPEC.md` 28.1, 10: which writes and moves a list may leave out, what that may weigh, and whether an item changed in place is still seen | Chosen while the owner was away, and moved to `SPEC.md` 28.2: a write whose value the row already has, every move but the fewest, and what does not follow the state that changed. An item changed in place is still seen when the source is assigned (changed in the second round, below). 1200 bytes for `reconcile`, 120 for `text` |
| Does the target cover the memory, size and start-up figures of the benchmark too? | No: `SPEC.md` 25.4 names the timed operations, and nothing here widens it |

## Target files

| Path | Create, modify or delete | Why |
| ---- | ------------------------ | --- |
| `scripts/upstream-suites.ts` | modify | A mode that times stato and `vanillajs` in one run and prints ratios with their spread |
| `src/client/reconcile.ts` | modify | Moves and fills |
| `src/compiler/emit-client/lists.ts`, `src/compiler/emit-client/parts.ts`, `src/compiler/emit-client/index.ts` | modify | What the fill of a row and of a row component writes |
| `src/compiler/analyse/model.ts`, `lists.ts`, `parts.ts`, `flush.ts` | modify | The state the source of a list reads, masks for its rows, and paths without `children` |
| `src/compiler/emit-server/jsx.ts`, `lists.ts`, `parts.ts` | modify | A space in the row template where a text goes |
| `test/sizes.test.ts` | modify | The ceilings of `reconcile` and `text` |
| `test/browser/helpers.spec.ts`, `test/browser/client-lists.spec.ts` | modify | The new form of the helper, and what a pass must still see |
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

The baseline is of 2026-12-23, three rounds: `01` 1.13, `02` 1.25, `03` 4.04, `04` 18.59, `05` 6.90, `06` 2.29, `07` 1.50, `08` 1.72, `09` 1.81. The laptop was in use during rounds 1 to 5, so their ratios are good to about 10% and only place the work. Bytes are `reconcile` alone, which started at 440.

| Round | Operation | Cause, with its evidence | Change | Ratio before | Ratio after | Bytes |
| ----- | --------- | ------------------------ | ------ | ------------ | ----------- | ----- |
| 1 | `03`, `04`, `05`, `06` | Every text and class of every row was written, and a swap moved 997 rows: counted | Values remembered by each row, the fewest moves, rows kept between passes | 4.04, 18.59, 6.90, 2.29 | 1.20, 1.31, 1.13, 1.13 | |
| 2 | `04`, `09` | A selection evaluated all of a row; rows were removed one by one | What changed is passed to the rows; a list with no row left empties its parent at once | 1.31, 1.29 | 1.16, 1.11 | |
| 3 | `07` | Rows went in from the last to the first, and each insertion made the browser look at the rows after it again for `:nth-of-type`: 185 ms of script | Rows go in from the first to the last: 109 ms | 1.48 | 1.30 | |
| 4 | `07` | A live `children` collection for each parent, about 25 ms; a text node made after cloning, about 22 ms more layout | Paths by sibling; a space in the template where a text goes. Script 109 to 49 ms | 1.30 | 1.07 | |
| 5 | `01`, `02` | Each class was written though the element had it | The class is read once and compared | 1.18, 1.21 | 1.12, 1.14 | 1175 |
| 6 | `01`, `07` | `data-k` on every new row, 0.6 ms in 24; a string and a lookup for the key of every new row | The key is written where the list reads it, and looked up only while an old row is left | 1.05, 1.07 | 1.02, 1.05 | 1189 |
| 7 | `04` | A props object for each row at each selection: 1.4 ms of script against 1.0 | The props that follow the state are compared first | | script level with `vanillajs`, 0.6 ms | |
| 8 | `05` | The map of keys was built from a pair for each row: 1.17 against 1.00 ms for a swap on a throttled processor | The map is filled in a loop | | | 1196, and 1170 after the reviews |
| 9 | `05` | 4.6 ms of script against 0.4 in upstream's runner, where a swap alone takes about 1: what the pass allocates is collected during it | None kept. One props object for all rows: 3.9 ms. A search in the place of the map: 2.8 ms and 1.08, but a sort of 10,000 rows would compare each with each | 1.11 | | 1170 |

Rounds 6 to 8 compared builds side by side in one browser, which is why their figures differ from those of the gate.

Tried and taken out, since nothing was gained that could be measured: `importNode`, a clone kept in the page's document, a fragment for the new rows, each row inserted as it is made, the last value of the store in the place of the store, a shorter path through the search for the longest run, and the check for a page translator.

### What is left

This is the state after the first round. The second, below, changed the first two points.

- **Two listeners for each row**, about 2 to 3% of `01`, `02` and `07`. `TableRow` is a component, and a component in a row registers its own handlers, where `vanillajs` has one listener on the table. One listener for all rows would have to find the instance of the row an event is in and keep the order of handlers (`SPEC.md` 9.2, 11.2). That is a change of a rule, so it waits for the owner.
- **The pass itself.** When the source changed, every row is evaluated, which is what lets an item changed in place be seen. `vanillajs` knows which two rows it swaps. The difference is 0.6 ms of script on a processor slowed four times, and up to 4 ms when the browser collects what the pass allocated: the map of keys, their strings and the props of each row.
- **Style and layout** of new rows measured 1 to 5% above `vanillajs`, with identical elements. The script of `vanillajs` on the page stato writes is level with `vanillajs` for 1000 rows, so the page is not the cause. The cause was not found.

## Gate

Timings are taken by hand on an idle machine, as `npm run bench` is, because a shared CI machine cannot resolve 5%. CI holds the counts of task 2.

| Check | Expected | Observed |
| ----- | -------- | -------- |
| Each timed operation of js-framework-benchmark, `01` to `09`, against `vanillajs` | at most 1.05, aim 1.02 | **Not met.** See the table below. The baseline ran from 1.13 to 18.59 |
| Count tests on writes and moves | pass in CI | pass in Chromium and Firefox and WebKit on the laptop; CI runs them on the pull request |
| `npm run upstream` | TodoMVC all pass, still keyed | every check of both suites passed |
| Ceilings of `SPEC.md` 25.1 | met, or changed by the owner | `reconcile` 1170 of 1200, `text` 114 of 120, both ceilings chosen here and to be confirmed; the others unchanged and met |
| `npm run bench`, on an idle machine: cold start, edits and full build of the bench site | the targets of `SPEC.md` 25.3 | Cold start 1.8 s and full build 3.3 s: met. Edits 340 ms at the 95th percentile, 376 with plugins, against 300: not met, and neither on the commit before Milestone 7, with 348 and 391 in the same hour |

Ten rounds in turns, 2026-12-24, with little else running. The runs of upstream's tool differ by a few percent from one another: the same table some hours before gave 1.05, 1.07, 1.29, 1.09, 1.13, 1.03, 1.09, 1.06 and 1.06.

| Operation | vanillajs, ms | stato, ms | Ratio | 95% interval |
| --------- | ------------- | --------- | ----- | ------------ |
| `01_run1k` | 36.7 | 39.3 | 1.07 | 1.04 to 1.09 |
| `02_replace1k` | 41.5 | 44.4 | 1.07 | 1.05 to 1.11 |
| `03_update10th1k_x16` | 34.0 | 37.3 | 1.10 | 0.87 to 1.26 |
| `04_select1k` | 8.4 | 9.2 | 1.10 | 1.03 to 1.14 |
| `05_swap1k` | 39.6 | 49.6 | 1.25 | 1.08 to 1.35 |
| `06_remove-one-1k` | 30.3 | 34.4 | 1.14 | 0.90 to 1.28 |
| `07_create10k` | 439.3 | 477.8 | 1.09 | 1.03 to 1.14 |
| `08_create1k-after1k_x2` | 42.7 | 46.0 | 1.08 | 1.05 to 1.10 |
| `09_clear1k_x8` | 26.4 | 29.0 | 1.10 | 0.98 to 1.19 |

No interval is as narrow as task 1 asks, so no operation can be said to be under 5%; `05` is surely above it. The milestone stays open at task 4: the owner decides between the rules named under "What is left" and the target.

### Second round, 2026-12-24

The owner asked for every operation within 2% of `vanillajs`, with the rules open to change and as few bytes as possible. **Not met by upstream's runner:** `03`, `04`, `05` and `09` are over 1.02.

| Change | What it is for |
| ------ | -------------- |
| A row whose item is the same value evaluates only the other state it reads | `03`, `05`, `06`: no key, props or bindings for a row that did not change |
| The delegated handlers of a row component are heard once, on the parent of the list | `01`, `02`, `07`: no listener for each row |
| An emptied parent is put back in its own place before the first rows go in | `07`: about 3%, the browser lays the rows out as one piece |
| Keys go in the map as numbers where they read as one | `02`: 2000 strings fewer |

Upstream's runner in turns, ten rounds for all nine and then twenty for the four that were over:

| Operation | Before | Ten rounds | 95% interval | Twenty rounds | 95% interval |
| --------- | ------ | ---------- | ------------ | ------------- | ------------ |
| `01_run1k` | 1.07 | 1.02 | 1.00 to 1.03 | | |
| `02_replace1k` | 1.07 | 1.00 | 0.97 to 1.04 | | |
| `03_update10th1k_x16` | 1.10 | 1.19 | 0.90 to 1.33 | 1.03 | 0.95 to 1.14 |
| `04_select1k` | 1.10 | 1.03 | 1.00 to 1.10 | 1.07 | 1.03 to 1.11 |
| `05_swap1k` | 1.25 | 1.04 | 1.00 to 1.09 | 1.04 | 1.00 to 1.12 |
| `06_remove-one-1k` | 1.14 | 1.00 | 0.86 to 1.21 | | |
| `07_create10k` | 1.09 | 1.00 | 0.97 to 1.02 | | |
| `08_create1k-after1k_x2` | 1.08 | 1.01 | 0.98 to 1.05 | | |
| `09_clear1k_x8` | 1.10 | 1.03 | 0.95 to 1.08 | 1.05 | 1.00 to 1.11 |

One round of the twenty was dropped because the runner failed. Only `01` has an interval narrow enough to judge 5%.

A harness that clicks both pages in one browser, without upstream's tracing, gave `03` 1.01, `04` 1.00 and `05` 0.98 with 40 samples, and `09` 1.01 with 60. The difference from upstream's runner is not explained. Upstream's figures are the ones that count.

What is left is script: 0.6 ms on `04`, 1.4 on `03` and 1.2 on `05` and `09`, on a processor slowed four times. A selection still visits every row, where `vanillajs` knows the two it changes. A shorter path for a row that did not change cost 92 bytes and gained nothing.

`reconcile` is 1399 bytes, after a review found that keys other than strings and numbers had stopped matching. The owner raised its ceiling from 1200 to 1400 and accepted that unchanged rows are skipped, both on 2026-12-24. `TodoList` of the TodoMVC example grew from 1805 to 2047 bytes with gzip, of a budget of 2048.

Left for later: a row component whose handlers are all direct still exports and calls an empty `$on_<Name>`, and each row component carries its own copy of the shared listener.

## Walked

| Date | Commit | Walked by | Notes |
| ---- | ------ | --------- | ----- |
| 2026-12-24 | `feat/m7`, before its merge | the agent that built it | Not closed: the speed target is not met. Nor is the edit target of 25.3, which was missed before too |
