# Milestone M5: client lists, `reconcile`, branches in rows, `safeUrl` and `$resource`

- **Written against:** `0fd66a6`, the head of pull request 10 (`feat/event-types`), which stands on `e713f56` of `master`
- **Approved by the owner:** 2026-12-23, in advance and unread: "plan out the next milestone and build it in one go, I will not be around to answer any of your questions so pick the best defaults and move on, just keep a note of it in the PR". The owner's message names M4, which was merged and walked on 2026-12-22, so the next milestone is taken to be M5. Every row of "Decisions" is therefore a proposal until the owner merges the pull request.
- **Readiness review:** 2026-12-23, the implementation-readiness reviewer of the EGM review, 25 findings, each resolved in "After the readiness review" and under "Review".

A milestone file never introduces a decision. The questions M5 met are the rows of "Decisions"; each is recorded in `SPEC.md` (section 28.2 and the section it changes) or in the 1.0 design, in the first commits of the branch.

"`SPEC.md` 11.2" is a section of [`SPEC.md`](../../SPEC.md). "The design" is [`docs/designs/statosphere-1.0.md`](../designs/statosphere-1.0.md).

## Objective

M5 lets a component create, remove and reorder rows in the browser from data it holds in state or fetches, and makes fetching safe. Its row in `SPEC.md` 26 is: "Client lists, `reconcile`, branches in rows, `safeUrl`, `$resource`", with the exit test "A product list refetches, reorders with focus kept, and survives hostile API data".

## Scope

**In:**

- Client lists: a `.map()` over state or a resource value, the row template, the fill function and `reconcile` (11.2), with `SS1310`, `SS1311`, `SS1312` and the dev check `SS4005`.
- Branches in rows (8.7, 11.2).
- `safeUrl` in the browser: a URL attribute bound to state, and one filled in a row (21).
- `$resource` (12.4, 12.5), with the dev check `SS4006`.
- The helper modules `src/client/reconcile.ts` and `src/client/safe-url.ts`, reached through `stato:helper/<name>`, with their ceilings measured (25.1).
- The lint rule that keeps `src/client/` free of side effects (24).
- The dev server and `stato explain` for all of the above.
- The product list on `examples/site`, and examples of every feature in the generated bench site.

**Out:**

- **Static components in a client-list row**, which 11.2 inlines. M6, with the work on component boundaries. See L9.
- **A store field as the source of a client list.** M6, with stores.
- **Live props, contexts and stores.** M6.
- **Per-row state** (28.1, item 5). Not built; state on the owner, keyed by row, is the way.

## Open questions this milestone meets

- **28.1, item 5, per-row state in client lists.** Not needed here: the product list keeps `pinned` on the owner, keyed by the row's id.
- **28.1, item 10, live components in conditional branches.** Not needed here: a branch in a row holds host elements only, and a live component in a row is `SS1311`.
- **28.1, item 1, the text wrapper.** Met again: a text binding mixed with other children in a row gets the `<span>` of 8.6, in the template too. Unchanged.

## Decisions

Kind **B**: behaviour, recorded in `SPEC.md`. Kind **S**: structure, recorded in the design.

### Client lists

| # | Kind | Decision | Other option, and why it was not chosen |
| - | ---- | -------- | --------------------------------------- |
| L1 | B | A client list is a `.map()` that is the whole of a `{…}` child and whose receiver starts at a state variable or at the `value` of a resource, through property reads, `.filter()`, `.toSorted()`, `.toReversed()`, `.slice()` and `$derived` constants. The browser evaluates the whole receiver | Only the bare name: a sorted or filtered view of fetched data is the common case, and it costs nothing, since the receiver is plain client code |
| L2 | B | The position rule of a projection holds (11.1): a child of a host element, reached through host elements and branches with one copy. In a loop, in the children of a component, inside `<svg>` or `<math>` and in a branch with several copies it is refused | Allow a list in a loop: each copy would need its own template lookup and its own rows |
| L3 | B | The row template is written inside the list's parent, right after the last row, as `<template data-t="<marker>">`. The rows of a list are the run of elements with `data-k` that ends at its template, so a list may have static siblings on both sides and its parent needs no marker. The example of 11.2 is corrected: it drew the template after the parent, which cannot hold when the parent is the root | The template after the parent: a list with static siblings would need a second anchor, and a root that is the parent would have its template outside the root |
| L4 | B | In a row, every `{…}` child and every attribute whose value is not a literal is evaluated in the browser by the fill function, whether or not it reads state. Literal text and literal attributes are the skeleton. A value of the instance that the row reads is a capture (8.8) | Keep expressions that read neither the item nor state in the skeleton: 11.2 says everything in the row compiles for the browser, and one rule is simpler than two |
| L5 | B | The list runs in a flush when state read by its receiver, by its key or by anything in its row changed. It reconciles the rows and fills every one of them, so a row that keeps its key keeps its element and shows the item's new values. Nothing runs at attach: the build's rows stand until the first such flush | Fill only new rows: a refetch that changes a price under the same id would not show |
| L6 | B | `reconcile` compares keys as strings. It removes the rows whose key is gone, clones the template for a new key, then walks the rows from the last to the first and moves a row only when it does not already stand right before its successor. The row that holds the focus is never moved: the rows between it and its place move instead. When two items have the same key at run time each still gets a row, the second a fresh one at every pass; the dev server warns (`SS4005`) | A longest-increasing-subsequence pass, which moves the fewest rows: about twice the bytes, for a gain only on large shuffles. Restoring the focus after a move: it fires `blur` and `focus` and ends an IME composition |
| L7 | B | A handler in a row is delegated on the root, as every handler in a loop is (9.2). The row is the closest element with `data-k`, and its item is the first item of the receiver's current value whose key, as a string, equals `data-k`; the index is that item's place. A handler that 9.2 attaches directly (an event that does not bubble, the `Capture` suffix, a handler that names a client function, calls `stopPropagation` or passes the event on) is refused in a row | Delegate on the list's parent, as 11.2 drew: a second listener and a marker on the parent, for no behaviour an author can see |
| L8 | B | `SS1310` is reported for: a child expression in a row whose type is or may hold JSX (`Html`, an element), `any`, `unknown` or an error type; an expression that holds JSX and is neither a branch (8.7) nor a `.map()`; and `await` in a row. A name the row reads that cannot be captured or bundled keeps the capture code it has outside a row | One code for every capture problem in a row: the capture codes already name the value and the fix |
| L9 | B | A component in a row: a live component is `SS1311`; any other component tag is refused by position until M6, which inlines static components | Inline now: the callee may live in another module and needs its own skeleton and fill, which is the component-boundary work of M6 |
| L10 | B | `SS1312` is a `.map()` that holds JSX inside a row, whatever its receiver: each of its rows would be created in the browser | Allow a `.map()` over a build-time array in a row: the skeleton would need a loop, and the data flattens into the one list |
| L11 | B | The callback is written in place, takes at most two parameters, and its body is an expression or one `return`. The row is one host element (`SS1300`) with a `key` (`SS1301`). A `key` may read the callback's parameters and captures, never state | Statements before the `return`: they would be copied into the fill and the key function both |
| L12 | B | At build a key must be a string or a number and may not repeat (`SS2040`). The same item twice is allowed, since a row is found by its key, and `SS3030` does not apply: a client list has no row limit | The whole check of a projection: `["a", "a"].map((s, i) => <li key={i}>)` would fail the build and be legal in the browser |
| L13 | B | In a row these are refused by position: a `ref`, and a control whose `value` or `checked` is bound to a state variable alone (8.9 reads such state back from one control) | Read state back from the first row: the rows change, so no control is "the" control |
| L14 | B | The dev check `SS4001` does not cover the bindings of a row in M5 | Run every row's fill against a copy at attach: the first flush that touches the list does the same work for real |

