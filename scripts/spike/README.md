# Spikes for the StatoSphere 1.0 design

Run on 2026-11-21 to settle the open questions in
`docs/designs/statosphere-1.0.md`. Everything here is throwaway measurement
code. None of it is part of the framework.

## Machine and versions

- Windows 11 x64, 24 logical cores, Node 24.22.2, npm 11.19.1.
- `typescript@7.1.0-beta`, `esbuild@0.28.2`, `@biomejs/biome@2.6.8`.
- **Nothing was run on Linux or on Node 22.** The Node 22 facts below come from
  the Node 22 documentation, not from a run.

## How to run

```sh
cd scripts/spike
npm install
node --expose-gc worker-spike.mjs 50                    # light site
SPIKE_WEIGHT=1000 node --expose-gc worker-spike.mjs 50  # medium module-scope work
SPIKE_WEIGHT=5000 node --expose-gc worker-spike.mjs 50  # heavy module-scope work
node ts-spike.mjs 30
cd biome-spike && npx biome lint .
cd ../layout-spike/site && ../../node_modules/.bin/tsc -p .
```

`gen-site.mjs` writes the generated site to `out/site/`: 200 components, 20
static pages and one dynamic route with 480 pages. `SPIKE_WEIGHT` is the number
of entries each component puts in a module-scope `Map` when its module loads
(default 50). It stands in for work a site does at module scope.

## 1. Dev worker and server code loading (`worker-spike.mjs`)

Each run makes 50 edits to a server-variant module. After each edit it rebuilds
the server code with esbuild (incremental, in memory), gets the new code into a
worker, and renders two pages. Times are milliseconds from the edit to the
worker's answer. `SPIKE_MODES` picks the modes to run.

Four ways to load the server code:

- **hook**: one long-lived worker; one bundle, sent to the worker and served by
  a `module.registerHooks` hook.
- **cache**: one long-lived worker; one bundle, written to
  `node_modules/.cache/statosphere/v<N>/` and imported by file URL.
- **fresh**: a new worker for every edit, loading one bundle from the cache
  folder and running `paths` again.
- **modules**: one long-lived worker; every module is an esbuild entry point
  with code splitting on, so each module is its own file with a content hash in
  its name. Only new files are written, and Node reuses every file it has
  already loaded. `paths` runs again only when the page module was replaced.

| Weight | Mode    | Total p50 | Total p95 | Load p95 | Disk write p95 | Heap after 50 edits | `instanceof` on stored props | `paths` runs in 50 edits |
| ------ | ------- | --------- | --------- | -------- | -------------- | ------------------- | ---------------------------- | ------------------------ |
| 50     | hook    | 27        | 31        | 5        | 0              | 60 MB               | fails                        | 0                        |
| 50     | cache   | 28        | 31        | 5        | 1.2            | 60 MB               | fails                        | 0                        |
| 50     | fresh   | 51        | 56        | 6        | 1.1            | 7 MB                | holds                        | 50                       |
| 50     | modules | 44        | 50        | 12       | 6.8            | 18 MB               | holds                        | 4                        |
| 1000   | hook    | 51        | 58        | 32       | 0              | 544 MB              | fails                        | 0                        |
| 1000   | cache   | 51        | 56        | 30       | 1.2            | 544 MB              | fails                        | 0                        |
| 1000   | fresh   | 78        | 84        | 34       | 1.1            | 16 MB               | holds                        | 50                       |
| 1000   | modules | 45        | 51        | 13       | 5.9            | 40 MB               | holds                        | 4                        |
| 5000   | hook    | 152       | 175       | 151      | 0              | 3430 MB             | fails                        | 0                        |
| 5000   | cache   | 153       | 176       | 154      | 1.2            | 3430 MB             | fails                        | 0                        |
| 5000   | fresh   | 174       | 184       | 130      | 1.3            | 73 MB               | holds                        | 50                       |
| 5000   | modules | 47        | 56        | 16       | 6.2            | 175 MB              | holds                        | 4                        |

The esbuild rebuild is 21 to 37 ms in every row. One bundle is 98 KB. The
per-module build is 445 files and 193 KB; an edit writes 15 new files at the
median and 25 at most, and 1153 files had been written after 50 edits with no
clean-up.

What this shows:

- **Every option is under 300 ms** for this part of the loop, on this machine.
- **One bundle per rebuild keeps one copy of all module-scope data per
  rebuild.** At weight 5000 that is 3.4 GB after 50 edits.
- **One file per module removes that.** Its time and memory barely change with
  the weight, because an edit reloads only the edited module and its importers.
  It is about 20 ms slower than one bundle on the light site and 120 ms faster
  on the heavy one.
- **Class identity holds with one file per module.** A stored `paths` result
  is reused only while its page module is the loaded one.
- **The cache folder costs about as much as the hook** for one bundle. The disk
  write is under 2 ms. This is Windows only.
