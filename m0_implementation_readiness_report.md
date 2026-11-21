# Implementation Readiness Report: M0 milestone file, Stage 9, round 1

- **Target:** `docs/milestones/m0-static-build.md`, DetailedRange lines 1-274 (the whole file)
- **Preset:** Implementation plan only
- **GoldfishContext:** none. Reviewers read the files the target names: `SPEC.md`, `docs/designs/statosphere-1.0.md`, `scripts/spike/`.
- **Reviewers (each in a fresh context, run in parallel):**

| Reviewer | Standard | Status | Raw findings |
| --- | --- | --- | --- |
| `egm-implementation-readiness` (ir) | `implementation-readiness-standard.md` | completed | 2 Blocker, 17 Major, 7 Nit |
| `egm-codebase-details` (cd) | `implementation-readiness-standard.md` | completed | 3 Blocker, 23 Major, 7 Nit |
| `egm-style` (st) | persona rules only | completed | 0 Blocker, 5 Major, 15 Nit |

The codebase reviewer's summary line said 21 Major; its report lists 23 (M1 to M23). All 23 are kept here.

No reviewer ran a command. Findings that rest on tool behaviour and not on a run are marked **not run**; check each before acting on it.

**Verdict: not ready. The round is not clean.** After merging duplicates there are 4 Blockers, 22 Majors and 12 Nits. The file list, the task order and the test lists hold up: the codebase reviewer checked the quoted SPEC rows, the closed-questions table, the seven diagnostic codes and the target table against their sources and found them accurate. The gaps are of three kinds:

1. **Decisions left to the implementer.** The shape of the emitted server code, the render helper signatures, most internal interfaces, and several behaviours `SPEC.md` does not state (`urls: "file"` outputs, the `SS1010` name table, preview defaults, the report format). The milestone file says it never introduces a decision, so these belong in `SPEC.md` or the design first.
2. **Ordering that cannot end green.** Diagnostics are added before the registry, the diagnostics test and the build exist; `npm run verify` is claimed green in tasks where the build or the browser step fails as configured.
3. **Contradictions.** `$id()` is both required and refused; a build test expects incremental writes from a cache the build deletes; SPEC 26 puts two M0 scope items in M7.

Finding ids are `<reviewer>-1-<n>`, where `<n>` is the reviewer's own label. Consolidated ids are `C1` to `C38`.

---

## Blockers

### C1. The emitted server code and the render helpers have no contract, but task 7 hand-writes expected files of them
- **Lines:** 118, 187, 191-195
- **Raw:** ir-1-B1, cd-1-M4 (first half)
- Task 7.1 adds four feature folders with hand-written `server.ts` and `page.html` before the emitter exists. No document fixes:
  - the exported names and signatures of `src/render/html.ts`, `attributes.ts`, `context.ts`, `head.ts`, `raw.ts`;
  - the import specifier emitted code uses for them, given packages are external and the `exports` map has only `.` and `./jsx-runtime`;
  - the name, type and position of the hidden render-context parameter;
  - how `$id()` and `<Head>` compile to calls on the context, and how `<Head>` children keep an identity when `Usage.head` is a string;
  - how awaited children are written;
  - the literal head placeholder that `emit-server/head.ts` writes and `finalise.ts` searches for.
- **Why it blocks:** the fixtures freeze these choices as reviewed output, and a milestone file may not make them.
- **Direction:** add a "render helpers and emitted code" contract to the design, with one worked `input.tsx` to `server.ts` to `page.html` example.

### C2. Diagnostics are added before the files, the test and the build they need
- **Lines:** 173, 191-192, 196, 217, 224, 228, 231
- **Raw:** ir-1-B2, cd-1-B2
- Task 5.3 adds `SS2001` through `/add-diagnostic`, which needs `src/compiler/diagnostics/index.ts` and `test/diagnostics.test.ts`. Both arrive in task 7.
- `SS2001`, `SS2002`, `SS2003`, `SS2004` and `SS2010` are project fixtures. Running one needs a whole build, and `src/build/index.ts` arrives in task 11.3.
- Tasks 5, 7 and 10 therefore cannot each end with `npm run verify` green and their fixtures in place.
- **Direction:** move the diagnostics registry and test before task 5 and state what the project runner calls at each stage, or defer the project fixture folders to task 11 and say so.

