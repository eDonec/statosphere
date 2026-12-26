# Milestone M12: litetile on StatoSphere

- **Written against:** `fd1e30b` on `master`, and `e14f68d56` on `master` of litetile
- **Approved by the owner:** 2026-12-26, in advance and unread: "build the milestone document and then build the milestone itself M12 in one go without asking me for anything". Every row of "Decisions" is a proposal until the owner merges the pull requests.
- **Readiness review:** none. The file was written and built in one run, and the reviews read the decisions with the diff.

A milestone file never introduces a decision. The questions M12 met are the rows of "Decisions"; each that is about StatoSphere is recorded in `SPEC.md` (section 28.2 and the section it changes) or in the 1.0 design. Those about litetile are recorded in its own `docs/decisions.md`.

## Objective

litetile publishes, previews and edits its sites with StatoSphere, and nothing it renders for its customers comes from React (`SPEC.md` 26). Its dashboard, and the editor around the canvas, stay in React.

## Scope

- In, in litetile: the blocks, the header and footer parts, the layouts and the document, ported; rendering made asynchronous; the previews; the canvas of the editor, with `mount` and `hole`; the preload links for images.
- In, in both: the DOM of the old and the new render, compared on every block and on whole pages.
- In, here: only what the port shows to be missing, each recorded in `SPEC.md` first.
- In: the speed of `update` of 25.3 on the blocks of litetile, and the scripts of a page before and after.
- Out: the behaviours of litetile. They are plain scripts already and stay as they are.
- Out: the dashboard, the panels of the editor and the mails, which stay in React.
- Out: a release of `statosphere` on npm: M13.

## Decisions

Kind **B**: behaviour, recorded in `SPEC.md`. Kind **S**: structure, recorded in the design. Kind **L**: about litetile, recorded there.

| # | Kind | Decision | Other option, and why it was not chosen |
| - | ---- | -------- | --------------------------------------- |
| F1 | B | `draggable`, `contenteditable`, `spellcheck` and `writingsuggestions` are written `"true"` and `"false"`, like `aria-*` (7.3) | Strings in litetile: `draggable={true}` would go on giving every author an element that cannot be dragged |
| F2 | B | An import of `./x.js` whose file is `x.ts` is found on the disk, without a call to esbuild (no change of behaviour) | Leave it: the library of litetile spends 10 s of each build and test run on it |
| L1 | L | `packages/blocks` is the library. It compiles the components of `packages/render` as a source package; the rest of `packages/render` stays plain TypeScript that anything may import | Two libraries: a page has one manifest |
| L2 | L | The renderer takes the function that renders a document from its caller, as it takes the map of blocks | Import the library: the renderer never imports the blocks |
| L3 | L | The previews are route handlers that answer with the HTML | Pages of Next.js around a string: React would still write the document |
| L4 | L | `statosphere` is installed from a packed file in `vendor/`, with the commit it was made from beside it | A Git dependency: CI and the images of litetile would need access to a private repository. npm: that is M13 |
| L5 | L | The old and the new render are compared from two checkouts, and the switch is one pull request | Both in the publisher until the switch, as 26 had it: every block would exist twice in one tree |
| L6 | L | The types of the library are written by hand in one small file, and a test holds them to what the build exports | Its sources: the TypeScript of a React package would check them as React |

## Target files

Here:

| Path | Create, modify or delete | Why |
| ---- | ------------------------ | --- |
| `SPEC.md` | Modify | The status of M12, how the two renders are compared, the measured speeds |
| `docs/designs/statosphere-1.0.md` | Modify | The row of M12 |
| `src/compiler/html-tables.ts`, `src/render/attributes.ts`, `src/render/spread.ts`, `src/compiler/emit-server/jsx.ts`, `src/compiler/emit-client/bindings.ts` | Modify | F1, F2 |
| `test/render.test.ts`, `test/client-lists.test.ts`, `fixtures/attributes/`, `test/output.test.ts` | Modify | Their tests |

In litetile: `packages/render`, `packages/blocks`, `packages/editor`, `packages/config`, `apps/publisher`, `apps/api`, `scripts/`, `vendor/`, `turbo.json` and the documents.

## Diagnostics and fixtures

No new code. `fixtures/attributes` holds the four names.

## Tasks

1. The packed file, the configuration of the library and the tests under it.
2. The renderer and the blocks, with their own tests ported.
3. The comparison with the React render.
4. The publisher.
5. The previews.
6. The canvas.
7. What was missing here, if anything, test first.
8. The measurements.
9. The documents of both repositories.

## Gate

| Check | Expected | Observed |
| ----- | -------- | -------- |
| Exit test: litetile publishes, previews and edits its sites with no React in what it renders, with its own checks passing | passes in the CI of litetile | |
| The DOM of the two renders | the same but for the differences listed below | |
| Scripts of a page | none more than before | |
| `update` of a mounted block of litetile, 95th percentile | under 16 ms | |
| Fixtures and byte ceilings here | unchanged | |
| `npm run verify` here | green | |

## Differences from the React render

To be filled from the comparison.

## Walked

| Date | Commit | Walked by | Notes |
| ---- | ------ | --------- | ----- |
