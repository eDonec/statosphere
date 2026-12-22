# Milestone M4: projections, data islands, capture narrowing and control bindings

- **Written against:** `6924a6b` on `master`
- **Approved by the owner:** 2026-12-22, in advance and unread: "write the step file and build it in one go for M4, choose the best option whenever you have to make a decision". Every row of "Decisions" is therefore a proposal until the owner merges the pull request.
- **Readiness review:** see "Review" at the end of this file.

A milestone file never introduces a decision. The questions M4 met are the rows of "Decisions"; each is recorded in `SPEC.md` (section 28.2 and the section it changes) or in the 1.0 design, in the first commits of the branch.

"`SPEC.md` 11.1" is a section of [`SPEC.md`](../../SPEC.md). "The design" is [`docs/designs/statosphere-1.0.md`](../designs/statosphere-1.0.md).

## Objective

M4 lets a component show, hide and reorder rows the build rendered, and makes form controls and larger captures work. Its row in `SPEC.md` 26 is: "Projections, data islands, capture narrowing by type, control bindings", with the exit test "The table example filters, sorts and paginates under its ceiling". The ceiling is 1200 bytes (`SPEC.md` 25.1).

## Scope

**In:**

- Projections: `.filter()`, `.toSorted()`, `.toReversed()` and `.slice()` over a build-time array, ending in `.map()` in JSX (11.1), with `SS1300`, `SS1301`, `SS2040` and `SS3030`.
- The `key` attribute, consumed by the compiler (7.3).
- Data islands: row data, and instance captures over 2 KB (8.8), with `SS3020`.
- Capture narrowing: computed keys, with `SS1130`, and the fields a projection's callbacks read (8.8, 11.1).
- Control bindings: `value` and `checked` bound to state (8.9), with `SS1142`, and `value` on `<select>` and `<textarea>` at build time.
- The dev server and `stato explain` for all of the above.
- The table on `examples/site`, with its ceiling measured.

**Out:**

- **Client lists**: a `.map()` over state, `data-k`, `reconcile`, branches in rows. M5.
- **Keeping the focus inside a row that moves.** M5, with `reconcile`. See P9.
- **Live props, contexts, stores.** M6.
- **Budgets, and captured fields in the build report.** M7.
- **The forms listed under "Refused in M4"**, which no milestone is assigned yet.

## Open questions this milestone meets

None of 28.1. Question 5 (per-row state in client lists) belongs to M5.

## Decisions

Kind **B**: behaviour, recorded in `SPEC.md`. Kind **S**: structure, recorded in the design.

### Projections

| # | Kind | Decision | Other option, and why it was not chosen |
| - | ---- | -------- | --------------------------------------- |
| P1 | B | The source of a projection is a name or a chain of property reads that holds a build-time value or a module-scope value, or a `$derived` constant that is itself such a chain, to any depth. `const rows = $derived(shown.slice(from, to))` over a derived `shown` is one. The `.map()` is the whole of a `{…}` child, and its callback is written in place | Only one chain in one place: pagination needs both the count of the filtered rows and a slice of them |
| P2 | B | The row is what the callback returns, and must be one host element. A component, a fragment, a conditional or text is `SS1300` | Accept a component that returns one element: its root would need the marker, as in a branch, for a case a host element around it solves |
| P3 | B | A projection sits where its component's `return` reaches it through host elements and branches with one copy. In a loop, in the children of a component, or inside `<svg>` or `<math>`, it is refused by position | One independent copy per place, as for branches: each copy needs its own row map, for a case nobody has asked for |
| P4 | B | The island holds the row data in the order of the source array, and beside it the place in the page of the row of each item. `SPEC.md` 11.1 said "in the same order as the rows" | Row order alone: a filter with no sort, and a sort with ties, must see the source order, or the browser gives another order than the build |
| P5 | B | The index of a projected row is its position in the page as built, and never changes. Rows hidden at build continue the count | The current position: row content is build-time only, so `{i + 1}` written as text would disagree with the same `i` in a binding |
| P6 | B | A source that holds the same value twice is `SS2040`, like a repeated key, because the browser finds a row through its item | Pair equal values by position: two equal strings cannot be told apart after a sort |
| P7 | B | `hidden` on a projected row is refused by position: the projection owns it | Combine both: two writers of one attribute, whose order would matter |
| P8 | B | A field of the row is captured when a `.filter()` or `.toSorted()` callback written in place reads it. The whole item is captured when a callback is passed by name, uses the item as a whole, or when client code uses the projected array other than through `.length`, a further chain or the projection itself | Refuse those: the author would have no way to call a shared predicate |
| P9 | B | A flush moves only visible rows that are out of place, walking from the first child of the list's parent. A hidden row stays where it is. A moved row loses the focus inside it, as any moved node does | Restore the focus: `reconcile` settles it for all lists in M5 |
| P10 | B | A derived constant that is a projection is computed at most once per flush and every binding of that flush reads the result. Handlers, effects and client functions recompute it at each read, as 8.11 asks ("reads are current") | Recompute in every binding, as for other derived constants: 11.1 says they share one array, and a sort of a thousand rows per binding is a real cost |

