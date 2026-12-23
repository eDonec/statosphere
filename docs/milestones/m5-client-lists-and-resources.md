# Milestone M5: client lists, `reconcile`, branches in rows, `safeUrl` and `$resource`

- **Written against:** `0fd66a6`, the head of pull request 10 (`feat/event-types`), which stands on `e713f56` of `master`
- **Approved by the owner:** 2026-12-23, in advance and unread: "plan out the next milestone and build it in one go, I will not be around to answer any of your questions so pick the best defaults and move on, just keep a note of it in the PR". The owner's message names M4, which was merged and walked on 2026-12-22, so the next milestone is taken to be M5. Every row of "Decisions" is therefore a proposal until the owner merges the pull request.
- **Readiness review:** see "Review" at the end of this file.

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
| L12 | B | At build, keys are checked as in a projection (`SS2040`). `SS3030` does not apply: a client list has no row limit | |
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

### Sizes

| # | Kind | Decision | Other option, and why it was not chosen |
| - | ---- | -------- | --------------------------------------- |
| Z1 | B | The ceiling of the `reconcile` helper is corrected from 400 to 450 bytes: the helper measures 450. A helper's size is that of its module bundled alone and minified. 25.1 has each design target measured, and corrected if need be, by the milestone that builds it, as M3 did for `AmbientVideo`. This one is for the owner to confirm | Drop the rule that the focused row never moves (about 50 bytes) or the handling of equal keys (about 30 bytes): the first is the exit test, and without the second a hostile response grows the list at every refresh |
| Z2 | B | The `safeUrl` helper keeps its ceiling of 150 bytes and measures 149, after U2 | |
| Z3 | B | The inline cost of a resource is the size of a component with one resource less the size of the same component with three state variables in its place. The ceiling of 350 bytes stands unless the measurement at the gate says otherwise, and then the figure goes to the owner | |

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
- A callback of a client list with a third parameter, or with statements before its `return` (L11).
- In a row: a handler that cannot be delegated (L7), a `ref`, and `value` or `checked` bound to a state variable alone (L13).
- `$resource` outside the form of Q1, a use of a resource other than its four members, and an assignment to a member (Q2).

## Design

### The chunk

The component of 11.2, with a branch in its row and a resource behind it, compiles to this shape. Names are the emitter's; the minifier shortens them.

```js
import { reconcile } from "stato:helper/reconcile";
import { safeUrl } from "stato:helper/safe-url";

export function $ProductList($root) {
  const [$p0] = JSON.parse($root.querySelector("[data-d]").textContent);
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
    $q(2).setAttribute("src", safeUrl(p.image, 1));
    $q(3).textContent = p.name;
    const $t4 = $row.querySelector("[data-t=abcd4]");
    const $e4 = $t4.content.firstChild || $t4.previousSibling;
    if (!(p.stock === 0) === !$t4.content.firstChild) p.stock === 0 ? $t4.before($e4) : $t4.content.append($e4);
  };
  const $flush = () => {
    const $mask = $dirty;
    $dirty = 0;
    if ($mask & 1) reconcile($t1, $rv_products, $k1, $f1);
    …
  };
  …
}
```

- The three variables of a resource take three bits in declaration order, where the `const` stands among the state declarations.
- A read of `products.value` is copied as `$rv_products`, of `loading` as `$rl_products`, of `error` as `$re_products`, and `products.refresh` as `$rf_products`. The fetcher is copied with the same rewrites as any client code.
- A handler in a row finds its item before its body runs: `const [p, i] = $at1($hit)`, where `$at1` reads `data-k` from the closest row and looks the item up in the receiver with `$k1`. `$at1` is written only when a handler of the list reads a parameter of the callback.
- In dev the list block first calls `$keys`, and the fetcher is given the object `$signal` returns.

### The HTML

```html
<ul>
  <li data-k="p1"><img alt="" data-r="abcd2" src="/img/lamp.jpg"><span data-r="abcd3">Lamp</span><template data-t="abcd4"><em data-r="abcd4">Sold out</em></template></li>
  <template data-t="abcd1"><li><img alt="" data-r="abcd2"><span data-r="abcd3"></span><template data-t="abcd4"><em data-r="abcd4">Sold out</em></template></li></template>
</ul>
```

