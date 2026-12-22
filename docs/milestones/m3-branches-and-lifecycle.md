# Milestone M3: branches, lifecycle, load strategies and behaviours

- **Written against:** `659f84b` on `master`
- **Approved by the owner:** 2026-12-22, in advance and unread, in the question round before work started: "Approve in advance, as M2". The rows of "Decisions" not marked **(owner)** are therefore proposals until the owner merges the pull request.
- **Readiness review:** see "Review" at the end of this file.

A milestone file never introduces a decision. The questions M3 met are the rows of "Decisions"; each is recorded in `SPEC.md` (section 28.2 and the section it changes) or in the 1.0 design, in the first commit of the branch.

"`SPEC.md` 8.7" is a section of [`SPEC.md`](../../SPEC.md). "The design" is [`docs/designs/statosphere-1.0.md`](../designs/statosphere-1.0.md).

## Objective

M3 delivers the rest of a self-contained interactive component. Its row in `SPEC.md` 26 is: "Conditional branches, `$ref`, `$effect`, `$client`, the run and flush rules (8.11), event rules (section 9), load strategies, behaviours, `stato explain`", with the exit test "`AmbientVideo`, `Signup` and one ported hand-written behaviour work with every strategy". In the design it builds branches, refs, effects, `$client`, load strategies, behaviours and `stato explain`. After M3 the package is, in the words of `SPEC.md` 26, the first version worth showing.

## Scope

**In:**

- Conditional branches on state: `{cond && <X />}` and `{cond ? <A /> : <B />}` (8.7), with `SS1120` and `SS1320` at build render.
- `$ref` and `$ref.all` with `SS1110`, `SS1111` and `SS1112` (8.5).
- `$effect`: dependencies, order, cleanup, further passes, and `SS4002` in dev (8.10, 18.4).
- `$client`: order, `async`, cleanup in dev only (10.1), and the attach order of 10.2.
- The runs of 8.11 that M1 left: a `$client` body, a callback created in client code, each `await` and the end of an `async` function, a run that throws, nested runs, and a flush that never re-enters itself.
- The `Object.is` check of 8.2, which only an effect can observe.
- The event rules of 9.2 that M1 left: events that already fired, and passive listeners.
- Load strategies: the `load` attribute, `data-l`, the `load` config option, the lazy page entry, and `SS1210` (10.3, 17.3, 5.3).
- Behaviours: `.client.ts` files, `use`, `.with(props)`, and `SS1410` (14).
- `stato explain <name>` (5.4).
- The facts record across modules (design, "The compiler"), which `SS1210` is the first rule to read.
- JSX in a module-scope declaration that client code reads (`SPEC.md` 26, last row of the M1 table).
- A tag held in a variable: `const Heading = isH1 ? "h1" : "h2"` and then `<Heading>` (7.1), with `SS1013`. It is here, and not in a later milestone, because M3 fixes what `load`, `use`, `ref` and a branch do on each kind of tag.
- The reference components `AmbientVideo`, `Signup` and the carousel behaviour on `examples/site`, with their byte ceilings measured (25.1).
- The dev server for all of the above: cleanups on dispose, lazy strategies in the dev entry, parity.

**Out:**

- **A live component or a behaviour inside a branch.** Not planned (`SPEC.md` 28.1, question 10); it stays `SS1320`.
- **Replay of the event that triggered `load="interact"`.** Not planned (28.1, question 3).
- **Control bindings, projections, data islands, capture narrowing.** M4.
- **Client lists, branches in rows, `safeUrl` in the browser, `$resource`.** M5.
- **Live props, contexts, stores.** M6. `SS2030` (a lazy context provider) arrives with them.
- **`entry: "file"`, the policy tag and its script hashes, budgets.** M7.
- **The forms listed under "Refused in M3"** below, which no milestone is assigned yet.

## Open questions this milestone meets

- **Question 3 of 28.1, replay for `load="interact"`.** Not built; the triggering event is not replayed, as 10.3 says.
- **Question 10 of 28.1, live components in branches.** Not built; `SS1320` reports it.
- **Question 1 of 28.1, the text wrapper.** Not needed here: a text binding inside a branch uses the wrapper of 8.6 unchanged.
- The others concern later milestones.

## Decisions

Kind **B**: behaviour, recorded in `SPEC.md`. Kind **S**: structure, recorded in the design. Rows marked **(owner)** were answered by the owner in the question round before work started; the others are proposals until the owner merges the pull request, as in M2.

### Reactivity

