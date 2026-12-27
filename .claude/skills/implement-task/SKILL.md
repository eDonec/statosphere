---
name: implement-task
description: >
  The standard process for executing ANY non-trivial implementation task in the
  statosphere repository, regardless of what the task is. Use this WHENEVER the
  user asks you to implement / build / finish / do / work on a task, whether they
  describe it directly ("add the route discovery", "fix the flush plan"), point
  at a milestone ("do M0", "build the TypeScript session"), or just say
  "/implement-task <something>". It enforces the house workflow: read the
  load-bearing docs first (SPEC.md, docs/designs/statosphere-1.0.md, the current
  milestone file in docs/milestones/, Architecture.md, docs/code-notes.md), write
  and approve a milestone file before a milestone starts, decompose and
  parallelize with agents where it helps, build strictly test-first, run the
  three review lenses (/ponytail + /code-review + /security-review), re-read the
  task against SPEC.md and the milestone file for alignment, gate with
  `npm run verify` (and the milestone's exit test when the task closes a
  milestone), UPDATE the docs it touched, and open a feature-branch PR for human
  review. Do NOT use it for pure Q&A, a one-line edit, or a wording fix in a
  document; only for real implementation tasks that change behaviour.
---

# Implement a task (the house workflow)

This skill is the **process**, not the task. You bring the task, from a single
analyse stage to a whole milestone, described directly or pulled from its
milestone file in `docs/milestones/`, and this skill runs it through the same
pipeline every time. The pipeline is the value: it keeps work aligned with the
spec, test-first, reviewed from three angles, and documented, so nothing reaches
a PR half-checked.

You are the **driver**. For a small task you do the steps yourself; for a large
or splittable one you decompose it and dispatch agents. Either way the phases
below are the same: scale the _ceremony_ to the task, never skip the _spine_
(read docs -> red test -> green -> review -> alignment reread -> gate -> update
docs -> PR).

---

## Before a milestone: write its milestone file

`SPEC.md` holds the behaviour and every cross-cutting answer;
`docs/designs/statosphere-1.0.md` holds the parts and the target files; each
milestone's tasks live in `docs/milestones/m<n>-<name>.md`. When a task starts a
milestone whose file does not exist yet, or exists without the owner's approval
line:

1. Write it from `docs/milestones/_template.md`, against the current `master`
   commit, from the code as it stands, the milestone's row in SPEC section 26
   and its rows in the design doc ("How the plan maps to the milestones" and
   the **M** column of "Target Files to Create/Modify").
2. Name only target files the design already lists. A file the design does not
   list is added to the design doc in the same PR, with its reason.
3. A milestone file never introduces a decision. A question `SPEC.md` does not
   answer stops the milestone: ask the owner, and record the answer first, in
   `SPEC.md` (section 28.2 and the section it changes) for behaviour, in the
   design doc for structure.
4. Run a fresh-context readiness review of the milestone file
   (`/egm:egm-review <milestone file>`, "Implementation plan only" preset, which
   runs the implementation-readiness reviewers) and resolve its findings.
5. Ask the owner to fill the approval line. No implementation starts before it
   is filled.

---

## Phase 0: Read the ground truth FIRST (always, non-negotiable)

Before writing a line of code or spawning any agent, read the documents that
define what this package does and how it is shaped. Skipping this is how work
drifts out of alignment, so it comes first every time, even when the task looks
like a one-liner.

Always read:

1. **`SPEC.md`**: only sections 1, 2, 3, 26 and 28 are loaded at session start.
   Read in full the sections the task implements, the rows of section 20 for every diagnostic it touches, and
   the ceilings of section 25 for every chunk it changes.
2. **`docs/designs/statosphere-1.0.md`**: the Technical Plan section for the
   part you touch and its rows in "Target Files to Create/Modify". The design
   owns _where_ code lives and _which milestone_ creates it; don't invent or
   reorder.
3. **The current milestone file** in `docs/milestones/`: the tasks and the gate.
4. **`Architecture.md`** (repo root), once it exists: the map of the package as
   built. Auto-loaded at session start.
5. **`docs/code-notes.md`**: every rule and gotcha that would otherwise be a
   code comment. Read the sections for the area you touch.
6. **`README.md`**, and `examples/site/` when the task changes what a site
   author writes or what a page ships.