### Branches in rows

| # | Kind | Decision | Other option, and why it was not chosen |
| - | ---- | -------- | --------------------------------------- |
| R1 | B | A branch in a row has the forms of 8.7. Each side keeps its `<template data-t>` in the row at all times: while the side is active its element stands right before the template, and while it is not the element is inside the template. The fill reads which is the case from the row itself, so a row needs no memory in the chunk | A placeholder made by the chunk when a side moves out, as 8.7 does for one copy: every row would need its own variables, and rows come and go |
| R2 | B | The bindings of a side run in the fill only while its condition holds. A side moves only when its condition changed, so an element that stays keeps its focus and its controls their values | |
| R3 | B | A branch that holds a client list is allowed (12.5); a branch in a row that holds a `.map()` is `SS1312` | |

### `safeUrl`

| # | Kind | Decision | Other option, and why it was not chosen |
| - | ---- | -------- | --------------------------------------- |
| U1 | B | A URL attribute bound to state, or filled in a row, is set with `setAttribute` through `safeUrl`, and removed when the value is `null`, `undefined` or `false`. The build writes such an attribute the same way: through `safeUrl`, with no `base`, no `urls: "file"` rewrite and no link check, as 6.6 already says of URLs set by client code | Rewrite at build only: the first flush would change the attribute, and `SS4001` would report every such binding on a site with a `base` |
| U2 | B | `safeUrl` takes a first path segment that holds a colon as a scheme, as RFC 3986 section 4.2 does, so `a_b:c` becomes `#`. Leading control characters and spaces are skipped and tabs and line breaks removed first, as before. In a row the fill passes the value as its string form, so a response that leaves a field out cannot stop a flush | Read the scheme letter by letter: 302 bytes against a ceiling of 150 |

### `$resource`

| # | Kind | Decision | Other option, and why it was not chosen |
| - | ---- | -------- | --------------------------------------- |
| Q1 | B | The form is `const name = $resource(fetcher, options)`, the whole initialiser of a top-level `const` of a component body. The fetcher is an inline arrow function or function expression. The options are an object literal with `initial`, `when` or both, and `when` is a string literal. Any other form is refused by position | Options held in a variable: the compiler must see `when` and capture `initial` |
| Q2 | B | Client code and JSX read a resource only as `name.value`, `name.loading`, `name.error` and `name.refresh`. Any other use of the name, and an assignment to a member, is refused by position | Pass the resource as a value: it is three variables and a function, not an object |
| Q3 | B | `initial` is a capture, as the initial value of state is (8.8). At build the resource is `{ value: initial, loading: false, error: undefined }` with a `refresh` that does nothing, and the fetcher is not evaluated | |
| Q4 | B | With `when: "attach"` the first request starts with the effects (10.2, step 7), in source order among them. After that the resource refreshes at the end of a flush in which state its fetcher reads changed. The fetcher's dependencies are found as an effect's are (8.10); its own members do not count | |
| Q5 | B | With `when: "manual"` only a call of `refresh()` starts a request: none starts at attach, and none when state the fetcher reads changes | Skip only the request at attach: an author who wants that calls `refresh()` where the state is assigned, while the reverse could not be written |
| Q6 | B | `refresh()` aborts the request in flight, sets `loading`, and calls the fetcher with `{ signal }`. When the request settles and no newer one has started: a result sets `value`, clears `error` and `loading`; a rejection, or a fetcher that throws, sets `error`, clears `loading` and keeps `value`. Either way one flush follows. A request that was aborted or superseded changes nothing | |
| Q7 | B | `name.refresh` as the whole value of an `on*` attribute is a handler (9.1) with a direct listener. The event is not passed to it | |
| Q8 | B | `SS4006` is reported in dev when a fetcher returns without having read `signal` from its argument | Detect a `fetch` call without the signal in the source: a fetcher may hand the request to a function in another module |

