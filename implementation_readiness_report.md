# Implementation Readiness Report: Stage 9, round 1

- **Target:** `docs/designs/statosphere-1.0.md`, DetailedRange lines 766-1096 (lines 1-765 read as context)
- **Reviewers (each in a fresh context, run in parallel):**

| Reviewer | Standard | Status | Raw findings |
| --- | --- | --- | --- |
| `egm-implementation-readiness` | `implementation-readiness-standard.md` | completed | 3 Blocker, 14 Major, 5 Nit |
| `egm-codebase-details` | `implementation-readiness-standard.md` | completed | 2 Blocker, 13 Major, 6 Nit |
| `egm-style` | persona rules only | completed | 0 Blocker, 6 Major, 9 Nit |

The codebase reviewer's summary line said 11 Major; its report lists 13 (M1 to M13). All 13 are kept here.

**Verdict:** not ready. The plan fails the Zero-Decision Rule. It is a complete file inventory, but the layer below the inventory is missing: data shapes, per-file logic, toolchain settings and a build order that works. Several milestone assignments contradict each other, so M0 cannot be built green as written.

**Round result:** not clean. After merging duplicates there are **3 Blocker, 19 Major and 16 Nit** findings.

Finding ids follow `<reviewer>-<round>-<n>` (`readiness`, `codebase`, `style`). Merged entries list all source ids and take the highest severity given.

## What is on disk

The repository holds no code. Tracked: `LICENSE`, `SPEC.md` (with uncommitted changes). Untracked: `docs/designs/statosphere-1.0.md`, `design_draft.md` and the review reports. There is no `package.json`, `node_modules`, `src/`, `test/`, `fixtures/`, `examples/` or `.github/`. There is nothing to reuse, every "new" file in the plan is new, and no file the plan cites as existing is missing.

## Claims that check out

- **Diagnostic codes (897-906).** Both reviewers found every code in `SPEC.md` section 20 assigned to a milestone, with none missing, extra or duplicated. They disagree on the total: one counted 56, the other 58. The count should be checked once by hand.
- **CLI flags (816)** match `SPEC.md` 5.4, 16.7, 19.1 and 19.4.
- **Section references.** `SPEC.md` 4, 5.2, 5.3, 6.3, 8.7, 8.12, 10.5, 11.3, 24, 25.1 and 26 exist and say what the plan says.
- **Create/Modify marking (768).** `SPEC.md` is the only Modify, which matches the disk.
- **The six SPEC.md changes (799).** None is applied yet; `SPEC.md` lines 1372, 1464, 1733, 1747, 1751 and 1810 still carry the old wording.
- **Style.** No hyperbole, marketing language or quality judgments in the range.

## Claims the reviewers could not verify

- The `typescript/sync` API of TypeScript 7.1 beta: its existence, shape, child-process behaviour and the spike's timings. No package is installed and the spike scripts are absent.
- Whether typescript-eslint can be pointed at a TypeScript 6 copy installed under another name. R5 rests on the reviewers' understanding of how typescript-eslint loads TypeScript, not on a test.
- The Node versions that first shipped `module.registerHooks` and default type stripping (R9, R10). Stated from memory.
- `HTMLMetaElement` lacking `charset` (R8). Stated from memory of the DOM library.
- Whether `node --test` picks up files under `test/browser/` by default (R10). Not run.
- The byte ceilings and the 300 ms target. There is no code to measure.

---

## 🔴 Blocker

### R1. The plan is a file inventory with no steps and no per-file logic

- **Sources:** `readiness-1-1`, `codebase-1-2`
- **Lines:** 786-1070 (all 17 file tables).
- **Discrepancy:** Each file gets one line of "what and why". No file has its exported functions, signatures, algorithm or order of work. The standard asks for "precise logic changes, data transformations, and API updates for each file". Examples:
  - 855, `analyse/flush.ts`: "bits, dependency masks, merged groups, read-time recomputation of derived values".
  - 849, `analyse/classify.ts`: "Marks each statement and expression ... as server or client code".
  - 960, `dev/client.ts`: "applies the `html` diff".
  - 937, `build/render-pool.ts`: five responsibilities in one sentence.
