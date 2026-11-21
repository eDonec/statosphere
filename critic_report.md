# Critic Report: Stage 7 (Critic Review), round 1

- **Target:** `docs/designs/statosphere-1.0.md`, FeatureRange lines 1-765
- **Reviewers (each in a fresh context, run in parallel):**

| Reviewer | Standard | Status | Raw findings |
| --- | --- | --- | --- |
| `egm-design` | `feature-spec-standard.md` | completed | 1 Blocker, 13 Major, 7 Nit |
| `egm-structural` | `feature-spec-standard.md` | completed | 0 Blocker, 3 Major, 8 Nit |
| `egm-style` | persona rules only | completed | 0 Blocker, 10 Major, 14 Nit |

The design reviewer's summary line said 12 Major; its report lists 13 (M1 to M13). All 13 are kept here.

**Round result:** not clean. After merging duplicates there are **1 Blocker, 22 Major and 22 Nit** findings.

Finding ids follow `<reviewer>-<round>-<n>`. Where two or three reviewers raised the same issue at the same scope, the entries are merged and all source ids are listed. The highest severity given by any reviewer is used.

Limits the reviewers reported:

- The spike scripts and the motivating project are not in the repository, so claims that rest on them could not be checked.
- The design reviewer's statement that Node module customisation hooks were not stable in Node 22 comes from its own knowledge and needs checking against current Node documentation.

---

## 🔴 Blocker

### C1. Eight of sixteen alternatives are rejected with "No reason was recorded"

- **Sources:** `design-1-1` (Blocker), `structural-1-2` (Major), `style-1-21` (Nit)
- **Lines:** 575-587 (F), 589-599 (G), 601-613 (H), 635-644 (L), 646-652 (M), 654-663 (N), 665-671 (O), 673-682 (J); framing at 513-517. Alternative D (558-562) states what was chosen and that the reading "has not been explicitly confirmed", with no rejection reason.
- **Discrepancy:** The standard's Alternatives Rule requires options to be "rejected for specific, documented reasons". These entries record the trade-off accepted, which is the cost of the choice, not why it beat the alternative.
- **Rationale:** These are the decisions the architecture depends on: worker threads over in-process, an in-memory module hook over a cache folder, sequential builds, template branches, live props, and the TypeScript version range. A fresh reader cannot confirm the trade-offs were weighed. Two entries argue against the choice they record:
  - J (680-682) says the Markdown decision "sits badly" with the audience.
  - O (667-671) lists a small con for pinning, against a risk that breaks fresh installs.
- **Suggested change:** Have the owner state a reason for each entry; do not invent one. Several are derivable from the text and only need confirming:
  - H: a hang in user code hangs the dev server, and memory can never be freed.
  - M: two import-graph walks can disagree.
  - F: a hidden-but-present branch still fails for a branch with element children that read narrowed state.
  - Where no reason can be given, reopen the decision (O and J are the candidates) or move the entry to Open Questions.
  - The phrase "No reason was recorded." repeats eight times although 515-517 already explains the convention. Make it a fixed field or leave it to the intro.

---

## 🟡 Major

### C2. No "Risks & Mitigations" section; several risks are accepted with nothing behind them

- **Sources:** `design-1-2`, `structural-1-1`
- **Lines:** 125-161, 394-403, 696-742.
- **Discrepancy:** The standard requires failure modes, security implications and scalability limits with "how they will be mitigated". Risks sit in four places (Open Questions, the "Three consequences" list, "Security and privacy", "Release and rollback"). Several have no mitigation next to them:
  - the unmeasured byte ceilings (134-136);
  - the rough 38-week estimate (137-138);
  - the unverified linter setup (144-146);
  - uneven worker load when one route holds most pages (375-376);
  - timers and handles accumulating between recycles (398-399);
  - two of three edit-loop costs unmeasured (726-729);
  - a newer beta can break fresh installs, "accepted" (738-740).
