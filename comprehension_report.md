# Comprehension Report: Stage 6 (Comprehension Test)

- **Target:** `docs/designs/statosphere-1.0.md` (lines 1-1096; FeatureRange 1-765, DetailedRange 766-1096)
- **Reviewer:** `egm-comprehension`, fresh context, no conversation history
- **Standard:** none. The test is self-containment, not code-level detail.
- **Also read:** `SPEC.md` header, sections 1-3, 17.1, 18.1, 19, 20 (opening paragraph), 24-28 and the full heading list. Sections 4-16 and 21-23 were not read, so claims the design makes about those sections (for example 6.2 "props by reference", 5.3 config options) are not verified.

**Result:** no Blockers. The reviewer could paraphrase every section. 6 Major, 10 Nit.

**What this proposes**

StatoSphere 1.0 is a build tool, shipped as one npm package, that compiles pages and components written in JSX and TypeScript into plain HTML files plus one small script per interactive component, loaded only by pages that use it; a page with nothing interactive gets no script. The design splits the work into a compiler with three stages (a session that talks to the TypeScript 7.1 compiler in a child process, an analysis stage that produces a per-file "module model", and two emitters that write a server variant returning HTML strings and a client variant holding attach functions), three esbuild builds (server, then client, with CSS alongside), worker threads that run the server bundle to render pages, a finaliser that completes each page's head without parsing HTML, a writer, a dev server that pushes classified change events to the browser, and a deploy command that calls the AWS CLI. The detailed plan lists every file to create, grouped by folder and tagged with the milestone (M0 to M8) that creates it, and a verification plan based on fixtures, per-diagnostic trigger and near-miss tests, byte ceilings, and browser tests against two bare file servers. Behaviour is defined by SPEC.md; this document says how it is built and lists six places where it changes SPEC.md.

**How the existing system works, per this document**

