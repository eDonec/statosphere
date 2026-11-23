# Milestone M1: the compiler core

- **Written against:** `bf4386a` on `master`
- **Approved by the owner:** nader.zouauoi, 2026-11-22.
- **Readiness review:** 2026-11-22, EGM five-stage review (zoom out, comprehension, critic, intermediate zoom out, implementation readiness), findings resolved. The text was not reviewed again after the fixes.

A milestone file never introduces a decision. The decisions M1 needed are the rows of "Decisions" below, which the owner confirmed on 2026-11-22. Task 0 records them in `SPEC.md` (section 28.2 and the section each changes) and in the 1.0 design before any code is written. A new question that `SPEC.md` does not answer stops the milestone and goes to the owner.

No separate M1 design document exists. The contracts the 1.0 design leaves to each milestone ("a short plan of their own with exported signatures and an ordered task list") are in the "Design" section of this file.

Every reference of the form "`SPEC.md` 8.8" is a section of [`SPEC.md`](../../SPEC.md). "The 1.0 design" is [`docs/designs/statosphere-1.0.md`](../designs/statosphere-1.0.md). "The house rules" are [`.claude/CLAUDE.md`](../../.claude/CLAUDE.md); house rule 2 says that a behaviour `SPEC.md` does not state is decided by the owner and recorded in `SPEC.md` before any code.

## Objective

M1 delivers the compiler core. Its row in `SPEC.md` 26 is: "`$state`, `$derived`, bindings, text bindings, handlers, loops with index and delegation, captures, markers, page entry", with the exit test "`Counter` and `Tabs` work in browsers and meet their ceilings". In the 1.0 design it builds analyse, the module model, emit-client, the client build and the page entry.

M1 tests whether the compiler approach meets its own numbers: a `Counter` chunk of at most 300 bytes, a `Tabs` chunk of at most 450 bytes and a page entry of at most 200 bytes, minified and before compression, with no runtime library (`SPEC.md` 25.1). `SPEC.md` 26 states the consequence of a miss: "if `Counter` and `Tabs` cannot meet their ceilings with readable diagnostics, the design is revisited before anything else is built".

## Scope

**In:** the rows of the table "Scope of M1" under "Design", each with its `SPEC.md` section.

**Out**, each refused by name in M1 unless noted (the section of `SPEC.md` is in "Named refusals"):

*   **The dev server, the model cache, source maps and dev-mode ids.** M2.
*   **Conditional branches on state, `$ref`, `$effect`, `$client`, `load`,
    `use` and behaviours.** M3.
*   **The rest of the run rules of `SPEC.md` 8.11**: flushing after a
    callback, before an `await` and after a run that throws. M3 (D3).
*   **Handlers that already fired before attach, and passive listeners**
    (`SPEC.md` 9.2). M3 (D2).
*   **Projections, data islands, control bindings and computed keys on
    captures.** M4. **Client lists and `safeUrl`.** M5.
*   **Live props, contexts and stores.** M6.
*   **`entry: "file"`, the policy tag, budgets and captures in the report.**
    M7.
*   **The general forms of D13, D17, D18, D49 and D52.** No milestone
    builds them yet; assigning one is a later owner decision.

## Open questions this milestone meets

Of the open questions of `SPEC.md` 28.1, M1 meets three:

*   **Question 1, the text wrapper.** M1 builds the `<span>` as `SPEC.md` 8.6
    states it. Comment anchors are not built.
*   **Question 4, handlers across components.** M1 builds the refusal,
    `SS1201`.
*   **Question 9, the reserved attribute prefix.** M1 builds `SS1012` with
    the twelve fixed names of `SPEC.md` 7.5. A configurable prefix is not
    built.

Questions 2, 3, 5, 6, 7, 8 and 10 of `SPEC.md` 28.1 are not needed here,
because they concern later milestones.

## Decisions

Kind **B**: a behaviour `SPEC.md` does not state, which house rule 2 says is
recorded in `SPEC.md` before code. Kind **C**: two documents disagree. Kind
**S**: structure, recorded in the 1.0 design. The owner confirmed
every row on 2026-11-22. The numbers D1 and D40 are not used.

| # | Kind | Decision | Other option, and why it was not chosen | When the decision fails |
| - | ---- | -------- | --------------------------------------- | ---------------------------- |
| D2 | C | `SPEC.md` 9 is split: M1 builds handlers, delegation, non-bubbling events and the `Capture` suffix; M3 builds already-fired events and passive listeners. `SPEC.md` 26 gives "event rules (section 9)" to M3; the 1.0 design's file table gives all of `SPEC.md` 9.2 to M1 | Build all of `SPEC.md` 9.2 in M1 (Alternative G): adds tables and tests that bear on neither reference component | A site needs `onScroll`, or `onLoad` on an image, before M3 |
| D3 | C | Of `SPEC.md` 8.11, M1 flushes when a handler returns. State assigned in a nested callback or after `await` is refused until M3, and no `try`/`finally` is emitted | Build all of `SPEC.md` 8.11 now: the same argument as D2 | A component needs a timer or a fetch before M3 |
| D4 | S | A construct M1 does not compile is refused with a plain `Error`, as M0 does. The check moves from emit-server to `analyse/index.ts` | A temporary `SS` code for each: rejected, because codes are never reused | None known |
| D5 | C | Two fixed elements that handle the same event share one delegated listener, as `SPEC.md` 9.2 says, though the chunk printed in `SPEC.md` 4 shows two direct listeners. Measured: 260 bytes delegated, 291 direct | Direct listeners (Alternative E): 31 bytes larger for `Counter`, and it contradicts `SPEC.md` 9.2 | A component with many fixed handlers on unrelated events gains nothing from delegation; the cost is nil |
| D6 | C | The id hash input is the path relative to `srcDir` (`SPEC.md` 16.5), not the project root (the 1.0 design) | The 1.0 design's version: `SPEC.md` outranks it | A component outside `srcDir` hashes a path that starts with `../`. The id is still unique |
| D7 | C | The entry for eager components only puts the `try` inside the loop with no `m` function: 181 bytes against 199 for the text of `SPEC.md` 4. M3 changes the template when a lazy strategy needs `m` | Keep the `SPEC.md` 4 text: 1 byte under the ceiling with a 7-letter file name, so a longer name or a `base` breaks it | M3 has to keep two shapes in step until it replaces this one |
| D8 | B | A live component is declared at the top level of its module. One declared inside another function is a named refusal | Lift the function: fails when it closes over outer locals | An author wants a live component built by a factory function |
| D9 | B | A component is live when it declares `$state` or has an `on*` handler on a host element. `$derived` alone does not make it live | Any rune makes it live: costs a chunk that does nothing | None known |
| D10 | B | A literal state initialiser (inlined, not captured) is a number, string, template with no substitution, boolean, `null`, a negative number, or an array or object literal of those | Capture everything: costs `data-p` bytes on every instance | None known |
| D11 | B | Capture slots follow the source order of the first read. A state initialiser that is not a literal is one capture of its whole value | Capture the names the initialiser reads and run it again in the browser: fails when the initialiser is build-only code | A large initial value is written into every instance |
| D12 | B | Before M4: a member chain captures its last field, a bare name captures the whole value, a computed key is a named refusal. Instance captures of any size go to `data-p`; the 2 KB data island is M4 | Refuse captures over 2 KB: the size is known only at render, and nothing is published before M3 | A page with a large capture changes its HTML when M4 lands |
| D13 | B | A marked element inside a `.map()` callback gets `data-i` when client code on that element reads the callback's index, and `data-v` when it reads another name of the callback. Client code that reads a name of an outer loop's callback is a named refusal. Elements are never indexed by their position in a match list | Index by position: 30 bytes smaller for `Tabs`, but wrong with no error for nested loops and for a result passed through `.filter()` or `.reverse()` | `SPEC.md` 11.3 shows `data-i` on the buttons only; the panels gain one attribute each |
| D14 | B | A marked element is `one` when the single `return` reaches it through host elements only; anything else is `many` and uses `querySelectorAll`, so an element the build did not render does not break attach | Always `querySelector`: throws at attach when the element is absent | None known |
| D15 | B | The root is never marked; its bindings and handlers use the attach parameter | Mark it like any element: costs an attribute and a lookup | None known |
| D16 | B | The statement for each attribute kind is fixed by the table "Binding statements" and two hand-kept tables. The static type only allows a shorter statement | Always `setAttribute`: larger, and contradicts the table of `SPEC.md` 8.4 | A browser without ARIA reflection sets nothing for an `aria-*` binding. Firefox added it later than the features of `es2022`; the exact version is confirmed in task 5 |
| D17 | B | `class`: a string type is assigned; an array or object literal is compiled to an expression; any other value is a named refusal. `style`: a string type is assigned to `cssText`; an object literal becomes one statement per entry; any other value is a named refusal | A function written into the chunk for the general case: machinery no reference component uses | An author passes a computed class list before the general form is built |
| D18 | B | Text: a binding whose type is `string` or `number` is assigned to `textContent`. Any other type is a named refusal | A function that drops booleans and joins arrays: the same argument as D17 | An author binds a `boolean` or an array as text |
| D19 | B | A derived constant read once, in a binding, is inlined there. Any other derived constant that client code reads is a function, called at each read. Bindings run in document order; adjacent bindings with the same mask share one guarded block | Compute each derived constant once per flush: the value was undefined when the block that computed it was skipped | A slow derived expression read by many bindings runs many times; M4 may add a cache (Alternative D) |
| D20 | B | M1 emits no `Object.is` check on assignment. Without effects the skipped assignment cannot be observed; M3 adds the check for state an effect reads | Always emit it: costs bytes on `Counter` (not measured) | None before M3 |
| D21 | B | `SS1002` is client code reading a build-time value whose static type has a `then` property | Unknown: `SPEC.md` 7.1 does not say what else "cannot be captured" | A value that cannot be captured for another reason gets `SS1131` |
| D22 | B | `SS1003` is decided by type: a capture whose type holds `Html`. `any`, `unknown` and error types are `SS1131` | By the name `children` only: misses JSX-valued props | None known |
| D23 | S | `SS1134` for a Node module reached through an imported module is found by the client build's resolver and reported through a function of `captures.ts` | Walk imports in analyse: the 1.0 design rejected a second import walk (its Alternative L) | None known |
| D24 | B | Elements that handle the same event and nest in the JSX all get direct listeners, so bubbling order is the browser's own | Emulate bubbling in the delegated listener: larger | None known |
| D25 | B | An id collision is settled after the server build: both components take a fifth letter, as `SPEC.md` 16.5 says, and their modules are emitted again. Two ids that are still equal at five letters stop the build with a plain error that names both components | More letters until they differ: an open-ended loop for a case of about 1 in 26 collisions | Two colliding components also share their fifth letter; the author renames one |
| D26 | S | The compiler's attributes follow the author's: `data-c`, `data-p` on a root; `data-r`, `data-i`, `data-v` on a marked element. `$c` and `$v` live in `render/serialize.ts` | Before the author's: the `SPEC.md` examples show them after | None known |
| D27 | B | A component's size is the byte length of its entry file plus every chunk that file imports statically. An entry's size is the byte length of the text inside its `<script>` element | The entry file alone: esbuild moves shared code out of it, so the number can pass while the page loads more | None known |
| D28 | S | `stato check` runs TypeScript's diagnostics and the server and client builds, with no render, so it reports no render-time code | Render too: then it is `build` without the write | An author expects `SS2020` from `check` |
| D29 | S | The models of a build sit in one map that `createServerGraph` creates and returns. `ModuleFacts` and `analyse/facts.ts` are not built in M1: nothing reads one module's facts while analysing another | Build the facts record now: a type with no reader | M3 or M6 has to add it; that is when its fields are known |
| D30 | S | The client variant exports each attach function as `$<Name>`; the entry module re-exports it as default | A default export per module: fails for two live components in one module | None known |
| D31 | S | A chunk is named after its source file. When a module holds more than one live component, each entry is named `<file>_<component>` | One name for both: accepted by esbuild, but the two files could not be told apart in a report | None known |
| D32 | S | `scriptBytes` is the entry plus every chunk the page loads eagerly; gzip at level 9 | Chunks only | None known |
| D33 | S | The text wrapper is `<span data-r>` with no other attribute, as `SPEC.md` 8.6 states | None | None known |
| D34 | S | The session gains `declarations`, `diagnostics`, three type-walk calls and `generation`. Names are resolved by the checker, not by a scope walk | A scope walk (Alternative C) | The 7.1 API changes before it is stable |
| D35 | B | An inline arrow function whose body is an expression or a block with no `return`, `var` or function declaration is spliced into the listener. Every other inline handler is kept as a function and called with the event. A handler that names a client function always gets a direct listener | Delegate named handlers too: rewriting `currentTarget` inside a function other code also calls is wrong for one of its callers | A component with many elements that share one named handler gets one listener each |
| D36 | B | A state assignment inside a binding expression or a derived initialiser is `SS1101`, because both also run at build time | Allow it: the build and the browser would disagree | None known |
| D37 | S | Emit-client writes plain JavaScript around copied author code and leaves all minifying to esbuild | Minify in the emitter (Alternative A) | esbuild's minifier leaves more than a ceiling allows; the gate measures that |
| D38 | S | `test/analyse.test.ts` is added, though the 1.0 design does not list it | Cover analyse only through fixtures: a wrong mask would show as a diff with no name | None known |
| D39 | B | A URL attribute bound to state is a named refusal until M5, when the plugin gives chunks the `safeUrl` helper module and its ceiling is measured. `src/client/safe-url.ts` already exists | Ship the helper in M1: `SPEC.md` 26 gives it to M5 | An author binds `href` to state before M5 |
| D41 | B | The client variant holds only the module-scope declarations and imports that client code reaches, found by analyse. A bare top-level statement is never copied. `SPEC.md` 16.4 says all of them are kept and esbuild removes the unused ones | Keep all: esbuild keeps any declaration whose initialiser is a call, so a module-scope `fetch` or file read would ship and run in the browser | Client code reaches a declaration through a path analyse cannot see; none is known, because reach follows resolved names |
| D42 | B | A reached module-scope declaration whose initialiser uses `await`, reads `process` or calls into a Node module is `SS1134` at the read in client code, as `SPEC.md` 8.8 requires | None | An initialiser that only the build can run for another reason (a path the build machine has) is bundled and fails in the browser |
| D43 | B | A site module that client code imports is bundled by esbuild as it is written. Its own module-scope code runs in the browser. `SS1134` covers a Node import anywhere in that graph (D23) and nothing else | Run reach analysis across modules: needs facts read across modules, which M1 does not build | A helper module with a module-scope `fetch` ships that call. Recorded as a known limit |
| D44 | B | M1 refuses by position, not by a list of constructs: state, derived constants and client functions may be used only in the positions under "The allow-list rule" | A list of refused constructs: it catches only what its author thought of | A legal use the rule did not foresee is refused, loudly; the fix is a new allowed position |
| D45 | B | The ownership filter of `SPEC.md` 16.4 is on unless the component's own JSX holds host elements only and its props type holds no `Html`. `SPEC.md` 16.4 ties it to "`children` or JSX-valued props" only | Props type only: a component that renders itself nests the same id with no JSX-valued prop | A component that renders a static component pays for a filter it does not need |
| D46 | B | A capture's type is accepted when it is built from `string`, `number`, `boolean`, `null`, literal and enum types, unions of those, arrays and tuples of accepted types, and plain object types whose properties are accepted, to three levels. `undefined` is accepted only as the type of an object property. Everything else is `SS1131` | The first draft's walk to depth 8 with a list of refused types: more requests, and silent on the types it did not list | A deep plain object is refused; the author captures the fields client code reads |
| D47 | B | A captured member chain stops before a call: `user.name.toUpperCase()` captures `user.name`. The chain is written into the server variant with `?.` at each step, so a chain under a build-time condition that is false yields `null` and does not stop the render | Evaluate as written: `{user && <button onClick={() => greet(user.name)} />}` would throw at render when `user` is `null` | Client code that reads the chain where it is `null` sees `null` where the author's code would have thrown |
| D48 | B | `serialise` refuses `NaN`, `Infinity`, `-Infinity`, `-0` and, outside an object property, `undefined` with `SS2020`. `undefined` as an object property is dropped, as `SPEC.md` 8.8 says | Write what `JSON.stringify` writes: the browser would read `null` or `0` where the build had another value | An author captures a computed number that can be `NaN` |
| D49 | B | In a live component, JSX that carries a handler or a binding is written in the `return` statement, and the component has one `return`. Other shapes are named refusals | Several return paths with slots written as `null`: machinery no reference component uses | An author writes an early `return` in a live component before M3 |
| D50 | B | A declaration whose name starts with `$` in a module that holds a live component is a named refusal. Generated names start with `$` | Rename author names on collision: copied code would no longer match the source | An author uses a `$`-prefixed helper in such a module |
| D51 | B | `SS1132` follows a value from `process.env` through direct `const` and `let` initialisers in the component body, and through destructuring of `process.env`. It does not follow a value passed in as a prop or held at module scope | Follow every path: needs data flow across components | A page passes `process.env.SECRET` to a component as a prop and a handler reads it. Recorded as a risk |
| D52 | B | A destructuring derived constant is supported for an object pattern of plain property names and an array pattern with no rest element. A pattern with defaults, nesting or a rest element is a named refusal | Support every pattern: each read would need its own rewrite rule | An author uses a nested pattern |
| D53 | S | The client build's entries are the live components some page rendered, taken from the usage records. It runs after render and before finalise. `stato check`, which does not render, uses every live component | Every live component: measured, a component no page renders can move a helper into a shared chunk that a rendered page then loads | A site that renders a different set of components gets differently split chunks; the split stays a function of the site alone |

