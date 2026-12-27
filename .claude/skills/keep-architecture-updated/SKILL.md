---
name: keep-architecture-updated
description: Keeps Architecture.md (the map of what is built) and README.md in sync with the statosphere codebase. Use this skill WHENEVER a task adds, removes or moves a part under src/, a process or worker, one of the esbuild build graphs, a public entry point or binary, a dependency, a CI leg, or changes how a build, a dev rebuild or a deploy flows. Trigger it as part of completing any such task so the map does not drift from reality. Creates Architecture.md the first time something is built.
---

# Keep Architecture.md and the README updated

Three documents describe the package and each has one job:

- `docs/designs/statosphere-1.0.md` is the **plan**: the parts and target files
  of the whole 1.0 release, including what is not built yet. It binds.
- `Architecture.md` is the **map**: two pages on what exists today. It binds
  nothing, and it never describes a part before the code is there.
- `README.md` is for someone arriving: what the project is and a small getting
  started. It holds no status. How to run the build and the tests is in
  `CONTRIBUTING.md`, and the guides are on www.statosphere.dev.

Behaviour lives in `SPEC.md` and rules and gotchas in `docs/code-notes.md`, never
in any of the three.

## Shape of Architecture.md

Create it with the first milestone that lands code, with these sections and
nothing speculative in them:

1. **Overview**: one paragraph, then the versions that matter (Node, the
   `typescript` range, `esbuild`), and "Last updated".
2. **Repository layout**: the top-level folders and what each holds.
3. **Parts**: one row per folder under `src/` that exists, with its job, taken
   from the code and worded like the design's "The parts" table.
4. **Processes**: the main process, the TypeScript compiler process, esbuild and
   the render workers, with who starts each and what crosses the boundary.
5. **Build graphs**: the server, client and CSS builds and their order.
6. **Data flows**: a build from source to `outDir`, a dev rebuild from a saved
   file to the browser, a deploy. Only the flows that run today.
7. **Public surface**: the binaries and the package's entry points.
8. **Build, test and CI**: `npm run verify`, the commands it runs and what CI runs.

## Which file a change goes in

| The change | Update |
| ---------- | ------ |
| A new, removed or renamed folder under `src/` | `Architecture.md`, Repository layout and Parts |
| A new process, worker or child process, or a change to who starts one | `Architecture.md`, Processes |
| A change to the esbuild builds, their order or their entries | `Architecture.md`, Build graphs |
| A change to how a build, a dev rebuild or a deploy flows | `Architecture.md`, Data flows |
| A new binary, CLI command, export or public type | `Architecture.md`, Public surface, and `README.md` if a user runs it |
| A new dependency or a version range that moved | `Architecture.md`, Overview. The owner decided it and the design doc says so first |
| A new CI leg, script or gate command | `Architecture.md`, Build, test and CI, and `CONTRIBUTING.md` |
| A new file inside an existing part, a new fixture, a new diagnostic, a bug fix that moves no file | nothing |
| The built code differs from the design doc | the design doc, or the code. Never paper over it in `Architecture.md` |

## How to update

1. Read the section you are changing and verify it against the code
   (`package.json`, the folders under `src/`, `.github/workflows/`), not memory
   and not the design doc.
2. Edit only what changed and keep the altitude: `Architecture.md` names parts
   and flows, not the files a milestone added. A sentence that starts "M2
   added" belongs in a commit message.
3. Bump "Last updated" in `Architecture.md` when you edit it.
4. Check by hand that every backticked repository path in `Architecture.md`
   exists.

## Backstop

The Stop hook `.claude/hooks/check-architecture.sh` blocks the end of a turn once
when a boundary file changed (a `package.json`, a `tsconfig.json`,
`biome.json`, `playwright.config.ts`, a workflow), a new folder appeared
under `src/`, `examples/` or the repository root, or a module was removed or
renamed under `src/`, and neither `Architecture.md` nor a README was touched. It
checks only that one was touched; the alignment reread of `implement-task` is the
real defence.