### After the readiness review

| # | Kind | Decision | Other option, and why it was not chosen |
| - | ---- | -------- | --------------------------------------- |
| A1 | B | `$resource` makes a component live, as the glossary of `SPEC.md` 3 already says, and its writes count as assignments: the component has a flush and a dirty variable whenever a binding, an effect or a list reads a member | |
| A2 | B | A call `name.refresh()` in client code is an assignment of `loading` for the run and flush rules of 8.11, so the code that calls it flushes as it would after `loading = true`. As the whole value of an `on*` attribute the listener calls it and flushes. `name.refresh` named as a value anywhere else is refused by position; write `() => name.refresh()`. A call of `refresh()` adds no dependency to the effect that makes it | A flush inside `refresh` itself: it would run in the middle of the flush that an effect calls it from |
| A3 | B | The writes of a resource follow 8.2 as source assignments do: a write that does not change the value marks nothing dirty where an effect reads that member | Always mark: an effect that reads `loading` would run again with no change |
| A4 | B | In dev, disposing an instance aborts the request in flight and drops its controller, so the request settles into nothing. `SS4006` looks at the fetcher's synchronous return: a fetcher that first reads `signal` after an `await` is reported | |
| A5 | B | A control's `value` or `checked` in a row is written by the fill only. The write at attach and at `pageshow` (8.9, 10.2 step 4) does not reach into rows | Run the list at `pageshow` when a row holds a control: the rows the build wrote already hold the build's values |
| A6 | B | The root of a row is filled through the row itself. It carries `data-r` only when a handler is delegated to it (C4), and `data-k` is its last attribute: author's attributes, then `data-r`, then `data-k` | |
| A7 | B | A client list makes the flush re-entrant, as a branch and a projection do: removing a row that holds the focus fires `blur`, `focusout` and `change` in the middle of the pass | |
| A8 | B | A list inside a branch is a block of its side: it runs while the side is shown and when the side moves in, which then creates the rows. At build a side that is not shown writes the row template and no rows, whatever the source holds | |
| A9 | B | A source written with `?.map` that is `null` or `undefined` is an empty list, at build and in the browser. Without `?.` nothing is added: `stato check` already reports a source that may be `undefined` | Refuse by type: the optional chain is how a resource without `initial` is written outside a branch |
| A10 | B | In a row the fill uses the statements of 8.4 and 8.6 unchanged, so a text child whose type is not `string` or `number` is the plain refusal of 8.6 unless L8 makes it `SS1310`. Two statements differ in a row. A URL attribute always takes the general form, with the value as a string, because the data comes from outside the program. And a URL attribute is written only when it differs from the attribute the element has, so a pass does not reload a `<video>`, an `<iframe>` or an `<object>` | The short URL form where the type allows: `image: null` in a response typed `string` would throw inside the pass |
| A11 | B | Handlers of one event that nest are direct (9.2), so in a row they are refused like any direct handler, and so is a row handler under a handler of the same event outside the row. `name.refresh` as the whole value of an `on*` attribute in a row is refused the same way. The error is on the handler in the row | Delegate nested handlers in a row in bubbling order: 9.2 leaves that order to the browser |
| A12 | B | When no item of the source has the row's key, the handler does not run | Run it with no item: its body would throw on the first read |
| A13 | B | When items have equal keys, which of them keeps the element it had is not defined: rows with an equal key may be replaced at every pass. An item that is not an object makes the author's key expression throw, as it would anywhere; the pass ends and the list keeps the rows it had, filled as far as the pass went | |
| A14 | B | `value` or `checked` bound to a member of a resource alone is refused, since 8.9 would assign the member from the control. `name.value.push()` and the other mutating methods are `SS1102`, as on state. A source that leaves the chain of L1, such as `items.concat(x).map()` or `items.flatMap(f).map()`, stays the refusal of M4 | |
| A15 | B | The options of a resource may be left out: `$resource(fetcher)` is `when: "attach"` with no `initial` | |
| A16 | B | The row template is an element of the list's parent, so `:last-child`, `:only-child` and `:nth-last-child()` do not see the last row as last. `:last-of-type` does. This is the cost 28.1, item 1, names for the text wrapper | |
| A17 | S | A client list is a record of its own in the model: the template's marker, the `.map()` call, the receiver, the key, the row, the names of the callback's parameters, its mask and its side, and the elements, bindings and conditionals of its row. None of these enters the component's own lists of elements, bindings and conditionals, so the lookups at attach, `data-i`, `data-v`, `$find` on row markers and `SS4001` never see them. A handler in a row is an entry of the component's handlers with the list it belongs to. The names of the callback are a class of their own in `captures.ts`, never captured. `$find` checks the list's template | The loop machinery with a flag: every stage that reads `count === "many"` would learn the exception |
| A18 | S | Signatures. `$rows(ctx, file, start, end, marker, items, row, skeleton)`, where `items` is `null` in a side that is not shown, `row` returns what `$row` returns and `skeleton` is the row's static HTML. In dev, `$keys(component, list, keys)` and `$signal(component, index, signal)`, which returns the object the fetcher is given. In a chunk, `$at<marker>(element)` returns the item and its index, or nothing. The helper imports are `reconcile as $reconcile` and `safeUrl as $safeUrl`, because an author may use the plain names. A client list does not force the data island: its captures follow 8.8 | |

