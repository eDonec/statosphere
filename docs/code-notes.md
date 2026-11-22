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
- The shapes of `csp`, `budgets` and `load` in `src/config/define.ts` are provisional until their milestones, because `SPEC.md` 5.3 does not give them; only the default is accepted until then.
- `validateConfig` refuses a `base` that does not start with `/` and an `assetsDir` that is empty, absolute on either platform, or has a `..` segment.
  The checks that need the project root are `checkFolders(config, root, configFile)`, which `loadConfig` runs after `validateConfig`: `outDir` must not resolve to the root or a folder above it, nor be or hold `srcDir`, `publicDir` or the config file, because the build swaps `outDir` whole and removes the old one.
- `projectOf(cwd, config)` in `src/cli/commands/build.ts` gives the project root for `stato build` and `stato preview` alike: the folder of `--config` when given, otherwise the current folder.
- `src/cli/main.ts` exports `main(argv, io)` for tests and runs itself only when the real path of `process.argv[1]` is this module, because npm's bin links on Unix are symlinks.

## Types

- `src/types/` is excluded from `tsconfig.json`: `index.d.ts` re-exports `dist/index.d.ts`, and as a build input it would make `tsc --build` refuse to overwrite its own output (TS5055).
- `src/types/jsx.d.ts` and `runes.d.ts` are global scripts, so `declare namespace JSX` is the one namespace in the repository; TypeScript finds the JSX types there because `statosphere/jsx-runtime` (`jsx-runtime.d.ts`) only references `jsx.d.ts` and exports nothing.
- Regenerate `src/types/jsx.d.ts` with `node scripts/gen-jsx-types.ts` (an output path may be given) whenever the `typescript` version changes; `test/fixtures.test.ts` compares the checked-in file with a fresh run byte for byte.
  The generator opens a session on a throwaway project in the OS temp folder with `lib: ["esnext", "dom"]` and reads `lib.dom.d.ts` from `session.files()`, because `scripts/` may not import `typescript`.
- Every entry of `scripts/jsx-attribute-exceptions.ts` must still match `lib.dom.d.ts`: a removal names `Interface.property` as the DOM library declares it, and the generator fails on an entry that matches nothing, so a new TypeScript version cannot leave the table silently stale.
- Every generated attribute has the type `Value` (string, number, boolean, `null` or `undefined`), because SPEC 7.3 gives a meaning to each of them on every attribute kind; only `class` and `style` have their own types, from the `types` table.
- `Children` in `src/index.ts` is the union of everything SPEC 7.4 renders, not `Html`, because TypeScript checks a JSX child by its own type: `<Card>text</Card>` passes a `string` to `children`. At run time a component's `children` is always what `$h` returns, an `Html` or a promise of one.
- `on*` handlers are one template-literal index signature, `` `on${Capitalize<string>}` ``, so a handler's event is typed `Event`; the DOM library names events in lower case and cannot give the camel-case names of SPEC 7.2.

## TypeScript session

- `session.types` sends every node it is given in one `checker.getTypeAtLocation(nodes)` call, which the API sends as one `getTypeAtLocations` request.
  Every call of the API is a message to the compiler's child process, so analyse collects all the nodes of a module it needs types for and asks once; a loop of one-node calls is the cost the session exists to avoid.
  The nodes of one call come from one file, and the error after a second failure names that file.
- `openSession` opens the project on the first call that needs it, not when it is created, so a compiler that fails to start fails that call, which then names its file.
- A dead child process shows as an `Error` whose `code` is `"EPIPE"`, on the next request and also on `api.close()`.
  The session then closes the old API, ignoring that error, builds a new one with `createApi`, reopens the project and repeats the request once (`run` in `session.ts`).
  A second `EPIPE` on the same request throws an error naming the file of `tree`, the file of the nodes of `types`, every file of `changed`, or the `tsconfig.json` for `files`, so a file that always crashes the compiler cannot loop.
