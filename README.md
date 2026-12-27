# StatoSphere

StatoSphere is a compiler and build tool that turns JSX and TypeScript into plain HTML plus one small script per interactive component. There is no hydration, no virtual DOM and no runtime library in the browser.

New here? Start with the [docs](https://www.statosphere.dev/docs).

`SPEC.md` is the specification. `docs/designs/statosphere-1.0.md` is the plan for 1.0, `Architecture.md` maps what is built, and `docs/code-notes.md` holds the rules the code follows.

## Status

The package is on npm as `statosphere`. It is young: versions before 1.0 may change how things work, and [Versions](https://www.statosphere.dev/docs/versions) says how. `CHANGELOG.md` lists what each version changed.

Milestones 0 to 12 are built, except, of Milestone 8B, its target for speed, and that no newcomer has walked the tutorial yet: the static build, the compiler core, the dev server, what completes a self-contained interactive component, projections (a list that filters, sorts and paginates rows the build rendered) with form controls bound to state, and client lists (a list whose rows the browser makes from state or from a response) with `$resource`, shared state (live props, contexts and stores that persist), and hosting: a content security policy with hashes, a manifest, redirects, budgets and pages with one inline script, test helpers and the docs, and libraries: components built once, whose pages a program renders with `renderPage` and an editor shows with `mount`. A client list writes and moves only what changed, and its speed is measured against vanilla JavaScript: the operations of js-framework-benchmark take up to 7% longer, where the target of Milestone 8B, which is still open, is 5%. A multi-page site builds with `stato build`, is served with `stato preview` and is developed with `stato dev`, which applies an edit to the open page and keeps the state of the components it did not change.

A component that declares `$state` or `$resource`, calls `$effect` or `$client`, or handles an event gets one small script. State, derived constants, bindings, handlers with delegation, loops, captures, `$ref`, `$effect`, `$client`, `$resource`, lists held in state, URLs bound to state and branches on state compile. `load` picks when a component's script is fetched: at once, when it becomes visible, when the browser is idle, on the first interaction or when a media query matches. A hand-written behaviour in a `.client.ts` file attaches to an element with `use`. A page with no such component or behaviour has no `<script>` added.

`stato check` reports TypeScript's errors and the compiler's without writing output, and `stato explain` prints what one component compiles to. What is not supported is refused with an error that says so.

## Using it

```sh
npm install statosphere
```

A site holds `stato.config.ts`, a `tsconfig.json` as in `SPEC.md` 5.2, and its pages under `src/pages/`. `examples/site/` is the reference site.

A page works on a host that only returns files. The build also writes `stato-manifest.json`, which lists the headers and redirects a better host can send; leave it out of what you upload. A package that sets `"statosphere": true` in its `package.json` and exports `.tsx` files is compiled with the site; `examples/ui-kit/` is one. A package linked from another folder needs `statosphere` installed there too, so that its types resolve.

```sh
npx statosphere dev               # serves the site on http://localhost:5173 and applies edits
npx statosphere build             # writes dist/ and prints the size report
npx statosphere build --report json
npx statosphere build --emit headers,redirects # also writes _headers and _redirects
npx statosphere check             # TypeScript's errors and the compiler's, no output written
npx statosphere explain Counter   # one component's markers, captures, server module and client module
npx statosphere preview           # serves dist/ on http://localhost:4173
npx statosphere preview --level 2 # emulates a host that sends the headers and redirects of the manifest
```

Inside package scripts the binary is `stato`. In dev, `?nojs` on any page shows it without script and `?explain` labels each live component with its size and captures.

| Page | Holds |
| ---- | ----- |
| [Getting started](https://www.statosphere.dev/docs/getting-started) | Install, a first page, and the three commands |
| [Tutorial](https://www.statosphere.dev/docs/tutorial) | A small site from an empty folder to an upload |
| [Concepts](https://www.statosphere.dev/docs/concepts) | Build time and browser time, live and static, what ships |
| [Testing](https://www.statosphere.dev/docs/testing) | `render`, `attach` and the hook that lets Node import `.tsx` |
| [Libraries](https://www.statosphere.dev/docs/libraries) | Build components once, render pages of them in a program and show them in an editor |
| [Hosting](https://www.statosphere.dev/docs/hosting) | What a host needs, headers, caching and the order to upload in |
| [Versions](https://www.statosphere.dev/docs/versions) | What a new version can change |
| [Tailwind CSS](https://www.statosphere.dev/docs/tailwind) | Tailwind CSS through `esbuildPlugins` |
| Reference | [Runes](https://www.statosphere.dev/docs/reference/runes), [config](https://www.statosphere.dev/docs/reference/config), [CLI](https://www.statosphere.dev/docs/reference/cli), [error codes](https://www.statosphere.dev/diagnostics) |

## Working on the repository

Node 22.18 or later is needed, because the tests and scripts are TypeScript files that Node runs by stripping types.

```sh
npm install
npx playwright install    # the browsers for the browser tests
npm install --prefix examples/site && npm install --prefix examples/ui-kit && npm install --prefix examples/block-kit
npm run verify            # build, check, lint, test and test:browser, in that order
```

| Script | Runs |
| ------ | ---- |
| `npm run build` | `tsc --build`: compiles `src/` to `dist/` |
| `npm run check` | Type-checks `test/` and `scripts/` |
| `npm run lint` | Biome |
| `npm test` | The `node:test` files under `test/`. Needs `npm run build` first |
| `npm run bench` | Generates the bench site and measures the dev server and a full build against `SPEC.md` 25.3 |
| `npm run smoke` | Packs the checkout, installs it in an empty folder and builds the site of the tutorial there. `npm run smoke -- statosphere@0.1.0` does it with a version from npm |
| `npm run upstream` | The test suites of TodoMVC and js-framework-benchmark, on `examples/todomvc` and `examples/js-framework-benchmark`, and stato under Vitest and in a Puck editor. Needs the network and `npm run build` first. `npm run upstream -- time` times the second against vanilla JavaScript instead, on an idle machine |
| `npm run test:browser` | Playwright, over the other examples and over `examples/site` on `python3 -m http.server`, `busybox httpd` and `stato preview` at levels 0 and 2, with and without script, and over `stato dev`. A missing host program is skipped locally and is an error on CI |

`UPDATE_FIXTURES=1 npm test` (in PowerShell, `$env:UPDATE_FIXTURES=1; npm test`) rewrites the expected fixture files. Run it only on purpose and read the whole diff before keeping it.

`node scripts/gen-jsx-types.ts` regenerates `src/types/jsx.d.ts` when the TypeScript version changes. `node scripts/gen-bench-site.ts` writes the generated site of 200 components and 500 pages to `.tmp/bench-site`.

[`docs/releasing.md`](docs/releasing.md) says how a version is released.

## Licence

MIT, see `LICENSE`.