## Terms

Terms `SPEC.md` 3 defines are used as defined there. The ones this file
leans on:

| Term | Meaning | Defined in |
| ---- | ------- | ---------- |
| Live component | A component whose body declares `$state` or writes an `on*` handler on a host element. It gets a script. Any other component is static | `SPEC.md` 7.1, D9 |
| Host element | An HTML or SVG element written in JSX (`<div>`), as opposed to a component (`<Card>`) | `SPEC.md` 7.1 |
| Root | The one host element a live component returns. Its instance lives there | `SPEC.md` 7.1 |
| Marker | `data-r` on an element client code must find: the component id plus a number | `SPEC.md` 16.5 |
| Attach function | The function `(root) => void` that replaces a live component in the browser | `SPEC.md` 16.4 |
| Chunk | One JavaScript file under `_stato/` that holds attach functions | `SPEC.md` 17.2 |
| Page entry | The inline `<script type="module">` that imports a page's chunks and calls each attach function on its root | `SPEC.md` 17.3 |
| Eager | The default load strategy: the component attaches as soon as the entry runs | `SPEC.md` 10.3 |
| Run | One stretch of client code after which the page is updated, such as one call of a handler | `SPEC.md` 8.11 |
| Flush | The function that writes the current state into the bound elements | `SPEC.md` 8.11 |
| Capture | A build-time value client code reads, written into the HTML and read back at attach | `SPEC.md` 8.8 |
| Ceiling | A byte limit of `SPEC.md` 25.1, enforced by a test | `SPEC.md` 25.1 |
| Reference hosts | The two plain file servers CI serves the example site from: `python3 -m http.server` and `busybox httpd` | `SPEC.md` 19.1 |
| Bench site | The generated site of 200 components and 500 pages that `scripts/gen-bench-site.ts` writes | `SPEC.md` 25.3 |
| Named refusal | A plain `Error`, with no `SS` code, for a construct M1 does not compile | "What M1 refuses" below |

## What exists after M0

M1 extends these M0 parts. Each is described in the 1.0 design and
`docs/milestones/m0-static-build.md`.

| Part | File | What it does today |
| ---- | ---- | ------------------ |
| Session | `src/compiler/ts/session.ts` | Talks to the TypeScript compiler process. Six calls: `files`, `tree`, `types`, `typeToString`, `changed`, `close`. `run` repeats a request once if the process exits |
| Splice | `src/compiler/splice.ts` | `createSplice` builds output by copying source ranges and inserting generated text |
| Emit-server | `src/compiler/emit-server/` | Rewrites JSX into calls of `$h` (join parts), `$t` (escaped text) and `$a` (one attribute), imported from `statosphere/render`. `refuseLaterFeatures` throws for every rune and every `on*` handler |
| Plugin | `src/compiler/plugin.ts` | One esbuild plugin with a server mode and a CSS mode. Server mode caches each compiled module by file and source text |
| Server graph | `src/build/server-graph.ts` | `createServerGraph` runs the server build and returns a `ServerBuild`. It rebuilds until the entry list is stable |
| Render | `src/render/` | Render workers produce a page's HTML and its usage record (`Usage` in `src/build/protocol.ts`), which already has `components` and `captures` fields that M0 leaves empty |
| Finalise | `src/build/finalise.ts` | `finalisePage` replaces the head placeholder with the page's head content and stylesheet links |
| Tables | `src/compiler/html-tables.ts` | Hand-kept sets such as `booleanAttributes` and `urlAttributes` |

## Measurements

Taken on 2026-11-22 with the repository's own `esbuild` 0.28.2 and
`typescript` 7.1.0-beta, on Node 24. The chunk inputs are the emitter outputs
printed under "Worked examples", bundled through one entry that re-exports
the attach function as default, with `bundle`, `format: "esm"`, `splitting`,
`minify`, `platform: "browser"` and `target: "es2022"` (the config default).

| Measured | Bytes | Ceiling |
| -------- | ----- | ------- |
| `Counter`, one delegated listener (D5 as chosen) | 260 | 300 |
| `Counter`, two direct listeners (Alternative E) | 291 | 300 |
| `Tabs`, loop index read from `data-i` (D13 as chosen) | 356 | 450 |
| `Tabs`, loop index taken from list position | 326 | 450 |
| `Tabs`, `data-i` and the ownership filter on | 423 | 450 |
| Page entry, one eager component, `try` in the loop (D7 as chosen) | 181 | 200 |
| Page entry, the text of `SPEC.md` 4 | 199 | 200 |
| Page entry, two eager components | 228 | none set |

What esbuild does, tested with virtual entries in a plugin namespace:

*   The `[name]` of a virtual entry `stato:component/<id>` is the id, not the
    source file's name. A file-based name needs entry points given as
    `{ in, out }` pairs.
*   Two entries with the same `out` name are accepted; their hashes differ.
*   Two live components in one module are moved into one shared chunk, and
    each entry becomes a 57-byte re-export. The page then makes two requests,
    and the entry file's size says nothing about what the page loads.
*   A helper module imported by two entries moves into a shared chunk even
    when no page renders one of the two components.

What the TypeScript 7.1 beta API does, tested on a five-line project:

*   `checker.getSymbolAtLocation(nodes)` takes an array and answers in one
    request. It returned a symbol for a local, a parameter, an import, a
    module-scope constant and library globals (`document`, `JSON`), and
    `undefined` for an undeclared name.
*   Each declaration is a handle with the declaring file's path and its node
    kind, available with no further request. Its offsets need
    `handle.resolve()`: about 0.1 ms for a declaration in the module's own
    file, about 29 ms for one in `lib.dom.d.ts`, which fetches that file.
*   `checker.getTypeOfSymbol(symbols)` takes an array.
    `getPropertiesOfType` and `getTypeArguments` take one type per call; the
    array form of `getPropertiesOfType` throws. A union's members come from
    `type.getTypes()`.

Consequences kept in this file: the delegated `Counter` is the smaller form;
position indexing is not needed to meet the `Tabs` ceiling; name resolution
by the checker works; type questions cost one request per distinct object or
array type, not one per level.

## Goals

Each goal names the test that checks it.

*   **`Counter` and `Tabs` work.** The components of `SPEC.md` 4 and 11.3 run
    on the reference site in Chromium, Firefox and WebKit on both reference
    hosts. `test/browser/site.spec.ts` clicks them and reads the DOM.
*   **The ceilings hold.** `test/sizes.test.ts` checks the four figures of
    `SPEC.md` 25.1 that M1 can measure: `Counter` at most 300 bytes, `Tabs`
    at most 450 bytes, the page entry for one eager component at most 200
    bytes, and 0 bytes of compiler-added script on a page with no live
    component.
*   **The page reads without script.** With scripts disabled, the page that
    hosts `Counter` and `Tabs` shows the initial state and no root has
    `data-enhanced`. `test/browser/site.spec.ts`, in its script-off runs.
*   **Every M1 rule with a code reports it with location, reason and fix.**
    The 19 codes of M1 each have a trigger and a near miss under
    `fixtures/diagnostics/`, and `test/diagnostics.test.ts` asserts that
    each trigger's diagnostic carries a two-line message, a fix and a source
    range inside the trigger file.
*   **State is never used where M1 does not compile it.** Analyse refuses by
    position (D44). `test/analyse.test.ts` holds one case per row of "Named
    refusals" and one case per allowed position.
*   **Output stays repeatable.** The two-builds invariant of
    `test/invariants.test.ts` ("two builds byte-identical") passes with live
    components on the reference site.
*   **No emitter decides what analyse decided.** Marker numbers, capture
    slots and masks are read from the model. `test/fixtures.test.ts` checks
    that the markers and slots in each `server.ts` and `client.ts` pair
    agree.

## Critical User Journeys (CUJs)

### CUJ 1: A counter ships one chunk of at most 300 bytes

*   **Given**: The reference site with `src/components/counter.tsx` as
    `SPEC.md` 4 gives it.
*   **When**: The author writes `<Counter start={5} />` on a page and runs
    `stato build`.
*   **Then**: The page's HTML shows `5` inside `<output>`. The root `<div>`
    carries `data-c` and `data-p="[5,1]"`. The `<head>` holds one
    `<script type="module">`. `_stato/` holds one chunk named
    `counter-<hash>.js` of at most 300 bytes. Clicking `+` shows `6`. The
    root then has `data-enhanced`. The `about` page has no `<script>`.

### CUJ 2: Tabs in a loop share one listener

*   **Given**: `src/components/tabs.tsx` as `SPEC.md` 11.3 gives it, used
    with three items.
*   **When**: The visitor clicks the second tab.
*   **Then**: The second button has `aria-selected="true"` and
    `tabindex="0"`, the others `"false"` and `"-1"`. The second panel loses
    `hidden` and the others have it. The chunk registered one `click`
    listener, on the root. Nothing from `items` is in the HTML except what
    the build rendered.

### CUJ 3: A mutation in place is refused

*   **Given**: A component with `let items = $state<string[]>([])` and a
    handler that calls `items.push("x")`.
*   **When**: The author runs `stato build` or `stato check`.
*   **Then**: The command exits with code 1 and prints `SS1102` with the
    file, line and column, the code frame, the reason and the fix
    `items = [...items, "x"]`. No output folder is written.

### CUJ 4: A feature of a later milestone is refused by name

*   **Given**: A component that calls `$effect`.
*   **When**: The author runs `stato build`.
*   **Then**: The build fails with one line that gives the location and says
    `$effect` arrives in Milestone 3. No chunk is written.

### CUJ 5: Only the fields client code reads reach the page

*   **Given**: A component that reads `props.user.name` inside a handler,
    where `user` also has a `token` field.
*   **When**: The author builds.
*   **Then**: `data-p` on the root holds the name and not the token. If
    `name` is typed `Date`, the build fails with `SS1131` at the read. If it
    is typed `string` but holds a `Date` at build time, the build fails with
    `SS2020`. If the handler reads the bare `props.user`, the whole object,
    token included, is written: see "Risks and Mitigations".

## Design

### What changes in the pipeline

```text
 stato build
   │
   ├─ config, routes, TypeScript session               (M0, unchanged)
   │
   ├─ server build (esbuild + plugin, mode "server")
   │     for each site module:
   │       tree ── analyse ──► module model ──┐           (new)
   │                    │                      │
   │                    └─► diagnostics SS1xxx │
   │       emit-server(tree, model) ──► server variant    (extended)
   │     after the build: the component registry ◄────┘   (new)
   │         a colliding pair takes a fifth letter; its modules are emitted again
   │
   ├─ CSS build                                        (M0, unchanged)
   ├─ render workers: pages + usage records            (usage gains components
   │                                                    and capture sizes)
   ├─ client build (esbuild + plugin, mode "client")       (new)
   │     entries: one virtual module per live component a page rendered
   │     emit-client(tree, model) ──► client variant
   │     output: minified chunks under _stato/, held in memory
   │
   ├─ finalise: head content, stylesheets,
   │            modulepreload links, page entry        (entry and preloads new)
   └─ link check, write, report                        (chunks and script bytes new)
```

`createServerGraph` creates one map of models per build, keyed by the
module's root-relative path. The server plugin fills it. `ServerBuild`
returns it, and the client build reads it, so no module is analysed twice.
The map is cleared at the start of each server build, except that a rebuild
after an id collision keeps the entries of modules whose ids did not change.
It is not the cache of `analyse/cache.ts`, which M2 builds.

### Scope of M1

| `SPEC.md` | Built in M1 | Left for |
| --------- | ----------- | -------- |
| 7.1 live and static, the single root (`SS1001`) | Yes | |
| 7.5 reserved attributes (`SS1012`) | `data-c`, `data-p`, `data-r`, `data-i`, `data-v`, `data-enhanced` are written. Writing any of the twelve names by hand is `SS1012` | `data-l`, `data-x`, `data-o`, `data-k`, `data-d`, `data-t` are written by M3 to M6 |
| 8.2 `$state`, 8.3 `$derived` and client functions | Yes, with `SS1100` to `SS1105` | Destructuring patterns beyond D52 |
| 8.4 bindings | The rows of "Binding statements" | `value` and `checked` on a form control (M4); a branch (M3); the general forms of D17 |
| 8.6 text bindings | `string` and `number` types | Other types (D18) |
| 8.8 captures | `data-p`, `data-i`, `data-v`; member chains; `SS1131` to `SS1134`, `SS2020` | Data islands, computed keys (`SS1130`), `SS3020` (M4) |
| 8.11 flush timing | A flush when a handler returns; one flush per run; client functions do not flush | Callbacks, `await`, a run that throws, nested runs (M3) |
| 9.1 handlers | Yes, with `SS1200` and `SS1201`, and the `Capture` suffix | A resource's `refresh` (M5) |
| 9.2 delegation and non-bubbling events | Yes | Already-fired events, passive listeners (M3) |
| 10.2 attach order | Step 1 (read captures), step 2 (initialise state), step 3 (resolve markers), step 4 (register listeners) and step 8 (`data-enhanced`) | Step 5 (`$client`), step 6 (first flush) and step 7 (effects): M3, M4 |
| 16.4 client variant | Yes, with D41 and D45 | Branch templates (M3) |
| 16.5 ids and markers | Build-mode ids of components under the project; the collision rule | Dev-mode ids (M2); components from packages (M7, "source packages") |
| 17.3 page entry | Eager components, `modulepreload` | Lazy strategies (M3), `entry: "file"` (M7) |

Nothing in this split removes an item of the M1 row of `SPEC.md` 26. The
forms M1 refuses (D13, D17, D18, D49, D52) are cases of "bindings", "loops"
and "`$derived`" that `SPEC.md` either does not state or states without a
rule the compiler could follow.

### What M1 refuses

#### The allow-list rule

After names are resolved, analyse checks every use of a state variable, a
derived constant and a client function of a live component against this
list. A use in any other position is refused: with the `SS` code that covers
it where one exists, otherwise with a named refusal.

| Name | Allowed position |
| ---- | ---------------- |
| State or derived constant, read | In a binding: the whole value of an attribute on a host element, or a child expression of a host element or of a component, where the expression holds no JSX. In the body of an inline handler. In the body of a client function. In the initialiser of a derived constant |
| State, assigned | Directly in the body of an inline handler or a client function: not inside a function nested in it, and not after an `await` |
| Client function, named | As the callee of a call in client code, or as the whole value of an `on*` attribute on a host element |

Codes that cover a position outside the list: `SS1101` (state assigned in
server code, in a binding or in a derived initialiser), `SS1104` (a
top-level statement reads state), `SS1105` (a plain top-level declaration
reads state), `SS1201` (a handler passed to a component), `SS1030` (a
binding inside `<Head>`).

#### Named refusals

A named refusal is a plain `Error` thrown by `analyse/index.ts`, with the
text
`<file>:<line>:<column>: <What> is not compiled in Milestone 1; it arrives in Milestone <N>.`
Where no milestone is assigned the text ends
`...; no milestone builds it yet.` Rows 1 to 6 are found on syntax alone and
run before any stage. The others need resolved names or types and run after
the stage in the last column.