### While the lists were built

| # | Kind | Decision | Other option, and why it was not chosen |
| - | ---- | -------- | --------------------------------------- |
| B1 | B | A literal written in braces in a row, such as `{" "}`, is part of the skeleton, like literal text | A binding, as L4 read to the letter: each `{" "}` would get a wrapper `<span>` |
| B2 | B | Refused by position in the callback of a client list: a parameter with a default value, a rest parameter, and a `function` that reads `this` or `arguments` | |
| B3 | B | Also refused by position in a row: `use`, `load`, and a tag read from the item | |
| B4 | B | A row handler that assigns to a parameter of the callback or to a member of the item is not reported: 8.2 leaves a change made through another name unchecked | |
| B5 | B | A component in a row whose liveness the compiler cannot tell gets the refusal that names Milestone 6 | `SS1311`: it would claim the component is live |
| B6 | B | The fill function is named `$fill<marker>`, since `$f<n>` already names a side of a branch | |
| B7 | B | In a row the condition of a branch is evaluated once per fill and kept in a local | The sketch, which reads it twice |
| B8 | B | A fetcher may assign state, as an effect may (8.10). One that assigns state it also reads refetches at every pass, and in dev the hundredth pass reports `SS4002`, as for an effect | Refuse it: 8.10 allows the same in an effect |
| B9 | B | `SS4006` is reported once per component and resource, as every dev check is, and also for a fetcher that throws before it has read `signal` | Once per instance, as Q8 was first worded: the shared report keeps one per component for every code |
| B10 | B | The controller of a request is dropped when the request settles, so a later `refresh()` does not abort a request that is over. A fetcher that throws synchronously is treated as a rejection that arrives after the code that called `refresh()` has ended | |

### After the three reviews

| # | Kind | Decision | Other option, and why it was not chosen |
| - | ---- | -------- | --------------------------------------- |
| C1 | B | A binding on a `<script>` element is refused in client code, in a row or outside one: its text, and its `src`, `href` or `xlink:href`. It is no milestone's work to lift | Leave it to the default content security policy: a site may turn the policy off, and `safeUrl` lets any `https:` origin through |
| C2 | B | A `name` or `id` taken from untrusted data, on a form control or on an `<img>`, `<form>`, `<iframe>`, `<embed>` or `<object>`, can shadow a DOM property that `reconcile` and a fill read. It can stop a list from updating and cannot run code. It is recorded in SPEC 21 as the author's care and is not checked | Refuse a `name` or `id` that is not a literal on those elements in a row: it would refuse `name={"qty-" + item.id}`, which is how a form in a list is written. Reading the properties through their prototypes: it costs bytes the helper does not have. **For the owner to confirm** |
| C3 | B | A call of `refresh()` has no value, as its type says: awaiting it does not wait for the response | Let the call be awaited: the build's `refresh` returns nothing, so the two would differ |
| C4 | B | In a row an element carries `data-r` only when client code finds it by that marker. The row's root is reached through the row and the element of a branch through its template, so neither has one unless a handler is delegated to it. This replaces the first wording of A6 | A marker on every element with a binding: on the shop page that was 210 bytes of 5000 that nothing read, growing with the rows |
| C5 | B | A component whose blocks all read the same state has no mask (16.4), so its list runs in every flush, and at attach when a flush runs there. L5 holds for every other component | A mask for a single group: 16.4 leaves it out to save its bytes |
| C6 | B | When a row of a component has two or more URL attributes, every URL attribute in that component's rows is written through one function of the chunk, which is the only place that calls `safeUrl` for them. A single URL attribute stays written in place | One pair of statements per attribute: 165 bytes each |

### Sizes

| # | Kind | Decision | Other option, and why it was not chosen |
| - | ---- | -------- | --------------------------------------- |
| Z1 | B | The ceiling of the `reconcile` helper is corrected from 400 to 450 bytes: the helper measured 450 when it was written and 440 after the reviews. A helper's size is that of its module bundled alone and minified. 25.1 has each design target measured, and corrected if need be, by the milestone that builds it, as M3 did for `AmbientVideo`. This one is for the owner to confirm | Drop the rule that the focused row never moves (about 50 bytes) or the handling of equal keys (about 30 bytes): the first is the exit test, and without the second a hostile response grows the list at every refresh |
| Z2 | B | The `safeUrl` helper keeps its ceiling of 150 bytes and measures 149, after U2 | |
| Z3 | B | The inline cost of a resource is the size of a component with one resource less the size of its twin with three state variables. Both are sources in `test/sizes.test.ts`. The first holds `const r = $resource(({ signal }) => fetch("/api/x", { signal }).then((x) => x.json() as Promise<string[]>), { initial })`, shows `r.value.length` as text, binds `aria-busy` to `r.loading` and `hidden` to `!r.error`, and has a button with `onClick={r.refresh}`. The twin holds three `$state` variables with the same three bindings and a button whose handler sets the second to `true`. The fetcher's own text counts. The ceiling of 350 bytes stands unless the measurement at the gate says otherwise, and then the figure goes to the owner | |

