---
name: add-diagnostic
description: Builds or changes one StatoSphere diagnostic (an SS code) the house way, end to end - check its row in SPEC.md section 20, write the trigger and near-miss fixtures first, add its one file under src/compiler/diagnostics/, wire the check in the stage that owns the rule, and prove the message reads like the SPEC's example. Use it WHENEVER a task implements a rule the compiler, the build or the dev checks must refuse or warn about ("report SS1102", "refuse state mutated in place", "add the duplicate-route error"), changes a diagnostic's message or fix text, or when a new refusal is found to be needed while building a feature.
---

# Add a diagnostic (the recipe)

A diagnostic is how the compiler refuses what it cannot compile well (SPEC
section 1, principle 6), and its message is part of the product. In this
repository a diagnostic exists only when all four parts exist: its row in SPEC
section 20, its file, its check, and its two fixtures. This skill runs inside
`/implement-task`: that skill owns the milestone file, the branch, the reviews
and the PR; this one owns the diagnostic.

Read first, every time:

- `.claude/CLAUDE.md`, sections 0 and 2.
- `SPEC.md` section 20, and the feature section that states the rule.
- `docs/designs/statosphere-1.0.md`, "Target Files to Create/Modify", section 7
  (which milestone creates which code) and the analyse stage that owns the rule.
- `docs/code-notes.md`, the diagnostics bullets.

## 1. Find the code

- The code and its one-line meaning come from the table of SPEC section 20, and
  the milestone from the design's table. A code builds in the milestone that
  builds its feature.
- **A rule with no row in section 20 has no code.** Do not pick the next free
  number. Stop and ask the owner; the row lands in `SPEC.md` first, in the range
  that fits: `1xxx` compile errors, `2xxx` build errors found while rendering,
  `3xxx` warnings, `4xxx` dev run-time checks.
- Codes are stable. Never renumber one, never reuse a retired one, never change
  what an existing code means.

## 2. Write the fixtures first (red)

`fixtures/diagnostics/ss<code>/`, in the shape the design gives for the code
(target files, section 15):

- **Single file** (the compile-time codes): `trigger.tsx` and `near-miss.tsx`.
- **Project** (codes that need several files or config, such as `SS2001` or
  `SS2060`): `trigger/` and `near-miss/`, each a small site with its own
  `stato.config.ts`.
- **Browser** (`SS4001` to `SS4006`): `trigger.tsx` and `near-miss.tsx`, run by
  `test/browser/dev-checks.spec.ts` against `stato dev`.

Whatever the shape:

- The trigger is the smallest source that must produce exactly this code, and
  only this code.
- The near miss is the nearest legal source, one edit away from the trigger,
  that must produce nothing. It is what proves where the boundary is, so write
  it against the rule's wording in the SPEC, not against the implementation.

`test/diagnostics.test.ts` runs every folder; run it
and watch the new one fail because the code is not reported yet.

## 3. Add the diagnostic's file

`src/compiler/diagnostics/ss<code>.ts` holds that code's message, its fix text
and its docs link, and nothing else. Register it in
`src/compiler/diagnostics/index.ts`. Copy the shape of the nearest existing
code.

The message follows the example in SPEC section 20:

- one line that says what is wrong in the author's terms, not the compiler's;
- the location with a code frame under the exact source range;
- why it is refused: what would have happened in the browser;
- `Fix:` with code the author can paste, built from their own identifiers.

No emoji, no exclamation marks, British spelling.

## 4. Wire the check where the rule lives

Each code is detected in exactly one file: the one the design's "Detected in"
table names for it (target files, section 7). Put the check there and nowhere
else; a row marked "to confirm" is settled with the owner before the code is
written. By range:

| Code range | Checked in | Notes |
| ---------- | ---------- | ----- |
| `SS1xxx` | the analyse stage that owns the feature (`src/compiler/analyse/*.ts`), with the exceptions the table lists | `SS1120` and `SS1320` are reported at build render, because they depend on what a component outputs |
| `SS2xxx` | the build step that finds it (`src/router/`, `src/build/`, `src/render/serialize.ts`, `src/deploy/plan.ts`) | Found while rendering or finishing a page |
| `SS3xxx` | the stage or build step that measures it | A warning never fails the build |
| `SS4xxx` | `src/dev/browser/checks.ts`, called by emitted code in dev only | Nothing of it reaches a build |

- A rule that needs a type asks for it through `src/compiler/ts/queries.ts`, in
  the module's one batched request. When the type is `any`, `unknown` or an
  error type, refuse with this rule's code; never guess.
- Report the narrowest source range that is wrong, so the code frame points at
  it.
- A check that would need a second pass over the module, or a fact about another
  module that the facts record does not hold, is a design question: stop and
  raise it.

## 5. Prove it

```sh
npm test
```

Then `npm run verify`, as `/implement-task` requires. Read the formatted message
once in a terminal, as an author would meet it, before calling it done.

## 6. Close the loop

- Every code has a page at `https://www.statosphere.dev/diagnostics/ss<code>`,
  made in litetile from the template "Error code page". Update it when a message
  or a fix changes, and make one for a new code: a release stops without it.
- A changed meaning, a new code or a retired one changes SPEC section 20 in the
  same PR, and the owner decided it.
- A gotcha met while writing the check (a syntax form that looks like the rule
  and is not) goes in `docs/code-notes.md` and becomes a second near miss.

## When the recipe needed a hand fix

Fix this skill in the same PR, and say what broke in the PR body. A diagnostic
that needed a step this file does not name means this file is incomplete.
