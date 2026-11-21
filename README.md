# StatoSphere

StatoSphere is a compiler and build tool that turns JSX and TypeScript into plain HTML plus one small script per interactive component. There is no hydration, no virtual DOM and no runtime library in the browser.

`SPEC.md` is the specification. `docs/designs/statosphere-1.0.md` is the plan for 1.0, `Architecture.md` maps what is built, and `docs/code-notes.md` holds the rules the code follows.

## Status

Milestone 0, the static build, is under way. A static multi-page site builds with `stato build` and is served with `stato preview`. The output has no `<script>` element. Interactive components arrive in Milestone 1 and the dev server in Milestone 2; `stato dev`, `stato check` and `stato explain` print the milestone that builds them.

## Using it

A site holds `stato.config.ts`, a `tsconfig.json` as in `SPEC.md` 5.2, and its pages under `src/pages/`. `examples/site/` is the reference site.

```sh
npx statosphere build             # writes dist/ and prints the size report
npx statosphere build --report json
npx statosphere preview           # serves dist/ on http://localhost:4173
npx statosphere preview --level 2 # emulates a host that serves 404.html and gzip
```

Inside package scripts the binary is `stato`.

## Working on the repository

Node 22.18 or later is needed, because the tests and scripts are TypeScript files that Node runs by stripping types.

```sh
npm install
npx playwright install    # the browsers for the browser tests
npm run verify            # build, check, lint, test and test:browser, in that order
```

| Script | Runs |
| ------ | ---- |
| `npm run build` | `tsc --build`: compiles `src/` to `dist/` |
| `npm run check` | Type-checks `test/` and `scripts/` |
| `npm run lint` | Biome |
| `npm test` | The `node:test` files under `test/`. Needs `npm run build` first |
| `npm run test:browser` | Playwright, over `examples/site` on `python3 -m http.server` and `busybox httpd`, with and without script. A missing host program is skipped locally and is an error on CI |

`UPDATE_FIXTURES=1 npm test` (in PowerShell, `$env:UPDATE_FIXTURES=1; npm test`) rewrites the expected fixture files. Run it only on purpose and read the whole diff before keeping it.

`node scripts/gen-jsx-types.ts` regenerates `src/types/jsx.d.ts` when the TypeScript version changes. `node scripts/gen-bench-site.ts` writes the generated site of 200 components and 500 pages to `.tmp/bench-site`.

## Licence

MIT, see `LICENSE`.
