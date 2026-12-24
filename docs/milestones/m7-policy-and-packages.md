# Milestone M7: policy, manifest, budgets and source packages

- **Written against:** `feat/framework-suites` at `d75a6ee`, the branch M7 was asked to start from
- **Approved by the owner:** 2026-12-23, in advance and unread: "Build the plan and implement the next milestone in one go M7 I will not be around to answer any of your questions so do it in one breath and take the best decisions everytime trying to uphold the framework's philosophy". Every row of "Decisions" is therefore a proposal until the owner merges the pull request.
- **Readiness review:** none. The file was written and built in one run, and the final reviews read the decisions with the diff.

A milestone file never introduces a decision. The questions M7 met are the rows of "Decisions"; each is recorded in `SPEC.md` (section 28.2 and the section it changes) or in the 1.0 design.

## Objective

M7 makes the output safe and easy to host. Its row in `SPEC.md` 26 is: "CSP, manifest, redirect stubs, `scripts: "inline"`, budgets, with budgets and captures added to the report, source packages, source maps for build-time code (16.7)", with the exit test "The example site, using one source package, runs at host levels 0, 1 and 2".

## Scope

**In:**

- The policy (17.6) with `SS3010`, and the dev policy (18.2).
- The manifest (19.3), `--emit headers,redirects`, and `stato preview --level 2` reading the manifest.
- Redirects (6.6), in the build, in dev and in the link check.
- `entry: "file"` (17.3), `scripts: "inline"` (17.5) and `speculation` (5.3).
- Budgets (25.2) with `SS2060`, and budgets and captures in the report (17.7).
- Source packages (16.1), in the build and in dev.
- Stack traces of build-time code (16.7).
- `examples/ui-kit`, and the example site at levels 0, 1 and 2.

**Out:**

- `statosphere/test`, `statosphere/register` and the reference pages: M8.
- Uploading the output: not planned (19.4).

## Open questions this milestone meets

None of `SPEC.md` 28.1.

## Decisions

Kind **B**: behaviour, recorded in `SPEC.md`. Kind **S**: structure, recorded in the design.

### Policy

| # | Kind | Decision | Other option, and why it was not chosen |
| - | ---- | -------- | --------------------------------------- |
| C1 | B | `false` as the value of a directive removes it | An empty string: it is the valid form of `upgrade-insecure-requests` |
| C2 | B | `frame-ancestors`, `sandbox`, `report-uri` and `report-to` given in the config go to the manifest and to `_headers`, and are left out of the `<meta>` | Refuse them: the header is their only place, and the config is where the policy is written |
| C3 | B | `'unsafe-inline'` in a script directive or in `default-src` is refused | Accept it: a browser ignores it beside a hash, so it would look allowed and be blocked |
| C4 | B | A style hash is left out where the directive already holds `'unsafe-inline'`, since the hash would switch that off | |
| C5 | S | The text of each author `<script>` and `<style>` is hashed where it is rendered, so markup of `raw()` gets no hash | Scan the finished page: it cannot tell the two apart |
| C6 | B | Dev sends the site's policy as a header, with inline scripts and styles allowed | No policy: a blocked origin would first show after a deploy |

### Hosting

| # | Kind | Decision | Other option, and why it was not chosen |
| - | ---- | -------- | --------------------------------------- |
| H1 | B | The manifest lists every file of the output but itself and the files of `--emit`, `public/` included, in path order. `csp` is on the pages the build renders and on stubs | A policy on the HTML of `public/`: the build knows nothing of its scripts |
| H2 | B | `--emit redirects` writes `_redirects` in place of the stub files | Both: Netlify serves a file that exists and skips its redirect, and the `!` that forces it is not accepted by every host |
| H3 | B | A redirect that has the path of a page or of a file the build writes, or that leads back to itself, is a plain config error; one to a missing page is `SS2010`, since the stub holds that link | A new code |
| H4 | B | With `urls: "file"`, a link to a redirected path is rewritten to the stub's file, as a page link is | Leave it: the link would be dead at level 0 |
| H5 | B | Level 2 sends a `301` for a folder path without its slash | |
| H6 | B | `stato preview` serves the manifest at no level | |

### Scripts