| # | What | Built by | `SPEC.md` | Cases | Checked after |
| - | ---- | -------- | --------- | ----- | ------------- |
| 1 | A call of `$effect`, `$client`, `$ref` or `$use` | M3 | 8.5, 8.10, 10.1, 14 | 4 | none |
| 2 | A call of `$resource` | M5 | 12.4 | 1 | none |
| 3 | A call of `$context` or `$store` | M6 | 13 | 2 | none |
| 4 | A `ref`, `use` or `load` attribute | M3 | 8.5, 14, 10.3 | 3 | none |
| 5 | A `key` attribute | M4 | 11 | 1 | none |
| 6 | A spread attribute on a host element | not assigned (`SPEC.md` 28.2, "Before their milestones") | 28.2 | 1 | none |
| 7 | A live component declared inside another function (D8) | not assigned | 7.1 | 1 | `components.ts` |
| 8 | A live component with more than one `return`, or with a handler or binding on JSX outside its `return` (D49) | not assigned | 7.1 | 2 | `components.ts` |
| 9 | A declaration whose name starts with `$` in a module with a live component (D50) | never: the names are reserved | 16.4 | 1 | `components.ts` |
| 10 | A JSX expression that reads state and holds JSX (a branch) | M3 | 8.7 | 1 | names |
| 11 | A `.map()` whose source reads state | M4 | 11.1 | 1 | names |
| 12 | State read in an attribute passed to a component (a live prop pass) | M6 | 8.12 | 1 | names |
| 13 | `value` or `checked` bound to state on `input`, `select` or `textarea` | M4 | 8.9 | 2 | `bindings.ts` |
| 14 | A URL attribute (a name in `urlAttributes`) bound to state (D39) | M5 | 21 | 1 | `bindings.ts` |
| 15 | A `class` or `style` binding outside the forms of D17 | not assigned | 8.4 | 2 | types |
| 16 | A text binding whose type is not `string` or `number` (D18) | not assigned | 8.6 | 1 | types |
| 17 | A derived constant with a pattern outside D52 | not assigned | 8.3 | 1 | `state.ts` |
| 18 | A computed key on a captured value (`p[key]`) | M4 | 8.8 | 1 | `captures.ts` |
| 19 | Client code that reads a name of an outer loop's callback (D13) | not assigned | 8.8 | 1 | `captures.ts` |
| 20 | A marked element inside a nested function that is not the inline callback of a `.map()` call | not assigned | 11.3 | 1 | `markers.ts` |
| 21 | State assigned inside a function nested in client code, or after an `await` (D3) | M3 | 8.11 | 2 | names |
| 22 | A client function named anywhere but as a callee or as an `on*` value, for example `setTimeout(inc, 1000)` | M3 | 8.11 | 1 | names |
| 23 | A handler for `load` or `error` on `img`, or for `loadedmetadata`, `loadeddata` or `canplay` on `video` or `audio` (D2) | M3 | 9.2 | 2 | `events.ts` |
| 24 | A handler for `scroll`, `wheel`, `touchstart` or `touchmove` (D2) | M3 | 9.2 | 4 | `events.ts` |

24 rows, 38 cases. `test/analyse.test.ts` holds each case.

### Diagnostics of M1

