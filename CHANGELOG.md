# Changelog

What each version of `statosphere` changed, newest first. [Versions](https://www.statosphere.dev/docs/versions) says what a version may change.

## Unreleased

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
