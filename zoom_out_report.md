# Zoom Out Report: Stage 5 (Initial Zoom Out)

- **Target:** `docs/designs/statosphere-1.0.md` (lines 1-1096, full file)
- **Reviewer:** `egm-zoom-out`, fresh context, no conversation history
- **Standard:** `zoom-out-standard.md`
- **Also read:** `SPEC.md` (linked from the design). `design_draft.md` was not read because the design does not reference it.

## Verdict

The design does not yet pass the Zoom-Out Standard. It fails section 2 (Simplicity) and partly fails section 3 (Anti-Weeds). Sections 0 (context) and 4 (reuse) pass, with small notes.

| Severity | Count |
| --- | --- |
| 🔴 Blocker | 1 |
| 🟡 Major | 8 |
| 🟢 Nit | 6 |

The repository holds only `SPEC.md`, `LICENSE`, `design_draft.md` and the design document. There is no source code to reuse, so the reuse findings concern Node built-ins and existing tools. The standard asks for alignment with `README.md` or `context.md`; neither exists, so alignment was checked against `SPEC.md`.

## Findings

### 1. 🔴 Blocker: the 1.0 scope is far larger than the evidence supports

- **Affected scope:** Overview lines 20-21; The Problem lines 61-67; Open Questions lines 134-138; milestone map lines 497-509.
- **Rationale:**
  - The evidence is one earlier project by the same author, no users, and no measurements (lines 61-67).
  - The Non-Goals exclude that one project as a consumer (lines 121-123).
  - The core bet, that compiled output meets the byte ceilings, is unmeasured until Milestone 1 (lines 134-136).
  - Against that, the design commits to 38 person-weeks and a wide surface: stores with persistence, versions, migration and `reflect`; live context; `$resource`; five load strategies; a deploy command; a policy tag with hashing; two script modes; two entry modes; two CSS modes; two URL modes; source packages; `--emit headers,redirects`; `stato explain`; a `?explain` overlay.
  - Each either/or config option is a second code path and doubles part of the test matrix.
  - `SPEC.md` section 26 says M0 to M3 (about 18 weeks) is "the first version worth showing". That subset already fills the gap the problem statement describes.
- **Suggested change:**
  - Scope this design to M0 through M3.
  - List M4 through M8 as planned follow-ups, each with its own short design once M1 and M3 have produced measurements.
  - Or, if the owner wants the full surface, record that as a decision with the trade-off, as the Alternatives section already does elsewhere.
  - Add a go/no-go gate after M1 stating what is cut if the ceilings are missed.

### 2. 🟡 Major: no real site validates the result

- **Affected scope:** Goals lines 73-101; Non-Goals lines 121-123; Verification Plan lines 1084-1091.
- **Rationale:** Every goal is tested on reference components the author writes to fit the compiler. The only real evidence, the seven hand-written behaviour files, is not used as a test. The one exception is "one ported hand-written behaviour" in the M3 exit test in `SPEC.md`. A design can pass all its own tests and still not solve the problem that motivated it.
- **Suggested change:** Add a validation step at M1 or M3: rewrite two or three of the real widgets from the motivating project as StatoSphere components, then compare size and source against the hand-written originals. No code needs to be shared with that project.

### 3. 🟡 Major: M0 builds dev-server machinery before the core bet is tested

- **Affected scope:** "Rendering in worker threads" lines 351-403; milestone map line 501; `src/build/` table lines 932-938.
- **Rationale:**
  - M0 includes the render pool, the worker protocol, the in-memory loader hook, the versioned bundle store and the in-worker `paths` store.
  - The stated reasons for workers (Alternative H, lines 605-607) apply only to a long-running dev server: Node cannot unload modules, and a hang blocks the server.
  - `stato build` is a one-shot process that exits, so neither reason applies in M0 or M1.
  - The compiler question that decides whether the project continues (M1) therefore waits behind about four weeks of infrastructure it does not need.
- **Suggested change:**
  - In M0 and M1, import the server bundle directly into the build process (Alternative H).
  - Introduce the worker in M2 with the dev server.
  - Keep the request shape (`paths`, `render`, `renderFile`, usage record) as the boundary so the move is mechanical.

### 4. 🟡 Major: the multi-worker render pool is a premature optimisation