- **Suggested change:** Add `## Risks & Mitigations` with columns risk, likelihood, impact, mitigation or explicit acceptance with reason, and the milestone where the risk is retired. Move the first three Open Questions into it. Keep Open Questions for undecided items.

### C3. The TypeScript 7.1 fallback contradicts the document's own analysis, and the mitigation was rejected

- **Source:** `design-1-3`
- **Lines:** 130-133, 552-562, 665-671, 738-740.
- **Discrepancy:** Line 133 names "the TypeScript 6 API" as the fallback. Lines 556-557 say the two APIs "are unrelated" and need two front ends with separate syntax tree types. So the fallback is a rewrite of the TypeScript session and probably of analyse, and it is not costed. The dependency is also the open range "7.1 or later" during a beta.
- **Rationale:** The whole compiler stands on one beta API with no working fallback and no pin.
- **Suggested change:**
  - Pin the exact beta until 7.1 is stable.
  - State the literal semver range. In npm semver a plain `>=7.1.0` does not match `7.1.0-beta.x`.
  - Either cost the TypeScript 6 fallback or replace it with "wait for stable, pinned beta meanwhile".
  - Say whether analyse is isolated from TypeScript 7 node types, so a front-end swap is bounded.

### C4. The model cache rule is unsound for type-dependent decisions

- **Source:** `design-1-4`
- **Lines:** 298-307.
- **Discrepancy:** The model is recomputed only when the file's own text or the "facts" of an imported module change. Facts hold only liveness, `Live` props, and store or context identity. But analyse also uses types for capture narrowing, serialisability checks, the `data-v` encoding and `SS1130`/`SS1131`/`SS1142`. Those types can come from another module's body, for example the inferred return type of an imported function or an imported type alias.
- **Rationale:** Changing a helper's return type in file B leaves file A's cached model stale. Dev can then serialise the wrong fields or miss a diagnostic that a clean `stato build` reports. That breaks SPEC principle 5 (one transform) and the dev/preview parity test. The same cache serves `statosphere/register`.
- **Suggested change:** Key the cache on a hash of the batched type answers the model consumed as well, or re-query types for every module whose transitive imports changed and recompute on difference. State the rule and add a fixture.

### C5. Reusing `paths` results across bundle versions mixes objects from different module instances

- **Source:** `design-1-5`
- **Lines:** 368-371, 380-386.
- **Discrepancy:** In dev the worker loads each new bundle version beside the old ones and reuses a route's `paths` result while the key is unchanged. Props are passed by reference, so objects built by version N code are rendered by version N+k code.
- **Rationale:** Each version is a new set of module instances, so `instanceof` against a site-defined class fails, a module-scope cache filled during `paths` is empty in the new version, and private fields and symbols do not match. The same happens within one build if the `paths` entry and the render entry are separate bundles with duplicated modules; the document does not say whether the server build uses splitting. The failure appears only in dev, only after an edit.
- **Suggested change:**
  - State whether server entries share chunks.
  - Define the supported contract for props that survive a rebuild, for example plain data only, with a dev warning for class instances.
  - Or re-run `paths` when any module that both the `paths` entry and the render entry import has changed.

### C6. Stale content files in dev are left as an open question though the document says the main audience hits it "constantly"

- **Source:** `design-1-6`
- **Lines:** 139-143, 400-403, 487, 756-758.
- **Discrepancy:** Editing a content file that `paths` reads does not refresh the page until the worker is recycled, up to 50 rebuilds later. The plan weakens SPEC 18.1 to allow this and offers only a "likely answer" under Future Improvements.
- **Rationale:** For content and documentation sites the main edit loop (edit content, see it) is broken in 1.0, with no workaround named.
- **Suggested change:** Commit to a 1.0 floor: any watched change to a file outside the import graph, excluding the output folder and `node_modules`, drops all stored `paths` results and sends `reload`. Resolve this before sign-off.

