# Milestone M11: components in an editor

- **Written against:** `c916a2f` on `master`
- **Approved by the owner:** 2026-12-26, in advance and unread: "Do it in one go I can't answer I'll review in the PR". Every row of "Decisions" is a proposal until the owner merges the pull request.
- **Readiness review:** none. The file was written and built in one run, and the reviews read the decisions with the diff.

A milestone file never introduces a decision. The questions M11 met are the rows of "Decisions"; each is recorded in `SPEC.md` (section 28.2 and the section it changes) or in the 1.0 design.

## Objective

An editor shows the page its user is building with the components that will be published. `mount` renders one component of a library into an element of the editor's page or of a frame in it, changes its props without losing what did not change, leaves holes for the editor's own content, and removes everything it set up (`SPEC.md` 17.10).

## Scope

- In: render code that runs in a browser: nothing of Node in `src/render/` (17.10, "Rendering").
- In: `library: { mount: true }`: client chunks that can be removed, and their place in the manifest (17.8, 17.10).
- In: `statosphere/mount` with `mount` and `hole` (17.10).
- In: the patching, attaching and disposing of the dev client, shared with `mount` (18.3).
- In: the editor half of `examples/block-kit`: React, its canvas in a frame, a hole for text, a hole for blocks, props, move, remove and undo (24, 26).
- In: a prototype on a real Puck canvas, kept as a suite of `npm run upstream` (26, 28.1 questions 10 and 11).
- In: the target of 25.3 for `update`, by hand.
- Out: litetile itself: M12.
- Out: state kept across an update that changes a live root (28.1, question 2).

## Open questions this milestone meets

- 28.1, question 10, holes under a real editor: answered by the Puck suite.
- 28.1, question 11, state across an update of a mount: answered by the same suite and by E9.

## Decisions

Kind **B**: behaviour, recorded in `SPEC.md`. Kind **S**: structure, recorded in the design.

| # | Kind | Decision | Other option, and why it was not chosen |
| - | ---- | -------- | --------------------------------------- |
| E1 | S | The chunks for a mount are a second set of files in `<assetsDir>/`, named `<name>.mount-<hash>.js`, beside the ones a page loads. `files` of `renderPage` never lists them | One set for both: every published page would carry the dispose code, against principle 3 |
| E2 | S | A script of the library, loaded once into the document of the mount, holds the wrappers and imports the chunks there | `eval` in the frame, or an inline script: a policy without `'unsafe-eval'` or `'unsafe-inline'` blocks them. Importing from the editor's window: the chunks would then see the wrong `document` |
| E3 | B | The content of a mount is in place when its promise settles. A live component attaches when its chunk has arrived, by its load strategy, as on a page; the eager ones of one insertion attach together, in document order | Wait for the chunks: 17.10 promises to settle before the paint, and no network can |
| E4 | B | A mount on an element that holds one replaces it, and the older one is disposed at once | Refuse it: an effect that React runs twice in development mounts again before the first promise has settled |
| E5 | B | An update that a later one overtook is dropped and its promise resolves. When the later one fails, the earlier one still applies | Reject it: every fast typist would fill the console |
| E6 | B | `update` after `dispose` does nothing. `dispose` may be called twice | Reject it, as first built: with E4 a mount can be replaced behind the back of an effect, and the editor of the example got an error for each block |
| E7 | B | A hole that the update moves keeps its element and what is in it. Its focus and caret stay only where the browser has `moveBefore` | Promise the caret always: no other way of moving an element keeps it |
| E8 | B | `onHoles` gets a new `Map` of the names to their elements. What it throws is reported and does not reject | A plain object: a hole may be called `__proto__` |
| E9 | B | An update that changes the HTML of a live root resets it, as 17.10 was written | Keep the state: that is question 2 of 28.1 |
| E10 | B | A hole counts as an element of its name only. One that turns into another hole, or changes its tag, is replaced | Rename the element: the text of one hole would show up in another |
| E11 | B | A component that writes a whole document cannot be mounted, and neither can one of a module that the manifest does not list | Drop `<html>` as the parser does, or show it without its styles: both show something else than the page |
| E12 | B | A diagnostic of a mount rejects with the error of `renderPage`, `RenderPageError`. Warnings are left to `renderPage` | A list of warnings on every update: they are about the page, which the editor renders to publish |
| E13 | B | When scripts changed the content so that a difference has no place to go, `mount` writes the content again and keeps the holes. The dev client reloads the page there | Reject: the editor could do no better |
| E14 | B | `<noscript>` holds its text and not elements, as in a page whose scripts run | Leave the elements: its pictures would load |
| E16 | B | A first call that fails leaves what the element held | Empty it: nothing was written, so there is nothing to take away |
| E17 | B | The script of an `<svg>` is left out of a mount | Keep it: WebKit runs it, and 17.10 promises that no script of an author runs |
| E15 | S | The format of the manifest goes to 2 | Leave it: a program of the old version would not know why `mount` is missing |

