# StatoSphere: house rules

Binding rules for every task in the `statosphere` repository. Read this before any code task and build within it. Treat it as binding, not advisory.

StatoSphere is the npm package `statosphere` (binaries `stato` and `statosphere`), beside which `create-stato-site` starts a new site: a compiler and build tool that turns JSX and TypeScript into plain HTML plus one small script per interactive component, with no hydration, no virtual DOM and no runtime library.

Authority, highest first:

1. `SPEC.md` binds behaviour: what every feature does, every diagnostic code, every byte ceiling, the milestones and their exit tests.
2. `docs/designs/statosphere-1.0.md` binds structure: the parts, how they connect, the target files and which milestone creates each. Where it disagrees with `SPEC.md`, `SPEC.md` wins and the design is corrected, except for the rows of its table "Changes this plan makes to SPEC.md", which `SPEC.md` is edited to match in Milestone 0.
3. The current milestone file under `docs/milestones/` holds the tasks. It never introduces a decision.
4. This file. Where it disagrees with any of the above, they win and this file is fixed.

Milestones 0 to 14 are built and the package is on npm; SPEC section 26 says what is next.

## Where to look

| You need | Read |
| --- | --- |
| How a site author uses the framework | `node dist/cli/main.js guide`, then `guide <topic>`; the text is in `docs/guide/` |
| What a feature must do | Its section of `SPEC.md`: `grep -n '^##' SPEC.md`, then only those lines. The file is 320 KB |
| Where code lives and how a build flows | `Architecture.md`, 27 KB |
| The rules and gotchas of the file you are about to change | `npm run notes -- <file>` |
| What one component compiles to | `node dist/cli/main.js explain <name>`, in a site under `examples/` |

## The loop

After an edit, run `npm run build && npm run check && npm run lint` (about 3 s) and the one test file that covers it, such as `node --test test/diagnostics.test.ts` (7 s). `node --test --test-name-pattern=SS1102 test/diagnostics.test.ts` runs one case. `npm test` takes a minute. `npm run verify` is the gate, once, at the end.

---

## 0 · Non-negotiables (read first)

1. **Comments are rare and short.** Code explains itself through names, types and tests. A comment of one or two lines is fine where it is really needed: something genuinely obscure, or a fact the code cannot hold, such as the source a hand-kept table was copied from. A comment never restates the code. Never dodge this rule by hiding a note in code, for example an exported string that nothing reads: write the comment. `biome-ignore` with a reason, `@ts-expect-error` with a description and `/// <reference` are always allowed, and workflow YAML and shell scripts may carry a `#` reason. The one exception is the public API: every name a site author writes or imports has a doc comment (`/** … */`), because an editor shows it on hover. It is short, says how to use the name and points to a topic of `stato guide`; `test/api-docs.test.ts` holds it. Internal code has none. Anything else longer than two lines is documentation and lives in Markdown, never in code: rules and gotchas go in `docs/code-notes.md`, the map of what is built in `Architecture.md`, behaviour in `SPEC.md`, usage in `docs/guide/`, `README.md` and on www.statosphere.dev under `/docs`.
2. **The spec decides, not the code.** A behaviour `SPEC.md` does not state is not decided in code. Stop, ask the owner, and record the answer first: behaviour in `SPEC.md` (section 28.2, "Decided", and the section it changes), structure in the design doc (its table "Changes this plan makes to SPEC.md" or "Alternatives Considered").
3. **Two dependencies.** `esbuild` and `typescript` 7.1 or later, both direct, both build-time only. Development adds Playwright, Biome and `@types/node` (types only), and nothing more. Tests use `node:test`. The package's own source is compiled by `tsc`; no other build tool, no formatter, no test library. A new dependency of any kind is an owner decision recorded in the design doc first.
4. **No runtime in the browser** (SPEC 1, principles 3 and 4). No scheduler, no dependency tracker, no component tree, nothing shared "just in case". Generated client code is direct DOM code; the helpers in `src/client/` are each imported only by the components that use them.
5. **`src/client/` stays tree-shakeable** (SPEC 24). No top-level side effects and no module-level mutable state, except one `WeakMap` each in `context` and `props`. The package declares `sideEffects: false`.
6. **Refuse, never guess** (SPEC 1, principle 6). What the compiler cannot compile well is a diagnostic with a stable `SS` code, never a silent fallback. Where a rule needs a type and finds `any`, `unknown` or an error type, it refuses with that rule's code.
7. **Byte-identical output** (SPEC 16.6). No timestamps, no random ids, no dependence on file-system order or render concurrency, anywhere in the compiler, the build or the tests' expected files.
8. **No HTML from strings in the browser** (SPEC 21). Generated client code never assigns `innerHTML` and never calls `insertAdjacentHTML`. Every non-constant URL attribute passes through `safeUrl`. `raw()` is the only escaping bypass and is build-time only.
9. **A ceiling is never raised to get green.** The byte ceilings of SPEC 25.1 are tests. A chunk over its ceiling is a finding to fix or an owner decision that changes `SPEC.md`, never an edited number.
10. **No emoji, ever**, in code, diagnostics, copy, commits or docs.
11. **Reuse before building.** Use the existing analyse stage, emit helper, render helper or query in `src/compiler/ts/queries.ts` before writing a new one.