### C7. The worker design's main costs are unmeasured, and the measurement comes after the architecture is built

- **Source:** `design-1-7`
- **Lines:** 90-92, 345-349, 380-392, 726-729.
- **Discrepancy:** The 300 ms goal depends on the worker loading a new bundle version on each edit. With "one render entry" (330), a new version appears to mean re-evaluating the module-scope code of the whole site, including any module-scope data loading, which SPEC 12.1 recommends. Up to 50 full copies stay in memory. Only re-analysis has been measured; the rest waits for Milestone 2. The 50-rebuild and 512 MB numbers have no basis given.
- **Suggested change:**
  - Spike it now: a 200-module synthetic server bundle, 50 versions loaded into one worker, measuring load time and heap per version.
  - State whether module-scope work re-runs for unchanged modules.
  - Give the fallback if the target is missed.

### C8. The module hook's stability and data path are unstated, and the reasoning differs from the `vm` rejection

- **Source:** `design-1-8`
- **Lines:** 345-349, 468-470, 609-610.
- **Discrepancy:** `vm` modules are rejected because they depend "on an experimental API". The chosen design depends on Node module customisation hooks, which the reviewer believes were also not marked stable in Node 22 (to be verified). The document does not say which hook API is used, how the in-memory bundle bytes reach the hook, how versions get distinct module URLs, or how stack traces from in-memory modules map back to source for `SS2xxx` locations.
- **Suggested change:** Name the exact API and its stability on the minimum Node version, apply the same test used against `vm`, and specify byte transfer, version URLs and source-map handling. Name Alternative L (cache folder) as the fallback.

### C9. Build-time scalability limits and worker failure handling are missing

- **Source:** `design-1-9`
- **Lines:** 373-378, 388-392.
- **Discrepancy:** All pages of a route render in the worker that ran its `paths`. Not stated:
  - the limit for a site with one dominant route, which is effectively single-threaded with all props in one heap;
  - concurrency of page renders inside a worker;
  - memory for holding all output until the final write;
  - what happens when a build worker runs out of memory or hangs, and what timeout separates a slow `paths` from a hung one.

  Lines 376-378 claim the result does not depend on which worker rendered a page. Module-scope state is per worker, so a module-scope fetch (the SPEC 12.1 idiom) runs once per worker and can return different snapshots.
- **Suggested change:** State the supported size and the concurrency cap. Give the timeout and crash behaviour in both commands. Document that module-scope work runs once per worker, or route shared data through one place.

### C10. Deploy's deletion and prune rules have no stated source of truth, and partial failure is not covered

- **Source:** `design-1-10`
- **Lines:** 461-464, 741-742; CUJ 5 at 206-208.
- **Discrepancy:**
  - Deploy "reads `stato-manifest.json` and nothing else", yet deletes "unhashed files that left the manifest". SPEC 19.3 says the manifest is never uploaded, so the previous manifest is not available. The only source left is a bucket listing, which is unstated.
  - `--prune <days>` (SPEC 19.4) needs a history of when files were last referenced; none is described.
  - Nothing covers a failure midway through upload, concurrent deploys, a missing AWS CLI or missing credentials.
  - The AWS CLI is an unlisted external requirement beside the "two dependencies" goal.
- **Rationale:** If deletion works from a bucket listing, any unhashed object under the prefix that another tool put there is deleted. This is the one destructive operation in the product. Rollback (741-742) also depends on never having pruned.
- **Suggested change:** Specify the mechanism (for example a state object of previous manifests under a non-public key). Restrict deletion to keys StatoSphere previously wrote. Define behaviour on partial failure. State how prune and rollback interact.

### C11. `raw()` content breaks the CUJ 5 promise for the stated audience