| # | Kind | Decision | Other option, and why it was not chosen |
| - | ---- | -------- | --------------------------------------- |
| F1 | B | A component is also live when its body calls `$effect` or `$client`. `$ref` alone does not make it live, and a ref nothing in client code reads compiles to nothing | Live for any rune: a component with only a ref has no client code to run |
| F2 | B | `$effect(fn)` and `$client(fn)` are expression statements at the top level of a component body, and `fn` is an inline arrow function or function expression. The function of `$effect` is not `async` and not a generator. Any other form is refused by position | Accept a client function's name: dependencies are read lexically (8.10), and a name would hide them behind one more step for no gain |
| F3 | B | `$ref()` and `$ref.all()` are the whole initialiser of a `const` at the top level of a component body. `ref={name}` goes on a host element, the root included, and its value is the name of a ref of the same component. A `$ref` placed on two elements is `SS1110`, like one in a loop, since both name more than one element. A `$ref` whose element the build did not render (under a build-time condition, in a component's children that were not rendered, in a branch position that has no copy) is `null` in the browser; its type stays `T`. `$ref.all` on an element inside a branch is refused by position | Give the second placement its own refusal: the fix is the same as in a loop, `$ref.all`. Type a ref `T \| null`: every read in the common case would need a check for a case the author can see in their own JSX |
| F4 | B | A ref read anywhere the build evaluates is `SS1111`: a top-level statement, a binding expression, the initialiser of a derived constant, a server-only function | Allow it in a binding: a binding also runs at build time, where the ref has no element |
| F5 | B | **(owner: the rules win over the ceiling)** The `Object.is` check of 8.2 is emitted for an assignment to a state variable that some effect reads, directly or through derived constants and client functions: `Object.is(x, <assignment>) \|\| ($dirty \|= bit)` for `=`, the compound operators and the prefix forms, with the old value kept in a temporary for a postfix form whose value is used. A destructuring assignment and the head of a `for…of` or `for…in` always set the bit. The chunk drawn in 10.5 is redrawn from the emitted output, and a ceiling of 25.1 the reference components then miss is recorded with its measured figure and proposed for correction in the pull request | Follow the drawing of 10.5, which has no check: 8.2 states the rule, and without it an effect that assigns a state it reads never settles |
| F6 | B | A nested function in client code that can assign state flushes each time it returns, a synchronous callback such as one given to `forEach` included, as "runs nest" in 8.11 says. A generator function or a `for await` loop that can assign state is refused by position | Flush only at the outermost run: 8.11 says a run started inside another flushes when it returns |
| F7 | B | In client code a client function may be named as a value (`addEventListener("resize", measure)`). When it can assign state, the value is one wrapper per function that calls it and flushes, the same object at every use, so `removeEventListener` finds it. A client function named as a value in code the build evaluates stays refused by position | Wrap at each use: removing a listener would never match |
| F8 | B | An `async` function in client code that can assign state flushes before each `await` and when it settles, whether it returns or throws | none; 8.11 says so. Recorded because the M1 refusal "state assigned after an `await`" goes |
| F9 | B | In dev the hundredth consecutive pass of one flush reports `SS4002` and ends that flush | Go on, as production does: the tab would hang before the warning could be read |
| F10 | B | An effect's cleanup and the cleanup a `$client` body returns run in dev when the instance is replaced. A build keeps an effect's cleanup, which also runs before each run of that effect, and removes the trailing `return` of a function literal from a `$client` body (10.1). An `async` `$client` body has no cleanup: what its promise resolves to is ignored, in dev too | Await the promise in dev: the instance may be replaced before it settles, and the cleanup would then run against a newer instance |
| F11 | B | For an event that already fired (9.2) the handler is called once at attach, right after its listener is registered, with a new `Event` of that type whose `target` and `currentTarget` are the element. The listener stays registered | Dispatch a real event: listeners the author added by hand would run a second time |
| F12 | B | A listener for `scroll`, `wheel`, `touchstart` or `touchmove` is passive unless its handler, or the client function it names, calls `preventDefault` on the event or passes the event elsewhere. A delegated listener is passive only when every handler in it is | none; recorded for the named and the delegated case, which 9.2 does not spell out |
| F13 | B | Client code that reads a module-scope declaration holding JSX is `SS1134`: the value is one only the build can compute | Compile the JSX for the browser: it would need HTML from a string, which 21 forbids |
| F14 | B | At attach, runs that happen before step 7 of 10.2 (the synchronous part of a `$client` body, a handler called for an event that already fired) flush bindings as any run does, and effects first run at step 7, once each | Let those flushes run effects: an effect would run before "effects first run" and then again |

| F15 | B | An effect or a cleanup that throws ends that flush: the effects after it in the pass do not run, their bits are not set again, and the error propagates as in plain code. The next flush is not turned away, and handles the bits that were set before the throw | Run the remaining effects in a `try`: every flush would pay for it |
| F16 | B | In dev a lazy root is imported and attached on its trigger, as in a build. The dev client leaves a root that has not attached yet alone when it applies an edit, unless the root's own server HTML changed, in which case it is replaced like any markup | Import every chunk at once in dev: the strategies could not be tried out, and parity would not hold |

### Branches

| # | Kind | Decision | Other option, and why it was not chosen |
| - | ---- | -------- | --------------------------------------- |
| G1 | B | **(owner: chains are built)** The branch forms are `cond && <X />` and `cond ? <A /> : <B />`, where a side of the second may be `null`, `undefined` or `false`, or another conditional of the same form (`loading ? <A /> : error ? <B /> : <C />`, in either side, to any depth). The two forms mix into one chain, as in `a && (b ? <A /> : <B />)`, and a branch may be the whole body of a `.map()` callback. A fragment as a side is refused. Each `cond` holds no JSX. A side is a JSX element; whether it is one host element is `SS1120`'s question at render. In a chain one side at most is in the document, and the conditions are evaluated in order, each only when those before it chose its side | Any expression that holds JSX: the compiler would have to find the conditions inside arbitrary code |
| G2 | B | **(owner: all three positions are built)** A branch may sit anywhere a marked element may: reached through host elements only, inside a `.map()` callback, among the children of a component, under a build-time condition, and inside another branch. Where 8.8 says "zero or several", the instance owns one copy of the branch per place the build rendered it; each copy has its own element, its own placeholder and moves on its own, and a condition in a loop reads that copy's index and captures. A copy the build rendered inside another component's inactive branch is `SS1320` (8.7). A branch is refused by position only inside `<svg>` or `<math>`, where the parser does not make a `<template>` element | none of the three is refused any more |
| G3 | B | The branch element is a marked element like any other: it carries `data-r`, with `data-i` and `data-v` in a loop, in the document and inside its template alike. The `<template>` carries the same marker as `data-t`. A placeholder the chunk creates is a bare `<template>`. The HTML drawn in 8.7 gains the `data-r` | No marker inside the template, as 8.7 draws it: a delegated handler on the branch element matches by marker and would never fire once the branch moved in |
| G4 | B | The compiler emits only one case when the condition is constant at build time: an expression of state variables with literal initialisers, literals, `!`, `&&`, `\|\|`, `??` and the comparison operators. Any other condition gets the general form of 8.7, which looks in the document first | Always the general form: `Signup` would pay for a case that cannot happen |
| G5 | B | Both sides of a branch are rendered at build time, the inactive one into its template with bindings left out, so `SS1120` and `SS1320` are found whichever is active. `SS1320` is a `data-c` in the branch's HTML, or a `data-r` or `data-t` of another component | none; recorded because it fixes what "contains" means in 8.7 |
| G6 | B | When a branch moves in, every binding inside it runs, whatever the dirty bits say, since they were skipped while it was out | none; follows from 8.7 |

### Load strategies and behaviours

| # | Kind | Decision | Other option, and why it was not chosen |
| - | ---- | -------- | --------------------------------------- |
| H1 | B | `data-l` holds `visible`, `idle`, `interact`, or `media:` followed by the query. The page entry reads the query from the attribute | The query in the entry, keyed by root: the entry would grow with every usage |
| H2 | B | A `load` value that is none of 10.3's is a build error at render that names the usage. It has no `SS` code, as TypeScript reports it first under `stato check` | A new code: adding one is an owner decision, and the type already refuses it |
| H3 | B | `load` on a component tag needs the compiler to find the component: a component function declared in the module, or imported from a site module by a named, renamed or default import, through `export … from` and `export *` re-exports. On a static component it is `SS1210`. `load` on a host element without `use` is `SS1210` too. On a tag the compiler cannot follow (a member expression, a local alias such as `const V = Video`, a package component) it is refused by position A component whose only client code is a handler or a binding on a tag held in a variable is live by a type, which another module cannot read from its syntax; `load` on such a component is refused by position too. The root's attributes are written `data-c`, `data-p`, `data-l` | Decide at render: a static component has no root to carry `data-l`, and the error would come without a place in the source |
| H4 | B | A component used with two strategies on one page, one of them eager, is imported statically once; its lazy roots still wait for their trigger | Attach them at once: `load` is per usage (10.3) |
| H5 | B | The config option `load` is `{ visibleMargin, idleTimeout }`: a margin in the syntax of `IntersectionObserver`'s `rootMargin`, and a whole number of milliseconds of at least 0 | none; 5.3 names the two keys and M3 fixes their types |
| H6 | B | A behaviour's id is the id of 16.5 with the export name `default`; its dev id starts with the file's base name up to the first dot (`carousel_abcd`). Its `data-p` holds the JSON of the props given to `.with`, checked at render like a capture (`SS2020`), and is left out without `.with`. Its entry in the client graph calls the default export with the root and the parsed props. A named import from a `.client.ts` file in server code fails the server build with esbuild's own "No matching export", since only the default export is a reference. The stylesheets a behaviour imports are linked on the pages that render it, as for client-only imports (15.1) | Props as a one-entry array, like captures: a behaviour has one props value and 14 says it "is written to `data-p`" |
| H7 | B | **(owner)** `carousel.with(props)` type-checks through a `with` method that the package's global types add to function types, checked against the behaviour's second parameter. `use` accepts a behaviour function or the result of `with` | A `defineBehaviour` helper around the default export: 14 shows a plain function |
| H8 | B | `use` on a component tag, and a `use` value that is not a behaviour reference at render, are errors: the first refused by position, the second a build error at render | none |
| H9 | B | `stato explain <name>` takes a component's name, or `<file>#<name>` when two components share it, and `--config`. A behaviour is not a component and is not explained. It prints, without rendering, these parts in this order, each under a line `== <title> ==`: `component` (file, name, id, `live` or `static`), `markers` (one line per marker: its number, the tag, and `binding`, `handler`, `ref`, `branch` for what uses it), `captures` (one line per capture: slot, scope, the expression as written), `server` (the server module as a build emits it, before esbuild) and `client` (the client module, for a live component). An unknown or ambiguous name is an error that lists the candidates as `<file>#<name>` | Print built chunks: minified code does not answer "what ships?" for a reader |

### Tags held in a variable

Until M3 the server module called every tag that does not start with a lower-case letter as a component, so `<Heading>` with `Heading` holding `"h1"` failed at render with "Heading is not a function", while the types accepted it: `JSX.ElementType` admits an element name.

| # | Kind | Decision | Other option, and why it was not chosen |
| - | ---- | -------- | --------------------------------------- |
| T1 | B | **(owner, 2026-12-22)** A JSX tag may be a name whose value is a host element's name. With `const Heading = isH1 ? "h1" : "h2"`, `<Heading>` is written as that element, with its attributes and children | Refuse it: the types already accept it, and a heading level or a list kind chosen by a prop is ordinary in a static site |
| T2 | B | The rule is decided by type. A tag that is a name or a property access, and not a lower-case name, is a host element when every member of its static type is a string literal, and a component when no member is. Where the name is declared does not matter: a `const`, a prop, an import A tag whose type is a type parameter is judged by its constraint, so a generic component tag stays a component; a type parameter that is one member of a union is not followed | Follow the declaration to a literal initialiser: `as` passed as a prop, the common case, would be out of reach |
| T3 | B | Such a tag is a host element for every rule: it may be the root of a live component, carry handlers, bindings, `ref` and `use`, be a branch, and it gets `SS1010`. `load` on it without `use` is `SS1210` | A narrower kind of element with no handlers or bindings: the browser finds elements by marker, never by name, so nothing in the chunk depends on it |
| T4 | B | A rule that reads the element's name must give one answer for every member of the type: void elements (`SS1011` and the closing tag), `<style>` and `<script>` children, URL attributes (`data` on `<object>`, `src` on a media element), the elements where a text wrapper or a branch is refused, the already-fired and passive event rules, and `<html>`, `<head>` and `<body>` in the root layout. Members that disagree are `SS1013` | Emit each rule per member behind a test of the value: more server code for a case with no known use |
| T5 | B | The tag's value is a build-time value. A tag that reads state or a derived constant is refused by the rules that exist (`SS1104` when the tag is itself state or derived, `SS1105` for a plain declaration that reads one, and the positions of `SPEC.md` 26), since the browser cannot rename an element | none |
| T6 | B | New code `SS1013`: a tag held in a variable whose type is not a union of host element names. It covers `string`, `any`, `unknown`, an error type, a type that mixes names and components, and the members of T4. **Needs the owner's yes**, as every new code does | A plain error with no code: the rule is permanent, not a refusal before a milestone, and house rule 0.6 gives a rule that reads a type its own code |
| T7 | B | At render the value is checked against the members of the type. Any other value is a build error that names the usage, with no `SS` code: it takes a cast to get there, and the name would otherwise reach the page unescaped | Trust the type: a cast would write HTML from a string (21) |

### Structure

| # | Kind | Decision | Other option, and why it was not chosen |
| - | ---- | -------- | --------------------------------------- |
| S1 | S | `load` reaches a live component as a hidden third parameter of the component function, after the render context, and `$c` writes it as `data-l` | A field of the render context: a child rendered before its parent's root would read its parent's strategy |
| S2 | S | A branch is rendered by `$b` in `src/render/branch.ts`, which receives both renderings as functions of a branch context, wraps the inactive one in its template, marks a component branch's element, and reports `SS1120` and `SS1320`. It scans tags with a small scanner in `src/render/scan.ts`; no HTML parser | The checks in `context.ts`, as the design's table says: the scanner and the wrapping would make it the largest render file. The table is corrected |
| S3 | S | `src/compiler/analyse/facts.ts` is built in M3. A module's facts are read from its syntax tree alone; the plugin gives analyse a function from an import specifier to that module's facts | Read the other module's model: a model needs types, and two modules that import each other would wait for one another |
| S4 | S | A `.client.ts` import in the server graph loads a stub whose default export is the behaviour reference. `src/render/behaviour.ts` holds the reference type and `$use`, which writes the root's attributes | Load the real file: its code must never run at build time (14) |
| S6 | S | `src/compiler/analyse/tags.ts` adds each tag that is not a lower-case name to the module's one batched type request and records, per tag, the member names or that it is a component. It detects `SS1013`. The stages and both emitters ask the model whether a tag is a host element; the test by spelling in `ts/nodes.ts` stays for lower-case names only. Emit-server writes the name through the render helper `$n(value, members, $ctx, $file, position)` in `src/render/html.ts`, which makes the check of T7 | A type request in emit-server: only analyse asks for types, in one request per module |
| S5 | S | New files the design does not list: `src/compiler/analyse/tags.ts`, `src/compiler/diagnostics/ss1013.ts`, `src/render/branch.ts`, `src/render/scan.ts`, `src/render/behaviour.ts`, `src/compiler/analyse/runs.ts` (the runs of 8.11: nested functions, awaits, wrappers), `test/explain.test.ts`, `test/browser/media.spec.ts`, `test/browser/entry.spec.ts`, `test/browser/reactivity.spec.ts`, `examples/site/src/components/clip.webm` | none |

### Refused in M3

These are refused with a plain error by position, ending "no milestone builds it yet", and join the "not assigned" row of the table in `SPEC.md` 26:

- A JSX expression that reads state and holds JSX in a form other than G1: `||`, `??`, an array, a `.map()` call whose source reads state (M4), a side that is not a JSX element.
- A branch inside `<svg>` or `<math>`.
- `$effect` or `$client` outside the form of F2; an `async` or generator function given to `$effect`.
- `$ref` or `$ref.all` outside the form of F3; `ref` on a component or with a value that is not a ref; `$ref.all` on an element inside a branch.
- A generator function or a `for await` loop in client code that can assign state.
- State assigned in a class field initialiser in client code.
- A `ref` that client code reads, on JSX outside the `return` of a live component.
- A client function named as a value in code the build evaluates.
- `load` on a tag the compiler cannot follow, or on a component that is live only through a tag held in a variable; `use` on a component tag.

## Design

### The model

`src/compiler/analyse/model.ts` gains, per component: refs (name, kind, the elements they sit on, their reads), effects (function range, dependency mask, the bits it can assign, whether it returns a cleanup, whether it holds a call), `$client` bodies (function range, `async`, the trailing cleanup `return`), branches (condition range, marker, the enclosing branch, mask, the case known at build, the component tag if any), runs (each nested function or `async` function that must flush, with its `await` positions and whether statements can follow its first assignment), per client function whether it needs a wrapper and where it is named as a value, per handler `passive` and the already-fired test, and per binding and marked element the branch it sits in. Per module it gains the behaviour uses and `load` uses that emit-server writes, and for each tag held in a variable its member names (S6). The model lands before the emitters that read it.

### The attach function

The order is that of 10.2: captures, state, the dirty variable, derived constants, client functions and their wrappers, lookups (refs are lookups), branch state, the flush function, listeners with their already-fired calls, `$client` bodies, then each effect once.

### The flush

```js
const $flush = () => {
  if ($busy) return;                 // with the loop, only when an effect holds a call or can assign state
  $busy = 1;
  try {
    do {
      const $mask = $dirty; $dirty = 0;
      // bindings in document order; a branch first moves, then runs its bindings while it is in
      // effects in source order, each under its mask, once step 7 of attach has run
    } while ($dirty);
  } finally { $busy = 0; }
};
```

The guard and the loop always come together: a run that the guard turns away has set its bits, and the loop of the flush in progress is what handles them (8.11). A component with one group and no effect keeps the M1 form with no dirty variable. A component with an effect always has one, because an effect runs only when state it reads changed; `SPEC.md` 16.2, step 6, is corrected to say so.

A run is wrapped in `try … finally` only when something can be evaluated after its first state assignment; otherwise a throw happens before anything was assigned and there is nothing to flush. The expected `client.ts` of an M1 fixture therefore changes only where a handler goes on after an assignment (`fixtures/delegation`, `fixtures/derived`); `counter`, `tabs` and the others stay byte for byte, and each changed line is read in the diff.

A handler for an event that already fired is written as a named function, so attach can call it; `target` and `currentTarget` are set with `Object.defineProperty`, because both are read-only on an `Event`.

### A branch in the chunk

A branch position reached through host elements only has one copy, and keeps the lean form of 8.7. When its case is not known at build:

```js
let $b1 = $root.querySelector("[data-r=g1]"), $on1 = !!$b1;
const $t1 = $b1 ? document.createElement("template") : $root.querySelector("[data-t=g1]");
$b1 ||= $t1.content.firstElementChild;
```

and in the flush, under the condition's mask:

```js
if (!!(cond) !== $on1) ($on1 = !$on1) ? $t1.replaceWith($b1) : $b1.replaceWith($t1);
if ($on1) { /* its bindings, all of them when it has just moved in */ }
```

A chain computes the index of the side to show once, in the order of its conditions, and each side compares it with its own index. A position with zero or several copies (G2) keeps one record per copy, found at attach with one `querySelectorAll` for `[data-r=g1],[data-t=g1]` in document order; the sides of one chain pair up by position in those lists. The flush runs the condition, the move and the bindings once per copy, with that copy's loop index and captures read from its element.

A marked element inside a branch is looked up from the branch element, in or out of the document, and a nested branch's copies from its enclosing copy's element. In dev, `$same` (`SS4001`) checks a binding inside a branch only while that copy is in the document.

### Facts and the cache

Analyse is synchronous and the plugin's resolver is not, so the plugin resolves a module's imports, reads the facts of each from its syntax tree and hands analyse a map from specifier to facts. A module with a `load` attribute on a component reads facts, so the model cache treats it as it treats a live module: it is dropped when any module below it changes.

### Usage and the registry

`Usage.components` holds one entry per pair of id and strategy a page rendered. A behaviour has an entry in the server graph's registry, so the five-letter rule of 16.5 covers it. `pageChunks` in `src/build/index.ts` preloads, and counts as eager script, only the chunks an eager root loads.

### The page entry with lazy strategies

The entry keeps the M1 form when every component of the page is eager. Otherwise it holds the attach helper of 17.3 (`A` as built), the static imports of the eager components, one shared `import()` over a table of the lazy chunks' URLs (as built: one dynamic import per lazy component measured 1193 bytes for five), and one block per strategy present, in the order visible, idle, interact, media. The margin and the timeout come from the config. The dev entry imports the eager chunks and gives the dev client the URL of each lazy one, and the client applies the same strategies (F16). The dev client's `restoreStale`, `attachAll` and `dispose` are changed for roots that have not attached and for a behaviour that returns no cleanup.

## Target files

The rows marked M3 in the design, the M1 and M2 files those rows extend (`analyse/index.ts`, `classify.ts`, `events.ts`, `captures.ts`, `markers.ts`, `flush.ts`, `components.ts`, `model.ts`, `cache.ts`, `emit-server/index.ts`, `jsx.ts`, `markers.ts`, `emit-client/*`, `plugin.ts`, `html-tables.ts`, `ts/nodes.ts`, `render/html.ts`, `render/context.ts`, `serialize.ts`, `index.ts`, `build/entry.ts`, `client-graph.ts`, `server-graph.ts`, `protocol.ts`, `finalise.ts`, `report.ts`, `config/validate.ts`, `cli/main.ts`, `args.ts`, `dev/page.ts`, `dev/browser/client.ts`, `checks.ts`, `types/runes.d.ts`, `scripts/gen-jsx-types.ts` with its exception table, and the tests of each), `src/build/index.ts`, `test/helpers/emit.ts`, and the files of S5.

## Diagnostics and fixtures

| Code or fixture folder | SPEC section | Notes |
| ---------------------- | ------------ | ----- |
| `SS1013` | 7.1 | Trigger: a tag whose type is `string`. Near miss: the same tag typed `"h1" \| "h2"`. Further triggers in `test/diagnostics.test.ts`: `any`, a name mixed with a component, `"div" \| "br"` |
| `SS1110` | 8.5 | Trigger: `$ref` on an element in a `.map()`. Near miss: `$ref.all` there |
| `SS1111` | 8.5 | Trigger: a ref read in a binding. Near miss: the same read in a handler |
| `SS1112` | 8.5 | Trigger: a ref on no element. Near miss: the ref on the root |
| `SS1120` | 8.7 | Project shape, found at render. Trigger: a branch that is a component returning two elements. Near miss: one element |
| `SS1320` | 8.7 | Project shape. Trigger: a live component inside a branch. Near miss: the same component under a `hidden` binding |
| `SS1210` | 10.3 | Trigger: `load` on a static component. Near miss: `load` on a live one |
| `SS1410` | 14 | Trigger: `use` on a live component's root. Near miss: `use` on an element inside it |
| `SS4002` | 8.10 | Browser shape. Trigger: an effect that always assigns a new value to a state it reads. Near miss: one that settles |
| `fixtures/dynamic-tag` | 7.1 | A tag from a conditional, from a prop with a default, with attributes and children, in a static component and as the root of a live one with a handler and a binding |
| `fixtures/refs` | 8.5 | `$ref`, `$ref.all`, a ref on the root, a ref under a build-time condition |
| `fixtures/effect` | 8.10, 8.11 | Dependencies through a derived constant and a client function, cleanup, an effect that assigns state, a nested callback, an `async` handler, a client function passed by name |
| `fixtures/ambient-video` | 10.5 | The component of 10.5 as written |
| `fixtures/branch-signup` | 8.7 | The component of 8.7 as written |
| `fixtures/branch-nested` | 8.7 | A conditional with two sides, a chain of three, a branch in a branch, a branch whose case is not known at build, a component as a branch, a handler and a ref inside a branch, a branch in a `.map()` whose condition reads the row, a branch among a component's children |
| `fixtures/load-strategies` | 10.3 | One live component used with each strategy, and the same component eager |
| `fixtures/behaviour` | 14 | `use` with and without `.with`, with `load`, inside a static and inside a live component |

`test/helpers/emit.ts` gains the stub for a `.client.ts` import, so `fixtures/behaviour` never runs the behaviour, and a fixture folder may hold an expected `entry.js`, the page entry for what its page rendered. Facts across modules are tested in `test/analyse.test.ts` and `test/build.test.ts`.

`test/browser/reactivity.spec.ts` attaches the expected `client.ts` of `branch-nested`, `effect` and `events` to their `page.html`, as `ownership.spec.ts` does, and drives them: each side of a chain, a row's branch, a moved-out control keeping its value, a run that throws, an `await`, a nested run, a flush that does not re-enter, an already-fired `load`, and the passive flag.

The already-fired and passive rules extend `fixtures/delegation` with a second input, `fixtures/events`, so the M1 expected files stay as they are; the design's list gains that folder.

## Tasks

Each task writes its tests first and ends with `npm run verify` green.

1. **Decisions.** Record every row of "Decisions" in `SPEC.md` (28.2 and the section it changes, the table of 26 included) and in the design (S1 to S6, the "Detected in" table with `SS1013` in `analyse/tags.ts`, the fixture list).
2. **Tags held in a variable.** `analyse/tags.ts` and the model entry; every caller of `isHostTag` reads the model; `$n` in `render/html.ts`; emit-server writes the name through it; `SS1013` (`/add-diagnostic`). Fixture `dynamic-tag`, and a heading on `examples/site` whose level comes from a prop. Tests: `test/analyse.test.ts`, `test/fixtures.test.ts`, `test/diagnostics.test.ts`, `test/render.test.ts`.
3. **Refs, effects, `$client` and runs.** Model additions; `analyse/refs.ts`, `effects.ts`, `runs.ts`; the liveness rule; `emit-client/effects.ts` and the flush of "The flush"; emit-server removes `$effect`, `$client`, `$ref` and `ref`; `SS1110` to `SS1112`, `SS1134` for module-scope JSX; `SS4002` and the cleanups in dev. Fixtures `refs`, `effect`, `ambient-video`. Tests: `test/analyse.test.ts`, `test/fixtures.test.ts`, `test/diagnostics.test.ts`, `test/dev-emit.test.ts`, `test/browser/dev-checks.spec.ts`.
4. **Load strategies, behaviours and facts.** `analyse/load.ts`, `facts.ts`; the third parameter and `data-l`; `$use` and the stub module; behaviour entries in the client graph; the `load` option; the lazy entry; the dev entry; `SS1210`, `SS1410`. Fixtures `load-strategies`, `behaviour`. Tests: `test/analyse.test.ts`, `test/render.test.ts`, `test/build.test.ts`, `test/config.test.ts`, `test/output.test.ts`, `test/dev.test.ts`.
5. **`stato explain`.** `src/cli/commands/explain.ts`. Tests: `test/explain.test.ts`.
6. **Branches.** `analyse/branches.ts`, `emit-server/branches.ts`, `emit-client/branches.ts`, `render/branch.ts`, `render/scan.ts`; `SS1120`, `SS1320`. Fixtures `branch-signup`, `branch-nested`. After task 3, because it extends the flush.
7. **Event rules.** Already-fired calls and passive listeners in `analyse/events.ts`, `emit-client/events.ts` and `html-tables.ts`. Fixture `events`. After task 3.
8. **The reference site and the exit test.** `ambient-video.tsx`, `signup.tsx`, `carousel.client.ts`, `media.tsx` with each of the three under each of the five strategies; `test/browser/media.spec.ts` on both hosts, with and without script; `test/browser/entry.spec.ts` for each strategy's trigger; parity and hot reload for the new page; the ceilings in `test/sizes.test.ts`; the invariants for `data-l` and `data-t` (`/add-invariant`).
9. **Review, gate, documents.** The three lenses and one final review; `Architecture.md`, `docs/code-notes.md`, `README.md`.

Task 1 is done by the main session. Task 2 comes first and alone, because every later task reads whether a tag is a host element. Tasks 3 and 4 then run side by side in their own worktrees; task 3 owns the model additions for refs, effects and runs and the shared refusal tables, and task 4 those for `load` and `use`. Tasks 6 and 7 follow task 3, side by side, and task 5 follows task 6, because what `stato explain` prints includes branches. Task 8 follows all.

## Gate

| Check | Expected | Observed |
| ----- | -------- | -------- |
| `npm run verify` on CI, Node 22.18.0 and Node 24 | passes | Passed on CI (run 51071518563, commit 5666dc0, Node 22.18.0 and 24): `npm test` 992 tests, 989 passed, 3 skipped; `test:browser` 595 passed in Chromium, Firefox and WebKit on all three hosts. Locally, on Node 26.13.1: `npm run build`, `npm run check` and `npm run lint` clean; `npm test` 991 tests, 988 passed, 3 skipped (the two bench tests and one that needs Windows); `test:browser` in Chromium and Firefox 304 passed, 92 skipped because `busybox` is not installed. WebKit and `busybox httpd` were not run |
| `AmbientVideo` with each of the five strategies, three browsers, both hosts | attaches on its trigger, plays in view, pauses on the button | Passed on CI in WebKit and on `busybox httpd` too (run 51071518563). Locally in Chromium and Firefox on `python3 -m http.server`: attached on its trigger and not before, called `play` in view and `pause` out of view, and followed its button, in all five sections. The tests record the calls of `play` and `pause`; they do not decode the clip |
| `Signup` with each of the five strategies | attaches on its trigger; a bad address moves the error in, a good one moves it out, the input keeps its value | Passed on CI in WebKit and on `busybox httpd` too (run 51071518563). Locally in Chromium and Firefox on `python3 -m http.server`: attached on its trigger, the error moved in and out, the input kept its value and its focus, in all five sections |
| The carousel behaviour with each of the five strategies | attaches on its trigger with its props | Passed on CI in WebKit and on `busybox httpd` too (run 51071518563). Locally in Chromium and Firefox on `python3 -m http.server`: attached on its trigger, moved with its buttons and at the interval its props give, in all five sections |
| The same pages without script | readable, no error branch, no script error | Passed on CI in WebKit and on `busybox httpd` too (run 51071518563). Locally in Chromium and Firefox on `python3 -m http.server`: the media page is readable, every video has its poster, no error branch is in the document, no script error was reported, nothing is enhanced, and the form submits to the page it is on |
| `AmbientVideo` chunk (25.1) | at most 400 bytes; first given 350, corrected in 25.1 (F5) | 394 bytes |
| `Signup` chunk (25.1) | at most 450 bytes | 401 bytes |
| A ceiling missed after optimisation | the measured figure, proposed in the pull request (owner, F5) | `AmbientVideo`, 394 bytes against the first 350; every other ceiling is met |
| Page entry, all five strategies in use (25.1) | at most 900 bytes | 833 bytes on the media page, 899 bytes for five different components, one per strategy |
| `Counter`, `Tabs` and the eager entry | 260, 356 and 181 bytes, as in M1 | 260, 356 and 181 bytes |
| Parity test with the media page | same DOM | Passed on CI in WebKit too (run 51071518563). Same DOM locally in Chromium and Firefox, at load and after every interaction |
| Edit to updated browser on `examples/site`, 95th percentile | under 300 ms | markup 31 ms, component 35 ms, stylesheet 27 ms, 20 edits each, in Chromium on the Linux machine of the other local runs (`edit-time` alone, `--no-deps`); CI for its own figure |
| A heading on `examples/site` whose tag is held in a variable | written as `<h1>` or `<h2>` by its prop; the page has no script from it | `<h1>` and `<h2>` on `/about/`, by the `level` prop; the page has no `<script>` |
| Codes with a trigger and a near miss | 9 of 9 | 9 of 9: `SS1013`, `SS1110`, `SS1111`, `SS1112`, `SS1120`, `SS1210`, `SS1320` and `SS1410` under `npm test`; `SS4002` locally in Chromium and Firefox, CI for WebKit |

## Decided while building

Each line is recorded where it says. `SPEC.md` 28.2 lists many of them too.

- A tag whose type is a type parameter is judged by its constraint (`SPEC.md` 7.1).
- A tag that is itself state or a derived constant is `SS1104` (7.1).
- The render helper `$e` writes both tags of an element whose name is a value, and a render error gives its place as `line:column` (the design, on `$n` and `$e`).
- The names in the type of a tag are lower case; one with an upper-case letter is `SS1013` (7.1).
- A `.client.ts` file under `src/pages/` is not a route (6.1).
- The report lists a page's lazy chunks after its eager ones and does not count their bytes (17.7).
- `load={undefined}` is eager (28.2).
- The lengths of `visibleMargin` are in `px` or `%` (5.3).
- A behaviour may be imported with or without the `.ts` ending (14).
- The controls of an `interact` root stay visible before it attaches (22).
- Build-time content in a side that is not shown is evaluated, and its build error names the branch (8.7).
- An `<img>` with no `src` gets `onError`, a queued event can give a second call, and a handler that throws ends the attach (9.2).
- A handler written in place that takes no parameter is called for an event that already fired with no event (9.2).
- The passive option is always written for the four events of 9.2, and an assignment to `returnValue` counts as cancelling (9.2).
- `&&` and the ternary mix into one chain, and a branch may be the whole body of a `.map()` callback (8.7).
- A handler may type its event more narrowly than `Event` (28.2).
- `x = !x` sets its bit with no `Object.is` check (8.2).
- The page entry holds one table of chunk URLs and one `import()` for every lazy root, and selects them by a prefix of `data-l` (the example of 17.3; the reasons are in `docs/code-notes.md`, "Build").
- The ceiling of `AmbientVideo` is 400 bytes, corrected from 350 (25.1).

**Open for the owner:**

- Whether the props given to a behaviour's `.with` should get the `SS1132` check for secrets, as captures do.
- Whether `SS1013` is accepted as a new code (T6).
- Whether a `load` handler inside a side of a branch, such as that of an `<iframe>` a move inserts, needs the re-entry guard. It is not tested.

## Review

A fresh-context readiness review of this file ran on 2026-12-22, before any code. It gave 20 findings, all accepted:

| Finding | Settled by |
| ------- | ---------- |
| The re-entry guard without the loop loses a flush | "The flush": the two always come together |
| `AmbientVideo` cannot meet 350 bytes under the stated rules | Owner: the rules win; F5 |
| A branch element from a template has no marker for delegation | G3 |
| "Byte for byte" against the `try … finally` rule | "The flush": which fixtures change |
| `SS4001` on a binding inside an inactive branch | "A branch in the chunk", last paragraph |
| The model cache and facts; analyse is synchronous | "Facts and the cache" |
| The dev client and lazy roots, behaviours without a cleanup | F16 and "The page entry with lazy strategies" |
| A behaviour's stylesheets are lost behind the stub | H6 |
| The fixture harness cannot hold three fixtures | "Diagnostics and fixtures" |
| `build/index.ts`, the usage record, the registry | "Usage and the registry" |
| How far `load` follows a tag | H3 |
| The `Object.is` form for compound assignments | F5 |
| A ref whose element was not rendered | F3 |
| No test runs the branch and run rules in a browser | `test/browser/reactivity.spec.ts` |
| An effect that throws | F15 |
| Behaviour props, dev id, named imports, `explain` | H6, H9 |
| The cleanup of an `async` `$client` body | F10 |
| The synthetic event | "The flush", last paragraph |
| Task order and who owns the model | The paragraph after "Tasks" |
| `<template>` in other elements; the layout of `explain`; `SPEC.md` 16.2 and 16.3 | A branch cannot be a child of `<textarea>` or `<title>`, whose children are text; H9; task 1 |

To be added: the three lenses and the final review of the diff.

## Walked

| Date | Commit | Walked by | Notes |
| ---- | ------ | --------- | ----- |
| 2026-12-22 | 5666dc0 | The session that built it, from CI run 51071518563 and the local runs named in the Gate table | `npm run verify` green on Node 22.18.0 and Node 24. `AmbientVideo` is held to the corrected 400 bytes, which the owner accepts or rejects at merge with the other proposals of the pull request |
