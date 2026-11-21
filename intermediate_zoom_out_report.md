# Intermediate Zoom Out Report: Stage 8

- **Target:** `docs/designs/statosphere-1.0.md` (lines 1-1096, full file)
- **Reviewer:** `egm-zoom-out`, fresh context, no conversation history
- **Standard:** `zoom-out-standard.md`
- **Context read:** `zoom_out_report.md`, `comprehension_report.md` and `critic_report.md` in full; `SPEC.md` sections 1-3, 6, 12.1, 16, 17.1, 18, 19, the opening of 20, and 21-28.
- **Not read:** the other `SPEC.md` sections, and `design_draft.md` (the design does not reference it).
- **Not verified:** Stage 7's claim that Node module hooks are not stable on Node 22. The reviewer had no way to check it.
- The design document has not been edited since Stage 5.

## Verdict

The design still does not pass the Zoom-Out Standard. It fails section 2 (Simplicity) and section 3 (Workarounds vs. Structural Fixes).

The architecture splits into three parts with different answers:

- **Compiler core: holds.** One TypeScript session, analyse, one module model, two emitters, one esbuild plugin, client build after server build. Stages 6 and 7 found only local corrections here (C4, C13, comprehension finding 5).
- **Render and dev layer: does not hold as written.** This is the multi-worker pool, the long-lived dev worker with stacked bundle versions and a `paths` cache, and the in-memory loader hook. Stage 7 placed five Major findings on it (C5 to C9), two of them correctness defects.
- **Deploy: does not hold as written.** C10 shows it cannot do what it promises without a new persistent state mechanism.

Most of what Stage 7 asks for is a workaround for a mechanism Stage 5 already recommended removing. If the mitigations are added to the unchanged design, the plan grows on top of a 38-week estimate with "no allowance" (lines 137-138). Decide the Stage 5 simplifications first, then write only the mitigations that survive.

| Severity | Count |
| --- | --- |
| 🔴 Blocker | 2 (one carried from Stage 5, one raised from Major) |
| 🟡 Major | 4 |
| 🟢 Nit | 6 |

## Stage 5 findings: status

All fifteen still stand. Nothing in Stages 6 or 7 contradicts any of them.

| Stage 5 finding | Status |
| --- | --- |
| 1 (scope, Blocker) | Stands. C12 independently asks for M0-M3 as the minimum shippable scope, with pass/adjust/stop thresholds. |
| 2 (no real site validates) | Stands. C12 asks for "one external validation step before M4". |
| 3 (workers in M0) | Stands, strengthened by C9. An in-process build has no worker crash or hang to specify. |
| 4, 5, 6 (pool, long-lived worker, loader hook) | Raised from Major to Blocker as a group. See finding 1. |
| 7 (deploy) | Stands as Major; the cost of keeping it has grown. See finding 2. |
| 8 (file-level plan) | Stands. Outside Stage 7's range; belongs to Stage 9. |
| 9 (`raw()` unchecked) | Stands, with a changed recommendation. See finding 5. |
| 10 (ESLint toolchain) | Stands. C2 lists the linter setup as an unmitigated risk; dropping the toolchain removes it. |
| 11, 12 | Stand unchanged. |
| 13 (model cache a milestone early) | Raised from Nit to Major and merged into finding 3. |
| 14 (SPEC change table incomplete) | Stands; confirmed by comprehension finding 3 and C15. |
| 15 (spike not reproducible) | Stands; confirmed by C28. |

## How each requested mitigation fares