## Target files

| Path | Create, modify or delete | Why |
| ---- | ------------------------ | --- |
| `src/render/`, `src/compiler/asset-token.ts`, `src/build/hash.ts` | Modify, create | Nothing of Node in the render code: the hashes move to those who need them |
| `src/library/render.ts` | Create | What `renderPage` and `mount` share |
| `src/library/render-page.ts` | Modify | Uses it |
| `src/compiler/analyse/model.ts`, `src/compiler/analyse/components.ts`, `src/compiler/emit-client/` | Modify | `removable`: what `dev` did for removal, without the dev checks |
| `src/compiler/plugin.ts`, `src/build/client-graph.ts` | Modify | The chunks for a mount and the script that loads them |
| `src/build/library.ts`, `src/build/library-manifest.ts`, `src/config/library.ts`, `src/config/define.ts` | Modify | The option and the manifest |
| `src/dev/browser/patch.ts`, `src/dev/browser/roots.ts` | Create | The difference of two trees, and the live roots, out of `client.ts` |
| `src/dev/browser/client.ts` | Modify | Uses them |
| `src/compiler/html-tables.ts` | Modify | `data-h` was in SPEC 7.5 and not in the table, so nothing refused it |
| `src/mount/index.ts`, `src/mount/hole.ts`, `src/mount/mount.ts`, `src/mount/window.ts`, `src/mount/frame.ts`, `src/mount/tsconfig.json` | Create | `statosphere/mount` |
| `examples/block-kit/editor/`, `examples/block-kit/src/editor.tsx` | Create | The editor, and the component it mounts: a block under the theme of the page |
| `examples/block-kit/src/blocks/`, `package.json` and `stato.config.ts` of the example | Modify | Texts that take a hole; React, as its own development dependency |
| `test/puck/`, `scripts/upstream-suites.ts` | Create, modify | The prototype |
| `test/library-mount.test.ts`, `test/helpers/mount-page.ts`, `test/browser/mount.spec.ts`, `test/browser/editor.spec.ts` | Create | Their tests |
| `test/invariants.test.ts`, `test/library-config.test.ts`, `test/fixtures.test.ts`, `test/stores.test.ts`, `test/browser/hosts.ts` | Modify | What `statosphere/mount` imports; the option; the usage record without its hashes; the editor is built with the rest |
| `package.json`, `tsconfig.json`, `tsconfig.check.json`, `biome.json` | Modify | The entry point and its project |
| `docs/libraries.md`, `docs/reference/config.md`, `docs/code-notes.md`, `Architecture.md`, `README.md` | Modify | The documents |

## Diagnostics and fixtures

No new code. `SS1012` now refuses `data-h` too.

## Tasks

1. Render code without Node, from the invariant.
2. `removable` in emit-client, from the test of its text in `test/library-mount.test.ts`.
3. The option, the chunks and the manifest, from `test/library-mount.test.ts`.
4. The patcher and the roots out of the dev client, with its own tests unchanged.
5. `mount` and `hole`, from `test/browser/mount.spec.ts`.
6. The editor of `examples/block-kit` and its browser tests.
7. The Puck suite.
8. The speed of `update`, by hand.
9. The documents.

## Gate

| Check | Expected | Observed |
| ----- | -------- | -------- |
| Exit test: in a React editor with its canvas in a frame, a user types in a hole, changes props, moves and removes blocks and undoes it; the caret stays, nothing removed keeps running, and the canvas has the DOM of the published page | passes | Passes in Chromium, Firefox and WebKit (`test/browser/editor.spec.ts`). On busybox: CI only |
| The Puck suite, with `npm run upstream` | passes | Passes in Chromium with Puck 0.24.3 and React 19.3.1; the Vitest suite passes too |
| `update` of one mounted component to the changed DOM, 95th percentile | under 16 ms | 1.9 ms, median 1.4, of 400 changes in the editor of `examples/block-kit`, React included; 11.4 and 8.0 with the processor slowed four times. Its blocks are small |
| Fixtures and byte ceilings | unchanged | Unchanged |
| `npm run verify` | green | Its parts one after another in a clean worktree, since one run of all met a machine short of memory: build, check and lint pass; 1889 Node tests pass and 2 are left to `npm run bench`; 1358 browser tests pass, 237 are skipped for busybox and 2 for composing text |

## Walked

| Date | Commit | Walked by | Notes |
| ---- | ------ | --------- | ----- |
| 2026-12-26 | the last of the branch | Claude, for the owner to confirm in the pull request | A caret in a hole that moves stays only where the browser has `moveBefore`. A live block whose own HTML changes starts anew (E9). `update` was not measured on large blocks: M12 |