- **Rationale:** `SPEC.md` defines the behaviour and the Technical Plan describes the stages in prose. Neither says how the code is structured, so the implementer designs every module. Inside a milestone there is no order: M0 alone creates about 75 files with no sequence and no intermediate checkpoint.
- **Suggested change:** Detailing all 38 weeks to this level is not realistic. Either:
  1. Scope this plan to M0 (and perhaps M1) and bring those to zero-decision level: per file, the exported names and signatures, the algorithm in numbered steps, and an ordered task list with a build/test checkpoint after each group. State that each later milestone gets its own detailed plan before it starts.
  2. Or add that detail for every milestone.

### R2. The core data contracts are named but not defined, and the TypeScript 7 API calls are not given

- **Sources:** `readiness-1-2`, `codebase-1-1`, `codebase-1-2` (part)
- **Lines:** 809, 832, 833, 835, 837, 838, 844, 847, 893-895, 935, 959, 992; context 272-294, 362-366, 749-750.
- **Discrepancy:** These files exist to hold types or interfaces that many other files depend on, and none is given:
  - `compiler/ts/session.ts` (832): the four calls have no signatures. Sync or async? What is the node handle type? What does a batched type request return? How many restart attempts? No function, type or message of the `typescript/sync` API is named. The only working example, the spike scripts, is not in the repository. `SPEC.md` 28.2 records only timings and one known panic.
  - `analyse/model.ts` (844): the module model and facts record. Missing: field names, the representation of a source range, the set of binding kinds, the shape of the flush plan and of a capture.
  - `build/protocol.ts` (935): the request and response messages for `paths`, `render` and `renderFile`, the usage record type, and how an error crosses the thread boundary.
  - `compiler/diagnostics/index.ts` (838) and the per-code files (893-895): the diagnostic type, the registry shape, what a per-code file exports, and the docs link URL format.
  - `compiler/splice.ts` (835): no API.
  - The plugin (837): the virtual module names and esbuild namespaces.
  - `dev/events.ts` (959): payloads of the `html`, `component`, `css`, `reload` and `error` events.
- **Rationale:** Both emitters, every analyse stage, the worker, the pool, the finaliser and the dev client are written against these. An implementer who invents them is making the central design decisions of the project, and two sessions would invent different ones. The session is the first file of the first milestone.
- **Suggested change:** Check the spike scripts in (for example under `scripts/spike/`). Add the TypeScript type declarations for each contract to the plan, the exact API calls used for each of the four session operations, how a crashed child process is detected, and which malformed request caused the panic.

### R3. Milestones as scheduled do not leave the repository buildable

- **Sources:** `readiness-1-3`, `codebase-1-5`, `codebase-1-6`, `codebase-1-7`, `codebase-1-14` (part), `codebase-1-20`, `style-1-1`
- **Lines:** 793-795, 899, 913, 960-962, 968, 970, 1074-1080.
- **Discrepancy:** Five ordering conflicts.
  1. `eslint.config.js` is M0 and "turns on the custom rule for `src/client/`" (793). The rule file is M5 (794) and `src/client/` does not exist until M5. ESLint fails to load a config that imports a missing rule, and CI runs the linter from M0 (798).
  2. `npm run build` "runs `tsc` over `src/` and `src/client/`" (1074). `src/client/tsconfig.json` is M5 (968). The command fails from M0 to M4. The sentence also reads as one run over overlapping folders, where 795 and 968 show two separate projects.
  3. `src/render/attributes.ts` is M0 and applies `safeUrl` (913). `src/client/safe-url.ts` is M5, and 970 says the build-time copy imports it. Either M0 does not build, or M0 to M4 write unchecked URLs, which conflicts with `SPEC.md` section 21.
  4. The root `tsconfig.json` compiles `src/` "for Node" and excludes only `src/client/` (795). `src/dev/client.ts`, `overlay.ts` and `checks.ts` (960-962) run in the browser and use DOM types, so they fail under a Node-only config. How they become `/_stato/dev.js` (`SPEC.md` 18.1) is not stated. In the other direction, `attributes.ts` (Node config) imports `safe-url.ts` (browser config, excluded); the plan does not say how that cross-project import compiles or where it lands in `dist/`.
  5. `SS1010` and `SS1011` are M0 codes (899). Line 296 says every `SS1xxx` rule is checked in analyse "and nowhere else", and analyse is M1. Nothing in M0 can raise them.
