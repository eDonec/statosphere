# Milestone M6: live props, contexts and stores

- **Written against:** `master` at `f325f96`
- **Approved by the owner:** 2026-12-23, in advance and unread: "plan out the next milestone M6 and build it in one go, I will not be around to answer any of your questions so pick the best defaults and move on, just keep a note of it in the PR". Every row of "Decisions" is therefore a proposal until the owner merges the pull request.
- **Readiness review:** 2026-12-23, 20 findings, all resolved in "After the readiness review" and in `SPEC.md`.

A milestone file never introduces a decision. The questions M6 met are the rows of "Decisions"; each is recorded in `SPEC.md` (section 28.2 and the section it changes) or in the 1.0 design, in the first commits of the branch.

"`SPEC.md` 13.2" is a section of [`SPEC.md`](../../SPEC.md). "The design" is [`docs/designs/statosphere-1.0.md`](../designs/statosphere-1.0.md).

## Objective

M6 lets components share state. Its row in `SPEC.md` 26 is: "Live props, build-time context, live context, stores with `persist`, `version`, `migrate` and `reflect`", with the exit test "`Stepper` and `Badge` meet their ceilings; a configurator and a persisted cart work across pages, with no flash on the theme and a store migration applied".

## Scope

**In:**

- Live props (8.12), with `SS1140` and `SS1141`.
- Build-time context (13.1), with `SS2050`.
- Live context (13.2), with `SS1400`, `SS2030` and `SS2050`.
- Stores (13.3) with `persist`, `key`, `version`, `migrate` and `reflect`, with `SS1420`.
- A store field, a context field and a live prop as the source of a client list (11.2).
- Static components in a client-list row, inlined (11.2).
- The dev server and `stato explain` with all of the above.
- Examples of each in `examples/site` and in the generated bench site, so the build, the edit loop and the stress test include them.

**Out:**

- Handlers across components (28.1, item 4), selectors, derived stores and middleware (13.4): not planned.
- The CSP hash of the `reflect` script: M7, with the rest of the CSP.
- Source packages that declare stores and contexts: M7.

## Open questions this milestone meets

- **28.1, item 4, handlers across components.** Not needed: a child reaches its parent through a live context or a store. `SS1201` stands.
- **28.1, item 9, the reserved prefix.** `data-x` and `data-o` are already reserved. Unchanged.
- **28.1, item 10, live components in branches.** Unchanged: a child written with no `data-c` (P6) may sit in a branch, since it is no live root.

## Decisions

Kind **B**: behaviour, recorded in `SPEC.md`. Kind **S**: structure, recorded in the design.

### Live props

| # | Kind | Decision | Other option, and why it was not chosen |
| - | ---- | -------- | --------------------------------------- |
| P1 | B | `Live<…>` is read where it is the whole type of a property in the component's props type: a type literal, or an alias, an interface or an intersection of those declared in the same module. `Live` inside a larger type of such a property is refused | Follow an imported props type: the child's facts come from its own syntax tree, so that a parent never waits for types. A prop typed elsewhere is `SS1140` at the pass, and works with build-time values |
| P2 | B | A live prop is read by its name in a destructured parameter, renamed or with a default, or as `props.name`. In a component with a live prop, any other use of the props object, and a rest element that would hold a live prop, is refused | Follow the object: a copy of it would not follow the parent |
| P3 | B | A push holds the live props in the order of their declaration, all of them; one the usage does not pass is `undefined`, and the default of the parameter applies to it as it does in the build | Push only what changed: the child could not tell a missing value from an unchanged one |
| P4 | B | The child compares with `Object.is` where the result can be observed, that is when it has an effect or blocks with different masks. A child whose bindings all read the same props writes them again, which changes nothing on the page | Compare always, as 8.12 read: it costs `Badge` a third of its ceiling for no visible difference |
| P5 | B | The initial value of a live prop is captured when a handler, an effect, `$client`, a client function, a list, a binding that also reads other state or a side of a branch whose condition does can read it before a push | |
| P6 | B | A component whose only client code is bindings and branches on its live props is **passive**. An instance none of whose live props gets a live value is written with no `data-c`, no marker and no branch template. Wrapper `<span>`s stay, so the elements are the same in both forms. A component with a client list or a projection is not passive | Count lists too: a list needs its template and row keys, and the case is rare |
| P7 | B | A live value passed to a tag the compiler cannot follow (a tag in a variable, a spread) is refused with no code | `SS1140`: it would name a prop the compiler has not seen |
| P8 | B | The ceilings of `Stepper` and `Badge` count the component's own file. The shared channel has a row of its own in 25.1 | Count it in both: `Badge` would have no bytes left for itself |