### Data islands and captures

| # | Kind | Decision | Other option, and why it was not chosen |
| - | ---- | -------- | --------------------------------------- |
| I1 | B | The limit is 2048 bytes of UTF-8 JSON, measured for each instance at render | Per component: one large instance would move the small ones too |
| I2 | B | A chunk looks for an island only when it may have one: always with a projection, and as a fallback when the type of an instance capture has no bound on its size (it holds a `string` or an array). Numbers, booleans, `null`, literal and enum types, and objects of those, never do | The fallback in every chunk with captures: `Counter` would miss its ceiling for a case it cannot reach |
| I3 | B | With a projection, all instance captures go in the island, so the chunk reads one place | Small ones in `data-p` beside it: two reads and more bytes |
| I4 | B | The island is the last child of the root. A root that cannot hold a `<script>` (a void element, `<textarea>`, `<title>`, `<option>`, `<colgroup>`, `<style>`, `<script>`, `<iframe>`, `<noscript>`, SVG, MathML), or whose whole text is a binding, keeps `data-p` at any size | Refuse large captures there: `data-p` works at any size |
| I5 | B | `SS3020` counts the JSON of the instance captures, in `data-p` or the island, over 10240 bytes. `data-v` and the places of rows are not counted | Count both: `data-v` is written per element and belongs to no single root call |
| N1 | B | `labels[lang]`, where `lang` has a finite union of string literals as its type, captures those fields as one object and leaves the read as written. A further read after the key (`labels[lang].title`) does not narrow more | One slot per field: the browser code would need a table from key to slot |
| N2 | B | A path narrows to the last property read, to any depth, as an instance capture does | First level only: `p.address.city` would ship the address |
| N3 | B | Each captured field is checked as a capture of its own (`SS1131`), so a `Date` field no callback reads is no error | Check the whole item: a table of rows with a `Date` column could not be filtered by name |

### Control bindings

| # | Kind | Decision | Other option, and why it was not chosen |
| - | ---- | -------- | --------------------------------------- |
| C1 | B | State is read back from a control when the binding is the state variable alone and the control has exactly one copy outside every branch. With several such controls the first one is read | Every control: the last one read would win by accident |
| C2 | B | Any other control binding (`checked={plan === "pro"}`, a control in a loop or a branch) is written at attach and at `pageshow`, so that a value the browser restored cannot disagree with the state | Refuse them: a group of radio buttons is the common case |
| C3 | B | `SS1142` is decided by the type of the bound expression: every member of it a string, or every member a number, for `value`; a boolean for `checked`. `null`, `undefined`, a mix of string and number, `any` and `unknown` are refused | Accept `string \| undefined`: the control would show the text "undefined" |
| C4 | B | `value` on an `<input>` whose `type` is written as `checkbox`, `radio`, `button`, `submit`, `reset`, `hidden` or `image` is written by the flush only: the visitor cannot edit it | Read it back anyway: harmless, and bytes for nothing |
| C5 | B | At build time `value` on a `<select>` marks the matching `<option>` as `selected`, and `value` on a `<textarea>` is its text, for any value and not only for state. HTML has no `value` attribute on either. A `<textarea>` with both `value` and children is a build error with no `SS` code | Write the attribute: the page would show the first option until the script runs |
| C6 | B | The state is read after the lookups and before the listeners and the `$client` bodies, in one step that ends in one flush, which runs no effect. The step runs again at `pageshow`: Chromium restores values just before that event and fires nothing else | Read at attach only, as first planned: the browser test on the people page showed the restored search in the control and every row in the table |
| C7 | B | A control bound to a `number` is written only when its number differs, `NaN` being equal to itself | Write it always: `1.` becomes `1` while the visitor types `1.5` |
| C8 | S | With effects, the controls that are only written have a dirty bit of their own | The bit of the state: an effect that reads the state would run again at `pageshow` |
| C9 | B | `value` bound to state on a file input is refused by position | Emit it: setting it throws in the browser |

### `key`

| # | Kind | Decision | Other option, and why it was not chosen |
| - | ---- | -------- | --------------------------------------- |
| K1 | B | `key` is removed from the output on every tag, components included, and is required only on a projected row. A `key` that reads state is refused by position | Require it in every `.map()`: a list the build alone renders has no use for it |

