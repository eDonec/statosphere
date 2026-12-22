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
| P4 | B | The island holds the row data in the order of the source array, and beside it the order in which the build wrote the rows. `SPEC.md` 11.1 said "in the same order as the rows" | Row order alone: a filter with no sort, and a sort with ties, must see the source order, or the browser gives another order than the build |
| P5 | B | The index of a projected row is its position in the page as built, and never changes. Rows hidden at build continue the count | The current position: row content is build-time only, so `{i + 1}` written as text would disagree with the same `i` in a binding |
| P6 | B | A source that holds the same value twice is `SS2040`, like a repeated key, because the browser finds a row through its item | Pair equal values by position: two equal strings cannot be told apart after a sort |
| P7 | B | `hidden` on a projected row is refused by position: the projection owns it | Combine both: two writers of one attribute, whose order would matter |
| P8 | B | A field of the row is captured when a `.filter()` or `.toSorted()` callback written in place reads it. The whole item is captured when a callback is passed by name, uses the item as a whole, or when client code uses the projected array other than through `.length`, a further chain or the projection itself | Refuse those: the author would have no way to call a shared predicate |
| P9 | B | A flush moves only rows that are out of place, walking from the first row. A moved row loses the focus inside it, as any moved node does | Restore the focus: `reconcile` settles it for all lists in M5 |
| P10 | B | A derived constant that is a projection is computed at most once per flush and every binding of that flush reads the result. Handlers, effects and client functions recompute it at each read, as 8.11 asks ("reads are current") | Recompute in every binding, as for other derived constants: 11.1 says they share one array, and a sort of a thousand rows per binding is a real cost |

### Data islands and captures

| # | Kind | Decision | Other option, and why it was not chosen |
| - | ---- | -------- | --------------------------------------- |
| I1 | B | The limit is 2048 bytes of UTF-8 JSON, measured for each instance at render | Per component: one large instance would move the small ones too |
| I2 | B | A chunk looks for an island only when it may have one: always with a projection, and as a fallback when the type of an instance capture has no bound on its size (it holds a `string` or an array). Numbers, booleans, `null` and literal types never do | The fallback in every chunk with captures: `Counter` would miss its ceiling for a case it cannot reach |
| I3 | B | With a projection, all instance captures go in the island, so the chunk reads one place | Small ones in `data-p` beside it: two reads and more bytes |
| I4 | B | The island is the last child of the root. A root that cannot hold a `<script>` (a void element, `<textarea>`, `<title>`, `<option>`, `<colgroup>`, `<style>`, `<script>`, `<iframe>`, `<noscript>`, SVG, MathML), or whose whole text is a binding, keeps `data-p` at any size | Refuse large captures there: `data-p` works at any size |
| I5 | B | `SS3020` counts the JSON of the root, `data-p` or island, over 10240 bytes. `data-v` is not counted | Count both: `data-v` is written per element and belongs to no single root call |
| N1 | B | `labels[lang]`, where `lang` has a finite union of string literals as its type, captures those fields as one object and leaves the read as written. A further read after the key (`labels[lang].title`) does not narrow more | One slot per field: the browser code would need a table from key to slot |
| N2 | B | Fields are narrowed through plain object types, to any depth. A path that reaches another kind of type is captured whole from there | First level only: `p.address.city` would ship the address |
| N3 | B | Each captured field is checked as a capture of its own (`SS1131`), so a `Date` field no callback reads is no error | Check the whole item: a table of rows with a `Date` column could not be filtered by name |

### Control bindings

| # | Kind | Decision | Other option, and why it was not chosen |
| - | ---- | -------- | --------------------------------------- |
| C1 | B | State is read back from a control when the binding is the state variable alone and the control has exactly one copy outside every branch. With several such controls the first one is read | Every control: the last one read would win by accident |
| C2 | B | Any other control binding (`checked={plan === "pro"}`, a control in a loop or a branch) is written once at attach, so that a value the browser restored cannot disagree with the state | Refuse them: a group of radio buttons is the common case |
| C3 | B | `SS1142` is decided by the type of the bound expression: every member of it a string, or every member a number, for `value`; a boolean for `checked`. `null`, `undefined`, a mix of string and number, `any` and `unknown` are refused | Accept `string \| undefined`: the control would show the text "undefined" |
| C4 | B | `value` on an `<input>` whose `type` is written as `checkbox`, `radio`, `button`, `submit`, `reset`, `hidden`, `image` or `file` is written by the flush only: the visitor cannot edit it | Read it back anyway: harmless, and bytes for nothing |
| C5 | B | At build time `value` on a `<select>` marks the matching `<option>` as `selected`, and `value` on a `<textarea>` is its text, for any value and not only for state. HTML has no `value` attribute on either. A `<textarea>` with both `value` and children is a build error with no `SS` code | Write the attribute: the page would show the first option until the script runs |
| C6 | B | The state is read after the lookups and before the listeners. The one flush runs after the `$client` bodies and, when the component has effects, is the flush that runs them for the first time | Two flushes at attach |

