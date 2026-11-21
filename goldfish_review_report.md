# Goldfish Annotated Review Report

Status: resolved (auto accept; all PROPOSE FIX edits, full and partial, applied to lines 766 onward; follow-ups outside that range not applied)

**Target:** `docs/designs/statosphere-1.0.md` (lines 766-1096, the Detailed Implementation Plan)

**Source of findings:** `implementation_readiness_report.md` (Stage 9, round 1), findings R1 to R38.

## How to read this report

Each finding has one category:

- **PROPOSE FIX**: the finding is valid and an exact edit is given.
- **PROPOSE FIX (partial)**: the finding is valid, an edit is given for the part that can be written from the document and `SPEC.md`, and the rest needs a decision or a fact only the owner has. The open part is stated.
- **DECLINE**: a Nit that is recorded and not fixed.

No finding is contested and none is escalated. I checked the claims I could check against the files on disk and found none that was wrong.

Three limits apply to every proposed edit:

1. **This session did not write the design document.** It has no record of the reasoning behind the choices, so no proposed edit relies on unstated intent.
2. **Some edits contain starting values that I chose** (a timeout, a pool size, a folder name). Each is marked "starting value". They are there so that the plan states a number; the owner can change any of them.
3. **Some facts are from memory and not checked against documentation**: the Node versions for type stripping and `module.registerHooks`, and the npm prerelease range rule. Each is marked "verify".

Several findings (R1, R4, R5, R9, R13) meet decisions that Stages 5 and 8 asked the owner to reopen: the 1.0 scope, the beta pin, the lint toolchain, the in-memory loader hook and `stato deploy`. The edits below keep the document's current choices and make them buildable. If the owner changes one of those choices, the matching edit should be dropped, not applied.

## Summary

| Category | Count | Findings |
| --- | --- | --- |
| PROPOSE FIX | 22 | R3, R4, R6, R10, R12, R15, R17, R18, R19, R21, R23, R24, R25, R28, R29, R30, R31, R32, R33, R34, R35, R38 |
| PROPOSE FIX (partial) | 12 | R1, R2, R5, R7, R8, R9, R11, R13, R14, R16, R20, R22 |
| DECLINE | 4 | R26, R27, R36, R37 |
| CONTEST | 0 | |
| ESCALATE | 0 | |
| Total | 38 | |

**Findings that need the owner's input before they can close:** R1 (scope), R2 (spike scripts and type declarations), R5 (linter mechanism), R7 (package layout), R8 (JSX type source), R9 (hook API), R11 (id hash and file names), R13 (`--prune`), R22 (dependency versions).

---

## Prioritized Findings & AI Suggestions

### [R1] [`egm-implementation-readiness`, `egm-codebase-details`] - Severity: High (Blocker)