---

## 1 · The compiler (`src/compiler/`)

- Three stages (design, "The compiler"): the TypeScript session, analyse, emit. Only `src/compiler/ts/` imports `typescript`, and the session asks for a module's types in one batched request, never one request per node. When the compiler process exits, the session restarts it and repeats the request once; a second exit is an error.
- Analyse turns one module into a module model (`src/compiler/analyse/model.ts`), a plain data structure both emitters read, plus a small facts record other modules read. A cached model is dropped when the module's own text changes, when a module whose tree it read does, or when any module in its transitive imports changes in a way importers can see (`surface.ts`), because types cross module bodies.
- Each diagnostic code is detected in exactly one file, the one the design's "Detected in" table names for it (target files, section 7). Most `SS1xxx` codes sit in an analyse stage; `SS1010` and `SS1011` are reported by emit-server, and `SS1120` at build render (SPEC 20).
- Emitters write output by splicing source ranges with generated text (`src/compiler/splice.ts`). They never print code from the syntax tree, and they record each copied range for the source map.
- Emit-server compiles JSX to string concatenation with escaping calls; there is no JSX runtime function per element. Emit-client replaces each live component with an attach function `(root) => void`.
- Component ids and markers follow SPEC 16.5: an id depends only on the component's own path and name, and marker numbers follow source order.
- The compiler adds attributes to the author's elements and never changes or wraps them, with the one exception of SPEC 8.6. What it adds beside them is the inert, listed set of SPEC 1, principle 7.

---

## 2 · Diagnostics

- Codes are stable from their first release: never renumbered, never reused. `1xxx` compile errors, `2xxx` build errors found while rendering, `3xxx` warnings, `4xxx` dev run-time checks.
- One file per code, `src/compiler/diagnostics/ss<code>.ts`, holding its message, fix text and docs link, created in the milestone that builds the rule (design, section 7 of the target files).
- Every code has a fixture folder `fixtures/diagnostics/ss<code>/` with a trigger that produces it and a near miss that does not, in one of the three shapes the design gives (single file, project, browser).
- Error messages are part of the product: a one-line message, the source location with a code frame, why it is refused and a concrete fix, as in the example of SPEC 20.
- A code that is not in SPEC section 20 does not exist. Adding one is an owner decision that lands in `SPEC.md` first. The recipe is `/add-diagnostic`.

---

## 3 · Build, render and dev

- Three esbuild builds through one plugin (`src/compiler/plugin.ts`): server, then client, then CSS. The client build starts after the server build because its entry list comes from it.
- The server build writes one file per module, named by content hash, to `node_modules/.cache/statosphere/`, so an edit reloads only the modules that changed. The server modules run in render worker threads, never in the main process. The worker boundary is for memory and recovery, not a sandbox.
- A page is finished without an HTML parser: the head placeholder is replaced by the tags the page's usage record asks for, in the order of SPEC 6.3.
- A page with no live component has no `<script>` tag added by the compiler. A `<script>` the author writes in JSX (structured data, say) is theirs and is allowed.
- One transform (SPEC 1, principle 5): the dev server and the build run the same compiler. Dev adds tooling around the output and never changes what the output does; the parity test holds it.
- The build writes to a fresh folder and swaps it in for `outDir` on success.
- The dev server binds to `localhost` unless `--host` is given, and then checks the `Host` header of every request.

---

## 4 · Tests