### C3. `$id()` is in scope, but every module with a rune call is refused
- **Lines:** 24, 36, 116, 148, 185, 195, 201
- **Raw:** cd-1-B1, ir-1-M9
- Task 7.5 refuses "a module that contains a rune call". The design lists `$id` as a rune, and `fixtures/async-children/` must compile a module that calls it.
- `src/types/runes.d.ts`, which declares `$id`, is an M1 file. In M0 the call has no declaration.
- Task 8.3 writes `src/types/index.d.ts` "in the layout the spike checked". The spike's file starts with `/// <reference path="./runes.d.ts" />`, a file M0 does not create.
- **Why it blocks:** the gate row "Feature fixtures 4 of 4" cannot pass as written.
- **Direction:** list the runes the refusal covers, say where `$id` is declared in M0, and say what `index.d.ts` references until M1.

### C4. The worker protocol cannot give a non-HTML route what SPEC 6.5 requires
- **Lines:** 218, 223, 236
- **Raw:** cd-1-B3, ir-1-M4 (part)
- SPEC 6.5 passes `{ routes, site }`, with every built page in `routes`. The design's protocol has `{ id; kind: "renderFile"; route: string }` and nothing else.
- With several workers, the params of a dynamic route exist only in the worker that ran its `paths` and in the main process. The worker rendering `sitemap.xml.ts` cannot learn them.
- The protocol also has no channel for `site`, `base` or `urls`, which the URL helper needs in the worker. The shape of a `routes` entry is stated nowhere.
- **Why it blocks:** the browser check "`/sitemap.xml` lists every page" cannot pass, and changing a contract is a design change.

---

## Major

### C5. `urls: "file"` output names and link forms are not defined
- **Lines:** 23, 45-56, 165, 183 · **Raw:** ir-1-M8, cd-1-M1
- SPEC 6.1 has only the `urls: "directory"` column; 5.3 gives one file-mode example, `about.html`. No source states the output for `index.tsx`, `blog/index.tsx`, a catch-all or `404.tsx`, or the link form for `/` and `/blog/`.
- This is a behaviour question `SPEC.md` does not answer. Line 7 says such a question stops the milestone, yet the open-questions section does not list it.

### C6. SPEC section 26 puts `urls: "file"` and the report in M7
- **Lines:** 13, 23, 28, 125 · **Raw:** cd-1-M2
- The plan builds both in M0, following the design. The design's "Changes this plan makes to SPEC.md" has no row for either move, so task 1.1 leaves SPEC 26 contradicting the milestone.

### C7. Task 1 does not say what text to write, and its check contradicts its own entries
- **Lines:** 125-127 · **Raw:** cd-1-M3, cd-1-M23, ir-1-N3, st-1-M5 (part)
- The design's rows give intent, not replacement text. Removing `stato deploy` touches places no row names: the `deploy` option in 5.3, a sentence in 19.3, the `deploy/` folder in the section 24 tree, and the M7 and M8 exit tests. Rewording an exit test is an owner decision.
- Task 1.1 wants a 28.2 entry per row; task 1.3 wants a search for `stato deploy`, `SS2070` and "pins the beta" to find nothing. An entry recording those removals contains the strings.
- `ESLint` does not occur in `SPEC.md` today, so that part of the check proves nothing.
- "The house files" is undefined. Seven untracked files sit at the root (six review reports and `design_draft.md`); the plan does not say whether they are committed or deleted.

### C8. `npm run verify` cannot be green in tasks 2 to 11 as configured
- **Lines:** 122, 131-132, 187, 237 · **Raw:** ir-1-M1, ir-1-M2, cd-1-M12, st-1-M3, cd-1-N4
- The root `tsconfig.json` references `src/client/tsconfig.json` from task 2, but that project has no source file until task 6.2. `tsc --build` on a project with no inputs is an error (**not run**).
- `playwright test` exits non-zero when it finds no tests unless `--pass-with-no-tests` is given, and `playwright.config.ts` arrives in task 12 (**not run**).
- Line 122 says every task runs test-first and ends green, then narrows it to tasks 3 to 13. Task 1 has no code, and task 2 has no stated checkpoint.