### Structure

| # | Kind | Decision | Other option, and why it was not chosen |
| - | ---- | -------- | --------------------------------------- |
| S1 | S | `src/render/list.ts` gains `$rows`, which writes the rows of a client list with `data-k` and then the row template; `src/render/branch.ts` writes the standing template of a branch in a row. The design listed only the emitters | Build the template in emitted code: the key check and the `data-k` attribute belong beside `$list` |
| S2 | S | A resource is three state variables in the model, with a record that ties them to its name, plus one entry in the effects when it refreshes by itself. The flush plan, the masks and `SS1103` then need no new case | A fourth kind of reactive value: every stage that reads masks would learn it |
| S3 | S | `stato:helper/<name>` resolves in the client build to `dist/client/<name>.js`. Emit-client writes the import when a component has a client list (`reconcile`) or a URL attribute set in the browser (`safe-url`) | |
| S4 | S | `src/dev/browser/checks.ts` gains `$keys` and `$signal`, called only by dev chunks | |
| S5 | S | `test/sizes.test.ts` measures each helper by bundling its module alone, and the resource by the difference of Z3 | |

### Refused in M5

By position, with a plain error and no `SS` code (`SPEC.md` 26). No milestone is assigned unless one is named.

- A component in a client-list row that is not live: M6 (L9).
- A client list in a loop, in the children of a component, inside `<svg>` or `<math>`, in a branch with several copies, or not a child of a host element (L2).
- A callback of a client list with a third parameter, or with statements before its `return`, and a `key` that reads state (L11).
- In a row: a handler that cannot be delegated (L7, A11), a `ref`, and `value` or `checked` bound to a state variable alone (L13).
- `$resource` outside the form of Q1, a use of a resource other than its four members, an assignment to a member (Q2), `refresh` named as a value outside an `on*` attribute (A2), and `value` or `checked` bound to a member alone (A14).

## Design

### The chunk

The component of 11.2, with a branch in its row and a resource behind it, compiles to this shape. Names are the emitter's; the minifier shortens them.

```js
import { reconcile as $reconcile } from "stato:helper/reconcile";
import { safeUrl as $safeUrl } from "stato:helper/safe-url";

export function $ProductList($root) {
  const [$p0] = JSON.parse($root.dataset.p ?? $root.querySelector("[data-d]").textContent);
  let $rv_products = $p0, $rl_products = false, $re_products, $rc_products;
  let $dirty = 0;
  const $rq_products = ({ signal }) => fetch("/api/products.json", { signal }).then((r) => r.json());
  const $rf_products = () => {
    $rc_products?.abort();
    const $c = ($rc_products = new AbortController());
    ($dirty |= 2, $rl_products = true);
    (async () => $rq_products({ signal: $c.signal }))().then(
      ($x) => $c === $rc_products && (($dirty |= 7), ($rv_products = $x), ($re_products = void 0), ($rl_products = false), $flush()),
      ($x) => $c === $rc_products && (($dirty |= 6), ($re_products = $x), ($rl_products = false), $flush()),
    );
  };
  const $t1 = $root.querySelector("[data-t=abcd1]");
  const $k1 = (p) => p.id;
  const $f1 = ($row, p) => {
    const $q = ($n) => $row.querySelector("[data-r=abcd" + $n + "]");
    $row.className = p.stock === 0 ? "out" : "";
    const $e2 = $q(2), $u2 = p.image;
    const $v2 = $u2 == null || $u2 === false ? null : $safeUrl("" + $u2, 1);
    if ($v2 !== $e2.getAttribute("src")) $v2 == null ? $e2.removeAttribute("src") : $e2.setAttribute("src", $v2);
    $q(3).textContent = p.name;
    const $t4 = $row.querySelector("[data-t=abcd4]");
    const $e4 = $t4.content.firstChild || $t4.previousSibling;
    if (!(p.stock === 0) === !$t4.content.firstChild) p.stock === 0 ? $t4.before($e4) : $t4.content.append($e4);
  };
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 1) $reconcile($t1, $rv_products, $k1, $f1);
    …
  };
  …
}
```

- Marker numbers follow source order (16.5), so the list's template takes its number before the elements of its row; the numbers drawn here only tell the elements apart, and the fill is `$fill<marker>` (B6).
- The sketch was drawn before the code and the reviews: the refresh function, the URL statements and the lookup of a side are shorter as built, and `fixtures/client-list`, `fixtures/client-list-branch` and `fixtures/resource` hold the real text.
- The sketch gives the shape, not the bytes: the emitter writes each line in its shortest form, and every write of a resource goes through the helper that writes a source assignment (A3).
- The three variables of a resource take three bits in declaration order, where the `const` stands among the state declarations.
- The lookups of a side in a row are made on the side's element, which is in the row or in its template, so a nested branch is found in both cases. In a ternary the side that leaves moves out before the other moves in.
- The build writes no white space between a row's elements, between a side's element and its template, or inside the row template: the fill reads `firstChild` and `previousSibling`.
- A read of `products.value` is copied as `$rv_products`, of `loading` as `$rl_products`, of `error` as `$re_products`, and `products.refresh` as `$rf_products`. The fetcher is copied with the same rewrites as any client code.
- A handler in a row finds its item before its body runs: `const [p, i] = $at1($hit)`, where `$at1` reads `data-k` from the closest row and looks the item up in the receiver with `$k1`. `$at1` is written only when a handler of the list reads a parameter of the callback.
- In dev the list block first calls `$keys`, and the fetcher is given the object `$signal` returns.