| Asked for by | Mitigation | Verdict |
| --- | --- | --- |
| C5 | Props contract, or wider `paths` cache key | Not needed with a fresh worker per rebuild (Stage 5 #5). |
| C6 | Watcher drops stored `paths` results on content edits | Shrinks to one watcher rule with a fresh worker. |
| C7 | Spike of 50 bundle versions in one worker | Not needed. Replaced by one simpler M2 measurement. |
| C8 | Module-hook specification | Not needed with a cache folder (Stage 5 #6). |
| C9 | Pool limits, timeouts, per-worker module scope | Mostly not needed with one render thread (Stage 5 #4). |
| C10 | Deploy state object, partial-failure rules | Scope growth. Not needed if deploy leaves 1.0 (Stage 5 #7). |
| C4 | Cache keyed on type answers | Needed in some form, but a simpler rule exists. See finding 3. |
| C11 | URL helper for `raw()` content | Accept the pure part only. See finding 5. |
| C3 | Pin the beta; cost the TypeScript 6 fallback | Pin: yes. Fallback front end: no. See finding 6. |
| C13 | Retry limit on compiler restart | Accept, in its smallest form. See finding 8. |
| C14 | Host header checks | Accept, with no new option. See finding 7. |
| C2 | Risks table | Accept, after the cuts. See finding 9. |

## Findings

### 1. 🔴 Blocker (raised from Major; Stage 5 #4, #5, #6 as a group): the render and dev layer now needs five new mechanisms to stay correct

- **Affected scope:** lines 345-349, 351-403, 452-455, 726-732; Alternatives H, P, L (601-613, 625-644); `src/build/` rows at 932-938.
- **Why the severity changed:** at Stage 5 this was one known defect (stale content) against an unmeasured speed gain. Stage 7 added a second defect, and the fixes it asks for add up to a small subsystem.
- **Simplicity rationale:**
  - **C5 is a dev-only correctness defect.** Props built by bundle version N are rendered by version N+k, so `instanceof` and module-scope caches break after an edit. This breaks `SPEC.md` principle 5 (one transform) and the parity test.
  - **C5's "plain data only" fix undoes an earlier decision.** Alternative I was reversed (621-623) because copying props loses class instances. A plain-data contract in dev brings back the same restriction.
  - **C6's fix removes most of the cache's value.** If every content edit drops all stored `paths` results, the cache helps only for component edits on routes with a slow `paths`. That is a narrow case to carry stacked versions, a metafile-hash key and recycle thresholds.
  - **C7, C8 and C9 exist only because of this layer.** The 50-version spike, the hook specification, and the pool limits and timeouts have nothing to describe once the layer is simplified.
  - **A fresh worker per rebuild removes the causes.** One bundle version per worker means no mixed module instances, no leaked timers, no recycle rule and no stale `paths` result.
  - **A single render thread removes a C9 determinism risk.** Module-scope work, such as the shared promise `SPEC.md` 12.1 recommends, runs once per worker. With several workers, pages in one build can be rendered from different data snapshots.
  - **A cache folder removes the whole of C8** for the bundle loader: no hook API to choose, no byte transfer, no version URLs, and real file paths for `SS2xxx` locations.
  - **The reason given against Alternative P is weak.** It "contradicts SPEC.md 18.1", but the plan already rewrites 18.1 (line 487). A worker that drops results on every rebuild never serves a stale result, so it meets 18.1 conservatively.
  - **Alternatives H and L have no recorded reason** (C1).
- **Suggested change:**
  - Adopt the Stage 5 shape before writing any C5-C9 mitigation text: in-process render for `stato build` in M0 and M1; one worker in M2, replaced on every rebuild; server bundle written to a cache folder.
  - Keep the request shape (`paths`, `render`, `renderFile`, usage record) as the boundary.
  - Keep three small items from Stage 7:
    - one sentence saying the server entries share chunks, or are one bundle (the within-build half of C5);
    - one watcher rule for C6: a change outside the import graph, excluding the output folder and `node_modules`, replaces the worker and sends `reload`;
    - one timeout that turns a hung `paths` or render into an error.
  - Replace C7's spike with one M2 measurement on the 200-component site: worker start, plus bundle load, plus `paths` for the viewed route.
  - If that measurement misses 300 ms, design the cache then, with C5 and C6 as written requirements.
  - Note that the hook-stability question survives only for `statosphere/register` (M8), which `SPEC.md` 23.1 requires.

### 2. 🟡 Major (Stage 5 #7 stands; the cost of keeping it has grown): `stato deploy` now needs persistent state to work as specified

- **Affected scope:** lines 461-464, 716-718, 741-742; CUJ 5 (202-208); `src/deploy/` (979-981); `test/deploy.test.ts` (1000).
- **Simplicity rationale:**
  - **C10 is right about the missing source of truth.** Line 461 says deploy reads "`stato-manifest.json` and nothing else". Line 979 says the plan is built from "the manifest and the bucket listing". The two lines disagree, and the listing is the only place a deletion list can come from.
  - **`--prune <days>` cannot be built as specified.** It removes files "unreferenced for that long" (`SPEC.md` 19.4). Nothing records when a file was last referenced.
  - **C10's fix is a new subsystem.** It needs a remote state object of previous manifests, deletion limited to keys StatoSphere wrote, partial-failure rules, concurrent-deploy rules and a prune-rollback rule. That is a deploy state machine for one vendor's CLI, with no user asking for it (lines 61-67).
  - **The Stage 5 recipe has the same deletion hazard.** `aws s3 sync --delete` also removes foreign objects under the prefix. The difference is that the author runs a documented command with known behaviour, and the hosting page can require a dedicated bucket or prefix.
- **Suggested change:**
  - Preferred: remove `stato deploy`, `--prune`, `--dry-run` and `SS2070` from 1.0. Ship the manifest and a hosting page with the ordered sync commands. This removes the need for the C10 state object.
  - Reword CUJ 5 to "the built folder works from the bucket", without the deploy command.
  - If the owner keeps deploy: ordered uploads, plus deletion of unhashed keys under a prefix the docs require to be dedicated. No state object and no `--prune`. Change line 461 to name the bucket listing.

### 3. 🟡 Major (new; absorbs Stage 5 #13): for the model cache, choose the simpler of C4's two fixes

- **Affected scope:** lines 298-307; `src/compiler/analyse/cache.ts` (846).
- **Simplicity rationale:**
  - **C4 holds.** The facts record is a hand-kept summary of what analyse reads from other modules, and it leaves out types that come from other modules' bodies.
  - **Any hand-kept list has this problem.** Each new rule that uses a type would have to extend it.
  - **C4's first fix is not really a cache key.** Hashing the batched type answers means asking for those answers first. The saving is only the analyse and emit step, at the cost of a second invalidation mechanism.
  - **C4's second fix needs no new concept.** Invalidate a module's model when its own text changes or any module in its transitive imports changes. The import graph is already available from the esbuild metafile.
  - **A one-shot build needs no cache at all.** In M0 and M1 each module is analysed once, so the defect cannot occur there.
- **Suggested change:**
  - Move the cache to M2 (Stage 5 #13).
  - Use the transitive-import rule. Treat a change to `tsconfig.json` or an ambient declaration file as "drop everything".
  - Keep the facts record as data analyse reads, not as the invalidation key.
  - Add answer comparison later, only if a measured edit to a widely imported module misses the 300 ms goal.
  - Add the fixture C4 asks for.

### 4. 🟡 Major (new): the fix for C1 should be to reopen decisions, not to write reasons afterwards

- **Affected scope:** Alternatives H, L, N, O, J (601-613, 635-644, 654-682); framing at 513-517.
- **Simplicity rationale:**
  - C1 asks the owner to state a reason for each of eight entries marked "No reason was recorded".
  - For four of the eight, a reviewer now recommends the rejected option: H (Stage 5 #3), L (Stage 5 #6), N (Stage 5 #10) and O (C3).
  - A fifth, J, says of its own choice that it "sits badly" with the audience.
  - In each of those cases the rejected option is the one with fewer parts. Writing a reason now would lock in the more complex choice at the moment the evidence points the other way.
  - `SPEC.md` section 26 already says "If 7.1 is not stable when M0 starts, the work pins the beta". Pinning (Alternative O) therefore looks consistent with `SPEC.md`. The published range matters only at first publish, which is after M3 (line 736).
- **Suggested change:**
  - Put H, L, N and O back to the owner as open decisions, with the Stage 5 and Stage 7 reasoning attached.
  - Record a reason only where the owner confirms the current choice.
  - F, G and M can take the derived reasons C1 lists.

### 5. 🟡 Major (Stage 5 #9 stands; recommendation changed): accept only the pure part of the `raw()` URL helper

- **Affected scope:** lines 117, 206-207, 413-415, 710-712, 759-760; `src/render/attributes.ts` (913); `src/index.ts` (805).
- **Simplicity rationale:**
  - **C11 shows CUJ 5 is false as written.** "Every page, link and script works from the bucket" does not hold for Markdown links under `urls: "file"` or a non-root `base`.
  - **Stage 5 said to state the limit.** That is still the minimum. But for the stated audience the limit covers most internal links, so a small fix is worth weighing.
  - **The logic already exists inside the package** (line 913). Exposing it is reuse, not new machinery.
  - **Link recording does not come for free.** It needs the render context, and Markdown is often converted inside `paths`, where no page is being rendered. A helper that also records links would need an ambient per-page context. That is new plumbing, and a step towards the HTML scanner the design avoids.
- **Suggested change:**
  - Export one pure function that maps an internal path to its final form (`base` plus the `urls` form), with no link recording. Say how it gets the config.
  - State in Non-Goals that `raw()` content gets no link check and no policy hash.
  - Reword CUJ 5 to cover links written through attributes or the helper.
  - Add the export as a row in the `SPEC.md` changes table (it extends `SPEC.md` 24 and 6.6).
  - If the owner wants no new public API in 1.0, the limit plus a docs note is acceptable. Do not build the scanner.

### 6. 🟢 Nit (new): do not cost or prepare a TypeScript 6 front end

- **Affected scope:** lines 130-133, 552-562, 665-671, 738-740.
- **Simplicity rationale:**
  - C3 offers two ways out: cost the TypeScript 6 fallback, or replace it with "wait for stable, pinned beta meanwhile". Only the second is simple.
  - C3 also asks whether analyse is isolated from TypeScript 7 node types "so a front-end swap is bounded". Building that isolation now would be an abstraction for a future that may never arrive.
- **Suggested change:**
  - Pin the exact beta and delete the TypeScript 6 fallback sentence at line 133.
  - State that analyse uses TypeScript 7 node types directly, by choice.

### 7. 🟢 Nit (new): dev server hardening is small; keep it free of new options

- **Affected scope:** lines 719-720; `src/dev/server.ts` (956).
- **Simplicity rationale:** C14's checks are standard practice and a few lines each. They do not conflict with Stage 5. The one risk is "an allow-list" turning into a config option.
- **Suggested change:**
  - When bound to loopback, accept only `localhost`, `127.0.0.1` and `[::1]` as Host.
  - With `--host`, skip the check and print a warning.
  - Send no CORS headers and confine disk paths to the project.
  - Add no new config key.

### 8. 🟢 Nit (new): the restart fix needs one retry, not a budget

- **Affected scope:** lines 277-279; `src/compiler/ts/session.ts` (832).
- **Simplicity rationale:** C13 asks for "retry once, then a diagnostic" and also "a restart budget per time window". The first already ends the loop. The second is a tuning mechanism with no evidence it is needed.
- **Suggested change:** retry once, then report an error naming the file. Leave the budget out.

### 9. 🟢 Nit (new): write the risks table after the cuts, and keep the document from growing

- **Affected scope:** lines 125-161, 394-403, 696-742; overall length (1096 lines).
- **Simplicity rationale:**
  - **The risks table (C2) is documentation, not product scope.** It is fine to add.
  - **Three of the seven risks C2 lists disappear under the Stage 5 simplifications:** the linter setup, uneven worker load, and timers piling up between recycles. A fourth, the unmeasured edit-loop costs, shrinks to one measurement.
  - **Writing the table first would record mitigations for mechanisms that should not be built.**
  - **Stages 6 and 7 together ask for a lot of new text:** a risks table, a local glossary, a hook specification, a classifier specification, a deploy mechanism and thresholds. Stage 5 #8 asked for the document to shrink.
- **Suggested change:**
  - Apply the scope and architecture decisions first.
  - Then add a short risks table and delete the duplicated statements C48 lists.
  - For vocabulary, add one pointer to the `SPEC.md` section 3 glossary.
  - Add a local line only for terms that survive the scope cut. Several of the undefined terms ("data island", "source package", "control bindings") belong to M4-M7.

### 10. 🟢 Nit (new): reuse the spike's synthetic project for the 300 ms goal

- **Affected scope:** lines 90-92, 749-750, 1089-1091; comprehension finding 6.
- **Simplicity rationale:**
  - The goal is stated for 200 components and 500 pages, but the plan measures on the example site of about ten pages.
  - Building a new generator is extra work.
  - The spike already used a synthetic project of 200 components (`SPEC.md` 28.2), and its scripts are not checked in (Stage 5 #15).
- **Suggested change:** check the spike generator in and use it as the site for the edit-loop and full-build measurements. This closes Stage 5 #15, C28 and comprehension finding 6 with one artefact.

### 11. 🟢 Nit (new): do not add a polling watcher

- **Affected scope:** line 457; `src/dev/watch.ts` (957).
- **Simplicity rationale:** C29 offers "a polling fallback or a documented limit". Polling is a second watcher implementation. The plan already has change batching.
- **Suggested change:** document the limit for network and virtual file systems. State that events are batched and de-duplicated.

### 12. 🔴 Blocker (Stage 5 #1, carried, not restated): the 1.0 scope

- **Affected scope:** lines 20-21, 61-67, 134-138, 497-509.
- **New at this stage:** of the twelve design-level Major findings in Stage 7 (C3 to C14), only three (C3, C13, C14) are standalone corrections to parts that stay in an M0-M3 scope. The other nine fall away or shrink:
  - C5 to C9 are removed or shrunk by Stage 5 #3 to #6.
  - C10 is removed by Stage 5 #7, or deferred with M7.
  - C4 is deferred to M2 and simplified (finding 3).
  - The `urls: "file"` half of C11 belongs to M7.
  - C12 is the same request as Stage 5 #1 and #2.
- **Suggested change:** as Stage 5 #1, with the thresholds C12 asks for: what result at M1 means pass, adjust the ceiling, or stop.

## What holds

- The compiler split (session, analyse, one model, two emitters) and the server-then-client build order.
- The request boundary between the build and the code that runs the server bundle. Every simplification above keeps it.
- Source splicing, `node:test`, `node:fs` watching and Server-Sent Events.
- The document states where its evidence is weak, which is what made the Stage 7 findings checkable.

## Recommended order of work for the next edit

1. Owner decides Stage 5 #1 (scope) and the reopened Alternatives H, L, N, O and P.
2. Apply the resulting cuts to the Technical Plan.
3. Only then write the surviving Stage 7 items: the watcher rule, the shared-chunks sentence, the timeout, the cache rule, the retry limit, the Host check, the pinned beta and the risks table.
4. Apply the Stage 6 wording fixes last, to the text that remains.