### C9. `@types/node` is not an allowed dependency, and the build probably needs it
- **Lines:** 131-132 · **Raw:** cd-1-M11 · **not run**
- The dev dependencies are Playwright and Biome and nothing more. Strict `tsc --build` over code that imports `node:fs`, `node:worker_threads` and `node:http` needs Node's type declarations, which TypeScript does not ship. The spike never type-checked Node code.
- If right, task 2 stops at the first build on a question only the owner can answer. Settle it before approval; one `tsc` run in the spike folder answers it.

### C10. The CI workflow as listed cannot run the tests
- **Lines:** 134, 136, 251-259 · **Raw:** ir-1-M3, cd-1-M13, ir-1-N4
- No step installs the Playwright browsers.
- The design says CI runs `npm install` in `examples/site` after the root build, but the build is inside `verify`, so the install has no place.
- Nothing says who builds `examples/site` for `test/invariants.test.ts`, which runs before the browser step.
- `npm ci` needs `package-lock.json`, which is not a target file.
- Task 2.7 needs a manually triggered workflow for the spike. No workflow file, trigger, weights or steps are given.

### C11. Most internal interfaces of the build are undefined
- **Lines:** 160-161, 172, 204-223, 229 · **Raw:** ir-1-M4, cd-1-M4 (second half)
- The design has five contracts (session, splice, diagnostics, plugin names, protocol). Left open: the `Route` and config types; the exports of `load.ts` and `validate.ts`; what `stato:render-entry` exports and where layouts are composed; the signature of `build()`; `PageProps`, `LayoutProps`, `Children`; how source positions in `Usage.links` reach a run-time URL helper.
- Two tests need options no config key provides: the worker count (line 222) and the worker timeout (line 221).

### C12. How the fixture test produces `page.html` is not stated
- **Lines:** 118, 191 · **Raw:** cd-1-M5
- The plugin, the server build and the workers arrive in tasks 9 and 10, but task 7's test must render each fixture. Nothing says how `server.ts` is executed, which export is rendered, or with which props.
- `fixtures/head/` needs a root layout and two components in one `input.tsx`; nothing says which is the root layout.
- The design says server modules never run in the main process. The plan does not say whether the test is an exception.

### C13. No task makes emitted code record stylesheet use, and the CSS order rules are open
- **Lines:** 193, 209-211, 219 · **Raw:** ir-1-M6, cd-1-M6
- SPEC 15.1 makes a stylesheet needed "when a component from that module renders on that page". That is render-time information; task 7.3 does not mention writing it. If emit-server does it, the hand-written `server.ts` files of task 7 change.
- Also open: how import order is derived, what "ties broken by path" compares, how CSS entries are formed per layout chain, the stylesheet file-name pattern.

### C14. Asset output is unspecified, and the link check would refuse imported assets
- **Lines:** 112, 208, 211, 228 · **Raw:** ir-1-M7, cd-1-M8
- Not stated: how an asset gets from the cache folder to `outDir/<assetsDir>/`, the `assetNames` pattern, how `base` and `assetsDir` form the URL, the file-name patterns for server modules.
- SPEC 6.6 fails an internal `href` or `src` that matches "no route, public file or redirect". An emitted asset URL matches none. The plan does not add emitted assets to the allowed set, and is silent on fragments, query strings, `base`-prefixed links and `404.html`.

### C15. The incremental-write test contradicts the cache folder's lifetime
- **Lines:** 205-206, 228-229 · **Raw:** ir-1-M5, cd-1-M20 (part), ir-1-N7
- Line 206 expects a second build to write files "for that module and its importers only". Line 228 expects the cache folder to be gone after a build. A second `stato build` starts empty.
- The test needs a named API that keeps the store open across two server builds, or it moves to M2.
- Also open: the extension of cache files and how Node loads them as ES modules; where the fresh output folder lives and how a non-empty `outDir` is swapped on Windows.

### C16. `--update-fixtures` has no stated path into the test
- **Lines:** 191 · **Raw:** ir-1-M17, cd-1-M20 (part) · **not run**
- `npm test -- --update-fixtures` appends the flag after the pattern of `node --test "test/*.test.ts"`, where it may be read as a file pattern and not reach the test process. State the mechanism (environment variable or `process.argv`).