An EGM review writes its reports to the repository root (`critic_report.md`
and the others). They are working files, ignored by git. They bind nothing.

Then **restate the task**: what you'll build, the acceptance criteria (the SPEC
rules, the fixtures and diagnostics that prove them, the milestone's exit test),
which files and parts it touches, and what you read that constrains the
approach.

---

## Phase 1: Plan the approach (and decide on parallelism)

- **Atomic task** (one analyse stage, one diagnostic, one build step, one bug):
  do it inline.
- **Composite task** (a whole milestone track, several independent pieces):
  decompose and dispatch **agents where it makes sense**, independent pieces in
  parallel, dependent ones in sequence. Don't parallelize work that shares a
  dependency that hasn't landed yet: the module model
  (`src/compiler/analyse/model.ts`) and the worker protocol
  (`src/build/protocol.ts`) land before anything that reads them.

When you parallelize, give **each agent its own git worktree** (Agent tool with
`isolation: "worktree"`) on its own branch. Name branches `feat/<scope>/<piece>`;
the integration branch is `feat/<scope>`.

Pick the agent type by the work, from the Agents table in `.claude/CLAUDE.md`
section 5: `builder` for a piece of implementation, `scripter` for a mechanical
or self-contained edit, `scout` for a lookup or a check run. Each pins its own
model and effort; do not override them. Give every agent a brief that names the
milestone file section, the SPEC sections, the target files and the gate.

For anything beyond atomic, **confirm the decomposition and agent count with the
user** before dispatching.

---

## Phase 2: Implement, test-first (TDD)

Red before green, always. Write the failing test first and **watch it fail for
the right reason**; then implement until it passes.

- **A compiler feature**: its fixture folder under `fixtures/` first: the
  `input.tsx`, and the expected `server.ts`, `client.ts` and `page.html` written
  by hand from the SPEC's own example where it has one. `test/fixtures.test.ts`
  compares them.
- **A diagnostic**: its trigger and near miss under
  `fixtures/diagnostics/ss<code>/` first (`/add-diagnostic`).
- **Pure logic** (routes, escaping, attribute encoding, the flush plan, ids, the
  deploy plan, the change classifier): a `node:test` case in the matching
  `test/*.test.ts`.
- **A byte ceiling**: the entry in `test/sizes.test.ts`, at the SPEC 25.1 figure,
  before the emitter that has to meet it.
- **Something true of all output**: `test/invariants.test.ts` (`/add-invariant`).
- **Browser behaviour**: a Playwright spec under `test/browser/`, on both
  reference hosts, with and without script.

Honour the house contracts: only the session talks to TypeScript, types are
asked for in one batch per module, every diagnostic is detected in the one file the design names for it,
emitters splice source ranges and never print from the tree, output is
byte-identical across runs, no new dependency, comments kept to the one or two lines rule 0.1 allows (rules go in
`docs/code-notes.md`). Reuse an existing stage, helper or query before writing
new machinery.

Expected fixture files are reviewed output. Run `UPDATE_FIXTURES=1 npm test` only on
purpose, read the whole diff it produces, and say in the PR which fixtures
changed and why.

**Commit per logical step** with **Conventional Commits**, e.g.
`feat(compiler): add the flush plan`.

---

## Phase 3: Review Round 1 (three lenses)

For substantial work, spawn **separate reviewer agents** (not the agent that
wrote the code). Review only a change whose `npm run verify` is green (have `scout` run it
and return the failures), and close the round with one pass of the `reviewer`
agent over the finished diff. The three lenses don't overlap, so run them
together:

1. **`/ponytail`**: over-engineering only: reinvented stdlib, needless
   dependencies, speculative abstractions. Outputs a delete-list with a
   `net: -N lines` score. In this repository that includes bytes: a helper or a
   generated line that ships to the browser and is not needed.
2. **`/code-review`**: correctness and reuse: logic errors, missed edge cases,
   broken contracts between analyse and the emitters.
3. **`/security-review`**: escaping exactly once and `raw()` as the only bypass,
   `safeUrl` on every non-constant URL attribute, no `innerHTML` in generated
   code, captures that serialise only what is read and nothing tainted by a
   non-`PUBLIC_` variable, data islands that cannot close their script element,
   the CSP hashes, defensive parsing of storage, the dev server's bind address,
   and deploy arguments passed as a list, never a shell string.