- **Source:** `design-1-11`
- **Lines:** 117, 206-207, 413-415, 673-682, 710-712.
- **Discrepancy:** Links are rewritten to the `.html` form, prefixed with `base` and checked only when written through the attribute helper. Links inside Markdown content inserted with `raw()` are not rewritten, not prefixed and not checked. CUJ 5 says "Every page, link and script works from the bucket with no rewrite rules".
- **Rationale:** On a content site most internal links live in the Markdown body. With `urls: "file"` or a non-root `base` they break without any error, and the `SS2010` link check does not catch them.
- **Suggested change:** Do one of:
  - export a build-time URL helper authors call during Markdown conversion, applying `base`, the `urls` form and link recording;
  - qualify CUJ 5 and the link-check goal to exclude `raw()` content and add a warning;
  - reopen the Markdown decision.

### C12. The estimate has no contingency and no decision rule for the two bets that can invalidate the design

- **Source:** `design-1-12`
- **Lines:** 134-138; also 61-67.
- **Discrepancy:** 38 weeks for one person with "no allowance" for revisiting. The byte ceilings are unknown until the end of M1 and the 300 ms loop until M2. The document does not say what result triggers a redesign, what is cut, or what 1.0 looks like if a ceiling is missed by, say, 30 percent.
- **Suggested change:** Add explicit thresholds (pass, adjust the ceiling, or stop and redesign), a contingency figure, the minimum shippable scope (SPEC section 26 suggests M0-M3), and one external validation step before M4.

### C13. Restart-and-repeat on compiler exit can loop forever

- **Source:** `design-1-13`
- **Lines:** 277-279.
- **Discrepancy:** "If the child process exits, the session starts it again, reopens the project and repeats the request." SPEC 28.2 records that a malformed request made the compiler process panic. A request that crashes the compiler every time will crash it again on repeat, at about 185 ms per restart, with nothing reported.
- **Suggested change:** Retry once, then surface a diagnostic naming the file and request. Add a restart budget per time window.

### C14. Dev server security stops at "binds to localhost"

- **Source:** `design-1-14`
- **Lines:** 719-720.
- **Discrepancy:** No mention of Host or Origin header checks, protection against DNS rebinding, cross-origin access to the event stream and source maps, or path traversal in static serving. `--host` exposure carries no warning.
- **Suggested change:** Validate the Host header against an allow-list, send no permissive CORS headers, normalise and confine served paths, and note the exposure when `--host` is used.

### C15. The precedence rule in the Overview conflicts with the SPEC.md changes table

- **Sources:** `style-1-8` (Major), `design-1-15` (Nit)
- **Lines:** 22-25 against 480-491.
- **Discrepancy:** The Overview says that where the two documents disagree, SPEC.md is right and "this document must be corrected." The table lists six places where this plan overrides SPEC.md. The SPEC.md on disk still has the old text (17.1 parallel builds, 18.1 cache rule, "the two esbuild builds").
- **Suggested change:** Amend line 24: "Where the two disagree, SPEC.md wins, except for the six changes listed under 'Changes this plan makes to SPEC.md', which SPEC.md will be edited to match."

### C16. A framing sentence in Goals claims more than the goals deliver

- **Source:** `style-1-1`
- **Lines:** 71, against 80-83, 87-89, 95-98, 99-101.
- **Discrepancy:** Line 71 says "Each goal has a test that decides whether it is met." Four goals do not name a complete test: "No shared runtime", "Two dependencies", "Readable without script" ("readable" is not defined as a check), and "Errors over fallbacks" (tests each code, not the claim that "every construct" the compiler cannot handle produces one).
- **Suggested change:** Add the test to each of the four goals, or soften line 71 to "Each goal names its test where one exists."

### C17. The Open Questions intro misdescribes the list