- Nodes belong to the process that parsed them.
  The session records the restart count of each tree it returns; when `types` is given nodes of a tree from before a restart, it parses the file again in the new process and finds each node by kind, `pos` and `end`.
- A `Type` cannot be moved to a new process the same way, so `typeToString` on a type fetched before a restart restarts the compiler and throws an error that asks for the types again.
- `changed` calls `snapshot.update({ fileNotifications: { changed }, ensurePrograms: true })` and then disposes the old snapshot, because the child process keeps every snapshot that is not disposed.
  Trees and types fetched before `changed` are stale; ask for them again.
  A change to one file updates the types of the files that import it, because the update rebuilds the whole program.
- `session.declarations(nodes, ownFile)` is one `checker.getSymbolAtLocation(nodes)` request; each declaration handle carries its file and node kind with no further request, and only a handle in `ownFile` is resolved to offsets (`getStart` and `end`), because resolving one in `lib.dom.d.ts` fetches that whole file.
  `DeclarationSite.file` and `TypeProperties.declaredIn` are the compiler's path keys: forward slashes, and lower case on a file system that ignores case, so compare them with `SourceFile.path` or after lower-casing, never with a path built by `node:path`.
- The calls that take a `Type` (`typeToString`, `unionMembers`, `properties`, `elementTypes`) are not repeated after the compiler exits, because a type cannot move to the new process: they restart it and throw an error that asks for the types again, and `generation()` has then risen by one.
  Measured on 7.1.0-beta: `unionMembers` is one request for a union and none otherwise, `properties` is five (properties, their types in one batch, call signatures, construct signatures, the type's symbol) and `elementTypes` is two for an array (`isArrayType`, `getTypeArguments`), one for a tuple and none for a type that is not a reference.
- `createQueries` (`queries.ts`) remembers what it fetched by type id and drops it all when `session.generation()` changes; the verdict methods read only what `prime` fetched and throw for a type that was not primed, so no rule can cost a request per node by accident.
  `Html` is the object type declared in the package's own `dist/render/html.d.ts`, found from `import.meta.url`, which gives the same file from `src/compiler/ts/` and `dist/compiler/ts/`; a class type is refused like any value JSON cannot hold (SPEC 8.8), and a TypeScript library file is one named `lib.*.d.ts`.
- The TypeScript 7.1 API returns file names with forward slashes (`C:/Users/...` on Windows), whatever form the path was given in.
- `nodes.ts` re-exports `Node` and `SourceFile` from `typescript/ast`, so the rest of `src/` names syntax types without importing `typescript`.
- A component function (`isComponentFunction` in `nodes.ts`) is a function declaration, arrow function or function expression whose body holds JSX and that is named with an upper-case first letter; a function expression or arrow takes the name of the variable it initialises.
  In a page module (`pageModule: true`) the default export is a component whatever its name.
  Its body holds JSX when a JSX element, self-closing element or fragment appears anywhere in it, nested functions included, so `return ok && <p />`, `const body = <p />; return body;` and `return items.map((item) => <li>{item}</li>)` are all components.
- `runeOf` in `nodes.ts` names the rune of a call whose callee is a rune identifier or a property of one, so `$ref.all()` is a call of `$ref`.
  It reads syntax only: a local variable named like a rune is still a rune, because runes are compiler keywords (SPEC 3).

## Analyse

- `refuseNamed` in `analyse/index.ts` makes one walk in source order and throws a plain `Error`, with no `SS` code, at the first refused node, so a module with several refused constructs reports the first one.
  It takes the place of M0's `refuseLaterFeatures` and keeps its detection: a rune by `runeOf`, an attribute matching `on[A-Z]` on any element or starting with `on` in any case on a host element.
  Until task 3 of M1 it also refuses `$state`, `$derived` and every `on*` handler, so no live component reaches `findComponents` through `analyse`; `test/analyse.test.ts` calls `findComponents` on a `Work` directly.
  `$id` and `$dev` are not refused, and neither is a spread attribute on a component.
- The error location comes from `location` in `diagnostics/index.ts`, which `emitServer` uses too.
- `findComponents` finds every component function, nested ones included, and marks it live from its own body only: a component function nested in it is skipped.
- A component's export name comes from `exportNameOf` in `ts/nodes.ts`: `export` on the declaration or its variable statement, `export default` of the function or of its name, or the first `export { name as alias }` in source order for a top-level declaration.
- `idKey` resolves `file` against `root` and makes it relative to `srcDir`, so `test/helpers/emit.ts` sets `srcDir` to the folder of `file` and a fixture's key starts with `input.tsx#`.
- The plugin's `component` flag of a module record is `model.components.length > 0`.

## Emit

- `emitServer({ file, sourceText, tree, pageModule, rootLayout })` in `emit-server/index.ts` returns `{ code, ranges, diagnostics }`; `file` is the root-relative path with `/` separators, written once as `$file`, and `pageModule` makes the default export a component whatever its name.
  It reads the syntax tree only, which comes from `session.tree`; `typescript/ast` has no parser of its own, because TypeScript 7 parses in its child process.
- Output is built by one `createSplice` over the source: `emitRange` copies the gaps between rewrite points (outermost JSX, `$id()`, an expression body that gains `$ctx.used`) and insertion points (the `$ctx` parameter, `$ctx.used($file);`, `const $file`), and each rewrite copies its own sub-expressions through `emitNode`, so JSX inside `{...}` is compiled in place.
  An insertion inside a rewritten node is left to that node's own `emitRange`, so it is written once.
- The `statosphere/render` import line is known only after the body is written, so it is put in front of the spliced text and every recorded range is shifted by its length.
- `Splice.insert(text, mapTo)` records an empty range at `mapTo`; `copy` may copy a range twice, because a `<meta>` key built from an expression copies that expression once for the key and once for the attribute.
- JSX text follows TypeScript's whitespace rule (`cleanText` in `jsx.ts`): lines are trimmed at line breaks only, whitespace-only lines are dropped and the rest are joined with one space, so a single-line `" "` is kept.
- Constant JSX text and constant attribute values keep a character reference such as `&amp;` or `&copy;` as written and escape a bare `&`, `<` and `>` (and `"` in an attribute), so no entity table is needed.
  A string that becomes a JavaScript value (a component prop, a URL attribute, a `<meta>` key) is decoded by `decodeReferences` as TypeScript decodes JSX strings: numeric references, and the 253 XHTML names of `jsxCharacterReferences` in `html-tables.ts`; any other name is left as written.
  That table was taken from Babel's JSX entity table, which holds the same 253 names TypeScript does.
- The children of `<style>` and `<script>` (`rawTextElements` in `jsx.ts`) skip escaping and go to one `$r` call; constant text is passed decoded, because the browser does not decode references there.
  `$r` joins every child before it looks for `</style`, `</script` or `<!--`, so a sequence split over two children is found, and reports `SS2006` into the page's usage record on the children's source range, so every bad element is listed, not only the first.
  An SVG `<style>` or `<script>` is treated the same, though inside `<svg>` the browser parses it as ordinary text: there a `<` would start a tag and a reference would be decoded, which nothing checks yet.
- A constant attribute is written into the `$h` literal by `constantAttribute`, which follows the same table as `$a` in `src/render/attributes.ts`; the two must change together.
- Every URL attribute goes through `$u`, constant or not, with the offset of the attribute's first character as `start`.
  A host element's attribute name is looked up in `urlAttributes` in lower case and written to `$u` in lower case, so `<a HREF={u}>` is checked by `safeUrl`; `xlink:href` is in the table as the SVG form of `href`.
- String literals are written with `JSON.stringify`, with U+E000 and U+E001 written as `\uE000` and `\uE001` (`literal` in `jsx.ts`), so a head token stays readable in an expected `server.ts`.
- A tag is a host element when it is a namespaced name or an identifier that starts with a lower-case letter or holds a `-` (`isHostTag` in `nodes.ts`); anything else is a component, called with its tag copied from the source.
- `<Head>` is any tag whose name is a local binding of `Head` imported, not type-only, from `statosphere`; fragments among its children are flattened, and each remaining child is one entry.
  A `<meta>` key comes from `name`, else `property`; an expression value gives `"meta:" + (value)`; a `<link>` is canonical only for a constant `rel` that is `canonical` in any case.
- The head token goes after the last direct child of the first `<head>` element that is a `<meta>` with `charset` or a constant `name` of `viewport` (any case), else straight after `<head>`; `headToken` in `emit-server/head.ts` is the one copy of its text, which `src/build/finalise.ts` imports.
- A component with no parameter gains `$props: unknown, $ctx: RenderContext`; one with parameters gains `, $ctx: RenderContext` after its first; a parenthesis-free arrow parameter is wrapped in parentheses.
  The parameter list is parenthesised when the character before `parameters.pos` is `(`.
- Every component function records its use, whether or not its module imports CSS, because CSS can reach a component module through a module with no component (`moduleCss` in `src/build/css-graph.ts`).
  `$ctx.used($file);` goes right after a block body's `{`, on its own line with the first statement's indentation when that statement starts a line; an expression body becomes `($ctx.used($file), <body>)`.
- `emitServer` no longer refuses constructs of later milestones: `analyse` runs before it, in the plugin and in `test/helpers/emit.ts`, and throws those refusals (see "Analyse").
  A spread attribute on a component is compiled as an object spread.
- `emitServer` also throws a plain `Error` for a use of the render context outside every component function: `$id()`, a component call, `<Head>`, or a URL attribute, since `$u` takes `$ctx`; JSX inside a function nested in a component is inside it.
  Without this the emitted code would compile and then fail at render with a `ReferenceError` for `$ctx`.
- A component whose first parameter is a rest parameter is refused the same way, because `$ctx` cannot follow a rest parameter.

## Diagnostics

- `definitions` in `diagnostics/index.ts` is built from one static list; a code is registered by importing its `ss<code>.ts` default export into `index.ts` and adding it to that list.
- `format` prints the first line of the range only, with the underline stopped at the line end and at least one caret, and keeps the tabs of the source line in front of the underline so it lines up in a terminal.
  The message's own line breaks are kept and indented; the first line of the message is the one-line message, the rest is why it is refused.
- A code's file exports its definition with `satisfies DiagnosticDefinition<...>`, not a type annotation, so the stage that reports it calls `fix` without a check for `undefined`.
- `SS2001` is about whole files, so it is reported at offset 0 of the later file, with an empty range.
- `SS1010` is checked on host elements only, against `reactAttributeNames` in `html-tables.ts`, and its range is the attribute's name; its fix is the attribute as written with the HTML name in place of the React one.
  A name not in that table is left alone, upper-case letters or not.
- `SS1011` covers the children that remain after JSX whitespace is removed, so `<br></br>` is not reported and `<br> </br>` is; its range runs from the first child to the last.
- Emit goes on after `SS1010` or `SS1011`, so one run reports every such attribute and element in a module.
- `SS2002` is found by the worker when it answers `paths` for a route with params whose module has no `paths` function; it crosses as `WorkerError.diagnostic`, and the pool returns it in the `diagnostics` of `paths()` instead of throwing. It is reported at offset 0 of the page file.
- `SS2003` compares params by their entries sorted by name, and reports one diagnostic per repeated params value; the repeated entries are left out of the output-file check.
  For the output-file case the pool first records the output file of every route with no params, non-HTML routes included, then walks the pages of dynamic routes in route order and `paths` order, so the page reported is always a dynamic route's; both cases are reported at offset 0 of that page file.
- `SS2004` is reported at offset 0 of the root layout, or of the page when it has no root layout, with an empty range; its message says which of `<html>`, `<head>` and `<body>` is missing, checked in that order.
- `SS2010` is reported on the attribute's name in the file that wrote the link, from `Link.start`; with `links: "warn"` the diagnostic's `severity` is `"warning"`, though its definition says `"error"`.

## Render

- Each list in `src/compiler/html-tables.ts` names its source in a one-line comment above it.
- `$head` returns a promise of its token when one of its entries is a promise, so the `$h` call it sits in awaits it and every head entry is resolved before `finish`, which is synchronous.
- `finish` resolves a token only when its number is one its context issued, written without a leading zero; any other private-use text is left as it is.
- In `mergeHead` (`head.ts`) a later entry with the same key takes the place of the earlier one, at the earlier one's position.
- `$u` joins `base` with its trailing `/` removed, so `""` and `"/"` both mean the root.
  A URL is internal when it starts with one `/` not followed by `/` or `\`; browsers read `/\` as `//`.
  The recorded `href` is the URL after `safeUrl` and before `base` and the `.html` rewrite.
  Only `href` and `src` record a link (SPEC 6.6) and only `href` gets the `.html` rewrite; every URL attribute gets `safeUrl` and `base`.
- Under `urls: "file"`, `$u` writes a matched page link as `pageUrl(route, params, "file")`, which is `/` plus the output file with each param percent-encoded, as links must be (SPEC 6.2).
- `matchRoute` in `src/router/routes.ts` drops empty segments, so `/about` and `/about/` both match `about.tsx`.
  Among matching routes the one with the lower rank wins, compared segment by segment (static 0, param 1, catch-all 2); on a tie the earlier route wins.
- `Usage.links` is sorted by file, offset, attribute and `href`, because `async` components call `$u` in the order they resolve and the record must not depend on it.
- `context.ts` and `head.ts` import each other; neither uses the other's bindings while the module is evaluated, so the cycle is safe.
- Helpers reach a context's state through `stateOf`, which refuses a context that `createContext` did not make.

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

- `finalisePage(html, usage, { stylesheets, layout, file, expectedLayout })` in `finalise.ts` puts `<!doctype html>` in front, replaces the first head token with `usage.head` and then one stylesheet link per given URL, and returns `{ ok: true, html }` or `{ ok: false, diagnostic }`.
  `layout` is the page's root layout, or `undefined` when its chain does not start at the top `_layout.tsx` (`rootLayoutOf`); `file` is the page file named in that case, and `expectedLayout` the layout path the fix names.
- `build(options)` in `src/build/index.ts` stops after the first step that reports an error, so `SS2010` is never reported beside `SS2004`; every later step is skipped and nothing is written.
  Its `finally` closes the pool, the server graph and the session, then removes `node_modules/.cache/statosphere/` itself, because `loadConfig` creates that folder before the server graph exists.
- The same `SS2004` on every page of one layout is reported once (`unique` in `index.ts`); `SS2010` is reported once per link in the source (file, offset, attribute, `href`), naming the first page in route order and counting the others.
- The link check (`linkResolves` in `links.ts`) removes the query and fragment, then accepts a path whose decoded form, without its leading `/`, is a file the build writes or a public file; a path under `<base><assetsDir>/` is compared without `base`, as `$u` records it.
  Otherwise the path must match a page by `matchRoute`, whose output file is written, so `/about` without the trailing `/` matches `about.tsx` like `/about/`.
  A folder path is not resolved to an `index.html` under `public/`.
- `write.ts` copies `public/` into `<outDir>.stato-new` first and then writes the build's own files. A public file with the path of a built file never reaches that step: `publicClashes` reports `SS2005` on it first, at offset 0 of the public file, naming the page or route file that writes the same path, or the CSS build or an imported asset.
  The comparison is by exact path, before the link check; a stylesheet bundle that no page links is not written and so does not clash.
  When the rename of the new folder fails, the old folder is renamed back to `outDir` before the error is thrown.
- Only the stylesheets some page links are written; the other files of the CSS build (assets from `url()`) are all written.
- `src/cli/commands/build.ts` treats `--config` as the config file and its folder as the project root (`projectOf`); without it the root is the current folder.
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
- The plugin records each site module's runtime imports (`runtimeImports` in `nodes.ts`: imports and `export ... from`, type-only ones left out) in source order, resolving module imports with `build.resolve`, and records whether the module has a component function.
  Records, assets and diagnostics are sorted by path before `rebuild` returns them, because esbuild loads modules in parallel.
- `module-store.ts` deletes only files it wrote itself, because `loadConfig` puts its temporary bundle in the same folder.
- In `css-graph.ts` a page links the entry of its layout chain first, then one entry per other module of `[route.file, ...used]` with CSS, each without the files the chain holds, sorted by the site-wide position of each entry's files; entries with the same file list are one stylesheet.
  `planCss` builds those reduced lists for every chain and every own list ahead of the render, because the CSS build runs before the pages say which components they used; `unique` drops the empty and the repeated ones.
  Each page's own CSS is an entry even when its module has no component, and a page links each URL once.
- Two CSS entries with the same output name that bundle to the same bytes get one output path, and esbuild's metafile names only one of them as its `entryPoint`; `buildCss` builds each entry left without an output again on its own, which gives the same path, and throws when that path is not among the files written, or when a page asks for an entry with no stylesheet.
- `createRenderPool({ entryUrl, site, workers, renderTimeoutMs })` in `render-pool.ts`: `paths()` loads the render entry in every worker, runs `paths` for every HTML route and returns `{ pages, diagnostics }`; `render()` and `renderFiles()` refuse to run until a `paths()` has returned no diagnostic, so `renderFile` is never sent before every `paths` answer; `close()` terminates the workers.
- The pool starts `min(workers, routes)` workers and sends every request of the route at position `i` of `site.routes` to worker `i mod count`, so a route's pages render where its `paths` ran and its props stay there by reference.
  Each worker has one request in flight at a time, so `renderTimeoutMs` counts from when a request is sent, not from when it was queued; a worker that times out is terminated, and every later request to it fails naming its own route.
- Results and failures are read with `Promise.allSettled` and reported in route order, then `paths` order, so the error a build reports does not depend on which worker finished first.
- A site error crosses as `WorkerError` data; the pool throws an `Error` whose message is the worker's (the page URL, the route pattern and its file, then the original message) and whose `stack` is the original stack.
- The pool starts `new URL("../../dist/build/worker.js", import.meta.url)`, the same file from `src/build/` and from `dist/build/`, because the worker must import the `dist/render/` copy that emitted server modules reach through `statosphere/render`, or `stateOf` refuses the context; tests that drive the pool need `npm run build` first.
- A route with no params answers `paths` with one entry of empty params and no props, and its `paths` export, if any, is not called.
  The worker checks a `paths` result: a list whose entries each hold a `params` object of strings with every param of the route, each of which `paramProblem` accepts.
- The worker calls the page's default export with `{ params, props, url }` and a new context, each layout from the innermost out with `{ children, params, url }` and the same context, and passes the root result through `$t` to `finish`; `url` is `new URL(withBase(base, pageUrl(...)), site)`.
- A non-HTML route's default export receives `{ routes, site }`, where `site` is the config's `site` string and `routes` holds the pages of kind `page` only, so `404.html` is not in it.
- `paths-store.ts` keeps each route's entries with the page module object that produced them, and gives them back only while that module object is the one asked about; a failed `paths` is not kept.

## Dev server

- `src/dev/static.ts` splits the request path on `/` and percent-decodes each segment on its own, so `%2F` and `%5C` can never join two segments; a segment that is `.` or `..`, or holds `/`, `\` or a NUL (and on Windows a `:`), makes the request a 404, and empty segments are dropped.
  The file found is then passed through `realpath` and must still be inside the `realpath` of the root, so a link inside the folder cannot serve a file outside it.
- A folder path is one ending in `/`; a request for a folder without the trailing slash is a 404 at every level, because a redirect is level 2 behaviour that arrives with the manifest in M7.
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
  It returns the URL unchanged when it is allowed; the caller says whether the attribute is a media `src`.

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
- A feature fixture's `page.html` is the finished HTML with one `\n` added; with a `layout.tsx`, the layout is called with the awaited page result as `children` and the same context, and `finalisePage` is applied after `finish`.
- `UPDATE_FIXTURES=1` makes `test/fixtures.test.ts` write `server.ts`, `layout.server.ts` and `page.html` instead of comparing them.
- `copySite(name, from, skip)` in `test/helpers/site.ts` leaves out the top-level entries named in `skip`; `test/invariants.test.ts` skips `node_modules`, `dist` and `package-lock.json` of `examples/site`, because the copy has its own `node_modules/statosphere` junction.

### Invariants over all output

- `test/invariants.test.ts` copies `examples/site` to `.tmp/invariants-a/` and `.tmp/invariants-b/` and builds each with `build()`, because `build()` writes to the config's `outDir` under the root and has no output override; the checks below read the first build's `dist/`.
- No HTML file of the output holds a `<script>` element, matched as `<script` followed by whitespace, `/` or `>`, in any case.
  Why: M0 has no live component, and a page with no live component ships no script the compiler adds, so any such `<script>` is a leak of client code or a data island onto a static page. The rule allows a `<script>` the author writes in JSX; the check can count every `<script>` only because `examples/site` writes none of its own.
  Enforced by `scriptElements` over every `.html` file (`test/invariants.test.ts`); guarded by the guard case beside it, which feeds it `<script>` in three forms and `&lt;script&gt;`, `<noscript>` and `<scripts>`.
  Exceptions: none until M1 adds live components to `examples/site`, when the check becomes "no compiler-added `<script>` on a page with no live component"; an author `<script>` added to the site then has to be told apart from the compiler's.
  Source: SPEC 23.2.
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
- No element in an HTML file of the output carries a reserved attribute of SPEC 7.5; attribute names are read from inside start tags only, ignoring case, so text and attribute values that mention a name do not count.
  Why: those attributes belong to the compiler and the page entry, and one written by anything else would make the client code attach to the wrong element.
  Enforced by `reservedAttributes` over every `.html` file (`test/invariants.test.ts`); guarded by the guard case beside it, which feeds every name of the table in lower and upper case, and the names inside text, inside a value and as a prefix of a longer name.
  Exceptions: none until M1, which writes `data-c`, `data-r` and the others on the elements it marks; the check then accepts a name only on an element its owner marked.
  Source: SPEC 7.5 and 23.2.
- `dependencies` in the root `package.json` holds exactly `esbuild` and `typescript`.
  Why: every other package would be installed into every site that uses StatoSphere.
  Enforced by `dependencyProblems` (`test/invariants.test.ts`); guarded by the guard case beside it, with an extra package, a missing one and no `dependencies` field.
  Exceptions: none.
  Source: SPEC 24.

## Tooling and CI

- Only files under `src/compiler/ts/` import `typescript` or any `typescript/*` path, type-only imports and re-exports included.
  Why: the TypeScript session is the one place that talks to the compiler, so its batching and restart rules cannot be bypassed and the rest of the compiler stays free of the TypeScript API.
  Enforced by Biome's `noRestrictedImports` rule, with an override that turns it off for `src/compiler/ts/**` (`biome.json`); guarded by `test/invariants.test.ts`, which lints probe files in a temporary copy of the config.
  Exceptions: `src/compiler/ts/**`, the session's own folder.
  Source: design, "Choices made here that SPEC.md leaves open".
- `biome.json` turns off Biome's formatter and its assist actions, because the repository uses no formatter and no tool rewrites the source's layout or import order.
- `tsconfig.check.json` extends `tsconfig.json`, emits nothing, and allows `.ts` import extensions, because tests and scripts import `src/` files by their `.ts` path and Node runs them by stripping types.