### Contexts

| # | Kind | Decision | Other option, and why it was not chosen |
| - | ---- | -------- | --------------------------------------- |
| C1 | S | The build renders from the top down. A component call in JSX is a part of the HTML that is worked out when the HTML is written, not when the call is met; every expression around it is evaluated in place, as before. So a provider's value reaches its children, and the root layout's provider reaches the page | Children as functions: an expression in them would be evaluated later than the author wrote it, and a counter in a loop would render its last value in every row |
| C2 | B | As a result a component whose `children` are never written is never rendered, and children written twice are rendered twice, each with its own `$id`s | |
| C3 | B | `$context` and `$context.live` are the whole initialiser of a `const` at module scope. The provider is written `<Name.Provider value={…}>`, with `value` and children only. `$use(Name)` is the whole initialiser of a `const` at the top level of a component | |
| C4 | B | A live context is read as `const config = $use(Config)` and `config.field`. A pattern is refused, and so is any other use of `config` | Allow `{ size }`: it reads like a constant and could not be assigned |
| C5 | B | The properties of a live provider's `value` are `$state` variables of the component, `{ size }` or `{ size: chosen }`. A component provides each live context once | |
| C6 | B | A component between a live provider's root and its `Provider` element, in the page, has no provider: `$use` there is `SS2050`, even when an outer provider exists | Let it read the outer one: the browser finds a provider with `closest`, and would find the inner one |
| C7 | B | A component that uses a context it also provides reads the outer provider | |
| C8 | B | The id of a live context is six letters of the hash that component ids use, from its module path and export name. In dev it starts with the name | Four letters and the five-letter rule: contexts would enter the id registry for a chance of one in 300 million |
| C9 | B | `SS2030` is reported when a consumer reads a provider whose root is lazy | Report every lazy provider: 10.3 limits it to one with components on the page that use it |

### Stores

| # | Kind | Decision | Other option, and why it was not chosen |
| - | ---- | -------- | --------------------------------------- |
| T1 | B | A store is `export const name = $store(initial, { … })` at module scope, with its options written in place. Anything else is refused | |
| T2 | B | A component reads and assigns `store.field`. Any other use of the store in a component is refused | Allow it in handlers: a function given the store reads fields no dependency names |
| T3 | B | An assignment in a component's client code flushes at the end of the run, first the component itself, then every other reader in the order they attached. An assignment in another module of the site reaches the readers at once | A microtask: the DOM would be stale when a handler returns |
| T4 | B | A component that reads a store or a live context writes those bindings once at attach, before listeners and with no effect: another component, another tab or the visitor's storage may have changed the value | Compare with the build's value: it would have to be captured |
| T5 | B | The stored text is the JSON of `[version, fields]`. Only the fields of the initial value are taken, and one that is missing keeps its initial value. An older version goes through `migrate`, whose result is written back at once. Text that does not parse, a newer version, an older one with no `migrate` and a `migrate` that throws change nothing | |
| T6 | B | A persisted store reads its key again on a `storage` event and on `pageshow`, so a page the browser restores from its back-forward cache shows the current cart | `storage` only, as the table of 13.3 said: a restored page gets no event for what it missed |
| T7 | B | `reflect` writes the attribute by the table of 7.3. Its script is written on every page that renders a component using the store, after the hoisted `<Head>` content and before the stylesheets. A stored value of another version shows the initial value until the store has migrated it | Every page of the site: a page with no live component has no script (17.3) |
| T8 | S | A store is no entry of the client graph. A component imports the module that declares it, and esbuild puts it in a shared chunk when several do | |
| T9 | B | `value` or `checked` bound to a field of a store or a live context alone, or to a live prop alone, is written like any other expression and never read back from the control: the value has another owner. A provider's own state is still read back | |
| T10 | S | Each store and each live context is a channel, `[values, readers]`. The object the author's code holds is a proxy over `values`, so a read stays as written and is always current. A component assigns to `values` and tells the readers after its own flush; an assignment through the accessor tells them at once. A reader is a component's flush, which first compares the fields it reads with the ones it saw | A copy per component: a function of another module, called in the same run, would see the old value |