### Structure

| # | Kind | Decision | Other option, and why it was not chosen |
| - | ---- | -------- | --------------------------------------- |
| S1 | S | `$list` in `src/render/list.ts` renders the rows and records their places; it uses `src/render/keys.ts` for `SS2040` and `SS3030`. `$pick` and `$c` in `serialize.ts` narrow and write captures | All in `keys.ts`: the design gives it the key checks only |
| S2 | S | The data of an island reaches the end of the root through a hidden last parameter of the component function with a default value, `$data = $island()`, one object per call | A stack in the render context: an `await` between the two ends would interleave siblings |
| S3 | S | `value` on `<select>` and `<textarea>` is written by `src/render/controls.ts`, which finds the options with `scan.ts` | An HTML parser |
| S4 | S | The projection's browser code is written into the chunk; `src/client/` gains no helper | A shared helper: one component per page is the usual case, and a second file costs a request |
| S5 | S | `onInput` and `onChange` on `<input>`, `<select>` and `<textarea>` type `currentTarget` as that element, in the generated `jsx.d.ts` | Leave `Event`: the example of `SPEC.md` 8.9 does not pass `stato check` |
| S6 | S | Three or more lookups by marker share a local function, and a run whose later statements cannot throw gets no `try`. The table was 1361 bytes without these | Raise the ceiling: not allowed |

### Refused in M4

With a plain error by position, ending "no milestone builds it yet":

- A `.map()` over a derived value that is not a chain of P1, such as `.flatMap()` or a call that returns an array.
- A projection in a position of P3; `hidden` on its row; `key` that reads state; `value` bound to state on a file input.
- A client read of the whole of an array the build cuts before a projection starts from it, or of a state-free `$derived` a projection starts from.

A `.map()` over state is refused with "it arrives in Milestone 5".

## Design

### The chunk

```js
const [people, $o3] = JSON.parse($root.querySelector("[data-d]").textContent);
const $e3 = $root.querySelectorAll("[data-r=abcd3]");
```

and in the flush, under the projection's mask:

```js
const $in3 = new Set(/* the chain */.map(($i) => $e3[$o3[people.indexOf($i)]]));
let $at3 = $e3[0]?.parentNode.firstElementChild;
$e3.forEach(($el) => ($el.hidden = !$in3.has($el)));
$in3.forEach(($el) => {
  while (!$in3.has($at3)) $at3 = $at3.nextElementSibling;
  if ($el !== $at3) $at3.before($el);
  $in3.delete($el);
});
```

`$at3` is always the first visible row that is not placed yet, so a row already in place is not touched and static siblings on both sides stay where they are. The author's callbacks are copied unchanged, because the items in the island keep their field names. `indexOf` makes a flush quadratic in the number of visible rows; with the 2000 rows of `SS3030` that is two million comparisons of pointers, less than the work of moving the rows. An island is looked up with `[...$root.querySelectorAll("[data-d]")].at(-1)` when another component can sit inside the root.

### Shared arrays

A derived projection read more than once in the flush gets a variable `$c_name`, cleared at the start of a pass and filled at the first read: `($c_name ||= $d_name())`. Code outside the flush calls `$d_name()`, so it sees the state as it is. A derived projection read once, in the list itself, is written in place.

## Target files

The rows marked M4 in the design, the M1 to M3 files those rows extend, and the new files of S1 and S3: `src/render/list.ts`, `src/render/controls.ts`, `test/browser/people.spec.ts`, `test/browser/lists.spec.ts`.

## Diagnostics and fixtures

| Code or fixture folder | SPEC section | Notes |
| ---------------------- | ------------ | ----- |
| `SS1130` | 8.8 | Trigger: a key of type `string`. Near miss: a union of literals |
| `SS1142` | 8.9 | Trigger: `string \| null` bound to `value`. Near miss: `string` |
| `SS1300` | 11.1 | Trigger: a row that is a component. Near miss: a host element around it |
| `SS1301` | 11.1 | Trigger: a row with no `key`. Near miss: with one |
| `SS2040` | 11.1 | Project shape. Trigger: two rows with one key. Near miss: distinct keys |
| `SS3020` | 8.8 | Project shape. Trigger: a capture over 10 KB. Near miss: the same data, one field of it read |
| `SS3030` | 11.1 | Project shape. Trigger: 2001 rows. Near miss: 2000 |
| `fixtures/projection` | 11.1 | A chain in two derived constants, an inline chain, static siblings, bindings and handlers in a row, a projection in a branch, a module-scope source |
| `fixtures/data-island` | 8.8 | One component whose instances fall on both sides of 2 KB |
| `fixtures/capture-narrowing` | 8.8 | A computed key, a nested field, a destructured callback, a callback passed by name |
| `fixtures/control-binding` | 8.9 | Text, number, checkbox, select, textarea, a radio group, a control in a branch, with an effect |