- **Affected scope:** lines 373-378; `render-pool.ts` line 937.
- **Rationale:**
  - `SPEC.md` 25.3 targets under 5 ms per page and under 20 s for a 500-page build.
  - 500 pages at 5 ms is 2.5 s on one thread, so no bottleneck is shown.
  - The pool brings route-to-worker affinity, uneven work the document already admits (lines 375-376), and a need to prove output does not depend on the worker.
- **Suggested change:** Use one render thread for 1.0. Add parallel rendering only when a measured build misses the 20 s target.

### 5. 🟡 Major: the long-lived dev worker trades a known correctness defect for an unmeasured speed gain

- **Affected scope:** lines 380-403; Open Questions lines 139-143; Alternative P lines 625-633; `paths-store.ts` line 938.
- **Rationale:**
  - The chosen design needs stacked bundle versions, a `paths` cache keyed by a metafile hash, and recycle thresholds (50 rebuilds or 512 MB).
  - It leaks timers and handles between recycles.
  - It shows stale content when a file read by `paths` changes. The document says "content sites hit this constantly", and content sites are the stated audience.
  - The rejected simpler option, a new worker per rebuild, has none of these problems. Its only cost is that `paths` reruns for the viewed route on a server edit.
  - That cost is rejected on the 300 ms goal, but lines 726-729 say only one of the three edit-loop costs has been measured.
- **Suggested change:**
  - Start M2 with a fresh worker per rebuild, rerunning `paths` only for the requested route.
  - Measure on the example site.
  - Add the cache and recycling only if a real `paths` function breaks the target, and at that point design content-file tracking with it.
  - This removes one open question and one `SPEC.md` change (the 18.1 row).

### 6. 🟡 Major: a custom in-memory module loader where a temp folder would do

- **Affected scope:** lines 345-349; Alternative L lines 635-644; `loader-hook.ts` line 933.
- **Rationale:**
  - The hook must reproduce Node's resolution of external packages. That is a bespoke copy of a platform behaviour and a likely source of subtle bugs.
  - The rejected alternative uses plain Node loading and gives real file paths in stack traces.
  - Its listed costs, a disk write per edit and folder clean-up, are not measured.
  - The document says "No reason was recorded" for the choice.
- **Suggested change:** Write the server bundle to a cache folder under `node_modules/.cache` or the OS temp folder. Revisit only if measured write time threatens the 300 ms goal. If the owner keeps the hook, record the reason.

### 7. 🟡 Major: `stato deploy` is a feature the AWS CLI already provides

- **Affected scope:** lines 461-464; `src/deploy/` lines 979-981; CUJ 5 lines 202-208; `deploy.test.ts` line 1000.
- **Rationale:**
  - The command wraps the AWS CLI to do ordered uploads, deletions, pruning, dry runs and the `SS2070` refusal.
  - The same ordering comes from two documented `aws s3 sync` calls: `_stato/` first with the immutable cache header, then the rest with `--delete` excluding `_stato/`.
  - The manifest already lets "any tool deploy it correctly" (`SPEC.md` 19.3).
  - No user has asked for this, and it serves one vendor's CLI.
- **Suggested change:** Ship the manifest and a hosting page with the two commands for 1.0. Move `stato deploy`, `--prune`, `--dry-run` and `SS2070` to a later release.

### 8. 🟡 Major: the file-level plan covers milestones that may never be built as written

- **Affected scope:** Detailed Implementation Plan lines 766-1070. In particular: the M3-M8 rows; one file per diagnostic code, lines 891-906; fixture folder names, lines 1012-1021; example site files, lines 1025-1056; M8 docs files, lines 1060-1070.
- **Rationale:**
  - The plan names roughly 200 files across nine milestones.
  - The document says the design is revisited after M1 and that the estimate has "no allowance" for that (lines 137-138).
  - File names for stores, deploy and tutorial docs are detail that will be stale before it is used, and they bury the architecture a reader needs.
- **Suggested change:** Keep file-level tables for M0 and M1 only. For later milestones list folders and responsibilities, which the Technical Plan already does. Replace the diagnostics-file table with the rule "one file per code, created with its feature".

### 9. 🟡 Major: the "no HTML parser" choice leaves the main content path unchecked