There is no existing system. The repository holds only `SPEC.md` and `LICENSE`, nothing is implemented, and the only work done is one spike against the TypeScript 7.1 beta showing the compiler API returns the syntax trees and types needed, at about 2 to 3 ms per edited module on a synthetic project. What exists today, as the document describes it, is three ways authors add small scripts to content sites: hand-written per-widget scripts (small, but markup and script drift apart), component frameworks with hydration (one description, but the whole runtime ships), and islands tools (static pages are script-free, but each island still carries its framework's runtime). The evidence for the problem is one earlier site-builder project by the same author that used the hand-written approach; no code is shared with it.

---

## Findings

### 1. 🟡 Major: project vocabulary is used from the Goals onward with no definition and no pointer to the glossary

- **Scope:** whole feature range; first hits at lines 73-83 ("live component", "behaviour", "page entry", "client lists", "live props", "live context", "stores"), then 179, 285-294, 362-366.
- **Rationale:** `SPEC.md` section 3 has a glossary that defines most of these (live/static component, root, rune, binding, capture, marker, flush, attach, page entry, chunk, projection, client list, behaviour). The design never mentions that glossary; it links `SPEC.md` only as "the behaviour of each feature". A fresh reader meets "live component" in the first goal and "capture", "marker", "flush plan", "attach function" in the module model list (285-294) without knowing a definition exists one click away.
- **Not in the SPEC glossary and not defined in the design either:** "data island" (505, 877, 917), "load strategy" / "eager" / `load="interact"` (78, 151, 363, 420), "host element" (594, 860), "store" and "context" / "live context" (82, 300), "control bindings" (505, 862), "capture narrowing" (505, 544), "source package" (508, 1055), "layout chain" (332, 923), "`<Head>`" and "hoisted" head content (364), `$id()` (376), `data-i` and `data-v` (875), `data-enhanced` and who sets it (215).
- **Suggested change:** add one sentence to the Overview: "Terms such as live component, capture, marker, flush, attach and page entry are defined in SPEC.md section 3." Then add a short local list for the terms the glossary lacks, each with one line and its SPEC section number.

### 2. 🟡 Major: `paths` is central to the design and is never explained

- **Scope:** first used at line 139 (Open Questions); then 243, 330, 356-403, Alternatives H, I, P (601-633), 938.
- **Rationale:** the worker design, the cache key, the recycle rule and three alternatives all turn on `paths`. The closest the document comes is the table cell "The route's list of `{ params, props }`" (358). It never says that a dynamic route's page module exports a `paths` function, that it runs at build time, that it decides which pages the route produces and supplies their props, or that it may be slow or read files. The reader has to infer all of this.
- **Suggested change:** before line 139, or at the top of "Rendering in worker threads", add two sentences: what `paths` is, who writes it, when it runs, and what it returns, with a pointer to `SPEC.md` 6.2.

### 3. 🟡 Major: the document says SPEC.md wins on disagreement, then lists six places where it overrides SPEC.md

- **Scope:** lines 22-25 versus "Changes this plan makes to SPEC.md" (480-495) and line 799.
- **Rationale:** the Overview says "Where the two disagree, SPEC.md describes the intended behaviour and this document must be corrected." The table at 484-491 lists six disagreements where this plan is the one to follow, and `SPEC.md` is to be edited in M0. Until that edit happens the two rules conflict, and a reader who stops at the Overview will treat the plan as wrong on, for example, parallel builds. There is also `SPEC.md` text the table does not cover: 18.1 says "Two esbuild contexts (server graph and client graph)" while the table cites only section 24 for the two-versus-three builds point, and `SPEC.md` 24 says `jsx.d.ts` is generated "from web platform data" while line 781 generates it from TypeScript's DOM library and calls that a choice `SPEC.md` "leaves open".
- **Suggested change:** amend the Overview sentence to "…except for the six changes listed under 'Changes this plan makes to SPEC.md'". Add `SPEC.md` 18.1 to the builds row, and either add a row for the `jsx.d.ts` source or say why it is consistent with section 24.

### 4. 🟡 Major: "what runs in the browser" is stated three ways that do not agree

- **Scope:** lines 99-101 (Goals), 80-83, 472-478, and 962.
- **Rationale:** the goal says "Nothing from the package runs in the browser except code the compiler emitted for that page." But lines 474-478 list helper modules as one of three kinds of code that reach the browser, and those are hand-written files in the package (`src/client/`, lines 969-973), not compiler output. The "only three kinds" list also leaves out the page entry, which the document says is generated by the build from the usage record (420-421, 944) and which every interactive page loads. In dev, the dev client, overlay and run-time checks (960-962) also run in the browser and are not mentioned in either statement.
- **Suggested change:** make one statement and reuse it: compiled attach functions, the site's behaviour files, the page entry, and the package's helper modules for the five named features; state separately that dev adds the dev client and checks.

### 5. 🟡 Major: "all SS1xxx rules are checked in analyse, and nowhere else" contradicts SPEC.md

- **Scope:** line 296; related lines 365-366, 587, 902, 914.
- **Rationale:** `SPEC.md` section 20 says two 1xxx codes, `SS1120` and `SS1320`, "are reported at build render, because they depend on what a component outputs." The design's own render context carries a "branch flag" and a "parent marker" (914), which looks like the render-time check, but nothing connects them. The usage record is said to carry "any `SS2xxx` error found during render" (365), so it is unclear how the two render-time 1xxx codes get back to the main process. The meaning of the code ranges (1xxx compile, 2xxx render, 3xxx warnings, 4xxx dev checks) is also never stated in the design.
- **Suggested change:** change 296 to name the two exceptions and say where they are raised and how they are reported; add one line giving the four code ranges, pointing to `SPEC.md` section 20.

### 6. 🟡 Major: several goals do not connect to a test in the file plan, although the Goals section says each one has a deciding test

- **Scope:** line 71 ("Each goal has a test that decides whether it is met"); goals at 90-92 and 99-101; plan at 986-1004 and 1089-1091.
- **Rationale:** the edit-loop goal is stated for "a site of 200 components and 500 pages". The verification plan measures it "on the example site" (1090), which per section 16 is about ten pages, and no 200/500 fixture or generator appears in the file list. `test/dev.test.ts` (998) lists the classifier, parity and `paths` reuse, not timing. The "Two dependencies" goal has no named test either. The reader cannot tell what decides these two goals.
- **Suggested change:** name the test and the site each goal is measured on, or restate the goal to match what will be measured.

### 7. 🟢 Nit: garbled sentence about facts and re-analysis

- **Scope:** lines 303-305.
- **Rationale:** "…and it keeps re-analysis after an edit to one file." The sentence appears to be missing a word (local to? limited to?). As written it also sits oddly beside 306-307, which says a model is recomputed when an imported module's facts change, so an edit can touch more than one file. The quoted phrase "knowing only the child's declaration" has no source.
- **Suggested change:** "…and it limits re-analysis after an edit to the edited file, plus its importers only when its facts change." Cite the SPEC section the quote comes from.

### 8. 🟢 Nit: "policy" is never tied to Content Security Policy

- **Scope:** lines 411 ("the policy tag"), 416 ("Policy hashes"), 508, 712 ("the default policy blocks them"); CSP appears only at 244 and 945.
- **Suggested change:** write "the Content Security Policy (CSP) `<meta>` tag" on first use at 411.

### 9. 🟢 Nit: the detailed plan names many SPEC rules without a section reference

- **Scope:** lines 820 and 955 ("host level 0, 1 or 2"), 848 ("single-root rule"), 852 and 882 ("already-fired checks"), 856 ("collision rule"), 865 ("provider rule"), 866 ("the `key` rule"), 879 ("ownership check"), 914 ("branch flag", "parent marker"), 915 ("replace-by-identity rule"), 956 ("`?nojs` and `?explain`"), 962 ("state freezing"), 1000 ("the bucket refusal"), 1054 ("`reflect`").
- **Rationale:** each is a label for behaviour defined in `SPEC.md`, but the cell gives no section number, unlike the cells that do (for example 939 "SPEC.md 6.3", 1038 "SPEC.md section 4"). This is not a request for more detail, only for the pointer.
- **Suggested change:** append the SPEC section number to each of these cells. Host levels in particular need one line or "SPEC.md 19.1", since `stato preview` depends on them.

### 10. 🟢 Nit: the diagnostics-by-milestone table gives codes only

- **Scope:** lines 893-906.
- **Rationale:** the intro cites `SPEC.md` section 24 (the one-file-per-code rule); the codes themselves are listed in section 20, which is not mentioned. Only `SS1102`, `SS1320`, `SS1201` (indirectly), `SS2020` and `SS2070` are explained anywhere in the design.
- **Suggested change:** add "codes are listed in SPEC.md section 20".

### 11. 🟢 Nit: the Open Questions intro miscounts what comes from SPEC.md

- **Scope:** lines 127-146.
- **Rationale:** "The first three can change the plan; the rest are feature questions carried over from SPEC.md section 28.1." Items four and five (content files not tracked in dev; the linter on TypeScript 7) are not in `SPEC.md` 28.1, which has ten items starting with the text wrapper. Also, line 133 says a fallback to the TypeScript 6 API "puts the 300 ms goal at risk" without saying why (presumably the older compiler is slower).
- **Suggested change:** say "the next two arise from this plan; the last ten are carried over from SPEC.md 28.1", and add the reason to line 133.

### 12. 🟢 Nit: "the owner", "the draft" and "reconciliation" refer to history the reader cannot see

- **Scope:** lines 482, 493-495, 515-517, 559-562, 610-613, 621-623 and most "Reason for Rejection" entries.
- **Rationale:** "the owner" is never identified (the author? someone else?). "Three points where the draft first differed now follow SPEC.md" (493) describes an earlier draft of this document that is not available, so the sentence tells the reader about a change they cannot observe.
- **Suggested change:** define "the owner" once; reword 493-495 to state the current position only, or drop it.

### 13. 🟢 Nit: alternatives are lettered out of order

- **Scope:** lines 519-690. Order is A to I, then P, L, M, N, O, J, K. Line 611 says "see the next two alternatives", which means I and P.
- **Suggested change:** re-letter in sequence and refer to alternatives by letter.

### 14. 🟢 Nit: two different "Node module hooks" and no stated purpose for `statosphere/register`

- **Scope:** lines 347-349 and 933 (the worker's loader hook), 459 and 468-470, 983-984 (`statosphere/register`).
- **Rationale:** the heading "Deploy, tests and the Node hook" suggests one hook; there are two with different jobs. The document says what `statosphere/register` does (compiles `.tsx` on import) but not who uses it or why. Its location in `src/test/` hints at test runners.
- **Suggested change:** call the first "the bundle loader hook" throughout, and add one clause on when an author uses `statosphere/register`.

### 15. 🟢 Nit: small count and timing mismatches

- **Scope and rationale:**
  - Line 727 says the edit loop includes "two incremental esbuild rebuilds"; the dev diagram (432-435) and the table at 328-332 show three builds including CSS.
  - Line 793 has `eslint.config.js` (M0) turning on the custom rule, but the rule file is created in M5 (794).
  - Line 508 says "the two output modes" without naming them; `SPEC.md` M7 lists `urls: "file"` and `scripts: "inline"`, while lines 924 and 990 speak of two `urls` modes.
  - Lines 224-225 say "two helper processes"; deploy also runs the AWS CLI (248).
- **Suggested change:** align each pair.

### 16. 🟢 Nit: "reference site", "reference components", "parity test" and milestones are used before they are introduced

- **Scope:** "reference site" at 84, defined at 1023; "reference components" at 76; "parity test" at 798 and 998 (what is compared between `stato dev` and `stato preview` is not said); "Milestone 1" at 135, milestone table at 497, pointer to `SPEC.md` section 26 only at 1087. `stato preview` and `stato check` appear only in the file table (818, 820) and not in the parts table at 252-266.
- **Suggested change:** add "(`examples/site/`)" at line 84, one clause on what the parity test compares, and "(milestones M0 to M8, SPEC.md section 26)" at line 135.
