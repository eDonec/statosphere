# StatoSphere architecture

The map of what is built today. It binds nothing: behaviour is in `SPEC.md`, the plan for all of 1.0 is in `docs/designs/statosphere-1.0.md`, and rules and gotchas are in `docs/code-notes.md`.

## Overview

StatoSphere is one npm package, `statosphere`, that will compile JSX and TypeScript into plain HTML plus one small script per interactive component. Milestone 0, the static build, is under way: the config, the CLI shell, the router, the TypeScript session, the render helpers and emit-server for static modules exist, and no command builds a site yet.

- Node: 22.18 or later to work on the repository; tests and scripts are TypeScript files that Node runs by stripping types.
- `typescript`: `>=7.1.0-beta <7.1.0-c || >=7.1.0-rc <7.1.0-s || >=7.1.0`, the native compiler.
- `esbuild`: `^0.28.2`.

Last updated: 2026-11-21.

## Repository layout

| Folder | Holds |
| ------ | ----- |
| `src/` | The package source, compiled by `tsc` to `dist/` |
| `test/` | `node:test` files, and `test/helpers/` for writing test sites under `.tmp/` |
| `scripts/` | Repository scripts run with Node, such as the generator of `src/types/jsx.d.ts` |
| `fixtures/` | Compiler feature fixtures (input and expected output) and one folder per diagnostic code |
| `docs/` | The design, the milestone files and the code notes |
| `.github/workflows/` | CI |

## Parts

| Part | Folder | Job |
| ---- | ------ | --- |
| CLI | `src/cli/` | Parses the command and flags. Every command answers with the milestone that builds it |
| Config | `src/config/` | Bundles `stato.config.ts` with esbuild on its own, validates it and fills the defaults |
| Router | `src/router/` | Maps files under the pages folder to routes, output files and URLs in both `urls` modes; reports `SS2001` |
| TypeScript session | `src/compiler/ts/` | Keeps one project open in the TypeScript compiler; returns syntax trees and batched types; restarts the compiler once if it dies |
| Diagnostics | `src/compiler/diagnostics/` | The diagnostic type, the registry of codes, one file per code, and the formatter with its code frame |
| Emit-server | `src/compiler/emit-server/` | Writes the server variant of a static module by splicing its source: JSX becomes string concatenation with escaping calls, and every component gains the render context; reports `SS1010` and `SS1011` |
| Splice | `src/compiler/splice.ts` | Builds output text from copied source ranges and generated text, recording each copied range |
| Types | `src/types/` | The hand-written public type entry, the rune globals, the JSX runtime module and the generated element and attribute types |
| HTML tables | `src/compiler/html-tables.ts` | The hand-kept HTML lists the compiler and the render helpers share |
| Render helpers | `src/render/` | The code emitted server modules call: escaping, attributes, URLs, `<Head>`, ids, and `finish`, which resolves a page's tokens into its HTML and usage record |
| Browser helpers | `src/client/` | Helpers that also reach the browser, in their own TypeScript project: `safeUrl` |
| Build | `src/build/` | The server graph and its module store, the CSS build, the messages between the main process and a render worker, and the page finaliser, which so far only injects the head tags |

## Processes

| Process | Started by | What crosses the boundary |
| ------- | ---------- | ------------------------- |
| Main process | The `stato` or `statosphere` binary | |
| TypeScript compiler | The TypeScript session, through `typescript/sync` | The project's `tsconfig.json`, file change notices, node handles in and types out |
| esbuild | Config loading, the server graph and the CSS build | Source in through the plugin (`src/compiler/plugin.ts`), which hands esbuild the server variant of each module; bundled code, CSS and assets out |

## Build graphs

| Build | Entries | Output |
| ----- | ------- | ------ |
| Server | The render entry (`stato:render-entry`), and every page, layout and component module | One ESM file per module with a content hash in its name, written to `node_modules/.cache/statosphere/`; imported assets kept in memory |
| CSS | One per layout chain and one per component module with CSS, or one for the site | Hashed stylesheets in the site-wide order |

The server build runs first; the CSS build uses the stylesheet imports it recorded per module. Config loading runs one esbuild build of its own before both. There is no client build yet.

## Data flows

None yet: no command builds a site.

## Public surface

- Binaries: `stato` and `statosphere`, both `dist/cli/main.js`.
- `statosphere`: `defineConfig`, `Head`, `raw`, and the types `Config`, `PageProps`, `LayoutProps`, `Children` and `Live`.
- `statosphere/render`: the helpers emitted server code imports. Internal; site code does not import it.
- `statosphere/jsx-runtime`: types only.

## Build, test and CI

`npm run verify` runs, in order and stopping at the first failure: `npm run build` (`tsc --build`), `npm run check` (`tsc -p tsconfig.check.json` over `test/` and `scripts/`), `npm run lint` (Biome), `npm test` (`node --test "test/*.test.ts"`) and `npm run test:browser` (Playwright, which has no tests yet).

CI (`.github/workflows/ci.yml`) runs on every push on `ubuntu-latest` with Node 22.18.0 and Node 24: `npm ci`, the Playwright browsers, `npm run build`, then `npm run verify`.