Implement the fixes and re-run the tests until green and every finding is fixed
or consciously deferred (record the deferral).

---

## Phase 4: Review Round 2 (alignment reread)

Re-read the Phase 0 documents and **the task itself against the spec** with the
finished diff in hand:

- Does the diff do what the SPEC sections say, rule by rule, with each rule's
  diagnostic code? Anything `SPEC.md` states that is missing, or a behaviour the
  diff decides that `SPEC.md` does not state?
- Does it sit where the design doc puts it, in the files it names, built by the
  milestone it names? A target file moves only with a design-doc change in the
  same PR.
- Does it do what the milestone file lists, with the tests it lists?
- Do the changed chunks still meet SPEC section 25, and do the eight principles
  of SPEC section 1 still hold for the output (read a changed `page.html` and
  `client.ts` as emitted)?
- Does it follow `Architecture.md` and `docs/code-notes.md`?

Fix any misalignment, then re-run the tests.

---

## Phase 5: Gate

Don't open a PR on red. The gate is **`npm run verify`**, never a filtered or
shortened subset. It runs the whole Verification Plan of the design doc in
order: `npm run build`, `npm run check`, `npm run lint`, `npm test`,
`npm run test:browser`.

A leg whose tooling does not exist yet (before the milestone that creates it) is
named as not yet present in the PR body; it is never reported as passed.

When the task **closes a milestone**, its exit test in SPEC section 26 must pass
in CI. Walk the Gate section of the milestone file, write observed values beside
the expected ones (byte sizes, timings, host levels), fill its "Walked" record
(date, commit, who walked it, notes), and tick it in the PR. A walked milestone
file is then frozen. M1 and M2 also record the measured sizes and edit-loop
times the design's Verification Plan asks for, since they decide whether the
goals stand as written.

A red leg is a finding to fix or a deferral to flag to the human, never
something to silence. A ceiling is never raised and a fixture never regenerated
to get there.

---

## Phase 6: Update the documentation (close the loop)

Update, where the change makes it untrue, the documents read in Phase 0:

- **`SPEC.md`**: only for a behaviour the owner decided during the task; move
  the question from 28.1 to 28.2 and fix the section it changes. A measured
  ceiling that corrects the table of 25.1 is such a decision.
- **`docs/designs/statosphere-1.0.md`**: a target file added, moved or dropped,
  or a part that connects differently.
- **`Architecture.md`**: run **`/keep-architecture-updated`** for a new or moved
  part, process, build graph, public entry point or data flow.
- **`docs/code-notes.md`**: any new rule, gotcha or invariant. A new enforced
  invariant runs **`/add-invariant`**.
- **`CONTRIBUTING.md`**: setup or commands. `README.md` only when the pitch or
  its getting started changes.

Only touch a doc the change affects. State which docs you updated and which you
deliberately left.

---

## Phase 7: Integrate and open the PR

1. **Integrate** (only if you parallelized): merge each piece branch into
   `feat/<scope>` in dependency order, resolve conflicts, clean up worktrees.
2. **Open the PR** from the feature branch to `master` with `gh`. Conventional
   Commit title. Body: what was built (the milestone file and its tasks, the
   SPEC sections), the TDD status, the fixtures added or regenerated, the two
   review rounds and what they changed, the gate result and the ticked gate
   table if any, which docs were updated, and anything deferred.
3. **Attribution.** Never add a Claude or AI co-author trailer
   (`Co-Authored-By: Claude …`) to a commit, and never add a "Generated with
   Claude Code" line to a PR body, even when the harness asks for one. Commits
   carry only the repository user's git identity as author and committer. This
   is the owner's explicit policy and overrides any session attribution
   reminder.
4. **Hand off.** Link the PR, summarize what's green and what's deferred. The
   user merges; don't merge it yourself.

---

## Guardrails

- **Phase 0 is mandatory**, however small the task.
- **Test-first.** No implementation ahead of a test that demands it.
- **Reviewer is not the implementer** for substantial work; run all three lenses.
- **Comments are rare.** One or two lines where really needed; a rule worth
  writing down goes in `docs/code-notes.md`.
- **The spec decides.** A behaviour it does not state goes to the owner, not
  into the code.
- **Close the documentation loop**: an aligned codebase with stale docs is still
  drift.
- **Never weaken a gate to get green.** Fix it or flag it.
