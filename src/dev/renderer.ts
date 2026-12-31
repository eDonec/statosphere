import type { Alone, BuiltPage, SiteInfo, Usage } from "../build/protocol.ts";
import { type Answer, defaultRenderTimeoutMs, type Lane, named, openLane, type Outcome, paramsKey, type Payload, thrown, trace } from "../build/render-pool.ts";
import { routeFiles } from "../compiler/plugin.ts";
import { fileOf, isTurned } from "../build/route-modules.ts";
import type { ServerBuild } from "../build/server-graph.ts";
import type { Diagnostic } from "../compiler/diagnostics/index.ts";
import type { Moved, Traced } from "../render/changed.ts";
import { pageUrl, type Route, withBase } from "../router/routes.ts";

export class PageProblem extends Error {
  readonly diagnostic: Diagnostic;
  constructor(diagnostic: Diagnostic) {
    super(diagnostic.message);
    this.diagnostic = diagnostic;
  }
}

export interface Renderer {
  prepare(build: Loading): void;
  load(build: Loading, site: SiteInfo): Promise<void>;
  changed(): Promise<readonly string[]>;
  changes(): Promise<Traced["changes"]>;
  page(route: Route, params: Readonly<Record<string, string>>, alone?: Alone): Promise<{ html: string; usage: Usage } | undefined>;
  file(route: Route, params: Readonly<Record<string, string>>, aloneOf?: (route: Route) => Promise<Alone | undefined>): Promise<string | Uint8Array | undefined>;
  recycle(): Promise<void>;
  moved(among?: readonly string[], alone?: Alone): Promise<readonly Moved[]>;
  // Ends a worker that has loaded more than one build, whose modules may hold what an older one left in them.
  renew(): Promise<boolean>;
  close(): Promise<void>;
}

export type Loading = Pick<ServerBuild, "entryUrl" | "chunks"> & Partial<Pick<ServerBuild, "modules" | "isSeen" | "placesOf">>;

interface Target {
  build: Loading;
  site: SiteInfo;
}

const slowPathsMs = 100;
const lanesKept = 4;
const maxLoads = 50;
const maxHeapBytes = 512 * 1024 * 1024;

