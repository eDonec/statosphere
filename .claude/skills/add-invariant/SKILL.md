---
name: add-invariant
description: Adds or changes an invariant of the statosphere repository the only way that sticks — a docs/code-notes.md bullet, a mechanical enforcement (lint rule, test over all build output, byte ceiling, fixture, config validation), and a guard test proving the enforcement fires. Use it WHENEVER a task introduces a rule that must always hold for the framework's own code or for everything it emits ("no chunk contains innerHTML", "src/client has no top-level side effects", "only the session imports typescript", "a static page has no script"), changes an existing one, adds a sanctioned exception, or when the check-code-notes Stop hook fires after editing eslint.config.js, eslint-rules/**, test/invariants.test.ts, test/sizes.test.ts or test/lint-rule.test.ts. A rule on what a site author may write is a diagnostic instead and goes through /add-diagnostic.
---

# Add an invariant

An invariant is a rule that must hold everywhere, every time. In this repository
an invariant exists only when all three parts exist:

1. **The note**: a bullet in `docs/code-notes.md`, because source files carry
   almost no comments. It states the rule, why it exists, and its sanctioned exceptions.
2. **The enforcement**: something mechanical that fails CI when the rule breaks.
3. **The guard test**: a test proving the enforcement fires on a violation and
   stays quiet on every sanctioned exception.

A rule with no enforcement is a wish; an enforcement with no guard test can rot
into a no-op without anyone noticing; a rule with no note is a mystery to the
next reader. The invariants the spec already names are in SPEC sections 21
(security), 23.2 (framework tests), 24 (repository rules) and 25.1 (ceilings):
read them first, and extend an existing enforcement before creating a new one.

## 1. State the rule

Write it as one sentence a reviewer can check, plus:

- **Scope**: which folders, file kinds or which emitted files.
- **Sanctioned exceptions**: exact paths or forms, each with its reason.
- **Why**: the failure it prevents (bytes shipped to every page, broken tree
  shaking, an injection, non-reproducible output, drift between dev and build).

First decide which kind of rule it is:

- A rule on **what a site author writes** is a diagnostic: `/add-diagnostic`.
- A rule on **the framework's own source** or on **everything it emits** is an
  invariant: continue here.

If the rule changes or contradicts `SPEC.md` or the design doc, stop and raise
it with the user: they are binding, and a change to either is the owner's.

## 2. Pick the enforcement (cheapest that catches it)

| The rule is about | Enforce with | Lives in |
| ----------------- | ------------ | -------- |
| Syntax or imports in the framework's source | Biome: the built-in restricted-imports rule, or a GritQL plugin | `biome.json`, `lint-rules/*.grit` |
| Side effects or module state in the browser helpers | the custom rule | `lint-rules/no-client-side-effects.grit` |
| Something true of every built page or chunk | a case over the whole output of the example site | `test/invariants.test.ts` |
| Bytes of a chunk, a helper or a page entry | a ceiling at the SPEC 25.1 figure | `test/sizes.test.ts` |
| The exact output of one compiler feature | a fixture folder | `fixtures/<feature>/`, compared by `test/fixtures.test.ts` |
| The shape of `stato.config.ts` | a rejection with a message naming the option | `src/config/validate.ts` and its test |
| Dev and build behaving the same | the parity test | `test/dev.test.ts` |
| Behaviour in a real browser, on a real host | a Playwright spec | `test/browser/` |

A Biome `overrides` block replaces a rule's options for the files it matches
rather than merging them: when it re-declares a rule for a folder, carry every
other option over. A regular expression in a GritQL plugin must use
non-capturing groups.

The linter is Biome and nothing else; a rule that would need another package
is a new dependency, which is an owner decision.

## 3. Write the guard test first (red)

- **Lint rule**: add violating snippets (must error) and sanctioned snippets
  (must pass) to `test/lint-rule.test.ts`, which lints them programmatically
  with the real config and a file path inside the scope. Include one snippet per
  sanctioned exception and one just outside it.
- **Output invariant**: a case in `test/invariants.test.ts` fed a deliberately
  bad output (a chunk with `innerHTML`, a static page with a `<script>`), proving
  the scan fires, beside the scan of the real output.
- **Ceiling**: the entry in `test/sizes.test.ts` at the figure SPEC 25.1 gives.
  The figure is never chosen here.
- **Config rule**: a `node:test` case with each forbidden form, each expecting
  the message that names the option.

Run it and watch it fail because the enforcement does not exist yet.

## 4. Implement the enforcement (green)

Add the rule, scan or check. Wire it where CI runs it (`biome.json`, the
`verify` script, `.github/workflows/ci.yml`). Run the guard test to green,
then run the enforcement over the whole repository (`npm run lint`,
`npm test`) and fix or explicitly sanction every existing violation; never
widen an exception to make the repository pass.

## 5. Write the note

Add a bullet in the matching section of `docs/code-notes.md`. Form:

```
- <Rule in one sentence>. Why: <failure prevented>. Enforced by <rule/test> (<file>); guarded by <test file>. Exceptions: <paths, each with reason> | none. Source: SPEC <section> | design, "<heading>".
```

An invariant that neither `SPEC.md` nor the design doc states is a new rule, and
a new rule is an owner decision: add it in the same PR only when the current
milestone file already names it, and otherwise raise it with the user first.

## 6. Close the loop

- Changing `biome.json`, `lint-rules/**`, `test/invariants.test.ts`,
  `test/sizes.test.ts` or `test/lint-rule.test.ts` without touching
  `docs/code-notes.md` trips the `check-code-notes` Stop hook; the note from
  step 5 satisfies it.
- A new CI leg, script or lint rule is architecture: run
  `/keep-architecture-updated`.
- Run `npm run verify` before the PR, as `/implement-task` requires.
