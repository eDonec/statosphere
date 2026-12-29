# One route over several render workers

Status: a proposal. Nothing of it is built, and it binds nothing. The owner decides.

Conflict: SPEC 6.2 and 6.5 say that `paths` runs once per build, and that `props` pass by reference. The `props` stay in the worker that ran `paths`.

Measured, apps/www, 0.8.1, cold build, busy machine: `/og/docs/[...path].png` takes 57 s in one of four workers, the others idle. Expected gain with four workers: 35 to 40 s of 405 s. Warm: none, the pictures are cached.

## Recommended form

- SPEC: "`paths` runs once in each worker that renders pages of the route; a build uses a further worker only where that saves time." A page must not depend on what an earlier page of its route left in a module variable.
- `render-pool.ts`, `settle`: a job per route with a queue; each worker takes the next item when it is free, instead of all items being sent to one worker at once.
- A worker with no route left helps the job with the most time left: items left times the mean time of an item, divided by its workers. It helps only when that is more than twice what `paths` took (`ms` of the answer). The clock decides only who renders, never what.
- The helper is sent `paths` for the route first, which also fills the module variables the page may read. Its params must equal the list of the first worker, in order; else the job stays with its first worker, and nothing is refused. `props` that differ under equal params are not noticed.
- Results are stored by index and read in order, so the first failing item is reported, as now. A helper that dies in `paths` is not an error of the build.
- Workers: `most` is min(wanted, number of routes) today. It becomes `wanted`, and `grow` counts a job as as many waiting routes as its time left holds the time of opening a worker.

## Rejected

Copying `props` to the helper: `paths` runs once, but functions and class instances do not survive, and a module variable that `paths` fills is empty in the helper, with no error.

## Beside it: the limit for loading a worker

Also not built, also the owner's decision, and independent of the rest.

Loading the site's modules into a worker has the 30 seconds of every request (`statosphere-1.0.md`, the failure table and the row of `render-pool.ts`). Seen on apps/www: 19.7 s cold on a busy machine, 3.6 s warm. A slower machine can pass 30 s with nothing wrong in the site.

Proposed: a limit of its own for loading, 120 seconds. Its message says that loading took too long and names the site's modules, because a top-level `await` that never resolves is the likely cause; it does not name a route, since none has started. Pages and `paths` keep their limit.