### C17. The JSX type generator and its test need calls the session does not have
- **Lines:** 199-201 · **Raw:** ir-1-M10, cd-1-M10
- The generator reads the DOM library "through the session", but the contract has only `tree`, `types`, `typeToString`, `changed` and `close`. Listing an interface's members and their writability is not among them; `queries.ts` is M1.
- The type-check test needs compiler diagnostics, which the session does not expose. The plan does not say whether the test spawns `tsc`.
- The exception table is given only by example. SVG and MathML elements, and the types of `key`, `ref`, `use`, `load` and `on*`, are not addressed.

### C18. Test sites in a temporary folder cannot resolve `statosphere`
- **Lines:** 139, 164, 204 · **Raw:** ir-1-M11, cd-1-M14 (part)
- These sites import from `statosphere`, and packages are external in the server build. The plan does not say where the temporary folder lives, how the package is linked into it, or whether the tests need `dist/` first.
- Five test files build such sites; no shared helper is in the target files.

### C19. Two session tests have no way to cause their failure
- **Lines:** 144-145 · **Raw:** ir-1-M12, cd-1-M17
- The `Session` interface exposes no process handle, so the test cannot kill the child. Nothing lets a test make one request fail twice.
- "An error that names the file" is undefined for `types(nodes)` and `changed(files)`, which take no single file.

### C20. `SS2004` detection covers one of three cases
- **Lines:** 111, 194, 228 · **Raw:** ir-1-M13, cd-1-M7
- SPEC 6.3 refuses a root layout missing `<html>`, `<head>` or `<body>`. The plan detects "no head placeholder", which catches only a missing `<head>`.
- Open: where the placeholder goes when charset or viewport is absent or reordered; what happens when `<head>` is in a component the layout calls; how emit-server, working from the syntax tree alone, knows a module is the root layout.
- Line 111 calls the fixture "Project", but the design's project list does not include `SS2004`.

### C21. The `SS1010` name table and six of seven near misses are undecided
- **Lines:** 106-112 · **Raw:** ir-1-M16, cd-1-M9
- `SPEC.md` names only `className` and `htmlFor`. Whether `tabIndex`, `maxLength`, `httpEquiv` and similar are `SS1010`, and whether the rule applies to component props, is open. The message must name the HTML attribute, which needs a table.
- Only `SS2010` has its near miss described.

### C22. Config, CLI, preview and report behaviour gaps
- **Lines:** 152-161, 227-230, 236 · **Raw:** ir-1-M14, ir-1-M15, cd-1-M18, ir-1-N2
- `csp`, `budgets` and `load` have object defaults, so "a non-default value" is undefined for them. `esbuildPlugins` is accepted but neither wired nor tested.
- `main.ts` is written in task 4; `build.ts` and `preview.ts` arrive in task 11. What `stato build` does in between, and what M0 does for `dev`, `check` and `explain`, is not stated. `--sourcemap` is absent from the flag test.
- `stato preview` has no default port, host or level, no MIME table, no path confinement rule, no behaviour when `404.html` is absent, and no unit test.
- The report has no JSON schema, no text layout and no stated destination for `--report json`.

### C23. Router rules are left open
- **Lines:** 164-172 · **Raw:** cd-1-M19, ir-1-M8 (part)
- Not stated: the sort key behind stable route order; what "the same route" covers for `SS2001` (`about.tsx` against `about/index.tsx`, `[slug].tsx` against `[id].tsx`); a static route and a dynamic instance with the same output file.
- SPEC 6.2 percent-encodes file names. A file server decodes the request path before lookup, so a file literally named with `%C3%A9` would not be found. This needs the owner.

### C24. The target file list is incomplete and some paths are ambiguous
- **Lines:** 73-98 · **Raw:** cd-1-M14, st-1-M4
- No row for `scripts/spike/README.md` (modified by task 2.7), `package-lock.json`, or a spike workflow file.
- `docs/code-notes.md` is listed but is not a row of the design's table, so line 73 is untrue for it.
- Line 97 shortens paths under `examples/site/`: `tsconfig.json` and `src/site.css` read as repository-root paths. Line 96 mixes full and bare folder names in one cell.

