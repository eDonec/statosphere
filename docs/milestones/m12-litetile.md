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
| L6 | L | The types of the library are written by hand in one small file, and a test holds them to what the library exports in its source | Its sources: the TypeScript of a React package would check them as React |

## Target files

Here:

| Path | Create, modify or delete | Why |
| ---- | ------------------------ | --- |
| `SPEC.md` | Modify | How the two renders are compared, the measured speeds |
| `docs/designs/statosphere-1.0.md` | Modify | The row of M12 |
| `src/compiler/html-tables.ts`, `src/render/attributes.ts`, `src/render/spread.ts`, `src/compiler/emit-server/jsx.ts`, `src/compiler/emit-client/bindings.ts` | Modify | F1 |
| `src/compiler/plugin.ts`, `docs/code-notes.md` | Modify | F2 |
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
| Exit test: litetile publishes, previews and edits its sites with no React in what it renders, with its own checks passing | passes in the CI of litetile | passed, 2026-12-26, in the CI of pull request 373 of litetile; what it does not hold was walked by hand, see below |
| The DOM of the two renders | the same but for the differences listed below | 5,398 documents (every block in every option, as a draft, in French, every site part, whole sites): 3,054 have the same DOM, 2,344 differ only as listed below, none in anything else |
| Scripts of a page | none more than before | the same script files and the same number of inline scripts in all 5,398 documents; no block of litetile has a client chunk |
| `update` of a mounted block of litetile, 95th percentile | under 16 ms | 0.3 ms; 1.8 ms with the processor slowed four times (`SPEC.md` 25.3) |
| Fixtures and byte ceilings here | unchanged | the ceilings are; `fixtures/attributes` changed with F1, by hand |
| `npm run verify` here | green | green in CI on Node 22.18 and 24. On the Windows machine one test of 1,357 runs out of its 30 s, the parity test in WebKit when the whole suite runs; `master` does the same there |

## Differences from the React render

In the published HTML:

- The elements of `<head>` stand in another order. The stylesheets keep their order among themselves, and so do the scripts.
- A `data-*` attribute that is given `true` is `""` where React wrote `"true"`. 15 attributes of litetile are written so, and no stylesheet and no script of it reads the value.
- React added the preload links of images. litetile now writes them, and they are the same.

In litetile around it:

- A preview that finds nothing answers an empty 404, where Next.js wrote its page.
- In the canvas, the titles of the blocks `hero_panorama` and `hero_windows` now have the size of the published page. The React canvas measured the length of the title on the element that Puck puts in its place, and always chose the largest size.

The thumbnails of the blocks and the design images, drawn from both checkouts, have the same pixels, but for `hero_panorama`: its picture changes from run to run on both sides, and both give the same set of pictures.

## The editor in a browser

The whole editor of litetile, with Puck and its canvas in a frame, was bundled from both checkouts and driven in headless Chromium by the same script, on a page with a header, a drop zone, a hidden block and a tool that is missing, on a page of a manual, and on a page of all the blocks. Both gave:

- the same place, size, colour, opacity and font size for each of the 165, 109 and 1,728 elements measured, but for the title above;
- the same text and caret while typing in a title, in a title inside a drop zone and in an item of a list, and the same blocks after undo, redo, duplicating, deleting, adding, dragging and four changes of settings;
- no error on the page or in the console.

That page had no server behind it. The whole of litetile was then run on this machine with a real Postgres and a real object store: sign in, type in the title of the home page, add a gallery, open the previews of the page, the brand and the navigation, publish, and read the published page. All of it worked, with no error in the console and no script of React or Next.js in a preview or in the published page. It was not walked on staging, which needs a deploy.

What this did not find, the code review did: a text that a block shows twice, and an item of a list without an id of its own, made the block fail in the canvas. The parity test of litetile now draws every block with an editor in each of its texts.

## Walked

| Date | Commit | Walked by | Notes |
| ---- | ------ | --------- | ----- |
| 2026-12-26 | the last of the branch | Claude, for the owner to confirm in the pull requests | On one machine, without Cloudflare and not on staging |