### `key`

| # | Kind | Decision | Other option, and why it was not chosen |
| - | ---- | -------- | --------------------------------------- |
| K1 | B | `key` is removed from the output on every tag, components included, and is required only on a projected row. A `key` that reads state is refused by position | Require it in every `.map()`: a list the build alone renders has no use for it |

### Structure

| # | Kind | Decision | Other option, and why it was not chosen |
| - | ---- | -------- | --------------------------------------- |
| S1 | S | `$list` in `src/render/list.ts` renders the rows and `$order` gives their order; both use `src/render/keys.ts` for `SS2040` and `SS3030`. `$pick` and `$c` in `serialize.ts` narrow and write captures | All in `keys.ts`: the design gives it the key checks only |
| S2 | S | The data of an island reaches the end of the root through a hidden last parameter of the component function with a default value, `$data = $island()`, one object per call | A stack in the render context: an `await` between the two ends would interleave siblings |
| S3 | S | `value` on `<select>` and `<textarea>` is written by `src/render/controls.ts`, which finds the options with `scan.ts` | An HTML parser |
| S4 | S | The projection's browser code is written into the chunk; `src/client/` gains no helper | A shared helper: one component per page is the usual case, and a second file costs a request |

### Refused in M4

With a plain error by position, ending "no milestone builds it yet":

- A `.map()` over a derived value that is not a chain of P1, such as `.flatMap()` or a call that returns an array.
- A projection in a position of P3; `hidden` on its row; `key` that reads state.

A `.map()` over state is refused with "it arrives in Milestone 5".

## Design

### The chunk

```js
const [people, $o3] = JSON.parse($root.querySelector(":scope>[data-d]").textContent);
const $e3 = $root.querySelectorAll("[data-r=abcd3]");
let $rows3 = [...$e3];
const $row3 = new Map($o3.map(($i, $n) => [people[$i], $rows3[$n]]));
```

and in the flush, under the projection's mask:

```js
const $in3 = new Set(/* the chain */.map(($item) => $row3.get($item)));
let $at3 = $rows3[0];
$rows3 = [...new Set([...$in3, ...$rows3])];
$rows3.forEach(($el) => {
  $el.hidden = !$in3.has($el);
  if ($el === $at3) $at3 = $at3.nextElementSibling;
  else $at3.before($el);
});
```

`$at3` is always the first row not yet in place, so the walk never leaves the block of rows and static siblings on both sides stay where they are. The author's callbacks are copied unchanged, because the items in the island keep their field names.

### Shared arrays

A derived projection read by more than one binding gets a variable `$c_name`, set at the start of a pass under the union of the masks of everything in the flush that reads it, enclosing branches included. The function `$d_name` is emitted only when code outside the flush reads it.

## Target files

The rows marked M4 in the design, the M1 to M3 files those rows extend, and the new files of S1 and S3: `src/render/list.ts`, `src/render/controls.ts`, `test/browser/people.spec.ts`, `test/browser/lists.spec.ts`.

## Diagnostics and fixtures

| Code or fixture folder | SPEC section | Notes |
| ---------------------- | ------------ | ----- |
| `SS1130` | 8.8 | Trigger: a key of type `string`. Near miss: a union of literals |
| `SS1142` | 8.9 | Trigger: `string \| undefined` bound to `value`. Near miss: `string` |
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
| `npm run verify` | passes | |
| The table filters, sorts and paginates, on both hosts | passes | |
| The same page without script | every row of the first page readable, no script error | |
| Table chunk (25.1) | at most 1200 bytes | |
| `Counter`, `Tabs`, `AmbientVideo`, `Signup` | 260, 356, 394 and 401 bytes, as in M3 | |
| Parity test with the people page | same DOM | |
| Codes with a trigger and a near miss | 7 of 7 | |

## Review

To be filled.

## Walked

| Date | Commit | Walked by | Notes |
| ---- | ------ | --------- | ----- |