### After the readiness review

| # | Kind | Decision | Other option, and why it was not chosen |
| - | ---- | -------- | --------------------------------------- |
| V1 | S | A row part is compiled on demand, from the component's module with `?part`, in the client build only. The build renders the component as usual and adds the row's marker to its root; its other elements have no marker and are found by their place (`.children[1]`) | Compile it in both builds, with markers of its own (the first plan): the build would hold two variants of a module and the page more markers. Markers in every static component: a static page would carry them |
| V2 | B | A static component in a row holds no branch, no other component and no statement before its `return`. It is not itself the side of a branch, and a text beside other children is one template literal | Allow them: each needs a further form of the fill, and the author can write the element in the row |
| V3 | S | `needsFlush` is also true for a component that reads or assigns a shared value; stores and contexts declare no local state | |
| V4 | B | An exported `$store` is kept in the client variant although its initialiser is a call, so a store may stand in any module | Refuse one beside a live component |
| V5 | S | A provider keeps its state as locals. The channel's `values` are an object with a getter and a setter per field over them, and the setter marks the provider's bit | Move the state into the channel: the provider's own reads would be longer |
| V6 | S | A reader compares at the start of every pass and after it, so a change made while it runs gives a further pass. It tells the other readers after its last pass, also when an effect threw | |
| V7 | B | A binding on a shared value is left out of `SS4001` | |
| V8 | B | The default of a live prop is a literal | Any expression: it would be client code with captures of its own |
| V9 | B | `reflect` always writes the attribute, with the initial value when nothing usable is stored | |
| V10 | B | The `reflect` script comes only with a component that names the store | Follow imports: every page of a site that shares a module would carry it |
| V11 | B | Bad or missing storage gives the initial value, and the stored text stays until the next assignment | Keep the current value: another tab that cleared the cart would not be followed |
| V12 | B | `load` on an instance written with no script is dropped | |
| V13 | B | A URL that a row fills in a static component is refused on a site with a `base` or with `urls: "file"` | Write it: the build adds the base and the file name to an author's URL, and the browser does not |
| V14 | B | The ownership check of 16.4 is also skipped when every component inside is known to render host elements only | Keep it for every component inside: `Stepper` was 338 bytes against its 300 |
| V15 | B | An optional live prop with no default that client code reads before a push is `SS1131`, as any capture of `undefined` is | |
| V16 | B | `$context(undefined)` counts as having a fallback, and `const { x } = $use(Live)` is refused | |
| V18 | B | An entry of a `style` object that is not one whole declaration is left out of the HTML (7.3). The bug was found in M5 and the owner asked for the fix | Refuse it with an error: the value may come from data at render, and the browser ignores it too |
| V19 | B | A store whose write to storage failed keeps its values in memory, and a failed read changes nothing (13.3) | Reset it at the next `pageshow`: the visitor loses what they just did |
| V20 | B | A store reached through a `const` alias, a barrel or `export { cart }` is the store; through `import * as` it is refused (26) | Refuse all three: a barrel is ordinary code |
| V21 | B | The initial value and `migrate` of every store are client code, so `SS1134` covers them with no live reader (13.3) | Report it only where a component reads the store: `reflect` could publish a build-time secret |
| V22 | B | A row part with a `<tr>` straight in a `<table>` is refused (26) | Count the `<tbody>` the parser adds: the author can write it |
| V23 | B | A row part whose code reaches a `$store` of its own module is refused (26) | Import the store from the module's own chunk: the row would load that whole module. Moving the store to a file of its own costs the author one line |
| V17 | B | An error in a component passed as children that are never written is ignored | Fail the page: the component is not part of it (C2) |

