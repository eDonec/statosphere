# Milestone M13: the first release

- **Written against:** `4fac49568` on `master`
- **Approved by the owner:** 2026-12-27, in advance and unread: "get to planning and building the M13 do it in one breath". Every row of "Decisions" that is not marked as the owner's is a proposal until the owner merges the pull request.
- **Readiness review:** none. The file was written and built in one run, and the review reads the decisions with the diff.

A milestone file never introduces a decision. The questions M13 met are the rows of "Decisions", recorded in `SPEC.md` 28.2 and in the 1.0 design.

## Objective

The first release: package, version policy, changelog, release from a tag, and a page for each diagnostic on the documentation site (`SPEC.md` 26).

## Scope

- In: TypeScript 7.1.2, before anything else.
- In: `statosphere@0.0.1`, which holds the name.
- In: the fields npm shows, the licence holder, the changelog, the version policy.
- In: the workflow that releases a tag, the check it runs and the smoke test on three systems.
- In: a page for each of the 60 diagnostics on www.statosphere.dev.
- In: the guides, which now install from npm and move from `docs/` to www.statosphere.dev.
- In: the notice of `npm deprecate` on `0.0.1`, which names it an early preview.
- Out: the tag `v0.1.0` and the publish it starts. Both follow the merge, and the pages have to be published first.
- Out: the packages `@statosphere/*`.

## Decisions

| # | By | Decision | Other option, and why it was not chosen |
| - | -- | -------- | --------------------------------------- |
| R1 | Owner | TypeScript `^7.1.2` | None |
| R2 | Owner | The package is `statosphere`; later ones are `@statosphere/<name>` | None |
| R3 | Owner | `0.0.1` is published at once, deprecated once npm has released it | None |
| R4 | Owner | The site is made in litetile, and the diagnostics have their pages there | A site built with StatoSphere |
| R5 | Proposal | The first release is `0.1.0` | `1.0.0`: it would promise not to break a language that no outside site has used |
| R6 | Proposal | Before 1.0, a minor version may change anything and a patch only corrects | Any version may change anything: `^0.1.0` would then break sites by itself |
| R7 | Owner | The guides are on the site, under `/docs`, and leave `docs/`. The code they show is in `examples/guides/`, and a release compares the two | The guides stay in `docs/`, read on GitHub, as first proposed |
| R8 | Proposal | The workflow publishes by trusted publishing, and by the secret `NPM_TOKEN` until npm is told to trust it | The token alone: it expires, and a stored token can leak |
| R9 | Proposal | A release stops when a diagnostic has no published page | A warning: every error of that version would link to nothing |
| R10 | Proposal | CI installs the packed package on Linux, Windows and macOS on every push | On a release only: a break would show at the tag, when the release waits for it |
| R11 | Proposal | `LICENSE` names eDonec, which the owner named as the holder on 2026-12-24 | Leave the name of the author |

## Target files

| Path | Create, modify or delete | Why |
| ---- | ------------------------ | --- |
| `package.json`, `package-lock.json`, the lockfiles of `examples/` | Modify | TypeScript, the version, the fields npm shows |
| `.github/workflows/release.yml` | Create | The release |
| `.github/workflows/ci.yml` | Modify | The smoke test; the release calls it |
| `scripts/release-check.ts`, `scripts/smoke.ts` | Create | What a release waits for; a new user's install |
| `test/release.test.ts` | Create | Their tests |
| `examples/guides/`, `test/docs.test.ts` | Create, modify | The code the guides show, and the tests that build it |
| The guides and the reference in `docs/`, `scripts/gen-diagnostics-doc.ts` | Delete | They are pages of the site |
| `src/compiler/diagnostics/print.ts` | Modify | Exports `docsLink` |
| `CHANGELOG.md`, `docs/releasing.md` | Create | |
| `README.md`, `LICENSE`, `SPEC.md`, `Architecture.md`, `docs/designs/statosphere-1.0.md`, `docs/code-notes.md` | Modify | |

## Diagnostics and fixtures

None added. Each of the 60 codes gets a page on the site.

## Tasks

1. TypeScript 7.1.2, with the whole gate green before anything else.
2. The release check, test first.
3. The smoke test.
4. `0.0.1`.
5. The workflow.
6. The pages.
7. The documents.

## Gate

| Check | Expected | Observed |
| ----- | -------- | -------- |
| `npm run verify` on TypeScript 7.1.2 | green | green on Windows at 9e64ad99e: 1903 unit tests passed and 2 skipped, 1379 browser tests passed and 239 skipped for want of a local host |
| The tutorial site from the packed package, on Linux, Windows and macOS | builds | builds on all three, CI run 52121250253 |
| `statosphere@0.0.1` from npm | installs, and is deprecated | both; it builds the tutorial site on Windows |
| Pages of the diagnostics | 60, each equal to the text it was made from | 59 made and equal, compared by script; `SS1102` is the owner's own page. All 60 are published |
| `node scripts/release-check.ts` | prints the notes | not yet: it fails until the changelog has the date of the release and the guides are published |
| Exit test: on Windows, macOS and Linux, a new user installs the package from npm and builds the tutorial site from the published docs | walked by hand (SPEC.md 26), after the job `smoke` of the release has built the site on all three | after the tag |

## Walked

| Date | Commit | Walked by | Notes |
| ---- | ------ | --------- | ----- |