### The HTML

```html
<ul>
  <li class="" data-k="p1"><img src="/img/lamp.jpg" alt="" data-r="abcd2"><span data-r="abcd3">Lamp</span><template data-t="abcd4"><em>Sold out</em></template></li>
  <template data-t="abcd1"><li><img alt="" data-r="abcd2"><span data-r="abcd3"></span><template data-t="abcd4"><em>Sold out</em></template></li></template>
</ul>
```

A side that is active at build is written before its template, which is then empty: `<em>Sold out</em><template data-t="abcd4"></template>`. The row and the `<em>` carry no `data-r`, since no handler is delegated to them (C4).

### The helpers

`reconcile(template, items, key, fill)` and `safeUrl(url, media)` are the two modules of `src/client/` that M5 ships to the browser. Both are written; their unit of size is Z1.

## Target files

From the **M** column of the design, "Target Files to Create/Modify", plus the rows S1 adds.

| Path | Create, modify or delete | Why |
| ---- | ------------------------ | --- |
| `src/client/reconcile.ts` | Create | The keyed list update (L6) |
| `src/client/safe-url.ts` | Modify | U2, to meet its ceiling |
| `src/compiler/analyse/model.ts` | Modify | The client list and the resource in the model |
| `src/compiler/analyse/lists.ts` | Modify | Client lists, row rules, `SS1310` to `SS1312` |
| `src/compiler/analyse/resource.ts` | Create | `$resource`: its three variables, dependencies and options |
| `src/compiler/analyse/index.ts`, `classify.ts`, `captures.ts`, `bindings.ts`, `markers.ts`, `events.ts`, `flush.ts`, `state.ts`, `runs.ts`, `effects.ts`, `branches.ts`, `controls.ts`, `refs.ts`, `components.ts` | Modify | Row bindings, the names of a callback as locals, URL bindings, the list block of the flush plan, resource members as state, `refresh()` as an assignment, the refusals in a row |
| `src/compiler/ts/nodes.ts` | Modify | `$resource` in the rule that makes a component live (A1) |
| `src/compiler/emit-server/lists.ts`, `jsx.ts`, `branches.ts`, `markers.ts`, `index.ts` | Modify | Rows with keys, the row template, the standing template of a branch in a row, the resource at build |
| `src/compiler/emit-client/effects.ts`, `branches.ts` | Modify | The first request, the refresh among the effects and the dispose in dev; the side of a branch that holds a list |
| `src/dev/site.ts` | Modify | The source place of an `SS4005` or `SS4006` report |
| `src/cli/commands/explain.ts` | Modify, if it lists what M5 adds | A client list and a resource in the output of `stato explain` |
| `fixtures/diagnostics/ss1310`, `ss1311`, `ss1312`, `ss4005`, `ss4006` | Create | A trigger and a near miss each |
| `SPEC.md`, `Architecture.md`, `docs/code-notes.md`, `README.md`, the design | Modify | Task 8 |
| `src/compiler/emit-client/lists.ts` | Modify | The fill function, the key function and the call of `reconcile` |
| `src/compiler/emit-client/resource.ts` | Create | The inline code of a resource |
| `src/compiler/emit-client/attach.ts`, `flush.ts`, `events.ts`, `bindings.ts`, `index.ts` | Modify | Helper imports, the list block, row handlers, URL bindings |
| `src/compiler/plugin.ts` | Modify | `stato:helper/<name>` (S3) |
| `src/render/list.ts`, `branch.ts`, `attributes.ts`, `index.ts` | Modify | `$rows`, the branch of a row, the URL attribute of a binding (S1, U1) |
| `src/compiler/diagnostics/ss1310.ts`, `ss1311.ts`, `ss1312.ts`, `ss4005.ts`, `ss4006.ts`, `index.ts` | Create, modify | The five codes |
| `src/dev/browser/checks.ts`, and the dev server's report of a check | Modify | `SS4005`, `SS4006` (S4) |
| `lint-rules/no-client-side-effects.grit`, `biome.json`, `test/lint-rule.test.ts` | Create, modify | The rule on `src/client/` (24) |
| `examples/site/src/components/product-list.tsx`, `src/pages/shop.tsx`, `public/api/products.json`, `src/pages/_layout.tsx`, `src/site.css` | Create, modify | The product list of the exit test |
| `scripts/gen-bench-site.ts` | Modify | A client list, a branch in a row, a URL binding and a resource in the generated site |
| `test/browser/helpers.spec.ts`, `test/browser/shop.spec.ts` | Create | `reconcile` and `safeUrl` in real browsers; the exit test |
| `test/analyse.test.ts`, `fixtures.test.ts`, `render.test.ts`, `sizes.test.ts`, `invariants.test.ts`, `diagnostics.test.ts`, `dev-emit.test.ts`, `explain.test.ts`, `test/browser/dev-checks.spec.ts`, `parity.spec.ts` | Modify | The cases of each rule |

## Diagnostics and fixtures