### Rows

| # | Kind | Decision | Other option, and why it was not chosen |
| - | ---- | -------- | --------------------------------------- |
| R1 | B | A static component in a row takes props whose values are plain expressions. It returns one host element, and its body and elements follow the rules of a row. Refused with no code: children or JSX passed to it, a spread, a context, `async` | |
| R2 | S | "Inlined" is a fill function of the component's own, compiled from its module and called by the row's fill with the props | Copy its source into the row: names of its module would have to be renamed, and types belong to its own file |

## Design

### Facts

`analyse/facts.ts` records for each export, from its module's syntax tree: a component's liveness, its live props in order and the imported names it may use as a store or a context; a context, live or not; a store and whether it reflects. `linkFacts` follows re-exports and settles a component whose liveness depends on such a name.

### The model

A live prop, a context field and a store field are state variables, with a bit each, so masks, derived constants and `SS1103` need no new case; the flush does (V3, V6). `StateVariable` gains `origin`: `live`, `context`, `store` or absent. `ComponentModel` gains `channels` (the stores and contexts it uses or provides), `live` props, `passive`, and `passes` (one per child that gets a live value).

### Generated code

```js
// a consumer
const config = $consume($root, "qwerty");
const [$x0, $y0] = config.$;           // cart.$ for a store
let $z0 = config.size;                 // seen, only with masks
const $flush = () => {
  if (!Object.is($z0, $z0 = config.size)) $dirty |= 1;
  …
  if ($out & 1) { $out &= ~1; $y0.forEach(($f) => $f !== $flush && $f()); }
};
$y0.add($flush);
```

### Client helpers

| Module | Exports |
| ------ | ------- |
| `src/client/props.ts` | `push(root, values)`, `receive(root, run)` |
| `src/client/context.ts` | `provide(root, contexts)`, `consume(root, id)` |
| `src/client/store.ts` | `store(values, readers?)`, `persist(initial, area, key, version, migrate?)`, `reflect(shared, attributes)` |

## Target files

Beyond the design's M6 rows: `src/compiler/analyse/parts.ts` (a static component as part of a row), `src/compiler/emit-client/parts.ts`, `src/build/reflect.ts` (the text of the `reflect` script, shared by the build and the dev server), `test/live-props.test.ts`, `test/contexts.test.ts`, `test/stores.test.ts`, `test/browser/shared-state.spec.ts` and `test/browser/configure.spec.ts`. Each is added to the design with its reason.

## Diagnostics and fixtures

| Code or fixture folder | SPEC section | Notes |
| ---------------------- | ------------ | ----- |
| `SS1140`, `SS1141` | 8.12 | `analyse/live-props.ts` |
| `SS1400` | 13.2 | `analyse/context.ts` |
| `SS1420` | 13.3 | `analyse/stores.ts` |
| `SS2030`, `SS2050` | 10.3, 13.1 | `render/context.ts`, project shape |
| `live-props`, `live-props-static-use` | 8.12 | The worked example, and `Badge` with a build-time value |
| `build-context`, `live-context` | 13.1, 13.2 | The examples of the spec |
| `store`, `store-persist` | 13.3 | |
| `client-list-parts` | 11.2 | A static component in a row |

## Tasks