- **Sources:** `style-1-2` (Major), `structural-1-5` (Nit)
- **Lines:** 127-128, against 139-146.
- **Discrepancy:** The intro says the first three can change the plan and "the rest are feature questions carried over from SPEC.md section 28.1." Items 4 and 5 (content files not tracked in dev; the linter on TypeScript 7) are not in SPEC.md 28.1.
- **Suggested change:** "The first three can change the plan. The next two come from this plan. The last ten are carried over from SPEC.md section 28.1." Or split the list into three labelled groups.

### C18. Several Open Questions entries do not state a question

- **Source:** `style-1-3`
- **Lines:** 137-138, 151-152, 153, 154, 156.
- **Discrepancy:** Entries such as "The event that triggers a lazy load is not replayed.", "Passing a callback to a child is refused.", "Workable but verbose.", "The most likely first request from real sites." and "The estimate is rough." are statements. "Workable but verbose" and "most likely first request" are also unsupported judgments; lines 64-66 say there are no users and no measurements.
- **Suggested change:** Phrase each as a decision, for example "Whether to replay the event that triggers a lazy load." For the estimate, cite SPEC.md section 26 and say what would change it.

### C19. Unsupported frequency and superlative claims

- **Source:** `style-1-4`
- **Lines:** 141-142, 582, 681-683.
- **Discrepancy:** "Content sites hit this constantly."; "It breaks on the most common use of a conditional."; "This sits badly with the stated audience and with the 'no HTML parser' bet in the Technical Plan." None is measured. The third is an opinion on the document's own decision inside a "Reason for Rejection" field, uses "bet" (a word the Technical Plan never uses), and refers to an audience stated only in SPEC.md section 2.
- **Suggested change:**
  - 141: "Any site whose `paths` reads content files is affected on every content edit."
  - 582: "It throws on `{x && <p>{x.field}</p>}` whenever `x` is empty."
  - 681-683: "Consequence: content inserted with `raw()` gets no link check and no policy hash (see Security)." Drop the audience remark or cite SPEC.md section 2.

### C20. Line 304 is incomplete or ambiguous

- **Sources:** `style-1-5` (Major), `structural-1-11` (Nit)
- **Lines:** 303-304.
- **Discrepancy:** "...and it keeps re-analysis after an edit to one file." A word appears to be missing, and the sentence conflicts with 306-307, where importers are recomputed when a module's facts change.
- **Suggested change:** "It also limits re-analysis after an edit to the edited file, plus its importers when its facts change."

### C21. Glossary terms are used without definition or pointer, and one concept has two names

- **Source:** `style-1-6`
- **Lines:** first uses at 13-15, 73-74, 78, 167, 259, 290-294, 363, 411, 505, 508.
- **Discrepancy:** Terms with no definition and no reference to the SPEC.md section 3 glossary: live component, behaviour, page entry, capture, marker, flush, attach function, projection, data island, load strategy, policy tag, source packages. The Overview, a goal title and CUJ 2 say "interactive component"; everything else says "live component". Nothing says they are the same thing.
- **Suggested change:** Add one sentence to the Overview pointing to SPEC.md section 3. Introduce the term once ("an interactive (live) component"), then use "live component" throughout. Say on first use that "policy tag" is the CSP `<meta>` tag.

### C22. "The owner", "the draft" and "reconciliation" are never defined, and process history is mixed into design rationale

- **Source:** `style-1-7`
- **Lines:** 482, 493-495, 513-517, 558-562, 571, 584-586, 595-597, 608-613, 621-623, 631, 641, 651, 660, 669, 679.
- **Discrepancy:** The header names an Author. The text refers to "the owner" as a separate party about fifteen times. "The draft", "when the draft was reconciled with SPEC.md" and "No brainstorm record exists as a file" refer to events the reader cannot see. Sentences such as "The owner chose this first, then reversed it" (621) record how the decision was made, not why the alternative was rejected.
- **Suggested change:** Define "the owner" once at the top of Alternatives Considered. Move the unconfirmed reading of the TypeScript instruction (558-562) to Open Questions. Cut lines 493-495 or reduce them to a note. Keep each rejection reason to the technical trade-off.