| # | Kind | Decision | Other option, and why it was not chosen |
| - | ---- | -------- | --------------------------------------- |
| E1 | B | With `entry: "file"` the eager chunks are preloaded too, since the entry no longer names them in the HTML | |
| E2 | S | An inline script is bundled from the chunks the client build wrote, once for each set of components | A third run of the compiler plugin for each page |
| E3 | B | The inline script stays in the head and starts when the document becomes interactive, the moment before module scripts run | At the end of `<body>`: a script that waits for `DOMContentLoaded` works in both, but the build would have to find the end of the author's body |
| E4 | B | With `scripts: "inline"` stylesheet links are relative to the page, except in `404.html`, so a page opened from disk is styled | Root-relative: 17.5 promises the page works from `file://` |
| E5 | B | `entry: "file"` with `scripts: "inline"` is refused | |
| E6 | B | `speculation` writes one rule, prefetch of links under `base`, at `moderate` eagerness, on every page. It is the one script a static page can have, and only when asked for | |

### Budgets and report

| # | Kind | Decision | Other option, and why it was not chosen |
| - | ---- | -------- | --------------------------------------- |
| B1 | B | A key left out of `budgets` keeps its default | |
| B2 | B | `component` is one component's own chunk. `pageJs` and `pageHtml` are the gzip sizes of the report. `captures` counts `data-p`, islands and `data-v` | |
| B3 | B | One `SS2060` for each budget and source file, naming the largest page and how many others are over | One for each page: a dynamic route would print hundreds |
| B4 | B | In dev, `?explain` says when a component is over the budget, with its gzip size | |

### Source packages

| # | Kind | Decision | Other option, and why it was not chosen |
| - | ---- | -------- | --------------------------------------- |
| K1 | S | A file belongs to a source package when the nearest `package.json` above it sets `"statosphere": true` | |
| K2 | B | Dev watches the folder of each source package a page uses, installed or linked | Linked ones only: two rules where one does |
| K3 | B | The packages a source package imports are external, and are resolved from the site | |

### Stack traces

| # | Kind | Decision | Other option, and why it was not chosen |
| - | ---- | -------- | --------------------------------------- |
| T1 | S | The maps are made when an error needs them, by building the same server modules once more with maps on. esbuild counts a map in the hash of a file's name, so a map made with the module would reload it when only its lines moved | Maps with every build, with hashes of our own: every import would have to be rewritten, and every edit would pay for it |
| T2 | B | A frame is written as the path from the project root, with line and column, as diagnostics are | |

## Target files

Those with M7 in the design, plus `src/build/stack-map.ts`, `src/compiler/source-packages.ts`, `examples/site/stato.file.config.ts` and the test files, which the design gains with this milestone. `src/build/manifest.ts` also holds the MIME table `src/dev/static.ts` used to hold.

## Diagnostics and fixtures

| Code or fixture folder | SPEC section | Notes |
| ---------------------- | ------------ | ----- |
| `SS2060` | 25.2 | Project fixture |
| `SS3010` | 17.6 | Project fixture |

The design's `inline-scripts` and `source-package` folders are not made: a fixture holds the output of the emitters, which neither feature changes. `test/hosting.test.ts`, `test/source-packages.test.ts` and `test/browser/hosting.spec.ts` cover both.

## Tasks

1. Config: the six options.
2. Policy, `SS3010`, dev policy.
3. Redirects, manifest, `--emit`, preview.
4. `entry: "file"`, `scripts: "inline"`, `speculation`.
5. Budgets, `SS2060`, report, `?explain`.
6. Source packages, build and dev.
7. Stack traces, build and dev.
8. The kit, the example site and the browser runs.

## Gate

| Check | Expected | Observed |
| ----- | -------- | -------- |
| The example site uses `examples/ui-kit` and passes on both reference hosts (level 1) | pass | pass |
| Built with `urls: "file"`, it passes on `stato preview --level 0` | pass | pass |
| It passes on `stato preview --level 2`, with the header policy, `301`s and caching of the manifest | pass | pass |
| The byte ceilings of 25.1 | unchanged, met | met; Milestone 8B, in the same pull request, changed that of `reconcile` |
| An inline page works from `file://` | pass | pass |
| `npm run verify` | green | Build, types, lint and unit tests green, Chromium and Firefox green. WebKit on the Windows laptop times out on the media page, on `master` too, and passes every spec without it; CI runs it whole |
| `npm run bench` | the targets of 25.3 | Cold start and full build met. Edits 340 ms, 376 with plugins, against 300; the commit before this milestone gives 348 and 391 on the same machine |

## Walked

| Date | Commit | Walked by | Notes |
| ---- | ------ | --------- | ----- |
| 2026-12-24 | `feat/m7`, before its merge | the agent that built it | CI and the edit target are for the owner to judge on the pull request |
