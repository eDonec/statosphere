import { availableParallelism } from "node:os";
import { posix } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Worker } from "node:worker_threads";
import type { Diagnostic } from "../compiler/diagnostics/index.ts";
import ss2003 from "../compiler/diagnostics/ss2003.ts";
import { keyOf, type Moved, type Traced } from "../render/changed.ts";
import { realPath } from "../real-path.ts";
import { byCodeUnit, outputFile, pageUrl, type Route, withBase } from "../router/routes.ts";
import type { Progress } from "./progress.ts";
import type { Alone, BuiltPage, Request, Response, SiteInfo, PageUsage, WorkerError } from "./protocol.ts";

export interface RenderPoolOptions {
  entryUrl: string;
  // The modules whose values are noted.
  noted: readonly string[];
  site: SiteInfo;
  workers?: number;
  maxWorkers?: number;
  renderTimeoutMs?: number;
  progress?: Progress | undefined;
}

export interface PlannedPage {
  route: Route;
  index: number;
  params: Readonly<Record<string, string>>;
  url: string;
  file: string;
}

export interface RenderedPage extends PlannedPage {
  html: string;
  usage: PageUsage;
}

export interface RenderedFile {
  route: Route;
  file: string;
  body: string | Uint8Array;
}

export interface PathsResult {
  pages: readonly PlannedPage[];
  diagnostics: readonly Diagnostic[];
}

export interface RenderPool {
  changed(): Promise<readonly string[]>;
  part(routes: ReadonlyMap<Route, Alone>): void;
  movedOn(route: Route): readonly Moved[];
  paths(): Promise<PathsResult>;
  render(): Promise<readonly RenderedPage[]>;
  moved(): Promise<readonly Moved[]>;
  renderFiles(): Promise<readonly RenderedFile[]>;
  close(): Promise<void>;
}

export const defaultRenderTimeoutMs = 30000;

const openAtFirst = 4;

export function defaultWorkers(): number {
  return Math.max(1, availableParallelism() - 1);
}

// By its real path, as the modules of the site import the package: a second copy of `render` knows nothing of the first.
const workerUrl = pathToFileURL(realPath(fileURLToPath(new URL("../../dist/build/worker.js", import.meta.url))));

type WithoutId<T> = T extends unknown ? Omit<T, "id"> : never;
export type Payload = WithoutId<Request>;
export type Answer = Exclude<Response, { ok: false }>;
export type Outcome = { ok: true; answer: Answer } | { ok: false; error: WorkerError };

export interface Lane {
  readonly stopped: boolean;
  send(payload: Payload, label: string): Promise<Outcome>;
  terminate(): Promise<void>;
}

interface Pending {
  id: number;
  label: string;
  timer: NodeJS.Timeout;
  resolve(outcome: Outcome): void;
  reject(error: Error): void;
}

export function openLane(timeoutMs: number, nextId: () => number): Lane {
  const worker = new Worker(workerUrl, { stdout: true, stderr: true });
  for (const stream of [worker.stdout, worker.stderr]) stream.on("data", (chunk) => process.stderr.write(chunk));
  let pending: Pending | undefined;
  let stopped: string | undefined;
  let queue: Promise<unknown> = Promise.resolve();

  const stop = (reason: string): void => {
    stopped ??= reason;
    const current = pending;
    pending = undefined;
    if (current === undefined) return;
    clearTimeout(current.timer);
    current.reject(new Error(`${current.label} failed: ${reason}`));
  };

  worker.on("message", (response: Response) => {
    const current = pending;
    if (current === undefined || current.id !== response.id) return;
    pending = undefined;
    clearTimeout(current.timer);
    current.resolve(response.ok ? { ok: true, answer: response } : { ok: false, error: response.error });
  });
  worker.on("error", (error: Error) => stop(`the render worker crashed: ${error.message}`));
  worker.on("exit", (code: number) => stop(`the render worker stopped with exit code ${code}.`));

  const run = (payload: Payload, label: string) => (): Promise<Outcome> =>
    new Promise((resolve, reject) => {
      if (stopped !== undefined) {
        reject(new Error(`${label} failed: ${stopped}`));
        return;
      }
      const id = nextId();
      const limit = payload.kind === "load" ? Math.max(defaultRenderTimeoutMs, timeoutMs) : timeoutMs;
      const timer = setTimeout(() => {
        pending = undefined;
        stopped = `its render worker was stopped after ${label} took longer than ${limit} ms.`;
        reject(new Error(`${label} took longer than ${limit} ms.`));
        void worker.terminate();
      }, limit);
      pending = { id, label, timer, resolve, reject };
      worker.postMessage({ ...payload, id });
    });

  return {
    get stopped() {
      return stopped !== undefined;
    },
    send(payload, label) {
      const next = queue.then(run(payload, label), run(payload, label));
      queue = next.catch(() => undefined);
      return next;
    },
    async terminate() {
      stopped ??= "the render pool is closed.";
      await worker.terminate();
    },
  };
}