### C23. "Only three kinds of code reach the browser" leaves out the page entry

- **Source:** `style-1-9`
- **Lines:** 474-476 against 411-412, 420-421, 438, 454.
- **Discrepancy:** The sentence says only attach functions, behaviour files and helper modules reach the browser, "all produced ... by the client build". The page entry also reaches the browser and is generated by the page finaliser. In dev the dev client does too.
- **Suggested change:** "Four kinds of code reach the browser in a build: the page entry written by the page finaliser, and three kinds produced by the client build: ... In dev, the dev client is added."

### C24. Thresholds and conditions are missing from measurable statements

- **Source:** `style-1-10`
- **Lines:** 90-92, 132, 199, 373, 396-397, 547-550, 639-640.
- **Discrepancy:**
  - 90-92: the 300 ms goal names no hardware.
  - 199: CUJ 4 says "within 300 ms" with no percentile, while the goal is a 95th-percentile figure.
  - 132: "delayed for long" has no duration.
  - 550: "much slower" has no threshold.
  - 373: "sized to the machine" gives no rule.
  - 396-397: "that edit is as slow as the `paths` function" is imprecise.
  - 639-640: "slow writes on some machines" names neither the machines nor the cost.
  - 547: "about 2 to 3 ms" omits the conditions SPEC.md 28.2 records (200 synthetic components, Windows x64).
- **Suggested change:** Name the reference machine; make CUJ 4 say "within the edit-loop target"; give a date or milestone for the TypeScript 6 fallback; give a figure for when the Rust decision is revisited; state the worker-count rule; rewrite 396-397 as "that edit takes at least as long as the `paths` function runs."

### C25. "Additional Resources" and "Future Improvements" are nested under Non-Functional Requirements

- **Sources:** `structural-1-3` (Major), `style-1-24` (Nit, part)
- **Lines:** 746 and 754.
- **Discrepancy:** Both are H3 under `## Non-Functional Requirements` (694). A reference list and a backlog are not non-functional requirements, and any generated table of contents will misfile them.
- **Suggested change:** Promote both to H2.

---

## 🟢 Nit

### C26. Alternatives are lettered out of order

- **Sources:** `design-1-21` (part), `structural-1-4`, `style-1-22`
- **Lines:** 519-690; 611-612.
- **Discrepancy:** Order is A to I, then P, L, M, N, O, J, K. Line 611 refers to "the next two alternatives" by position.
- **Suggested change:** Re-letter in document order and cite by letter.

### C27. Component id stability is overstated

- **Source:** `design-1-16`
- **Lines:** 376-378, 684-690.
- **Discrepancy:** Ids are said to "depend only on the component itself". SPEC 16.5 gives colliding components a fifth letter, so adding a component can rename an existing one. With four letters and 200 components a collision is plausible.
- **Suggested change:** State the alphabet and the collision odds, or lengthen the id.

### C28. The spike behind the Rust rejection is not reproducible

- **Source:** `design-1-17`
- **Lines:** 27-29, 546-550, 749-750.
- **Suggested change:** Check the scripts in and record the numbers with them.

### C29. `node:fs` recursive watching is assumed reliable

- **Source:** `design-1-18`
- **Lines:** 457.
- **Discrepancy:** No mention of duplicate events, editors that save by rename, Linux watch limits or network and virtual file systems.
- **Suggested change:** State debounce and de-duplication, and a polling fallback or a documented limit.

### C30. The head placeholder assumes charset and viewport tags sit literally in the root layout source

- **Source:** `design-1-19`
- **Lines:** 409-412.
- **Discrepancy:** Behaviour is undefined when those tags come from a child component, are conditional, or are absent.
- **Suggested change:** Define the rule, or add a diagnostic.

### C31. The change classifier is underspecified