### C25. Three invariants have no guard test, and one conflicts with the reference stylesheet
- **Lines:** 133, 235, 262-263 · **Raw:** cd-1-M15, cd-1-M16, cd-1-M21
- The restricted-imports rule goes through `/add-invariant`, which requires a guard test in `test/lint-rule.test.ts`, an M5 file. The plan does not say whether the rule covers `typescript/ast`, `typescript/sync` and `import type`, or that node types are re-exported from `src/compiler/ts/`.
- The design promises a test that fails on any extra `dependencies` entry. No M0 task writes it.
- "No reserved attribute appears" over the build output fails on `examples/site/src/site.css`, which the design says holds the `data-enhanced` rules. The design's wording is narrower: "on an element the compiler did not mark".

### C26. The timing checks do not say what is measured, where, or on which machine
- **Lines:** 63, 136, 241-242, 265-266 · **Raw:** st-1-M1, st-1-M2, cd-1-M22, ir-1-N5, st-1-N5
- Line 63 closes "whether the dev worker meets 300 ms" with "50 to 56 ms for its share". The spike README says that figure covers rebuild, load and render on one Windows machine and excludes TypeScript analysis, the client and CSS builds and the HTML diff. "Closed" claims more than the source.
- The 100 ms threshold names no quantity. Task 2.7 stops on "slower than 100 ms"; the gate expects "under 100 ms", so exactly 100 ms passes one and fails the other.
- The 20 s check is walked "on the CI run", but no CI step builds the bench site, and SPEC 25.3 measures "on a current laptop". The spike's generator writes hand-made server modules, not a StatoSphere site, so "from the spike's generator" is close to a rewrite.

---

## Nits

| Id | Lines | Finding | Raw |
| --- | --- | --- | --- |
| C27 | 130, 135, 160 | Task 2.6 adds `defineConfig` in `src/index.ts`; its home `src/config/define.ts` arrives in task 4.2 | ir-1-N1 |
| C28 | 131-133 | `erasableSyntaxOnly` and `verbatimModuleSyntax` are not in the design; `module`, `target`, `outDir`, `composite` are unstated; `engines.node` is `>=22.18` in the design and "22 or later" in SPEC 24; no Playwright version | cd-1-N2, cd-1-N3, ir-1-N6 |
| C29 | 134, 252 | "The current release" of Node depends on the reading date; name the selector or version | st-1-N4, cd-1-M13 (part) |
| C30 | 199 | The type test uses `data-x` as a free `data-*` attribute, but `data-x` is reserved in SPEC 7.5 | cd-1-N1 |
| C31 | 236-237 | "CI fails on a skip" names no mechanism; who starts `stato preview --level 2` in a spec that runs per host is not stated; the design's three browsers are not mentioned | cd-1-N5, ir-1-M14 (part) |
| C32 | 133, 148 | The design's contract comment calls `session.ts` the only file that imports `typescript`; `nodes.ts` must too | cd-1-N6 |
| C33 | 195 | Handling of `ref`, `use`, `load` and `key` in a static M0 module is not stated | cd-1-N7 |
| C34 | 122, 133, 173, 240, 242, 268-270 | `/implement-task`, `/add-diagnostic`, `/add-invariant`, `/keep-architecture-updated`, "walk the gate", "frozen" are used with no pointer to where they are defined | st-1-M5 (part), st-1-N15 |
| C35 | 13, 47-56 | The objective is stated three times; "In the words of" introduces text that is not verbatim; "Not needed here" is repeated ten times, and rows 6 and 7 follow it with what M0 does, not a reason | st-1-N1, st-1-N2 |
| C36 | 30, 36, 96, 113-118, 148, 195, 261 | One concept, several names: "fixture folders", "feature folders", "feature fixtures"; "a rune or an `on*` handler", "rune calls", "a rune call or an `on*` attribute". Line 30 says four fixture folders; line 96 creates eleven | st-1-N9, st-1-N10 |
| C37 | 32, 98, 102, 131-132, 139, 204, 221 | Vague or unlisted items: "the first bullets", "the six scripts", "a small project", "a short limit"; "shape" and "near miss" used before they are explained | st-1-N6, st-1-N11, st-1-N12, st-1-N13 |
| C38 | 58, 66, 122, 147, 161, 195, 222, 251-253, 265 | Sentences that need a second reading: "two builds with one worker and with four"; "5 HTML pages, `404.html`" (is 404 one of the five?); "on `parseArgs`"; "a plain error"; "green" beside "passes"; the four-fragment Check cell on line 265 | st-1-N3, st-1-N7, st-1-N8, st-1-N14 |