A side that is active at build is written before its template, which is then empty: `<em data-r="abcd4">Sold out</em><template data-t="abcd4"></template>`.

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
| `src/compiler/analyse/index.ts`, `classify.ts`, `captures.ts`, `bindings.ts`, `markers.ts`, `events.ts`, `flush.ts`, `state.ts` | Modify | Row bindings, the names of a callback as locals, URL bindings, the list block of the flush plan, resource members as state |
| `src/compiler/emit-server/lists.ts`, `jsx.ts`, `branches.ts`, `index.ts` | Modify | Rows with keys, the row template, the standing template of a branch in a row, the resource at build |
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
| `fixtures/client-list` | 11.2 | The component of 11.2: a state array, a URL, text, a property, a bundled function, a handler that reads the item, static siblings |
| `fixtures/client-list-branch` | 8.7, 11.2 | Both forms of a branch in a row, one nested, and a list inside a branch |
| `fixtures/resource` | 12.4, 12.5 | A resource with `initial`, one without in a branch, `when: "manual"`, a fetcher that reads state, `refresh` as a handler |
| `fixtures/bindings` | 21 | Extended with a URL attribute bound to state, on a link and on a media element |

## Tasks

Each task starts with its tests and ends with `npm run build`, `npm run check`, `npm run lint` and `npm test` green.

1. **Helpers.** `reconcile` and the smaller `safeUrl`, with their sizes in `test/sizes.test.ts`, the cases of U2 in `test/render.test.ts`, and `test/browser/helpers.spec.ts`: reuse, clone, removal, a move that keeps the focus, equal keys, and both helpers in three engines.
2. **URL bindings.** Lift the refusal of a URL attribute bound to state; `stato:helper/<name>`; the build side of U1; `fixtures/bindings`.
3. **`$resource`.** `analyse/resource.ts`, `emit-client/resource.ts`, the server form, `SS4006`, `fixtures/resource`, the refusals of Q1 and Q2, the inline cost of Z3.
4. **Client lists.** The model, `analyse/lists.ts`, row bindings, `$rows`, the fill and key functions, row handlers, `SS1310` to `SS1312`, `SS4005`, `fixtures/client-list`, the refusals of L2, L7, L9, L11 and L13.
5. **Branches in rows.** R1 to R3, `fixtures/client-list-branch`.
6. **The lint rule.** `lint-rules/no-client-side-effects.grit`, with `test/lint-rule.test.ts` proving it fires.
7. **The reference site and the bench.** The product list and its page, `test/browser/shop.spec.ts` on the reference hosts with and without script, the parity and invariant cases, and the generated bench site.
8. **Documents.** `SPEC.md` 25.1 with the measured sizes, `Architecture.md`, `docs/code-notes.md`, `README.md`.

## Gate

| Check | Expected | Observed |
| ----- | -------- | -------- |
| `npm run verify` locally | passes | |
| `npm run verify` on CI, Node 22.18.0 and Node 24 | passes | |
| The product list refetches: `Refresh` asks the API again and the rows show the new values, with `aria-busy` set while it waits | passes in Chromium, Firefox and WebKit | |
| The product list reorders with focus kept: the button of a row still has the focus after its row moved | passes in the three engines | |
| The product list survives hostile data: a `javascript:` URL becomes `#`, markup in a name is shown as text, an equal or missing id breaks nothing, and no script of the response runs | passes in the three engines | |
| Without script the page shows the rows the build rendered | passes on both reference hosts | |
| `reconcile` helper (25.1, Z1) | at most 450 bytes | |
| `safeUrl` helper (25.1) | at most 150 bytes | |
| `$resource`, inline cost per use (25.1, Z3) | at most 350 bytes | |
| The earlier ceilings of 25.1 | unchanged sizes | |
| Full build of the generated site of 200 components and 500 pages, with the M5 features in it (25.3; the owner's limit for this milestone is 5 s) | under 5 s | |
| Cold start and edit time on the same site (25.3) | under 3 s; 95th percentile under 300 ms | |

## Review

To be filled as the reviews run.

## Walked

| Date | Commit | Walked by | Notes |
| ---- | ------ | --------- | ----- |