- **Source:** `design-1-20`
- **Lines:** 441-455; 334-336.
- **Discrepancy:** It compares "hashes before and after" without saying of what. It does not say how a change to "a page's data" is detected when `paths` is cached, or how the server knows which open pages are affected. The incremental registry of live components needs a removal rule for deleted components.
- **Suggested change:** Specify the hash inputs, the page-affected test and the removal rule.

### C32. Reference host and test `render` consistency

- **Source:** `design-1-21` (remaining parts)
- **Lines:** 84-86; 465-467 against 353.
- **Discrepancy:**
  - `python3 -m http.server` on Windows can label `.js` from the registry as a non-JavaScript type, which stops module scripts.
  - Test `render` runs the server variant in the test's own process, while line 353 says the server bundle never runs in the main process.
- **Suggested change:** Note that the reference run is on Linux CI, or state the caveat. Add one sentence on why the unload problem does not matter for tests.

### C33. The parts table does not match the diagram above it

- **Source:** `structural-1-6`
- **Lines:** 227-266.
- **Discrepancy:** The diagram shows "config" and the milestone table (501) lists it in M0, but the Part / Job table has no Config row.
- **Suggested change:** Add a Config row, or remove it from the diagram.

### C34. Horizontal rules are used inconsistently

- **Source:** `structural-1-7`
- **Lines:** 7, 692, 744, 764.
- **Suggested change:** Use a rule between every H2, or only at the specification / implementation-plan boundary.

### C35. Bullet styles are inconsistent within and across sibling lists

- **Source:** `structural-1-8`
- **Lines:** 698-720, 724-732, 736-742, 756-762.
- **Discrepancy:** "Security and privacy" uses bold lead-ins in three different forms; "Performance" and "Release and rollback" use none; "Future Improvements" puts two bold terms in one bullet (761).
- **Suggested change:** Pick one bullet pattern for these subsections; split line 761 into two bullets.

### C36. SPEC.md references are unlinked and styled several ways; other reference formats vary

- **Sources:** `structural-1-9`, `style-1-23`
- **Lines:** for example 29, 79, 128, 135, 266, 296, 369, 486-491, 502, 536, 622, 629, 724, 749.
- **Discrepancy:** "SPEC.md section 28.2", "SPEC.md 6.2" and bare "17.1:" all appear, none linked although SPEC.md has stable anchors. Line 749 names SPEC.md without a link while 748 has one. "Milestone 1" (135) sits beside "M1" (502). "Analyse" / "analyse" and "Emit-server" / "emit-server" both appear in running text.
- **Suggested change:** Use one form of each, for example `[SPEC.md 6.2](../../SPEC.md#62-page-modules)`.

### C37. Two table rows overflow the column alignment

- **Source:** `structural-1-10`
- **Lines:** 487 and 501.
- **Suggested change:** Re-pad the tables or shorten the cells.

### C38. Unmeasurable comparison at line 53

- **Source:** `style-1-11`
- **Discrepancy:** "what a careful person would have written by hand" cannot be measured.
- **Suggested change:** "direct DOM code with no runtime, comparable in size to hand-written code (see Goals)".

### C39. Filler and vague size words

- **Source:** `style-1-12`
- **Lines:** 13, 15, 33, 64.
- **Discrepancy:** "one small script", "no `<script>` tag at all", "very little script", "That is a real case, but it is one project."
- **Suggested change:** Drop "small" and "at all". Shorten the last to "That is one project."

### C40. Metaphor

- **Source:** `style-1-13`
- **Lines:** 47, 49-50, 526.
- **Discrepancy:** "pays for the whole runtime", "The cost moves but stays", "still pays for a runtime".
- **Suggested change:** "downloads the whole runtime"; "The cost remains in a different place: each island ...".

### C41. "cannot compile well"

- **Source:** `style-1-14`
- **Lines:** 183, 573.
- **Suggested change:** Use the precise form from line 95, "cannot turn into direct DOM code", in the CUJ 3 title too.