---

## Traceability

| Raw finding | Consolidated |
| --- | --- |
| ir-1-B1 | C1 |
| ir-1-B2 | C2 |
| ir-1-M1, M2 | C8 |
| ir-1-M3 | C10 |
| ir-1-M4 | C11, C4 |
| ir-1-M5 | C15 |
| ir-1-M6 | C13 |
| ir-1-M7 | C14 |
| ir-1-M8 | C5, C23 |
| ir-1-M9 | C3 |
| ir-1-M10 | C17 |
| ir-1-M11 | C18 |
| ir-1-M12 | C19 |
| ir-1-M13 | C20 |
| ir-1-M14, M15 | C22, C31 |
| ir-1-M16 | C21 |
| ir-1-M17 | C16 |
| ir-1-N1 | C27 |
| ir-1-N2 | C22 |
| ir-1-N3 | C7 |
| ir-1-N4 | C10 |
| ir-1-N5 | C26 |
| ir-1-N6 | C28 |
| ir-1-N7 | C15 |
| cd-1-B1 | C3 |
| cd-1-B2 | C2 |
| cd-1-B3 | C4 |
| cd-1-M1 | C5 |
| cd-1-M2 | C6 |
| cd-1-M3 | C7 |
| cd-1-M4 | C1, C11 |
| cd-1-M5 | C12 |
| cd-1-M6 | C13 |
| cd-1-M7 | C20 |
| cd-1-M8 | C14 |
| cd-1-M9 | C21 |
| cd-1-M10 | C17 |
| cd-1-M11 | C9 |
| cd-1-M12 | C8 |
| cd-1-M13 | C10, C29 |
| cd-1-M14 | C24, C18 |
| cd-1-M15, M16, M21 | C25 |
| cd-1-M17 | C19 |
| cd-1-M18 | C22 |
| cd-1-M19 | C23 |
| cd-1-M20 | C15, C16 |
| cd-1-M22 | C26 |
| cd-1-M23 | C7 |
| cd-1-N1 | C30 |
| cd-1-N2, N3 | C28 |
| cd-1-N4 | C8 |
| cd-1-N5 | C31 |
| cd-1-N6 | C32 |
| cd-1-N7 | C33 |
| st-1-M1, M2 | C26 |
| st-1-M3 | C8 |
| st-1-M4 | C24 |
| st-1-M5 | C7, C34 |
| st-1-N1, N2 | C35 |
| st-1-N3, N7, N8, N14 | C38 |
| st-1-N4 | C29 |
| st-1-N5 | C26 |
| st-1-N6, N11, N12, N13 | C37 |
| st-1-N9, N10 | C36 |
| st-1-N15 | C34 |

---

## Where the fixes land

Most of these findings cannot be fixed in the milestone file alone, because the file may not introduce a decision.

| Lands in | Findings |
| --- | --- |
| Owner decision, then `SPEC.md` | C5, C6, C7 (exit-test wording), C9, C20, C21, C22, C23 |
| `docs/designs/statosphere-1.0.md` (contracts and tables) | C1, C3, C4, C11, C12, C13, C14, C15, C17, C19, C25, C32 |
| `docs/milestones/m0-static-build.md` only | C2, C8, C10, C16, C18, C24, C26, C27 to C31, C33 to C38 |

## Checked and found accurate

The codebase reviewer compared these against their sources and found no discrepancy: the "Written against" commit (line 3); the quoted SPEC 26 and design rows (line 13); the ten 28.1 entries (lines 45-56); the closed-questions table (lines 60-67); every M0 row of the design's target table (lines 75-98); the seven codes and their "detected in" files (lines 104-112); the six scripts (line 131); the 100 ms threshold (lines 136, 266); the page count (line 253); the four skills under `.claude/skills/`.