*   **Affected Scope:** [Lines 786-1070](docs/designs/statosphere-1.0.md#L786-L1070) (Target Files to Create/Modify)
*   **Discrepancy Description:** Each file gets one line of purpose. No file has its exported functions, signatures, algorithm or order of work. Inside a milestone there is no order; M0 creates about 75 files with no sequence and no checkpoint.
*   **Rationale:** The standard asks for "precise logic changes, data transformations, and API updates for each file". An implementer designs every module.
*   ***AI Suggestion:*** PROPOSE FIX (partial)
*   ***Justification:*** The finding is valid. Writing signatures and algorithms for 200 files across nine milestones is not possible from the document and would be stale after M1, which the document itself says triggers a revisit (lines 137-138). The part that can be written now is a scope statement and an ordered M0 task list with checkpoints, built from the tables. The per-file signatures remain open and depend on R2.
*   ***Proposed Edit:***
    *   Location: lines 768-770 (intro paragraph).
    *   Change: replace with:

        > Every file below is new unless marked Modify. The tracked files today are `SPEC.md` and `LICENSE`. The **M** column is the milestone that creates the file. Where a later milestone adds to a file, the row says so.
        >
        > This plan is detailed enough to start M0. Before each later milestone starts, its files get a short plan of their own with exported signatures and an ordered task list, written against the code that exists by then.

    *   Location: new subsection after line 785, before "Target Files to Create/Modify".
    *   Change: add:

        > ### Order of work in M0
        >
        > Each step ends with `npm run build`, `npm run lint` and `npm test` passing.
        >
        > 1.  Toolchain: `package.json`, both `tsconfig.json` files, `eslint.config.js`, `.gitignore`, the CI workflow. Confirm the linter setup (see the lint choice above) and check the spike scripts in under `scripts/spike/`.
        > 2.  The TypeScript session (`src/compiler/ts/session.ts`, `nodes.ts`) with `test/session.test.ts`.
        > 3.  Config and CLI (`src/config/`, `src/cli/main.ts`, `args.ts`).
        > 4.  Router (`src/router/discover.ts`, `routes.ts`) with `test/router.test.ts`.
        > 5.  Render helpers (`src/render/`), `src/client/safe-url.ts` and `src/compiler/html-tables.ts`, with `test/render.test.ts`.
        > 6.  The static compiler path: `splice.ts`, `diagnostics/index.ts`, `emit-server/`, `plugin.ts`, the M0 fixtures, `test/fixtures.test.ts` and `test/diagnostics.test.ts`.
        > 7.  The build: `server-graph.ts`, `loader-hook.ts`, `protocol.ts`, `worker.ts`, `render-pool.ts`, `paths-store.ts`, `css-graph.ts`, `finalise.ts`, `links.ts`, `write.ts`, `report.ts`, with `test/build.test.ts` and `test/invariants.test.ts`.
        > 8.  `stato preview`, `examples/site` and the browser tests on both reference hosts.
        > 9.  The `SPEC.md` edits and `README.md`.

    *   Open after this edit: exported signatures and numbered algorithms per file. Needs the owner's decision on whether this document covers M0-M1 only (as Stages 5 and 8 recommend) or all milestones.

### [R2] [`egm-implementation-readiness`, `egm-codebase-details`] - Severity: High (Blocker)

*   **Affected Scope:** [Lines 832-844](docs/designs/statosphere-1.0.md#L832-L844), [935](docs/designs/statosphere-1.0.md#L935), [959](docs/designs/statosphere-1.0.md#L959) (session, splice, plugin, diagnostics, model, protocol, events)
*   **Discrepancy Description:** The files that hold the shared types are named, and none of the types is given. The session row names no function or message of the `typescript/sync` API, and the spike scripts that used it are not in the repository.
*   **Rationale:** Every other file is written against these contracts. An implementer who invents them makes the central design decisions of the project.
*   ***AI Suggestion:*** PROPOSE FIX (partial)
*   ***Justification:*** The finding is valid and I cannot close it. The type declarations depend on the TypeScript 7.1 beta API, which is not installed here, and on the spike scripts, which are not on disk. Writing declarations from guesswork would put invented API names into the plan. What can be added is a list of the contracts with the questions each must answer, so the gap is explicit and has an owner and a milestone.
*   ***Proposed Edit:***
    *   Location: new subsection after "Order of work in M0".
    *   Change: add:

        > ### Contracts to write before the code that depends on them
        >
        > Each contract below is written into this document as TypeScript declarations before its milestone starts. Until then it is an open item.
        >
        > | Contract | File | Needed by | Must state |
        > | --- | --- | --- | --- |
        > | TypeScript session | `src/compiler/ts/session.ts` | M0 step 2 | The `typescript/sync` calls behind each of the four operations; sync or async; the node handle type; the result of a batched type request; how a dead child process is detected |
        > | Splice | `src/compiler/splice.ts` | M0 step 6 | The builder's methods and the recorded-range type |
        > | Diagnostic | `src/compiler/diagnostics/index.ts` | M0 step 6 | The diagnostic type, the registry, what a per-code file exports, the docs link format |
        > | Plugin | `src/compiler/plugin.ts` | M0 step 6 | Virtual module names and esbuild namespaces |
        > | Worker protocol | `src/build/protocol.ts` | M0 step 7 | Request and response types for `paths`, `render` and `renderFile`; the usage record; how an error crosses the thread boundary |
        > | Module model and facts | `src/compiler/analyse/model.ts` | M1 | Field names, the source-range type, the binding kinds, the flush plan, the capture shape, the facts fields |
        > | Dev events | `src/dev/events.ts` | M2 | Payloads of `html`, `component`, `css`, `reload` and `error` |

    *   Open after this edit: the declarations themselves. Needs the owner to check the spike scripts in and to write, or approve, each contract.

### [R3] [`egm-implementation-readiness`, `egm-codebase-details`, `egm-style`] - Severity: High (Blocker)

*   **Affected Scope:** [Lines 793-795](docs/designs/statosphere-1.0.md#L793-L795), [899](docs/designs/statosphere-1.0.md#L899), [913](docs/designs/statosphere-1.0.md#L913), [960-970](docs/designs/statosphere-1.0.md#L960-L970), [1074-1075](docs/designs/statosphere-1.0.md#L1074-L1075)
*   **Discrepancy Description:** Five ordering conflicts: the M0 lint config imports an M5 rule; `npm run build` compiles a project that does not exist until M5; M0 `attributes.ts` uses M5 `safe-url.ts`; browser files under `src/dev/` are compiled by a Node-only config; `SS1010` and `SS1011` are M0 codes with no M0 file that checks them.
*   **Rationale:** M0 cannot be built green as written.
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** All five are confirmed by reading the tables. `SS1010` (React attribute name) and `SS1011` (children on a void element) are syntax-only checks per `SPEC.md` 7.2 and 7.4, so the M0 server emitter can raise them while it walks JSX.
*   ***Proposed Edit:***
    *   Location: line 793 (`eslint.config.js`). Change the last clause to: "M5 adds the custom rule for `src/client/`".
    *   Location: line 968 (`src/client/tsconfig.json`). Change **M5** to **M0** and the text to: "Compiles this folder for the browser to `dist/client/`, with the DOM library and no Node types. The root config references it as a TypeScript project reference".
    *   Location: line 970 (`src/client/safe-url.ts`). Change **M5** to **M0** and the text to: "The URL allow-list. Uses no DOM and no Node API, so `src/render/attributes.ts` imports it at build time and the browser helpers import it from M5".
    *   Location: line 795 (`tsconfig.json`). Change to: "Compiles `src/` for Node to `dist/`, with declarations, in strict mode. Excludes `src/client/` and `src/dev/browser/`, which have their own configs and are referenced as projects".
    *   Location: lines 960-962. Move the three files to `src/dev/browser/client.ts`, `src/dev/browser/overlay.ts` and `src/dev/browser/checks.ts`, and add a row: "`src/dev/browser/tsconfig.json` | M2 | Compiles this folder for the browser with the DOM library. The dev server bundles `client.ts` with esbuild at start and serves it at `/_stato/dev.js` (SPEC.md 18.1)". (Folder name is a starting value.)
    *   Location: line 873 (`emit-server/jsx.ts`). Append: "; reports `SS1010` and `SS1011`, which need only the syntax tree".
    *   Location: lines 1074-1075. Replace with: "**Compilation/Build**: `npm run build` runs `tsc --build` on the root `tsconfig.json`, which compiles `src/` and its referenced projects (`src/client/` from M0, `src/dev/browser/` from M2). It must finish with no errors."
    *   Follow-up outside this range: line 296 ("All SPEC.md rules numbered `SS1xxx` are checked here, and nowhere else") needs the exceptions `SS1010`, `SS1011` (server emitter) and `SS1120`, `SS1320` (render). Stage 6 finding 5 raised the second pair.

### [R4] [`egm-implementation-readiness`, `egm-codebase-details`] - Severity: Medium (Major)

*   **Affected Scope:** [Line 792](docs/designs/statosphere-1.0.md#L792) (`package.json`)
*   **Discrepancy Description:** "`typescript` 7.1 or later" gives no range string. A plain `>=7.1.0` does not match `7.1.0-beta`, so the install fails while only a beta exists. `SPEC.md` section 26 says the work "pins the beta", which the plan contradicts.
*   **Rationale:** The first `npm install` fails, and the two documents disagree.
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** Valid. I confirmed the `SPEC.md` sentence at line 1823. The edit keeps the document's current choice (a range, Alternative O rejected) and writes a string that installs. Stage 7 (C3) and Stage 8 (finding 4) recommend an exact pin instead; if the owner takes that, use the pin and drop the `SPEC.md` row added in R18.
*   ***Proposed Edit:***
    *   Location: line 792.
    *   Change: replace "`typescript` 7.1 or later" with "`typescript` at `>=7.1.0-0` (the `-0` suffix lets the range match the 7.1 beta; verify with `npm view typescript@">=7.1.0-0" version`)".

### [R5] [`egm-implementation-readiness`, `egm-codebase-details`, `egm-style`] - Severity: Medium (Major)

*   **Affected Scope:** [Lines 777-780](docs/designs/statosphere-1.0.md#L777-L780), [792-793](docs/designs/statosphere-1.0.md#L792-L793)
*   **Discrepancy Description:** The TypeScript 6 alias has no name or version, ESLint and typescript-eslint have no versions, and no mechanism points the parser at the copy. The verification step the Open Questions promise is not in the plan, and there is no fallback.
*   **Rationale:** The reviewers believe typescript-eslint loads the package literally named `typescript`. If so, the setup cannot work as described.
*   ***AI Suggestion:*** PROPOSE FIX (partial)
*   ***Justification:*** Valid. I cannot prove or disprove the mechanism without installing the packages. The edit names the alias, makes the verification the first M0 task (already in the R1 edit) and names the fallback the document itself lists in Alternative N.
*   ***Proposed Edit:***
    *   Location: lines 777-780.
    *   Change: replace the bullet with:

        > *   The lint rule of SPEC.md section 24 (no side effects in client helpers) is a custom ESLint rule kept in the repository. ESLint runs with typescript-eslint, whose parser needs the TypeScript 6 API. A TypeScript 6 copy is installed as the dev dependency `typescript-6` (`npm:typescript@^6`). Whether typescript-eslint can be made to load that copy is unproven; M0 step 1 proves it. If it cannot, the rule becomes a `node:test` check that walks the files of `src/client/` through the TypeScript session (Alternative N), and ESLint, typescript-eslint and `typescript-6` are removed.

    *   Open after this edit: the redirect mechanism and the package versions. Needs the result of the M0 step 1 check. Stage 5 (#10) recommends taking the fallback from the start.

### [R6] [`egm-implementation-readiness`, `egm-codebase-details`, `egm-style`] - Severity: Medium (Major)

*   **Affected Scope:** [Lines 776](docs/designs/statosphere-1.0.md#L776), [792](docs/designs/statosphere-1.0.md#L792), [1076-1077](docs/designs/statosphere-1.0.md#L1076-L1077)
*   **Discrepancy Description:** Tests and scripts are `.ts` files run with `node`, the root config compiles only `src/`, and "Node 22 or later" includes versions that cannot run TypeScript. The stated command does not exclude `test/browser/`.
*   **Rationale:** The unit tests cannot run as described, and `node --test` with no pattern would also execute the Playwright files.
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** Valid. Running `.ts` directly through Node's type stripping adds no build tool, which matches the bullet at lines 774-775. The cost is that the repository's own source cannot use `enum`, `namespace` or constructor parameter properties, and relative imports carry the `.ts` extension. The Node version is from memory (verify): type stripping is on by default from 22.18.
*   ***Proposed Edit:***
    *   Location: line 776. Replace with:

        > *   Tests use `node:test`. Browser tests use Playwright (`@playwright/test`). Tests and scripts are TypeScript files that Node runs directly by stripping types, so the minimum Node version for working on this repository is 22.18 (verify the version that enables type stripping by default). The repository's source therefore uses no `enum`, `namespace` or parameter property, and writes relative imports with the `.ts` extension; `tsc` rewrites the extension in `dist/` (`rewriteRelativeImportExtensions`). A second config, `tsconfig.check.json`, type-checks `test/` and `scripts/` with no output.

    *   Location: line 792. Replace "Node 22 or later" with: "`engines.node` `>=22.18`; scripts `build` (`tsc --build`), `check` (`tsc -p tsconfig.check.json`), `lint` (`eslint .`), `test` (`node --test "test/*.test.ts"`), `test:browser` (`playwright test`)".
    *   Location: lines 1076-1077. Replace with: "**Unit Tests**: `npm test` runs `node --test "test/*.test.ts"`. The pattern leaves out `test/browser/`, which Playwright runs."
    *   Location: section 1 table. Add a row: "`tsconfig.check.json` | M0 | Type-checks `test/` and `scripts/` with no output".

### [R7] [`egm-implementation-readiness`, `egm-codebase-details`] - Severity: Medium (Major)

*   **Affected Scope:** [Lines 774-775](docs/designs/statosphere-1.0.md#L774-L775), [783-784](docs/designs/statosphere-1.0.md#L783-L784), [792](docs/designs/statosphere-1.0.md#L792), [806-808](docs/designs/statosphere-1.0.md#L806-L808)
*   **Discrepancy Description:** Module format, `exports` targets, `bin` paths, the `files` list and the route by which hand-written `.d.ts` files reach the published package are not stated. `tsc` does not copy `.d.ts` inputs to `dist/`.
*   **Rationale:** The package cannot be published, or imported by `examples/site`, without these.
*   ***AI Suggestion:*** PROPOSE FIX (partial)
*   ***Justification:*** Valid. The edit states a layout that needs no copy step: the hand-written type files ship from `src/types/` directly. I have not built it, so the `types` resolution for `types: ["statosphere"]` is marked for a check in M0 step 1.
*   ***Proposed Edit:***
    *   Location: after line 784, add a bullet:

        > *   The package is ESM (`"type": "module"`). Its layout:
        >
        >     ```json
        >     {
        >       "bin": { "stato": "./dist/cli/main.js", "statosphere": "./dist/cli/main.js" },
        >       "files": ["dist", "src/types"],
        >       "exports": {
        >         ".": { "types": "./src/types/index.d.ts", "default": "./dist/index.js" },
        >         "./test": { "types": "./dist/test/index.d.ts", "default": "./dist/test/index.js" },
        >         "./register": "./dist/test/register.js",
        >         "./jsx-runtime": { "types": "./src/types/jsx-runtime.d.ts" }
        >       }
        >     }
        >     ```
        >
        >     `src/types/index.d.ts` is hand-written. It re-exports the declarations of `dist/index.d.ts` and references `runes.d.ts` and `jsx.d.ts`, so `types: ["statosphere"]` (SPEC.md 5.2) loads the rune globals and the JSX types. The hand-written type files ship from `src/types/` because `tsc` does not copy `.d.ts` inputs. Compiled browser helpers are in `dist/client/`; the plugin resolves helper imports there. M0 step 1 confirms this layout with `examples/site`.

    *   Location: section 2 table. Add a row: "`src/types/index.d.ts` | M0 | The package's types entry: re-exports the public types and references `runes.d.ts` and `jsx.d.ts`".
    *   Open after this edit: confirmation that the layout resolves as described. Needs the M0 step 1 check.

### [R8] [`egm-implementation-readiness`, `egm-codebase-details`] - Severity: Medium (Major)

*   **Affected Scope:** [Lines 781-782](docs/designs/statosphere-1.0.md#L781-L782), [807-809](docs/designs/statosphere-1.0.md#L807-L809)
*   **Discrepancy Description:** `SPEC.md` section 24 says `jsx.d.ts` is generated "from web platform data". The plan generates it from TypeScript's DOM library and presents that as a choice `SPEC.md` leaves open. The DOM library lists script properties, not HTML attributes, so "lowercase HTML attribute names" is not a rule that produces the right names.
*   **Rationale:** `className` is `class`, `htmlFor` is `for`, `httpEquiv` is `http-equiv`. Non-attributes such as `innerHTML` would also be picked up.
*   ***AI Suggestion:*** PROPOSE FIX (partial)
*   ***Justification:*** Valid. I confirmed the `SPEC.md` sentence at line 1750. The edit keeps the DOM-library source, states the mapping, adds the exception table as a file and records the change to `SPEC.md` (in R18). The exception table's contents are open.
*   ***Proposed Edit:***
    *   Location: lines 781-782. Replace with:

        > *   Element and attribute types are generated from TypeScript's own DOM library through the TypeScript session, so no data package is needed. This changes SPEC.md section 24, which names web platform data as the source. The DOM library lists script properties, not HTML attributes, so the generator keeps a property only when it is writable and has a string, number or boolean type, lowercases its name, and then applies a hand-kept table of renames (`className` to `class`, `htmlFor` to `for`, `httpEquiv` to `http-equiv`, the ARIA properties to `aria-*`), additions (attributes with no property) and removals (properties that are not attributes, such as `innerHTML`). The output is checked in.

    *   Location: line 809. Replace the text with: "Reads TypeScript's DOM library through the session, applies the mapping and the exception table, and writes `jsx.d.ts`. Run by hand when the TypeScript version changes; CI fails if the checked-in file differs from a fresh run".
    *   Location: section 2 table. Add a row: "`scripts/jsx-attribute-exceptions.ts` | M0 | The hand-kept renames, additions and removals the generator applies".
    *   Open after this edit: the contents of the exception table, and whether the owner prefers to return to the `SPEC.md` source.

### [R9] [`egm-implementation-readiness`, `egm-codebase-details`] - Severity: Medium (Major)

*   **Affected Scope:** [Lines 933](docs/designs/statosphere-1.0.md#L933), [936](docs/designs/statosphere-1.0.md#L936), [983-984](docs/designs/statosphere-1.0.md#L983-L984)
*   **Discrepancy Description:** Node has two module hook APIs with different threading. The plan names neither, nor the URL scheme for in-memory files, nor how versions are kept apart.
*   **Rationale:** The choice changes `loader-hook.ts`, `worker.ts` and `src/test/hook.ts`, and may raise the minimum Node version.
*   ***AI Suggestion:*** PROPOSE FIX (partial)
*   ***Justification:*** Valid. The in-thread API fits the design, because the worker already holds the bundle bytes and the other API would need a channel to a loader thread. The version that introduced it is from memory (verify). Stages 5 and 8 recommend replacing the hook with a cache folder for the server bundle; if the owner takes that, this edit applies only to `src/test/hook.ts`.
*   ***Proposed Edit:***
    *   Location: line 933. Replace the text with: "The Node module hook a worker registers with `module.registerHooks` (synchronous, same thread; verify it is present in Node 22.18). `resolve` maps a bundle file to `stato-bundle://v<version>/<file>` and resolves every other specifier with Node's default resolver from the project folder. `load` returns the file's text from the worker's in-memory store. Each version has its own URL prefix, so versions never share a module".
    *   Location: line 984. Append: "; registered with the same API as the bundle loader hook".
    *   Open after this edit: confirmation of the API's availability and stability on the minimum Node version, and how stack traces from `stato-bundle:` URLs map back to source. Needs a check against Node's documentation.

### [R10] [`egm-implementation-readiness`] - Severity: Medium (Major)

*   **Affected Scope:** [Lines 834](docs/designs/statosphere-1.0.md#L834), [852](docs/designs/statosphere-1.0.md#L852), [873](docs/designs/statosphere-1.0.md#L873), [913](docs/designs/statosphere-1.0.md#L913)
*   **Discrepancy Description:** `SPEC.md` needs fixed lists of boolean attributes, void elements, URL attributes and event classes. No file holds them and no source is given.
*   **Rationale:** Two files would each invent a list, and the lists would differ.
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** Valid. One hand-kept file is the smallest answer, and the lists are short and stable.
*   ***Proposed Edit:***
    *   Location: section 4 table, after line 834.
    *   Change: add a row: "`src/compiler/html-tables.ts` | M0 | Hand-kept lists the emitters and render helpers share: void elements (SPEC.md 7.4), boolean attributes (7.3), URL attributes (21), and from M1 the non-bubbling, already-fired and passive events (9.2). Each list names the HTML specification section it was copied from".

### [R11] [`egm-implementation-readiness`] - Severity: Medium (Major)

*   **Affected Scope:** [Lines 856](docs/designs/statosphere-1.0.md#L856), [932-934](docs/designs/statosphere-1.0.md#L932-L934), [943](docs/designs/statosphere-1.0.md#L943)
*   **Discrepancy Description:** The id hash, its alphabet, its input string and the esbuild file-name patterns are not stated, though output must be byte-identical between builds.
*   **Rationale:** Path separators differ between Windows and Linux, so an unstated input string gives different ids on the two.
*   ***AI Suggestion:*** PROPOSE FIX (partial)
*   ***Justification:*** Valid. The path normalisation follows from the repeatable-output goal and can be stated now. The hash function, the alphabet and the name patterns are product decisions that `SPEC.md` 16.5 and 17.2 partly constrain; I did not choose them.
*   ***Proposed Edit:***
    *   Location: line 856. Replace the text with: "Component ids from a hash of path and name, with the collision rule (SPEC.md 16.5). The hash input is the module's path relative to the project root, with forward slashes on every platform, then `#`, then the export name".
    *   Open after this edit: the hash function, the id alphabet, and the esbuild `entryNames`, `chunkNames` and `assetNames` values that produce the names shown in `SPEC.md` 17.2. Needs the owner.

### [R12] [`egm-implementation-readiness`, `egm-style`] - Severity: Medium (Major)

*   **Affected Scope:** [Lines 820](docs/designs/statosphere-1.0.md#L820), [937](docs/designs/statosphere-1.0.md#L937), [955-957](docs/designs/statosphere-1.0.md#L955-L957)
*   **Discrepancy Description:** The pool size, the route-to-worker rule, the "silence" timeout and the watcher's batching window have no value. Preview level 2 in M0 depends on a manifest that arrives in M7.
*   **Rationale:** Each must be coded as a number or a rule.
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** Valid. Every number below is a starting value I chose so that the plan states one; none comes from a measurement.
*   ***Proposed Edit:***
    *   Location: line 937. Replace the text with: "Starts and ends workers. A build uses `os.availableParallelism() - 1` workers, at least one; dev uses one. Routes go to workers in turn, in route order, and all pages of a route go to the worker that ran its `paths`. Recycles the dev worker after 50 rebuilds, above 512 MB of heap, or when a request has had no answer for 30 seconds. Turns a worker crash or a 30-second timeout in a build into a build error naming the route. (The numbers are starting values.)"
    *   Location: line 957. Replace the text with: "Recursive file watching. Changes are collected for 50 ms after the first event and handled as one batch, with duplicates removed (starting value)".
    *   Location: line 955. Replace the text with: "A file server with host levels 0, 1 and 2 (SPEC.md 19.1), used by `stato preview`. In M0 level 2 adds the custom 404 page and gzip; headers and redirects arrive in M7 with the manifest".
    *   Location: line 820. Append: " (SPEC.md 19.1)".

### [R13] [`egm-implementation-readiness`, `egm-codebase-details`] - Severity: Medium (Major)

*   **Affected Scope:** [Lines 837](docs/designs/statosphere-1.0.md#L837), [868-889](docs/designs/statosphere-1.0.md#L868-L889), [927-949](docs/designs/statosphere-1.0.md#L927-L949), [979](docs/designs/statosphere-1.0.md#L979)
*   **Discrepancy Description:** Asset imports, `speculation`, `modulepreload`, `entry: "file"`, `$dev` removal, the `reflect` inline script, several server-variant outputs, the client output for control bindings, source packages and `--prune` have no owning file.
*   **Rationale:** A feature with no file is likely to be forgotten or put in two places.
*   ***AI Suggestion:*** PROPOSE FIX (partial)
*   ***Justification:*** Valid. I assigned each item to the listed file whose stated job is closest. These are placements, not designs. `--prune` has no definition of "unreferenced for that long" in either document, so it stays open; Stages 5 and 8 recommend removing deploy from 1.0.
*   ***Proposed Edit:***
    *   Location: line 837 (`plugin.ts`). Append: "; resolves imported assets to hashed URLs (SPEC.md 15.2); sets `$dev` to `false` in builds so esbuild removes its branches (SPEC.md 18.2); from M7 compiles source packages marked `"statosphere": true`".
    *   Location: line 939 (`finalise.ts`). Append: "; writes `modulepreload` links (SPEC.md 17.3); from M6 the blocking inline script for store `reflect` (SPEC.md 13.3); from M7 the `speculation` rules (SPEC.md 5.3)".
    *   Location: line 944 (`entry.ts`). Append: "; `entry: \"file\"` arrives in M7".
    *   Location: line 875 (`emit-server/markers.ts`). Append: "; from M3 `data-l` and the attributes for `use` and behaviours; from M4 `data-o`, `data-x` and control bindings; from M6 build-time context providers".
    *   Location: line 881 (`emit-client/bindings.ts`). Append: "; from M4 control bindings".
    *   Open after this edit: how `--prune <days>` measures "unreferenced for that long" (line 979). Needs the owner.

### [R14] [`egm-implementation-readiness`] - Severity: Medium (Major)

*   **Affected Scope:** [Lines 893-906](docs/designs/statosphere-1.0.md#L893-L906) (diagnostics table)
*   **Discrepancy Description:** The table says when each code's message file is created, not which file detects the code.
*   **Rationale:** Most codes have no detecting file named anywhere in the plan.
*   ***AI Suggestion:*** PROPOSE FIX (partial)
*   ***Justification:*** Valid. I mapped each code from its meaning in `SPEC.md` section 20 to the listed file whose stated job covers it. Four placements are less certain and are marked.
*   ***Proposed Edit:***
    *   Location: after line 906.
    *   Change: add:

        > Codes are listed in SPEC.md section 20. Each is detected in one file:
        >
        > | Detected in | Codes |
        > | --- | --- |
        > | `emit-server/jsx.ts` | 1010, 1011 |
        > | `analyse/components.ts` | 1001 |
        > | `analyse/captures.ts` | 1002, 1003, 1130, 1131, 1132, 1133, 1134 |
        > | `analyse/bindings.ts` | 1012, 1030 |
        > | `analyse/classify.ts` | 1031 |
        > | `analyse/state.ts` | 1100 to 1105 |
        > | `analyse/refs.ts` | 1110, 1111, 1112 |
        > | `analyse/events.ts` | 1200, 1201 |
        > | `analyse/load.ts` | 1210, 1410 |
        > | `analyse/lists.ts` | 1300, 1301, 1310, 1311, 1312 |
        > | `analyse/controls.ts` | 1142 |
        > | `analyse/live-props.ts` | 1140, 1141 |
        > | `analyse/context.ts` | 1400 |
        > | `analyse/stores.ts` | 1420 |
        > | `render/context.ts` (at render) | 1120, 1320, 2030, 2050 |
        > | `render/serialize.ts` (at render) | 2020, 3020 |
        > | `router/discover.ts` | 2001 |
        > | `build/worker.ts` | 2002, 2003 (to confirm) |
        > | `build/finalise.ts` | 2004 (to confirm) |
        > | `build/links.ts` | 2010 |
        > | `emit-server/lists.ts` output, at render | 2040, 3030 (to confirm) |
        > | `build/budgets.ts` | 2060 |
        > | `deploy/plan.ts` | 2070 |
        > | `build/csp.ts` | 3010 (to confirm) |
        > | `dev/browser/checks.ts` | 4001 to 4006 |

    *   Open after this edit: the four placements marked "to confirm".

### [R15] [`egm-implementation-readiness`, `egm-codebase-details`, `egm-style`] - Severity: Medium (Major)

*   **Affected Scope:** [Lines 995-996](docs/designs/statosphere-1.0.md#L995-L996), [1008-1021](docs/designs/statosphere-1.0.md#L1008-L1021)
*   **Discrepancy Description:** The two fixture tests arrive in M1 though M0 has fixtures. The one-file `trigger.tsx` shape cannot express codes that need several files, config or a browser. Expected files are named `.js` though the emitters write TypeScript. M2 and M8 are missing from the table without comment.
*   **Rationale:** M0 fixtures are unchecked for a milestone, and about fifteen codes cannot be tested in the stated shape.
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** Valid; each point is visible in the tables.
*   ***Proposed Edit:***
    *   Location: lines 995 and 996. Change **M1** to **M0** in both rows.
    *   Location: lines 1008-1010. Replace with:

        > Each feature folder holds `input.tsx` and the expected `server.ts`, `client.ts` and `page.html`. The expected files are the emitters' own output before esbuild, not minified, with build-mode ids. A static feature has no `client.ts`. `npm test -- --update-fixtures` rewrites them.
        >
        > A diagnostics folder has one of three shapes:
        >
        > *   **Single file** (the compile-time codes): `trigger.tsx` and `near-miss.tsx`.
        > *   **Project** (codes that need several files or config: `SS2001`, `SS2002`, `SS2003`, `SS2010`, `SS2060`, `SS2070`, `SS3010`): `trigger/` and `near-miss/`, each a small site with its own `stato.config.ts`.
        > *   **Browser** (`SS4001` to `SS4006`): `trigger.tsx` and `near-miss.tsx`, run by `test/browser/dev-checks.spec.ts` against `stato dev`.

    *   Location: fixtures table. Add a row after M1: "M2 | none; M2 adds no compiler feature". Add after M7: "M8 | none".
    *   Location: section 14 table. Add a row: "`test/browser/dev-checks.spec.ts` | M2 | Runs the browser-shaped diagnostics fixtures against `stato dev`".

### [R16] [`egm-implementation-readiness`, `egm-style`] - Severity: Medium (Major)

*   **Affected Scope:** [Lines 988-1004](docs/designs/statosphere-1.0.md#L988-L1004), [1089-1091](docs/designs/statosphere-1.0.md#L1089-L1091)
*   **Discrepancy Description:** Test rows list topics, not cases. Many parts have no test. No file measures the speed targets, and nothing generates the 200-component, 500-page site they are defined on. The measurement bullet has no threshold and no outcome. The parity test needs a browser but sits in a `node --test` file.
*   **Rationale:** The goals at lines 90-92 cannot be decided by anything in the plan.
*   ***AI Suggestion:*** PROPOSE FIX (partial)
*   ***Justification:*** Valid. The edit adds the missing files, moves the parity test, and gives the measurement bullet thresholds taken from the goals. Listing cases for every test file is the same work as R1's per-file detail and stays open with it. The byte figures are the ones the style reviewer read from `SPEC.md` 25.1; check them against that table when applying.
*   ***Proposed Edit:***
    *   Location: line 998. Replace the text with: "The change classifier; `paths` results reused across rebuilds and rerun after a recycle".
    *   Location: section 14 table. Add rows:
        *   "`test/browser/parity.spec.ts` | M2 | The parity test: the same pages from `stato dev` and from `stato preview` give the same DOM and the same behaviour"
        *   "`test/config.test.ts` | M0 | Defaults, unknown keys, wrong types; flag parsing"
        *   "`test/output.test.ts` | M0 | Head tag order, CSS order and per-page subset, the report; from M2 source maps; from M7 the policy tag, the manifest, budgets, inline-scripts mode, redirect stubs and `--emit` files"
        *   "`test/bench.test.ts` | M2 | Runs the edit loop and a full build on the generated site and compares with SPEC.md 25.3; not part of `npm test`"
        *   "`scripts/gen-bench-site.ts` | M2 | Writes a site of 200 components and 500 pages; reuses the spike's generator"
    *   Location: lines 1089-1091. Replace with:

        > *   **Measured at M1 and M2**: At M1, `test/sizes.test.ts` checks `Counter` and `Tabs` against their ceilings in SPEC.md 25.1. At M2, `test/bench.test.ts` checks that the time from a saved file to an updated browser is under 300 ms at the 95th percentile on the generated site of 200 components and 500 pages. If either fails, the matching goal and SPEC.md section 25 are revised, or the design is, before the next milestone starts.

    *   Open after this edit: the list of cases per test file.

### [R17] [`egm-implementation-readiness`, `egm-codebase-details`] - Severity: Medium (Major)

*   **Affected Scope:** [Lines 798](docs/designs/statosphere-1.0.md#L798), [1001](docs/designs/statosphere-1.0.md#L1001), [1084-1088](docs/designs/statosphere-1.0.md#L1084-L1088)
*   **Discrepancy Description:** The exit tests of M7 (a real bucket) and M8 (a new user) cannot "pass in CI". The two reference hosts are not present on Windows, where this repository is developed, and the CI image and install steps are not named.
*   **Rationale:** The browser tests would fail locally with no explanation, and two milestones have no reachable finish condition.
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** Valid. The platform is Windows per the environment and `SPEC.md` 28.2.
*   ***Proposed Edit:***
    *   Location: line 798. Replace the text with: "Runs on `ubuntu-latest` with the minimum Node version and the current one. Installs `busybox` with `apt-get`. Runs the build, the type check, the linter, the unit tests and the browser tests on each push. M1 adds the size test and M2 the parity test".
    *   Location: line 1001. Replace the text with: "Starts and stops `python3 -m http.server` and `busybox httpd -f -p <port>` on the build output of `examples/site`, each on a free port. When a host program is missing, as on Windows, its tests are skipped with a message that names the program; CI fails if either is skipped".
    *   Location: lines 1087-1088. Replace with: "**Per milestone**: each milestone is finished when its exit test in SPEC.md section 26 passes. For M0 to M6 that is a CI run. M7's deploy to a real bucket and M8's tutorial run by a new user are done by hand, and the result is recorded in the milestone's pull request."

### [R18] [`egm-codebase-details`, `egm-implementation-readiness`, `egm-style`] - Severity: Medium (Major)

*   **Affected Scope:** [Line 799](docs/designs/statosphere-1.0.md#L799) (`SPEC.md` (Modify))
*   **Discrepancy Description:** The plan departs from `SPEC.md` in more places than the six listed, and the row points at the whole Technical Plan.
*   **Rationale:** I confirmed four of the extra divergences in `SPEC.md`: line 238 (config loaded in "the same esbuild pass"), 1462 ("Two esbuild contexts"), 1750 (JSX types "from web platform data"), 1823 ("pins the beta").
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** Valid. The full fix also adds these rows to the table at lines 484-491, which is outside this range and is listed as a follow-up.
*   ***Proposed Edit:***
    *   Location: line 799. Replace the text with: "Applies the six changes in \"Changes this plan makes to SPEC.md\", and five more that this plan makes: 5.3, the config is bundled on its own, not in the site's esbuild pass; 18.1, three esbuild contexts, not two; 24, `jsx.d.ts` is generated from TypeScript's DOM library; 24, the repository tree gains `test/`, `scripts/`, `eslint-rules/` and `src/compiler/ts/`; 26, TypeScript is a range that admits the beta, not a pin. The edits are made on top of the uncommitted changes `SPEC.md` has today".
    *   Follow-up outside this range: add the same five rows to the table at lines 484-491 and change "six" to "eleven" there and at line 482.

### [R19] [`egm-style`] - Severity: Medium (Major)

*   **Affected Scope:** [Lines 769-770](docs/designs/statosphere-1.0.md#L769-L770), [798](docs/designs/statosphere-1.0.md#L798)
*   **Discrepancy Description:** "Later milestones extend it" does not say which files or which milestones.
*   **Rationale:** A reader cannot tell which files are finished in their creation milestone.
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** Valid. Both sentences are replaced by the edits in R1 (intro paragraph) and R17 (line 798). The R13 edits add the later milestone to the rows that were missing it.
*   ***Proposed Edit:***
    *   Location: lines 769-770 and 798.
    *   Change: none beyond R1, R13 and R17.

### [R20] [`egm-style`] - Severity: Medium (Major)

*   **Affected Scope:** [Lines 852](docs/designs/statosphere-1.0.md#L852), [856](docs/designs/statosphere-1.0.md#L856), [879](docs/designs/statosphere-1.0.md#L879), [882](docs/designs/statosphere-1.0.md#L882), [912-915](docs/designs/statosphere-1.0.md#L912-L915), [962](docs/designs/statosphere-1.0.md#L962), [994](docs/designs/statosphere-1.0.md#L994), [1000](docs/designs/statosphere-1.0.md#L1000)
*   **Discrepancy Description:** Rows name a rule or check by a short label with no `SPEC.md` section.
*   **Rationale:** A reader cannot tell what the file must do. Stage 6 raised the same point.
*   ***AI Suggestion:*** PROPOSE FIX (partial)
*   ***Justification:*** Valid. I added a section number where the `SPEC.md` heading list makes the home of the rule clear. For "the ownership check", "the branch flag", "the parent marker" and "state freezing" I could not place the rule from headings alone and did not guess.
*   ***Proposed Edit:***
    *   Location: lines 852 and 882. Change "already-fired checks" and "already-fired calls" to add "(SPEC.md 9.2)".
    *   Location: line 879. Change "the attach order" to "the attach order (SPEC.md 10.2)".
    *   Location: line 915. Change "the replace-by-identity rule" to "the replace-by-identity rule (SPEC.md 6.4)".
    *   Location: line 912. Change "the branded \"already HTML\" value" to "the value type that marks a string as already HTML, which `raw()` and rendered children return (SPEC.md 7.4)".
    *   Location: line 994. Change "no stray reserved attribute" to "no reserved attribute (SPEC.md 7.5) on an element the compiler did not mark".
    *   Location: line 1000. Change "the bucket refusal" to "the `SS2070` refusal".
    *   (Lines 820, 856 and 955 are covered by R12 and R11.)
    *   Open after this edit: section numbers for "the ownership check" (879), "the branch flag" and "the parent marker" (914) and "state freezing" (962).

### [R21] [`egm-implementation-readiness`, `egm-codebase-details`] - Severity: Medium (Major)

*   **Affected Scope:** [Line 832](docs/designs/statosphere-1.0.md#L832) (`session.ts`)
*   **Discrepancy Description:** "Restart after a crash" has no retry count and no outcome when the retry fails.
*   **Rationale:** Stage 7 (C13) found that a request which crashes the compiler every time loops forever. `SPEC.md` 28.2 records such a request.
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** Valid. One retry ends the loop; Stage 8 (finding 8) advised against a larger mechanism.
*   ***Proposed Edit:***
    *   Location: line 832. Replace "restart after a crash" with "after the child process exits, one restart and one repeat of the request; a second exit on the same request is an error that names the file".
    *   Follow-up outside this range: lines 277-279 state the unlimited rule and need the same change.

### [R22] [`egm-implementation-readiness`, `egm-codebase-details`] - Severity: Medium (Major)

*   **Affected Scope:** [Lines 792](docs/designs/statosphere-1.0.md#L792), [1000](docs/designs/statosphere-1.0.md#L1000), [1004](docs/designs/statosphere-1.0.md#L1004)
*   **Discrepancy Description:** No version range for `esbuild`, Playwright, ESLint or typescript-eslint; the Playwright browsers are not named; how the deploy test replaces the AWS CLI is not stated.
*   **Rationale:** Two installs months apart would get different tools.
*   ***AI Suggestion:*** PROPOSE FIX (partial)
*   ***Justification:*** Valid. I did not write version numbers, because I cannot check current releases from here and an invented range is worse than a stated gap. The Playwright package name is covered in R6.
*   ***Proposed Edit:***
    *   Location: line 980 (`src/deploy/s3.ts`). Append: "; takes the function that starts the process as a parameter, so the test passes a recorder".
    *   Location: line 1004. Replace the text with: "Runs Chromium, Firefox and WebKit against the two reference hosts".
    *   Open after this edit: version ranges for `esbuild`, `@playwright/test`, ESLint and typescript-eslint. Needs the owner at M0 step 1; record the installed versions in line 792 then.

### [R23] [`egm-codebase-details`] - Severity: Low (Nit)

*   **Affected Scope:** [Lines 768-769](docs/designs/statosphere-1.0.md#L768-L769)
*   **Discrepancy Description:** "The repository today holds only `SPEC.md` and `LICENSE`" is true of tracked files only.
*   **Rationale:** The working tree also holds the design, a draft and the review reports.
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** Covered by the R1 intro edit ("The tracked files today are...").
*   ***Proposed Edit:***
    *   Location: line 796 (`.gitignore`). Append: "; the review reports at the repository root are not ignored and are committed or deleted by hand".

### [R24] [`egm-implementation-readiness`, `egm-codebase-details`] - Severity: Low (Nit)

*   **Affected Scope:** [Lines 1027](docs/designs/statosphere-1.0.md#L1027), [1055](docs/designs/statosphere-1.0.md#L1055)
*   **Discrepancy Description:** How `examples/site` depends on the local package and on `examples/ui-kit` is not stated.
*   **Rationale:** It decides how CI installs the example before the browser tests.
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** A one-clause fix that removes a CI question.
*   ***Proposed Edit:***
    *   Location: line 1027. Replace "Depends on the local package" with "Depends on the package as `file:../..` and, from M7, on the kit as `file:../ui-kit`; CI runs `npm install` in this folder after the root build".

### [R25] [`egm-codebase-details`, `egm-style`] - Severity: Low (Nit)

*   **Affected Scope:** [Lines 793](docs/designs/statosphere-1.0.md#L793), [1078-1080](docs/designs/statosphere-1.0.md#L1078-L1080)
*   **Discrepancy Description:** `npx eslint .` has no ignore list and would lint `dist/`, `fixtures/` and `examples/`.
*   **Rationale:** `fixtures/` holds deliberately invalid code.
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** Without it the lint step fails on the first diagnostics fixture.
*   ***Proposed Edit:***
    *   Location: line 793. Insert before the last clause: "ignores `dist/`, `fixtures/` and `examples/`;".
    *   Location: lines 1078-1080. Replace "`npx eslint .` reports nothing" with "`npm run lint` exits with no errors and no warnings".

### [R26] [`egm-implementation-readiness`] - Severity: Low (Nit)

*   **Affected Scope:** [Line 825](docs/designs/statosphere-1.0.md#L825) (`config/load.ts`)
*   **Discrepancy Description:** How the bundled config is imported is not stated.
*   ***AI Suggestion:*** DECLINE
*   ***Justification:*** Depends on the hook decision in R9 and on the cache-folder question from Stage 5. Decide it with those.

### [R27] [`egm-implementation-readiness`] - Severity: Low (Nit)

*   **Affected Scope:** [Lines 815](docs/designs/statosphere-1.0.md#L815), [818](docs/designs/statosphere-1.0.md#L818)
*   **Discrepancy Description:** Exit code values are not given, and `stato check` does not say which TypeScript reports diagnostics.
*   ***AI Suggestion:*** DECLINE
*   ***Justification:*** Small, and the second half is a product question for `SPEC.md` 5.4, not for this plan.

### [R28] [`egm-style`] - Severity: Low (Nit)

*   **Affected Scope:** all seventeen tables
*   **Discrepancy Description:** The column header "What and why" promises a reason the cells do not give.
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** One replacement across the range.
*   ***Proposed Edit:***
    *   Location: every table header in lines 790-1061.
    *   Change: "What and why" becomes "Purpose".

### [R29] [`egm-style`] - Severity: Low (Nit)

*   **Affected Scope:** [Lines 1001](docs/designs/statosphere-1.0.md#L1001), [1002](docs/designs/statosphere-1.0.md#L1002), [1056](docs/designs/statosphere-1.0.md#L1056), [1090](docs/designs/statosphere-1.0.md#L1090)
*   **Discrepancy Description:** "Example site" and "reference site" both mean `examples/site`.
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** The Goals and the section heading use "reference site".
*   ***Proposed Edit:***
    *   Location: lines 1002 and 1056. Change "the example site" to "the reference site". (Lines 1001 and 1090 are replaced by R17 and R16.)

### [R30] [`egm-style`] - Severity: Low (Nit)

*   **Affected Scope:** headings at [788](docs/designs/statosphere-1.0.md#L788), [801](docs/designs/statosphere-1.0.md#L801), [986](docs/designs/statosphere-1.0.md#L986), [1023](docs/designs/statosphere-1.0.md#L1023), [1058](docs/designs/statosphere-1.0.md#L1058)
*   **Discrepancy Description:** Five headings name one folder while their tables hold files from others.
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** Heading-only change.
*   ***Proposed Edit:***
    *   "1. Repository root" becomes "1. Repository root, `eslint-rules/` and `.github/`".
    *   "2. `src/` top level and `src/types/`" becomes "2. `src/` top level, `src/types/` and its generator".
    *   "14. `test/`: the framework's own tests" becomes "14. `test/` and `playwright.config.ts`: the framework's own tests".
    *   "16. `examples/site/`: the reference site" becomes "16. `examples/`: the reference site and its source package".
    *   "17. `docs/`" becomes "17. `docs/` and its generator".

### [R31] [`egm-style`] - Severity: Low (Nit)

*   **Affected Scope:** [Lines 794](docs/designs/statosphere-1.0.md#L794), [999](docs/designs/statosphere-1.0.md#L999)
*   **Discrepancy Description:** "The two allowed `WeakMap`s" does not say which.
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Proposed Edit:***
    *   Location: line 794. Change "beyond the two allowed `WeakMap`s" to "beyond the one `WeakMap` each in `props.ts` and `context.ts`".

### [R32] [`egm-style`] - Severity: Low (Nit)

*   **Affected Scope:** [Lines 1081-1083](docs/designs/statosphere-1.0.md#L1081-L1083)
*   **Discrepancy Description:** "Every reference component has a byte ceiling" leaves out helpers and page entries, which `SPEC.md` 25.1 also limits.
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Proposed Edit:***
    *   Location: line 1083. Change "every reference component has a byte ceiling" to "every artefact listed in SPEC.md 25.1 has a size test".

### [R33] [`egm-style`] - Severity: Low (Nit)

*   **Affected Scope:** [Line 844](docs/designs/statosphere-1.0.md#L844)
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Proposed Edit:*** Change "Every emitter and test reads these" to "The emitters and the fixture tests read these".

### [R34] [`egm-style`] - Severity: Low (Nit)

*   **Affected Scope:** [Line 994](docs/designs/statosphere-1.0.md#L994)
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Proposed Edit:*** Change "two builds identical" to "two builds byte-identical".

### [R35] [`egm-style`] - Severity: Low (Nit)

*   **Affected Scope:** [Line 1030](docs/designs/statosphere-1.0.md#L1030)
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Proposed Edit:*** Change "Proves `public/` is copied unchanged" to "Lets the build test check that `public/` is copied unchanged".

### [R36] [consolidation note] - Severity: Low (Nit)

*   **Affected Scope:** [Lines 897-906](docs/designs/statosphere-1.0.md#L897-L906)
*   **Discrepancy Description:** Two reviewers counted the diagnostic codes differently (56 and 58).
*   ***AI Suggestion:*** DECLINE
*   ***Justification:*** Checked. The plan's table lists 58 codes (7 + 19 + 4 + 7 + 7 + 5 + 6 + 3). `SPEC.md` section 20 lists 52 and section 18.4 adds the six `SS4xxx` codes. The table is complete; no change is needed.

### [R37] [`egm-implementation-readiness`] - Severity: Low (Nit)

*   **Affected Scope:** [Line 1004](docs/designs/statosphere-1.0.md#L1004)
*   **Discrepancy Description:** The Playwright browser list is not named.
*   ***AI Suggestion:*** DECLINE
*   ***Justification:*** Covered by the R22 edit to the same line.

### [R38] [`egm-implementation-readiness`] - Severity: Low (Nit)

*   **Affected Scope:** [Lines 807](docs/designs/statosphere-1.0.md#L807), [1068-1070](docs/designs/statosphere-1.0.md#L1068-L1070)
*   **Discrepancy Description:** Whether generated files are checked in, and when their scripts run, is not stated.
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** `SPEC.md` line 1750 says `jsx.d.ts` is checked in. The R8 edit covers it; this adds the same statement for the diagnostics page.
*   ***Proposed Edit:***
    *   Location: line 1070. Append: "; the output is checked in, and CI fails if it differs from a fresh run".