| Code or fixture folder | SPEC section | Notes |
| ---------------------- | ------------ | ----- |
| `SS1310` | 11.2, 20 | Trigger: a row whose child is `{p.icon}` with a JSX type. Near miss: the same field typed `string` |
| `SS1311` | 11.2, 20 | Trigger: a live component in a row. Near miss: the same component beside the list |
| `SS1312` | 11.2, 20 | Trigger: `p.tags.map()` holding JSX in a row. Near miss: `p.tags.join(", ")` as text |
| `SS4005` | 18.4, 20 | Browser shape. Trigger: state assigned two items with one id. Near miss: distinct ids |
| `SS4006` | 18.4, 20 | Browser shape. Trigger: a fetcher that takes no argument. Near miss: one that passes `signal` to `fetch` |
| `fixtures/client-list` | 11.2 | The component of 11.2: a state array, a URL, text, an attribute, a bundled function, a handler that reads the item and one on the row's root, static siblings, a source through a `$derived`, and one written with `?.map` |
| `fixtures/client-list-branch` | 8.7, 11.2 | Both forms of a branch in a row, one nested, and a list inside a branch |
| `fixtures/resource` | 12.4, 12.5 | A resource with `initial` feeding a list, one without in a branch that holds a list, `when: "manual"`, a fetcher that reads state, `refresh` as a handler and as a call |
| `fixtures/bindings` | 21 | Extended with a URL attribute bound to state, on a link and on a media element |

## Tasks

Each task starts with its tests and ends with `npm run build`, `npm run check`, `npm run lint` and `npm test` green.

1. **Helpers.** `reconcile` and the smaller `safeUrl`, with their sizes in `test/sizes.test.ts`, the cases of U2 in `test/render.test.ts`, and `test/browser/helpers.spec.ts`: reuse, clone, removal, a move that keeps the focus, equal keys, and both helpers in three engines.
2. **URL bindings.** Lift the refusal of a URL attribute bound to state; `stato:helper/<name>`; the build side of U1; `fixtures/bindings`.
3. **Client lists.** The model (A17), `analyse/lists.ts`, row bindings, `$rows`, the fill and key functions, row handlers, `SS1310` to `SS1312`, `SS4005`, `fixtures/client-list`, the refusals of L2, L7, L9, L11, L13 and A11.
4. **Branches in rows.** R1 to R3, A8, `fixtures/client-list-branch`.
5. **`$resource`.** `analyse/resource.ts`, `emit-client/resource.ts`, the server form, `SS4006`, `fixtures/resource`, the refusals of Q1, Q2, A2 and A14, the inline cost of Z3. It comes after the lists because its fixture feeds one.
6. **The lint rule.** `lint-rules/no-client-side-effects.grit`, with `test/lint-rule.test.ts` proving it fires.
7. **The reference site and the bench.** The product list and its page, `test/browser/shop.spec.ts` on the reference hosts with and without script, the parity and invariant cases, and the generated bench site.
8. **Documents.** `SPEC.md` 25.1 with the measured sizes, `Architecture.md`, `docs/code-notes.md`, `README.md`.

## Gate