export function thrown(error: WorkerError): Error {
  const out = new Error(error.message);
  out.stack = error.stack;
  return out;
}

function answersOf<T>(settled: readonly PromiseSettledResult<Outcome>[], read: (answer: Answer, index: number) => T): T[] {
  const out: T[] = [];
  for (const [index, result] of settled.entries()) {
    if (result.status === "rejected") throw result.reason;
    if (!result.value.ok) throw thrown(result.value.error);
    out.push(read(result.value.answer, index));
  }
  return out;
}

// What any worker saw, whichever pages it rendered.
function joined(all: readonly (readonly Moved[])[]): readonly Moved[] {
  const found = new Map<string, Moved>();
  const both = (one: readonly string[] | undefined, other: readonly string[] | undefined): readonly string[] | undefined => {
    const all = new Set(other);
    return other === undefined ? undefined : one?.filter((path) => all.has(path));
  };
  for (const one of all.flat()) {
    const other = found.get(keyOf(one));
    const isLate = one.isLate || other?.isLate === true;
    const sameSince = other === undefined || !other.isLate ? one.sameSince : one.isLate ? both(one.sameSince, other.sameSince) : other.sameSince;
    found.set(keyOf(one), { ...one, digest: other === undefined || other.digest === one.digest ? one.digest : "", isLate, sameSince, same: other === undefined ? one.same : both(one.same, other.same) });
  }
  return [...found].sort(([a], [b]) => byCodeUnit(a, b)).map(([, one]) => one);
}

// Loads the modules once more, in a worker of its own, and sees which statements change the values.
export async function trace(url: string, noted: readonly string[], keys: readonly string[], declarations: readonly string[], alone?: Alone): Promise<Traced> {
  const lane = openLane(defaultRenderTimeoutMs, () => 1);
  try {
    const [answer] = answersOf(await Promise.allSettled([lane.send({ kind: "trace", url, noted, keys, declarations, alone }, "Loading the render entry again")]), (one) => one);
    return answer?.kind === "trace" ? answer.seen : { changes: [], times: [], ran: [], digests: [] };
  } finally {
    await lane.terminate();
  }
}

export const named = (route: Route): string => `\`${route.pattern}\` (${route.file})`;

export const paramsKey = (params: Readonly<Record<string, string>>): string =>
  JSON.stringify(Object.entries(params).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));

function clash(route: Route, args: Parameters<typeof ss2003.message>[1]): Diagnostic {
  return {
    code: ss2003.code,
    severity: ss2003.severity,
    file: route.file,
    start: 0,
    end: 0,
    message: ss2003.message(route.file, args),
    fix: ss2003.fix(route.file, args),
  };
}