export function createRenderer(log: (line: string) => void): Renderer {
  let lane: Lane | undefined;
  let wanted: Target | undefined;
  let id = 0;
  let loads = 0;
  let heap = 0;
  let before: Loading["chunks"] = new Map();
  let places: ReadonlyMap<string, number> = new Map();
  let changed: readonly string[] = [];
  let changes: Promise<Traced["changes"]> | undefined;
  const own = new Map<string, Lane>();
  let tracing: Promise<unknown> = Promise.resolve();

  const dropOwn = async (): Promise<void> => {
    const old = [...own.values()];
    own.clear();
    await Promise.all(old.map((one) => one.terminate()));
  };

  const recycle = async (): Promise<void> => {
    const old = lane;
    lane = undefined;
    loads = 0;
    heap = 0;
    changed = [];
    changes = undefined;
    before = new Map();
    await Promise.all([old?.terminate(), dropOwn()]);
  };

  const answered = async (open: Lane, payload: Payload, label: string): Promise<Answer> => {
    let outcome: Outcome;
    try {
      outcome = await open.send(payload, label);
    } catch (error) {
      log(`${error instanceof Error ? error.message : String(error)} The render worker is restarted.`);
      if (lane === open) await recycle();
      for (const [key, one] of own) if (one === open) own.delete(key);
      throw error;
    }
    if (outcome.ok) return outcome.answer;
    if (outcome.error.diagnostic !== undefined) throw new PageProblem(outcome.error.diagnostic);
    throw thrown(outcome.error);
  };

  const opened = (): Lane => {
    lane ??= openLane(defaultRenderTimeoutMs, () => ++id);
    return lane;
  };

  const notedIn = ({ chunks }: Loading): string[] => [...chunks.keys()];

  const nearOf = ({ chunks, modules, isSeen }: Loading): string[] | undefined => {
    if (before.size === 0 || modules === undefined || isSeen === undefined) return undefined;
    const near = new Set([...chunks].flatMap(([file, chunk]) => (before.get(file) !== chunk && isSeen(file) ? [file] : [])));
    const importsOf = (file: string): string[] => (modules.get(file)?.imports ?? []).flatMap((one) => (one.kind === "module" ? [one.file] : []));
    if (near.size === 0) return [];
    const running = [...chunks.keys()].filter(isSeen);
    for (let size = 0; size !== near.size; ) {
      size = near.size;
      for (const file of near) for (const one of importsOf(file)) near.add(one);
      for (const file of running) if (importsOf(file).some((one) => near.has(one))) near.add(file);
    }
    return [...near];
  };

  const isLeft = async ({ chunks }: Loading): Promise<boolean> => {
    const isKept = (file: string): boolean => chunks.get(file) === before.get(file);
    return ((await changes) ?? []).some(([key, statements]) => isKept(fileOf(key)) && statements.some(({ file }) => !isKept(file)));
  };

  const isTurnedIn = async ({ build, site }: Target): Promise<boolean> => {
    const known = (await changes) ?? [];
    if (known.length === 0 || build.modules === undefined || build.placesOf === undefined) return false;
    const now = build.placesOf(routeFiles(site.routes));
    return isTurned(known, build.modules, places, now);
  };

  const worn = (): boolean => loads >= maxLoads || heap > maxHeapBytes;

  const start = async (target: Target): Promise<Lane> => {
    const fresh = loads === 0;
    const open = opened();
    const near = nearOf(target.build);
    try {
      const answer = await answered(open, { kind: "load", url: target.build.entryUrl, site: target.site, noted: notedIn(target.build), near }, "Loading the render entry");
      if (answer.kind !== "load") throw new Error(`The render worker answered ${answer.kind} for a load.`);
      if (answer.isTouched) {
        await recycle();
        return start(target);
      }
      heap = answer.heap;
      before = target.build.chunks;
      places = target.build.placesOf?.(routeFiles(target.site.routes)) ?? new Map();
      changed = answer.changed;
      if (near?.length !== 0) changes = changed.length === 0 ? undefined : trace(target.build.entryUrl, notedIn(target.build), changed, []).then((traced) => traced.changes, () => []);
      tracing = Promise.all([tracing, changes]);
    } catch (error) {
      if (!fresh && lane === undefined) return start(target);
      if (fresh) await recycle();
      throw error;
    }
    loads = fresh ? 1 : loads + 1;
    return open;
  };

  const ready = async (): Promise<{ open: Lane; site: SiteInfo }> => {
    if (wanted === undefined) throw new Error("The renderer has no build to render.");
    return { open: lane !== undefined && loads > 0 ? lane : await start(wanted), site: wanted.site };
  };

  const laneOf = async (open: Lane, alone: Alone | undefined): Promise<Lane> => {
    if (alone === undefined || wanted === undefined) return open;
    const kept = own.get(alone.route);
    if (kept !== undefined) return kept;
    const { build, site } = wanted;
    const lane = openLane(defaultRenderTimeoutMs, () => ++id);
    own.set(alone.route, lane);
    try {
      await answered(lane, { kind: "load", url: build.entryUrl, site, noted: notedIn(build), alone }, `Loading the modules of the route \`${alone.route}\``);
    } catch (error) {
      own.delete(alone.route);
      await lane.terminate();
      throw error;
    }
    const oldest = own.size > lanesKept ? own.entries().next().value : undefined;
    if (oldest !== undefined) {
      own.delete(oldest[0]);
      await oldest[1].terminate();
    }
    return lane;
  };

  const paths = async (open: Lane, route: Route): Promise<readonly Readonly<Record<string, string>>[]> => {
    const answer = await answered(open, { kind: "paths", route: route.pattern }, `\`paths\` of the route ${named(route)}`);
    if (answer.kind !== "paths") return [];
    if (route.params.length > 0 && (answer.ms ?? 0) > slowPathsMs) {
      log(
        `\`paths\` in ${route.file} took ${Math.round(answer.ms ?? 0)} ms, and it runs again after an edit to a component its pages render. Load the data in a module of its own and keep the promise at module scope there: an edit to a component does not replace that module.`,
      );
    }
    return answer.params;
  };

  const indexOf = async (open: Lane, route: Route, params: Readonly<Record<string, string>>): Promise<number> => {
    const key = paramsKey(params);
    return (await paths(open, route)).findIndex((entry) => paramsKey(entry) === key);
  };

  return {
    prepare(build) {
      const send = (): void => void opened().send({ kind: "import", url: build.entryUrl, noted: notedIn(build), near: nearOf(build) }, "Loading the render entry").catch(() => undefined);
      if (worn()) return;
      if (changes === undefined) send();
      else void isLeft(build).then((left) => left || send());
    },

    async load(build, site) {
      await dropOwn();
      if (loads > 0 && worn()) {
        log(`Restarting the render worker after ${loads} rebuilds, with ${Math.round(heap / 1024 / 1024)} MB of heap in use.`);
        await recycle();
      }
      if (loads > 0 && ((await isLeft(build)) || (await isTurnedIn({ build, site })))) await recycle();
      await start({ build, site });
      wanted = { build, site };
    },

    async changed() {
      await ready();
      return changed;
    },

    changes: async () => (await changes) ?? [],

    async page(route, params, alone) {
      const open = await laneOf((await ready()).open, alone);
      const index = await indexOf(open, route, params);
      if (index === -1) return undefined;
      const answer = await answered(open, { kind: "render", route: route.pattern, index }, `Rendering a page of the route ${named(route)}`);
      if (answer.kind !== "render") throw new Error(`The render worker answered ${answer.kind} for ${route.file}.`);
      return { html: answer.html, usage: answer.usage };
    },

    async file(route, params, aloneOf = async () => undefined) {
      const { open, site } = await ready();
      const index = route.params.length === 0 ? 0 : await indexOf(open, route, params);
      if (index === -1) return undefined;
      const pages: BuiltPage[] = [];
      for (const other of site.routes) {
        if (other.kind !== "page") continue;
        for (const params of await paths(await laneOf(open, await aloneOf(other)), other)) {
          pages.push({ route: other.pattern, url: withBase(site.base, pageUrl(other, params, site.urls)), params });
        }
      }
      const answer = await answered(open, { kind: "renderFile", route: route.pattern, index, pages }, `Rendering the route ${named(route)}`);
      if (answer.kind !== "renderFile") throw new Error(`The render worker answered ${answer.kind} for ${route.file}.`);
      return answer.body;
    },

    async moved(among, alone) {
      const open = await laneOf((await ready()).open, alone);
      const answer = await answered(open, { kind: "moved", among }, "Comparing the values of the modules");
      return answer.kind === "moved" ? answer.moved : [];
    },

    recycle,

    async close() {
      await recycle();
      await tracing;
    },

    async renew() {
      if (loads < 2) return false;
      await recycle();
      return true;
    },
  };
}