| Check | Expected | Observed |
| ----- | -------- | -------- |
| `npm run verify` locally | passes | **Does not pass on this machine.** 2026-12-23, commit `3653efb`, Windows 11, Node 24.22.2: `build`, `check` and `lint` pass; `npm test` 1371 tests, 1369 passed, 0 failed, 2 skipped; `test:browser` 622 passed, 59 failed, 162 skipped, 1 did not run. All 59 failures are WebKit timing out on `page.goto` of the media page of M3 (50 in `media.spec.ts`, 6 in `site.spec.ts`, 2 in `hot-reload.spec.ts`, 1 in `parity.spec.ts`); a bare page with one `<video>` and no StatoSphere code never fires `load` in this WebKit build either, and the M3 file records the same pages as passing locally in Chromium and Firefox only. No Chromium or Firefox test failed. The 162 skipped are the tests on `busybox httpd`, which is not installed here. One earlier run of three also had `ERR_CONNECTION_REFUSED` from `python3 -m http.server` on the shop page in Chromium, with twelve workers; it did not recur with six |
| `npm run verify` on CI, Node 22.18.0 and Node 24 | passes | Passed on CI (run 51238967857, commit `feb759f`, Node 22.18.0 and 24): `npm test` 1371 tests, 1368 passed, 0 failed, 3 skipped; `test:browser` 844 passed in Chromium, Firefox and WebKit on all three hosts, the media page in WebKit and `busybox httpd` included |
| The product list refetches: `Refresh` asks the API again and the rows show the new values, with `aria-busy` set while it waits | passes in Chromium, Firefox and WebKit | Passes in the three engines, on `python3 -m http.server` and `stato preview --level 2` (`test/browser/shop.spec.ts`, 30 passed with the rows below) |
| The product list reorders with focus kept: the button of a row still has the focus after its row moved | passes in the three engines | Passes in the three engines; the rows are the same elements after the move |
| The product list survives hostile data: a `javascript:` URL becomes `#`, markup in a name is shown as text, a field that is missing or of another type breaks nothing, an equal or missing id breaks nothing, and no script of the response runs. An item that is not an object is outside this check (A13) | passes in the three engines | Passes in the three engines: both `javascript:` URLs become `#`, the markup is text, no dialog opens, no console error, and an honest response afterwards replaces the rows |
| Without script the page shows the rows the build rendered | passes on both reference hosts | Passes on `python3 -m http.server` and `stato preview`; `busybox httpd` is skipped locally |
| `reconcile` helper (25.1, Z1) | at most 450 bytes | 440 bytes. The ceiling is the proposal of Z1, not yet confirmed by the owner; against the design target of 400 the helper is 40 bytes over |
| `safeUrl` helper (25.1) | at most 150 bytes | 149 bytes |
| `$resource`, inline cost per use (25.1, Z3) | at most 350 bytes | 242 bytes |
| The earlier ceilings of 25.1 | unchanged sizes | Unchanged: `Counter` 260, `Tabs` 356, `AmbientVideo` 394, `Signup` 401, the table 1192. The product list of the shop page is 2436 bytes with both helpers inside; 25.1 has no row for it |
| Full build of the generated site of 200 components and 500 pages, with the M5 features in it (25.3; the owner's limit for this milestone is 5 s) | under 5 s | 2320 ms without plugins, 2384 ms with the two plugins of the bench (`npm run bench`, commit `3653efb`, nothing else running). Ten components of the site hold a client list with a branch in a row and bound URLs, ten a manual resource that feeds a list |
| Cold start and edit time on the same site (25.3) | under 3 s; 95th percentile under 300 ms | Cold start 1397 ms and 1349 ms; edits at the 95th percentile 267 ms without plugins and 296 ms with them. On `0fd66a6`, before any M5 code and with other work on the machine, the second figure was 321 ms |

## Review

**Readiness review, 2026-12-23.** One fresh-context pass of the implementation-readiness reviewer over this file, `SPEC.md` and the code, after tasks 1, 2 and 6 had landed. It returned 25 findings, 5 of them blockers. Each is resolved here:

| Finding | Resolution |
| ------- | ---------- |
| 1. A resource alone made no component live and no flush | A1 |
| 2. `refresh` set a bit and nobody flushed | A2 |
| 3. No model shape for a row; the loop machinery would claim it | A17, A18 |
| 4. Controls in a row against the attach write of 8.9 | A5 |
| 5. The row's root could not be found by the fill | A6 |
| 6. Attribute order in the drawn HTML | A6; the sketch is corrected |
| 7. Unprefixed helper names; the island read | A18; the sketch is corrected |
| 8. Resource writes against the unchanged-value rule of 8.2 | A3 |
| 9. A request in flight at dispose; what "returns" means for `SS4006` | A4 |
| 10. Re-entry while a row is removed | A7 |
| 11. A list in a branch, and a source that is `undefined` | A8, A9 |
| 12. Files missing from the table | Added |
| 13. `$resource` before the lists its fixture needs | Tasks 3 to 5 reordered; a list over `value` is in `fixtures/resource` |
| 14. Nested handlers and `refresh` as a handler in a row | A11 |
| 15. Text types in a row; `value` on `<data>` | A10; the example of 11.2 uses `setAttribute` |
| 16. A URL field of another type throws in the fill | A10 |
| 17. A fill rewrites every URL at every pass | A10 |
| 18. The key check of a projection is too strict | L12, reworded |
| 19. The corrected ceiling reads as decided | The entry of 28.2 says it is proposed; it is the first note of the pull request. The sentence of 11.2 on the corrected example is checked against the fixtures in task 8 |
| 20. Equal keys: which item keeps its element | A13, and L6 as SPEC 11.2 now words it |
| 21. White space, nested lookups and the order of a ternary | The three notes under "The chunk" |
| 22. The measurement of Z3 was not reproducible | Z3 names both sources |
| 23. Resource members under the other state rules | A14, A15; Q4 as SPEC 12.4 now words it |
| 24. No item for a row's key; `key` and `hidden` | A12; `key` is in "Refused in M5"; `hidden` on a row of a client list is an ordinary attribute |
| 25. `:last-child`; the stale rows of 8.4 | A16; 8.4 is corrected |

**Review round 1, 2026-12-23**, on the diff `0fd66a6..5d2f864` with `build`, `check`, `lint` and `npm test` green. Three reviewers that had not written the code, one lens each:

| Lens | Result | What changed |
| ---- | ------ | ------------ |
| Correctness | No high or medium finding; three low ones | A literal `key` is written as its decoded value; `refresh()` no longer hands out its promise (C3); a source that starts at state and leaves the chain of L1 gets the client-list wording |
| Security | No script execution from hostile API data; four low findings | A dev report can no longer write control characters to the terminal; a binding on `<script>` is refused (C1). Named elements are recorded in SPEC 21 for the owner (C2). The `;` in a `style` object value at build predates M5 and is noted in the pull request, not changed |
| Over-engineering and bytes | 27 items | All applied: the product-list chunk from 2714 to 2436 bytes, a resource from 260 to 242, `reconcile` from 450 to 440, the markers nothing reads removed from rows (C4), one URL function per chunk (C6), duplicated compiler functions and tests removed, twelve comments removed |

**Alignment reread and final review, 2026-12-23**, on `de83332`: one pass of the `reviewer` agent. No code defect. Two corrections in `SPEC.md`: 25.1 did not mark the ceiling of `reconcile` as a proposal and had no measured figures for M5, and the example of 11.2 drew a URL write the rules below it forbid. Four notes applied after it: a list may start at the `value` of a resource only, the near miss of `SS4006` differs from its trigger in the read of `signal` alone, a missing key is tested for `SS4005`, and the `href` of a hostile row is asserted.

**Test-first.** The helpers, URL bindings, branches in rows, `$resource` and every review fix had their failing test first. The first cut of client lists did not: most of its code was written before its unit tests, and its fixture was generated before them and read against 11.2 afterwards.

## Walked

| Date | Commit | Walked by | Notes |
| ---- | ------ | --------- | ----- |
| 2026-12-23 | `feb759f` | Claude Code, for the owner, who was away | The exit test passes on CI in the three engines and on the three hosts, and locally in the three engines. The local browser run fails 59 WebKit tests on the media page of M3, which CI passes. The ceiling of `reconcile` (Z1) and the decision on named elements (C2) wait for the owner |
