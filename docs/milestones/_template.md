# Milestone MN: name

- **Written against:** `<commit sha>` on `master`
- **Approved by the owner:** `<date>`, or "not yet". Work does not start before this line is filled.
- **Readiness review:** `<date>`, `<reviewer>`, findings resolved

A milestone file never introduces a decision. A question that `SPEC.md` does not answer stops the milestone and goes to the owner, and the answer lands first in `SPEC.md` (section 28.2 and the section it changes) for behaviour, or in `docs/designs/statosphere-1.0.md` for structure.

## Objective

One paragraph: what this milestone delivers, in the words of its row in `SPEC.md` section 26 and its row in the design doc, "How the plan maps to the milestones".

## Scope

- In: each piece of work, one line each, with the SPEC section that specifies it.
- Out: what a reader might expect here that belongs to another milestone, with that milestone's number.

## Open questions this milestone meets

Each entry of `SPEC.md` section 28.1 this milestone runs into, with the owner's answer or "not needed here, because".

## Target files

The files this milestone creates or extends, taken from the **M** column of the design doc, "Target Files to Create/Modify". A file the design does not list is added to the design doc in the same PR.

| Path | Create, modify or delete | Why |
| ---- | ------------------------ | --- |

## Diagnostics and fixtures

The `SS` codes this milestone builds (design doc, target files section 7) and the fixture folders it adds (section 15).

| Code or fixture folder | SPEC section | Notes |
| ---------------------- | ------------ | ----- |

## Tasks

Numbered, in order, each with its test written first.

## Gate

The exit test of this milestone's row in `SPEC.md` section 26, broken into checks, plus the byte ceilings of section 25.1 and the speed targets of 25.3 it must meet. Each line has an expected value and a blank for the observed one.

| Check | Expected | Observed |
| ----- | -------- | -------- |
| `npm run bench`, on an idle machine: cold start, edits and full build of the bench site | the targets of `SPEC.md` 25.3 | |

## Walked

Filled when the gate is walked, then the file is frozen.

| Date | Commit | Walked by | Notes |
| ---- | ------ | --------- | ----- |