- **Affected scope:** lines 405-418; `raw()` lines 710-712; Alternative J lines 673-682; Future Improvements lines 759-760.
- **Rationale:**
  - Content and documentation sites are the stated audience, and their Markdown enters through `raw()`.
  - Links inside `raw()` content are not checked. Because `base` and the `.html` rewrite are applied by the attribute helper during render (lines 413-415), they are not applied to `raw()` content either.
  - A Markdown link in a `urls: "file"` site would therefore break on exactly the level-0 host that the "works on a file server" goal targets.
  - The document admits this "sits badly" (lines 680-682) but leaves it as a future improvement that "needs the HTML parser the build currently avoids".
- **Suggested change:**
  - Do not build the scanner now.
  - State the limit plainly in Non-Goals: `raw()` content gets no link check, no `base` and no `.html` rewrite.
  - Move it into the first group of Open Questions, the ones that can change the plan.
  - Keep link recording behind one function over the usage record so a later scanner can feed the same check.
  - Add one Markdown-derived page to the reference site so the limit is visible in tests.

### 10. 🟢 Nit: ESLint, typescript-eslint and a second TypeScript copy for one rule over five files

- **Affected scope:** lines 144-146, 490, 654-663, 777-780, 793-794, 999.
- **Rationale:**
  - The rule guards five small files in `src/client/`.
  - To get it, the plan adds three development packages and a TypeScript 6 copy beside TypeScript 7.
  - It breaks `SPEC.md` section 24 ("nothing more") and carries its own open question about whether the setup works.
  - Alternative N notes a test would add no dependency. The only stated loss is editor feedback, for one author on five files.
  - The repository already has a TypeScript session that can walk those files.
- **Suggested change:** Enforce the rule with a `node:test` that walks the five files through the existing TypeScript session. Drop the lint toolchain, the `SPEC.md` change row and the open question.

### 11. 🟢 Nit: hand-written flag parser

- **Affected scope:** `src/cli/args.ts` line 816.
- **Rationale:** The plan parses flags "with no library". Node 22, the minimum version, ships `util.parseArgs`.
- **Suggested change:** Say the parser uses `node:util` `parseArgs`.

### 12. 🟢 Nit: preview host levels arrive too early

- **Affected scope:** lines 820 and 955.
- **Rationale:** M0 builds a file server emulating host levels 0, 1 and 2. Level 2 (headers, redirects, custom 404) depends on the manifest, which is M7. The M0 exit test uses the two external reference hosts.
- **Suggested change:** Build a level 0/1 preview when the M2 parity test needs it, and level 2 with the manifest in M7.

### 13. 🟢 Nit: the model cache is built a milestone before anything needs it

- **Affected scope:** `src/compiler/analyse/cache.ts` line 846; lines 306-307.
- **Rationale:** A one-shot build analyses each module once. The cache and its facts-based invalidation matter only for incremental rebuilds in M2.
- **Suggested change:** Keep the facts record in M1, since it is needed for correctness. Move the cache to M2.

### 14. 🟢 Nit: the SPEC.md change table is incomplete

- **Affected scope:** lines 484-491 and 781-782.
- **Rationale:** Two differences are not in the table of changes:
  - `SPEC.md` 18.1 says "two esbuild contexts"; the plan has three.
  - `SPEC.md` section 24 says `jsx.d.ts` is generated "from web platform data"; the plan generates it from TypeScript's DOM library and lists that under choices `SPEC.md` "leaves open".
- **Suggested change:** Add both rows, or reword line 772.

### 15. 🟢 Nit: the spike is not reproducible

- **Affected scope:** Additional Resources lines 749-750; Alternative C lines 546-550.
- **Rationale:** The spike is the only evidence for rejecting a separate parser and for the 300 ms goal, and its scripts are not in the repository.
- **Suggested change:** Check the spike scripts in under `scripts/` or a `spikes/` folder.

## What already meets the standard

- The Overview, The Problem, Goals and Non-Goals say what is being built and why. The document states where its evidence is weak (lines 61-67) and which targets are unmeasured (lines 134-138).
- The Alternatives section records each trade-off and says where no reason was given.
- Running the client build after the server build (Alternative M) removes a second import-graph walk.
- `node:test`, `node:fs` watching, Server-Sent Events and source splicing all avoid new dependencies.
- The compiler split into session, analyse and two emitters reading one model is a clear boundary and is not over-abstracted.
