# Code notes

Source files carry almost no comments; when a rule here changes, change it here.

This file holds every rule, gotcha and invariant that would otherwise be a long code comment.
A source file may carry a comment of one or two lines where it is really needed, such as the source of a hand-kept table; anything longer belongs here.
A note is never hidden in code as an exported string or any other construct that exists only to hold it.
`SPEC.md` binds behaviour, `docs/designs/statosphere-1.0.md` binds structure and the current milestone file holds the tasks; this file records how the code has to behave to stay inside them.
It never restates the spec: a bullet here is something a reader of the code needs and the spec does not say.
Editing `biome.json`, `lint-rules/**`, `test/invariants.test.ts`, `test/sizes.test.ts` or `test/lint-rule.test.ts` without touching this file trips the `check-code-notes` Stop hook.
New invariants go through the `add-invariant` skill.

How to read and edit it: each `##` section is a part of the package, split into `###` topics as it grows.
A bullet holds one rule and names the file or symbol it explains; each sentence sits on its own line, so a diff or a blame shows one sentence.
An invariant's bullet has the form `<Rule>. Why: <failure prevented>. Enforced by <rule/test> (<file>); guarded by <test file>. Exceptions: <paths> | none. Source: SPEC <section> | design, "<heading>".`
Terms are defined in `SPEC.md` section 3.

## Config and CLI

- `src/config/load.ts` bundles the config file on its own with `packages: "external"` into `node_modules/.cache/statosphere/` under the project root.
  `statosphere` and every other package then resolve from the project's own `node_modules`, and relative imports are bundled in.
- Each bundled config file is named by the code's hash, the process id and a load counter, and is removed in a `finally` after the import.
  Two loads at once never share a file, and a repeat load is never served from Node's module cache.
  It is a temporary file, not build output, so it does not affect byte-identical output.
- An option a later milestone builds is compared with `isDeepStrictEqual` against `defaults()` in `src/config/validate.ts`.
  When its milestone arrives, it moves from the `later` table to `checks`.
- The shapes of `csp` and `budgets` in `src/config/define.ts` are provisional until their milestones, because `SPEC.md` 5.3 does not give them; only the default is accepted until then.
- `validateConfig` refuses a `base` that does not start with `/` and an `assetsDir` that is empty, absolute on either platform, or has a `..` segment.
  The checks that need the project root are `checkFolders(config, root, configFile)`, which `loadConfig` runs after `validateConfig`: `outDir` must not resolve to the root or a folder above it, nor be or hold `srcDir`, `publicDir` or the config file, because the build swaps `outDir` whole and removes the old one.
- `projectOf(cwd, config)` in `src/cli/commands/build.ts` gives the project root for every command: the folder of `--config` when given, otherwise the current folder.
- `src/cli/main.ts` exports `main(argv, io)` for tests and runs itself only when the real path of `process.argv[1]` is this module, because npm's bin links on Unix are symlinks.
- `compileSite` in `src/cli/commands/check.ts` is the one path `stato check` and `stato explain` take through the compiler: the server build, then the client build, with no render.
  It prints every diagnostic and returns `undefined` on an error, in any module of the site, because the five-letter ids are settled only in a build without errors.
  Only `check` asks for TypeScript's own errors (`types: true`), and those already hold a syntax error, so the syntax error of the server build is printed only without them, in the form `stato build` gives it.
- `stato explain` prints the parts on standard output and everything else on standard error.
  The `server` part is `ServerBuild.codes`, the text the plugin handed to esbuild, and the `client` part is `emitClient` on the same model, so both hold the whole module, its other components included.
- `stato explain` knows only the modules the server build loads, so a component no page reaches is an unknown name.
  Two components of one name in one file have one `<file>#<name>`: it is listed once, and explaining it gives the first in source order with a note on standard error that the name is declared again.
- Under `markers`, a text wrapper shows as `span`, a side of a branch that is a component shows that component's name, and what the root carries is not listed, because the root has no marker.
  Under `captures`, line breaks in an expression become one space, and the slots of `iteration` captures start at 0 for each marked element.
- `load` is the one option whose object is merged key by key with its default, because SPEC 10.3 gives each of the two keys a default of its own.
  A margin takes `px` and `%` only, and a bare `0` is refused, because Chromium 159 and Firefox 159 both throw on `0` and Firefox throws on `cm`, and a throw would stop the page entry.

## Types

- `src/types/` is excluded from `tsconfig.json`: `index.d.ts` re-exports `dist/index.d.ts`, and as a build input it would make `tsc --build` refuse to overwrite its own output (TS5055).
- `src/types/imports.d.ts` is a global script too, referenced by `index.d.ts`: it declares `*.css` and one module per asset extension the plugin loads (`assetExtensions` in `plugin.ts`), and the two lists must change together.
  Without it TypeScript 7 reports TS2882 for a side-effect CSS import, which `stato check` would print for every site.
- `src/types/jsx.d.ts` and `runes.d.ts` are global scripts, so `declare namespace JSX` is the one namespace in the repository; TypeScript finds the JSX types there because `statosphere/jsx-runtime` (`jsx-runtime.d.ts`) only references `jsx.d.ts` and exports nothing.
- Regenerate `src/types/jsx.d.ts` with `node scripts/gen-jsx-types.ts` (an output path may be given) whenever the `typescript` version changes; `test/fixtures.test.ts` compares the checked-in file with a fresh run byte for byte.
  The generator opens a session on a throwaway project in the OS temp folder with `lib: ["esnext", "dom"]` and reads `lib.dom.d.ts` from `session.files()`, because `scripts/` may not import `typescript`.
- Every entry of `scripts/jsx-attribute-exceptions.ts` must still match `lib.dom.d.ts`: a removal names `Interface.property` as the DOM library declares it, and the generator fails on an entry that matches nothing, so a new TypeScript version cannot leave the table silently stale.
- Every generated attribute has the type `Value` (string, number, boolean, `null` or `undefined`), because SPEC 7.3 gives a meaning to each of them on every attribute kind; only `class` and `style` have their own types, from the `types` table.
- `Children` in `src/index.ts` is the union of everything SPEC 7.4 renders, not `Html`, because TypeScript checks a JSX child by its own type: `<Card>text</Card>` passes a `string` to `children`. At run time a component's `children` is always what `$h` returns, an `Html` whose text may be written later.
- `on*` handlers come from `HandlerEvents` in `jsx.d.ts`, one member for each event of the DOM library's `ElementEventMap` and `GlobalEventHandlersEventMap`; `Handlers<Target, Events>` maps it to optional attributes, with and without `Capture`, and is added to each tag in `IntrinsicElements`, not to the attribute interfaces, because several tags share one of those.
  The library names events in lower case, so `eventNames` in `jsx-attribute-exceptions.ts` holds the camel-case names; the generator fails when the library has an event the table lacks, or the reverse.
  `eventTypes` overrides a type the library gives wrongly for a listener on an element: `error`, `abort`, `progress` and `resize` are plain `Event`s there, and `command` and `pointerrawupdate` have types of their own. `input` keeps the library's `InputEvent`, though a checkbox or a `<select>` sends a plain `Event`, so that `(e: InputEvent)` passes. `videoEvents` gives `resize` to `<video>` alone, the one element that receives it. `unheardEvents` leaves out the `webkit*` names, which never fire in lower case. The window's events in `HTMLBodyElementEventMap` are left out too: only the `onhashchange` attribute of `<body>` forwards to the window, not `addEventListener`.
  `Handler` is written as a method type, `{ handle(event: …): void }["handle"]`, because TypeScript compares method parameters both ways: a handler typed `(e: SubmitEvent) => void` or `(e: Event) => void` then passes `stato check`.
  SVG and MathML tags have open attributes, so a misspelt handler there is not an error.
- The global `with` of a behaviour is declared on `Function`, not `CallableFunction`, because TypeScript reads a function's members from `Function` when `strictBindCallApply` is off.
  Its `this` type is what limits it to functions that take a root, and `NoInfer` keeps the props argument from widening the behaviour's own type.

## TypeScript session

- `session.types` sends every node it is given in one `checker.getTypeAtLocation(nodes)` call, which the API sends as one `getTypeAtLocations` request.
  Every call of the API is a message to the compiler's child process, so analyse collects all the nodes of a module it needs types for and asks once; a loop of one-node calls is the cost the session exists to avoid.
  The nodes of one call come from one file, and the error after a second failure names that file.
- `openSession` opens the project on the first call that needs it, not when it is created, so a compiler that fails to start fails that call, which then names its file.
- A dead child process shows as an `Error` whose `code` is `"EPIPE"`, on the next request and also on `api.close()`. On Linux the code is `"EBADF"` once Node has noticed the exit and closed the pipe, which is what a crash between two edits gives; `isProcessExit` takes both. The compiler ignores `SIGTERM` there, so a test that ends it sends `SIGKILL`.
  The session then closes the old API, ignoring that error, builds a new one with `createApi`, reopens the project and repeats the request once (`run` in `session.ts`).
  A second `EPIPE` on the same request throws an error naming the file of `tree`, the file of the nodes of `types`, every file of `changed`, or the `tsconfig.json` for `files`, so a file that always crashes the compiler cannot loop.
- Nodes belong to the process that parsed them.
  The session records the `generation()` of each tree it returns; when `types` is given nodes of a tree from an earlier generation, it takes the file's current tree and finds each node by kind, `pos` and `end`.
- A `Type` cannot be moved to a new process the same way, so `typeToString` on a type fetched before a restart restarts the compiler and throws an error that asks for the types again.
- `changed` calls `snapshot.update({ fileNotifications: { changed }, ensurePrograms: true })` and then disposes the old snapshot, because the child process keeps every snapshot that is not disposed.
  Trees and types fetched before `changed` are stale; ask for them again.
  Its second argument lists added and removed files: with any, the session sends `invalidateAll`, because TypeScript 7.1's `created` and `deleted` lists leave a new file out of the project.
  A change to one file updates the types of the files that import it, because the update rebuilds the whole program.
- A type's `id` is unique within one program only: the program after `changed` numbers its types from the start again, as a new process does, and often gives an old id to another type.
  `generation()` therefore rises by one on each `changed` that names a file as well as on each restart, and anything kept by type id is dropped when it changes.
  Without that, `stato dev` now and then answered for a type of the edited program with what it knew of another type of the program before, and refused a correct edit.
- `session.declarations(nodes, ownFile)` is one `api.batch` of `checker.getSymbolAtLocation(nodes)` and one `getShorthandAssignmentValueSymbol` per shorthand property name among the nodes, sent as one request; a shorthand `{ count }` gets the symbol of the value it reads, not of the property it declares. Each declaration handle carries its file and node kind with no further request, and only a handle in `ownFile` is resolved to offsets (`getStart` and `end`), because resolving one in `lib.dom.d.ts` fetches that whole file.
  `DeclarationSite.file` and `TypeProperties.declaredIn` are the compiler's path keys: forward slashes, and lower case on a file system that ignores case, so compare them with `SourceFile.path` or after lower-casing, never with a path built by `node:path`.
