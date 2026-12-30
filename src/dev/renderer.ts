import type { BuiltPage, SiteInfo, Usage } from "../build/protocol.ts";
import { type Answer, defaultRenderTimeoutMs, type Lane, named, openLane, type Outcome, paramsKey, type Payload, thrown } from "../build/render-pool.ts";
import type { Diagnostic } from "../compiler/diagnostics/index.ts";
import type { Moved } from "../render/changed.ts";
import { pageUrl, type Route, withBase } from "../router/routes.ts";

export class PageProblem extends Error {
  readonly diagnostic: Diagnostic;
  constructor(diagnostic: Diagnostic) {
    super(diagnostic.message);
    this.diagnostic = diagnostic;
  }
}

export interface Renderer {
  prepare(entryUrl: string, noted: readonly string[]): void;
  load(entryUrl: string, site: SiteInfo, noted: readonly string[]): Promise<void>;
  page(route: Route, params: Readonly<Record<string, string>>): Promise<{ html: string; usage: Usage } | undefined>;
  file(route: Route, params: Readonly<Record<string, string>>): Promise<string | Uint8Array | undefined>;
  recycle(): Promise<void>;
  moved(): Promise<readonly Moved[]>;
  // Ends a worker that has loaded more than one build, whose modules may hold what an older one left in them.
  renew(): Promise<boolean>;
}

const slowPathsMs = 100;
const maxLoads = 50;
const maxHeapBytes = 512 * 1024 * 1024;

export function createRenderer(log: (line: string) => void): Renderer {
  let lane: Lane | undefined;
  let wanted: { url: string; site: SiteInfo; noted: readonly string[] } | undefined;
  let id = 0;
  let loads = 0;
  let heap = 0;
  let known: ReadonlySet<string> = new Set();

  const recycle = async (): Promise<void> => {
    const old = lane;
    lane = undefined;
    loads = 0;
    heap = 0;
    await old?.terminate();
  };

  const answered = async (open: Lane, payload: Payload, label: string): Promise<Answer> => {
    let outcome: Outcome;
    try {
      outcome = await open.send(payload, label);
    } catch (error) {
      log(`${error instanceof Error ? error.message : String(error)} The render worker is restarted.`);
      if (lane === open) await recycle();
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

  // A module that has run without its values noted has to run again.
  const lacks = (noted: readonly string[]): boolean => loads > 0 && noted.some((file) => !known.has(file));

  const worn = (): boolean => loads >= maxLoads || heap > maxHeapBytes;

  const start = async (target: { url: string; site: SiteInfo; noted: readonly string[] }): Promise<Lane> => {
    const fresh = loads === 0;
    const open = opened();
    try {
      const answer = await answered(open, { kind: "load", url: target.url, site: target.site, noted: target.noted }, "Loading the render entry");
      heap = answer.kind === "load" ? answer.heap : 0;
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
    prepare(url, noted) {
      if (!worn() && !lacks(noted)) opened().send({ kind: "import", url, noted }, "Loading the render entry").catch(() => undefined);
    },

    async load(url, site, noted) {
      if (loads > 0 && worn()) {
        log(`Restarting the render worker after ${loads} rebuilds, with ${Math.round(heap / 1024 / 1024)} MB of heap in use.`);
        await recycle();
      }
      if (lacks(noted)) await recycle();
      known = new Set(noted);
      await start({ url, site, noted });
      wanted = { url, site, noted };
    },

    async page(route, params) {
      const { open } = await ready();
      const index = await indexOf(open, route, params);
      if (index === -1) return undefined;
      const answer = await answered(open, { kind: "render", route: route.pattern, index }, `Rendering a page of the route ${named(route)}`);
      if (answer.kind !== "render") throw new Error(`The render worker answered ${answer.kind} for ${route.file}.`);
      return { html: answer.html, usage: answer.usage };
    },

    async file(route, params) {
      const { open, site } = await ready();
      const index = route.params.length === 0 ? 0 : await indexOf(open, route, params);
      if (index === -1) return undefined;
      const pages: BuiltPage[] = [];
      for (const other of site.routes) {
        if (other.kind !== "page") continue;
        for (const params of await paths(open, other)) {
          pages.push({ route: other.pattern, url: withBase(site.base, pageUrl(other, params, site.urls)), params });
        }
      }
      const answer = await answered(open, { kind: "renderFile", route: route.pattern, index, pages }, `Rendering the route ${named(route)}`);
      if (answer.kind !== "renderFile") throw new Error(`The render worker answered ${answer.kind} for ${route.file}.`);
      return answer.body;
    },

    async moved() {
      const { open } = await ready();
      const answer = await answered(open, { kind: "moved" }, "Comparing the values of the modules");
      return answer.kind === "moved" ? answer.moved : [];
    },

    recycle,

    async renew() {
      if (loads < 2) return false;
      await recycle();
      return true;
    },
  };
}