1. The decisions in `SPEC.md` and the design.
2. Rendering from the top down (C1), with every fixture of M0 to M5 giving the same HTML.
3. Build-time context and the server side of live context.
4. The client helpers, under their ceilings.
5. Stores on the server and in the client build, and `reflect`.
6. Facts, live props, `Stepper` and `Badge`.
7. Live contexts and stores in client code.
8. Static components in rows.
9. The dev server, hot reload and `stato explain`.
10. The reference site and its browser tests, on both hosts.
11. The bench site.

## Gate

| Check | Expected | Observed |
| ----- | -------- | -------- |
| `npm run verify` | green | Locally on Windows, each leg: build, check and lint clean; `npm test` 1498 passed, 2 skipped; Chromium and Firefox 536 passed; WebKit fails on the media page only, as on `master` (see Walked for CI) |
| `Stepper`, `Badge` | 300, 150 bytes | 251, 121 |
| `props`, `context` helpers | 150, 150 bytes | 145, 135 |
| `store` helper, without and with `persist` | 250, 500 bytes | 133, 497 |
| `Counter`, `Tabs`, `AmbientVideo`, `Signup`, the table, `reconcile`, `safeUrl`, `$resource` | their sizes of M5 | Unchanged |
| The configurator: a choice in one component shows in the others | both hosts | Passes, `configure.spec.ts` |
| The cart: added on one page, shown on the next, in another tab and after Back | both hosts | Passes, `shared-state.spec.ts` |
| The theme: `<html>` has the stored value before the first paint | both hosts | Passes, `shared-state.spec.ts` |
| A cart stored by version 1 is migrated | both hosts | Passes, `shared-state.spec.ts` |
| `npm run bench`, on an idle machine | the targets of 25.3, and the full build under 5 s (the owner's limit) | Full build 2.8 s and cold start 1.5 s: met. **Edits: 313 ms at the 95th percentile, 349 with plugins, against 300: not met.** `master` on its own bench site gave 290 and 336 on the same machine. The new site puts the component the bench edits inside ten live components, and an edit analyses each of them again |

## Review

**Three lenses, 2026-12-23**, by agents that had not written the code, on a green tree:

| Lens | Result | What changed |
| ---- | ------ | ------------ |
| Correctness | 11 faults, 3 critical, each reproduced | All fixed, each with a test in `shared-edges`: a live child not found beside three lookups, a branch on a shared value built with the wrong side, store fields left out of `SS1103`, stores missed through barrels and shadowed names, and seven more (V19 to V22) |
| Security | 7 findings, 3 high | Four fixed: a store only client code reaches was shipped uncompiled, one that read `process.env` was not refused, a stored object stopped `reflect`, a `<style>` in a row part. Three are for the owner, below |
| Over-engineering and bytes | 10 items | All applied |

**Final review**, one pass over the finished diff: seven findings. Six fixed, with the comments that repeated the code removed; the seventh, a stored version that is not a number, is stated in 13.3, because the check does not fit the ceiling of `persist`. Fixing the provider's setter showed one more fault, a provider that assigns nothing itself never updated, also fixed.

**For the owner**, not changed:

- `to`, `from`, `by` and `values` of `<set>` and `<animate>` can put a `javascript:` URL into the `href` of an SVG link. Older than M6; 21 does not list them.
- The fields of a stored value are not checked against the types of the initial value.
- `process.env` read by a plain `.ts` module that client code imports is not `SS1134`. Older than M6.

## Walked

| Date | Commit | Walked by | Notes |
| ---- | ------ | --------- | ----- |
| 2026-12-23 | `bb2297a` | Claude Code, for the owner, who was away | The exit test passes on CI (run 51326405816, Node 22.18.0 and 24): 997 browser tests in the three engines and on the three hosts, and `npm test` with no failure. The local browser run fails 59 WebKit tests on the media page of M3, which CI passes. The 300 ms edit target of the bench is not met on the new bench site and waits for the owner |