- The calls that take a `Type` (`typeToString`, `unionMembers`, `properties`, `elementTypes`) are not repeated after the compiler exits, because a type cannot move to the new process: they restart it and throw an error that asks for the types again, and `generation()` has then risen by one.
  Measured on 7.1.0-beta: `unionMembers` is one request for a union and none otherwise, `properties` is five (properties, their types in one batch, call signatures, construct signatures, the type's symbol) and `elementTypes` is two for an array (`isArrayType`, `getTypeArguments`), one for a tuple and none for a type that is not a reference.
- `createQueries` (`queries.ts`) remembers what it fetched by type id and drops it all when `session.generation()` changes; the verdict methods read only what `prime` fetched and throw for a type that was not primed, so no rule can cost a request per node by accident.
  `Html` is the object type declared in the package's own `dist/render/html.d.ts`, found from `import.meta.url`, which gives the same file from `src/compiler/ts/` and `dist/compiler/ts/`; a class type is refused like any value JSON cannot hold (SPEC 8.8), and a TypeScript library file is one named `lib.*.d.ts`.
  `holdsHtml` is true for every verdict but `yes`, because a `no` may come from a type the walk does not look inside (an intersection, a type parameter, a fourth level, a library or signature type).
- The TypeScript 7.1 API returns file names with forward slashes (`C:/Users/...` on Windows), whatever form the path was given in.
- `nodes.ts` re-exports `Node` and `SourceFile` from `typescript/ast`, so the rest of `src/` names syntax types without importing `typescript`.
- A component function (`isComponentFunction` in `nodes.ts`) is a function declaration, arrow function or function expression whose body holds JSX and that is named with an upper-case first letter; a function expression or arrow takes the name of the variable it initialises.
  In a page module (`pageModule: true`) the default export is a component whatever its name.
  Its body holds JSX when a JSX element, self-closing element or fragment appears anywhere in it, nested functions included, so `return ok && <p />`, `const body = <p />; return body;` and `return items.map((item) => <li>{item}</li>)` are all components.
- `runeOf` in `nodes.ts` names the rune of a call whose callee is a rune identifier or a property of one, so `$ref.all()` is a call of `$ref`.
  It reads syntax only: a local variable named like a rune is still a rune, because runes are compiler keywords (SPEC 3).

## Analyse

- `refuseNamed` in `analyse/index.ts` makes one walk in source order and throws a plain `Error`, with no `SS` code, at the first refused node, so a module with several refused constructs reports the first one.
  It takes the place of M0's `refuseLaterFeatures` and keeps its rune detection by `runeOf`.
  `$id` and `$dev` are not refused, and neither is a spread attribute, except where `analyse/spreads.ts`, `lists.ts` and `parts.ts` say so.
- Every named refusal goes through `refuse(work, node, what)` in `analyse/index.ts`, so the text has one form; refusal 9 alone throws its own text, "A declaration named `$x` is not compiled: names that start with `$` are reserved for the compiler in a module with a live component.", because no milestone lifts it.
  `test/analyse.test.ts` holds one case for each, with the exact location.
- `analyse` returns as soon as a step reports an error, so one mistake does not cascade into other codes; the plugin and `test/helpers/emit.ts` then pass `model: undefined` to `emitServer`, which compiles the module as M0 did and still reports `SS1010` and `SS1011`.
- Request A (`session.declarations`) is one call over every identifier of the module that `identifiersIn` returns (types, property names and declaration names left out), not only the candidates the milestone lists, because module-scope reach needs the names inside reached module-scope statements and a second request per module is not allowed.
  A declaration is in the module's own file exactly when its `DeclarationSite.start` is defined; a declaration in a file under `/@types/node/` is the class `node`, and so is a name imported from a `node:` specifier (`isNodeModule` in `captures.ts`).
  A name imported from a bare built-in name such as `events` is `bundled`, because an installed package of that name may satisfy it (SPEC 8.8); the client build decides.
- `regionOf` in `classify.ts` gives the part of a component a node sits in: an inline handler, the function of a `$effect` or `$client` call (`lifecycle`), a body function, a JSX expression, a `$derived` or `$state` argument, or a top-level statement of the body, and whether a function boundary lies between.
  A JSX expression is client code only when it is a binding, that is when it reads state or a derived constant, directly or through body functions it calls.
  A `style` object literal of plain entries is client code only in the entries that read state (`BindingSyntax.parts`, set by `styleParts` in `classify.ts`), because only those get a statement; `isClientRegion` takes the node so a read in another entry is server code and is not captured.
- A use of state in a position the allow-list rule does not list, and that no `SS` code or named refusal covers (state read in a server-only body function, or in another state's initialiser), is refused with `refuse(...)`, "A read of `<name>` in this position", ending "is not supported." (D44).
  The same ending covers a text binding whose parent is neither a host element nor a component (a fragment), and client code that reads a name imported from `statosphere` other than through `raw()`, which is `SS1031`.
- `SS1104` and `SS1105` also cover a derived constant read where state may not be read; `SS1100` also covers a `$state` declared with a destructuring pattern, whose fix names `value`, and a `$state` or `$derived` call inside no component function (module scope, or a function that is not a component, such as a lower-case one that returns JSX), found by `readState` in one walk of the module.
- An `on*` attribute on a host element inside no component function is refused by `refuseOutsideHandlers` in `analyse/index.ts`, "An `<name>` handler outside a component function", ending "is not supported.", right after the components are found.
- `checkPositions` in `classify.ts` runs `checkBindingRegion` (outside the `return`, a `.map()` source, a JSX expression that holds JSX and is not a branch, a component attribute) on a read of state, on a read of a derived constant whose mask is not zero and on a call of a body function whose closed `reads` mask is not zero, whenever it sits in a JSX expression, so reading state through either is refused where reading it directly is.
- A client function may be named as a value in client code, which also makes the named function client code; in code the build evaluates it is refused (`checkPositions` in `classify.ts`), except as the whole value of an `on*` attribute of a component, which gives it as a handler (`findGiven` in `events.ts`). A body function no client code reaches may still be passed as a value in server code.
- A body function is a client function when a handler, a binding, a derived constant client code reads or another client function calls it by name; `markClientCode` in `classify.ts` walks outwards from the handlers and bindings, marks each function it reaches and records every read of a derived constant it meets, then walks that constant's initialiser in turn.
  Its `reads` and `assigns` masks are closed over the functions it calls; `settleMasks` repeats the function and derived masks until neither changes, because a derived constant may call a client function and a client function may read a derived constant.
- `regionOf` starts at the node itself, so a bare name as the whole argument of `$state(n)` or `$derived(n)` is in that rune's region, not in the body statement around it.
- A derived constant's `reads` lists each read in client code with the index of the name it reads and whether it is a shorthand property; `inlined` is set when there is one read and it lies inside a binding expression or a condition of a branch, except on a `many` element with loop locals (an index or an iteration capture), where the pasted initialiser could read a loop local of the same name. `setInlined` runs after `numberMarkers` for that reason.
  A derived constant nothing in client code reads has no reads, so its initialiser is server code only and captures nothing.
- `ComponentModel.assignments` (`runs.ts`) lists each state assignment in client code with the bits it sets and its `form`; a `for…of` or `for…in` whose head assigns state has the form `loop` and its body as `value`, because it cannot be wrapped as an expression.
  `late` says the right side holds a call or an `await`, during which a flush can clear the bit, so the bit is set after the assignment. `interrupted` says the right side can assign the same state itself, so the new value is computed into `$old` before the comparison.
- A client function declared in a statement with several declarators gets `keyword` (`const`, `let` or `var`) and the declarator's own range as `declaration`; with one declarator `keyword` is `undefined` and the range is the whole statement, as before.
- `planFlush` merges adjacent bindings of equal mask into one block; when every binding has the same mask the plan is one block with mask `undefined`, which means no dirty variable, unless an effect reads state or the flush is `reentrant`: both need the bits.
- A text binding that is the only child of a host element binds that element. One mixed with other children, or a direct child of a component, binds a wrapper: its `MarkedElement` has `wrapper: true` and the `{…}` expression's range as `opening`, and its syntax element in the work record is the `JsxExpression`.
  A text binding that needs the wrapper is refused in `findBindings`, "A text binding that needs a `<span>` wrapper in `<tag>`" with the parent's tag, when `isHtml` from `markers.ts` says it sits inside `<svg>` or `<math>` up to the component's root, or when its parent is `option`, `textarea` or `title` (SPEC 8.6); its cases sit beside the `srcdoc` case.
  `findBindings` re-targets the `BindingSyntax` record itself, so the loop index and the iteration captures of its reads are keyed by the wrapper too, and a wrapper in a loop carries `data-i` and `data-v` like any marked element.
- `SS1030` is checked in `findBindings`: a binding inside an element whose tag is a local name of `Head` imported from `statosphere`. `headImportNames` moved to `ts/nodes.ts` so analyse and emit-server share it; it and the `raw` check of `SS1031` read the same `statosphereImports` list.
- `!`, `as`, `satisfies` and `<T>` around a name are skipped wherever parentheses are (`isWrapper` in `ts/nodes.ts`, used by `assignmentOf`, `isCallee` and `SS1102`), so `count! += 1` is an assignment and `rows!.push(2)` a mutation.
- A handler is direct when its event is in `nonBubblingEvents`; when it has the `Capture` suffix (not `onGotPointerCapture` or `onLostPointerCapture`, which are events); when its body uses the event parameter other than as `e.<member>` (a call of `stopPropagation` or `stopImmediatePropagation`, a destructuring, an alias, an argument, an array or object entry and `e["x"]` all count); when it names a client function; when its event parameter is a destructuring pattern; or when its element contains, or is contained by, another element handling the same event.
  `ComponentSyntax.direct` holds those, and `delegateLoops` never delegates one. `parameter` is the parameter as written, without its type; `currentTargets` are the ranges of `<parameter>.currentTarget`.
- `Handler.passive` is set only for the events of `passiveEvents`, by `mayPreventDefault` in `events.ts`, which reads the inline handler or the client function it names: `e.preventDefault`, an assignment to `e.returnValue`, any use of the event other than as `e.<member>`, a destructured event and a read of `arguments` all make it false.
  The event is the first parameter that is not a TypeScript `this` parameter (`eventName`), for this rule and for the one on direct listeners.
  It is not the test for a direct listener: `stopPropagation` makes a handler direct and leaves it passive, and `preventDefault` leaves it delegated.
- `Handler.fired` holds the conditions of SPEC 9.2 on the element, from `firedEvents` in `html-tables.ts`, or `undefined`. `firedTest` answers `false` for "no such test", because `undefined` from `oneAnswer` means `SS1013` was reported.
- An inline handler is spliced unless it is a function expression, an `async` arrow, or a block with a `return`, a `var` or a function declaration (`spliceable` in `events.ts`).
  A client function called from server code that assigns state is `SS1101` at the call, a derived initialiser included (D36).
- `findRuns` in `runs.ts` lists the functions that flush by themselves: every function nested in client code that can assign state, and every `async` function with an `await`. Its masks are a function's own (`BodyFunction.run`), stopping at nested functions, because those flush; the closed `assigns` mask stays for `SS1101`.
  An `async` function with an `await` flushes itself, so its callers count it as assigning nothing. One with no `await` runs like a synchronous function and leaves the flush to its caller.
- A run gets `try … finally` only when `evaluatesAfter` finds something evaluated after one of its assignments. It walks up from the assignment and says yes for every parent it does not know, loops and calls included, so a missing case costs bytes and never a flush.
  A later statement does not count when it is a plain assignment to state of a literal, a name already held, or a `!`, strict comparison or conditional of those (`cannotThrow`), because nothing in it can throw.
  An assignment anywhere in a `try` statement with a `finally` counts too, the `finally` block included: once that block ends, a `return` or an error it interrupted goes on, and what is written after the statement is not reached.
  An `await` flushes first only when an assignment can come before it, in the text or through a loop around both.
- The value of a nested arrow function's expression body is passed through the flush (`$flush(<value>)`) unless a callback-discarding global of `discardingGlobals` takes the function, because only those are known to ignore it.
- `readLifecycle` (`effects.ts`) and `readRefs` (`refs.ts`) refuse the wrong forms from syntax alone, before any request to the compiler; a module with no live component then asks for the declarations of its refs' names only (`placeStaticRefs`), and only when it has a ref.
- An effect's mask is the closed reads of its whole function, nested functions and the cleanup included, since 8.10 counts what the body reads and not when.
  `maskOf` counts a function named as a value like a called one, because the code it is given to can call it.
- A ref marks its elements only when client code reads it. `SS1111` through a client function is reported at the call the build evaluates, because the read inside the function is allowed in the browser.
- Instance captures are grouped by the declaration of their base name: any bare read takes the whole value in one slot; otherwise chains that start another chain are dropped and their reads keep the rest of their chain as written.
  A chain only grows over `.name` or `?.name` written with nothing between, so a comment or whitespace before a link ends the chain there.
  A non-literal state initialiser is its own capture, whose slot follows the initialiser's position, even when a handler also reads the same name.
- `clientOnlyImports` is decided by spelling: an import whose bound names are used inside `on*` attributes of live components and nowhere else in the file.
  Binding expressions and client functions stay in the server variant, so an import they use is never client-only.
- Request B, in a module with no tag held in a variable, is one `session.types` call over the capture expressions, the binding expressions and the props parameter of each live component; `typesStep` in `index.ts` repeats it once when the compiler restarted during it, dropping the diagnostics the failed attempt added (`retryOnce`, which `findTags` uses too).
  For `Counter` analyse makes eight requests: A, B and the six that prime the props type (five for the object, one for `number | undefined`); `test/analyse.test.ts` counts them by wrapping the API client's `apiRequest`.
- A module with a tag that is not a lower-case name (`<Card>`, `<Heading>`, `<ui.Tag>`) makes its one `session.types` call first, in `findTags` (`analyse/tags.ts`), because whether a tag is a host element decides which components are live, and so which captures and bindings exist.
  When the module holds a `$state` call or an `on*` attribute on any tag, the call also asks for every node request B could need (`nodesTypesStepMayAsk`), and `typesOf` in `index.ts` reads the answers from `Work.fetched`; only the nodes `typesStep` names are primed, so the extra nodes cost no further request.
  A capture or binding expression of a new syntax kind must be added to `nodesTypesStepMayAsk`: `typesOf` asks again for a node it lacks, and the "one type request per module" tests in `test/analyse.test.ts` fail.
- `Queries.tags` sorts the names of a union, because the order TypeScript lists its members in is not that of the source; it costs one request for each distinct union or intersection type.
  A tag whose type is a type parameter is judged by its base constraint (`T extends U` is followed to the constraint of `U`); no constraint is `SS1013`. A type answer does not hold the constraint, so `session.constraints` asks for those of every such tag of the module in one further batched request, sent only when the module has one.
  Only a bare type parameter is judged so: `<Tag>` from `{ as: Tag = "h2" }: { as?: T }` has a union that holds `T`, which stays `SS1013`.
  A name with an upper-case letter is refused, because the element tables are asked in lower case; that takes in SVG names such as `linearGradient`, which can still be written as tags.
  `never` is refused, and `string & {}` is refused while a component with properties (`Card & { Body }`) is a component.
- `ModuleModel.tags` holds one entry for each such tag, by the offset of its opening `<`: its names, or `undefined` for a component. `hostNames` and `isHostElement` in `tags.ts` are the one question every stage and emit-server ask; `isHostTag` answers for the spelling only.
- `oneAnswer` in `tags.ts` runs a rule that reads the element's name over every name and reports `SS1013` when they differ. The rules any module can break run in `findTags`; the already-fired events, `value` and `checked`, and the text wrapper call it where the rule lives, and `checkLiveTags` asks about `<svg>` and `<math>` in a live component.
  A reflected property is the exception: `disabled` on `"a" | "button"` becomes the attribute form, which is right for both, instead of `SS1013`.
- `<Heading>` that names state or a derived constant is `SS1104`, because the `return` around it is a top-level statement; `const Heading = count > 1 ? "h1" : "h2"` is `SS1105`; inside a `{…}` it is the named refusal of a JSX expression that reads state and holds JSX.
- `Counter`'s own id in the fixture is `vdir` (`input.tsx#Counter`) and on the reference site `uhwz` (`components/counter.tsx#Counter`); `Tabs` is `dyur` in the fixture and `tccl` on the reference site, and costs 15 requests (A, B and thirteen that prime its types).
- A parameter or local of a `.map()` callback is an iteration name only when the callback sits in a JSX expression of the body and holds JSX (`isLoopCallback` in `captures.ts`); one inside a handler, a client function, a derived initialiser or a binding expression is ordinary client code, and its names are `local`.
- A name of a `.map()` callback read in client code belongs to the marked element whose handler or binding reads it; it must be declared by that element's innermost `.map()` callback (`innerLoop` in `markers.ts`), or it is refusal 19.
  A read of the callback's second parameter goes to `loopIndex` and becomes the element's `index` and `indexReads`; any other read is an iteration capture, grouped and chained like an instance capture, with slots numbered per element.
  Captures and loop indexes are kept against the syntax element in step 10 and get their marker number in `numberMarkers` (step 12), as bindings and handlers do.
- `Capture.shape`, `MarkedElement.indexReads`, `ComponentModel.rootHtml`, the `entries` and `property` fields of the `class` and `style` targets and `functionExpression` on an inline handler's source are model fields the milestone file does not list: emit-client needs them to choose `data-v`'s form, to declare the index only where it is read, to pick `className` or `setAttribute` on an `<svg>` root, to write a literal `class` or `style` binding without the tree, and to call a kept `function` expression with its element as `this`.
- A `style` object literal becomes one binding per entry that reads state, each with the entry's own shape and mask; a `class` literal stays one binding whose entries emit-client turns into `[...].filter(Boolean).join(" ")`.
- An attribute binding's target is chosen in step 11, because a reflected property applies only for its shape: `hidden` typed `true | null` is a `boolean` target with `!!v`, not `el.hidden`.
- A URL attribute bound to state has the target `{ kind: "url", name, media }`, chosen in `findBindings` from the element's names: `name` is in lower case, because `setAttribute` keeps the case on an SVG element, and `media` is true when `isMediaUrl` in `html-tables.ts` is for every name.
  A tag whose names give two answers (`src` on `"img" | "iframe"`) never gets there: `checkMembers` in `tags.ts` has reported `SS1013`. `data` is such an attribute on `<object>` only, and `srcdoc` stays refused.
- `SS1012` (`checkReserved` in `bindings.ts`) runs on every module, static ones included, before analyse stops for a module with no live component, because a hand-written `data-c` breaks the page entry whatever component holds it; names are compared in lower case, on host elements only.
- `delegateLoops` in `events.ts` runs after `numberMarkers`: an inline handler on a `many` element is delegated even when it is the only handler of its event, since `count` is not known when handlers are found.
- The error location comes from `location` in `diagnostics/index.ts`, which `emitServer` uses too.
- `findComponents` finds every component function, nested ones included, and marks it live from its own body only: a component function nested in it is skipped.
- A component's export name comes from `exportNameOf` in `ts/nodes.ts`: `export` on the declaration or its variable statement, `export default` of the function or of its name, or the first `export { name as alias }` in source order for a top-level declaration.
- `idKey` resolves `file` against `root` and makes it relative to `srcDir`, so `test/helpers/emit.ts` sets `srcDir` to the folder of `file` and a fixture's key starts with `input.tsx#`.
- The plugin's `component` flag of a module record is `model.components.length > 0`.
- `identifiersIn`, `declaredNames`, `significant` and `Child` live in `ts/nodes.ts`, because both analyse and emit-server read JSX children and identifiers and neither may import the other.
  Both skip type nodes, and `isTypeNode` in `typescript/ast` also accepts `ExpressionWithTypeArguments`, which is the syntax of a class's `extends` expression; `classExtendsExpression` walks that expression (not its type arguments), so `class Store extends Base` reaches the import of `Base`, while `implements` and an interface's `extends` stay skipped.
- `facts.ts` reads a module's facts from its syntax alone (`moduleFacts`), and `linkFacts` follows re-exports over a graph the caller has already resolved, so analyse stays synchronous.
  The plugin resolves that graph only for a module that puts `load` on a tag that is not lower-case, or that has such a tag in a row the browser may make (`readsFacts`); such a module counts as typed in the model cache, because an edit to another module can turn its component static.
  A name that two `export *` give from different modules is left out, as in ECMAScript, so `load` on it is refused.
- An `on*` attribute whose value is written in the component makes it live on any tag. One that is some other expression, on a tag held in a variable, makes it `unknown` in the facts: on a host element it would be a handler, on a component a prop.
- `checkLoad` in `load.ts` runs before analyse stops for a module with no live component, because most uses of `load` and `use` are in static pages.
  It finds a tag's component by name and refuses when the file declares the name twice, instead of asking for declarations, which would cost a second request.
- State read in `use` or `load` is refused in `findBindings` beside `srcdoc`, because both are evaluated by the build only and would otherwise compile to an attribute binding.
- A branch is an expression whose conditions read state, in a form `branchForm` in `branches.ts` accepts: `condition && side`, or `condition ? side : side`, where a side is an element, `null`, `undefined`, `false` or another such expression. Every other expression that reads state and holds JSX (`||`, `??`, text or a fragment as a side) keeps the named refusal.
- The branch is the whole of a JSX child `{…}`, or the body of a `.map()` callback in one, written as an expression or as a single `return`. One `{…}` can therefore hold several branches, so `bindingAt` finds the one a node belongs to; what the `{…}` reads outside their conditions is refused.
- A branch is a `BindingSyntax` with a `branch` and becomes a `Conditional`, never a `Binding`. Its mask comes from its conditions only; what its sides read belongs to their own bindings.
- `MarkedElement.count` counts from the root and `each` from the side in `scope`. Between a side and the `{…}` it sits in, nothing counts as a function or a component, so a side of a branch in the root's own markup is `one`.
- `Conditional.constant` is the side the build shows in every instance, or `undefined`. `constantOf` knows literals, state with a literal initialiser, `!`, `&&`, `||`, `??` and comparisons; an object is known only to be truthy, and a derived constant is unknown. Read it through `initialSide`, which also asks the branches around it.
- `planFlush` leaves the masks inside a branch out when every one equals the mask of its conditions.
- A move can run a handler: Chromium fires `blur`, `focusout` and `change` inside `replaceWith` when the element has focus, and Firefox fires none. `FlushPlan.reentrant` is set in a component with a branch and such a handler, a run inside a function or an `async` run, or a client function given away as a value, and the flush then keeps the guard an effect needs.
  The handler counts whatever it assigns: it can start a flush through an `await`, a client function or an event it sets off, such as the `click()` of another element.

- A capture written `a?.b` that client code follows with `.c` becomes `$p0?.c`, because the capture is `null` when `a` is missing and the author's chain would have stopped there.
- `lists.ts` in `analyse` recognises a projection from its `.map()` back to the array it starts from (`rootOf`), through derived constants that are chains themselves. A first link that reads no state is part of the source, so the build evaluates it and its result is what is captured.
  The source is a capture even when it is a module-scope name, and so is every other read of that name or chain in the component (`isCapturedModule`), because a bundled second copy would make `indexOf` and `===` fail.
  `markClientCode` does not enter a source, so a function or a derived constant only a first link uses never becomes client code. `envIn` follows a source through derived constants and, unlike any other capture, module-scope initialisers.
- `fieldsOfItems` follows every use of the source and answers `undefined`, for the whole item, at the first use it cannot follow. The names a destructured callback binds are in `nodesTypesStepMayAsk`, because their types are asked in the one request of the module.
- `bounded` in `ts/queries.ts` decides whether a capture can pass 2048 bytes: strings, template types and arrays can, literals and numbers cannot, an object is as its properties are. It is asked only of types the capture check has accepted, because only those are primed.
- A projection makes the flush reentrant under the same conditions as a branch: a row that is moved can lose the focus and run a handler.
- A client list is a `.map()` whose source starts at state. `chainRoot` in `analyse/lists.ts` is the one place that says what such a start is: a state variable or the `value` of a resource, never its `loading` or `error`; `clientListForm` runs before the branches and the projections, because a ternary of rows is `SS1300` and not a branch. A source that leaves the chain is refused in `listForm`: with the words of a client list when the array is made from state (`isMadeFromState`), with those of a projection when state is read only in the callbacks of its calls or in the arguments of a link.
  It becomes a `ClientList` in `component.lists`, and its row's elements and bindings are there only, never in the component's own lists: whatever reads `component.elements` or `component.bindings` leaves rows out, and code that must see them adds `component.lists` itself (the server's marked elements, `last`, the masks).
- Every `{…}` of a row is a `BindingSyntax` with `inRow`, whether or not it reads state, except a value that `isLiteralInitialiser` accepts, which stays in the skeleton; of a `style` object only the entries that are not literal are bindings. The `key` is one too, with `key: true`, so that its names are captured or bundled; it never becomes a `Binding`.
- The names a row's callback binds are of the class `row`. They are resolved as `iteration` first, since names are resolved before lists are found, and `parametersOf` changes the class. Nothing captures a `row` name.
- A derived constant read in a row or a key is never inlined there: a parameter of the callback could shadow a name of its initialiser. The one inlined is read in the source.
- The marker of the row template is numbered at the `.map()` call, so it comes before the markers of the row.
- A row needs to know what a component of another module is and does, so `readsFacts` also answers yes for a module that holds `$state` or `$resource` and has a component tag inside a `.map()` callback.
- `ComponentFact.shared` says that a component reads a store or a live context, and `built` that it reads a build-time one, which a row refuses.
- With `input.part` set, `analyse` compiles one component for rows: every prop is a plain local, live or not (but see `isStarted`), nothing is a capture, a `$state` initialiser is copied as code, no handler is delegated, and the one entry of `component.lists` is the component itself.
- `emitPart` writes a plain fill function, or with state or handlers one that makes an instance. Both take the row's element and its first props, and return the function that takes the next ones, which the row of the list keeps as `$f<n>`. So the list does not know which it calls. Only in dev is that function also kept in a `WeakMap` by the element: an edit of the component that owns the list attaches it again to rows whose instance goes on.
- A row imports the variant of a live component as `$$Name`, because `$Name` is the attach function of the same module.
- `ComponentModel.inRows` is true when a row could hold the component as an instance. Its server variant then leaves out `data-c`, `data-p` and every marker when `$own` is the empty string, which `$k` gets in a row. A module does not know who uses it, so each such component has the test.
- `writeInstance` writes functions and derived constants before state, because an initialiser may call them. The check for an event that already fired asks for `isConnected` first: an image in a copy of a template belongs to a document that loads nothing, so it counts as failed. `$root.isConnected` tells a built row, whose controls are read back, from a new one.
- `isStarted` (`$effect`, `$resource`, `$use`, a store) picks the longer row variant, `writeStarted`. There every prop is a live prop (`propsRead`), so that the masks of effects and fetchers hold it. `$take` compares new props with the old.
- The owner's `$kept<n>` holds a pair for each started instance: its row, and a function that starts it, or brings it up to date, when given a value and stops it when given none. `$safe` calls it: an error is reported, and a stop that threw goes on, since each cleanup is cleared before it is called.
- A pass stops the rows whose key is gone, reconciles, stops the rows that `reconcile` replaced (equal keys), and then starts the rest one by one. It leaves off as soon as author code changed the list again (`$dirty` or `$pull()` against the list's mask), because a row later in the line may read an item that is gone; the flush then runs the pass again.
- `$busy` of an instance is 1 in a flush and 2 once stopped. A flush in which the row was stopped counts down to 1, which is how it knows to stop what the rest of that pass started.
- `$tell` runs at the head of a row's flush, before the row's own bindings: the list may remove the row, whose bindings could then read an item that is gone. For the same reason a shared change found by `$pull` ends the loop and is taken up in a microtask.
- `$hear`, not `$flush`, is what a row gives a store or a context. It waits for a microtask, by which time the list has removed the rows that go, and does nothing for a row that a closed branch keeps out of the page. It is declared before the listeners, since one may be called at once for an event that has fired.
- `isChanged` in `state.ts` finds a module-scope value that its own file assigns or changes by a known method. A change through another name is not seen.
- `parts.ts` in a feature fixture holds the row variant of every component of `input.tsx` that a row uses.
- `holdsInstances` makes a component flush once at attach, and need a flush even when its list never changes: the rows the build wrote have no instance until then.
- A branch in a row is a binding of the row with `branch` set, and its `Conditional` is in the list's `conditionals`, never in the component's. Its `scope`, and that of the elements in its sides, stops at the row (`rowPlaceOf`): a branch around the list is no side of the row. The row has no initial side, because a row is made at any time.
  `planFlush` orders the row's blocks into `ClientList.fill` with the functions it uses for a component, without masks, so the `value` of a `<select>` comes after a branch among its options.
- A control that is only written gets a dirty bit after the effects' own when the component has an effect that reads state, so that `pageshow` writes it without running the effect again. With 30 states or more it keeps the bits of its state.
- A resource is three `StateVariable`s, `r.value`, `r.loading` and `r.error`, pushed by `readResource` in `readState`'s own loop, so their bits follow source order. `StateVariable.local` is the name in client code (`$rv_r`, `$rl_r`, `$re_r`); `name` is what the author wrote and what messages show.
- `resolveMembers` in `analyse/resource.ts` runs right after the names are resolved. It gives the identifier `r` of `r.value` the own `state` of that member, and that of `r.refresh` the own `refresh`, so masks, positions, branches, list sources and the capture check need no case for a resource.
  It is also where every other use of the name is refused. The identifier still covers only the `r` of `r.value`: code that needs the whole expression asks `stateOf` or takes the parent.
- The fetcher is a `BodyFunction` that is client code from the start. `functionsOf` in `classify.ts` gives it beside the component's own functions; it is not in `component.clientFunctions`, because emit-client writes it inside the refresh function.
  Its reads are an effect's (SPEC 8.10), nested functions included: a listener on `signal` that reads state makes the resource refresh when that state changes. The bits of its own members are taken out in `refreshEffect`.
- `r.refresh()` is an assignment of the `loading` bit in `assignsIn` and `sitesOf`, and nothing in `maskOf`, so an effect that calls it does not depend on it. In code the build evaluates it is `SS1101`.
  Its call is written `void $rf_r()`, because `$rf_r` is `async` and the author's code must not wait for the response (SPEC 12.4). esbuild drops the `void` of a statement.
- `when: "attach"` adds an `Effect` with `resource` set, sorted into `component.effects` by its statement. Everything that indexes effects, `SS4002` included, counts it.

## Emit

- `emitServer({ file, sourceText, tree, model, pageModule, rootLayout })` in `emit-server/index.ts` returns `{ code, ranges, diagnostics }`; `file` is the root-relative path with `/` separators, written once as `$file`, and `pageModule` makes the default export a component whatever its name.
  `model` is `undefined` when analyse reported an error; the module is then emitted with no live component.
  `emitServer` reads the model and the syntax tree only, which comes from `session.tree`; `typescript/ast` has no parser of its own, because TypeScript 7 parses in its child process.
- In a live component's root, `on*` attributes on host elements are left out, the root gets `$c(...)` after its own attributes (`rootPart` in `emit-server/markers.ts`) and each marked element gets its constant ` data-r="…"` (`markerParts`), merged into the `$h` literal.
  In a row of a client list only an element that client code finds by its marker gets one (`isFoundByMarker` in `emit-server/index.ts`): the row's root and the side of a branch have none unless a handler is delegated to them. They keep their numbers, which follow source order, and `stato explain` lists them.
  A capture of a state initialiser is written as the state's name, so the initialiser is not evaluated a second time; a member chain is copied with each `.` or `?.` written as `?.`.
- `$state(x)` and `$derived(x)` become the copy of `x` in every component, and `$state()` becomes `undefined`.
- `emitClient` in `emit-client/index.ts` writes the reached imports, then the reached module-scope statements, each on its own line, then `export { … };` for each `export { … }` list of which only some specifiers are kept (`clientExports`, the kept specifiers copied by range), then one `export function $<Name>($root)` per live component, separated by a blank line; `attach.ts` writes captures, state, client functions and their wrappers, lookups, the flush function, the listeners, the `$client` bodies and the first run of the effects in that order.
- A capture's local in the attach function is the author's name for a bare name and `$p<slot>` for a chain or a state initialiser (`captureLocal`); `copyCode` copies a range and replaces each capture read inside it by that local, leaving a read that already reads as its local untouched.
- The flush function is written only when some client code assigns state and the component has a binding, a branch or an effect that reads state, and a lookup only for an element whose binding the flush writes, whose handler is direct or that a ref client code reads names, and for each side of a branch; a delegated handler needs no lookup.
- `bindingStatement` is split around a placeholder value so the binding expression is copied by range at each place the statement uses it.
  It wraps the value in parentheses wherever an operator follows or precedes it (`(v) ?? null`, `!!(v)`, the `== null` test), and the general rows of `style` and of other attributes copy the expression three times, so a binding expression is evaluated more than once in those rows. A URL attribute reads it once, into a `$u` in a block of its own.
- A `many` element's flush statements run in one `forEach` per run of adjacent bindings on that element; the callback starts with `const <index> = +$el.dataset.i;` only when one of those statements reads the index, and with the `data-v` locals only when one reads an iteration capture.
  An iteration capture's local is the author's name for a bare name and `$p<marker>_<slot>` for a chain, so it never shadows an instance capture's `$p<slot>`.
  When the conditions of a branch and the bindings on its first side need the same one, it is read once for both (`sharedLoop`): for a branch in a row, once for each copy, where the copy looks its side up, because `data-i` and `data-v` never change; for a branch inside such a side, at the start of its block, unless what the side holds has masks of its own and so stands outside that block.
- A delegated listener with one handler is written as `const $hit = $ev.target.closest(selector); if ($hit) …`, as the `Tabs` example shows; with two it sets `$hit` to `$ev.target` and tests each handler's selector with `$hit.closest` in source order, as the `Counter` example shows, unless `needsMatch` is true for one of them (it reads the loop or `currentTarget`, or is a kept `function` expression) or the ownership filter is on, in which case each branch that needs `$hit` assigns it from its own lookup.
  With three or more, the lookups share `$in`, a local function that takes the marker number (`anyMarker` in `attach.ts`); `$one` does the same for three or more plain lookups on the root. Neither is written with the ownership filter on. `withLookups` in `test/fixtures.test.ts` expands both before it compares markers.
  With the ownership filter on, the lookup is `$ev.composedPath().find(($el) => $el.matches?.(selector) && $own($el))` in both forms: the nearest element from the target upwards that matches and belongs to this instance, so a click that bubbles out of a nested instance of the same component still reaches the outer instance's own element, as a direct listener would (SPEC 9.2). `matches?.` skips the document and the window at the end of the path.
- Copied code goes through one rewrite list (`copyCode` in `emit-client/attach.ts`): capture reads, derived reads, state assignments when the plan has masks, and a delegated handler's `currentTarget` reads.
  A rewrite may hold others: an assignment is written `($dirty |= <bits>, <assignment>)` (`(<assignment>, $dirty |= <bits>)` when it is `late`; a loop whose head assigns sets the bit first in its body) and an inlined derived read `(<initialiser>)<accessor>`, each with its inside copied through the same list.
  State an effect reads is compared with `Object.is` first, except in `x = !x` (`Assignment.toggles`), which always changes it.
- A derived constant that is read and not inlined becomes `const $d_<name> = () => (<initialiser>)<accessor>;` for each name it binds, after the dirty variable and before the client functions; a read becomes `$d_<name>()`, and a shorthand property `{ d }` becomes `{ d: $d_d() }`.
- A projection (`emit-client/lists.ts`) finds a row by the place of its item in the source: `$o<n>` holds the place in the page of the row of each source item. The rows on show are kept in a `Set`, and a placed row is deleted from it, so the first child of the list that is in the set is always the next place to fill. Static siblings and hidden rows are walked past and never moved.
- A client list (`emit-client/lists.ts`) becomes `$k<n>`, its key, `$fill<n>`, which is called once for a row and returns what writes it, `$list<n>`, the pass that `reconcile` returns, and `$at<n>`, which finds the item of a row for a handler; `<n>` is the marker of its template, looked up as `$t<n>`. The fill is not `$f<n>`, because `$f<n>` is already a branch side that is looked up in either place, a handler that may have fired before attach and, inside a fill, the next function of a part.
  A row keeps the last value of binding `<i>` as `$v<i>`. It starts as the row itself, which no binding can have as its value, so `undefined` is written the first time too: the build may have written something else. A class starts as what the element has. `value`, `checked` and `open` have no `$v<i>`: the visitor changes them. `selected` and `muted` are written as attributes, which the visitor does not change.
  Every element is looked up when the row is made, in templates too, so a pass does no lookup.
  `$now` holds the bits that changed, or -1 for everything. A list has it only when its rows read state its source does not (`isGated`), and `planFlush` gives such a component its masks. A part whose props follow such state compares them first and makes its props object only when one of them changed, so a selection makes two objects and not one for each row. A branch that switches sets it to -1 for the rest of its row, since a side that comes in has seen no pass while it was out. A list with a started component never has it: its pass must see which keys are gone.
  `$k<n>` declares only the parameters the key reads, with `$x` in the place of a first one it does not. A key that is a JSX string literal is written as its decoded value (`ClientList.literalKey`), as emit-server writes it.
  `$at<n>` compares keys and never builds a selector from one, since a key may hold any character. It makes a string of a key the way `reconcile` does and takes the first match. When it finds nothing the handler does not run.
  When a handler and the flush both read the source and it is more than a name, a member path or one call, it is written once, as `$s<n>`.
  A handler declares only the parameters it reads, with holes for the others, and gets a block of its own when one of them is a pattern, which can bind a name the handler declares too.
- A side of a branch in a row (`writeSides` in `emit-client/lists.ts`) is `$e<n>`, the first node in its template or, when the template is empty, the node right before it, found when the row is made. `$on<n>` says that a single side is in, and `$i<n>` which of two is, with `$s<n>` for the pairs of side and template; the side that leaves moves out before the other moves in.
  What a side holds is looked up on `$e<n>`, since `querySelector` on the row does not enter a template. Its bindings are evaluated only while the condition holds, since the condition can guard what they read. `$q` is for lookups on the row alone.
- A URL attribute in a row reads its value once, takes the general form whatever its type, and is written only when the checked URL differs from the attribute, so a pass does not load a media element or a frame again. In a component with a row that has two or more, all of them go through one local function, `$url`, made of the same two lines (`rowUrlLines` in `emit-client/bindings.ts`).
- A list whose component assigns nothing has no flush, so it has no template lookup, no fill and no `reconcile` import; `$k<n>` and `$at<n>` stay when a handler reads its row.
- A derived projection that a flush reads more than once is `($c_<name> ||= $d_<name>())`, with `$c_<name> = 0;` at the start of a pass. An array is always truthy, so an empty result is kept too. Code outside the flush calls `$d_<name>()`.
- `$sync` (`emit-client/controls.ts`) reads the controls back into state and flushes, before the listeners and the `$client` bodies and again at `pageshow`. A component with effects then has `$live`, so the first of those flushes runs none. Measured on 2026-12-22 with Playwright's browsers: on back navigation Chromium restores the values between `load` and `pageshow` and fires no `input` or `change`; Firefox and WebKit restore them before a module script runs. On reload only Firefox restored them. In a build the listener is never removed, like every other.
- A number control is written only when `Object.is` finds `+value` and the state different, or typing `1.` would be cut to `1` and `-` replaced by `NaN`. A `<select>` is written after the bindings of its options.
- With masks, `let $dirty = 0;` follows the state, and the flush starts `const $mask = $dirty; $dirty = 0;` and writes one `if ($mask & <mask>) { … }` per block (`hasDirty` in `emit-client/flush.ts`).
- Effects are written inside the flush, each under its mask and the bit after the last state's, which attach sets once to run them all (`emit-client/effects.ts`). An effect that reads no state, or whose component never flushes, is written once at the end of attach instead, and a build then leaves its cleanup out.
  `$busy` and the loop are written only when an effect holds a call, can assign state or has a cleanup (which the flush calls), or when `FlushPlan.reentrant` is set (see "Analyse"), and `$live` only when a `$client` body could flush before the first run of the effects, or a handler has a `fired` test: such a handler can flush whatever its mask is, through an `await` or an event it sets off.
  A `$client` body keeps its block, so its names cannot meet the component's.
- A flush that throws resets `$busy` and leaves `$dirty`, as the sketch in the milestone file does: what an effect assigned before the throw has not reached the page, and the next flush writes it.
- `copyCode` puts run and `await` rewrites before assignments, because they can span the same range and the first of equal ranges is the outer one.
  In dev the order is the body of a waiting function (`waitRewrites`), the runs, the `await`s (`awaitRewrites`), then the rest.
- `dev` and `removable` in the component model are two things. `removable` makes attach return its dispose function and names the running instance; `dev` adds the checks and the readable ids. A dev build has both, a chunk for a mount only the first, a page neither.
- The dev form names the running instance to the dev client: `const $me = $instance();` comes first in attach, the flush is `$me.bind(…)`, and an `async` function with an `await` (`ComponentModel.waits`) becomes `{ const $run = $me.enter(); try { … } finally { $run.leave(); } }` with each `await x` written `$run.back(await $run.leave(x))`.
  A rejected `await` skips `back`, so a `catch` or `finally` block it can lead to starts with `$run.back();`. That rewrite covers the block's `{`, because an empty range is dropped when another rewrite starts at the same place.
  Nothing here adds a promise or a tick, so dev keeps the order of a build.
- Emit-server writes `undefined` for a `$ref` call, because `const video;` is a syntax error, and drops `$effect` and `$client` statements and every `ref` attribute.
- A spliced inline handler keeps its parameter as the listener's parameter when direct, and gets `const <parameter> = $ev;` in its branch when delegated.
  A handler that is not spliced is copied whole and called as `(<function>)($ev);`, or passed to `addEventListener` as it is when no flush follows and it reads no loop value.
  A kept `function` expression, plain or `async`, is called as `(<function>).call(<element>, $ev);` instead, with the `el` that `writeBody` receives (`$hit`, the lookup name, `$el` or `$root`), so `this` is its element as SPEC 9.1 asks; `writeBody` reads `functionExpression` on the handler's source, set from the syntax in `analyse/events.ts`, so a kept arrow gains no bytes and `async /* c */ function` is still found.
  `needsMatch` is true for such a handler, so a delegated group that holds one takes the `let $hit;` form and assigns `$hit` from that handler's own `closest` lookup; `const $hit = $ev.target;` would make `this` the click target, such as a child of the button.
  Passed straight to `addEventListener` (no flush, no loop value), it needs no `.call`, because the listener already gets its element as `this`.
  `test/browser/kept-this.spec.ts` clicks the named, the direct, the delegated and the grouped forms in `fixtures/kept-this/`, the grouped one on a child of the handler's element.
- A handler with a `fired` test is a named function, `$f<index of the handler>` (or the client function or its `$w_<name>` when that is what gets registered), so that attach can register it and then call it through `$fire`, one local function per component that needs it.
  A handler written in place that takes no parameter and does not read `arguments` (`takesEvent` on its source) is called with no event, as `$f0()`, or `$f0.call(<element>)` when `$f0` is the author's own `function`; inside a wrapper that function already gets its element.
  `$fire` defines `target` and `currentTarget` on a new `Event`, because both are read-only, and calls with the element as `this`, as the browser does. For a `many` element all of it sits in the `forEach`, so the check runs per element.
- `listenerOptions` writes one object with `capture`, `passive` and, in dev, `signal`, in that order; a build writes it only for the events of `passiveEvents`, and `true` or nothing for the others.
  `passive` is written there even when it is `false`, because browsers make a wheel or touch listener on `<html>` or `<body>` passive by default. A delegated listener is passive when every handler of its group is.
- Emit-server writes a text wrapper as `<span`, the marker parts, `>`, the `$t(…)` of the expression, then `</span>`; `LiveParts.wrapper` finds the wrapper by the expression's start.
- With `nested` set, `$own` (`$el.closest("[data-c=<id>]") === $root`, with the component's own id, so an element passed as children into another live component's root still belongs to this instance) is declared before the lookups; a `one` lookup becomes `[...querySelectorAll(selector)].find($own)`, a `many` one `.filter($own)`, and a delegated lookup takes the first own match on the event's path, as above.
- A captured member chain in the server variant is written `a?.b ?? null`, so a chain under a false build-time condition gives `null`, which `serialise` accepts, rather than `undefined`, which it refuses.
- A named handler gets `$e<n>.addEventListener(event, name)` when it needs no flush, and otherwise a wrapper that calls it with the event, through `name.call(<element>, $ev)` when it uses `this` (`readsThis` in `ts/nodes.ts`), and then `$flush()`; the shared `$w_<name>` is used when the function is also named as a value.
- Output is built by one `createSplice` over the source: `emitRange` copies the gaps between rewrite points (outermost JSX, `$id()`, an expression body that gains `$ctx.used`) and insertion points (the `$ctx` parameter, `$ctx.used($file);`, `const $file`), and each rewrite copies its own sub-expressions through `emitNode`, so JSX inside `{...}` is compiled in place.
  An insertion inside a rewritten node is left to that node's own `emitRange`, so it is written once.
- The `statosphere/render` import line is known only after the body is written, so it is put in front of the spliced text and every recorded range is shifted by its length.
- `Splice.insert(text, mapTo)` records an empty range at `mapTo`; `copy` may copy a range twice, because a `<meta>` key built from an expression copies that expression once for the key and once for the attribute.
- JSX text follows TypeScript's whitespace rule (`cleanText` in `jsx.ts`): lines are trimmed at line breaks only, whitespace-only lines are dropped and the rest are joined with one space, so a single-line `" "` is kept.
- Constant JSX text and constant attribute values keep a character reference such as `&amp;` or `&copy;` as written and escape a bare `&`, `<` and `>` (and `"` in an attribute), so no entity table is needed.
  A string that becomes a JavaScript value (a component prop, a URL attribute, a `<meta>` key) is decoded by `decodeReferences` as TypeScript decodes JSX strings: numeric references, and the 253 XHTML names of `jsxCharacterReferences` in `html-tables.ts`; any other name is left as written.
  That table was taken from Babel's JSX entity table, which holds the same 253 names TypeScript does.
- The children of `<style>` and `<script>` (`rawTextElements` in `html-tables.ts`) skip escaping and go to one `$r` call; constant text is passed decoded, because the browser does not decode references there.
  `$r` joins every child before it looks for `</style`, `</script` or `<!--`, so a sequence split over two children is found, and reports `SS2006` into the page's usage record on the children's source range, so every bad element is listed, not only the first.
  An SVG `<style>` or `<script>` is treated the same, though inside `<svg>` the browser parses it as ordinary text: there a `<` would start a tag and a reference would be decoded, which nothing checks yet.
- A constant attribute is written into the `$h` literal by `constantAttribute`, which follows the same table as `$a` in `src/render/attributes.ts`; the two must change together.
- A URL binding is `el.setAttribute(name, $safeUrl(v, 0))`, with `1` for a media `src`: a number is one byte after minification where `true` is two, and the argument is never left out, because the helper reads it as a digit.
  Only a value typed `string` is passed as it is; the helper calls `replace` on it, so any other shape is written `String(v)`, and `true` becomes `""` as in the table of SPEC 7.3.
- `emitClient` writes `import { safeUrl as $safeUrl } from "stato:helper/safe-url";` once per module, when a live component of it has a URL binding.
  The local name starts with `$` because an author's own `safeUrl` (a state variable, an import) would otherwise clash with the helper or take its place; `test/build.test.ts` builds a component whose state is called `safeUrl`.
- Every URL attribute goes through `$u`, constant or not, with the offset of the attribute's first character as `start`, except a binding, which goes through `$url(name, value, tag)`.
  A host element's attribute name is tested by `isUrlAttribute(name, tag)` in `html-tables.ts` in lower case and written to `$u` in lower case, so `<a HREF={u}>` is checked by `safeUrl`; `xlink:href` is in the table as the SVG form of `href`, and `data` is a URL attribute on `<object>` only, so `<div data={x}>` stays an ordinary attribute.
  Analyse and both emit-server checks use the same function.
- String literals are written with `JSON.stringify`, with U+E000 and U+E001 written as `\uE000` and `\uE001` (`literal` in `jsx.ts`), so a head token stays readable in an expected `server.ts`.
- A tag is a host element by spelling when it is a namespaced name or an identifier that starts with a lower-case letter or holds a `-` (`isHostTag` in `nodes.ts`), and any other tag when the model gives it names; anything else is a component, called with its tag copied from the source.
  With no model, because analyse reported an error, the spelling decides alone.
- A tag held in a variable is written `$e($n(Heading, ["h1", "h2"], $file, "4:6"), …)`: `$n` checks the value and `$e` writes the name in both tags around the parts, so the tag is evaluated once.
  Not a local variable or an arrow function around the element: the first would be shared by concurrent `async` renders, the second would break an `await` in the children. A void element needs no `$e`.
  The position is a line and a column, not an offset, because a render error has no source text to count lines in.
- A tag `<X.Provider>` is a provider whatever `X` is, and becomes `$p`; `X` is known only at render when another module declares it, so `$p` and `$get` check it there and name the place.
- `$context` becomes `$x(name, undefined, fallback)`, `$context.live` `$x(name, id)` and `$use(X)` `$get($ctx, X, …)`; the render helper `$use` is the one of behaviours. The live id is `componentId` with six letters, so it follows the export name, and in dev it starts with the declared name.
- The live contexts a component provides are its channels of kind `provider`. The emitters read them for `$o` and for `data-x`, which stands after what `$c` writes.
- `<Head>` is any tag whose name is a local binding of `Head` imported, not type-only, from `statosphere`; fragments among its children are flattened, and each remaining child is one entry.
  A `<meta>` key comes from `name`, else `property`; an expression value gives `"meta:" + (value)`; a `<link>` is canonical only for a constant `rel` that is `canonical` in any case.
- The head token goes after the last direct child of the first `<head>` element that is a `<meta>` with `charset` or a constant `name` of `viewport` (any case), else straight after `<head>`; `headToken` in `src/render/tokens.ts` is the one copy of its text. It is plain characters, not U+E000 like the others, because one such character makes the engine hold the whole page at two bytes a character, which costs `renderPage` 5%. Two `raw()` values side by side can still spell it between them. That is left: it only matters before the real place, where raw HTML can already write a script no policy covers yet. Every `<head>` of a root layout gets one, since a layout may return from two places, and in a library every `<head>`, because any component may write the document; `finalisePage` uses the one that follows a `>` and strips the rest.
- Tokens are text in the page until `finish`, so a value must not be able to write one: with stored content, the token of a `<Head>` splits `</style` past the check for it, and the head token moves the policy. `escapeText`, `escapeAttribute` and a data island write U+E000 as an escape of the same character unless it starts the token of an id or an asset (`inert`), which author code passes on as a string. A `<style>`, a `<script>` and `raw()`, where nothing is escaped, lose the tokens of heads (`withoutHeads`), after their children are joined. What an address may do where its token stands is refused beforehand: `<` before it in a `<style>` or `<script>` (`SS2006`), and `*` before it in a style value.
- A component with no parameter gains `$props: unknown, $ctx: RenderContext`; one with parameters gains `, $ctx: RenderContext` after its first; a parenthesis-free arrow parameter is wrapped in parentheses.
  The parameter list is parenthesised when the character before `parameters.pos` is `(`.
- Every component function records its use, whether or not its module imports CSS, because CSS can reach a component module through a module with no component (`moduleCss` in `src/build/css-graph.ts`).
  `$ctx.used($file);` goes right after a block body's `{`, on its own line with the first statement's indentation when that statement starts a line; an expression body becomes `($ctx.used($file), <body>)`.
- `emitServer` no longer refuses constructs of later milestones: `analyse` runs before it, in the plugin and in `test/helpers/emit.ts`, and throws those refusals (see "Analyse").
  A spread attribute on a component is compiled as an object spread.
- A spread on a host element is one object literal given to `$s`, or to `$w` when the element has no children of its own, since the object may hold them. Attributes before the last spread go into the literal, where a later one wins; those after it are written as ever, and their names are set to `undefined` in the literal, so no name is written twice: a parser keeps the first of two, and the last must win. `$w` also gets what goes with those children: the `$data` of a root with an island, the written `value` of a `<select>` or `<textarea>`, and the token of `<head>`. A component with such an element counts as one that holds others (`mayGiveChildren` in `components.ts`), whatever the type of the object, since the object may hold more than its type names.
- JSX outside every component function has no `$ctx`, so a helper that takes it is called through `$y(helper, …, $at, …)`: the arguments are evaluated at once, and `$at` becomes the context when the HTML around it is written. Only `$id()` is still refused there. The outermost element also notes its module (`$f`), so that its stylesheet reaches the page. In a module that imports `statosphere/test` such JSX is wrapped in `$j(($ctx) => …)` instead, which `render` calls with its context; JSX inside a function nested in a component is inside it.
- A component whose first parameter is a rest parameter is refused the same way, because `$ctx` cannot follow a rest parameter.
- `use` and `load` are left out of an element's attributes; `$use(...)` follows them, like `$c(...)` on a live root, so `data-c`, `data-p` and `data-l` come last.
- `load` on a component becomes the call's third argument through `$l(value, $file, position)`, which checks the value where the usage is known, since the component that writes `data-l` cannot name its caller.
  `undefined` is `"eager"`, because the attribute's type allows it.
- Inside a side, emit-server is in one of three states (`SideState`): `on`, `off` when the build knows the side is not shown, and `either`, where a binding is written as `$on ? value : null`. An `off` side drops its bindings, so `error.message` is never evaluated while `error` is null. Content that reads no state is written in both, and is therefore evaluated even in an inactive side.
- The body of a `.map()` callback is a value and not markup, so emit-server wraps its `$b` in `$h`; without it `$t` would escape the HTML.
- A branch in client code uses `$e<n>` for the side, `$t<n>` for its template, `$on<n>` for a branch with one side, and `$i<n>` with `$s<n>` for several, where `n` is the marker of the first side. `$f<n>` is whichever of the two the build wrote when it did not know the case.
- With several sides the old one leaves before the new one enters, so two radio buttons of one group are never in the document together.
- `$m<n>` is the mask inside a branch, set to `-1` when a side moves so all its bindings run once. `$mask` itself is never widened: what follows the branch did not change.
- A branch with zero or several copies is a list `$k<n>` of flush functions, one for each copy, which close over that copy's elements. The copies of two sides pair by position, since each site writes one element or template per side. An element inside a copy that a direct listener or a ref needs is also pushed to `$l<n>`.
- A lookup inside a side starts from the side's element and takes no `$own` filter unless the side also holds an instance that may be of the same component (`mixed` in the model), where it checks the owner with `?? $root`: `closest` finds nothing in a template that is not in a root.
- A `loading` or `error` that nothing reads is neither declared nor written (`keptStates` in `emit-client/resource.ts`). Its bit stays taken, so the numbers of the other bits and the count of `SS1103` depend on the declarations alone, and `refresh()` still counts as an assignment of `loading`: the fetcher may assign state before it waits, and the caller flushes that. `value` is always kept.
- The refresh function of a resource is `$rf_<name>`, and `$rc_<name>` holds the controller of the request in flight. It is cleared when the request settles, because a later `abort()` would fire the author's `abort` listeners for a request that has ended.
  Each write goes through `writeAssignment` in `emit-client/flush.ts`, as a source assignment does, so it checks for an unchanged value exactly where state would.
  The `await 0` in its `catch` makes a fetcher that throws at once fail after the code that called `refresh()`, as a rejection does; without it that code would see `loading` already `false`.
- At build a resource is the object `{ value, loading: false, error: undefined, refresh() {} }`. A capture of `initial` is written `r.value`, so `initial` is evaluated once. An import only a fetcher uses is client-only.

### Live props, contexts and stores

- A live prop, a field of a live context and a field of a store are state variables with an `origin`, so masks, derived constants and `SS1103` treat them as state. `StateVariable.name` is how the author reads it (`cart.lines`), and `local`, where there is one, how the client code writes it: `$x0.lines` for a shared value is the object behind the accessor, declared only in a component that assigns. Read a shared value by `name`.
- A channel is `[values, readers]`. A component assigns to `values` and tells the readers after its own flush, so they see all the changes of a run at once; an assignment through the accessor, from another module, tells them at once.
- A reader is the component's `$flush`. With masks it first runs `$pull`, which compares each field with the one it saw last (`$z0`), at the start of a pass and again after it.
- A component that reads a shared value calls `$flush` once at attach, before its listeners (`writeJoin`). `$z0` starts as `$root`, which no field ever is, so that first pass writes everything.
- `Badge` compares nothing: `receivesInPlace` writes the bindings inside the function given to `$receive` when every block reads the same props and nothing else can start a flush.
- A component is `passive` when its only client code is bindings and branches on its live props, attaching the handlers it is given, and passing either on. Its server variant takes `$own`, the marker its parent gives it, and writes `data-c`, markers and branch templates only when it has one, so `<Badge count={3} />` is plain markup.
- Two components on one root (`core` in the model of the outer one, `inner` in that of the other): the inner attach function takes `$link`, the object its live props and handlers come through. For the outermost use that is the root itself; the outer component passes `$core`, an object of its own, so what a parent gives the root and what the outer one gives the inner one never meet.
  `places.ts` says which components are used so, over the whole site. A static one that stands between two live ones is made live (`linked`), because only a script can call the next.
  The server writes the attributes of all of them with `$q`, after the returned component has been rendered: it puts them at the end of the first start tag, which `scan` finds.
- A late component (`late` in the model) has live props inside a side of some parent. Its server variant takes `$got`, false where the side is hidden at build, and each read of such a prop is written `$got ? x : null`. In the browser its `$dirty` starts with the bits of the captured live props, so the push that comes before attach writes every binding.
- `Usage.branches` is set by `$b` when a side holds a root that the page entry cannot attach at once. Such a page gets the entry with a `MutationObserver`. The entry keeps a `WeakSet` of roots it has seen, because a branch moves the same node in and out.
- A parent gives `$own` to `$k` as the fourth argument, so the child's root carries `data-o` beside its own `data-c`. A passive parent without a marker of its own gives `undefined`, not an empty string, so that a passive child is plain markup too.
- `passes.ts` finds the live props by name and scope, with no types. It may find a prop that analyse then sees no state in, which costs a few bytes, or an error in a child that cannot be live; the other way round `passOf` refuses the use. What it notes of a module (`ModulePasses`) holds no syntax node, because it outlives the tree. The plugin keeps it with the files its imports resolve to until the text changes: asking esbuild for a path that is not relative costs milliseconds each, and a rebuild would ask for every one.
- A handler given to a component is the property `$given` of the child's root, written by `writeGiven` and read as `$root.$given?.onClick`. It is no live prop: no bit, no slot, no push. A plain function is written as it is; a condition or a handler passed on is a getter, so the child reads the one of the moment. `ComponentModel.gives` holds the parent's side and `takes` the child's.
- `handlerIn` and `handlerProps` in `ts/nodes.ts` tell from syntax alone what an `on*` attribute gives and which `on*` props a component uses as handlers, because `passes.ts` follows them with no types. `handlerIn(…).written` says the parent writes the function itself.
- In the server module a written handler is `$given`, a function that does nothing, so a build-time test of the prop works. `$s` skips it, and `$takes` refuses any other function in a prop the component uses as a handler: that one exists in the build only.
- A spread of the props is one `Binding` for each live prop it holds, with `held` for the name and the two ways to read it. The range of its `expression` is the spread's operand, so several bindings share it: code that maps a range to a binding must leave these out, as `bound` in `emit-server` does. The server writes the object with one `$s`; only a live URL is taken out of it and written with `$url`, because the CSP and the links record a live URL in another way.
- A live prop held by a rest element or the props object has no declaration to initialise from. Where it needs a first value, `keepLiveProps` captures it at the spread, and `Found.state` says whose capture it is, since several start at one place.
- `spreadProblem` in `html-tables.ts` is asked on both sides. The build sees only the first value, which may be `undefined`, so without the check at compile time the browser could write a name the build refuses, such as `onclick` with text from state.
- Live props are in the order of their names, not of the parents that pass them, so the slots of a push do not depend on which page is read first.
- `Compiled.followed` is the part of the model cache's key that no import covers: a parent decides the live props of a child, so an edit of one parent can change the child and the other parents.
- `data-c` ids of live contexts have six letters and those of components four or five, so `[data-x~=…]` never meets a component's id.
- Facts tell a parent what an imported component is without compiling it: whether it is live, and whether it is a `leaf`, which renders host elements only. A component whose components are all leaves needs no ownership check (`nested`). Since JSX outside a component may hold components, a component that calls or reads something whose type may give them (`givesComponents`, `mayGive`) is no leaf either, and neither is one with an `import()` or a name from `export * as`, which are not followed. A live component that reads such a value itself checks what it owns as soon as it holds any other component, since it may hand the function on as a prop. Not followed: a helper that another module puts into a map or a registry at run time. A static component that takes one from there, inside a live component that the helper renders again, is taken for a leaf. With those left out, the tags a component writes, its props, and the expressions it renders or hands on whose type may hold elements (`renderedNodes`) are all it can render. A component that calls `$use` is no leaf, because a build-time context may hand it elements. It still finds its data island as the last one in its root (`hosts`), because a leaf may have an island of its own.
- A module with stores and no live component still goes through emit-client, which writes `$store` as calls of `stato:helper/store`. A plain module is copied whole; one that holds JSX keeps only what its stores and its exports reach (`reachStores`).
  A module that only client code imports never passes the server build, so the client loader analyses it when its text holds `$store`.
- `usedAsShared` finds a store or a context by name, before types are asked for, because it decides whether a component is live. It counts every use but a tag and a call, follows `const` aliases (`aliasedName`) and leaves out names a nearer scope declares (`scopesOf`). A use that is not `name.field` then makes the component live, and `resolveShared` refuses it.
- `reflect` in the build is one script per page (`src/build/reflect.ts`), written from the stores the page's components name. It repeats the envelope check of `persist` in few bytes; `test/stores.test.ts` runs it against stored text of every kind.

### Static components in rows

- The row's fill calls `$<Name>` from `stato:part/<file>#<Name>`. The client plugin resolves that name to the component's module with the suffix `?part=<Name>`, analyses it with `AnalyseInput.part` and emits one fill function. The suffix is taken off again where esbuild's metafile is read.
- The elements inside a part are found by position (`MarkedElement.path`), so `partElement` refuses what would make the positions differ between the page and the row's template: a branch, another component, and a text beside other children.
- `$m` adds the row's marker to the root of the finished component in the build. The skeleton in the row's template comes from `writeSkeleton` in `emit-server/parts.ts`, which also records the component's file as used, so its stylesheet is on the page while the list is still empty.
- Refusals inside a part are located in the component's own file and name the component.

## Diagnostics

- `definitions` in `diagnostics/index.ts` is built from one static list; a code is registered by importing its `ss<code>.ts` default export into `index.ts` and adding it to that list.
- `format` prints the first line of the range only, with the underline stopped at the line end and at least one caret, and keeps the tabs of the source line in front of the underline so it lines up in a terminal.
  The message's own line breaks are kept and indented; the first line of the message is the one-line message, the rest is why it is refused.
- A code's file exports its definition with `satisfies DiagnosticDefinition<...>`, not a type annotation, so the stage that reports it calls `fix` without a check for `undefined`.
- `SS2001` is about whole files, so it is reported at offset 0 of the later file, with an empty range.
- `SS1010` is checked on host elements only, against `reactAttributeNames` in `html-tables.ts`, and its range is the attribute's name; its fix is the attribute as written with the HTML name in place of the React one.
  A name not in that table is left alone, upper-case letters or not.
- `SS1013` is reported on the tag's name in the opening tag, once per tag; analyse stops there when the type is wrong, so other errors of the module show after it is fixed.
  An import that does not resolve gives its component an error type, so `<Card>` from it is `SS1013` beside the resolver's own error.
- `SS1011` covers the children that remain after JSX whitespace is removed, so `<br></br>` is not reported and `<br> </br>` is; its range runs from the first child to the last.
- Emit goes on after `SS1010` or `SS1011`, so one run reports every such attribute and element in a module.
- `SS2002` is found by the worker when it answers `paths` for a route with params whose module has no `paths` function; it crosses as `WorkerError.diagnostic`, and the pool returns it in the `diagnostics` of `paths()` instead of throwing. It is reported at offset 0 of the page file.
- `SS2003` compares params by their entries sorted by name, and reports one diagnostic per repeated params value; the repeated entries are left out of the output-file check.
  For the output-file case the pool first records the output file of every route with no params, non-HTML routes included, then walks the pages of dynamic routes in route order and `paths` order, so the page reported is always a dynamic route's; both cases are reported at offset 0 of that page file.
- `SS2004` is reported at offset 0 of the root layout, or of the page when it has no root layout, with an empty range; its message says which of `<html>`, `<head>` and `<body>` is missing, checked in that order.
- `SS1102` covers the array methods that change their receiver (`mutatingMethods` in `analyse/state.ts`) at any depth below the state name, an assignment or `++` to a member of the state value, and `delete`; its fix is the assignment form for that method called on the state name itself (`push` gives `items = [...items, x];`), and for a deeper call or an unlisted case a placeholder `<a new value>`.
- `SS1131` names the type with `session.typeToString`, one request for each refused capture only.
- `SS1133` is reported on the assigned name, or on the whole chain for an assignment to a member of a build-time value.
- `SS2010` is reported on the attribute's name in the file that wrote the link, from `Link.start`; with `links: "warn"` the diagnostic's `severity` is `"warning"`, though its definition says `"error"`.
- `SS1002`, `SS1003` and `SS1131` are the capture type verdicts `promise`, `html` and the rest, reported by `checkCaptureTypes` on the capture expression.
- `SS1031` is a call, in client code, of a name whose declaration is an import specifier of `raw` from `statosphere`, reported on the whole call.
- `SS1132` follows the capture's name to its `const` or `let` declaration in the body: an initialiser that holds `process.env.<NAME>` or `process.env["<NAME>"]`, or a destructuring of `process.env`, gives the variable, and instance names in the initialiser are followed in turn, shorthand properties included.
  `const e = process.env` and `const { env } = process` make an alias of `process.env`; any other use of it, or of `process.env` itself (`JSON.stringify(process.env)`, `{ ...process.env }`, a bare read of an alias), reports `process.env` as a whole, with the variable `""`.
  A non-literal `$state` argument is checked the same way and reported on the argument with the state's name.
  A `PUBLIC_` variable is not reported, and each declaration is reported once, at its first read.
- `SS1134` in analyse is reported at the client-code read: a name of class `node` (which includes `globalThis` read as `globalThis.process`, and a name `process` with no declaration in the module's own file, whatever types are loaded, since SPEC 5.2 loads no Node types), a reached module-scope statement that holds `await`, or one that reads a `node` name; reach carries the client read that started it, so a statement reached through another is still reported there. A reached statement that holds JSX is reported the same way, with its own fix.
  An exported module-scope declaration (SPEC 16.4) that no client code of its module reads is reached with no client read behind it, so it is never reported: it is kept only when inert, and when its reach (walked afresh, not stopping at statements client code already keeps) meets any import declaration, a call, `new`, tagged template or decorator outside a function body (`callsAtLoad` in `ts/nodes.ts`), `await`, a `node` name or JSX, the declaration and everything only it reached are left out of the client variant, and an importer's client build fails with esbuild's "No matching export" instead of shipping build-only code.
  A class field initialiser counts as load time, which leaves out a class whose field calls something though it would run only on construction.
  `export { a, b as c }` keeps the specifiers whose declarations are kept; `export … from` is always left out; a component is never kept, since it holds JSX.
  The client build reports the Node import of a bundled site module through `nodeImport`, at the statement `importStatementOf` in `ts/nodes.ts` finds, and resolves it as external so the build finishes and reports it; `buildClient` sorts these by file and offset.
  A `node:` specifier is always reported; a bare name `isBuiltin` accepts is first passed to `build.resolve` with `pluginData` set to `builtinProbe` (`plugin.ts`), so the catch-all `onResolve` skips its own probe, and is reported only when that resolve has errors.
  Under `platform: "browser"` esbuild 0.28 answers an uninstalled `events` with the error `Could not resolve "events"`, not a `(disabled)` path.
  A probe with no errors is never returned: for a dependency with `"browser": { "fs": false }` it holds the non-absolute path `fs`, which esbuild refuses from a plugin, so the hook returns `undefined` and esbuild resolves the import itself, bundling an installed package and giving a disabled module its empty module, as a plain browser build does.
  `nodeImport` passes a bare specifier as the second argument of `ss1134.fix`, whose fix then says to install a browser package of that name or remove the import; every other `SS1134` keeps the fix that says to read the value into a local.
  Because the client build finds it, `stato build` reports an unsatisfied bare built-in only for a live component some page renders; `stato check` passes every live component to `buildClient`, so it covers them all.
- `SS1150` is found in `readLifecycle` from syntax alone, before anything needs a type: each `return` with a value at the body's own level, or the function an expression body is, with parentheses, `as`, `satisfies` and `!` around it removed (`unwrapAll`).
  A returned call must still run, so its fix keeps the expression as a statement; only a literal or a name is safe to delete.
  TypeScript does not report these: `$client` takes `(() => void) | (() => Promise<void>)`, and a function that returns something is assignable to one that returns `void`.
  `() => void | Promise<void>` would not do: `void` in a union loses that rule, so an expression body such as `() => items.push(1)`, which SPEC 10.1 allows, would be a type error.
- A resource outside the forms of SPEC 12.4 is refused by position with no `SS` code; `SS1102` on `r.value` has a fix of its own (`memberFix` in `analyse/state.ts`), because a member cannot be assigned.

## Render

- Each list in `src/compiler/html-tables.ts` names its source in a one-line comment above it.
- A part of the HTML (`Part` in `html.ts`) is a string, a promise of one, a list of parts, or a function that is given the render context and the `Output` to write to. `$k(Tag, props, load, own)` is such a function: `Tag` is called when the HTML around it is written, with a context made at that place (`enter` in `context.ts`), so a component runs after the one that receives it as a child. Everything else in the markup, the props and `$c` included, is evaluated where it is written.
- `collect` is the one place that turns parts into text, with `join` and `map` over it. It stays a string while every part is one, so markup with no component below it costs nothing at the end. A helper that needs finished text (`$b`, `$list`, `$rows`, `$select`, `$d`, `$head`, `$r`) goes through one of the three and never awaits a part itself.
- `add` writes a part into one `Output` for the whole page: a list of texts joined once at the end, with a promise standing in its place. A helper must not return joined text where it can return its parts, since text joined at each element was copied once for every element around it. `escapeText` and `escapeAttribute` look for a special character before they replace any, and `finish` finds its tokens with `indexOf`. Together they took a page of 100 blocks from 5.9 ms to 3.6 (2026-12-25).
- A promise in the markup gets an empty `catch` when it is met, because its place may never be written and a rejection nobody handles stops the worker. The error is not lost where the place is written: the promise is awaited there.
- A part can be written more than once, when children are. What a helper records (a slot of `$head`, the positions of `$list`) must therefore not change between two writes.
- `$head` takes its slot when it is called and fills it when it is written, so every head entry is resolved before `finish`, which is synchronous.
- `isWholeValue` in `css.ts` reads a `style` value as CSS does, not by looking for `;`: `url(data:image/png;base64,…)` is one value, and `url(a";x)y;color:red;(")` is not, because a quote in an unquoted `url(` ends nothing. A name with an escape before `(`, such as `u\72l(`, may be `url(` and is left out.
- `RenderContext` is a frame over the page's shared state: the names of the components around the place, the load strategy of the innermost one, and the providers above, each a linked list, so async components side by side never see each other's. `stateOf` gives the shared state.
- `$p` takes the load strategy from the context of the component that holds the element, not from the place where it is written, which may be inside another component; `SS2030` reads it.
- `$o` wraps the root of a component that provides live contexts and marks each as `outside`: `$get` inside the root finds that mark before an outer provider, and `$p` puts the value in front of it. The component's own `$get` runs before its root is written, so it reads the outer provider.
- `SS2050` is thrown as a `RenderProblem`, because the component cannot go on without a value; the worker turns it into the diagnostics of a page with no HTML, which the build does not finalise. It passes through a hidden side of a branch unchanged. `SS2030` is only recorded, once per call of `$use`.
- A fallback counts by its presence in the call, so `$context(undefined)` has one.
- `finish` resolves a token only when its number is one its context issued, written without a leading zero; any other private-use text is left as it is.
- In `mergeHead` (`head.ts`) a later entry with the same key takes the place of the earlier one, at the earlier one's position.
- `$u` joins `base` with its trailing `/` removed, so `""` and `"/"` both mean the root.
  A URL is internal when it starts with one `/` not followed by `/` or `\`; browsers read `/\` as `//`.
  The recorded `href` is the URL after `safeUrl` and before `base` and the `.html` rewrite.
  Only `href` and `src` record a link (SPEC 6.6) and only `href` gets the `.html` rewrite; every URL attribute gets `safeUrl` and `base`.
- `$url` writes a URL attribute bound to state: `safeUrl` and the attribute table, with no `base`, no `.html` rewrite and no link record, because the browser writes the same attribute at the first flush and knows none of the three. `$u` and `$url` share `checkedUrl`.
- Under `urls: "file"`, `$u` writes a matched page link as `pageUrl(route, params, "file")`, which is `/` plus the output file with each param percent-encoded, as links must be (SPEC 6.2).
- `matchRoute` in `src/router/routes.ts` drops empty segments, so `/about` and `/about/` both match `about.tsx`.
  Among matching routes the one with the lower rank wins, compared segment by segment (static 0, param 1, catch-all 2); on a tie the earlier route wins.
- `Usage.links` is sorted by file, offset, attribute and `href`, because `async` components call `$u` in the order they resolve and the record must not depend on it.
- `context.ts` and `head.ts` import each other; neither uses the other's bindings while the module is evaluated, so the cycle is safe.
- Helpers reach a context's state through `stateOf`, which refuses a context that `createContext` did not make.
- `$c` records each component it writes in `PageContext.components` with the byte length of its `data-p` JSON, before attribute escaping; `finish` turns that map into `Usage.components` with one entry for each pair of id and strategy, and `Usage.captures` with one per id, both sorted by id.
  A media strategy is recorded as `media` without its query, because the page entry reads the query from the attribute.
- `serialise` returns the path of the first value it refuses, `""` for the value itself, `.name` and `[0]` below it, and `["a b"]` for a key that is not an identifier; for a refused value `$c` and `$v` add `SS2020` to the page's diagnostics at the capture's offset, with an empty range, and write no `data-p` (only `data-c`) or no `data-v`.
  Its message says "The value captured here" instead of naming the chain, because `$c` and `$v` receive only values and offsets; the code frame at the offset shows the chain.
- `$v` writes a carriage return in the single-string form as `&#13;`, because the HTML parser turns a literal one into a line feed; the JSON forms hold the escape `\r`, never the character.
- `$use` (`behaviour.ts`) tells a behaviour from any other value by the class of the stub's default export, and calls `used` with the behaviour's file, which links its stylesheets as for a component.
- `$b` in `branch.ts` writes every side of a branch, the active one in place and each other one in `<template data-t>`, and reports `SS1120` and `SS1320` from the HTML of both, so a side that is never shown is checked too. A side that throws while it is hidden is reported with the place of the branch and the reason it was rendered at all; one that throws while shown keeps its own error. It reads tags with `scan`, which knows void, foreign and text elements and is not an HTML parser.
  `scan` never searches a lower-cased copy of the HTML: `İ` (U+0130) becomes two characters in lower case, so every place after one would be off.
  In a row of a client list `$b` gets `standing`, and a side that is shown is followed by its empty template with nothing between them, because the client reads `previousSibling`. In the skeleton every side is in its template.
- A marker of another component in a side is fine when its root is in the side as well (`within` in `scan`), since both are then found at the same time. A marker above `last`, the highest marker the side's source holds, comes from another instance of the same component and is judged by the same rule.

- `$island` makes one object per call of a live component, passed to its root and its rows: `$c` decides where the captures go, `$list` adds the places of its rows, and `$d`, around the children of the root, writes the script last. A stack in the context would mix siblings up when one of them awaits.
- `<` in an island is written `\u003c`, so the data can neither close the script nor open a comment in it.
- In a branch that is not shown, `$list` gets `null` for the shown rows: the chain is not evaluated, because what guards it may be false, and every row is written in source order with none hidden. The first flush that shows the branch puts them right.
- A row that is a component is checked by `elementOfComponent` in `analyse/parts.ts`, which reads the one result of its declaration; `SS1300` says so when there is none. In a client list the component is a part whose element is `$row`, so it has no marker, and its skeleton still passes through `$m`, which turns the component's `Html` into a part of the template. In a projection it stays a component with a root of its own: `rowMark` puts the marker of the list on its element with `$m`, unless a live prop already marks it with `data-o`, and because that element may be a root of the same component, `$own` starts from its parent (`Projection.component`).
- An entry `{ name }` of a `class` or `style` object is written as its value alone, so `isBindingEntry` in `classify.ts` keeps the `name: ` of a derived read in short form out of it. In such a prop of a component the object is copied whole and keeps it. On the server the entry stays inside its object, so a row skeleton or a branch that is not shown writes `{ width: null }`: the entry has the range of its name and is met first (`bindingInBranch`).
- `$rows` writes `data-k` at the end of the start tag of a row's root, then the row template. The rows are emitted with `e.side` `"on"` even inside a branch, because `items` is `null` where the branch is not shown and no row is made; the skeleton is emitted with `"off"`, which leaves every binding out, so it cannot read a parameter of the callback.
- `SS3020` measures the instance captures and not the places of rows, which a list of 2000 rows would pass alone.

## Router

- `discoverRoutes(pagesDir, root)` takes the project root as a second parameter, because `Route.file` and each layout are relative to the root, which `pagesDir` alone cannot give.
- `collectRoutes` in `discover.ts` holds every rule over a list of root-relative paths, and `discoverRoutes` only walks the folder and hands it the list, so the tests can check the order on a shuffled list without depending on how the file system lists a folder.
  JavaScript's `<` on strings compares UTF-16 code units, which is the order SPEC 6.1 asks for; `localeCompare` is not.
- A path with any segment starting with `_` is never a route; the one such file that counts is `_layout.tsx`, and only when no folder above it starts with `_`.
- A route file is a `.tsx` page or a `.ts` file whose name holds a second extension (`sitemap.xml.ts`); any other file under the pages folder, a `.d.ts` included, is not a route.
  Only `404.tsx` at the top of the pages folder is kind `notFound`, with the pattern `/404.html`.
- A param is a whole segment, `[name]` or `[...name]`; `paramOf` in `routes.ts` reads it and nothing else does.
- `outputFile` and `pageUrl` know an index page from `route.file` ending in `/index.tsx`, because `/about/` and `/blog/` have the same shape of pattern and only the index writes `index.html` under `urls: "file"`.
- `pageUrl` passes each param value through `encodeURIComponent`, a catch-all value one part per `/`, and `outputFile` writes values as they are (SPEC 6.2).
  The static segments of a pattern are written as they are in both.
- Two routes have the same route (`SS2001`) when their patterns are equal after `[name]` becomes `[]` and `[...name]` becomes `[...]`.
  The diagnostic is reported on the later file in route order and names the first.
- `paramProblem(route, name, value)` in `routes.ts` says why a param value is not a valid URL path segment (SPEC 6.2): empty, `.`, `..`, or holding `/`, `\` or NUL; a catch-all value is checked one `/`-separated part at a time, so an empty catch-all is refused, matching `matchRoute`, which never matches `/docs/` to `docs/[...path].tsx`.
- `withBase(base, url)` in `routes.ts` joins `base` with its trailing `/` removed; the render pool uses it for `BuiltPage.url` and the worker for the page's `url`.

## Build

- `finalisePage(html, usage, { stylesheets, layout, file, expectedLayout, preloads, entry })` in `finalise.ts` puts `<!doctype html>` in front, replaces the first head token with `usage.head`, then one stylesheet link per given URL, one `<link rel="modulepreload">` per preload and, when `entry` is given, the page entry in one `<script type="module">`, and returns `{ ok: true, html }` or `{ ok: false, diagnostic }`.
  `layout` is the page's root layout, or `undefined` when its chain does not start at the top `_layout.tsx` (`rootLayoutOf`); `file` is the page file named in that case, and `expectedLayout` the layout path the fix names.
- `build(options)` in `src/build/index.ts` stops after the first step that reports an error, so `SS2010` is never reported beside `SS2004`; every later step is skipped and nothing is written.
  Its `finally` closes the pool, the server graph and the session, then removes `node_modules/.cache/statosphere/` itself, because `loadConfig` creates that folder before the server graph exists.
- The same `SS2004` on every page of one layout is reported once (`unique` in `index.ts`); `SS2010` is reported once per link in the source (file, offset, attribute, `href`), naming the first page in route order and counting the others.
- The link check (`linkResolves` in `links.ts`) removes the query and fragment, then accepts a path whose decoded form, without its leading `/`, is a file the build writes or a public file; a path under `<base><assetsDir>/` is compared without `base`, as `$u` records it.
  Otherwise the path must match a page by `matchRoute`, whose output file is written, so `/about` without the trailing `/` matches `about.tsx` like `/about/`.
  A folder path is not resolved to an `index.html` under `public/`.
- `write.ts` retries a rename of the output folder for a little over a second on Windows, which refuses it while another program, such as a virus scanner, has a file of the folder open.
- `write.ts` copies `public/` into `<outDir>.stato-new` first and then writes the build's own files. A public file with the path of a built file never reaches that step: `publicClashes` reports `SS2005` on it first, at offset 0 of the public file, naming the page or route file that writes the same path, or the CSS build or an imported asset.
  The comparison is by exact path, before the link check; a stylesheet bundle that no page links is not written and so does not clash.
  When the rename of the new folder fails, the old folder is renamed back to `outDir` before the error is thrown.
- Only the stylesheets some page links are written; the other files of the CSS build (assets from `url()`) are all written.
- Each render worker is opened with `stdout: true` and `stderr: true` and both are piped to the main process's stderr, so site `console.log` never reaches stdout, which `--report json` keeps for the report (SPEC 17.7).
- The `SS2003` output-file check compares `posix.normalize` of each output file.
- `createServerGraph(config, routes, session, root)` takes the project root as a fourth parameter, because `ResolvedConfig` holds no root and `Route.file` is relative to it.
- Every site module must be an esbuild entry for splitting to give it a chunk of its own, and only a build finds the components.
  `rebuild` starts from the route and layout files, and when the plugin loads a site module that is not an entry, it reopens the context with the new entries and builds again; the entry list only grows.
- Each module's code lands in `chunks/chunk-<hash>.mjs` (esbuild names every chunk `chunk`), and esbuild's `__export` helper gets a chunk of its own.
  Only the render entry and the files it reaches are written; the per-module entry files esbuild also emits re-export a chunk and are never loaded, so they are dropped.
- The server build does not set `publicPath`, because esbuild also puts it in front of the import paths between chunks, which Node then cannot load.
  The plugin loads each imported asset with a small esbuild build of its own that uses the `file` loader with `assetNames` and `publicPath`, and keeps the asset bytes in memory; the CSS build sets both directly, and the two give the same URL for the same file.
- The server build sets `minifySyntax`, because esbuild keeps `if (false)` from the `$dev` define without it.
- Metafile entry points of virtual modules read `<namespace>:<path>`, so the plugin resolves `stato:render-entry` to the path `render-entry` in the namespace `stato`, giving `stato:render-entry`.
- A CSS import in a server module resolves to its real path with `sideEffects: false` and loads as an empty module, so esbuild drops the import; a bare CSS specifier resolves with `createRequire`, because `packages: "external"` would make `build.resolve` return it as external.
- The plugin records each site module's runtime imports (`runtimeImports` in `nodes.ts`: imports and `export ... from`, type-only ones left out) in source order, resolving module imports with `resolveSite`, and records whether the module has a component function.
  `resolveSite` first tries `siblingFile`: a relative specifier that names a regular file as written, or with `.tsx` and then `.ts` added (the start of esbuild's own order), or with `.ts` and then `.tsx` in place of a `.js` or `.jsx` that is not there, is taken from disk, because each `build.resolve` call cost about 6 ms on the 200-component benchmark site. A library of 90 components that writes `./x.js` made 1,783 such calls, 10 s of its build.
  In dev the answers are kept between rebuilds in a `SiblingCache`: a page typed because it holds a tag in a variable is compiled again after an edit it can see to any component it imports, and walking its whole import graph on the disk took about 1000 `realpath` calls and 240 ms on the bench site. All answers are dropped when a file is added or removed, one when its file changes, and none is kept for a file `watch.ts` does not report (`ignored`: `node_modules`, a name with a leading dot, the output folder, outside the root). Plugins are still asked every time.
  Everything else goes to `build.resolve`: packages, `paths` aliases, folders, and any file whose real path differs from the one asked for (a link, or another letter case on Windows, the drive letter aside, because a shell may give it in lower case).
  With plugins in `esbuildPlugins`, `site-resolve.ts` wraps each one to record its `onResolve` callbacks, and `claim` runs those whose filter matches, in esbuild's order, before the disk is asked: a claimed import is the plugin's answer, an answer without a path ends the search as it does in esbuild, an unclaimed one goes to `siblingFile`.
  A plugin that changes `resolveExtensions`, `preserveSymlinks` or `external` in `initialOptions` switches `siblingFile` off (`standard`), because esbuild then resolves by other rules.
  Records, assets and diagnostics are sorted by path before `rebuild` returns them, because esbuild loads modules in parallel.
- A client-only import (`clientOnlyImports`) never loads in the server build, so the importer's record carries, right after that import, the CSS imports the plugin finds by reading the import graph below it (`clientCss`: `session.tree`, `runtimeImports`, `resolveSite`) in source order, stopping at a module that holds a component function (`holdsComponent` in `nodes.ts`); the helpers get no record of their own, since every record is a server entry.
- `module-store.ts` deletes only files it wrote itself, because `loadConfig` puts its temporary bundle in the same folder.
- In `css-graph.ts` a page links the entry of its layout chain first, then one entry per other module of `[route.file, ...used]` with CSS, each without the files the chain holds, sorted by the site-wide position of each entry's files; entries with the same file list are one stylesheet.
  `planCss` builds those reduced lists for every chain and every own list ahead of the render, because the CSS build runs before the pages say which components they used; `unique` drops the empty and the repeated ones.
  Each page's own CSS is an entry even when its module has no component, and a page links each URL once.
- Two CSS entries with the same output name that bundle to the same bytes get one output path, and esbuild's metafile names only one of them as its `entryPoint`; `buildCss` builds each entry left without an output again on its own, which gives the same path, and throws when that path is not among the files written, or when a page asks for an entry with no stylesheet.
- `createRenderPool({ entryUrl, site, workers, maxWorkers, renderTimeoutMs })` in `render-pool.ts`: `paths()` loads the render entry in the first workers, runs `paths` for every HTML route and returns `{ pages, diagnostics }`; `render()` and `renderFiles()` refuse to run until a `paths()` has returned no diagnostic, so `renderFile` is never sent before every `paths` answer; `close()` terminates the workers.
- `share` hands routes to workers: each free worker takes the next waiting route, and a route with params stays with the worker that ran its `paths` (`home`), so its props stay there by reference. A route without params may render elsewhere; `paths` is then asked again there, which runs no site code.
  Every `loadMs`, the time the first load took, the pool doubles while unbound routes wait, up to `maxWorkers`: waiting that long already cost as much as opening a worker. A worker that fails to load is left out, because the others do its work. `workers` opens that many at once and is for tests.
- Worker output is written to stderr chunk by chunk and not piped, because each pipe adds listeners to `process.stderr` and Node warns above ten.
  Each worker has one request in flight at a time, so `renderTimeoutMs` counts from when a request is sent, not from when it was queued; a worker that times out is terminated, and every later request to it fails naming its own route.
- Results and failures are read with `Promise.allSettled` and reported in route order, then `paths` order, so the error a build reports does not depend on which worker finished first.
- A site error crosses as `WorkerError` data; the pool throws an `Error` whose message is the worker's (the page URL, the route pattern and its file, then the original message) and whose `stack` is the original stack.
- The pool starts `new URL("../../dist/build/worker.js", import.meta.url)`, the same file from `src/build/` and from `dist/build/`, because the worker must import the `dist/render/` copy that emitted server modules reach through `statosphere/render`, or `stateOf` refuses the context; tests that drive the pool need `npm run build` first.
- A route with no params answers `paths` with one entry of empty params and no props, and its `paths` export, if any, is not called.
  The worker checks a `paths` result: a list whose entries each hold a `params` object of strings with every param of the route, each of which `paramProblem` accepts.
- The worker wraps the page's default export in `$k` with `{ params, props, url }`, then each layout from the innermost out with `{ children, params, url }`, and writes the outermost with a new context, so the root layout runs first and the page inside it; the text goes to `finish`; `url` is `new URL(withBase(base, pageUrl(...)), site)`.
- A non-HTML route's default export receives `{ routes, site }`, where `site` is the config's `site` string and `routes` holds the pages of kind `page` only, so `404.html` is not in it.
- The server plugin keeps each module's `Analysis` in the graph's `models` map, cleared when a build starts and filled as modules load, cached or not; its compile cache key is the source text plus the five-letter ids of that file's components, so a rebuild after an id collision recompiles only the colliding modules.
- After the entry list settles, `createServerGraph` builds the registry of live components from `models`; `fiveLetterIds` in `analyse/ids.ts` gives each component of a colliding group its five-letter id, and throws a plain error naming both components when two are still equal, before the server build runs once more with those ids.
  `ServerBuild.components` is sorted by id, then by hashed key.
- `build` runs the client build after render and before finalise, with an entry for each live component some page's usage record lists; a live component no page renders gets no chunk.
  Each entry is `{ in: "stato:component/<id>", out: "<assetsDir>/<file name>" }`, and the client plugin loads that virtual module as one re-export of `$<Name>` from the module's absolute path with `/` separators, or for a behaviour as a function that calls the file's default export with the root and its parsed `data-p`.
- The client plugin loads a module whose model holds a live component as its client variant (loader `ts`); any other module is left to esbuild as written.
  An imported asset goes through the same small esbuild build as in the server plugin (`loadAsset`), which gives the same hashed URL; the client plugin keeps its bytes too, because an import that only client code reads is pruned from the server variant and the server build never sees it.
- `ClientBuild.chunks` maps a component id to its entry chunk's URL, and `imports` is keyed by URL; both URLs have `base` in front, and `imports` follows static `import-statement` edges of the metafile, transitively.
  `ClientBuild.files` holds the chunks and the assets the client plugin loaded, sorted by path; `build` drops from it every path the server build's assets already hold, and the rest is written and joins the `SS2005` and link-check lists like any other output.
  A page's preloads are the chunks its eager entry chunks import, without the entry chunks themselves, sorted.
  A lazy component's chunks are neither preloaded nor counted in `scriptBytes`; `PageReport.chunks` lists them after the eager ones.
- `pageEntry` names the imports `a` to `z` and then `a1`, `b1`, …, never a keyword, and writes each chunk URL as a JSON string with `<` as `\u003c`, so the entry cannot end its own `<script>`.
  Its own names (`M`, `L`, `A`, `F`, `Q`) are upper case, so no import can take one of them.
- A page entry with a lazy component holds a table of chunk URLs and one `import()`, shared by all strategies: one written `import()` for each component does not fit the 900 bytes of SPEC 25.1.
  Its selectors match a prefix of `data-l` (`^=v`, `^=id`, `^=in`, `^=m`) for the same reason; a new strategy must keep the prefixes apart.
  Nothing compiles the entry's text to `target`, so it holds no syntax newer than `import()`.
  An `interact` root listens to three events and `n` keeps the second one from attaching it again.
- A `.client.ts` module never reaches analyse or emit: the server plugin answers its load with `behaviourStub`, and only the client graph reads the real file.
  Its module record is marked `component`, so its stylesheets, those its imports reach included, form an entry of their own that only the pages that render it link.
  Its chunk's name gets the id when another file gives the same name, because two equal files of the same name would share one output path and esbuild's metafile would name one of them.
- `pageScript` in `report.ts` counts the entry text and every chunk the page loads (entries and preloads); `scriptGzipBytes` is the same bytes, concatenated, through `gzipSync` at level 9.
- `paths-store.ts` keeps each route's entries with the page module object that produced them, and gives them back only while that module object is the one asked about; a failed `paths` is not kept.

### Policy, manifest and redirects

- `$r` records the text of each author `<script>` and `<style>` in the page context, where the render knows it came from JSX, and `finish` hashes it after the `$id` and head tokens are replaced. A scan of the finished page would hash what `raw()` wrote too, and allow it.
- A browser hashes the text its parser made, in which every line ending is one newline, so `sourceHash` does the same.
- Hashes go to the directive a browser reads: `script-src-elem`, else `script-src`, else a `script-src` made from `default-src`; the same for styles.
- The type table is in `src/build/manifest.ts`, so the manifest and `src/dev/static.ts` cannot disagree.
- `redirectFrom` is the one rule for which redirect a path belongs to: its old path, or the file of its stub. The config check for circles and the dev server both use it, so a config the build takes cannot loop in dev.
- `redirectClash` compares folders too, because a stub at `rss.xml/index.html` cannot be written beside the file `rss.xml`.
- `stato preview` refuses the manifest by the real path of the file it found, since Windows gives a file a short second name.
- With `--emit redirects` no stub is written: Netlify serves a file that exists before it reads its redirects, and the `!` that turns this round is an error on other hosts that read `_redirects`.
- `_headers` has one rule for the folder of hashed files and one for each other file; where a public file is in that folder, each hashed file has its own rule instead. No two rules match one URL, because some hosts join the values of every rule that matches.

- A `<script>` of a data type, such as `application/ld+json`, is hashed like any other. No browser asks for that hash, and it does no harm.

### The page script

- `inlineScript` bundles the page entry with the chunks the client build wrote, not with the modules, so the compiler plugin runs once and the component budgets measure what other pages would load. The entry imports every chunk statically there, and lazy roots still wait for their trigger.
- The wrapper closes on a line of its own: esbuild keeps a `//!` licence comment at the end of the bundle, and it would take the rest of the line.
- The script listens for the first `readystatechange`, which is the change to `interactive`: module scripts run right after it, so both forms start with the same document. `<!--` and `</script` in it are written with `\x3C`.
- The name of an entry file is a hash of its text, made here and not by esbuild, because the entry is known only when its page is rendered.

### Stack traces

- `createStackMap` builds the server modules a second time only when a frame needs a map. esbuild counts a source map in the hash of a file name, so maps made with every build would give a module a new name when only its lines moved, and dev would reload it.
- That second build compiles nothing: the plugin gives esbuild the code the first build kept (`written`), with its map. An output is used only when its text equals the first one's, apart from hashes; if a file on disk changed in between, the frame stays as it was.
- In `emit-server`, `from` sets the splice's glue to the element being written, so generated code maps to its tag and not to the author code copied before it.

### Source packages

- esbuild runs the resolve hook for every import of every module at each rebuild, so what `node_modules` holds is read once per rebuild (`installed`) and forgotten at the next start.
- The server build keeps packages external, and `build.resolve` answers with that rule, so the file of a source package is asked of a small build without it (`resolveSourcePackage`). The hook that does this must accept an empty namespace: `build.resolve` passes one when the compiler looks up facts, and a skipped lookup makes a read of a package's store a constant.
- A linked package keeps its real path, such as `../ui-kit/src/notice.tsx`, in diagnostics and frames. Ids use `modulePath`, the package name and the path inside it, so they are the same linked and installed.
- npm does not install the peer of a linked package, so `examples/ui-kit` has `statosphere` as a dev dependency and its own `npm install`. Without it TypeScript finds no JSX types for its files.
- When the site is inside its package (`kit/example`), the package folder is watched and what changes under the site is left to the site's own watcher.
- `copySite` copies the `file:` packages of a site into its `node_modules`, so the unit tests use the kit installed and the browser tests use it linked.

### Libraries

- A library has one more build than a site: `ServerGraph.bundle` bundles the server variants by entry into `<entry>.js` and `chunks/`, and `buildClient` gets every live component, since nothing is rendered.
- `libraryFormat` in `src/build/library-manifest.ts` goes up with any change to the manifest or to what emitted server code asks of `statosphere/render`. A library is built by one version and rendered by another, and this number is all that tells.
- The address of an asset is a token, `\uE000a<hash>\uE001` (`assetToken`), because it is known only at render. `finish` fills it in and notes the asset as used. Client code uses `new URL("…", import.meta.url)` instead, only when `buildClient` is given `library: true`: the test hook builds one chunk in memory, where that address means nothing. A token must reach the HTML whole, so a component that cuts up or encodes the address of an asset gets a broken one.
- A CSS file of a library names its images relative to itself, so `css-graph.ts` sets no `publicPath`. The manifest's `uses` lists what a file loads later: the images of a stylesheet, the chunks and assets of a chunk. `renderPage` follows it to fill `files`.
- With `mount: true` the client build runs a second time with every component `removable` (`removableForm` in `library.ts`). It is a build of its own so that no page shares a chunk with it: esbuild would move code both need into one file, and the bytes of a page would follow the option. `test/library-mount.test.ts` compares the files with and without the option.
- `mount.frame` in the manifest is found by `frameEntryPath` in esbuild's metafile, which names the resolved path of a virtual entry, not the name it was asked for.
- A module of a library notes itself for its JSX outside a component even when it has no component by name, as `export default () => <html>…`, so that its stylesheet reaches the page.
- The manifest holds the length of each source line, not the source, so `renderPage` can give line and column (`placeOf`).
- `src/library/render.ts` is what `renderPage` and `mount` share, and returns the result itself, not a promise, when no component is async. `mount` depends on that: the content is then in place before the call returns.
- The names in a library's ids are the package name and the path from the config file, as in a source package. The name comes from `package.json`, so a rename changes every id.

### Mounts

- `src/mount/` runs in an editor's browser, in its own TypeScript project, and shares the patching (`patch.ts`), the live roots (`roots.ts`) and the record (`record.ts`) with the dev client. `patch.ts` and `roots.ts` know neither the overlay nor events, and get what differs as options.
- `frame.ts` is not part of the editor's bundle. It is a file of the library that `window.ts` loads with a `<script type="module">` into the document of the mount, because an `import()` runs in the window of the code that calls it: chunks imported from the editor would see the editor's `document`. It leaves itself in a `Map` at `Symbol.for("statosphere.mount")`, by file name. Libraries built by one version have the same script and so the same name, and may share an entry, because the script is asked for each chunk by its whole address; another version has another hash.
- The HTML is parsed with `innerHTML` in a document of `createHTMLDocument`, on an element with the tag of the one mounted into, because `<tr>` parses only in a table. Nothing runs or loads there. That document has scripts off, so `<noscript>` is turned back into text (`settle`). WebKit does not mark the script of an `<svg>` as already run, so `settle` takes those out. Only WebKit shows it.
- A hole must reach the parsed tree: a `<td>` in an `<h2>` is dropped by the parser, and the editor would wait for a hole that never comes. `parse` compares the names rendered with the names found.
- The live element of a hole is kept in `patcher.holes` and put in the place of the new, empty one, also when everything around it is replaced. `moveBefore` keeps the focus, and throws when the new place is not connected, so the new content is inserted first and the holes are moved into it after. For the same reason, while there are holes, what an update takes away leaves only when the whole pass is done (`leaving`): a hole may move to a place that comes later.
- The live roots of a pass attach at its end, in one call (`arrived`), so the eager ones of an update keep the order of the document. A lazy root waits for the eager ones that are still loading (`eagerDone`), because on a page the entry has attached those before any trigger can fire.
- `dispose` of a mount asks its roots without naming a node, because a script may have taken a root out of the element, and a test of containment would miss it.
- The attributes of a hole's element are compared with those of the last HTML, as everywhere, so what an editor adds to it stays.
- The content of a `<template>` belongs to a document with no window. A mount in a hole of a hidden branch therefore takes its base address from the editor's window, and a live component there is reported.
- `order` and `shown` in `mount.ts` decide between updates in flight: a result is dropped when a later one is already in place, not when a later one was only asked for, so one that fails leaves the earlier.
- Ids of `$id()` start with `s<n>_`, where `n` counts all mounts, whatever their document: content of a `<template>` has a document of its own and comes into the page later. It differs from what the page gets, `s<n>`, and an editor must not store it.
- React mounts an effect twice in development, and the second `mount` comes before the promise of the first has settled. `mounted` holds the dispose function from the start for that reason.
- The canvas and the published page can differ in the order of attributes and in `data-enhanced`; `test/browser/editor.spec.ts` compares them without either.

## Dev server

### `stato dev`

- `src/dev/site.ts` runs updates, page renders and closing one after another (`serial`), so a render never meets a half-loaded build: a render is two worker messages, `paths` then `render`, and a `load` between them would lose the page index.
- The render worker switches to a new entry only after the server, client and CSS builds have all succeeded.
  It imports the entry's modules as soon as the server build has written them (`renderer.prepare`, the `import` message), which runs their module-scope code but changes no page; a failed import is ignored there, because the `load` that follows reports it.
  A server build with an error writes nothing to the module store.
  Pages therefore come from the last good build for as long as there are errors.
  The module store belongs to the dev site and outlives a reopened server graph; `pin` keeps the files of the last good build past the three versions kept, because a new worker loads them again.
- `server.ts` waits for `settled` before it matches a route, so a page asked for during a rebuild is looked up in the build that results from it.
- The server graph's entry list only grows while it settles.
  Before the next build of a warm graph, `settleAgain` drops modules the render entry no longer reaches, and after a failure starts again from the route files: otherwise the error of a module nothing imports any more would never clear.
- Dev keeps its server modules in `node_modules/.cache/statosphere-dev/<port>/`, because `stato build` and `stato check` remove `node_modules/.cache/statosphere/` when they end.
- The model cache (`src/compiler/analyse/cache.ts`) is told what changed and never compares text; `imports` holds type imports too, which esbuild's own graph does not, and for a module that asks for types (one with a live component or a tag that is not a lower-case name; `typed` in the cache) every module below it, because a type-only or client-only module has no entry of its own in the cache.
  A `.ts` file nothing imports may declare global types, so it clears the whole cache; `imports` also lists `.json` and JavaScript files, which may be imported for their types.
  Without a `cache` option the plugin compares source text, as a build does.
- An edit reaches the importers of a module only through its surface (`src/compiler/analyse/surface.ts`): its text without hidden bodies, its facts, every module it imports or re-exports, type imports included, and whether it holds a component.
  A body is hidden when it belongs to a function that is a statement, a `const` or the default export of the module, and the function's result type is written or every `return` gives JSX and the last statement is one. JSX has one type whatever is in it, so an importer cannot tell two such bodies apart. TypeScript looks a name in a parameter or a result type up among the values the body declares as well (`f(): typeof x { const x = 1; … }`), so a body that declares any name its head reads is shown. An assignment to a parameter in the body undoes what TypeScript narrowed for a function in a default value, so a body is shown too when the parameters hold a function. An early `return;`, a cast around the JSX or an end that can be reached makes the type depend on the body.
  Deliberately not hidden: methods and constructors, since a constructor gives untyped fields their type; functions inside other functions, since an assignment in one changes what TypeScript narrows in its neighbours; generators with no written type; and everything in a module with a `let` or `var` at module scope, for the same narrowing. In doubt a body is shown: the cost is time, and the other mistake is stale output.
- Analyse and emit-server read the tree of a component used as a row, which its surface does not cover, so `Compiled.trees` lists the other files whose tree those two asked for, and any edit to one drops the module. A new read of another module's tree through that session is noted by itself.
- `src/dev/surfaces.ts` reads a surface before and after `session.changed`. The one before is worth something only when the compiler had not read the edit yet. It reads a file again only when told of it, except after a restart of its process and after a file came or went (`invalidateAll`), when it reads everything. After those, a file is trusted again once it has had a notice of its own, or once the whole model cache was dropped, when nothing older is left to keep.
- In dev the CSS build starts with the server build, from the module records of the last good build, and its result is used when the new records are equal. It is not started early once a site plugin has run an `onLoad` in the server graph or registered an `onStart` or `onEnd` there (`ran` in `site-resolve.ts`), since such a plugin may hand what it saw to its CSS callbacks. An `onResolve` alone does not count, since many plugins see every import. What each importer asked the `onResolve` callbacks for is compared with the build before (`askedAnew`), and a difference drops the early result. The records would not do: they hold stylesheets and site modules only. A plugin that opens the importing file in `onResolve`, and hands on what it read there while the import stays the same, is not noticed. `createCssGraph` runs its builds one after another, because the first may still run when a failed edit is followed by the next.
- The client plugin keeps what `emitClient` wrote for as long as the analysis is the same object, which the model cache guarantees for a module that was not compiled again.
- The CSS graph rebuilds on every edit to a module, whatever changed, and for a watched file no build reads when the site has plugins (`restyle` in `site.ts`), and `classify.ts` compares the built URLs, which hold a content hash: a plugin in `esbuildPlugins` may generate rules from class names in any module.
- A component's `code` (`src/build/client-graph.ts`) is a hash of its chunk and the chunks it imports, without the source map comment and without the hash in each imported file name; esbuild hashes the source map into the name, so names change when a component only moves down a line.
- On Windows each top folder is watched recursively and the root on its own; on Linux every folder is watched on its own, because Node's recursive mode there misses a file replaced by a rename.
  A folder that is itself touched gets a new watcher there: the old one stays with the deleted folder when it was replaced.
  `watch.ts` never trusts the event's kind: it compares each touched path's times, size and inode with what it saw last.
- `src/build/module-resolve.ts` answers the imports between server modules in a render worker from their names. Node's own resolver asks the disk several times for each, about 30 ms after an edit that renames 41 modules on Windows. It takes only names with a content hash and leaves the rest to Node: keeping what a package name resolved to saved nothing that could be measured, and `createRequire` goes through the same hook.
- `module-store.ts` writes the new files 64 at a time, so a large site does not run out of file handles, and deletes the old ones after `write` has returned, because an edit to a component renames every module that imports it: 41 files on the bench site, 55 ms one by one. The next `write` waits for the deletion.
- Timed edits (`test/helpers/edit-time.ts`) never repeat a text: the worker keeps modules it has loaded, so going back to an earlier text skips the import and looks about 100 ms faster than a real edit.
- `entry.js?t=<n>` answers `location.reload()` for a page the server no longer remembers, such as a tab restored after a restart.
- Browsers open at most six connections to one host over HTTP 1.1 and each open page holds one for events, so a seventh tab of the same dev server waits.

### The dev client

- The client pairs each node of the served HTML, parsed again, with the node in the document (`pairs`), and afterwards compares server HTML with server HTML only.
  A node is paired with the first one that has the same name and attributes, or by position when both sides have as many of that name; otherwise it stays unpaired, because a script may have put another beside it.
  A node it cannot find, or that a script removed, throws `Lost`, and the page reloads.
- `DOMParser` marks scripts as already run, so an inserted script would never execute; any difference that adds, removes or changes a `<script>` throws `Lost` for that reason.
- `DOMParser` parses `<noscript>` as elements and a document with script parses it as text, so its children are never paired and it is replaced whole.
  A `<template>` is replaced whole too, and compared by `outerHTML`, because `isEqualNode` does not look at its content.
- `$same` runs the binding on a shallow copy of the element and compares parsed styles, not the attribute, because the server writes `--a:1` where the browser writes `--a: 1;`.
  A comment put into the copy tells a text binding from the rest: writing `textContent` removes it.
  An expression that throws is left alone, because a build evaluates it only at the first flush.
- A lazy root that has not attached sits in `waiting` with an `AbortController`, which `dispose` aborts; a trigger that fires during the import finds the signal aborted and does not attach.
  `restoreStale` looks only at roots with an instance, so it leaves a waiting root alone; a root that had attached is attached again at once after an `html` or `component` event, without its trigger.
  `attachedIn` gives each new root the instance it follows: the one with the same place among the roots of that component, when their number is the same.
- State across an edit: the dev form of an attach function calls `$me.keep` with a key, the first values, and functions that read and write the state. The key is the text of the declarations and of the types of the module, so no type is resolved. `Recorder.dispose` reads the values, and `resume` writes them to the next instance after attach, so listeners, effects and the first flush are those of a new instance.
  The values are read before the cleanups run, because a cleanup may assign state. `isPlain` refuses what belongs to the old instance. `mount` calls `attachRecorded`, which passes no old instance.
- A root in a hidden side has no node the page can find with `querySelectorAll`. The dev client and `mount` watch the document as the page entry does, and `createRoots` remembers the root around each running one (`parents`), so that dispose also stops those that sit in a hidden side, which still run.
- The server keeps the chunks of the last two builds only, and a chunk renamed by a move sends no event, so the URL a waiting root holds may be gone.
  `fetchAttacher` then refreshes the page's record once and tries again.
- In dev a component whose handlers assign state has a `$flush` even with no binding, so state is always frozen at the end of a run.
- In dev a component with effects in its flush always gets the guard and the loop, and `$loop` ends the flush at the hundredth pass with `SS4002`. The index it reports is the first effect of that pass after which a bit was set.
  Dispose sets `$busy` before it runs the cleanups, so a cleanup that assigns state starts no flush in the instance that is going away.
- `src/dev/browser/record.ts` replaces the functions and constructors of SPEC 18.3 with `Proxy` objects once, when the dev client's module is evaluated, which is before any chunk's: a chunk may keep `setTimeout` in a module-scope constant.
  With no current instance a call goes straight to the browser's own function. Prototypes of the constructors are left as they are; `disconnect`, `observe`, `close`, `terminate` and the `on…` handlers are own properties of the one object made for an instance.
- The current instance is set only while its code is on the call stack, and each entry gives back the one before it, so a click inside a handler returns to the outer instance.
  Handlers, `$client` bodies and callbacks need nothing emitted, because they run inside attach or inside a callback registered there. The flush is bound to its instance, because a flush can also start from a promise callback, and its effects are the instance's.
- After an `await`, code is the instance's when the function is written in the component's body: a handler, a `$client` body, a client function or a function nested in them.
  It is not in an `async` function at module scope, in an imported module or in a `.client.ts` file, which are copied or bundled as written, nor in a function with a `for await` or `await using`, or in an `async` generator, which also stop where no call can be written; the part before the first `await` is.
  A callback given to something the table does not list is not the instance's either: `.then`, `queueMicrotask`, `element.onclick = …`, a library's own events.
- A listener of the page's own that an instance sets off synchronously, with `click()` or `dispatchEvent`, runs on that instance's stack, so what it sets up then is recorded as the instance's.
- A listener is found again by target, type, capture and the author's function, so `removeEventListener` works from any code and a second registration is ignored, as the browser does.
  The browser cannot say what is already registered: a function that code of no instance registered first and an instance registers again runs twice in dev, and a function two instances share belongs to the first.
- The record holds a listener's target weakly, and no function it keeps may close over the target or the listener, or an element removed from the page would live as long as the instance; a `FinalizationRegistry` drops the entry.
  Closures made in one function share one scope, so such a function is made in a function of its own (`undoOf`, `dropOf`).
- An observer is recorded while it observes: `disconnect()` drops it and a later `observe()` records it again. One whose last target was given to `unobserve` stays until `disconnect()` or dispose.
  An observer, channel or worker the code never closes stays in the record, with its callback and what that closes over, for the life of the instance.
- What a replaced instance still sets up, when an `await` it was in comes back, is undone at once.
  An `on…` handler of its sockets, channels and workers no longer runs: `close` fires after dispose, and `socket.onclose = connect` would connect again without end.
- `ownersReach` reads `data-t` as well as `data-r`: a branch of an outer component that is hidden inside an inner root leaves only its template there.
- `$find` for a side of a branch runs right after its lookup, before the template's content is read, so a missing side is `SS4004` and not a `TypeError` with no explanation.
- `$keys` runs before `$list<n>` in the flush, on the keys of the whole source. It sends a repeated key as JSON and a missing one as `null` or `undefined`, which is how the message tells them apart. The index of `SS4005` is the place of the list in `component.lists`.
- `$signal` makes the object a fetcher is given in dev, with `signal` as a getter. The check is a microtask queued before the fetcher runs, so it comes after the fetcher returned and before anything it waits for; a fetcher that first reads `signal` after an `await` is `SS4006`.
  The index of `SS4006` is the place in `component.resources`. `report` sends one code once for each component and index, so two instances of a component give one report.
- `parseReport` in `dev/server.ts` takes the control characters out of what a report sends, because any page can post one and its values are printed to the terminal.
- Dispose aborts a resource's request and clears its controller, so what the old instance asked for changes nothing when it comes back.

- `<script data-d>` is data and never runs, so `runs` lets hot reload insert and replace it with its root; any other script reloads the page.
- An island that is missing is `SS4004` with the index -1, reported at the root of the component.

### The static server

- `src/dev/static.ts` splits the request path on `/` and percent-decodes each segment on its own, so `%2F` and `%5C` can never join two segments; a segment that is `.` or `..`, or holds `/`, `\` or a NUL (and on Windows a `:`), makes the request a 404, and empty segments are dropped.
  The file found is then passed through `realpath` and must still be inside the `realpath` of the root, so a link inside the folder cannot serve a file outside it.
- A folder path is one ending in `/`; a request for a folder without the trailing slash is a 404 below level 2, where it is a `301` to the folder. `Location` is made from the decoded segments, encoded again, so a path such as `//host` cannot lead to another site.
- Level 2 reads the manifest on each request, so a build made while the preview runs is served with its own headers. An output without one, of any tool, is served with the types of the extension table and no policy.
- With `host` given, the `Host` header must name an allowed host, alone or with the bound port, ignoring case (an IPv6 host in brackets); a request without a `Host` header is refused too.
  The allowed hosts are the host itself; for `localhost` also `127.0.0.1` and `::1`; for `0.0.0.0` and `::` those three and every address of `os.networkInterfaces()`, read on each request so a changed address is picked up. `0.0.0.0` itself is never allowed, so the printed URL for it uses `localhost`.
- For `localhost`, given or not, the server listens on `127.0.0.1` and then on `::1` at the same port, because Node binds only the first address `localhost` resolves to; `EADDRNOTAVAIL` or `EAFNOSUPPORT` on `::1` is ignored. Without `host` nothing is checked.
- At level 2 a text type carries `Vary: Accept-Encoding` whether it is compressed or not; `gzip` or `*` with a `q` above 0 in `Accept-Encoding` turns compression on.
- Methods other than `GET` and `HEAD` get 405 with `Allow: GET, HEAD`; HTML, CSS, JavaScript and plain text carry `charset=utf-8`, because the build writes UTF-8.
- `src/cli/commands/preview.ts` resolves `outDir` against the working directory, refuses a missing folder with a pointer to `stato build`, and returns 0 on `SIGINT` or `SIGTERM`; `test/preview.test.ts` stops it with `process.emit("SIGINT")`.

## Browser helpers

- `src/client/` is its own TypeScript project (`src/client/tsconfig.json`), emitting to `dist/client/`; the root `tsconfig.json` excludes the folder and references the project.
  `src/render/attributes.ts` imports `../client/safe-url.ts`, which `tsc` rewrites to `../client/safe-url.js`: the same relative path in `dist/` as in `src/`, so it resolves at run time.
- `safeUrl(url, media)` reads the scheme as a browser does: leading control characters and spaces skipped, tabs and line breaks removed anywhere, case ignored.
  It must be given a string. Removing every white-space character would be shorter, but `data: image/png` would then pass as `data:image/`, which the browser test of `test/browser/helpers.spec.ts` caught.
  It returns the URL unchanged when it is allowed; the caller says whether the attribute is a media `src`.
  A first path segment that holds a colon is read as a scheme, so `a_b:c` is `#` and `./a_b:c` passes.
- `stato:helper/<name>` resolves in the client build to the module beside the running compiler, with the extension of the plugin's own file: `dist/client/<name>.js`, or `src/client/<name>.ts` when tests run the source. An unknown name throws.
  The plugin reads the file itself and gives it to esbuild under the name `stato:helper/<name>`: the metafile, which esbuild hashes into a chunk's name, would otherwise hold the path from the site to the installed package, and the same site would get other file names in another folder.
  It resolves with `sideEffects: false`, so an import nothing uses is dropped. esbuild puts the helper in the chunk of the one component that uses it, and in a shared chunk, which the page preloads, when several do.
- `reconcile` keeps its rows between passes and reads the page once, in the first. It walks the items beside the rows it had and builds a map of keys only where the two part, so a pass that changes no order builds none. The map is filled from the last row to the first, by place, so that of two rows with one key the first is found and the places after them stay right.
  The pass takes `rest`, the bits a row with the same item must still look at (0 for none, -1 for a whole pass), and `given`, which is 0 when the source did not change; the pass then walks the items it had, so no item and no key is asked for. `ClientList.again` is a list whose rows read state its source reads too: such a row may change though its item is the same, so every row is looked at. `passArguments` in `emit-client/lists.ts` writes both. `still` says that the parent of the list must not be moved (`ClientList.still`).
  A pass must not start inside another, which removing a row with the focus can cause through another component. So `movesRunHandlers` gives `$busy` to every component with a list and a store, a context or a live prop, as SPEC 11.2 asks.
  A flush that throws before it reaches the list has dropped the bits of what changed, as it has for every other block; the list is right again when its source is next assigned, except that a row with the same item, which reads the other state that was dropped, waits until that state is assigned again.
  A row is marked with the object of its pass, not taken out of a list, so a pass that throws in the middle has changed no order. `whole` is false until a pass has come to its end, and while it is false the next pass takes everything, whatever it is told.
  `text` writes an empty string for `undefined`, as `textContent` does; `data` would write the word.
  When a row came back before one it stood behind, the longest increasing run of old places stays and the others move. With the focus in a row, a row whose place would cross the focused one is left out of the search, so every run it finds holds that row.
  Rows go in from the first to the last. Each insertion before other rows makes a browser look at all of them again when a stylesheet has `:nth-child` or `:nth-of-type`: 10,000 rows took 68 ms from the last to the first in Chromium 159, and 12 in order (measured 2026-12-23).
- Keys compare as strings, but few strings are made: in the map a number stays one, any other key is made a string, and a string that is the text of a number is that number. A map is built only while an old row is left. `reconcile` does not write `data-k`: the fill gets the key as `$key` and writes it where the list reads it in the page (`findsItem`, a started component, dev). Setting it on 1000 rows cost about 0.6 ms of the 24 a creation takes in Chromium 159 (measured 2026-12-23).
- The delegated handlers of a row part (`writeRowListeners` and `writeRowHandlers` in `emit-client/events.ts`) hang on the row, as one object by event, under a symbol of the part's module, and `$on_<Name>` adds one listener to the parent of the list. Their elements are looked up when the row is made, not when the event comes, because a page translator or an extension may have put others beside them by then. That parent holds 0 under the same symbol. A listener walks the path up to the first such parent and runs the row only when that parent is its own, since one list can stand inside the parent of another.
- An element of a row part is reached by `firstElementChild` and `nextElementSibling`, never by `children`. That makes a live collection for each parent, which the browser then looks after at every insertion: 25 ms more for 10,000 rows (measured 2026-12-23).
- The template of a row holds a space where the fill writes a text (`ServerEmit.skeleton`), and `text` in `src/client/reconcile.ts` writes into that node. A text node that `textContent` makes later cost about 22 ms more in layout for 10,000 rows. Where a page translator has put elements in place of the text, `text` writes `textContent`.
- `test/browser/helpers.spec.ts` bundles each helper and runs it in the three engines; it holds what `safeUrl` lets through against the browser's own `URL`.
  `\\host/x` is left out of its list: `safeUrl` lets it through as a relative URL, and Chromium on Windows alone reads it as `file://host/x`.

## Tests and fixtures

- `test/helpers/site.ts` writes each test site to `.tmp/<name>/`, deleting what was there, so every test uses a site name no other test file uses, and test files can run in parallel.
  It links `.tmp/<name>/node_modules/statosphere` to the repository root as a junction, which `fs.rmSync` removes without following.
- Tests cannot import `typescript`, so `session.ts` exports `startApi`, the default `createApi`, for the tests that wrap or replace it.
  The test that `close` ends the child process reads the API's private `client.channel.child`, the one place a test reaches into the TypeScript API's internals.
- `test/diagnostics.test.ts` loads `src/build/index.ts` with a computed specifier, so the type check and the run do not need that file before the first project-shape folder exists.
  A folder `ss4xxx` is the browser shape and is run by the browser tests, not here.
- A project-shape folder's `trigger/` and `near-miss/` are each a whole site with the `tsconfig.json` of SPEC 5.2, so its near miss must build cleanly; the CLI test in `test/build.test.ts` runs `dist/cli/main.js` in a child process for `stato` and `main` with `--config` for `statosphere`, since both binaries are that file.
- `test/helpers/emit.ts` copies the files it is given into one `.tmp/` site with a `tsconfig.json`, opens one session on it and gets each tree with `session.tree`; `test/fixtures.test.ts` and the single-file shape of `test/diagnostics.test.ts` both use it, one session per test file.
- `test/fixtures.test.ts` imports `createContext` and `finish` from `dist/render/index.js`, the module the emitted `statosphere/render` import resolves to through the junction, because `stateOf` refuses a context made by another copy of the module; `npm test` therefore needs `npm run build` first.
- A feature fixture's `page.html` is the finished HTML with one `\n` added; with a `layout.tsx`, the layout gets the page as `children` through `$k`, as in the worker, and `finalisePage` is applied after `finish`.
- `UPDATE_FIXTURES=1` makes `test/fixtures.test.ts` write `server.ts`, `client.ts`, `layout.server.ts`, `page.html` and an `entry.js` that exists instead of comparing them.
- `emit` in `test/helpers/emit.ts` returns `{ server, client, diagnostics }`: `client` is the client variant when the model holds a live component and analyse reported no error.
  A feature folder whose `input.tsx` has a live component must hold `client.ts` and one without must not, and every `data-r` in `page.html` must appear as `"[data-r=<marker>]"` in `client.ts` unless it is a wrapper `<span data-r>`, in a row too.
- `test/browser/reactivity.spec.ts` attaches the expected `client.ts` of `fixtures/effect`, `fixtures/finally`, `fixtures/refs`, `fixtures/events`, `fixtures/branch-nested` and `fixtures/branch-signup`, with `report` and `fetch` passed in, so what the fixtures expect is also what is shown to work.
  Its images come from a routed origin that can hold or refuse one, and a media element's ready state is a getter put on the prototype, so no media file is needed.
- `test/browser/bindings.spec.ts` runs each row of "Binding statements" on a fresh element and compares the attribute with the same tag parsed from `$a`'s output; a `style` row compares `style.cssText`, because the browser normalises the declaration text, and uses `width`, where `0` is valid and `1`, `"x"` and `true` are not on both sides.
  The page-side code is typed structurally, because `tsconfig.check.json` has no DOM library.
- `test/diagnostics.test.ts` checks that each single-file trigger's diagnostics have a two-line message, a fix and a non-empty range inside `trigger.tsx`.
- `test/fixtures.test.ts` also checks that capture slots agree between `server.ts` and `client.ts`: the offsets each `$c` and `$v` writes are the model's slots in order, and the `data-p` and `data-v` destructurings in `client.ts` read as many values. `emit` returns the `model` for this.
- `srcdoc` bound to state, on any element, is refused in `analyse/bindings.ts` (SPEC 21); its case sits with the owner decisions in `test/analyse.test.ts`, outside the count.
  A binding on a `<script>` element is refused beside it, by `checkScript`: its text, and its `src`, `href` or `xlink:href`. A row's bindings pass through the same function.
- `test/analyse.test.ts` holds the 18 named-refusal cases and asserts the count, one case per allowed position, the uses an `SS` code covers, and the uses the allow-list rule refuses with no code and no row.
  The cases of the code review of PR 4 (a derived constant or a state-reading call in a refused binding position) sit in their own `describe`, outside the count, because each is a further form of a row that already has its case.
- The collision test of `test/build.test.ts` counts the server build's runs with a site plugin in `stato.config.ts` that records each `onStart` per esbuild context on `globalThis`, since the config is imported in the test's own process.
- `copySite(name, from, skip)` in `test/helpers/site.ts` leaves out the top-level entries named in `skip`; `test/invariants.test.ts` skips `node_modules`, `dist` and `package-lock.json` of `examples/site`, because the copy has its own `node_modules/statosphere` junction.
- A feature folder may hold `entry.js`, the page entry for its usage record with `/_stato/<id>.js` as each chunk's URL and the default config.
  A `.client.ts` file in a feature folder is given to analyse as written and to the rendered page as the plugin's stub; `fixtures/behaviour` has a file that throws in Node, so running it would fail the test.
- `examples/site/src/components/clip.mp4` and its poster `clip.png` were made with these commands, run in that folder; the page imports both, so the build hashes them:
  `ffmpeg -f lavfi -i testsrc=size=320x180:rate=10:duration=2 -an -c:v libx264 -profile:v baseline -preset veryslow -crf 28 -pix_fmt yuv420p -threads 1 -movflags +faststart -map_metadata -1 -fflags +bitexact -flags:v +bitexact clip.mp4`
  `ffmpeg -f lavfi -i testsrc=size=320x180:rate=10:duration=2 -frames:v 1 -map_metadata -1 -fflags +bitexact -flags:v +bitexact clip.png`
- The media page uses each component eagerly as well as lazily, so its entry imports every chunk statically and no request waits for a trigger there.
  `test/browser/media.spec.ts` therefore checks the requests of lazy chunks on a copy of the site whose page has `<EagerMedia />` taken out; keep that tag on one line of `media.tsx`.
- `media.spec.ts` replaces `play` and `pause` with recorders, because a headless browser may not decode the clip, holds the callbacks of `requestIdleCallback`, and holds the carousel's timer, recognised by its delay; the tests run both by hand, so none depends on time.
- An `interact` root needs an element that takes focus before it attaches, or `focusin` never fires: on the media page the carousel's list has `tabindex="0"`, and the video's button is not hidden while it waits, except where the browser says scripting is off.
- The `type="email"` input of `Signup` has the browser's own validation: an address with no `@` never reaches the submit handler, and only an empty one shows the error.
  `media.spec.ts` submits the empty address first and then puts `novalidate` on the form for the other bad ones; the parity and hot-reload tests submit the empty one only.
  Submit the form with Enter in the input, never a click on the button, which would take the focus, and only once the root has `data-enhanced`, because before that the form really submits: a GET to the page it is on, with no address, since the input has no `name`.
- `test/record.test.ts` imports `src/dev/browser/record.ts` by a computed URL, because `tsconfig.check.json` has no DOM library, and gives `install` a scope of its own, so the test runner's timers stay as they are.
- The recording tests in `test/browser/hot-reload.spec.ts` give each thing a component sets up its own number and count which numbers still answer, so none depends on how often a timer runs.
  An edit to a component replaces every instance, so the test of an instance that stays changes a prop of the other one in the page.
- WebKit gives Playwright one `pageerror` for uncaught errors that have the same text and the same stack, though the page gets an `error` event for each, so a test that counts errors gives each its own text.
- The product list of `examples/site` asks for its data only on Refresh (`when: "manual"`): a request at attach would replace the built rows at a moment no test controls, and the parity test compares the document right after attach.
  Its image and link addresses in `public/api/products.json` are files of `public/` and anchors on the shop page, because a JSON file cannot name a hashed asset and the site test follows every link.
- `python3 -m http.server` lets 5 connections wait, and Windows refuses the next one, so with many Playwright workers a chunk or an image of any page may fail with `ERR_CONNECTION_REFUSED`. The two lists of the shop page therefore use one image each. `--workers=2` makes it rare.
- The clip of `examples/site` is H.264 in MP4. Playwright's WebKit on Windows downloads a WebM video whole and then neither reads nor refuses it, so `load` never fires on the page (WebKit 27.2; VP8 and the VP9 clip the site had before, with no code of ours on the page). MP4, MP3 and WAV load there.
- WebKit runs in Playwright's own image where the machine cannot start it. From the repository root, with the tag of the installed `@playwright/test`:
  `docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD:$PWD" -w "$PWD" mcr.microsoft.com/playwright:v1.65.1-noble npx playwright test --project=webkit`
  The repository is mounted at its own path, because the test sites link to it by absolute path, and `--user` keeps what the run writes in the repository yours. It uses the `node_modules` and `dist` of the machine, so it needs Linux x64 and `npm run build` first.
- The parity snapshot rewrites the markers of `data-c`, `data-r` and `data-t` to one form for dev and build, inside every `<template>` too, because `querySelectorAll` does not enter a template and `outerHTML` writes its content.
- The carousel keeps its position in the list's scroll offset and nowhere in the DOM, so its timer cannot change the document between two snapshots of the parity test.
- The parity test is one test for each journey through `examples/site`, not one for all of it, because Playwright gives each test 30 s and a WebKit step takes two to three times longer while the whole suite runs. The pages of a journey share storage, so a page that reads what another saved belongs in the journey of that page.

- `test/helpers/attach.ts` loads a fixture's `page.html` in a browser page and attaches its `client.ts`; its `before` runs between the two, which is how `lists.spec.ts` stands in for a value the browser restored.

### Invariants over all output

- `test/invariants.test.ts` copies `examples/site` to `.tmp/invariants-a/` and `.tmp/invariants-b/` and builds each with `build()`, because `build()` writes to the config's `outDir` under the root and has no output override; the checks below read the first build's `dist/`.
- No page of the output with no live component holds a script or preload the compiler adds, and a page with a live component holds exactly one page entry.
  A page has a live component when some element carries `data-c`; the compiler's additions are the forms it writes, `<script type="module">` and `<link rel="modulepreload"`, so a `<script>` the author writes in JSX with another `type` is allowed.
  `about.html`, which has no live component, also holds no `<script>` in any form, matched as `<script` followed by whitespace, `/` or `>`, in any case.
  Why: a page with no live component ships no script (SPEC 17.3), so any such script is a leak of client code onto a static page.
  Enforced by `staticPageScripts` and `scriptElements` over every `.html` file (`test/invariants.test.ts`); guarded by the guard cases beside them, which feed a static page with an entry and a preload, an author JSON script, a live page with its entry, `<script>` in three forms, and `&lt;script&gt;`, `<noscript>` and `<scripts>`.
  Exceptions: an author `<script>` whose `type` is not `module`.
  Source: SPEC 17.3, 23.2 and 25.1.
- The `Counter` of SPEC 4 on `examples/site`, its entry file plus every chunk that file imports statically, is at most 300 bytes and imports nothing; the page entry for that one eager component is at most 200 bytes, and the entry of a page with five components, one for each strategy, at most 900; `about.html` holds no `<script>` (SPEC 25.1, "0 bytes" of compiler-added script).
  Why: the ceilings are the test of the compiler approach (SPEC 26); a miss is a finding for the owner, never an edited number.
  Enforced by `test/sizes.test.ts`, which builds the site once, finds the chunk from the entry's import, follows its static imports with `staticImports`, and measures `pageEntry` for the component alone with the built URL; guarded by the case beside it that feeds `staticImports` a `from` import, a bare import and a dynamic one.
  `Tabs` of SPEC 11.3 on the same site, its entry file plus its static imports, is at most 450 bytes; each component's chunk is found through the entry's id map, because the entry imports components in id order.
  The entry of the media page, which attaches two components and one behaviour under all five strategies and imports all three statically, is held to the same 900 bytes; the entry with five components measures the longer form, with a table of chunk URLs.
  `AmbientVideo` of SPEC 10.5 on the media page is at most 400 bytes and imports nothing; measured in M3 at 394 bytes.
  `Signup` of SPEC 8.7 on the media page is at most 450 bytes and imports nothing; measured in task 8 of M3 at 401 bytes, with the media page's entry at 833.
  Measured in task 3 of M1: `Counter` 260 bytes, entry 181 bytes; in task 5: `Tabs` 356 bytes, and 423 bytes with `Tab.body` typed as JSX, which turns the ownership filter on; after the final review of M1, 449 bytes with the filter on (428 before the delegated lookup took the first own match on the event's path), and `Tabs` with the filter off still 356.
  Exceptions: none.
  Source: SPEC 25.1.
- The `reconcile` helper is at most 1400 bytes (set by the owner: SPEC 28.2) and `text`, in the same module, at most 120 (chosen by M8B, for the owner to confirm), and the `safeUrl` helper at most 150, each bundled alone and minified for the default `target`.
  Why: a helper is paid for by every page that uses it (SPEC 25.1); a miss is a finding for the owner, never an edited number.
  Enforced by `test/sizes.test.ts`; the measured size is in the failure message, and an empty bundle fails too. Measured in M8B: `reconcile` 1170 bytes in its first round and 1399 in its second, `text` 114; in M5: `safeUrl` 149.
  Exceptions: none.
  Source: SPEC 25.1.
- The inline code of a resource is at most 350 bytes: a component with one resource less its twin with three state variables and the same bindings, both minified as a build writes them.
  Why: the code is written in every component that fetches (SPEC 25.1); a miss is a finding for the owner, never an edited number.
  Enforced by `test/sizes.test.ts`, whose two sources are fixed by decision Z3 of M5; the fetcher's text counts. Measured in M5: 242 bytes.
  Exceptions: none.
  Source: SPEC 25.1.
- Every `setAttribute` of a URL attribute in a fixture's `client.ts` takes its value from `$safeUrl(...)`, or from a local `$u<i>` that the test right before it set to `$safeUrl(...)`, the form of a client-list row. The function `$url` that several of them share is held to the same form, with `$name` as the attribute.
  Why: a URL from state or from a response could otherwise run script when it is followed.
  Enforced by `uncheckedUrls` over every `fixtures/*/client.ts` (`test/invariants.test.ts`), before minification, while the helper still has its name; guarded by the guard case beside it, with an unchecked attribute, one whose check is not the outermost call, a checked one and `srcset`; and by a second one on the form of a row and on `$url`, each as the emitter writes it, with the check taken out, and with an attribute set beside it.
  Exceptions: `data`, which is a URL attribute on `<object>` only, and the emitted text does not name the element.
  Source: SPEC 21.
- No JavaScript file of the output calls a rune by its own name, such as `$store(`.
  Why: a module that reaches the client build without being compiled fails in the browser with `$store is not defined`, and its own errors are never reported.
  Enforced by `runeCalls` over every `.js` file of the output (`test/invariants.test.ts`), where the compiler's own helper names are minified away; guarded by the guard case beside it.
  Exceptions: none.
  Source: SPEC 13.3 and 16.4.
- No output file contains the text `innerHTML`, read byte for byte as Latin-1 so binary files are scanned too.
  Why: generated code that assigns HTML strings in the browser would bypass escaping and `safeUrl`.
  Enforced by `innerHtmlUses` over every file of the output (`test/invariants.test.ts`); guarded by the guard case beside it, with text and binary input.
  Exceptions: none.
  Source: SPEC 21 and 23.2.
- Every `<script>` and `<style>` in every HTML file of the output, and in every reviewed `fixtures/*/page.html`, is closed exactly once: each opening tag is followed by its closing tag, no closing tag of either element appears outside one, and no `<script>` holds `<!--`. A closing tag of the other element inside one is text and does not count.
  Why: the browser ends these elements at the first closing tag, so a script the compiler writes itself (the page entry, a data island, the store `reflect` script), which never passes through `$r` and `SS2006`, could otherwise end early and turn the rest of its text into HTML.
  Enforced by `rawTextProblems` (`test/invariants.test.ts`); guarded by the guard case beside it, which feeds it a JSON island holding `</script>`, a doubled `</style>`, an unclosed `<script>`, `<!--` in a script, and text, `<scripts>` and the other element's closing tag that must pass.
  Exceptions: none. `examples/site` has neither element in M0, which is why the fixture pages are scanned too; `fixtures/raw-text/page.html` must be among them.
  Source: SPEC 7.4, 21 and 23.2.
- Two builds of `examples/site` in two different folders write the same file list with the same bytes.
  Why: output that depends on the project's absolute path, the time, file-system order or worker timing would change between builds and break caching and review.
  Enforced by `treeDifferences` over the two output trees (`test/invariants.test.ts`); guarded by the guard case beside it, which feeds it a changed byte, a file only in the first tree and a file only in the second.
  Exceptions: none.
  Source: SPEC 16.6 and 23.2.
- Every reserved attribute of SPEC 7.5 in an HTML file of the output sits where its owner puts it: `data-p`, `data-l` and `data-enhanced` only on an element with `data-c`; `data-l` with one of the values `visible`, `idle`, `interact` and `media:<query>`; `data-i` and `data-v` only on an element with `data-r`; every `data-r` value is the `data-c` value of some ancestor with `data-c` followed by digits only, not necessarily the nearest, since an element passed as children into another live component's root keeps its own instance's marker (owner decision of 2026-11-23); `data-t` only on a `<template>`, under the same rule as `data-r`, and a `data-r` inside the template obeys it too; `data-d` only on a `<script type="application/json">` whose parent is a root with no `data-p`; an empty `<template data-t>`, which a client-list row has for a side that is shown, only right after its side, with no text between: an element with the same `data-r`, or one with none when no element before it in that parent has it; `data-k` only on an element that is followed, among the later children of its parent, by nothing but others with `data-k` and then a `<template data-t>`, its value being free text; `data-x`, which names the live contexts a root provides, only on an element with `data-c`; and `data-o` only on an element with `data-c`, its value the `data-c` value of a root around it followed by digits only. An element with `data-o` may have `data-i` and `data-v`, as one with `data-r`.
  The media page of `examples/site` holds every form of `data-l` and one `<template data-t>` for each of its five `Signup` forms, which the test asserts; the scan reads the fixtures' `page.html` files as well as the example site, for the cases the site does not have.
  Attribute names are read from inside start tags only, ignoring case, and the content of `<script>` and `<style>` is skipped, so text and attribute values that mention a name do not count.
  Why: those attributes belong to the compiler and the page entry, and one in the wrong place would make client code attach to the wrong element or read another instance's data.
  Enforced by `markerProblems` (a small tag-stack walk, `elements`) and `misplacedShared` over every `.html` file (`test/invariants.test.ts`); guarded by the guard cases beside them, which feed each misplaced attribute, a marker inside another live component's root, a marker of a root it does not sit in, a marker with a suffix, a marker with no root, a tag inside a script, an empty template away from its side, and every later name in lower and upper case, inside text, inside a value and as a prefix of a longer name.
  Exceptions: none.
  Source: SPEC 7.5, 16.5 and 23.2.
- `dependencies` in the root `package.json` holds exactly `esbuild` and `typescript`.
  Why: every other package would be installed into every site that uses StatoSphere.
  Enforced by `dependencyProblems` (`test/invariants.test.ts`); guarded by the guard case beside it, with an extra package, a missing one and no `dependencies` field.
  Exceptions: none.
  Source: SPEC 24.

- The suite `puck` of `scripts/upstream-suites.ts` bundles `test/puck/src/` with Puck and React in `.tmp/upstream/puck/` and drives it with `test/puck/drive.ts`. Its overlay takes the clicks of the pointer, so the test clicks the buttons of a block by script. A drag needs a pause before the first move and before the drop, because Puck decides after a delay.
- `scripts/upstream-suites.ts` runs the tests of two other projects, unchanged but for the two lines below, at the commits it names. Their packages are installed in their own checkout under `.tmp/upstream/`, so Cypress and the rest are no dependency of this repository.
  Why: a copy of a suite drifts from it, and a pass then proves little. The specs `todomvc.spec.ts` and `js-framework-benchmark.spec.ts` ask the same in three browsers and offline, which is why they are in the gate and the script is not.
- The TodoMVC suite at that commit cannot pass for any app that stores its todos: it calls `reset` on a spy, which its version of Cypress no longer has, and after a reload it goes on with rows of the page before. Its own `knockoutjs` app fails the same three tests. `todomvcRepairs` renames the call and looks the rows up again, changes no assertion, and stops the run when a line it repairs is not there exactly once. Upstream leaves these checks out for the apps it maintains; stato runs all 29.
- The TodoMVC app writes its own `localStorage` entry instead of using `persist`, because the suite looks for a key that holds a bare array of todos and a store writes `[version, fields]`.
- `examples/js-framework-benchmark/stato.config.ts` sets `entry: "file"`, because the policy the upstream CSP check serves allows no inline script, not even by hash.

- `statosphere/library` imports its own code and `node:crypto`, and nothing else, statically or dynamically.
  Why: a program renders pages with no compiler, bundler, process or worker, and `renderPage` reads no file (SPEC 17.9); one import of a shared build module could bring all of them in.
  Enforced by "what statosphere/library imports" (`test/invariants.test.ts`), over the import graph esbuild reports for `src/library/index.ts`, and by the modules a program really loads (`test/render-page.test.ts`); guarded by the case beside the first.
  Exceptions: `node:crypto`, for the hashes of a policy.
  Source: SPEC 17.9.
- `src/render/` and `statosphere/mount` import nothing of Node.
  Why: the render code runs in an editor's browser (SPEC 17.10), where a bundler stops at a `node:` import.
  Enforced by "the render code, which also runs in an editor" (`test/invariants.test.ts`), over the import graph esbuild reports; guarded by the case beside it.
  Exceptions: none.
  Source: SPEC 17.10.
- No page of the output holds `data-h`, and no chunk for a mount holds `innerHTML`.
  Why: a hole is a place in an editor, and the chunks for a mount are generated client code like any other (SPEC 17.10 and 21).
  Enforced by `markerProblems` (`test/invariants.test.ts`), guarded by the case beside it, and by `test/library-mount.test.ts`.
  Exceptions: `src/mount/mount.ts` itself parses with `innerHTML`, in a document that runs nothing.
  Source: SPEC 7.5, 17.10 and 21.

## Tooling and CI

- Only files under `src/compiler/ts/` import `typescript` or any `typescript/*` path, type-only imports and re-exports included.
  Why: the TypeScript session is the one place that talks to the compiler, so its batching and restart rules cannot be bypassed and the rest of the compiler stays free of the TypeScript API.
  Enforced by Biome's `noRestrictedImports` rule, with an override that turns it off for `src/compiler/ts/**` (`biome.json`); guarded by `test/invariants.test.ts`, which lints probe files in a temporary copy of the config.
  Exceptions: `src/compiler/ts/**`, the session's own folder.
  Source: design, "Choices made here that SPEC.md leaves open".
- No module in `src/client/` has a top-level side effect or module-level mutable state: no top-level statement that runs, no top-level `let` or `var`, and no top-level `const` whose initialiser calls, constructs or awaits something outside a function body.
  Why: each helper is imported only by the components that use it, and a module that does work or keeps state on import cannot be tree-shaken, so its bytes would reach pages that never use it.
  Enforced by the Biome plugin `lint-rules/no-client-side-effects.grit`, which `biome.json` runs on `src/client/**` only; guarded by `test/lint-rule.test.ts`, which lints probe files in a temporary copy of the config and of `lint-rules/`. Any test that copies `biome.json` must copy `lint-rules/` too, or Biome stops at the missing plugin.
  Exceptions: one `const` holding a `new WeakMap()` in each of `src/client/props.ts` and `src/client/context.ts`, which the rule accepts by path; a second one in either file is reported. A `const` holding an array or object literal with no call in it is not reported.
  In the rule, a declaration's `kind` cannot be matched, so `let` and `var` are found by the declaration's text not starting with `const`; and two bound nodes compare correctly only inside an `if`, so keep that shape when editing it.
  Source: SPEC 24; design, "Alternative M".
- A version is released only from a tag on `master` that names the version of `package.json`, with dated notes in `CHANGELOG.md`, a published page for each diagnostic, and guides on the site that show the files of `examples/guides/`.
  Why: every error the compiler prints links to its page, and a version on npm cannot be replaced.
  Enforced by `scripts/release-check.ts`, run in `release.yml` before `npm publish`; guarded by `test/release.test.ts`.
  Source: SPEC 26.
- `scripts/smoke.ts` starts npm through `npm_execpath`, because Node refuses to start `npm.cmd` without a shell on Windows. That variable exists only under `npm run`.
- `biome.json` leaves out `.claude/worktrees`, where an agent's git worktree holds its own copy of `biome.json`, which Biome refuses as a second root configuration.
- `biome.json` turns off Biome's formatter and its assist actions, because the repository uses no formatter and no tool rewrites the source's layout or import order.
- `tsconfig.check.json` extends `tsconfig.json`, emits nothing, and allows `.ts` import extensions, because tests and scripts import `src/` files by their `.ts` path and Node runs them by stripping types.

## Test helpers (`src/test/`)

- `module.registerHooks` calls its hooks synchronously and an esbuild plugin is asynchronous, so the compiler is a worker thread (`compiler.ts`) and `ask` in `hook.ts` blocks on `Atomics.wait` until it has answered. The answer comes over a `MessagePort`, read with `receiveMessageOnPort`, because a blocked thread runs no event handler.
- The worker is started with `execArgv: []`. It would otherwise inherit `--import statosphere/register` and register the hook in itself.
- The first site module Node asks for is the entry of one esbuild bundle, whose output is thrown away: the bundle is run for what the server plugin compiles and for where esbuild resolves each import. Node then gets every module by itself, so `import.meta.url` is right and a module two test files import exists once.
- What each plugin loads is caught by wrapping its `onLoad` (`recording`), so a file a site's own plugin compiles works in a test too.
- A module with a live component gets one more line for each, which tells `registry.ts` which function has which id. `attach` finds the client chunk by that function.
- The client chunks are built once for all components known so far, and are served from memory under `stato-client://`. They share one copy of a store, as on a page.
- The first line of a compiled module registers its live components with `statosphere/test`, each with a function that returns it. It cannot wait for the end of the module: a test file may `await` its tests, and they would run first.
- The main thread sleeps in `Atomics.wait` while the compiler works, so it hears no `error` or `exit` event of the worker. The worker therefore answers for its own death (`dead: true`), and the next request opens a new one.
- `placeInSource` (`src/compiler/plugin.ts`) moves an esbuild error from the emitted line to the author's by its text, taking the nearest equal line. A line that is only in the emitted module gives the file alone. When every such error is in a module the compiler refused, the server graph reports the refusals and drops the errors.


## Starting a site (`create-stato-site/`)

- A template never carries the names `.gitignore` or `package.json`: npm leaves the first out of a package, and `site.ts` writes the second. `_gitignore` is renamed on the way out.
- `utilities.ts` knows every class name of the templates, and an unknown one is an error, so a class added to a template needs its utilities there. The templates write one class name in each `class`.
- `pnpm-workspace.yaml` names the permission to run the install script of esbuild twice: `allowBuilds` for pnpm 11 and later, `onlyBuiltDependencies` for pnpm 10. pnpm 9 refuses the file without `packages`.
- The empty `yarn.lock` keeps Yarn 2 and later from taking the site for a part of a project in a folder above it.
- The palette is that of www.statosphere.dev, dark for every visitor, and stands twice: in `templates/css/plain/src/styles.css` and in the theme of `templates/css/tailwind/src/styles.css`. A test holds the two equal. Yellow is only for a value a live component changes and for the focus ring.
- Every animation of the starters is CSS and runs only under `prefers-reduced-motion: no-preference`. The one tied to scrolling moves a card and never fades it, because a page can come to rest with a card half in view, and its text must stay readable there.
- `scripts/starters.ts` puts the packed `statosphere` in the place of the range, because the version it names is not on npm before the release. So it cannot see whether npm serves that version.