- **Suggested change:** Decide and write down:
  - when `safe-url.ts`, `src/client/tsconfig.json` and the lint rule are created (most likely M0), or what M0 uses in their place;
  - which tsconfig compiles the browser files under `src/dev/`, and how the dev client is bundled and served;
  - how the Node and browser projects reference each other and the output folder of each `tsc` run;
  - which M0 file checks `SS1010` and `SS1011`, with line 296 changed to match;
  - the build sentence: "`npm run build` runs `tsc` on the root `tsconfig.json` (`src/` except `src/client/`) and, from M5, on `src/client/tsconfig.json`."

---

## 🟡 Major

### R4. A "7.1 or later" range cannot install a beta, and it conflicts with SPEC.md

- **Sources:** `readiness-1-4`, `codebase-1-3`
- **Lines:** 792; context 738-740; `SPEC.md` section 26 (line 1823).
- **Discrepancy:** The plan gives no range string. Under npm semver `>=7.1.0` or `^7.1.0` does not match `7.1.0-beta`, so `npm install` would find no version. `SPEC.md` section 26 says that if 7.1 is not stable at M0 "the work pins the beta", which contradicts "the range from the start". That conflict is not in the six-row change table.
- **Suggested change:** Write the literal range string (for example `>=7.1.0-0`, `>=7.1.0-beta.0`, or an exact beta pin until stable) and reconcile it with `SPEC.md` section 26.

### R5. The linter setup is an unverified mechanism with no step and no fallback

- **Sources:** `readiness-1-5`, `codebase-1-4`, `style-1-12`
- **Lines:** 777-780, 792-793; context 144-146.
- **Discrepancy:** Missing: the alias name of the TypeScript 6 copy and its version range, the versions of ESLint and typescript-eslint, and how the parser is "pointed at" the copy. As far as the reviewers know, typescript-eslint loads the package literally named `typescript` and has no setting for another name. The Open Questions say "the first implementation step confirms that this works", but the plan has no such step and no path for when it fails.
- **Rationale:** The custom rule is syntactic (top-level side effects, module-level state) and needs no type information. A parser that does not need the classic TypeScript API, or a `node:test` check over a syntax tree from the session, would avoid the second TypeScript copy.
- **Suggested change:** Name the packages, versions and the exact redirect mechanism after proving it, or replace the setup. Add the verification as an explicit first M0 task with a named fallback (Alternative N lists candidates).

### R6. How TypeScript tests and scripts are executed is undefined

- **Sources:** `readiness-1-6`, `codebase-1-11`, `style-1-2`
- **Lines:** 776, 795, 809, 990-1004, 1070, 1076-1077; 792 ("Node 22 or later").
- **Discrepancy:** Tests are `.test.ts`, run with `node --test`. Node 22.0 cannot run TypeScript files; type stripping arrived behind a flag in a later 22.x release. The root tsconfig compiles only `src/`, so tests are not precompiled either. The same applies to `scripts/gen-jsx-types.ts`, `scripts/gen-diagnostics-doc.ts` and `playwright.config.ts`. "`node --test` runs everything under `test/` except `test/browser/`" does not follow from the command: nothing in it excludes that folder. No `package.json` script names are listed apart from `npm run build`.
- **Suggested change:** Choose one: raise the minimum Node version and rely on type stripping (with its syntax limits), or compile tests to an output folder. Give the literal `build`, `test`, `lint`, `test:browser` and generator scripts with their file patterns, the import-extension rule, and a config that type-checks `test/` and `scripts/`.

### R7. The package layout is undecided, and hand-written `.d.ts` files will not reach `dist/`

- **Sources:** `readiness-1-7`, `codebase-1-8`
- **Lines:** 774-775, 783-784, 792, 795, 806-808, 968.
- **Discrepancy:** Not stated:
  - ESM or CommonJS, the `type` field, and the `module`, `moduleResolution` and `target` settings of the root tsconfig;
  - the file each of the four `exports` maps to, with its `types` condition, including `./jsx-runtime`;
  - the `bin` paths and the `files` list;
  - how the hand-written `.d.ts` files in `src/types/` reach the published package. `tsc` does not copy `.d.ts` inputs to its output folder, while "no other build tool is added";
  - which file `types: ["statosphere"]` (`SPEC.md` 5.2) resolves to so that both the rune globals and the JSX types load;
  - where `src/client/` output goes, and whether helpers ship as TypeScript source or compiled JavaScript, given that the plugin resolves them "to files inside the package" (343).
