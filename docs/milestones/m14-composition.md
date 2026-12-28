# Milestone M14: composition

- **Written against:** `ce4ab92eb` on `master`
- **Approved by the owner:** 2026-12-27, in advance and unread: "Settle the new questions and get to building all the settlements do so in one go and don't talk to me I want to find one PR with everything in it". Every row of "Decisions" marked as a proposal stands until the owner merges the pull request.
- **Readiness review:** none. The file was written with the code in one run, and the reviews read the decisions with the diff.

A milestone file never introduces a decision. The questions M14 met are the rows of "Decisions"; each is recorded in `SPEC.md`, section 28.2 and the section it changes.

## Objective

Components compose without the author thinking about roots and branches: a live component may return another component, a branch may hold live components, and an edit in dev keeps the state it can.

## Scope

- In: a component as the root of a live component (7.1).
- In: live components and behaviours in conditional branches (8.7), and live props that have no value yet (8.7, 8.12).
- In: state kept across hot reload (18.3).
- In, added while the pull request was open, at the owner's request: what `SS1320` refused. An element that another component binds, and a first value that has to wait.
- In, added in the same way: the effects of a component pause while its branch is hidden (8.10); a handler guarded by a prop, a value under a handler's name, a condition of the build around a handler, and the report and the dev label of a shared root.
- Out: a component as the side itself in a branch of a client-list row. It stays refused, with no code.
- Out: keeping the state of rows of a client list, of behaviours, and in a mount.

## Open questions this milestone meets

| Question | Answer |
| -------- | ------ |
| `SPEC.md` 28.1, 1: the rules of a component as the root | Rows C1 and C2. Moved to 28.2 |
| `SPEC.md` 28.1, 2: the rules of a live component in a branch | Rows C3 to C6. Moved to 28.2 |

## Decisions

| # | By | Decision | Other option, and why it was not chosen |
| - | -- | -------- | --------------------------------------- |
| C0 | Owner | Both limits are lifted, the root first, and state is kept when names, types and first values are the same | Leave them |
| C1 | Proposal | Two instances share one root, and the outer attach function calls the inner one | Compile the inner component away, as 28.1 supposed: it needs both sources in one module, shares 31 bits between them and ships the inner one twice |
| C2 | Proposal | The attributes of the inner instances are `data-b` and `data-p-<id>` | A wrapper element: the compiler never changes the author's markup |
| C3 | Owner, 2026-12-28 | An instance in a branch starts when it is first shown, keeps its state and pauses its effects while it is hidden | Keep it running, the first proposal: a timer goes on in a closed dialog. Stop it whole: state would be lost while the element and its controls keep theirs |
| C3b | Proposal | The component watches the document itself, for a helper of at most 200 bytes | The component with the branch tells those inside: it would have to know them, over modules and children |
| C4 | Proposal | Bindings on a live prop wait until the prop has a value; a first value that needs one is computed in the browser, once | Render `undefined`: it throws in `data.length` |
| C4b | Owner, the way a proposal | `SS1320` is retired. An element of another component in a side is found by a lookup that enters templates | Keep the side in the document under `hidden`: an author's `display` rule defeats it |
| C5 | Proposal | Behaviours are lifted too | Leave them: the same entry starts both |
| C6 | Proposal | The entry of a page with such a branch watches the document, for at most 200 bytes more | An import in each component with a branch: it costs every page that uses the component |
| C7 | Proposal | "The same types" is the same text, in the declaration and in the module's own types | Compare resolved types: it needs two versions of a program at each edit |

## Target files

| Path | Create, modify or delete | Why |
| ---- | ------------------------ | --- |
| `src/compiler/analyse/places.ts` | Create | Which components are a root of another, late, or place JSX in a side |
| `src/compiler/analyse/`, `src/compiler/emit-server/`, `src/compiler/emit-client/`, `src/compiler/plugin.ts` | Modify | Both features, and `$me.keep` |
| `src/render/branch.ts`, `src/render/serialize.ts`, `src/render/scan.ts` | Modify | What a side may hold; the attributes of a shared root |
| `src/client/deep.ts` | Create | The lookup that enters templates |
| `src/client/pause.ts` | Create | Pauses effects |
| `src/compiler/diagnostics/ss1320.ts`, `fixtures/diagnostics/ss1320/` | Delete | Retired |
| `src/build/entry.ts` | Modify | The entry that watches |
| `src/dev/browser/`, `src/mount/` | Modify | Roots in branches; kept state |
| `test/composition.test.ts`, `test/browser/component-root.spec.ts`, `test/browser/branch-roots.spec.ts`, `test/browser/branch-effects.spec.ts` | Create | |

## Diagnostics and fixtures

| Code or fixture folder | SPEC section | Notes |
| ---------------------- | ------------ | ----- |
| `SS1001` | 20 | Narrower than before, with a new text. No code is added |
| `SS1320` | 20 | Retired, with its fixture folder |
| `SS1012` | 7.5 | Two more reserved names |
| `component-root`, `branch-live`, `branch-effects` | 7.1, 8.7, 8.10 | |

## Tasks

1. A component as the root, fixture first.
2. Live components in branches, fixture first.
3. State across hot reload, browser test first.
4. The documents and the guides.

## Gate

| Check | Expected | Observed |
| ----- | -------- | -------- |
| `npm run verify` | green | Every step green, run one after the other: 2027 unit tests, 1448 browser tests passed and 239 skipped, with four Playwright workers |
| Added to the entry of a page with a live component in a branch | at most 200 bytes | 137 with eager components only, 179 with lazy ones |
| `deep` helper | at most 150 bytes | 129 |
| `pause` helper | at most 200 bytes | 190 |
| Every other ceiling of 25.1 | unchanged and met | Met |
| `test/browser/component-root.spec.ts`, `branch-roots.spec.ts`, `branch-effects.spec.ts`, `hot-reload.spec.ts` in Chromium, Firefox and WebKit | pass | Pass |

## Walked

| Date | Commit | Walked by | Notes |
| ---- | ------ | --------- | ----- |
| 2026-12-28 | 8f2c36c6f | The builder | On Windows. CI passed on `9fd1cd2ed` |
| 2026-12-28 | The commit that pauses effects | The builder | On Windows, before CI |
