# Contributing

`SPEC.md` is the specification. `docs/designs/statosphere-1.0.md` is the plan for 1.0, `Architecture.md` maps what is built, and `docs/code-notes.md` holds the rules the code follows. `AGENTS.md` holds the rules for coding agents and the short loop after an edit. `docs/guide/` is what `stato guide` prints; the longer guides for people who build sites are on [www.statosphere.dev](https://www.statosphere.dev/docs).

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
| `npm run starters` | Packs `statosphere` and `create-stato-site`, makes a site of each starter and style, installs it and runs its tests. `npm run starters -- pnpm yarn bun` does it for the largest starter with those package managers |
| `npm run notes -- <file>` | Prints the rules of `docs/code-notes.md` that name a file or something it declares |
| `npm run upstream` | The test suites of TodoMVC and js-framework-benchmark, on `examples/todomvc` and `examples/js-framework-benchmark`, and stato under Vitest and in a Puck editor. Needs the network and `npm run build` first. `npm run upstream -- time` times the second against vanilla JavaScript instead, on an idle machine |
| `npm run test:browser` | Playwright, over the other examples and over `examples/site` on `python3 -m http.server`, `busybox httpd` and `stato preview` at levels 0 and 2, with and without script, and over `stato dev`. A missing host program is skipped locally and is an error on CI |

`UPDATE_FIXTURES=1 npm test` (in PowerShell, `$env:UPDATE_FIXTURES=1; npm test`) rewrites the expected fixture files. Run it only on purpose and read the whole diff before keeping it.

`node scripts/gen-jsx-types.ts` regenerates `src/types/jsx.d.ts` when the TypeScript version changes. `node scripts/gen-bench-site.ts` writes the generated site of 200 components and 500 pages to `.tmp/bench-site`.

[`docs/releasing.md`](docs/releasing.md) says how a version is released.