### C42. "two helper processes it does not write itself"

- **Source:** `style-1-15`
- **Lines:** 224-225; 248.
- **Discrepancy:** Awkward phrasing, and the AWS CLI is a third external process.
- **Suggested change:** "two child processes running third-party programs (the TypeScript compiler and esbuild)", and mention that deploy also runs the AWS CLI.

### C43. The four session calls are written in conversational first person

- **Source:** `style-1-16`
- **Lines:** 273-275.
- **Suggested change:** "return a file's syntax tree; return the types of a set of nodes in one request; record that a file's text changed; close."

### C44. "a few facts", "a small facts record holding exactly those answers"

- **Source:** `style-1-17`
- **Lines:** 298, 300-301.
- **Suggested change:** "three facts" and "a facts record holding those answers".

### C45. Colloquialisms

- **Source:** `style-1-18`
- **Lines:** 398, 603.
- **Suggested change:** "pile up" → "accumulate"; "Fewest moving parts" → "No extra thread or process".

### C46. Ambiguous or unquantified phrases in Alternatives E and F

- **Source:** `style-1-19`
- **Lines:** 566, 577, 581.
- **Suggested change:**
  - "Nothing extra to type" → "No extra syntax".
  - "Simplest generated code" → "Generated code only toggles an attribute."
  - "TypeScript's narrowing tells the author the code is safe" → "The type checker accepts the code, so the author gets no warning."

### C47. "less proven ways to write a custom rule"

- **Source:** `style-1-20`
- **Lines:** 658-659.
- **Suggested change:** State the fact, for example that the custom-rule API is newer or marked experimental, if that is what is meant.

### C48. Repeated statements

- **Source:** `style-1-24` (remaining part)
- **Lines:** content-file limitation at 139-143, 400-403, 487, 756-758; TypeScript beta risk at 130-133, 669-671, 738-740.
- **Suggested change:** State each once in full and cross-reference elsewhere.

---

## What the reviewers found to pass

- Problem statement, goals, non-goals, architecture and data flow are present and readable by a newcomer.
- One H1, H2 for main sections, H3 below; no skipped levels. All six CUJs use Given / When / Then; all sixteen alternatives use Pros / Cons / Reason for Rejection.
- Markdown is well formed, and counts in prose ("three stages", "six changes") match the content.
- The link to `SPEC.md` resolves, and each SPEC section number and diagnostic code that was checked exists and says what the design claims.
- The document states where its evidence is weak (61-67) and where reasons were not recorded.

## Outside the audited range (not a finding)

Line 781 generates the JSX types from TypeScript's DOM library, while SPEC.md section 24 says "from web platform data". That looks like a seventh change to SPEC.md that the table at 484-491 does not list. Stage 5 and Stage 6 raised the same point; it belongs to the Stage 9 review of the implementation plan.

## Traceability

| Consolidated | Source findings |
| --- | --- |
| C1 | design-1-1, structural-1-2, style-1-21 |
| C2 | design-1-2, structural-1-1 |
| C3-C14 | design-1-3 to design-1-14 |
| C15 | style-1-8, design-1-15 |
| C16 | style-1-1 |
| C17 | style-1-2, structural-1-5 |
| C18, C19 | style-1-3, style-1-4 |
| C20 | style-1-5, structural-1-11 |
| C21-C24 | style-1-6, style-1-7, style-1-9, style-1-10 |
| C25 | structural-1-3, style-1-24 (part) |
| C26 | design-1-21 (part), structural-1-4, style-1-22 |
| C27-C31 | design-1-16 to design-1-20 |
| C32 | design-1-21 (part) |
| C33-C35 | structural-1-6 to structural-1-8 |
| C36 | structural-1-9, style-1-23 |
| C37 | structural-1-10 |
| C38-C47 | style-1-11 to style-1-20 |
| C48 | style-1-24 (part) |