The 19 codes, with the meaning `SPEC.md` 20 gives and the one file that
detects each (the 1.0 design's "Detected in" table). Messages are under
"Diagnostic messages" below.

| Code | Meaning | Detected in |
| ---- | ------- | ----------- |
| `SS1001` | A live component does not return exactly one host element on every path | `analyse/components.ts` |
| `SS1002` | Client code reads a value computed after `await` that cannot be captured (D21) | `analyse/captures.ts` |
| `SS1003` | Client code reads `children` or a JSX-valued prop | `analyse/captures.ts` |
| `SS1012` | A reserved `data-*` attribute written by hand | `analyse/bindings.ts` |
| `SS1030` | A binding inside `<Head>`, the component of `SPEC.md` 6.4 | `analyse/bindings.ts` |
| `SS1031` | `raw()`, the escaping bypass of `SPEC.md` 21, called from client code | `analyse/classify.ts` |
| `SS1100` | `$state` not declared with `let`, or `$derived` not with `const`, at the top level of a component | `analyse/state.ts` |
| `SS1101` | State assigned in server code | `analyse/state.ts` |
| `SS1102` | State mutated in place | `analyse/state.ts` |
| `SS1103` | More than 31 state variables in one component | `analyse/state.ts` |
| `SS1104` | A top-level statement reads state | `analyse/state.ts` |
| `SS1105` | A plain top-level declaration reads state | `analyse/state.ts` |
| `SS1131` | A capture whose type is not JSON-serialisable | `analyse/captures.ts` |
| `SS1132` | A capture derived from a non-`PUBLIC_` environment variable | `analyse/captures.ts` |
| `SS1133` | Client code assigns to a build-time value | `analyse/captures.ts` |
| `SS1134` | Client code reaches `process`, a Node module or a module-scope value only the build can compute | `analyse/captures.ts` |
| `SS1200` | A handler that is neither an inline function nor a client function | `analyse/events.ts` |
| `SS1201` | A handler passed as a prop to another component | `analyse/events.ts` |
| `SS2020` | A captured value is not JSON-serialisable at build time | `render/serialize.ts` |

Codes named in this file that M1 does not build: `SS1120` and `SS1320`
(branches, M3), `SS1130` (computed capture keys, M4), `SS3020` (a capture
over 10 KB, M4), `SS2005` (an output path written twice, M0, whose list the
chunks join).

### Analyse

`analyse(input)` returns one module's model and diagnostics. It runs in three
parts, with one batched request between each.

| Order | Step | File | Does |
| ----- | ---- | ---- | ---- |
| 1 | Refusals 1 to 6 | `index.ts` | Syntax only |
| 2 | Components | `components.ts` | Finds component functions with `isComponentFunction`. Marks a component live when its body declares `$state` or its own JSX has an `on*` attribute on a host element. Checks the root (`SS1001`). Refusals 7 to 9 |
| 3 | State declarations | `state.ts` | Reads `$state` and `$derived` declarations and gives each state variable its bit. `SS1100`, `SS1103`. Refusal 17 |
| 4 | Candidates | `classify.ts` | By name, without the checker: inline handlers, JSX expressions that hold an identifier spelled like a state or derived name, and the top-level functions those name. Collects the identifiers to resolve |
| | **Request A** | `index.ts` | `session.declarations` for every identifier in candidate client code and every identifier in a live component's body spelled like a state name, a derived name or a client function name |
| 5 | Names | `captures.ts` | Gives each resolved identifier its class (the table below) |
| 6 | Client code | `classify.ts` | Fixes what is client code from the resolved names. `SS1031`. Refusals 10, 11, 12, 21, 22 |
| 7 | State rules | `state.ts` | `SS1101`, `SS1102`, `SS1104`, `SS1105` |
| 8 | Bindings | `bindings.ts` | Each binding and its target. `SS1012`, `SS1030`. Refusals 13, 14 |
| 9 | Handlers | `events.ts` | Each handler, direct or delegated. `SS1200`, `SS1201`. Refusals 23, 24 |
| 10 | Captures and reach | `captures.ts` | Capture chains and slots; the module-scope declarations client code reaches. `SS1132`, `SS1133`, `SS1134`. Refusals 18, 19 |
| | **Request B** | `index.ts` | `session.types` for every capture expression, every binding expression and the props parameter of every live component; then `queries.prime` on the answers |
| 11 | Types | `captures.ts`, `bindings.ts`, `components.ts` | Capture verdicts (`SS1002`, `SS1003`, `SS1131`), each binding's `shape`, each component's `nested` flag. Refusals 15, 16 |
| 12 | Markers | `markers.ts` | Numbers the marked elements in source order and sets `count`. Refusal 20 |
| 13 | Flush plan | `flush.ts` | Masks and blocks |
| 14 | Ids | `ids.ts` | The id of each live component |

A module with no live component stops after step 2. Each code is still
detected in one file; a file that works before and after a request exports
one function for each part.

If the compiler process restarts between request B and the end of step 11,
the types already fetched are unusable (`docs/code-notes.md`, "Session").
`analyse` then repeats request B and step 11 once.

#### Client code

Client code of a component is:

*   the body of an inline function written as an `on*` attribute value;
*   a **client function**: a function declared at the top level of the
    component body (a function declaration, or a `const` initialised with a
    function) that a handler, a binding, a derived constant or another
    client function calls;
*   the expression of a binding;
*   the initialiser of a derived constant that client code reads.

Everything else is server code. A binding expression and a derived
initialiser also run once at build time, so a state assignment written in
one is `SS1101` (D36). A client function that server code also calls stays
in both variants; if it assigns state, the server call is `SS1101`.

#### Names

Each identifier read in client code falls in one class, decided by where the
checker says it is declared.

| Declaration is | Class | Client variant |
| -------------- | ----- | -------------- |
| A `$state` or `$derived` of this component, or a client function | Own | A local of the attach function |
| A parameter or local inside the client code itself | Local | Copied as written |
| Module scope of this file, or an import declaration of this file | Bundled | The declaration is copied if client code reaches it (D41) |
| A file outside the project's sources: a TypeScript library file or an ambient declaration | Global | Copied as written |
| The component's parameters or the top level of its body | Instance capture | Read from `data-p` |
| The parameters or body of a `.map()` callback that renders the element | Iteration capture | Read from `data-i` or `data-v` |

The class is read from the declaration's file path and node kind, which need
no further request. Offsets are resolved only for declarations in the
module's own file. A name with no symbol is treated as Global; TypeScript
has already reported it, and `stato check` prints that error.

`SS1134` at the read: `process`; a name imported from a `node:` module or a
Node built-in without the prefix; a name declared in `@types/node`.

#### Module-scope reach

Starting from the Bundled names client code reads, analyse marks the
module-scope statement that declares each one, then resolves the identifiers
that statement reads and marks theirs, until nothing new is marked. The
marked statements and import declarations, in source order, are the model's
`clientScope` and `clientImports`. Emit-client copies those and no other
module-scope code (D41). A bare top-level statement, such as a call, is
never copied.

A marked declaration whose initialiser holds `await`, or reads a name that
would be `SS1134` in client code, is `SS1134` at the client-code read that
reached it (D42).

#### Captures

A capture is the longest chain of plain property reads that client code
performs on a build-time name, stopping before a call (D47):

| Client code reads | Captured |
| ----------------- | -------- |
| `p.name` | `p.name` |
| `user.address.city` | `user.address.city` |
| `user.name.toUpperCase()` | `user.name` |
| `items.map(f)` or bare `items` | `items`, whole |
| `p.a` and, elsewhere, bare `p` | `p`, whole, in one slot |
| `p[key]` | named refusal 18 |

Two reads of the same chain share one slot. A state initialiser that is not
a literal (D10) is one capture of the whole initialiser. Instance slots are
numbered in source order of their first read (D11). An iteration capture
belongs to one marked element: two elements that read `item.id` have one
capture each.

Each capture's static type is checked once (D46):

| Type | Result |
| ---- | ------ |
| `any`, `unknown` or an error type | `SS1131`, as `SPEC.md` 16.1 requires |
| `Html`, or a type that holds it | `SS1003` |
| A type with a `then` property | `SS1002` |
| `string`, `number`, `boolean`, `null`, literal and enum types, unions of those; arrays and tuples of accepted types; object types with no call or construct signature, declared outside the TypeScript library files, whose properties are accepted or `undefined`; three levels deep at most | Accepted |
| Anything else, including `undefined` outside an object property, a type parameter and a fourth level | `SS1131` |

The value itself is checked at render by `serialise` (`SS2020`, D48).

`SS1132`: the capture's name is initialised, directly or through other
`const` and `let` declarations of the component body, from
`process.env.<NAME>` or from a destructuring of `process.env`, and `<NAME>`
does not start with `PUBLIC_` (D51).

#### Marked elements

An element is marked when it carries a binding or a handler, or is the
`<span>` a text binding adds. The root is never marked (D15). Numbers start
at 0 and follow source order within the component.

Each marked element has a **count** (D14):

*   **one** when every node between the root and the element is a host
    element;
*   **many** otherwise: the element is inside a `.map()` callback, under a
    build-time condition, or inside the children of a component.

A `one` element is looked up with `querySelector`. A `many` element is
looked up with `querySelectorAll`, and every statement about it runs for
each match, so a page where the element was rendered zero times attaches
with no error.

A marked element inside a `.map()` callback gets:

*   `data-i`, holding the callback's index, when a binding or handler on
    that element reads the index parameter;
*   `data-v`, holding its iteration captures, when a binding or handler on
    that element reads another name of the callback. The form follows
    `SPEC.md` 8.8: the raw text for one `string`, the decimal form for one
    `number`, a JSON array otherwise.

The index is always read from `data-i`, never from the element's position
(D13).

#### The flush plan

State variables take bits 0 to 30 in declaration order. Each binding has the
mask of the state it reads, directly or through derived constants and client
functions. Bindings are kept in document order, which is the order of
`SPEC.md` 8.11; adjacent bindings with the same mask form one block. A
component whose bindings all have one mask has no dirty variable (D19).

### The module model

```ts
// src/compiler/analyse/model.ts. Plain data: no syntax nodes, no types.
/** Source offsets in the module's text, end exclusive. */
export interface Range { start: number; end: number; }

export interface ModuleModel {
  /** Root-relative path with "/" separators. */
  file: string;
  components: readonly ComponentModel[];
  /** Import declarations client code reaches; emit-client copies only these. */
  clientImports: readonly Range[];
  /** Module-scope statements client code reaches, in source order. */
  clientScope: readonly Range[];
  /** Import declarations only client code uses; emit-server leaves them out. */
  clientOnlyImports: readonly Range[];
}

export interface ComponentModel {
  /** The function's name; "default" for an anonymous default export. */
  name: string;
  /** The export name, or undefined when the component is not exported. */
  exportName: string | undefined;
  fn: Range;
  live: boolean;
  /** Four letters, or five after a collision. Empty for a static component. */
  id: string;
  /** True when another instance of this component may sit inside the root (D45). */
  nested: boolean;
  root: Range;
  states: readonly StateVariable[];
  derived: readonly DerivedConstant[];
  clientFunctions: readonly ClientFunction[];
  elements: readonly MarkedElement[];
  /** In document order. */
  bindings: readonly Binding[];
  handlers: readonly Handler[];
  captures: readonly Capture[];
  flush: FlushPlan;
}

export interface StateVariable {
  name: string;
  bit: number;
  declaration: Range;
  initialiser: Range;
  /** The instance capture slot of the initial value, or undefined when the initialiser is a literal. */
  capture: number | undefined;
}

export interface DerivedConstant {
  /** One name, or the names an object or array pattern binds (D52). */
  names: readonly string[];
  /** How each name is read from the value: "" for a single name, ".first" or "[0]" for a pattern. */
  accessors: readonly string[];
  declaration: Range;
  expression: Range;
  /** Bit mask of the state the expression reads. */
  mask: number;
  /** How many places in client code read it. */
  readCount: number;
  /** True when readCount is 1 and that read is in a binding: the expression is inlined there. */
  inlined: boolean;
}

export interface ClientFunction {
  name: string;
  declaration: Range;
  /** Bit mask of the state it assigns, directly or through client functions it calls. */
  assignsMask: number;
  /** Bit mask of the state it reads, directly or through what it calls. */
  readsMask: number;
}

export interface MarkedElement {
  /** The marker is the component id followed by this number. */
  marker: number;
  opening: Range;
  count: "one" | "many";
  /** The index parameter of the `.map()` callback around it, when client code on this element reads it: `data-i` is then written. */
  index: string | undefined;
  /** True when the element is a `<span>` the compiler adds around a text binding. */
  wrapper: boolean;
  /** False for an element inside `<svg>` or `<math>`: its bindings use attribute statements only. */
  html: boolean;
}

export type BindingTarget =
  | { kind: "property"; name: string }          // el.hidden = v
  | { kind: "aria"; property: string }          // el.ariaPressed = v
  | { kind: "boolean"; name: string }           // el.toggleAttribute(name, …)
  | { kind: "attribute"; name: string }
  | { kind: "class"; form: "string" | "literal" }
  | { kind: "style"; form: "string" | "literal" }
  | { kind: "text" };

export interface Binding {
  /** The marker number, or -1 for the root. */
  element: number;
  target: BindingTarget;
  expression: Range;
  /** What the static type allows. */
  shape: "string" | "number" | "boolean" | "general";
  /** Bit mask of the state the expression reads. */
  mask: number;
}

export interface Handler {
  /** The marker number, or -1 for the root. */
  element: number;
  /** Lower case, without "on" and without "Capture". */
  event: string;
  capture: boolean;
  delegated: boolean;
  source:
    | { kind: "inline"; fn: Range; body: Range; parameter: string | undefined; spliced: boolean }
    | { kind: "named"; name: string };
  /** Reads of `currentTarget` on the event parameter of an inline handler, rewritten when delegated. */
  currentTargets: readonly Range[];
  /** Bit mask of the state the handler assigns, directly or through client functions. Zero means no flush call follows it. */
  assignsMask: number;
}

export interface Capture {
  /** For an instance capture, its index in `data-p`. For an iteration capture, its index in that element's `data-v`. */
  slot: number;
  scope: "instance" | "iteration";
  /** For an iteration capture, the marked element whose `data-v` holds it. */
  element: number | undefined;
  /** The expression emit-server evaluates: a name, a member chain or a state initialiser. */
  expression: Range;
  /** Every read in client code this slot replaces. */
  reads: readonly Range[];
  /** Offset reported with SS2020. */
  offset: number;
}

export interface FlushPlan {
  /** In document order. An undefined mask means the component has one block and no dirty variable. */
  blocks: readonly { mask: number | undefined; bindings: readonly number[] }[];
}

// src/compiler/analyse/index.ts
export interface AnalyseInput {
  /** Root-relative path with "/" separators. */
  file: string;
  /** Absolute path of the project root. */
  root: string;
  /** Absolute path of the configured `srcDir`. */
  srcDir: string;
  tree: SourceFile;
  session: Session;
  queries: Queries;
  /** True for a page or layout file, whose default export is a component whatever its name. */
  pageModule: boolean;
  /** Five-letter ids for components that collided, keyed by the hashed string (see "Ids and the registry"). */
  ids?: ReadonlyMap<string, string>;
}
export interface Analysis { model: ModuleModel; diagnostics: readonly Diagnostic[]; }
export function analyse(input: AnalyseInput): Analysis;
```

How `data-v` holds its captures is not a model field: emit-server and
emit-client both derive it from the element's iteration captures and their
shapes with one shared function, `dataVForm` in `analyse/captures.ts`.

### Session and query additions

```ts
// src/compiler/ts/session.ts, added to Session
export interface DeclarationSite {
  /** Absolute path of the declaring file. */
  file: string;
  kind: SyntaxKind;
  /** Offsets, present only when the declaration is in `ownFile`. */
  start: number | undefined;
  end: number | undefined;
}
/** The declarations of each node's symbol, in one request, in the same order. Empty for a name with no symbol. */
declarations(nodes: readonly Node[], ownFile: string): readonly (readonly DeclarationSite[])[];
/** The members of a union type, or undefined when the type is not a union. One request for a union (measured in task 1). */
unionMembers(type: Type): readonly Type[] | undefined;
/** The properties of an object type with their types, the count of its call and construct signatures, and the file that declares it. Five requests (measured in task 1). */
properties(type: Type): { members: readonly { name: string; type: Type }[]; signatures: number; declaredIn: string | undefined };
/** The element types of an array or tuple type, or undefined for any other type. Two requests for an array, one for a tuple (measured in task 1). */
elementTypes(type: Type): readonly Type[] | undefined;
/** Goes up by one each time the compiler process restarts. A Type from an earlier generation cannot be used. */
generation(): number;
/** TypeScript's own syntactic and semantic diagnostics for every project file, for `stato check`. */
diagnostics(): readonly { file: string; start: number; end: number; code: number; message: string }[];

// src/compiler/ts/queries.ts
export interface Queries {
  /** Fetches, to three levels, what the verdicts below need for these types. Called once per module, after request B. */
  prime(types: readonly Type[]): void;
  /** The verdict of the capture type table (D46). */
  serialisable(type: Type): "yes" | "html" | "promise" | "no" | "unknown";
  /** "string", "number" or "boolean" when every member of the type is one; "general" otherwise, and for `any` and `unknown`. */
  shape(type: Type): "string" | "number" | "boolean" | "general";
  /** True when the type is `any` or `unknown`, or holds `Html` within three levels. */
  holdsHtml(type: Type): boolean;
}
export function createQueries(session: Session): Queries;
```

`declarations` and `diagnostics` go through the existing `run` wrapper. The
calls that take a `Type` cannot be repeated in a new process, so they
restart it and throw, as `typeToString` does.
`declarations` is `checker.getSymbolAtLocation(nodes)` and each symbol's
`declarations` handles; a handle is resolved only when its path is
`ownFile`. `properties` is `getPropertiesOfType`, `getTypeOfSymbol` on the
array of properties, and `getSignaturesOfType`.

`createQueries` remembers answers by type id. It records
`session.generation()` with them and drops them all when the generation
changes. Primitive, literal, enum, `any`, `unknown` and error types are read
from `Type.flags` with no request. `Html` is recognised as a class type
whose declaring file is the package's `render/html` declaration file. A
plain object is an object type with `signatures === 0` whose `declaredIn` is
not a TypeScript library file. The verdict methods read only what `prime`
fetched and throw if asked about a type that was not primed.

Cost: two batched requests per module (A and B), plus, among the primed
types, five per distinct object type, two per distinct array type and one
per distinct union (measured in task 1; the first draft said three and one). `test/analyse.test.ts` counts
the requests for the `Counter` and `Tabs` fixtures through
`SessionOptions.createApi` and asserts the number.

### What emit-server adds

`emitServer` gains the field `model: ModuleModel`. For a static component
nothing changes. For a live component:

*   `$state(x)` and `$derived(x)` are replaced by the copied text of `x`.
*   An `on*` attribute on a host element is left out.
*   A binding is written as the attribute or child it is, with `$a`, `$t` or
    a constant. It is evaluated once, with the initial state.
*   Mixed text gets its wrapper (`SPEC.md` 8.6):

    ```ts
    "<span data-r=\"vdir1\">", $t(count), "</span>"
    ```

*   The compiler's attributes come after the author's (D26): on the root
    `data-c` then `data-p`; on a marked element `data-r`, `data-i`,
    `data-v`. A marker is constant text and is merged into the `$h` literal.
*   A captured member chain is written with `?.` at each step (D47).
*   Imports that only client code uses are left out.

Three helpers join `statosphere/render`:

```ts
// src/render/serialize.ts, re-exported by src/render/index.ts
/** The root's attributes: ` data-c="<id>"`, and ` data-p="<json>"` when `values` is not empty.
 *  Records the component in the usage record with load "eager", and the byte length of the JSON.
 *  Adds an SS2020 diagnostic to the page's diagnostics for a value `serialise` refuses, at `offsets[n]` of `file`. */
export function $c(ctx: RenderContext, id: string, file: string, values: readonly unknown[], offsets: readonly number[]): string;
/** ` data-v="…"`: the raw text for form "s", the decimal form for "n", a JSON array for "j". Same SS2020 check. */
export function $v(ctx: RenderContext, form: "s" | "n" | "j", file: string, values: readonly unknown[], offsets: readonly number[]): string;
/** The JSON text of one value, or the path of the first value D48 refuses. */
export function serialise(value: unknown): { json: string } | { bad: string; found: string };
```

`data-i` is written with the existing `$a("data-i", i)`. `PageContext` gains
`components: Map<string, number>` (id to the total bytes of `data-p` its
instances wrote on this page) and `finish` returns `Usage.components` as one
entry per id, sorted by id, and `Usage.captures` as one entry per id with
`bytes` and an empty `fields`. M7 fills `fields` for the report.

**Worked example.** `fixtures/counter/input.tsx` holds the `Counter` of
`SPEC.md` 4 and a page that renders it, because the fixture harness renders
the default export:

```tsx
// input.tsx
export function Counter({ start = 0, step = 1 }: { start?: number; step?: number }) {
  let count = $state(start);

  return (
    <div class="counter">
      <button aria-label="Decrease" onClick={() => (count -= step)}>-</button>
      <output>{count}</output>
      <button aria-label="Increase" onClick={() => (count += step)}>+</button>
    </div>
  );
}

export default function Page() {
  return <Counter start={5} />;
}
```

`vdir` is the real id of `input.tsx#Counter`. The offsets are illustrative.

```ts
// server.ts, the Counter function
import { $c, $h, $t, type RenderContext } from "statosphere/render";
const $file = "input.tsx";
export function Counter({ start = 0, step = 1 }: { start?: number; step?: number }, $ctx: RenderContext) {
  $ctx.used($file);
  let count = start;

  return (
    $h("<div class=\"counter\"", $c($ctx, "vdir", $file, [count, step], [108, 251]), "><button aria-label=\"Decrease\" data-r=\"vdir0\">-</button><output data-r=\"vdir1\">", $t(count), "</output><button aria-label=\"Increase\" data-r=\"vdir2\">+</button></div>")
  );
}
```

```html
<!-- page.html -->
<div class="counter" data-c="vdir" data-p="[5,1]"><button aria-label="Decrease" data-r="vdir0">-</button><output data-r="vdir1">5</output><button aria-label="Increase" data-r="vdir2">+</button></div>
```

### What emit-client writes

Emit-client builds its output with `createSplice`, like emit-server. Author
code is copied by range and generated code is inserted around it. The output
is plain JavaScript plus whatever TypeScript syntax the copied ranges hold;
esbuild strips the types and minifies (D37). `SPEC.md` 23.2 makes each
fixture's `client.ts` the record of the exact output, so this section fixes
the rules and the two worked examples and leaves statement layout to the
fixtures.

A module's client variant is, in order: the import declarations of
`clientImports`, the statements of `clientScope`, and one exported function
per live component, named `$` plus the component name (D30). A site module
with no live component that client code imports is not passed through
emit-client; esbuild loads it as written (D43).

Generated names start with `$` and are distinct from the helpers the server
variant imports (`$a`, `$c`, `$h`, `$r`, `$t`, `$u`, `$v`): `$root`, `$ev`
(the event), `$hit` (the element a delegated listener matched), `$el` (the
element in a `forEach`), `$e<n>` (a lookup), `$p<n>` (a capture that is not
a bare name), `$d_<name>` (a derived function), `$dirty`, `$mask`, `$flush`
and `$own`. Author names are kept; esbuild shortens all of them.

An attach function is written in the order of `SPEC.md` 10.2: captures,
state, the dirty variable, derived functions, client functions, lookups, the
flush function, listeners.

Rules for copied code:

*   A read of a capture becomes its local: the author's own name for a bare
    name, `$p<slot>` for a member chain.
*   An assignment to state, when the plan has more than one block, becomes
    `($dirty |= <bit>, <the assignment as written>)`, so the expression
    keeps its value.
*   A read of a derived constant becomes `$d_<name>()`, or the parenthesised
    expression where the constant is inlined (D19). It is therefore computed
    from the current state at every read, which is the "reads are current"
    rule of `SPEC.md` 8.11.
*   `currentTarget` on the event parameter of a delegated inline handler
    becomes `$hit`.

#### Binding statements

`el` is the element and `v` the copied expression. The statement is chosen
by the target and the shape; where no row matches, the binding is a named
refusal (rows 13 to 16 of "Named refusals").

| Attribute | Element | Shape | Statement |
| --------- | ------- | ----- | --------- |
| `hidden` | HTML | `boolean` | `el.hidden = v` |
| `disabled` | `button`, `input`, `select`, `textarea`, `fieldset`, `optgroup`, `option` | `boolean` | `el.disabled = v` |
| `tabindex` | HTML | `number` | `el.tabIndex = v` |
| An `aria-*` name in `ariaProperties` | any | `boolean`, `string`, `number` | `el.ariaPressed = v` |
| An `aria-*` name in `ariaProperties` | any | general | `el.ariaPressed = v ?? null` |
| A name in `booleanAttributes` not matched above | any | `boolean` | `el.toggleAttribute(name, v)` |
| A name in `booleanAttributes` not matched above | any | other | `el.toggleAttribute(name, !!v)` |
| `class` | HTML | `string` | `el.className = v` |
| `class` | SVG or MathML | `string` | `el.setAttribute("class", v)` |
| `class`, an array literal or object literal | any | any | The same statement with `v` replaced by `[<entries>].filter(Boolean).join(" ")`. An array entry is a string literal, `<expression> && <string literal>` or `<expression> ? <string literal> : <string literal>`. An object entry `name: <expression>` becomes `<expression> && "name"` |
| `style` | any | `string` | `el.style.cssText = v` |
| `style`, an object literal | any | per entry | One statement per entry that reads state: `el.style.setProperty(key, value)` for a `string` or `number` value, otherwise `value == null \|\| value === false ? el.style.removeProperty(key) : el.style.setProperty(key, value)` |
| `data-*` or any other name | any | `boolean` | `el.toggleAttribute(name, v)` |
| `data-*` or any other name | any | `string`, `number` | `el.setAttribute(name, v)` |
| An `aria-*` name not in `ariaProperties` | any | `string`, `number` | `el.setAttribute(name, v)` |
| An `aria-*` name not in `ariaProperties` | any | `boolean`, general | `v == null ? el.removeAttribute(name) : el.setAttribute(name, v)`, which writes `"true"` and `"false"` as `SPEC.md` 7.3 says (owner, 2026-11-23) |
| `data-*` or any other name | any | general | `v == null \|\| v === false ? el.removeAttribute(name) : el.setAttribute(name, v === true ? "" : v)` |
| Text | any | `string`, `number` | `el.textContent = v` |

The property rows are limited to the attribute, element and shape for which
assigning the property gives the attribute the table of `SPEC.md` 7.3
gives. `el.tabIndex = undefined` sets `0`, and `div.disabled = true` sets no
attribute, so neither is emitted. The type never decides whether an
attribute binding compiles; it only allows a shorter statement.

The server writes the same attributes with `$a` in
`src/render/attributes.ts`. `test/browser/bindings.spec.ts` holds the two
together: for every row and a table of values, it runs the generated
statement in each browser and compares the element's attribute with what
`$a` writes for the same value.

#### The flush function

With one block:

```ts
const $flush = () => {
  $e1.textContent = count;
};
```

With several, the mask is read and cleared first, then one guarded block per
entry of the plan, in document order:

```ts
const $flush = () => {
  const $mask = $dirty;
  $dirty = 0;
  if ($mask & 1) { … }
  if ($mask & 3) { … }
};
```

A `many` element runs its statements in one `forEach` per element per block.
A statement that reads the loop index starts the callback with
`const i = +$el.dataset.i;`, using the author's name for the index. An
iteration capture is read from `$el.dataset.v` in the same way.

#### Listeners

*   A handler is **direct** when its event is in `nonBubblingEvents`; when
    it has the `Capture` suffix; when its body calls `stopPropagation` or
    `stopImmediatePropagation`, or passes the event object to a call; when
    it names a client function (D35); or when its element is an ancestor or
    a descendant, in the component's JSX, of another element that handles
    the same event (D24).
*   Otherwise it is **delegated** when its element has count `many`, or when
    another element of the component handles the same event (D5). One
    listener per event is put on the root.
*   Otherwise it is direct.

A delegated listener tests the handlers of its event in source order and
runs the first whose selector matches `$ev.target.closest(selector)`.
Elements that could both match are never delegated together, so at most one
matches. A direct handler on a `many` element is registered on each match.
A flush call follows a handler only when its `assignsMask` is not zero.

#### Ownership

When `nested` is true (D45), a nested instance of the same component can sit
inside the root, and a plain lookup would also match that instance's
elements. Every lookup then keeps only the elements whose nearest `[data-c]`
ancestor is the root, and a delegated match is ignored unless
`$hit.closest("[data-c]") === $root`. This is the ownership rule of
`SPEC.md` 16.4.

`nested` is false only when the component's own JSX holds host elements
only and its props type holds no `Html`. `Counter` meets that. `Tabs` meets
it when `Tab.body` is a `string`; with a JSX `body` the filter is on and the
measured size is 423 bytes.

#### Worked examples

Emitter output before esbuild. `Counter` is the source shown above; its
minified size is 260 bytes.

```ts
// fixtures/counter/client.ts
export function $Counter($root) {
  const [$p0, step] = JSON.parse($root.dataset.p);
  let count = $p0;
  const $e1 = $root.querySelector("[data-r=vdir1]");
  const $flush = () => {
    $e1.textContent = count;
  };
  $root.addEventListener("click", ($ev) => {
    const $hit = $ev.target;
    if ($hit.closest("[data-r=vdir0]")) {
      (count -= step);
      $flush();
    } else if ($hit.closest("[data-r=vdir2]")) {
      (count += step);
      $flush();
    }
  });
}
```

`fixtures/tabs/input.tsx` holds the `Tabs` of `SPEC.md` 11.3, with
`interface Tab { label: string; body: string }` declared above it, and a
page that renders it with three items:

```tsx
// input.tsx, the component
export function Tabs({ items }: { items: Tab[] }) {
  let selected = $state(0);

  return (
    <div class="tabs">
      <div role="tablist">
        {items.map((item, i) => (
          <button
            role="tab"
            aria-selected={selected === i}
            tabindex={selected === i ? 0 : -1}
            onClick={() => (selected = i)}
          >
            {item.label}
          </button>
        ))}
      </div>
      {items.map((item, i) => (
        <section role="tabpanel" hidden={selected !== i}>{item.body}</section>
      ))}
    </div>
  );
}
```

`dyur` is the real id of `input.tsx#Tabs`. The minified size is 356 bytes.

```ts
// fixtures/tabs/client.ts
export function $Tabs($root) {
  let selected = 0;
  const $e0 = $root.querySelectorAll("[data-r=dyur0]");
  const $e1 = $root.querySelectorAll("[data-r=dyur1]");
  const $flush = () => {
    $e0.forEach(($el) => {
      const i = +$el.dataset.i;
      $el.ariaSelected = selected === i;
      $el.tabIndex = selected === i ? 0 : -1;
    });
    $e1.forEach(($el) => {
      const i = +$el.dataset.i;
      $el.hidden = selected !== i;
    });
  };
  $root.addEventListener("click", ($ev) => {
    const $hit = $ev.target.closest("[data-r=dyur0]");
    if ($hit) {
      const i = +$hit.dataset.i;
      (selected = i);
      $flush();
    }
  });
}
```

### Ids and the registry

`ids.ts` computes an id from one string: the module's path relative to
`srcDir` with `/` separators, `#`, and the export name, or the function name
when the component is not exported (D6). For the reference site's counter
the string is `components/counter.tsx#Counter`. The id is the first four
bytes of the string's SHA-256, each taken modulo 26 and written as a letter
from `a`: `uhwz` for that string. The same string is the key of
`AnalyseInput.ids`.

Whether an id collides is known only when every module has been analysed
(D25):

1.  The server build runs with four-letter ids.
2.  `createServerGraph` collects the live components of every model into the
    **registry**: file, name, export name, hashed string and id.
3.  If two entries share an id, each takes a fifth letter from byte 4 of its
    own hash. The graph records both in the `ids` map and runs the build
    once more. If two ids are still equal, the build stops with a plain
    error that names both components and asks the author to rename one.

The plugin's compile cache today returns the cached output whenever the
source text is unchanged, which would return the old id. Its key becomes the
source text plus the entries of `ids` for that file's components. The second
build therefore recompiles the colliding modules and no others. The
collision check runs inside the existing loop of `createServerGraph`, after
the entry list is stable, and can add at most one build.

`ServerBuild` gains `components: readonly LiveComponent[]`
(`{ id, file, name, exportName }`, sorted by id) and
`models: ReadonlyMap<string, Analysis>`.

`components/c1000.tsx#C1000` and `components/c1583.tsx#C1583` both hash to
`nzpr`, and to `nzprg` and `nzprc` at five letters. The collision test uses
that pair.

### The client build

```ts
// src/build/client-graph.ts
export interface ClientBuild {
  /** Entry chunk URL with `base`, by component id. */
  chunks: ReadonlyMap<string, string>;
  /** For each chunk URL, the chunk URLs it imports statically, transitively, sorted. */
  imports: ReadonlyMap<string, readonly string[]>;
  /** Byte length of each output file, by chunk URL. */
  sizes: ReadonlyMap<string, number>;
  /** Every output file, held in memory, paths relative to `outDir`. */
  files: readonly OutputAsset[];
  /** SS1134 for a Node module reached through an imported module. */
  diagnostics: readonly Diagnostic[];
}
export function buildClient(options: {
  config: ResolvedConfig; root: string; session: Session;
  /** The live components to build an entry for. */
  components: readonly LiveComponent[];
  models: ReadonlyMap<string, Analysis>;
}): Promise<ClientBuild>;
```

*   **Entries.** One per component in `components`, given to esbuild as
    `{ in: "stato:component/<id>", out: "<assetsDir>/<name>" }`. The virtual
    module holds
    `export { $Name as default } from "<absolute path of the module>";`.
    `<name>` is the source file's base name in lower case with every
    character outside `a-z0-9` replaced by `_`. When the module holds more
    than one live component, `<name>` is followed by `_` and the component
    name in lower case (D31).
*   **Which components.** `build` passes the components that appear in some
    page's usage record. `check` passes every live component (D53).
*   **Options.** `bundle`, `format: "esm"`, `splitting`, `minify`,
    `platform: "browser"`, `target` from the config,
    `define: { $dev: "false" }`, `write: false`, `metafile`,
    `entryNames: "[dir]/[name]-[hash]"`,
    `chunkNames: "<assetsDir>/[name]-[hash]"`, the site's `esbuildPlugins`
    after the StatoSphere plugin.
*   **Plugin, mode `"client"`.** A site module with a model that holds a
    live component gets its client variant. A CSS import loads as an empty
    module, as in the server build. An asset import resolves to the same
    hashed URL as in the server build. An import of a `node:` module or a
    Node built-in is reported as `SS1134` at the import declaration, through
    `nodeImport` in `captures.ts`, so the code is created in one file (D23).
*   **When it runs.** After render, before finalise.
*   **What is written.** Every output file: each is imported by some
    rendered page's entry, directly or through another chunk.

Two live components in one module share a chunk that esbuild creates, and
each entry is a re-export of it (measured). That is correct output and one
more request. A component's size therefore counts its entry and everything
the entry imports (D27).

### The page entry

```ts
// src/build/entry.ts
/** The text of a page's entry script, or undefined for a page with no live component. `chunks` maps id to URL. */
export function pageEntry(components: readonly { id: string; load: string }[], chunks: ReadonlyMap<string, string>): string | undefined;
```

For a page whose components are all eager, with the components sorted by id
and the import names `a`, `b`, … in that order (D7):

```html
<script type="module">import a from"/_stato/counter-4F1A2B3C.js";const M={uhwz:a};for(const r of document.querySelectorAll("[data-c]"))try{M[r.dataset.c](r);r.dataset.enhanced=""}catch(e){reportError(e)}</script>
```

The text between the tags is 181 bytes for one component with that file name
and an empty `base`; the ceiling test measures exactly that case. It is
written from a fixed template and is not passed through esbuild. It differs
from the entry of `SPEC.md` 4 in one way: the `try` is inside the loop and
there is no `m` function.

`finalisePage` gains two options and writes, after the stylesheet links, one
`<link rel="modulepreload" href>` per entry of `preloads`, then the entry,
which is the order of `SPEC.md` 6.3:

```ts
// src/build/finalise.ts, added to FinaliseOptions
/** Chunk URLs that the page's entry chunks import statically, sorted. */
preloads: readonly string[];
/** The entry text from pageEntry, or undefined. */
entry: string | undefined;
```

The report's `scriptBytes` for a page is the byte length of the entry text
plus the chunks it imports and the chunks those import (D32);
`scriptGzipBytes` is the same bytes through `gzipSync` at level 9; `chunks`
lists the file paths. The text report already prints these fields; from M1
they are no longer zero.

### `stato check`

```ts
// src/cli/commands/check.ts
export async function check(cwd: string, flags: Flags, io: Io): Promise<number>;
```

`check` takes the `--config` flag and no other. It:

1.  loads the config, discovers routes and opens the session;
2.  prints `session.diagnostics()`, one per line as
    `<file>:<line>:<column>: TS<code>: <message>`, sorted by file and
    offset;
3.  runs the server build, with its collision check, and the client build
    for every live component. The server build writes its modules to
    `node_modules/.cache/statosphere/` as `build` does; nothing is written
    to `outDir`;
4.  prints the compiler's diagnostics with the existing `format`;
5.  exits with code 1 when either list holds an error, otherwise 0.

Codes found at render (`SS2xxx`, `SS1120`, `SS1320`) are not reported by
`check` (D28).

### Changes to the 1.0 design

Applied to `docs/designs/statosphere-1.0.md` in task 0.

| The 1.0 design says | M1 needs | Decision |
| ------------------- | --------------- | -------- |
| `analyse/ids.ts`: the hash input is the path relative to the project root | Relative to `srcDir`, as `SPEC.md` 16.5 says | D6 |
| `analyse/events.ts` (M1): "capture phase, passive, already-fired checks" | M1: direct or delegated, capture phase, non-bubbling events. M3 adds passive and already-fired | D2 |
| `html-tables.ts`: "from M1 the non-bubbling, already-fired and passive events" | M1 adds `nonBubblingEvents`, `reflectedProperties`, `ariaProperties` and `compilerAttributes`; M3 adds the other two event lists | D2, D16 |
| `emit-client/flush.ts` (M1): "the calls to it at the end of each run" | M1: at the end of a handler. M3: the other runs of `SPEC.md` 8.11 | D3 |
| `emit-server/index.ts`: M1 removes the plain error for runes and `on*` | M1 replaces it with "What M1 refuses" and moves it to `analyse/index.ts` | D4, D44 |
| The session contract has six calls | Adds `declarations`, `unionMembers`, `properties`, `elementTypes`, `generation` and `diagnostics` | D34 |
| The contract table: "Module model and facts ... M1" | The types under "The module model". The facts record and `analyse/facts.ts` move to the milestone that first reads facts across modules | D29 |
| The client graph: entries for every live component, built beside the CSS build | Entries for the components pages rendered; built after render | D53 |
| `plugin.ts` virtual modules: `stato:component/<component id>` | Unchanged; its content is one re-export of `$Name` as default | D30 |
| The test file list in "Target Files to Create/Modify" | Adds `test/analyse.test.ts` and `test/browser/bindings.spec.ts` | D38, D16 |
| `render/serialize.ts` (M1) | Also holds `$c` and `$v` | D26 |

### Rows for `SPEC.md`

Each is a behaviour `SPEC.md` does not state or states two ways, with the
answer the owner confirmed. Task 0 writes each into `SPEC.md` 28.2 and the
section named.

| Section | Proposed text | Decision |
| ------- | ------------- | -------- |
| 4, 9.2 | The chunk of section 4 is redrawn with one delegated listener, as 9.2 says | D5 |
| 7.1 | A live component is declared at the top level of its module, has one `return`, and writes its handlers and bindings in that `return` | D8, D49 |
| 7.1 | A component is live when it declares `$state` or writes an `on*` handler on a host element; `$derived` alone does not make it live | D9 |
| 7.1, 20 | `SS1002`: client code reads a build-time value whose static type has a `then` property | D21 |
| 7.1, 20 | `SS1003` is decided by the capture's type holding `Html` | D22 |
| 8.2 | A literal initialiser is a number, string, boolean, `null`, or an array or object literal of those | D10 |
| 8.2 | The `Object.is` check is emitted only where an effect could observe the difference | D20 |
| 8.3 | Which destructuring patterns a derived constant may use. A derived constant is recomputed at each read | D52, D19 |
| 8.4, 8.6 | The statement for each attribute kind, element and type shape, as in "Binding statements", and the forms refused | D16, D17, D18 |
| 8.8 | Capture order is the source order of the first read. A state initialiser is one capture. A chain stops before a call and is evaluated with `?.` | D11, D47 |
| 8.8 | The accepted capture types, and the values `serialise` refuses | D46, D48 |
| 8.8 | Before M4 every instance capture goes to `data-p` | D12 |
| 8.8, 11.3 | `data-i` is written on every looped element whose client code reads the index; the panels of 11.3 gain it. A name of an outer loop is refused | D13 |
| 8.8 | `SS1132` follows direct initialisers in the component body only | D51 |
| 8.8, 16.4 | A marked element that the build may render zero or several times is looked up with `querySelectorAll` | D14 |
| 8.11 | Bindings run in document order; a state assignment in a binding or a derived initialiser is `SS1101` | D19, D36 |
| 9.1, 9.2 | A handler that names a client function gets a direct listener. Nested elements that handle the same event get direct listeners | D35, D24 |
| 16.4 | Only the module-scope declarations and imports client code reaches are copied. Names that start with `$` are reserved in a module with a live component. A module client code imports is bundled as written | D41, D42, D43, D50 |
| 16.4 | The ownership check is on unless the component's JSX holds host elements only and its props hold no `Html` | D45 |
| 16.5 | The root has no marker. A colliding pair takes a fifth letter; a pair still equal is a build error | D15, D25 |
| 17.3 | The entry for eager components only puts the `try` in the loop | D7 |
| 25.1 | A component's size is its entry file plus every chunk it imports statically. An entry's size is the text inside its `<script>` element | D27 |
| 26, 28.2 | "Before their milestones": the table "Named refusals" | D2, D3, D4, D39, D44 |

## Alternatives Considered

The alternatives weighed while this file was written and reviewed.

### Alternative A: Write the client variant already minified, with no esbuild pass

*   **Pros**: The emitter decides every byte. The chunk could match the
    hand-written examples of `SPEC.md` exactly.
*   **Cons**: Author code inside handlers still has to be minified and
    type-stripped, which needs esbuild anyway. Two minifiers for one file.
    A fixture's `client.ts` would hold minified names.
*   **Reason for Rejection**: `SPEC.md` 23.2 fixes fixtures as the emitters'
    own output before esbuild, to be reviewed line by line. The measured
    sizes show esbuild's minifier is enough: 260 of 300 and 356 of 450.

### Alternative B: Resolve component ids at render through the render context

*   **Pros**: No second server build on a collision. Emitted modules do not
    change when another component is added.
*   **Cons**: Every marker becomes a call at render and stops being constant
    text in the `$h` literal. The client variant still needs the final id as
    constant text, so the registry is needed anyway.
*   **Reason for Rejection**: It adds work to every render to save one
    rebuild of two modules on the few sites that have a collision.

### Alternative C: Resolve names with a scope walk instead of the checker

*   **Pros**: No request to the compiler process. No dependence on the
    TypeScript 7.1 API.
*   **Cons**: Re-implements JavaScript scoping (hoisting, `var`,
    destructuring, parameter defaults, catch clauses) in `nodes.ts`, and it
    cannot see ambient globals.
*   **Reason for Rejection**: The measurement shows the checker answers for
    every class of name in one request.

### Alternative D: A derived constant as a cached variable updated in the flush

*   **Pros**: Each derived constant is computed once per flush no matter how
    many bindings read it.
*   **Cons**: A handler that reads it before the first flush needs the value
    at attach. A read after an assignment in the same run must recompute it,
    which needs flow analysis inside handlers. A cache filled inside one
    guarded block is empty when that block is skipped.
*   **Reason for Rejection**: Calling the function at each read gives the
    behaviour of `SPEC.md` 8.3 and 8.11 with no flow analysis. The chosen
    option costs time when a derived expression is expensive and has many
    readers; M4 may add the cache with projections.

### Alternative E: Direct listeners for several fixed elements

*   **Pros**: Matches the chunk printed in `SPEC.md` 4. No `closest` call.
*   **Cons**: Contradicts the text of `SPEC.md` 9.2. One listener and one
    lookup per element.
*   **Reason for Rejection**: Measured at 291 bytes for `Counter` against
    260 for the delegated form.

### Alternative F: Pass the page entry through esbuild

*   **Pros**: The minifier, not a template, is responsible for the entry's
    size.
*   **Cons**: One esbuild call per distinct component set. The import URLs
    must be kept as literal text.
*   **Reason for Rejection**: The entry is five fixed fragments, and a
    template gives the same bytes for the same input. Whether esbuild would
    produce a smaller text was not measured.

### Alternative G: Build all of `SPEC.md` 9.2 and 8.11 in M1

*   **Pros**: Follows the 1.0 design's file table. Nothing has to be refused
    and later allowed.
*   **Cons**: `SPEC.md` 26 gives those rules to M3. M1 exists to learn early
    whether `Counter` and `Tabs` meet their ceilings; passive and
    already-fired handling add tables and tests that do not bear on that.
*   **Reason for Rejection**: `SPEC.md` outranks the 1.0 design. Neither
    reference component uses the refused events.

### Alternative H: Analyse inside each emitter, with no shared model

*   **Pros**: Fewer types to design.
*   **Cons**: Two emitters would each decide marker numbers and capture
    order and could disagree, which breaks the page with no error.
*   **Reason for Rejection**: The 1.0 design already fixes a shared model,
    for that reason.

### Alternative I: Index loop elements by their position in the match list

*   **Pros**: 30 bytes smaller for `Tabs`. The HTML of `SPEC.md` 11.3 needs
    no change.
*   **Cons**: The position equals the index only when the `.map()` result
    reaches the page unchanged and the loop is not nested. Otherwise
    bindings read the wrong index with no error.
*   **Reason for Rejection**: `Tabs` meets its ceiling without it (356 of
    450), and one way of learning an index cannot disagree with itself.

### Alternative J: Keep every module-scope declaration and let esbuild remove the unused ones

*   **Pros**: What `SPEC.md` 16.4 says today. No reach analysis.
*   **Cons**: esbuild keeps a declaration whose initialiser is a call. A
    module-scope `fetch` would run in every visitor's browser, and a file
    read would make the chunk throw when it loads.
*   **Reason for Rejection**: It ships build-only code, and literal keys
    with it, with no diagnostic.

## Risks and Mitigations

| Risk | Trigger | Effect | Mitigation | Detected by |
| ---- | ------- | ------ | ---------- | ----------- |
| A ceiling is missed once real emitter output replaces the printed examples | The emitter writes more than the examples show | `SPEC.md` 26: the design is revisited | The first ceiling is read in task 3, after one component. The 1.0 design's risk row then applies: at or under, continue; up to 25 percent over, the owner may raise the ceiling with the cause recorded; more, work stops | `test/sizes.test.ts` |
| The TypeScript 7.1 API changes before it is stable | A beta or release candidate renames a call | Analyse cannot resolve names | Every call is behind `session.ts`; `test/session.test.ts` covers each one | `npm test` after a dependency update |
| Build-only code ships in an imported helper module | A `.ts` module that client code imports has a module-scope `fetch` or a literal key | The call and the key reach the browser | D43 records it as a known limit. `SS1134` still catches a Node import in that graph | Not detected in M1 |
| A whole object is captured | A handler reads a bare object, for example `log(user)` | Every field, a token included, is in the page source | `SPEC.md` 8.8 gives the list of captured fields to `stato build --report` and `stato explain`, which M3 and M7 build. Nothing is published before M3 | Not detected in M1 |
| A secret reaches a capture through a prop | A page passes `process.env.SECRET` to a component and a handler reads it | The secret is in the page source | D51 records the limit of `SS1132` | Not detected in M1 |
| One chunk fails to load | A network error on one static import of the entry | The entry module does not run, so no component on the page attaches. The page still shows its initial state | `SPEC.md` 1, principle 2: the HTML is complete without script | Browser tests with script off |
| A browser has no ARIA reflection | A Firefox release that parses `es2022` but predates ARIA reflection (believed to be before 119; confirmed in task 5) | An `aria-*` binding sets nothing, with no error | Recorded as a browser floor of M1 that `target` does not express. The owner accepted the floor. Should it be withdrawn, the `aria-*` rows use `setAttribute` and `Tabs` is measured again | `test/browser/bindings.spec.ts` covers current engines only |
| `reportError` is missing | A browser older than the ones `SPEC.md` 4 already assumes, since its entry calls `reportError` too | The entry's `catch` throws and later roots do not attach | None in M1; the floor is the one `SPEC.md` 4 implies | None |
| A component hits a hard limit | 32 state variables; a capture type four levels deep | `SS1103`; `SS1131` | Both are errors with a fix | Diagnostics fixtures |
| An id collision at five letters | Two colliding components share byte 4 modulo 26, about 1 collision in 26 | The build stops with an error naming both | The author renames one component or file | `test/build.test.ts` covers the four-letter case; `test/analyse.test.ts` the five-letter error |
| The type walk makes builds slow | A module with many distinct object types among its captures | Three requests per object type, one per array type | Answers are remembered by type id; the walk stops at three levels | The request-count assertions in `test/analyse.test.ts`; the bench build time |

## Non-Functional Requirements

### Security and privacy

*   **Captures are public.** M1 is the first milestone that writes
    build-time values into the page. Only the member chains client code
    reads are captured. `SS1132` refuses a value that comes from
    `process.env` without the `PUBLIC_` prefix, within the limit of D51.
*   **`data-p` and `data-v` are attribute values.** `$c` and `$v` escape
    them with the existing attribute escaping. A capture never reaches a
    `<script>` element in M1.
*   **Bundled code.** Only module-scope code that client code reaches is
    bundled from a component's own module (D41, D42). A module that client
    code imports is bundled whole (D43).
*   **No binding statement sets HTML.** No row of "Binding statements"
    assigns `innerHTML` or calls `insertAdjacentHTML`. Handler bodies are
    the author's code and are copied as written. The existing invariant "no
    `innerHTML` in any chunk" of `test/invariants.test.ts` scans real chunks
    from M1, and so covers both.
*   **URL attributes.** No binding statement writes a URL attribute: a URL
    attribute bound to state is refused until M5 (D39).

### Performance

*   **Chunk size.** Measured before this file was fixed (see "Measurements")
    and tested from task 3.
*   **Requests to the compiler process.** Two batched requests per module,
    plus three per distinct object type and one per distinct array type. The spike of `SPEC.md` 28.2
    measured 2 to 3 ms for a module's type query; M1 adds one more
    batched request per module.
*   **Build time.** The client build is one more esbuild build. A collision
    adds one server build that recompiles two modules. The M0 figure, 3.5 s
    for the bench site, is measured again with 50 of its 200 components
    live. The target of `SPEC.md` 25.3 is under 20 s on a current laptop.

### Release and rollback

Nothing is published before M3. M1 adds no config option and changes no
public type.

## Target files

`C` is create, `M` modify. Signatures and contents are in the sections
named.

| File | | Task | What changes |
| ---- | - | ---- | ------------ |
| `SPEC.md` | M | 0, 8 | The rows of "Rows for `SPEC.md`"; in task 8 the measured sizes in 25.1 |
| `docs/designs/statosphere-1.0.md` | M | 0 | The rows of "Changes to the 1.0 design" |
| `docs/code-notes.md` | M | 3, 8 | In task 3 the notes for the changed invariants; in task 8 "Analyse" and "Emit" |
| `Architecture.md`, `README.md` | M | 8 | Analyse, emit-client, the client build, the registry, the page entry, `stato check`; the status line |
| `src/compiler/ts/session.ts` | M | 1 | "Session and query additions" |
| `src/compiler/ts/queries.ts` | C | 1 | `createQueries` |
| `src/compiler/ts/nodes.ts` | M | 1 | "Signatures" |
| `src/compiler/html-tables.ts` | M | 1 | "Hand-kept tables" |
| `src/compiler/analyse/model.ts` | C | 2 | The types of "The module model". A field is added in the task that first fills it |
| `src/compiler/analyse/index.ts` | C | 2 | `analyse`, the two requests, the named refusals |
| `src/compiler/analyse/components.ts`, `ids.ts` | C | 2 | Steps 2 and 14 |
| `src/compiler/analyse/state.ts`, `classify.ts`, `captures.ts`, `bindings.ts`, `events.ts`, `markers.ts`, `flush.ts` | C | 3 | Steps 3 to 13 for `Counter`; extended in tasks 5 and 6 |
| `src/compiler/emit-server/index.ts` | M | 2, 3 | Task 2 deletes `refuseLaterFeatures`. Task 3 takes the model, replaces `$state` and `$derived` calls, leaves out client-only imports |
| `src/compiler/emit-server/jsx.ts` | M | 3 | Skips handlers; inserts `markerParts` after an element's own attributes; writes the text wrapper (task 6) |
| `src/compiler/emit-server/markers.ts` | C | 3 | "Signatures" |
| `src/compiler/emit-client/index.ts` | C | 3 | `emitClient`: imports, module scope, one function per live component |
| `src/compiler/emit-client/attach.ts` | C | 3 | Captures, state, derived functions, client functions, lookups, the ownership filter |
| `src/compiler/emit-client/flush.ts` | C | 3 | The flush function, the dirty variable, the rewrite of state assignments |
| `src/compiler/emit-client/bindings.ts` | C | 3 | `bindingStatement` |
| `src/compiler/emit-client/events.ts` | C | 3 | Direct and delegated listeners, spliced bodies, `currentTarget` |
| `src/compiler/plugin.ts` | M | 2, 3 | Task 2: server mode calls `analyse`. Task 3: the model map, the cache key, client mode |
| `src/compiler/diagnostics/ss<code>.ts`, 19 files | C | 3 to 6 | "Diagnostic messages". Each holds its message, fix text and docs link |
| `src/compiler/diagnostics/index.ts` | M | 3 to 6 | Registers each new definition |
| `src/render/serialize.ts` | C | 3 | `serialise`, `$c`, `$v` |
| `src/render/context.ts`, `src/render/index.ts` | M | 3 | `PageContext.components`; exports `$c` and `$v` |
| `src/build/server-graph.ts` | M | 3 | Creates the model map; returns `components` and `models`; the collision check |
| `src/build/client-graph.ts`, `src/build/entry.ts` | C | 3 | `buildClient`; `pageEntry` |
| `src/build/finalise.ts` | M | 3 | `preloads` and `entry` |
| `src/build/index.ts` | M | 3 | Runs the client build after render for the components in the usage records; passes entry and preloads to finalise; adds the chunks to the output and to the `SS2005` and link-check lists |
| `src/build/report.ts` | M | 3 | Fills `scriptBytes`, `scriptGzipBytes` and `chunks`, which are zero and empty today |
| `src/cli/commands/check.ts` | C | 7 | "`stato check`" |
| `src/cli/main.ts` | M | 7 | Routes `check` to its command |
| `scripts/gen-bench-site.ts` | M | 8 | "Reference site and bench" |

`package.json`, `biome.json`, the `tsconfig` files and
`.github/workflows/ci.yml` do not change: the size test is a file under
`test/` and runs with `npm test`, and the parity test is a file under
`test/browser/` and runs with `npm run test:browser`.

### Signatures

The model, the session additions, `Queries`, `$c`, `$v`, `serialise`,
`buildClient`, `pageEntry`, the `finalisePage` options and `check` are given
above. The rest:

```ts
// src/compiler/ts/nodes.ts, added. Also re-exports the node types and guards for:
// binary and assignment expressions, property and element access, calls, variable
// statements and declarations, return statements, arrow functions, await expressions,
// object and array literals and binding patterns.
/** The argument of a `$state(…)` or `$derived(…)` call that initialises this declaration, or undefined. */
export function stateInitialiser(declaration: VariableDeclaration): { rune: "$state" | "$derived"; argument: Node | undefined } | undefined;
/** True for a literal in the sense of D10. */
export function isLiteralInitialiser(node: Node): boolean;
/** The inline callback and its index parameter when `call` is `<expression>.map(<inline function>)`, or undefined. */
export function mapCallbackOf(call: CallExpression): { callback: ArrowFunction | FunctionExpression; index: string | undefined } | undefined;

// src/compiler/analyse/: one working record is passed from step to step.
export interface Work {
  input: AnalyseInput;
  components: ComponentWork[];
  diagnostics: Diagnostic[];
}
/** A ComponentModel under construction, plus the syntax nodes later steps need. Not exported from the folder. */
export interface ComponentWork { /* the ComponentModel fields, mutable, and `fn: ComponentFunction` */ }

// components.ts
export function findComponents(work: Work): void;                 // step 2
export function setNested(work: Work, queries: Queries, props: ReadonlyMap<ComponentWork, Type>): void; // step 11
// state.ts
export function readState(work: Work): void;                      // step 3
export function checkState(work: Work, names: Names): void;       // step 7
// classify.ts
export function candidates(work: Work): readonly Node[];          // step 4: the identifiers for request A
export function classify(work: Work, names: Names): void;         // step 6
// captures.ts
export type NameClass = "own" | "local" | "bundled" | "global" | "instance" | "iteration" | "node";
export type Names = ReadonlyMap<Node, { class: NameClass; declaration: DeclarationSite | undefined }>;
export function resolveNames(work: Work, nodes: readonly Node[], sites: readonly (readonly DeclarationSite[])[]): Names; // step 5
export function buildCaptures(work: Work, names: Names): readonly Node[];  // step 10: returns the capture expressions for request B
export function checkCaptureTypes(work: Work, queries: Queries, types: ReadonlyMap<Node, Type>): void; // step 11
export function dataVForm(shapes: readonly ("string" | "number" | "boolean" | "general")[]): "s" | "n" | "j";
/** The SS1134 diagnostic for a Node import found by the client build. */
export function nodeImport(file: string, start: number, end: number, specifier: string): Diagnostic;
// bindings.ts
export function findBindings(work: Work, names: Names): readonly Node[]; // step 8: returns the binding expressions for request B
export function setShapes(work: Work, queries: Queries, types: ReadonlyMap<Node, Type>): void; // step 11
// events.ts
export function findHandlers(work: Work, names: Names): void;     // step 9
// markers.ts
export function numberMarkers(work: Work): void;                  // step 12
// flush.ts
export function planFlush(work: Work): void;                      // step 13
// ids.ts
/** The string that is hashed: `<path relative to srcDir>#<export or function name>`. */
export function idKey(input: AnalyseInput, component: { name: string; exportName: string | undefined }): string;
/** `letters` is 4 or 5. */
export function idOf(key: string, letters: number): string;
export function setIds(work: Work): void;                         // step 14

// src/compiler/emit-server/markers.ts
/** The text to insert after an element's own attributes: a constant marker, and the `$a` and `$v` calls for `data-i` and `data-v`. */
export function markerParts(component: ComponentModel, element: MarkedElement, source: string): readonly string[];
/** The `$c(…)` call for a root. */
export function rootPart(component: ComponentModel, file: string, source: string): string;

// src/compiler/emit-client/index.ts
export interface EmitClientInput { file: string; sourceText: string; tree: SourceFile; model: ModuleModel; }
export interface EmitClientResult { code: string; ranges: readonly CopiedRange[]; }
export function emitClient(input: EmitClientInput): EmitClientResult;
// src/compiler/emit-client/bindings.ts
/** The statement for one binding, with the element and the value given as expression text. Used by the flush emitter and by the parity test. */
export function bindingStatement(target: BindingTarget, shape: Binding["shape"], html: boolean, element: string, value: string): string;

// src/compiler/plugin.ts
export interface LiveComponent { id: string; file: string; name: string; exportName: string | undefined; }
// ServerPluginOptions gains:
//   srcDir: string;                       absolute
//   queries: Queries;
//   models: Map<string, Analysis>;        keyed by root-relative file; filled by the plugin
//   ids: ReadonlyMap<string, string>;     five-letter ids by idKey
export interface ClientPluginOptions {
  mode: "client";
  root: string;
  base: string;
  assetsDir: string;
  components: readonly LiveComponent[];
  models: ReadonlyMap<string, Analysis>;
  session: Session;
  /** The server build's assets, so an asset import resolves to the same URL. */
  assets: ReadonlyMap<string, Uint8Array>;
  diagnostics: Diagnostic[];
}
export type PluginOptions = ServerPluginOptions | CssPluginOptions | ClientPluginOptions;

// src/render/context.ts, added to PageContext
//   readonly components = new Map<string, number>();   id to bytes of data-p written on this page
```

The plugin's `build.onStart` in server mode clears `record` as today, and
clears `models` except for files whose `ids` entries are unchanged since the
previous build of the same graph.

### Hand-kept tables

Added to `src/compiler/html-tables.ts`, each with a one-line comment naming
its source.

| Table | Contents | Source |
| ----- | -------- | ------ |
| `nonBubblingEvents` | `focus`, `blur`, `mouseenter`, `mouseleave`, `pointerenter`, `pointerleave`, `load`, `error`, `scroll`, `scrollend`, `toggle`, `beforetoggle`, `invalid`, `cancel`, `close`, and the media events `abort`, `canplay`, `canplaythrough`, `durationchange`, `emptied`, `ended`, `loadeddata`, `loadedmetadata`, `loadstart`, `pause`, `play`, `playing`, `progress`, `ratechange`, `seeked`, `seeking`, `stalled`, `suspend`, `timeupdate`, `volumechange`, `waiting` | `SPEC.md` 9.2; the media events of the HTML standard, "Media elements, event summary" |
| `reflectedProperties` | `hidden` to `hidden` on every HTML element, shape `boolean`; `tabindex` to `tabIndex` on every HTML element, shape `number`; `disabled` to `disabled` on `button`, `input`, `select`, `textarea`, `fieldset`, `optgroup`, `option`, shape `boolean` | The rows of `SPEC.md` 8.4 and 11.3, limited as "Binding statements" explains |
| `ariaProperties` | `aria-atomic`, `aria-autocomplete`, `aria-busy`, `aria-checked`, `aria-colcount`, `aria-colindex`, `aria-colspan`, `aria-current`, `aria-disabled`, `aria-expanded`, `aria-haspopup`, `aria-hidden`, `aria-invalid`, `aria-keyshortcuts`, `aria-label`, `aria-level`, `aria-live`, `aria-modal`, `aria-multiline`, `aria-multiselectable`, `aria-orientation`, `aria-placeholder`, `aria-posinset`, `aria-pressed`, `aria-readonly`, `aria-required`, `aria-roledescription`, `aria-rowcount`, `aria-rowindex`, `aria-rowspan`, `aria-selected`, `aria-setsize`, `aria-sort`, `aria-valuemax`, `aria-valuemin`, `aria-valuenow`, `aria-valuetext`, each mapped to its property (`aria-pressed` to `ariaPressed`) | The `ARIAMixin` interface of WAI-ARIA 1.2 |
| `compilerAttributes` | `data-c`, `data-p`, `data-l`, `data-x`, `data-o`, `data-r`, `data-i`, `data-v`, `data-k`, `data-d`, `data-t`, `data-enhanced` | `SPEC.md` 7.5 |

`compilerAttributes` replaces the private list `reservedNames` in
`test/invariants.test.ts`. The private set `reservedAttributes` in
`emit-server/index.ts` (`key`, `ref`, `use`, `load`) is deleted with
`refuseLaterFeatures`. The event lists of refusals 23 and 24 are written in
`analyse/events.ts`, because M3 replaces them with tables of its own.

### Reference site and bench

| File | | Task | Content |
| ---- | - | ---- | ------- |
| `examples/site/src/components/counter.tsx` | C | 3 | The `Counter` of `SPEC.md` 4, character for character, because its ceiling is measured on it |
| `examples/site/src/components/tabs.tsx` | C | 5 | `export interface Tab { label: string; body: string }`, then the `Tabs` of `SPEC.md` 11.3, and `import "./tabs.css";` |
| `examples/site/src/components/tabs.css` | C | 5 | `.tabs [role="tab"][aria-selected="true"] { font-weight: 600; }`. A component stylesheet, so the page that hosts `Tabs` links one more file |
| `examples/site/src/pages/index.tsx` | M | 3, 5 | The sentence "Every page of this site is plain HTML with no script." becomes "Every page of this site is complete HTML. The counter and the tabs below each add one small script." Below it: `<Counter start={5} />` (task 3) and `<Tabs items={[{ label: "Build", body: "Pages are rendered to HTML at build time." }, { label: "Ship", body: "Each interactive component ships one small script." }, { label: "Host", body: "Any server that returns files will do." }]} />` (task 5) |
| `scripts/gen-bench-site.ts` | M | 8 | Every component whose number is a multiple of 4 (`c000`, `c004`, … `c196`: 50 of 200) becomes live: it takes a `step` prop, declares `let n = $state(0)`, shows `{n}` as the only child of an `<output>` and has one `<button onClick={() => (n += step)}>` |

`examples/site/src/site.css` does not change: it already holds
`.counter:not([data-enhanced]) button { display: none; }` and
`.tabs:not([data-enhanced]) [role="tablist"] { display: none; }`. The
stylesheet's hashed name, and so `about.html`, are therefore the same as in
M0.

## Diagnostics and fixtures

### Diagnostic messages

Each message has two lines, as `ss1010.ts` does: what is wrong, then why it
is refused. `<x>` is an argument.

| Code | Message, line 1 | Message, line 2 | Fix |
| ---- | --------------- | --------------- | --- |
| `SS1001` | `<Name>` is a live component and must return one HTML element | The root element is where the instance lives: the compiler writes its id there and the script attaches to it | Wrap what it returns in one element, for example `<div>…</div>` |
| `SS1002` | Client code reads `<name>`, a promise | Only JSON values can be written into the page for the browser to read | `await` it in the component body and read the result |
| `SS1003` | Client code reads `<name>`, which holds rendered JSX | JSX passed to a component is rendered at build time and placed as HTML; the browser has no value to read | Render `{<name>}` in the JSX and keep it out of handlers and bindings |
| `SS1012` | `<attribute>` is written by the compiler and cannot be written by hand | The compiler finds elements by it, and a second value would break the lookup | Use a `data-*` name outside the list of `SPEC.md` 7.5 |
| `SS1030` | `<Head>` content reads state `<name>` | The head is written once at build time and no script updates it | Use a build-time value here |
| `SS1031` | `raw()` is called from client code | `raw()` marks build-time HTML as trusted; the browser never sets HTML from a string | Call `raw()` in the component body and render the result in the JSX |
| `SS1100` | `<rune>` must be declared with `<let or const>` at the top level of a component | The compiler turns the declaration into a variable of the script and has to find it in one place | The corrected declaration, for example `let <name> = $state(<value>);` |
| `SS1101` | State `<name>` is assigned in code that runs at build time | The build runs this once; the assignment would never run in the browser | Move the assignment into a handler, or set the initial value in `$state(…)` |
| `SS1102` | State `<name>` is changed in place by `<method>` | The page is updated when a state variable is assigned; a change inside its value is not seen | The assignment form, for example `<name> = [...<name>, <argument>]` |
| `SS1103` | `<Name>` declares `<n>` state variables; the limit is 31 | Each state variable takes one bit of a 32-bit mask | Group related values into one state object, or split the component |
| `SS1104` | This statement reads state `<name>` in the component body | The body runs once at build time, so the statement never runs again when `<name>` changes | Put the logic in `$derived(…)` or in a handler |
| `SS1105` | `<declared>` reads state `<name>` but is a plain declaration | It would be computed once at build time and never updated | `const <declared> = $derived(<initialiser>);` |
| `SS1131` | Client code reads `<chain>`, whose type `<type>` cannot be written into the page as JSON | Captured values are serialised into the HTML and parsed back in the browser | Read a string, number, boolean, array or plain object; convert other values in the component body first |
| `SS1132` | Client code reads `<name>`, which comes from `process.env.<VAR>` | Captured values are in the page source for every visitor | Rename the variable to start with `PUBLIC_` if it is safe to publish; otherwise keep it out of client code |
| `SS1133` | Client code assigns to `<name>`, a build-time value | The browser holds a copy read from the page; assigning to it updates nothing | `let <name>State = $state(<name>);` and assign to that |
| `SS1134` | Client code reaches `<what>`, which exists only at build time | This code is bundled for the browser, where Node modules and `process` do not exist | Read the value into a local in the component body; it is then captured into the page |
| `SS1200` | `<attribute>` must be an inline function or the name of a client function | The compiler has to see the handler's code to compile it | `<attribute>={() => …}` |
| `SS1201` | A handler is passed to the component `<Name>` as `<prop>` | Two components compile separately, so a function cannot cross from one script to the other in version 1 | Handle the event on an element of this component |
| `SS2020` | The value captured for `<chain>` is not JSON: found `<found>` at `<path>` | Its type allowed it, but the value at build time cannot be written into the page | Convert it in the component body before client code reads it |

### Fixtures

Each feature folder holds `input.tsx`, `server.ts`, `client.ts` and
`page.html`. `input.tsx` holds the components and a default-exported page
that renders them.

| Folder | Task | Components in `input.tsx` |
| ------ | ---- | ------------------------- |
| `fixtures/counter/` | 3 | The `Counter` of `SPEC.md` 4: instance captures, a text binding as an only child, two delegated handlers |
| `fixtures/tabs/` | 5 | The `Tabs` of `SPEC.md` 11.3: two loops, `data-i`, delegation in a loop |
| `fixtures/captures/` | 5 | A member chain; a whole value; a chain that stops before a call; a literal and a non-literal initialiser; `data-v` in its three forms; a chain under a false build-time condition; a module with one reached and one unreached module-scope declaration |
| `fixtures/bindings/` | 5 | One element per row of "Binding statements", including an element inside `<svg>` and a binding on the root |
| `fixtures/ownership/` | 5 | A component with `children` that the page nests inside itself; a component that renders a static component |
| `fixtures/text-binding/` | 6 | Text as an only child; mixed text with the wrapper; text as a direct child of a component |
| `fixtures/derived/` | 6 | A derived constant read once in a binding, read twice, read in a handler after an assignment, never read; an object pattern; three state variables with two bindings that share a derived constant under different masks |
| `fixtures/delegation/` | 6 | A single direct handler; a non-bubbling event; `stopPropagation`; nested handler elements; the `Capture` suffix; `currentTarget`; a named client function as handler; a block body with a `return`; a client function also called from server code; two live components in one module |

Diagnostic fixtures, under `fixtures/diagnostics/ss<code>/`. A single-file
folder holds `trigger.tsx` and `near-miss.tsx`; a project folder holds a
`trigger` and a `near-miss` site, as the M0 folders do.

| Code | Task | Shape | Trigger | Near miss |
| ---- | ---- | ----- | ------- | --------- |
| `SS1001` | 3 | Single file | A live component that returns a fragment | A static component that returns a fragment |
| `SS1002` | 6 | Single file | A handler reads a local holding an un-awaited promise | The same local awaited first |
| `SS1003` | 5 | Single file | A handler reads `children` | `children` rendered in the JSX and not read by the handler |
| `SS1012` | 5 | Single file | `data-r="x"` on a `<div>` | `data-role="x"`, and `data-r` passed as a prop to a component |
| `SS1030` | 6 | Single file | `<title>{count}</title>` inside `<Head>` with `count` state | The same with a prop |
| `SS1031` | 6 | Single file | `raw()` called in a handler | `raw()` called in the body |
| `SS1100` | 3 | Single file | `const n = $state(0)`, and `$state` inside an `if` | `let n = $state(0)` at the top level |
| `SS1101` | 3 | Single file | `count = 1` in the component body | `count = 1` in a handler |
| `SS1102` | 3 | Single file | `items.push(x)` in a handler | `items = [...items, x]` |
| `SS1103` | 3 | Single file | 32 state variables | 31 |
| `SS1104` | 3 | Single file | `if (count > 3) …` at the top level of the body | The same test inside a handler |
| `SS1105` | 3 | Single file | `const double = count * 2` | `const double = $derived(count * 2)`, and a client function that reads `count` |
| `SS1131` | 3 | Single file | A handler reads a prop typed `Date`; another typed `any` | A prop typed `string[]` |
| `SS1132` | 6 | Single file | A handler reads a local assigned from `process.env.API_KEY` | From `process.env.PUBLIC_API_URL` |
| `SS1133` | 3 | Single file | A handler assigns to a prop | A handler assigns to state initialised from that prop |
| `SS1134` | 6 | Single file | A handler calls a function imported from `node:fs`; a handler reads a module-scope constant initialised with `await` | The same import used only in the body |
| `SS1200` | 3 | Single file | `onClick={handlers.click}` | `onClick={click}` with `click` a client function |
| `SS1201` | 6 | Single file | A client function passed as a prop to a component | A string passed as that prop |
| `SS2020` | 6 | Project | A prop typed `string` that holds a `Date` at build time, read by a handler | The same prop holding a string |

### Tests

| File | | Task | Cases |
| ---- | - | ---- | ----- |
| `test/helpers/emit.ts` | M | 1, 2, 3 | Task 1: the `tsconfig` gains `strict: true`, `lib: ["es2022", "dom"]`, `types: ["node"]` with `typeRoots` at the repository's `node_modules/@types`, and includes the repository's `src/types/*.d.ts`, so `$state` and `process` have symbols. Task 2: `emit` runs `analyse` first, with `srcDir` set to the folder of the file, so a fixture's hashed path is `input.tsx`. Task 3: `emit` returns `{ server: EmitServerResult; client: EmitClientResult \| undefined; diagnostics: readonly Diagnostic[] }` |
| `test/session.test.ts` | M | 1 | `declarations` for a local, a parameter, an import, a module-scope constant, `document` and an undeclared name; offsets present only for the own file. `unionMembers`, `properties` and `elementTypes` on `{ user: { name: string } \| null; items: string[] }`. `diagnostics` on a project with one type error. Each call once more after the fake API of lines 63-67 simulates an exit, asserting the same answer and that `generation()` rose by one. `queries`: `serialisable` for each row of the capture type table, `shape` for the four shapes, `holdsHtml` for a `children` prop, a fourth level refused, and the cache dropped after a restart |
| `test/analyse.test.ts` | C | 2 to 6 | Component discovery and `live` for six small inputs. Bits for three state variables. Masks and blocks for the three-state input of `fixtures/derived/`. Marker numbers and counts for `Counter` and `Tabs`. Capture slots for each row of the capture table. `clientScope` for a module with one reached and one unreached declaration, and one bare call. `idOf` for `components/counter.tsx#Counter` (`uhwz`) and for the colliding pair. The five-letter error for two keys forced equal. The 38 cases of "Named refusals". One case per allowed position of "The allow-list rule". The request counts for `Counter` and `Tabs` |
| `test/fixtures.test.ts` | M | 2, 3 | Task 2: the four cases at lines 490-503 (`$state`, `onClick`, `key`, `ref`) expect the new refusal text. Task 3: the `$state` and `onClick` cases are removed; compares `client.ts` and rewrites it under `UPDATE_FIXTURES`; a folder with a live component must have `client.ts` and a folder without one must not; every `data-r` value in `page.html` appears in a selector of `client.ts` or belongs to a wrapper |
| `test/diagnostics.test.ts` | M | 3 | Single-file folders run `analyse` and both emitters. Each reported diagnostic has a two-line message, a fix, and a range inside the trigger file |
| `test/render.test.ts` | M | 3 | `serialise` for each accepted kind and each value D48 refuses, with the path of the bad value. `$c` with no values, with values, and with a bad value. `$v` in its three forms. `finish` returns components and capture bytes sorted by id |
| `test/build.test.ts` | M | 3, 6, 7 | A site with one live component builds: one chunk, one entry, `data-c` on the root. A live component no page renders gets no chunk. The colliding pair `c1000` and `c1583` builds, each page works with a five-letter id, and the server build ran twice. `SS1134` for a `.ts` helper that imports `node:fs` and is imported by a handler. `stato check`: exit 0 on the reference site, exit 1 with `SS1102`, exit 1 with a type error, and `outDir` untouched |
| `test/output.test.ts` | M | 3 | Head order: stylesheets, preloads, entry. The entry text for one and for two components. `scriptBytes` equals the entry plus its chunks |
| `test/sizes.test.ts` | C | 3, 5 | Builds the reference site once. `Counter`: the bytes of its entry file plus its static imports, at most 300, and the imports are empty. `Tabs`: the same, at most 450. Entry: `pageEntry` called with the `Counter` component alone and the built chunk URL, at most 200. Static page: `about.html` holds no `<script>` |
| `test/invariants.test.ts` | M | 3 | "No compiler-added script on a page with no live component" replaces "no `<script>` on a static page". The reserved-attribute rule becomes four assertions: `data-p` and `data-enhanced` only on an element with `data-c`; `data-i` and `data-v` only on an element with `data-r`; every `data-r` value is the `data-c` value of its nearest `[data-c]` ancestor followed by digits only; `data-l`, `data-x`, `data-o`, `data-k`, `data-d` and `data-t` appear nowhere |
| `test/config.test.ts` | M | 7 | Lines 254-258 drop the `check` entry |
| `test/browser/site.spec.ts` | M | 3, 5 | On each reference host and each of Chromium, Firefox and WebKit. Script on: clicking `+` shows 6 and the root has `data-enhanced`; clicking the second tab gives the state of CUJ 2. Script off: the output shows 5, the first panel is visible, no element has `data-enhanced`. The single case on `stato preview --level 2`, the 404 page, is unchanged |
| `test/browser/bindings.spec.ts` | C | 5 | For every row of "Binding statements" and each of `true`, `false`, `null`, `undefined`, `0`, `1`, `""`, `"x"`: runs `bindingStatement` in a blank page and compares the attribute with the output of `$a` for the same value. Values outside a row's shape are skipped for that row |

## Tasks

Each task ends with `npm run verify` passing. A diagnostic is added through
`/add-diagnostic` and an invariant through `/add-invariant`; both are
procedures under `.claude/skills/`. Tasks 2, 3, 5 and 6 are implemented by
the `builder` agent of `.claude/agents/` from a written brief. Tasks 0, 1,
4, 7 and 8 stay in the main session.

The order is a vertical slice: `Counter` goes through every part and is
measured in task 3, before any work on `Tabs` or on breadth.

**Task 0. Record the decisions.** No code.

*   `SPEC.md` gets every row of "Rows for `SPEC.md`", each with its entry
    in 28.2.
*   The 1.0 design gets every row of "Changes to the 1.0 design".
*   The owner fills the approval line at the top of this file. Work does
    not start before that.

**Task 1. Session, queries and tables.**

*   Source: `ts/session.ts` (the six additions), `ts/queries.ts`,
    `ts/nodes.ts` (the helpers under "Signatures"), `html-tables.ts` (the
    four tables under "Hand-kept tables").
*   Tests: `test/session.test.ts` gains the cases under "Tests".
    `test/helpers/emit.ts` gets its new `tsconfig` and nothing else.
*   Green because: nothing calls the new code yet.

**Task 2. Analyse behind the build, behaviour unchanged.**

*   Source: `analyse/model.ts`, `analyse/index.ts`, `analyse/components.ts`,
    `analyse/ids.ts`. `index.ts` holds refusals 1 to 6 and, for this task
    only, also refuses `$state`, `$derived` and every `on*` handler, as
    `refuseLaterFeatures` does today, with a message that ends "a later
    task of this milestone builds it". `plugin.ts` and `test/helpers/emit.ts`
    call `analyse` before `emitServer`. `refuseLaterFeatures` is deleted
    from `emit-server/index.ts`.
*   Tests: `test/analyse.test.ts` is created with the cases for refusals 1
    to 6, component discovery and ids. The four cases at
    `test/fixtures.test.ts:490-503` change to the new refusal text.
*   Green because: the build refuses exactly what it refused before, from a
    new place.

**Task 3. `Counter` through both emitters and a real build.**

*   Source, analyse: `state.ts`, `classify.ts`, `captures.ts` (names,
    instance captures, reach), `bindings.ts` (text as an only child),
    `events.ts`, `markers.ts`, `flush.ts`; `index.ts` drops the temporary
    refusal of `$state`, `$derived` and `on*` and gains refusals 7 to 9.
*   Source, emitters: `emit-server/index.ts`, `jsx.ts` and `markers.ts`;
    all five `emit-client/` files; `render/serialize.ts`,
    `render/context.ts`, `render/index.ts`.
*   Source, build: `plugin.ts` (the model map, the cache key, client mode),
    `build/server-graph.ts` (registry, collision check),
    `build/client-graph.ts`, `build/entry.ts`, `build/finalise.ts`,
    `build/index.ts`, `build/report.ts`.
*   Reference site: `counter.tsx`, and the index page hosting it.
*   Tests: `fixtures/counter/` with all four files; `test/fixtures.test.ts`
    compares and rewrites `client.ts`; `test/render.test.ts`,
    `test/build.test.ts`, `test/output.test.ts` as under "Tests";
    `test/sizes.test.ts` with the `Counter`, entry and static-page checks;
    the `Counter` cases of `test/browser/site.spec.ts`; the changed
    invariants of `test/invariants.test.ts` with their notes in
    `docs/code-notes.md`.
*   Diagnostics: `SS1001`, `SS1100` to `SS1105`, `SS1131`, `SS1133`,
    `SS1200`.
*   Green because: every part a live component needs lands together, so no
    commit builds a page with a live root and no script.
*   **Decision point.** The `Counter` chunk and the entry are measured here.
    The 1.0 design's risk row is applied and its outcome (continue, ceiling
    raised by the owner, or redesign) is written into this file
    with the measured sizes.

**Task 4. Review of task 3 in the main session.** The emitted `client.ts`
and `server.ts` of `fixtures/counter/` are read line by line against this
file, and the model types against what the code filled. Corrections to
this file are made here.

**Outcome of the task 3 decision point (2026-11-22).** Measured on the
reference site with the real emitters: the `Counter` chunk is 260 bytes
with no static import (ceiling 300), and the page entry for one eager
component is 181 bytes (ceiling 200). `about.html` holds no `<script>`.
Both figures equal the ones measured before this file was fixed. The 1.0
design's risk row gives: at or under the ceiling, continue.

**Corrections made in task 4.** The emitted `server.ts` and `client.ts` of
`fixtures/counter/` match the worked examples of this file line for line.
What the code needed that this file said otherwise:

*   Request A covers every identifier of a module that holds a live
    component, in one batch, not only the candidates picked by spelling:
    module-scope reach needs the names inside reached statements, and a
    second request would break the count of two per module.
*   Request B covers the capture expressions, the binding expressions and
    the props parameter from task 3 on. `Counter` costs 8 requests: A, B,
    five for its props object type and one for `number | undefined`.
*   `rootPart(out, component, source)` takes the splice, so the copied
    capture expressions are recorded. `markerParts` returns constant text
    only. `idKey` takes the file, the root and `srcDir`. A `Names` entry
    also says whether the name is the component's own.
*   `ClientPluginOptions` has no `assets` field: the client plugin runs the
    same asset build as the server plugin, which gives the same hashed URL.
*   The server plugin clears the model map at each build start and refills
    it from its compile cache, whose key holds the `ids` entries.
*   When analyse reports an error for a module, emit-server compiles it
    without a model, as in M0, so `SS1010` and `SS1011` are still reported
    in the same run.
*   A named handler and a single handler element already compile in task 3,
    because the near miss of `SS1200` needs them. The collision check and
    its test on `c1000` and `c1583` were also built in task 3.
*   When several delegated handlers of one event read `currentTarget`,
    `$hit` must be the matched element, not `$ev.target` as the `Counter`
    example writes it. Task 6 assigns `$hit` from each `closest` call in
    that case; the `Counter` output does not change.
*   An `async` inline handler is one of the "every other inline handler" of
    D35: kept as a function and called with the event. State assigned after
    its `await` is refusal 21.
*   A use the allow-list rule refuses that has neither a code nor a row
    (state read in a server-only function of the body, or in another state
    variable's initialiser) takes the named-refusal text ending "no
    milestone builds it yet", as D44 says.

**Task 5. `Tabs`.**

*   Source: loops in `markers.ts` and `captures.ts` (`many`, `data-i`,
    `data-v`, iteration captures); attribute, property, ARIA, `class` and
    `style` targets in `bindings.ts` and `emit-client/bindings.ts`; request
    B and `queries` in `index.ts`; the `nested` flag and the ownership
    filter.
*   Reference site: `tabs.tsx`, `tabs.css`, the index page.
*   Tests: `fixtures/tabs/`, `fixtures/captures/`, `fixtures/bindings/`,
    `fixtures/ownership/`; the `Tabs` check of `test/sizes.test.ts`; the
    `Tabs` cases of `test/browser/site.spec.ts`;
    `test/browser/bindings.spec.ts`.
*   Diagnostics: `SS1003`, `SS1012`.
*   **Decision point.** The `Tabs` chunk is measured and recorded as in
    task 3, with the 423-byte ownership variant beside it.

**Outcome of the task 5 decision point (2026-11-22).** Measured on the
reference site: the `Tabs` chunk is 356 bytes with no static import
(ceiling 450), and 423 bytes with the ownership filter on (`Tab.body`
typed `Children`, not on the reference site). `Counter` stays at 260 and
the one-component entry at 181. Both `Tabs` figures equal the ones measured
before this file was fixed: continue. `Tabs` costs 15 requests to the
compiler process. ARIA reflection ships in Firefox 119 (MDN
browser-compat-data, `api/Element.json`, `ariaSelected`), which confirms
the floor recorded under D16.

**Corrections made after task 5.**

*   The model gained `Capture.shape`, `MarkedElement.indexReads`,
    `ComponentModel.rootHtml`, the `entries` of a `class` literal and the
    `property` of a `style` literal in `BindingTarget`. `dataVForm` derives
    the form of `data-v` from the capture shapes, which therefore sit in
    the model. A `style` object literal is one binding per entry that reads
    state.
*   `SS1012` is checked on every module, static ones included, because
    `SPEC.md` 7.5 does not limit it to live components.
*   A captured chain is written `a?.b ?? null` in the server variant:
    `?.` alone yields `undefined`, which `serialise` refuses, and D47
    promises `null`.
*   `test/sizes.test.ts` finds each chunk through the entry's id map,
    because the entry imports components in id order.
*   The owner decided on 2026-11-22: refusal 9 has its own text ("names
    that start with `$` are reserved for the compiler in a module with a
    live component"); a destructuring pattern on `$state` is `SS1100`;
    `SS1104` also covers a statement that reads a derived constant; JSX in
    a module-scope declaration that client code reads is left to M3 and
    fails the client build with esbuild's own error until then. `SPEC.md`
    8.2, 8.3, 20, 26 and 28.2 record them.

**Task 6. Breadth.**

*   Source: derived constants (functions, inlining, D52), the text wrapper,
    direct listeners (non-bubbling events, the `Capture` suffix,
    `stopPropagation`, nesting, named handlers), several masks.
*   Tests: `fixtures/derived/`, `fixtures/text-binding/`,
    `fixtures/delegation/`; the remaining cases of "Named refusals", so the
    count reads 38 of 38; the allowed-position cases; the collision test.
*   Diagnostics: `SS1002`, `SS1030`, `SS1031`, `SS1132`, `SS1134`,
    `SS1201`, `SS2020`.

**Task 7. `stato check`.** `cli/commands/check.ts`, `cli/main.ts`, the
`check` cases of `test/build.test.ts`, and `test/config.test.ts:254-258`,
which today expects "stato check arrives in M1."

**Task 8. Bench and documents.** `scripts/gen-bench-site.ts`; the bench
build time, recorded in this file; `Architecture.md` through
`/keep-architecture-updated`; `README.md`; `docs/code-notes.md`, "Analyse"
and "Emit"; `docs/reference/diagnostics.md` regenerated. The measured sizes
are entered in the table of `SPEC.md` 25.1, and any correction to its other
rows is put to the owner, as that section asks of M1.

**Bench, task 8 (2026-11-23).** One `stato build` of the generated site
(200 components of which 50 are live, 500 pages, 50 chunks): 3.6 s (3583,
3531 and 3578 ms over three runs), on the owner's Windows 11 desktop (the
machine of the M0 figure, 3.5 s), Node 24.22.2. The target of `SPEC.md`
25.3 is under 20 s. Not the laptop the gate row names.

**Also found in tasks 7 and 8.**

*   `stato check` on the reference site printed TS2882 for
    `import "./site.css"`, because the package's types declared no CSS or
    asset module. `src/types/imports.d.ts` now declares `*.css` and one
    module per asset extension of `SPEC.md` 15.2, and the 1.0 design lists
    the file. This adds ambient declarations to the public types, which
    "Release and rollback" above said M1 would not change.
*   `docs/reference/diagnostics.md` is not regenerated: its generator,
    `scripts/gen-diagnostics-doc.ts`, is an M8 file and does not exist yet.
*   The binding statement of an `aria-*` name with no reflecting property
    follows `SPEC.md` 7.3 (owner, 2026-11-23); see "Binding statements".
*   `SS2020` names the value's path and shows the chain in its code frame,
    not in the message: `$c` and `$v` receive values and offsets, not
    source text.

**Review round (2026-11-23).** Three read-only reviews of the finished
diff (over-engineering, correctness, security) found 14 correctness
defects, 5 security gaps and about 200 removable lines. Fixed without a
decision: names hidden by shorthand properties and by `!`, `as` and
`satisfies`; an assigning client function called from a nested callback or
after `await` (refusal 21); `.map()` inside client code wrongly refused;
uses of the event parameter that must make a handler direct; `nested` for
an intersection or type-parameter props type; an inlined derived
expression captured by a loop local; `SS1101` for a derived initialiser
that calls an assigning client function; `SS1102` for a mutating method
below the state name; `SS1132` for `$state(process.env.X)`, for
`process.env["X"]`, shorthand, `{ env } = process` and `process.env` used
whole; `SS1134` for `globalThis.process`; a carriage return in a
single-string `data-v`.

The owner decided on 2026-11-23, recorded in `SPEC.md` 16.4, 21, 26 and
28.2: the ownership test is `closest("[data-c=<id>]") === root`; `srcdoc`
bound to state is refused and `data` on `<object>` is a URL attribute;
the client variant keeps exported module-scope declarations.

After the round the model no longer holds `DerivedConstant.readCount`
(it is `reads.length`), `ClientFunction.assignsMask` and `readsMask`,
`LiveComponent.exportName` or `ClientBuild.sizes`, which nothing read, and
it gained `clientExports` for a partly kept `export { … }` list; the type
listings above show the first draft. `urlAttributes` is read through
`isUrlAttribute(name, tag)`. The work added `fixtures/exports/` (14 feature
folders in all) and `test/browser/ownership.spec.ts`, both listed in the
1.0 design. With the same-component ownership test the `Tabs` variant with
the filter on is 428 bytes (was 423); the reference-site `Tabs` stays at
356. An exported declaration only the build can run, or one that holds
JSX, is left out of the client variant with no diagnostic, so a client
import of it fails the build with esbuild's "No matching export".

**Final review (2026-11-23).** One `reviewer` pass over the whole diff
reproduced ten more defects, all fixed: a text wrapper inside a loop had
no `data-i` or `data-v`; an asset imported only by client code was never
written; `$state` outside a component function (`SS1100`) and an `on*`
handler outside one (a named refusal) compiled silently; `process` was not
`SS1134` without `@types/node`; a client function named as a value in
server code (refusal 22); style entries captured though no statement read
them; `SS1201` from a static component; a delegated handler under the
ownership filter missed a click that bubbled out of a nested instance (the
lookup now walks `composedPath()`); the marker invariant required the
nearest `[data-c]`. With that lookup the `Tabs` variant with the filter on
is 449 bytes, one under the ceiling that applies to the reference-site
`Tabs` (356, filter off). The owner decided: an exported declaration is
kept only when inert, and a stylesheet reached only through client code is
still recorded and linked. `SPEC.md` 17.1 now states D53.

Known limits of M1, left as they are: a component function declared
inside a live component is not checked for state reads; the text wrapper
is written inside `textarea`, `option`, `select`, `title` and SVG text,
where a `<span>` cannot exist; a live component whose root is an SVG child
element such as `<g>` gets HTML property statements. Each compiles with no
error and misbehaves in the browser. A general attribute or style
statement pastes the author's expression two to four times, and a
destructured derived constant emits one function per name.

## Gate

*   **Compilation/Build**: `npm run build`.
*   **Unit Tests**: `npm test`, which now includes `test/analyse.test.ts`
    and `test/sizes.test.ts`.
*   **Static Analysis & Linting**: `npm run check` and `npm run lint`, with
    no new rule. `src/compiler/analyse/` and both emitters import no
    `typescript` path; the existing Biome rule enforces that.
*   **Test Coverage Requirement**: Coverage is by count, as the house rules
    set it: 19 codes each with a trigger and a near miss; 8 new feature
    folders each with one input and three expected files; 38 named-refusal
    cases; 4 size checks; one parity case per row of "Binding statements".
*   **E2E/Integration**: `npm run test:browser`: the reference site on
    `python3 -m http.server` and on `busybox httpd`, in Chromium, Firefox
    and WebKit, with and without script; the parity test in the same three
    browsers; the 404 case on `stato preview --level 2`.

The gate:

| Check | Expected | Observed |
| ----- | -------- | -------- |
| `npm run verify` on CI, Node 22.18.0 and Node 24 | passes | passed on both, run 45163774030 of pull request 4: 582 unit tests, 138 browser tests, none skipped |
| `Counter` on the reference site, entry file plus static imports | at most 300 bytes | 260 bytes |
| `Tabs` on the reference site, entry file plus static imports | at most 450 bytes | 356 bytes |
| Page entry, one eager component | at most 200 bytes | 181 bytes |
| `about.html` on the reference site | holds no `<script>` | none |
| Browser tests for `Counter` and `Tabs`, script on, both reference hosts, three browsers | pass, none skipped | passed on CI, on `python3 -m http.server` and `busybox httpd`, none skipped |
| The same page, script off | initial state shown, no `data-enhanced` | passed on CI |
| Parity test, every row of "Binding statements" | passes in three browsers | passed on CI in three browsers (`test/browser/bindings.spec.ts`) |
| Diagnostics with a trigger and a near miss | 19 of 19 | 19 of 19 |
| Feature fixtures | 14 of 14 (5 from M0, 8 planned, and `exports` from the review round) | 14 of 14 |
| Named-refusal cases | 38 of 38 | 38 of 38 |
| Two builds of the reference site | byte-identical | byte-identical (`test/invariants.test.ts`) |
| Outcome of the 1.0 design's risk row after tasks 3 and 5: continue, ceiling raised by the owner, or redesign | written in this file with the measured sizes | continue, at both points; see the two "Outcome" blocks under "Tasks" |
| Full build of the bench site with 50 live components, on the owner's laptop | time written in this file; the target of `SPEC.md` 25.3 is under 20 s. A recorded figure, not a CI test | 3.6 s, on the owner's Windows 11 desktop, not the laptop; to be repeated there |

## Walked

Filled when every check of the gate table has been run and its result recorded. After that this file is not edited.

| Date | Commit | Walked by | Notes |
| ---- | ------ | --------- | ----- |
| 2026-11-23 | `d797475` | Claude Code, in the owner's session, for the owner to confirm at merge | CI green on Node 22.18.0 and Node 24. The bench figure is from the desktop of the M0 figure, not the laptop the row names. `docs/reference/diagnostics.md` is not regenerated: its generator is an M8 file. The known limits are listed above "Gate" |

## Additional Resources

*   [`SPEC.md`](../../SPEC.md), sections 4, 7, 8.1 to 8.6, 8.8, 8.11, 9, 10.2,
    11.3, 16, 17.1 to 17.3, 20, 23.2, 25.1 and 26.
*   [`docs/designs/statosphere-1.0.md`](../designs/statosphere-1.0.md):
    "The compiler", "The esbuild plugin and the three graphs", the target
    file tables and the risk table.
*   [`docs/milestones/m0-static-build.md`](m0-static-build.md)
    and [`docs/code-notes.md`](../code-notes.md), for what exists.
*   [`.claude/CLAUDE.md`](../../.claude/CLAUDE.md), the house rules, and
    `.claude/skills/`, which holds the `/add-diagnostic`, `/add-invariant`
    and `/keep-architecture-updated` procedures the tasks name.
*   `node_modules/typescript/dist/api/sync/api.d.ts` of `7.1.0-beta`, for
    the calls under "Measurements".

## Future Improvements

*   **A cached derived constant** when one is expensive and has many readers
    (Alternative D).
*   **Facts read across modules**, when M3 and M6 need to know whether an
    imported component is live. Reach analysis across modules (D43) needs
    the same facts.
*   **The general forms** of D13, D17, D18, D49 and D52, when the owner
    assigns them a milestone.
*   **Shorter lookups.** A shared `querySelector` helper inside a chunk with
    three or more lookups, added only if a ceiling needs it.