- **Suggested change:** Add the literal `package.json` `exports`, `bin`, `files` and `scripts` blocks and both tsconfig files. Point `exports` and `files` at `src/types/` directly, or name a copy step.

### R8. JSX type generation has no workable rule, and it departs from SPEC.md without saying so

- **Sources:** `readiness-1-8`, `codebase-1-9`
- **Lines:** 772, 781-782, 807, 809.
- **Discrepancy:**
  - `SPEC.md` section 24 (line 1750) says `jsx.d.ts` "is generated by a script from web platform data and checked in". The plan lists the DOM-library choice under "choices SPEC.md leaves open". It is a seventh change to `SPEC.md`, missing from the table.
  - TypeScript's DOM library lists script properties, not HTML attributes. Lowercasing does not convert them: `className` is `class`, `htmlFor` is `for`, `httpEquiv` is `http-equiv`, and ARIA properties need hyphens. Interfaces also carry non-attributes (`innerHTML`, `offsetWidth`, methods). Some attributes may have no property at all (the reviewer believes `HTMLMetaElement` has no `charset`, yet `SPEC.md` 6.3's own root layout writes `<meta charset="utf-8" />`).
  - Whether `jsx.d.ts` is checked in, and when the script runs, is not stated.
- **Suggested change:** Specify the mapping rules and the hand-kept exception tables, or return to a web-platform data source used only by the generator script (a dev-time input, since the output is checked in). Add the row to the `SPEC.md` change table.

### R9. The Node module hook API is not chosen

- **Sources:** `readiness-1-10`, `codebase-1-10`
- **Lines:** 933, 936, 983-984; 792; context 345-349.
- **Discrepancy:** Node has two hook APIs. `module.register` runs hooks on a separate loader thread, so in-memory bundle files must be sent to that thread. `module.registerHooks` runs in the same thread but needs a newer Node 22 release than "22 or later" guarantees. Also missing: the URL scheme for in-memory files, how versions are kept apart, and how "resolves package imports against the project folder" is implemented. The same decision applies to `src/test/hook.ts`.
- **Suggested change:** Name the API, the exact minimum Node version it implies, the URL format and the resolve algorithm.

### R10. The static HTML tables the compiler needs have no source and no file

- **Source:** `readiness-1-9`
- **Lines:** 834, 852, 873, 913.
- **Discrepancy:** `SPEC.md` needs fixed lists: boolean attributes (7.3), void elements (7.4), URL attributes (21), non-bubbling, already-fired and passive events (9.2). No file is named to hold them and no source is given. The DOM library does not mark boolean attributes.
- **Suggested change:** Add a file (for example `src/compiler/html-tables.ts`) and list the contents or the generation rule.

### R11. Identifiers and file names that determine output bytes are unspecified

- **Source:** `readiness-1-11`
- **Lines:** 856, 932, 934, 943.
- **Discrepancy:** "Repeatable output" is a goal and the fixtures compare bytes, but these are open:
  - the hash function for component ids, the alphabet of the four letters, and how letters are taken from the hash;
  - the exact input string (path separators matter: this repository is developed on Windows);
  - the chunk and stylesheet name pattern. `SPEC.md` shows `counter-4f1a2b3c.js` and `ambient_video-1a2b3c4d.js`. esbuild's default `[hash]` is not eight lowercase hex characters, and the rule turning a component into `ambient_video` is not given.
- **Suggested change:** State the hash, alphabet, input normalisation and the esbuild `entryNames`, `chunkNames` and `assetNames` values.

### R12. Numeric values and policies are left open

- **Sources:** `readiness-1-12`, `style-1-5`
- **Lines:** 820, 937, 955, 956, 957.
- **Discrepancy:**
  - Render pool "sized to the machine": no formula. How routes are assigned to workers: no rule.
  - Recycling "by ... silence": figurative, with no timeout value, while the other two triggers have numbers (50 rebuilds, 512 MB).
  - Watcher "change batching": no window.
  - Dev server's "permissive dev policy" (`SPEC.md` 18.2): no policy text.
  - `stato preview --level 2` in M0: `SPEC.md` 19.1 says level 2 sets headers, sends redirects, serves a custom 404 and compresses. The manifest that carries headers and redirects is M7 (946). What level 2 does in M0, and which compression it uses, is not said.
- **Suggested change:** Give each value and rule, even if marked "starting value". For 937: "recycles the dev worker after 50 rebuilds, above 512 MB of heap, or when it has not answered for N seconds".