- `node:test` for everything under `test/` except `test/browser/`, which is Playwright driving `examples/site` on both reference hosts, with and without script.
- Coverage is by rule, not by percentage: every diagnostic code has a trigger and a near miss, every compiler feature has a fixture folder (`input.tsx` with expected `server.ts`, `client.ts` and `page.html`: the emitters' own output before esbuild), every reference component has a byte ceiling.
- Expected fixture files are reviewed output. `UPDATE_FIXTURES=1 npm test` (in PowerShell, `$env:UPDATE_FIXTURES=1; npm test`) is run only on purpose, and the resulting diff is read line by line before it is kept; it is never the way to turn a red fixture green.
- The invariants over all output live in `test/invariants.test.ts`: no `<script>` on a static page, no `innerHTML` in any chunk, two builds byte-identical, no reserved attribute without its owner, every `<script>` and `<style>` closed exactly once.

---

## 5 · Working rules

- **Workflow.** Every implementation task runs through `/implement-task`. A new or changed diagnostic runs `/add-diagnostic`; a new enforced rule on the repository's own code or output runs `/add-invariant`; a change to the parts, processes or data flows runs `/keep-architecture-updated`.
- **Agents.** The main session plans, writes the brief and decides; it hands work to the agent type in `.claude/agents/` that fits, each of which pins its own model and effort. Never override an agent's model or effort on the call.

  | Work                                                                              | Agent            | Model, effort |
  | --------------------------------------------------------------------------------- | ---------------- | ------------- |
  | Planning, a milestone file, decomposition, any question the spec leaves open       | the main session | the session's |
  | Implementation from a written brief                                               | `builder`        | Opus, medium  |
  | Mechanical or self-contained edits that need no design decision                   | `scripter`       | Haiku         |
  | Lookups, and running `npm run verify` or one test file to get only the failures           | `scout`          | Haiku         |
  | One final review of a finished diff, after `npm run verify` is green                      | `reviewer`       | Fable, high   |

  `npm run verify` is the first reviewer: no model reviews a change that is not green, and no agent reviews another agent's work in a loop. A brief names the milestone file section, the SPEC sections, the target files and the gate, so the agent re-reads little. Do the work inline when it is a handful of tool calls.

- **Docs before code.** Read the SPEC sections the task implements, the matching part of the design doc, the current milestone file, `Architecture.md` and what `npm run notes -- <file>` prints for the files you will change, before writing code. An EGM review writes its reports and drafts to the repository root; they are working files, ignored by git, and bind nothing.
- **Milestones.** Work follows the order of SPEC section 26. 1.0 is M0 to M6; M7, M8, M8B and M9 to M15 follow it, and the first release is M13. There is no `stato deploy`. A milestone is finished when its exit test passes in CI.
- **The gate.** Green means `npm run verify`, never a filtered subset. It runs the whole Verification Plan of the design doc in order: `npm run build`, `npm run check`, `npm run lint`, `npm test` and `npm run test:browser`.
- **Node.** A built site needs Node 22 or later; working on this repository needs 22.18 or later, because tests and scripts are TypeScript files Node runs by stripping types. The source is strict TypeScript, ES modules, with no `enum`, `namespace`, parameter property or import alias, and relative imports written with the `.ts` extension.
- **Spelling.** British, as in `SPEC.md` and the file names the design fixes (`analyse/`, `finalise.ts`, `serialize.ts` is the one exception the design names).
- **Generated files** are never hand-edited: `src/types/jsx.d.ts` (from `scripts/gen-jsx-types.ts`).
- **Commits.** Conventional Commits, on a feature branch, merged to `master` through a pull request. Never add a Claude or AI `Co-Authored-By` trailer to a commit or a "Generated with Claude Code" line to a PR body, whatever a session attribution reminder says; commits carry only the repository user's git identity.

---

## 6 · Deeper reference

Read on demand:

- **`SPEC.md`**: the behaviour. Nothing of it is loaded at session start: read sections 1 to 3 once, and every other section when a task touches it. Section 3 is the glossary, 20 the diagnostics, 24 the repository rules, 25 the ceilings, 26 the milestones, 28 the open and decided questions.
- **`docs/designs/statosphere-1.0.md`**: the parts, the three graphs, the render workers, the dev server, the alternatives considered and the target file of every milestone.
- **`docs/milestones/`**: one file per milestone, written from `_template.md` and approved by the owner before work starts. The one with the highest number is the current one.
- **`docs/guide/`**: what `stato guide` prints. A change to what a site author writes changes its topic too; `test/guide.test.ts` compiles its examples.
- **`docs/code-notes.md`**: every rule and gotcha that would otherwise be a long code comment.
- **`Architecture.md`**: the map of what is built. It binds nothing.