## Tasks

Each task writes its tests first.

1. **Decisions.** Record the rows of "Decisions" in `SPEC.md` and the design.
2. **`key` and control bindings.** `analyse/controls.ts`, `render/controls.ts`, the attach steps of C6, `SS1142`.
3. **Narrowing and islands.** Computed keys, `$pick`, `$island`, the reads in the chunk, `SS1130`, `SS3020`.
4. **Projections.** `analyse/lists.ts`, `emit-server/lists.ts`, `emit-client/lists.ts`, `render/list.ts`, `render/keys.ts`, `SS1300`, `SS1301`, `SS2040`, `SS3030`.
5. **Dev and explain.** Islands in hot reload, `SS4004` for a missing island, `?explain`, `stato explain`.
6. **The table and the exit test.** `people-table.tsx`, `people.tsx`, the ceiling, the browser tests on both hosts, parity, the invariant for `data-d`.
7. **Review, gate, documents.**

## Gate

| Check | Expected | Observed |
| ----- | -------- | -------- |
| `npm run verify` | passes | passes on CI, Node 22.18.0 and 24: 1098 unit tests, 685 browser tests |
| The table filters, sorts and paginates, on both hosts | passes | passes in Chromium, Firefox and WebKit |
| The same page without script | every row of the first page readable, no script error | all 12 rows readable |
| Table chunk (25.1) | at most 1200 bytes | 1192 |
| `Counter`, `Tabs`, `AmbientVideo`, `Signup` | 260, 356, 394 and 401 bytes, as in M3 | the same |
| Parity test with the people page | same DOM | same |
| Codes with a trigger and a near miss | 7 of 7 | 7 of 7 |

## Review

A fresh-context readiness review of the first draft reported 12 findings. All were accepted:

1. The island lookup used `:scope>`, which fails for a `<table>` root, where the parser adds a `<tbody>`. It is now a descendant lookup.
2. The union of masks for a shared array was wrong inside a branch. The array is filled at the first read instead, which needs no mask.
3. A move can run a `blur` handler inside a flush, so a projection makes the flush reentrant, as a branch does.
4. What a hidden branch writes was not stated: every row, in source order, none hidden.
5. The compiler passes the island mode to the render, so a chunk with no fallback never meets an island.
6. A module-scope source is captured and not bundled; recorded in `SPEC.md` 8.8.
7. The cost of recomputing for each binding: covered by 2.
8. A `<select>` is written after everything inside it.
9. `value` bound on a file input is refused (C9).
10. A `<textarea>` keeps a leading newline.
11. The first design moved every visible row when one was hidden. Hidden rows now stay in place.
12. A leading link that reads no state is evaluated by the build only.

Three lenses read the finished diff. Every finding below was reproduced, fixed, and given a test:

- **Security.** A secret reached the island through a `$derived` source with no `SS1132`; a nested pattern in a callback shipped the whole nested object; a field named `constructor` wrote to `Object` inside the compiler.
- **Correctness.** Two derived constants in a row made build-only code client code, which shipped every row; a `<select>` root never got its island; a module-scope array read inside its own chain was a second copy; the controls were read after the `$client` bodies, against `SPEC.md` 10.2; a missing array written with `?.` threw at the first flush; a control that is not `type="number"` showed "NaN" while a visitor typed `-5`.
- **Size.** About 40 lines of duplication removed.

One finding became a rule in `SPEC.md` 11.1 instead of code, for the owner to confirm: the item of a row is a copy, so it is never `===` to an item of the projected array.

One final review of the result found, and each is fixed with a test:

- After a list error the rest of the module was judged half analysed, so a missing `key` could be reported as something else.
- `data?.rows` followed by a line break or by a computed key still threw when `data` was missing.
- An array read whole beside a source the build cuts was a second copy and shipped the rows left out. Both that and a read of a state-free `$derived` source are now refused.
- `.sort()` in a derived chain missed `SS1102`; a void root written with a closing tag lost its captures; a `PUBLIC_` variable destructured at module scope was `SS1132`; a number literal key got the wrong fix text for `SS1130`.
- The people page kept seven rows hidden when its script failed to load.

## Walked

| Date | Commit | Walked by | Notes |
| ---- | ------ | --------- | ----- |
| 2026-12-22 | `697b5bd` | Claude, for the owner | From CI run 51119232833. Not walked by a person |