### R13. Several SPEC.md features have no file in the plan

- **Sources:** `readiness-1-13`, `codebase-1-14` (part)
- **Lines:** tables at 868-889 and 927-949; 837, 934, 939, 941, 979.
- **Discrepancy:** No owner was found for:
  - imported assets resolving to hashed URLs (`SPEC.md` 15.2; in M0's scope per `SPEC.md` 26), and the esbuild loader list;
  - the `speculation` config option (5.3);
  - `modulepreload` links (17.3);
  - `entry: "file"` (17.3), absent from `entry.ts` (944) and every milestone;
  - the `$dev` global and its removal in builds (10.2, 18.2);
  - the blocking inline script for store `reflect` (13.3), and its CSP hash;
  - server-variant output for build-time context providers, `data-o`, `data-x`, `data-l`, behaviours (`use`, `.with()`, `.client.ts` references) and control bindings. `emit-server/` has six files (872-877) and none names these;
  - client-variant output for control bindings: `analyse/controls.ts` exists (862) with no `emit-client` counterpart;
  - source packages: listed for M7 (508) and given a fixture (1020), with no file named as modified;
  - `--prune <days>` (979): how "unreferenced for that long" is measured is defined neither here nor in `SPEC.md`.
- **Suggested change:** Assign each to a file and milestone, or say which listed file is extended.

### R14. No file owns most render-time and warning diagnostics

- **Source:** `readiness-1-14`
- **Lines:** 897-906.
- **Discrepancy:** The table says when each code's message file is created, not where the code is detected. A detecting file is named only for a few (`SS2001` at 923, `SS2020` at 917, `SS2070` at 979, `SS1100`-`SS1105`, `SS1140`-`SS1142`, `SS1400`, `SS1420`). None is named for `SS1120`, `SS1320`, `SS2002`, `SS2003`, `SS2004`, `SS2010`, `SS2030`, `SS2040`, `SS2050`, `SS2060`, `SS3010`, `SS3020`, `SS3030`, and most of the `SS10xx`, `SS11xx`, `SS12xx` and `SS13xx` codes. `links.ts` (940) and `budgets.ts` (947) are the likely homes of `SS2010` and `SS2060`, but neither row names the code.
- **Suggested change:** Add a "detected in" column to the table at 897-906.

### R15. The fixture layout cannot cover every code, and M0 fixtures have no test

- **Sources:** `readiness-1-15`, `codebase-1-13`, `style-1-13`
- **Lines:** 995-996, 1008-1021; codes at 899-906.
- **Discrepancy:**
  - `test/fixtures.test.ts` and `test/diagnostics.test.ts` arrive in M1. The M0 fixture folders and the seven M0 diagnostics folders exist with nothing running them during M0.
  - "Each diagnostics folder holds `trigger.tsx` and `near-miss.tsx`" cannot express `SS2001` (two page files); `SS2002`, `SS2003` (a route and `paths`); `SS2010`, `SS2060`, `SS3010` (config); `SS2070` (deploy config, no TSX); `SS4001`-`SS4006` (browser run-time checks).
  - Expected files are `server.js` and `client.js`, while the emitters write TypeScript (312). Not stated: at which stage expected files are captured, whether they use dev ids or build ids, whether `client.js` is minified, what a static feature has in place of `client.js`, and the name of the regenerate flag.
  - The fixtures table skips M2 and M8 without comment.
- **Suggested change:** Move both test files to M0. Define the fixture shape per code class (single file, mini-project, browser) and the comparison mode. Add "M2 and M8 add no feature fixtures", or add the rows.

### R16. The test plan lists topics, not cases, and has gaps

- **Sources:** `readiness-1-16`, `style-1-3`
- **Lines:** 988-1004, 1072-1091.
- **Discrepancy:**
  - Each test file has a topic list; the standard asks for specific cases, happy path and edge.
  - No test is listed for: config loading and validation, CLI argument parsing, `splice.ts`, source maps, CSS order and per-page subset, head tag order, the report, the policy tag, the manifest, budgets, inline-scripts mode, redirect stubs, `--emit` host files, `stato check`, `stato explain`, the public test helpers and the register hook.
  - Line 724 says the speed targets of `SPEC.md` 25.3 are tests in the repository. No test file measures them, and nothing generates the 200-component, 500-page site those targets are defined on.
  - Lines 1089-1091: "These decide whether the goals stand as written" names no goals, no numbers and no outcome on failure, and measures "the example site", not the site the goal is defined on.
  - The parity test sits in `test/dev.test.ts` (998), which runs under `node --test`, but it needs a real browser against `stato dev` and `stato preview`.
- **Suggested change:** List the cases per file, add the missing files, add the benchmark site generator and move the parity test under `test/browser/`. Rewrite 1089-1091 with thresholds, for example: "At M1: `Counter` is at most 300 bytes and `Tabs` at most 450 bytes, minified. At M2: save-to-update is under 300 ms at the 95th percentile. If either fails, the matching goal and SPEC.md 25 are revised before the next milestone starts."

### R17. Milestone exit tests are not all runnable in CI, and the reference hosts are not provisioned

- **Sources:** `readiness-1-17`, `codebase-1-12`
- **Lines:** 798, 1001-1002, 1004, 1084-1088.
- **Discrepancy:**
  - Line 1087 says each milestone is finished when its `SPEC.md` section 26 exit test "passes in CI". M7's exit test deploys to a bucket (no bucket, stand-in or credentials are defined). M8's is a new user following the tutorial (not automatable). M2's 300 ms target has no test.
  - `test/browser/hosts.ts` starts `python3 -m http.server` and `busybox httpd`. The workspace is Windows 11, where `python3` is usually not a command name and `busybox httpd` is not installed. Behaviour when a host is missing (skip or fail) is not stated. The CI runner OS, Node versions and the busybox install step are not stated.
- **Suggested change:** Define each exit test as a named command or a stated manual check. Name the CI image and setup steps, the exact command lines and ports for both hosts, and local behaviour on Windows when a host binary is absent.

### R18. `SPEC.md (Modify)` omits further divergences and gives no replacement wording

- **Sources:** `codebase-1-15` (Major), `readiness-1-18` (Nit), `codebase-1-17` (Nit), `style-1-10` (Nit)
- **Lines:** 799.
- **Discrepancy:** Beyond the six listed changes, the plan departs from `SPEC.md` here:
  - the `jsx.d.ts` source (R8);
  - the beta pin in `SPEC.md` line 1823 (R4);
  - `SPEC.md` 18.1's "Two esbuild contexts" (line 1462), which the "three builds" change to section 24 does not touch;
  - top-level `test/`, `scripts/`, `eslint-rules/` and `src/compiler/ts/`, which are not in the section 24 tree;
  - the config loaded by its own esbuild bundle (825), where `SPEC.md` line 238 says "the same esbuild pass as the site".

  `SPEC.md` already has uncommitted changes; the plan does not say which revision the edits apply to. "The six changes listed in the Technical Plan" points at a section of about 290 lines.
- **Suggested change:** List each divergence as an explicit `SPEC.md` edit with the sentences to replace, or change the plan to match. Name the subsection: "the six changes in 'Changes this plan makes to SPEC.md'". State the base revision.

### R19. "Later milestones extend it" does not say which

- **Source:** `style-1-4`
- **Lines:** 769-770, 798.
- **Discrepancy:** The introduction says later milestones extend each file. Only a few rows name the later milestone (853, 885, 944, 1029, 1033). Line 798 says "later milestones add the size and parity tests" although 997-998 fix these at M1 and M2. A reader cannot tell which files are finished in their creation milestone.
- **Suggested change:** Line 769: "The **M** column is the milestone that creates the file. Where a later milestone adds to a file, the row says so." Then make each such row do so. Line 798: "M1 adds the size test and M2 the parity test."

### R20. Rows point at a rule or check by a short name with no location

- **Source:** `style-1-6`
- **Lines:** 820, 852, 856, 879, 882, 912, 914, 915, 955, 962, 994, 1000.
- **Discrepancy:** "the collision rule", "the ownership check", "the attach order", the branded "already HTML" value, "the branch flag", "the parent marker", "the replace-by-identity rule", "already-fired", "state freezing", "no stray reserved attribute", "the bucket refusal". None is defined in the design document; each appears only in its own row with no `SPEC.md` section, unlike rows 823, 939, 997 and 1038. "Stray" is also vague. Stage 6 raised the same point.
- **Suggested change:** Add the `SPEC.md` section to each, for example "host level 0, 1 or 2 (SPEC.md 19.1)". On 994, list the attributes and the condition: "no `data-c`, `data-r`, `data-i` or `data-v` attribute on an element the compiler did not mark".

### R21. Session restart and crash handling have no stated limit

- **Source:** `readiness-1-2` (part), `codebase-1-1` (part)
- **Lines:** 832; context 277-279.
- **Discrepancy:** The session "restarts" the child process, but the number of attempts and how a crash is detected are not given. Stage 7 (C13) found that the restart-and-repeat rule can loop forever on a request that crashes the compiler every time.
- **Suggested change:** State the retry count and the error reported when it is exhausted.

### R22. Dependency versions and external tools are not pinned down

- **Sources:** `readiness-1-22` (Nit), `codebase-1-21` (Nit); raised to Major because R4, R5 and R6 depend on it
- **Lines:** 776, 792, 1000, 1004.
- **Discrepancy:** No version range is given for `esbuild` or Playwright. The Playwright package name is implied (`@playwright/test`), and the browser list is deferred to `playwright.config.ts` without being named. How the AWS CLI is swapped for a recorder in `src/deploy/s3.ts` for the deploy test is not stated.
- **Suggested change:** List each dependency with its exact range, the Playwright browsers, and the injection point the deploy test uses.

---

## 🟢 Nit

### R23. "The repository today holds only `SPEC.md` and `LICENSE`"

- **Source:** `codebase-1-16`
- **Lines:** 768-769.
- **Discrepancy:** True of tracked files only. The working tree also holds `docs/designs/`, `design_draft.md` and the review reports.
- **Suggested change:** Say "tracked files", and say whether `.gitignore` (796) covers the reports.

### R24. How `examples/site` depends on the local package is not stated

- **Sources:** `readiness-1-21`, `codebase-1-18`
- **Lines:** 1027, 1055-1056.
- **Suggested change:** State the mechanism (`file:` path, workspaces or link) for both the package and `examples/ui-kit`. It affects how CI installs before `npx playwright test`.

### R25. `npx eslint .` has no ignore list

- **Sources:** `codebase-1-19`, `style-1-15` (part)
- **Lines:** 793, 1079.
- **Discrepancy:** It would lint `dist/`, `fixtures/` and `examples/`, which hold author code with rune globals and deliberately invalid triggers. "`npx eslint .` reports nothing" should be "exits with no errors and no warnings".
- **Suggested change:** State the ignore list and the pass condition.

### R26. `src/config/load.ts`: how the in-memory bundle is imported

- **Source:** `readiness-1-19`
- **Lines:** 825.
- **Suggested change:** Say how the result is imported (data URL, temp file, or the module hook).

### R27. `src/cli/main.ts`: exit codes and the source of `stato check` diagnostics

- **Source:** `readiness-1-20`
- **Lines:** 815, 818.
- **Suggested change:** Give the exit code values. Say whether `stato check` reports TypeScript diagnostics from the bundled TypeScript 7 session or the project's own compiler.

### R28. The column header "What and why" promises more than the cells hold

- **Source:** `style-1-7`
- **Lines:** all seventeen tables.
- **Suggested change:** Rename the column "Contents" or "Purpose".

### R29. Two names for one site

- **Source:** `style-1-8`
- **Lines:** 1001, 1002, 1023, 1056, 1084, 1090.
- **Discrepancy:** "Reference site" and "example site" both mean `examples/site`. Line 1001 adds "the example output". "Reference" is also used for the two "reference hosts".
- **Suggested change:** Pick one name for the site and use "the build output of `examples/site`" on 1001.

### R30. Section headings do not match their contents

- **Source:** `style-1-9`
- **Lines:** 794, 798, 809, 1004, 1055-1056, 1070.
- **Discrepancy:** "Repository root" holds `eslint-rules/` and `.github/workflows/` files. Section 2 holds `scripts/gen-jsx-types.ts`. "`test/`" holds the root-level `playwright.config.ts`. "`examples/site/`" holds two `examples/ui-kit/` files. "`docs/`" holds `scripts/gen-diagnostics-doc.ts`. The `scripts/` folder has no section.
- **Suggested change:** Widen the headings (for example "16. `examples/`") or add a `scripts/` section.

### R31. "The two allowed `WeakMap`s" does not say which

- **Source:** `style-1-11`
- **Lines:** 794, 999.
- **Suggested change:** "the one `WeakMap` each in `src/client/props.ts` and `src/client/context.ts`".

### R32. "Every reference component has a byte ceiling" is loose

- **Source:** `style-1-14`
- **Lines:** 1081-1083.
- **Discrepancy:** "Reference component" is not defined in the range. `SPEC.md` 25.1 also sets ceilings for helpers and page entries, which are not components.
- **Suggested change:** "every artefact in SPEC.md 25.1 has a size test".

### R33-R35. Small wording points

- **Source:** `style-1-15` (remaining parts)
- **R33, line 844:** "Every emitter and test reads these" overstates; the router and render tests do not. Write "The emitters and the fixture tests read these".
- **R34, line 994:** "two builds identical" should be "two builds byte-identical", matching the goal at line 94.
- **R35, line 1030:** "Proves `public/` is copied unchanged". Write "Lets the build test check that `public/` is copied unchanged".

### R36. The diagnostic code count should be checked

- **Source:** consolidation note
- **Lines:** 897-906.
- **Discrepancy:** One reviewer counted 56 codes in `SPEC.md` section 20, the other 58. Both found the table complete, so one of the two counts is wrong.
- **Suggested change:** Count once by hand and record the number next to the table.

### R37. The Playwright browser list is not named

- **Source:** `readiness-1-22` (part)
- **Lines:** 1004.
- **Suggested change:** Name the browsers the suite runs against.

### R38. Whether `jsx.d.ts` and `docs/diagnostics.md` are checked in or generated at build time

- **Source:** `readiness-1-8` (part)
- **Lines:** 807, 809, 1070.
- **Suggested change:** State for each generated file whether it is committed and when its script runs.

---

## Suggested order of repair

1. Fix R3. It is small and makes M0 buildable.
2. Write the type declarations of R2 and check in the spike.
3. Settle the toolchain items: R4, R5, R6, R7, R9.
4. Decide the scope question in R1, then fill in R8 and R10-R22 for the milestones kept in scope.

The scope question in R1 is the same one Stage 5 (#1, #8) and Stage 8 (#12) raised for the whole design: a plan cut to M0-M3 makes most of the later-milestone gaps (deploy, source packages, `reflect`, `--prune`) fall out of this document.

## Traceability

| Consolidated | Source findings |
| --- | --- |
| R1 | readiness-1-1, codebase-1-2 |
| R2 | readiness-1-2, codebase-1-1, codebase-1-2 (part) |
| R3 | readiness-1-3, codebase-1-5, codebase-1-6, codebase-1-7, codebase-1-14 (part), codebase-1-20, style-1-1 |
| R4 | readiness-1-4, codebase-1-3 |
| R5 | readiness-1-5, codebase-1-4, style-1-12 |
| R6 | readiness-1-6, codebase-1-11, style-1-2 |
| R7 | readiness-1-7, codebase-1-8 |
| R8 | readiness-1-8, codebase-1-9 |
| R9 | readiness-1-10, codebase-1-10 |
| R10, R11 | readiness-1-9, readiness-1-11 |
| R12 | readiness-1-12, style-1-5 |
| R13 | readiness-1-13, codebase-1-14 (part) |
| R14 | readiness-1-14 |
| R15 | readiness-1-15, codebase-1-13, style-1-13 |
| R16 | readiness-1-16, style-1-3 |
| R17 | readiness-1-17, codebase-1-12 |
| R18 | codebase-1-15, readiness-1-18, codebase-1-17, style-1-10 |
| R19, R20 | style-1-4, style-1-6 |
| R21 | readiness-1-2 (part), codebase-1-1 (part) |
| R22 | readiness-1-22, codebase-1-21 |
| R23 | codebase-1-16 |
| R24 | readiness-1-21, codebase-1-18 |
| R25 | codebase-1-19, style-1-15 (part) |
| R26, R27 | readiness-1-19, readiness-1-20 |
| R28-R32 | style-1-7, style-1-8, style-1-9, style-1-11, style-1-14 |
| R33-R35 | style-1-15 (parts) |
| R36 | consolidation note |
| R37 | readiness-1-22 (part) |
| R38 | readiness-1-8 (part) |

Source numbering: `readiness-1-1..3` are its Blockers B1-B3, `-4..17` its Majors M1-M14, `-18..22` its Nits N1-N5. `codebase-1-1..2` are its Blockers, `-3..15` its Majors M1-M13, `-16..21` its Nits N1-N6. `style-1-1..6` are its Majors, `-7..15` its Nits N1-N9.
