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

- Only files under `src/compiler/ts/` import `typescript` or any `typescript/*` path, type-only imports and re-exports included.
  Why: the TypeScript session is the one place that talks to the compiler, so its batching and restart rules cannot be bypassed and the rest of the compiler stays free of the TypeScript API.
  Enforced by Biome's `noRestrictedImports` rule, with an override that turns it off for `src/compiler/ts/**` (`biome.json`); guarded by `test/invariants.test.ts`, which lints probe files in a temporary copy of the config.
  Exceptions: `src/compiler/ts/**`, the session's own folder.
  Source: design, "Choices made here that SPEC.md leaves open".
- `biome.json` turns off Biome's formatter and its assist actions, because the repository uses no formatter and no tool rewrites the source's layout or import order.
- `tsconfig.check.json` extends `tsconfig.json`, emits nothing, and allows `.ts` import extensions, because tests and scripts import `src/` files by their `.ts` path and Node runs them by stripping types.