export function createRenderPool(options: RenderPoolOptions): RenderPool {
  const { site, entryUrl, noted } = options;
  const timeoutMs = options.renderTimeoutMs ?? defaultRenderTimeoutMs;
  const wanted = options.workers ?? options.maxWorkers ?? defaultWorkers();
  if (!Number.isInteger(wanted) || wanted < 1) throw new Error("`workers` must be a whole number of at least 1.");
  if (!(timeoutMs > 0)) throw new Error("`renderTimeoutMs` must be a number above 0.");
  const most = Math.max(1, Math.min(wanted, site.routes.length));
  const withParams = site.routes.filter((route) => route.params.length > 0).length;
  const first = options.workers === undefined ? Math.max(1, Math.min(most, withParams, openAtFirst)) : most;
  let id = 0;
  let loadMs = 0;
  let started: Promise<void> | undefined;
  let planned: { pages: readonly PlannedPage[]; files: readonly PlannedPage[] } | undefined;
  let join: ((lane: Lane) => void) | undefined;
  let closed = false;
  const opened: Lane[] = [];
  const lanes: Lane[] = [];
  const changed = new Set<string>();
  let parted: ReadonlyMap<Route, Alone> = new Map();
  const made = new Map<Route, { paths: Outcome; pages: readonly PromiseSettledResult<Outcome>[]; moved: readonly Moved[] }>();
  const home = new Map<Route, Lane>();

  const open = async (): Promise<void> => {
    const lane = openLane(timeoutMs, () => ++id);
    opened.push(lane);
    const outcome = await lane.send({ kind: "load", url: entryUrl, site, noted }, "Loading the render entry");
    if (!outcome.ok) throw thrown(outcome.error);
    if (outcome.answer.kind === "load") for (const key of outcome.answer.changed) changed.add(key);
    lanes.push(lane);
    join?.(lane);
  };

  const start = (): Promise<void> => {
    started ??= (async () => {
      const from = performance.now();
      const loads = await Promise.allSettled(Array.from({ length: first }, open));
      for (const load of loads) if (load.status === "rejected") throw load.reason;
      loadMs = performance.now() - from;
    })();
    return started;
  };

  const share = async (routes: readonly Route[], work: (lane: Lane, route: Route) => Promise<unknown>): Promise<void> => {
    if (routes.length === 0) return;
    const waiting = new Set([...routes.filter((route) => route.params.length > 0), ...routes.filter((route) => route.params.length === 0)]);
    const free = (): Route[] => [...waiting].filter((route) => route.params.length === 0 || !home.has(route));
    const next = (lane: Lane): Route | undefined => {
      let first: Route | undefined;
      for (const route of waiting) {
        const bound = route.params.length > 0 ? home.get(route) : undefined;
        if (bound === lane) return route;
        if (bound === undefined) first ??= route;
        if (route.params.length === 0) break;
      }
      return lane.stopped && lanes.some((other) => !other.stopped) ? undefined : first;
    };
    const grow = (): void => {
      if (closed) return;
      const more = Math.min(opened.length, most - opened.length, free().length);
      for (let i = 0; i < more; i += 1) open().catch(() => undefined);
    };
    const timer = setInterval(grow, Math.max(1, loadMs));
    let left = routes.length;
    await new Promise<void>((resolve, reject) => {
      const drain = async (lane: Lane): Promise<void> => {
        for (let route = next(lane); route !== undefined; route = next(lane)) {
          waiting.delete(route);
          await work(lane, route);
          left -= 1;
        }
        if (left === 0) resolve();
      };
      join = (lane) => void drain(lane).catch(reject);
      for (const lane of [...lanes]) join(lane);
    }).finally(() => {
      join = undefined;
      clearInterval(timer);
    });
  };

  const settle = async <T extends { route: Route }>(items: readonly T[], send: (lane: Lane, item: T) => Promise<Outcome>, known: (item: T) => Outcome | PromiseSettledResult<Outcome> | undefined = () => undefined): Promise<PromiseSettledResult<Outcome>[]> => {
    const byRoute = new Map<Route, number[]>();
    const settled: PromiseSettledResult<Outcome>[] = [];
    for (const [index, item] of items.entries()) {
      const { route } = item;
      const found = known(item);
      if (found !== undefined) {
        settled[index] = "ok" in found ? { status: "fulfilled", value: found } : found;
        continue;
      }
      const indexes = byRoute.get(route);
      if (indexes === undefined) byRoute.set(route, [index]);
      else indexes.push(index);
    }
    await share([...byRoute.keys()], async (lane, route) => {
      const indexes = byRoute.get(route) ?? [];
      const found = await Promise.allSettled(indexes.map((index) => send(lane, items[index] as T)));
      for (const [at, index] of indexes.entries()) settled[index] = found[at] as PromiseSettledResult<Outcome>;
    });
    return settled;
  };

  const askPaths = (lane: Lane, route: Route): Promise<Outcome> => {
    home.set(route, lane);
    return lane.send({ kind: "paths", route: route.pattern }, `\`paths\` of the route ${named(route)}`);
  };

  const makeAlone = async (route: Route, alone: Alone): Promise<void> => {
    const lane = openLane(timeoutMs, () => ++id);
    opened.push(lane);
    try {
      answersOf(await Promise.allSettled([lane.send({ kind: "load", url: entryUrl, site, noted, alone }, `Loading the modules of the route ${named(route)}`)]), () => undefined);
      const paths = await askPaths(lane, route);
      const count = paths.ok && paths.answer.kind === "paths" ? paths.answer.params.length : 0;
      const pages = await Promise.allSettled(Array.from({ length: count }, (_, index) => lane.send({ kind: "render", route: route.pattern, index }, `Rendering a page of the route ${named(route)}`)));
      const moved = lane.stopped ? [] : answersOf(await Promise.allSettled([lane.send({ kind: "moved" }, "Comparing the values of the modules")]), (answer) => (answer.kind === "moved" ? answer.moved : [])).flat();
      made.set(route, { paths, pages, moved });
    } finally {
      await lane.terminate();
    }
  };

  const ready = (): NonNullable<typeof planned> => {
    if (planned === undefined) throw new Error("`paths` must succeed with no diagnostic before pages are rendered.");
    return planned;
  };

  return {
    async changed() {
      await start();
      return [...changed].sort(byCodeUnit);
    },

    part(routes) {
      parted = routes;
    },

    movedOn: (route) => made.get(route)?.moved ?? [],

    async paths() {
      await start();
      const waiting = [...parted];
      await Promise.all(Array.from({ length: Math.min(most, waiting.length) }, async () => {
        for (let next = waiting.shift(); next !== undefined; next = waiting.shift()) await makeAlone(...next);
      }));
      const routes = site.routes.filter((route) => route.kind !== "file" || route.params.length > 0);
      const settled = await settle(routes.map((route) => ({ route })), (lane, { route }) => askPaths(lane, route), ({ route }) => made.get(route)?.paths);
      const diagnostics: Diagnostic[] = [];
      const lists: (readonly Readonly<Record<string, string>>[])[] = [];
      for (const result of settled) {
        if (result.status === "rejected") throw result.reason;
        if (result.value.ok) {
          lists.push(result.value.answer.kind === "paths" ? result.value.answer.params : []);
        } else if (result.value.error.diagnostic !== undefined) {
          diagnostics.push(result.value.error.diagnostic);
          lists.push([]);
        } else {
          throw thrown(result.value.error);
        }
      }

      const pages: PlannedPage[] = [];
      const files: PlannedPage[] = [];
      const writers = new Map<string, { route: Route; output: string }>();
      const claim = (route: Route, url: string, file: string): boolean => {
        const output = posix.normalize(file);
        const key = output.toLowerCase();
        const first = writers.get(key);
        if (first === undefined) writers.set(key, { route, output });
        else diagnostics.push(clash(route, { kind: "file", url, output, other: first.route.file, otherOutput: first.output, dynamic: route.params.length > 0 }));
        return first === undefined;
      };
      for (const route of site.routes) {
        if (route.params.length > 0) continue;
        const file = outputFile(route, {}, site.urls);
        const url = withBase(site.base, pageUrl(route, {}, site.urls));
        if (claim(route, url, file) && route.kind === "file") files.push({ route, index: 0, params: {}, url, file });
      }
      for (const [at, route] of routes.entries()) {
        const seen = new Set<string>();
        const repeated = new Set<string>();
        for (const [index, params] of (lists[at] ?? []).entries()) {
          const key = paramsKey(params);
          if (seen.has(key)) {
            if (!repeated.has(key)) diagnostics.push(clash(route, { kind: "params", params: JSON.stringify(params) }));
            repeated.add(key);
            continue;
          }
          seen.add(key);
          const file = outputFile(route, params, site.urls);
          const url = withBase(site.base, pageUrl(route, params, site.urls));
          if (route.params.length > 0 && !claim(route, url, file)) continue;
          (route.kind === "file" ? files : pages).push({ route, index, params, url, file });
        }
      }
      planned = diagnostics.length === 0 ? { pages, files } : undefined;
      return { pages, diagnostics };
    },

    async render() {
      const { pages } = ready();
      let done = 0;
      const { progress } = options;
      progress?.("render", done, pages.length);
      const settled = await settle(pages, async (lane, page) => {
        if (page.route.params.length === 0 && home.get(page.route) !== lane) void askPaths(lane, page.route).catch(() => undefined);
        const answer = await lane.send(
          { kind: "render", route: page.route.pattern, index: page.index },
          `Rendering the page ${page.url} of the route ${named(page.route)}`,
        );
        done += 1;
        progress?.("render", done, pages.length);
        return answer;
      }, ({ route, index }) => made.get(route)?.pages[index]);
      return answersOf(settled, (answer, index) => {
        const page = pages[index] as PlannedPage;
        if (answer.kind !== "render") throw new Error(`The render worker answered ${answer.kind} for ${page.url}.`);
        return { ...page, html: answer.html, usage: answer.usage };
      });
    },

    async moved() {
      const settled = await Promise.allSettled(lanes.filter((lane) => !lane.stopped).map((lane) => lane.send({ kind: "moved" }, "Comparing the values of the modules")));
      return joined(answersOf(settled, (answer) => (answer.kind === "moved" ? answer.moved : [])));
    },

    async renderFiles() {
      const { pages, files } = ready();
      const built: BuiltPage[] = pages
        .filter((page) => page.route.kind === "page")
        .map((page) => ({ route: page.route.pattern, url: page.url, params: page.params }));
      const told = new Set<Lane>();
      const settled = await settle(files, (lane, { route, index, url }) => {
        const pages = told.has(lane) ? {} : { pages: built };
        told.add(lane);
        const label = route.params.length === 0 ? `Rendering the route ${named(route)}` : `Rendering the file ${url} of the route ${named(route)}`;
        return lane.send({ kind: "renderFile", route: route.pattern, index, ...pages }, label);
      });
      return answersOf(settled, (answer, index) => {
        const { route, file } = files[index] as PlannedPage;
        if (answer.kind !== "renderFile") throw new Error(`The render worker answered ${answer.kind} for ${route.file}.`);
        return { route, file, body: answer.body };
      });
    },

    async close() {
      closed = true;
      await Promise.all(opened.map((lane) => lane.terminate()));
    },
  };
}
