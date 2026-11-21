# Code notes

Source files carry no comments; when a rule here changes, change it here.

This file holds every rule, gotcha and invariant that would otherwise be a code comment.
`SPEC.md` binds behaviour, `docs/designs/statosphere-1.0.md` binds structure and the current milestone file holds the tasks; this file records how the code has to behave to stay inside them.
It never restates the spec: a bullet here is something a reader of the code needs and the spec does not say.
Editing `biome.json`, `lint-rules/**`, `test/invariants.test.ts`, `test/sizes.test.ts` or `test/lint-rule.test.ts` without touching this file trips the `check-code-notes` Stop hook.
New invariants go through the `add-invariant` skill.

How to read and edit it: each `##` section is a part of the package, split into `###` topics as it grows.
A bullet holds one rule and names the file or symbol it explains; each sentence sits on its own line, so a diff or a blame shows one sentence.
An invariant's bullet has the form `<Rule>. Why: <failure prevented>. Enforced by <rule/test> (<file>); guarded by <test file>. Exceptions: <paths> | none. Source: SPEC <section> | design, "<heading>".`
Terms are defined in `SPEC.md` section 3.

Nothing is implemented yet, so the sections below are empty. The first bullets arrive with Milestone 0.

## TypeScript session

## Analyse

## Emit

## Diagnostics

## Render

## Router

## Build

## Dev server

## Browser helpers

## Tests and fixtures

## Tooling and CI
