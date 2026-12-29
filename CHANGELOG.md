# Changelog

What each version of `statosphere` changed, newest first. [Versions](https://www.statosphere.dev/docs/versions) says what a version may change.

## Unreleased

- In Safari a component could start before the stylesheets of the page had arrived, so an effect that measured an element got a wrong size. A page that links a stylesheet, yours or one of the build, and has a live component now ends with a small inline script that waits for them and removes itself. Its hash is in the policy of the page and in `policy.scripts` of `renderPage`. With `entry: "file"` nothing changes.

## 0.8.4 (2026-12-29)

- To change: a component with a `load` now takes along what stands in its markup. A live component or a behaviour inside was in the first script and worked at once; now its script comes with that of the outer one, and it starts straight after it.
  - Look at each `load` on a component that holds buttons, fields or other live components: until its script has come, a press on them is lost. With `load={{ media: "(…)" }}` they do nothing where the query does not match.
  - Write `load="eager"` on an inner one that must work at once. It has no handler of the outer one until that has started.
  - Children and JSX that the page gives to the component do not wait. A component that reads a live context waits for the one that provides it.
  - It holds too where the outer one gets no handler and no state, and so has no script itself. Such a `load` was dropped.
  - A library that was built with an older version keeps the old way until it is built again.
- To change: `data-w` is reserved for the compiler: a site that writes it by hand gets `SS1012`.
- `load={{ interact: id }}` starts a component or a behaviour when it or another element is first hovered, focused or touched, for a popup that is hidden until its trigger is used.
- A component that provides a live context may have a `load`: its readers wait for it. `SS2030` is left for a row of a client list whose list does not wait.
- A late component is no longer in the first script because another component of its file is.
- A page loads fewer files: a component whose code is in a chunk with others no longer has a file of its own that only names an export of that chunk.
- A late component and all the chunks it imports are fetched together. They were fetched level by level, one round trip for each.
- The rows of a list that starts late hold their props in the page, so they work when the script of the list does not arrive. They held `null`, and a page with such a list grows by that data.
- `$id()` or an address in JSX that a function called at once makes in the default of a parameter, `({ icon = (() => <b id={$id()} />)() })`, is `SS1900`. The build failed with "Cannot access '$ctx' before initialization".
- The guide says what the page budget counts: the start scripts as one text, so the files sent are more.

## 0.8.3 (2026-12-29)

- To change: in a module that holds a component with a script, a module-scope value that a bare statement changes, `let size = 1; size = 2;` or `map.set("a", 1);`, is `SS1134` where code in the browser reads it. The page had 2 and the browser 1. Write the value where it is declared, or let a function make it: `const map = make();`. An export of such a value cannot be imported by code in the browser: move it to a module without a component, with the statement.
- `export { default } from "./other"`, or a named one, of a value that the browser cannot have fails the build where client code imports it, as a direct import does. It passed, and the script stopped with "c is not defined". The error of both says why the browser cannot have the value.
- In dev, a text that reads a global whose name starts with `$`, such as `$shop.label`, before the script that makes it has run no longer reports an error as the page loads. 0.8.2 did.
- A site with many redirects and links builds faster: the documentation of a component library, with 44000 links and some hundred redirects, spent 48 of 125 seconds on checking them. So does a component with some hundred elements that follow state.

## 0.8.2 (2026-12-29)

- To change: `$id()` where the browser would run it is `SS1900`: in a handler, an effect, an expression that follows state or a row of a list in state. It compiled, and the script stopped with "$id is not defined". Write `const id = $id();` in the component, or make the row a component.
- `import "#sheet"`, where `imports` of `package.json` leads to a stylesheet, puts it in the output. It was left out with no error.
- A site opened through a link, or in a folder given by its short name on Windows (`RUNNER~1`), can use the components of a package. They were "not part of the project".
- In dev, a change of a config that the `tsconfig.json` of a linked package extends counts at the next change.
- `stato check` reports a spread that holds an attribute bound to state before it, `<p title={text} {...given}>`, where the object is written in the module. Only the build did.
- Code in the browser can import a default export that is a value, `export default size` or `export default 7`, from a module that holds a component with a script. The build stopped with "No matching export".
- In Safari a click counts on a row whose texts are written between the press and the release, as on a day of a calendar that takes the focus at the press. The text was put in the page as a new node, and Safari sends no `click` when the old one is gone. The rows of a list in state were right already; now those of a list the build knows are too, and so are a component that takes its text from a prop that follows state and a text between the tags of a component, as in `<Button>{open ? "Less" : "More"}</Button>`. A text costs 27 to 33 bytes more for a number and 46 for a string; two or more in one component share a function.

## 0.8.1 (2026-12-29)

- An attribute or a text that reads two props which follow state no longer loses one of them when the script starts: `data-both={JSON.stringify({ theme, look })}` became `{"theme":{},"look":"wide"}`. It took a prop that is also read in the rows of a list with a list or a handler of its own, in the value of a control such as `<input value={look}>`, or in a handler of a component that stands in a condition.
- In dev, a change of `paths` in a config that `tsconfig.json` extends, such as `config/base.json` or one above the site, counts at the next change. The page took the new file with the types of the old one, so a text could stay as it was with no error.
- Two keys of `paths` that agree up to their `*`, such as `lib/*` and `lib/*x`: the compiler takes the longer one, as esbuild does. A component could be built from one file and get the script of another.
- A key of `paths` may start with `#`, also for a stylesheet: `import "#/styles.css"`. The build stopped with "Cannot find module".
- `SS1142` for a prop that may be `null` advises on the type of the prop, and no longer on a first value of state.

## 0.8.0 (2026-12-29)

- `hidden="until-found"` is written as it stands, from a constant, a computed value, a spread and a binding. It was written as `hidden`, so the search of the browser never found the text.
- A style name in camel case, `style={{ backgroundColor: x }}`, is an error that names the right one, `"background-color"`. It compiled and the browser ignored it. The build refuses an object written in the `style` of an element. An object that comes from elsewhere, as through a prop, is only an error of its type, in an editor and in `stato check`.
- `style` and `class` may follow state and be `undefined`, `null` or `false`: the element then has no such attribute, as in `style={on && "color: red"}`. It was `SS1900`.
- A condition that reads only whether a handler is given, `{onPick !== undefined ? <b>{n}</b> : <i>{n}</i>}`, is one that the build knows. It was `SS1900`. In a row the browser makes it was `SS1131` where no use of the component gives `onPick`; the row now shows what it shows without one. The error of a text whose type is no text now names what it follows, and the parent that passes it.
- `onClick={(event) => onPick?.(event, id)}` on an element ships no script where a use of the component does not give `onPick` and it has nothing else to do.
- A site from `create-stato-site` can import from `src/` with `@/`, as in `import { Card } from "@/components/card"`.
- A package that a library of the workspace imports is found from the library, as Node does. It was looked up from the site, so with pnpm the build stopped with "Cannot find package". One that is not installed for the library, such as a peer dependency of a linked library, is still found from the site. A linked library with a `node_modules` of its own now uses its own copy in the build too, as it did in the browser: a package that keeps something in memory for both, such as a registry, has two instances. Make it a peer dependency that is not installed for the library, or link both to one folder.
- `import "@/styles.css"` finds a stylesheet by the `paths` of `tsconfig.json`. The build stopped with "Cannot find module".
- A dev server starts as fast for a site that imports its own modules by an alias of `paths`, such as `@/`, as for one that imports them by path. A large site waited five times as long.
- A component may take an optional `value` or `checked` and give it to an `<input>`, `<select>` or `<textarea>`, alone or in a spread. A use that passes none leaves the control alone: what the visitor typed and the `selected` option stay. It was `SS1142`. State that becomes `undefined` or `null` leaves it alone too, as a spread on an `<input>` did, so the last text or tick stays, and `""` or `false` empties it.
- A spread on a `<select>` or `<textarea>` may hold `value`. It marks the option or is the text. It was a build error.
- A `<select>` with a `value` and another attribute that follow props no longer sets that attribute when its script starts. A `disabled` that followed a prop turned the control off until the prop changed.
- A component whose list is fixed on one page and follows state on another is plain HTML on the first: no marker, data, `<template>` or script.
- The row of a list that the build knows may be a component that puts its props on its element: `<TableRow key={row.id}>` with `<tr {...props}>`. It was `SS1900`. It is still refused where the row gives `hidden` or a spread.
- The page of a list in state is smaller where its rows hold components with a script or a list of their own. The data of a row is in the list alone, and a list in a row has its template once. A page of 1000 rows went from 661 KB to 335 KB, and one with a list in each row from 962 KB to 591 KB.
- The error for a component that writes what a row gives it nowhere, or more than once, names the component and the prop, with line and column. So does the one for a component whose rows hold itself.
- A component may return one whose event handler reads a prop and whose children stand before other elements: `<Watch name="a"><Chip onPress={…} /></Watch>`, where `Watch` writes `<form onChange={() => save(name)}>{children}<hr /></form>`. The build stopped with "Cannot create property 'write' on string".
- A state variable has its declared type wherever it is read, and no longer that of its first value. After `let on = $state(false)`, `title={!on && "a"}` wrote `title="false"`, and `href={!on && "/a"}` stopped every update of the component. After `let name: string | null = $state(null)`, `name && name.length` was an error of `stato check` and of the build, also in an attribute, where it now compiles. As a text, `{name && name.length}` is still `SS1900`, because it may be `null`.
- In dev, a component that reads a prop from state only in a handler no longer stops the update of its parent with "$flush is not defined".
- To change: a text such as `{!on && "a"}` after `let on = $state(false)` is now `SS1900`, as it is for any other boolean. It compiled, and showed "false". Write `{on ? "" : "a"}`.
- To change: a state that is declared wider than its first value has the declared type too. After `let v: string | null = $state("a")`, the text `{v}` is `SS1900`, as for `string | undefined`, `string | number` and `boolean | "mixed"`: write what stands there for the other type, `{v ?? ""}`, or `{String(v)}` for a number. After `let user: User | undefined = $state(first)`, `user.name` is an error of `stato check`, since `user` may be `undefined`.

## 0.7.0 (2026-12-29)

- A component may pass on a value that depends on whether it was given a handler, `const chosen = $derived(onPick ? value : own)` and `<Part text={chosen} />`. It was refused as state that arrives "by a way the compiler does not follow".
- A `$derived` that a flush reads three times or more, or in a row or a callback, is computed once for that flush, and not at all in a flush that changed nothing it reads. A grid of 42 days with six bindings each computed its days 252 times for a click. An expression with no call in it, and one read twice outside rows, are still computed where they are read. A value that is kept must not be changed in place, `shown.reverse()`: later readers would see it. Write `shown.toReversed()`.
- `use` may come in a spread on an element, `{...props}` or `{...{ use: bar.with({ loop: true }) }}`, so a component may hand its behaviour to an element that its caller renders. The build stopped with "It is read by the compiler".
- An element may start a live component and a behaviour: `use` on the root of a live component, or a live component that returns the element of a behaviour. The component starts first and each keeps its own `load`. It was `SS1410`, which is retired, so a page that passed state or a handler to a part of a library with a `use` could not be built. `data-u` and names that start with `data-l-` are reserved for the compiler with it: a site that writes one by hand gets `SS1012`.
- Client code may import a function that a module with a live component re-exports: `export { size } from "./size"`, renamed, or through `export *`. The build stopped with "No matching export".
- `load="idle"` starts at the latest after `load.idleTimeout`, 2 seconds unless the config says otherwise. A busy browser could put it off for ever.
- `load` may stand on an element whose `use` comes in a spread: `<nav {...props} load="visible" />`. Where no `use` arrives it is `SS1210` in the build.
- JSX with an address, a spread, a `use` or `$id()` as the default of a parameter, `({ link = <a href="/">Home</a> })`, is `SS1900` with the line and the fix. The build failed with "Cannot access '$ctx' before initialization".
- In dev, a page whose connection to the server ended reported `"undefined" is not valid JSON`, for example a frame that went to another page.
- `$id()` as the default of a parameter, `({ id = $id() })`, is `SS1900` with the line and the fix. `stato check` accepted it and the build failed.
- The callback of a `.map()` that the build renders may name a value that reads state before its `return`, `const day = days[i]!;`. It was refused.
- The script of an attribute whose value may be `undefined` or `null`, such as `data-on={rows[i].on || undefined}`, computes the value once. It computed it up to four times.
- A picture, font or other file of an installed package can be imported: `import sans from "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2"`. The build stopped with "Unknown file extension".
- A component is compiled the same whether a page imports it or a module that a plugin of `esbuildPlugins` writes, such as a map of examples. A handler or a value from state given to a component behind such a module was `SS1900` in a build and in dev, and accepted by `stato check`. In dev, a change to a file in the plugin's `watchFiles` or `watchDirs` writes the module again.
- A module that a plugin writes may hold JSX and runes, for example an `onLoad` that makes a component of each `.mdx` file. It stopped with "React is not defined" or "$state is not defined". An error in one names the module and the plugin and shows the line the plugin wrote.

## 0.6.0 (2026-12-29)

- A row of a list held in state may hold what a component holds elsewhere: components with children, spreads and handlers, components in components, conditions, `$ref`, `$id` and `$client`, and a row may be such a component. `SS1311` is retired.
- A row may hold a list, at any depth, and each outer row keeps the inner rows by their keys. `SS1312` is retired.
- A row may be a condition with an element, and a key, on every side.
- A list may stand in the children of a component, `<Card>{items.map(…)}</Card>`, in a prop that holds JSX, and in a branch in either. It was `SS1900`. This holds for a list in state and for one the build renders, also where the component returns another component.
- Handlers of the same event may stand around and inside each other in a row, with `stopPropagation`. A handler of a row may be `Capture`, a name or a `refresh`.
- An attribute bound to state may stand before a spread, `<div data-align={align} {...props}>`. The build stops when the object holds the same attribute. A URL, a `value` or a `checked` still goes after the spread.
- What client code reads may be nested to any depth, such as `{ booked: [{ dayOfWeek: [0, 6] }] }`. A fourth level was `SS1131`.

## 0.5.1 (2026-12-29)

- Source without semicolons compiles to what it means. Where only a line break ended a statement, code the compiler wrote on the next line could join it: `a = 2` and then `b = 2`, both state, became a call that threw in the browser, with no error in the build. The same happened to a state read, a destructuring write or a derived value at the start of a line, and in the build to the statement before a removed `$effect` or `$client`. Source with semicolons compiles to the same bytes as before.

## 0.5.0 (2026-12-28)

- A file that is no page takes a `[param]`: `src/pages/docs/[...path].md.ts` and `src/pages/r/[style]/[item].json.ts` build one file for each entry of their `paths`, under the rules and with the errors of a page. The function gets `params` and `props` beside `routes` and `site`. Until now the build wrote one file whose name held the brackets.
- A `.ts` file with a param and no second ending, such as `[...path].ts`, is no route. It stopped the build with an error.
- A catch-all may stand before other parts of a route: `docs/[...path]/edit.tsx` and `docs/[...path]/meta.json.ts`. They were built, but `stato dev` answered 404, and with `urls: "file"` a link to them led nowhere.
- Two pages or files whose output paths differ only in case, `r/Button.json` and `r/button.json`, are `SS2003` on every system. Windows and macOS kept one of the two. The error is also given when two routes with no param write one file, such as `about.tsx` and `about/index.html.ts`.
- With `urls: "file"`, a link to a file such as `/feed.xml` or `/docs/start.md` is kept where a page like `[slug].tsx` could have that address. It became `/feed.xml.html`.
- `.md` files are served as `text/markdown`.
- A build writes its files several at a time.

## 0.4.0 (2026-12-28)

- `stato guide` prints documentation that is in the package, with no network: an overview, a page for each topic, and with `stato guide SS1102` what an error means, with refused and accepted code. An error names that command.
- `stato look` opens built pages in the Chrome, Edge or Chromium of the computer and reports errors, failed and blocked requests, components that did not start and pages that are too wide. With paths it also takes pictures.
- `stato look visits.ts` runs visits: exported functions that open pages, click, type, press keys, start with stored data, turn script off, answer requests and take pictures. The type is `Visitor`. `npx statosphere guide browser` describes it.
- `stato check` reads every module, also a component no page uses yet, and reports all errors in one run instead of the first of each module. A project that passed may now show errors in code it does not use. `--report json` prints them as JSON.
- Every refusal of the compiler has a code and a fix. Those that had none are `SS1900`.
- `SS1020` answers `useState` and the other hooks of React with what to write in their place, and `SS1151` a list of dependencies given to `$effect`. The fix of `SS1301` is the key that fits the row.
- A list may come from a `$derived` that computes its array in any way: `const rows = $derived(search(films, query))` and `{rows.map(…)}`. It was refused unless the code was a chain of `.filter()`, `.toSorted()`, `.toReversed()` and `.slice()`.
- With `urls: "file"`, a link that already names the file of a page, such as `/blog/first.html`, is kept. A page with a parameter became `/blog/first.html.html`.
- What client code reads may have a type written with `Pick`, `Omit` or `Record`, or as `A & B`. These were `SS1131`, which now also names the part of a type that JSON cannot hold.
- `onClick={undo}` works for a function that is imported or declared outside the component, on an element and on a component. It was `SS1200` or a build error. A build that calls such an `on…` prop, `onFormat={format}`, now stops with an error, also where the function is written in place, which left the text empty: rename the prop, `format={format}`.
- Client code may read an item of an array by its number, `pictures[index]`. It was `SS1130`.
- JSX in a handler or an effect is `SS1134`. It was an error of esbuild in generated code.
- A command in a project where `statosphere` is not installed says so, instead of listing type errors.
- A live component may import `statosphere/mount`, so an editor can be a page of a site.
- `npx create-stato-site` writes an `AGENTS.md` for coding agents, and a `CLAUDE.md` that includes it.
- Tests that load the config in several threads of one process, as Vitest does with the pool `threads`, no longer fail now and then with "has no default export" or `ENOENT`.

## 0.3.0 (2026-12-28)

- A component takes handlers: `<Button onClick={() => count++}>`. It may call one, attach it to an element or pass it on. `SS1201` is retired.
- `{...rest}` and `{...props}` may hold props that follow state, on an element and on a component.
- A live component may return another component: `<IconButton>` that returns `<Button {...props} />`. Each keeps its own state and handlers.
- A branch may hold live components and behaviours: `{data && <Results data={data} />}`. A component starts when its branch is first shown. While the branch is hidden it keeps its state and its effects are paused: their cleanups run, and they run again when it is shown. `$state(data[0])` in it takes its first value when the data arrives.
- `{open && <div>{children}</div>}` works when the children hold state of the component that wrote them. `SS1320` is retired.
- `stato dev` keeps the state of a component you edit, unless the edit changes the names, types or first values of its state.
- A handler guarded by an ordinary prop, `onPick={enabled && onPick}`, reaches the child. A value under a name like `onSale` follows state. A child whose parent's condition gives it no handler is built without one.
- The build report and `?explain` name every component that shares an element.
- `data-b` and names that start with `data-p-` are reserved for the compiler. A site that writes one by hand gets `SS1012`.
- A budget that is exceeded is a warning (`SS2060`) and no longer fails the build. A script that relied on the failure must read the diagnostics.
- The starters of `create-stato-site` have new colours, those of www.statosphere.dev, and motion. A site made earlier does not change.

## 0.2.1 (2026-12-27)

- The first version of `create-stato-site` on npm. 0.2.0 published `statosphere` alone, so `npx create-stato-site` works from this version. Nothing in `statosphere` itself changed.

## 0.2.0 (2026-12-27)

- `npx create-stato-site` makes a new site. It asks for one of four starters, plain CSS or Tailwind CSS, tests or none, and npm, pnpm, yarn or bun.

## 0.1.0 (2026-12-27)

The first release.

- `stato build` compiles pages and components written in JSX and TypeScript into plain HTML, one stylesheet or several, and one small script per component that needs one. A page with no such component gets no script.
- `stato dev` serves the site, applies each edit to the open page and keeps the state of the components it did not change.
- `stato check`, `stato explain` and `stato preview` report errors, show what a component compiles to and serve the output.
- Components hold `$state`, `$derived`, `$effect`, `$ref`, `$client` and `$resource`, share state through props, contexts and stores, and choose when their script loads with `load`.
- Lists filter, sort and paginate rows the build wrote, or make their rows in the browser.
- The build writes a content security policy, checks internal links, holds sizes to a budget and lists headers and redirects for the host in a manifest.
- `statosphere/library` renders pages of prebuilt components from a program, and `statosphere/mount` shows them in an editor.
- `statosphere/test` renders and attaches components in tests.
- What the compiler cannot compile well is an error with a code, a reason and a fix. Each code has a page on [www.statosphere.dev](https://www.statosphere.dev/diagnostics).
- Node 22.18 or later. TypeScript 7.1.2 or later comes with the package.

## 0.0.1 (2026-12-27)

An early preview that holds the name on npm. Use 0.1.0 or later.