- **A fresh worker costs about 30 ms more** than a long-lived one (worker
  start-up), and its memory does not grow.

What this does not show: the TypeScript re-analysis, the client and CSS builds,
the change classifier and the browser's HTML diff. Those need the compiler. The
`paths` function here takes about 1 ms. The components import each other in
chains of ten, so no edit here reloads most of the site; an edit to a module
that everything imports would.

## 2. TypeScript 7.1 session (`ts-spike.mjs`)

The `typescript/sync` API of `7.1.0-beta` gives everything the session needs.
The calls used:

```js
import { API } from "typescript/sync";
import * as ast from "typescript/ast";

const api = new API({ cwd });                                   // starts tsc.exe as a child process
let snapshot = api.createSnapshot({ openProjects: [tsconfig] });
let project = snapshot.getConfiguredProject(tsconfig);
const sourceFile = project.program.getSourceFile(file);         // syntax tree; nodes have forEachChild
const types = project.checker.getTypeAtLocation(nodes);         // one request for an array of nodes
const next = snapshot.update({ fileNotifications: { changed: [file] }, ensurePrograms: true });
snapshot.dispose(); snapshot = next;                            // after a file changed on disk
api.close();
```

| Step                                                   | Time            |
| ------------------------------------------------------ | --------------- |
| Start the compiler and open the project                | 190 ms          |
| Tree and batched types for the first file (61 nodes)   | 5 ms            |
| Trees and types for all 200 component files            | 222 ms          |
| Semantic diagnostics for the whole project             | 20 ms           |
| After one edit: `snapshot.update`                      | p95 9.3 ms      |
| After one edit: tree plus batched types for that file  | p95 2.7 ms      |
| After one edit: total                                  | p50 10, p95 12  |

- **The 2 to 3 ms in SPEC.md 28.2 is the type query only.** With the snapshot
  update, an edit costs about 12 ms.
- **Types cross module bodies.** Changing the body of `format()` in
  `lib/data.ts` changed the type of `label` in `c3.tsx`, which was not edited.
  A model cache keyed on a module's own text and its imports' declared facts
  would be stale here.
- **A dead compiler is an `Error` with `code: "EPIPE"`.** After `tsc.exe` was
  killed, the next call threw `EPIPE: broken pipe, write`, and so did
  `api.close()`. Recovery is a new `API` object.
- The original spike's malformed-request panic was not reproduced or looked
  for.

## 3. Biome plugin for the client-helper rule (`biome-spike/`)

A GritQL plugin of 12 lines expresses the rule. On `src/client/bad.ts` it
reports all eight violations. On `good.ts` it reports nothing once the one
allowed `WeakMap` carries `// biome-ignore lint/plugin: <reason>`.

- Top-level side effects are matched by syntax: an expression, `if`, loop or
  `try` statement that is not inside a function.
- Module-level state is matched by the text of the declaration: `let`, `var`,
  or a `const` whose value is a `new Map`, `Set`, `WeakMap`, `WeakSet`,
  `Array`, or an array or object literal. A `const` that gets its state from a
  function call is not caught. The helpers are five small files, so this gap is
  accepted.
- Regular expressions in a plugin must use non-capturing groups.

## 4. Package layout (`layout-spike/`)

A stand-in `statosphere` package with the planned `exports` map, checked with
the `tsconfig.json` of SPEC.md 5.2 and `tsc` 7.1 beta:

- `types: ["statosphere"]` loads the rune globals and the JSX types.
- `jsxImportSource: "statosphere"` with `jsx: "preserve"` finds the JSX types
  through the types-only `./jsx-runtime` export.
- `ok.tsx` has no errors. `bad.tsx` gets the three expected ones: a wrong
  `$state` type, `className` refused, and an unknown element refused.

The hand-written `.d.ts` files ship from `src/types/`, and
`src/types/index.d.ts` re-exports `dist/index.js` and references the other two.

## 5. Version facts

- **`>=7.1.0-0` installs a nightly build.** `npm install` resolved it to
  `7.1.0-dev.20261121.1`, not the beta, because `dev` sorts after `beta`.
- **This range installs the beta and no nightly:**
  `>=7.1.0-beta <7.1.0-c || >=7.1.0-rc <7.1.0-s || >=7.1.0`. It resolved to
  `7.1.0-beta`. It also admits later betas, release candidates and stable
  releases from 7.1.0 on.
- **Node 22, from its documentation:** `module.registerHooks` was added in
  22.15.0 and is "Stability 1.1, Active development". Type stripping is on by
  default from 22.18.0 and is "Stability 1.2, Release candidate". Type
  stripping does not support enums, namespaces with run-time code, parameter
  properties or import aliases, and import specifiers must carry the `.ts`
  extension.
- The esbuild install script was not approved by npm's `allowScripts` on this
  machine. esbuild still ran, through its platform package.
