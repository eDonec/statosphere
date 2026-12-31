import { registerHooks } from "node:module";
import { getHeapStatistics } from "node:v8";
import { type MessagePort, parentPort } from "node:worker_threads";
import type { Diagnostic } from "../compiler/diagnostics/index.ts";
import ss2002 from "../compiler/diagnostics/ss2002.ts";
import { createContext, finish, RenderProblem, stateOf } from "../render/context.ts";
import { $k, Html, write } from "../render/html.ts";
import { pageUrl, paramProblem, type Route, withBase } from "../router/routes.ts";
import { keptNow, loaded as settle, moved, note, ranLater, seen, watch } from "../render/changed.ts";
import { digestOf, follow, hurried } from "../render/later.ts";
import { gzipBytes } from "./budgets.ts";
import { inlineHashes } from "./hash.ts";
import { serverModuleResolver } from "./module-resolve.ts";
import { createPathsStore, type PathsEntry } from "./paths-store.ts";
import type { Alone, BuiltPage, Request, Response, SiteInfo, WorkerError } from "./protocol.ts";

type Module = Readonly<Record<string, unknown>>;
type RenderEntry = Readonly<Record<string, { module: Module; layouts: readonly Module[] }>>;
type Component = (props: unknown) => unknown;

class SiteError extends Error {
  readonly diagnostic: Diagnostic | undefined;
  constructor(message: string, diagnostic?: Diagnostic) {
    super(message);
    this.diagnostic = diagnostic;
  }
}

function componentOf(module: Module, file: string): Component {
  const component = module.default;
  if (typeof component !== "function") throw new SiteError(`\`${file}\` has no default export function.`);
  return component as Component;
}

function checkEntries(value: unknown, route: Route): readonly PathsEntry[] {
  const refuse = (why: string): never => {
    throw new SiteError(`\`paths\` in \`${route.file}\` ${why}`);
  };
  if (!Array.isArray(value)) return refuse("must return a list of `{ params, props }` entries.");
  return value.map((entry: unknown, index) => {
    const params = (entry as { params?: unknown } | null)?.params;
    if (typeof params !== "object" || params === null) return refuse(`returns an entry with no \`params\` object at index ${index}.`);
    for (const [name, param] of Object.entries(params)) {
      if (typeof param !== "string") refuse(`returns the param \`${name}\` as a ${typeof param} at index ${index}; params are strings.`);
    }
    for (const name of route.params) {
      if (!(name in params)) refuse(`returns an entry without the param \`${name}\` at index ${index}.`);
      const value = (params as Record<string, string>)[name] as string;
      const problem = paramProblem(route, name, value);
      if (problem !== undefined) {
        refuse(
          `returns the param \`${name}\` as ${JSON.stringify(value)} at index ${index}, which ${problem}; a param value must be a valid URL path segment.`,
        );
      }
    }
    return { params: params as Record<string, string>, props: (entry as { props?: unknown }).props };
  });
}

function asWorkerError(error: unknown, context: string): WorkerError {
  const message = error instanceof Error ? error.message : String(error);
  const stack = error instanceof Error ? (error.stack ?? message) : message;
  const diagnostic = error instanceof SiteError ? error.diagnostic : undefined;
  return diagnostic === undefined
    ? { message: `${context}: ${message}`, stack }
    : { message: `${context}: ${message}`, stack, diagnostic };
}

function serve(port: MessagePort): void {
  const store = createPathsStore();
  let loaded: { entry: RenderEntry; site: SiteInfo } | undefined;
  let built: readonly BuiltPage[] = [];
  let folder: string | undefined;
  let isTouched = false;

  const importEntry = async (url: string, near?: readonly string[], from = url): Promise<unknown> => {
    if (folder === undefined) {
      folder = new URL(".", from).href;
      registerHooks({ resolve: serverModuleResolver(folder) });
    }
    const isOther = keptNow(near);
    try {
      return await import(url);
    } finally {
      isTouched ||= isOther();
    }
  };

  const importRoutes = async (url: string, alone: Alone | undefined, near?: readonly string[]): Promise<{ routes?: RenderEntry }> => {
    if (alone === undefined) return (await importEntry(url, near)) as { routes?: RenderEntry };
    const modules = new Map<string, Module>();
    for (const file of alone.files) modules.set(file, (await importEntry(file, undefined, url)) as Module);
    const moduleAt = (file: string): Module => modules.get(file) as Module;
    return { routes: { [alone.route]: { module: moduleAt(alone.module), layouts: alone.layouts.map(moduleAt) } } };
  };

  const state = () => {
    if (loaded === undefined) throw new Error("The worker got a request before `load`.");
    return loaded;
  };

  const routeOf = (pattern: string) => {
    const { entry, site } = state();
    const route = site.routes.find((candidate) => candidate.pattern === pattern);
    const modules = entry[pattern];
    if (route === undefined || modules === undefined) throw new Error(`The render entry has no route \`${pattern}\`.`);
    return { route, modules, site };
  };

  const runPaths = (pattern: string): Promise<readonly PathsEntry[]> => {
    const { route, modules } = routeOf(pattern);
    const { module } = modules;
    return store.run(pattern, module, async () => {
      if (route.params.length === 0) return [{ params: {}, props: undefined }];
      const paths = module.paths;
      if (typeof paths !== "function") {
        throw new SiteError(ss2002.message(route.file, route.pattern, route.params), {
          code: ss2002.code,
          severity: ss2002.severity,
          file: route.file,
          start: 0,
          end: 0,
          message: ss2002.message(route.file, route.pattern, route.params),
          fix: ss2002.fix(route.file, route.pattern, route.params),
        });
      }
      return checkEntries(await (paths as () => unknown)(), route);
    });
  };

  const render = async (pattern: string, index: number) => {
    const { route, modules, site } = routeOf(pattern);
    const entry = store.entry(pattern, modules.module, index);
    if (entry === undefined) throw new Error(`The route \`${pattern}\` has no page ${index}; \`paths\` must run first in this worker.`);
    const { params, props } = entry;
    const url = new URL(withBase(site.base, pageUrl(route, params, site.urls)), site.site);
    const ctx = createContext(site);
    let html = $k(componentOf(modules.module, route.file), { params, props, url });
    for (let i = modules.layouts.length - 1; i >= 0; i -= 1) {
      const layout = componentOf(modules.layouts[i] as Module, route.layouts[i] ?? route.file);
      html = $k(layout, { children: new Html(html), params, url });
    }
    try {
      return finish(ctx, await write(html, ctx));
    } catch (error) {
      if (!(error instanceof RenderProblem)) throw error;
      stateOf(ctx).diagnostics.push(error.diagnostic);
      return finish(ctx, "");
    }
  };

  const renderFile = async (pattern: string, index: number) => {
    const { route, modules, site } = routeOf(pattern);
    const entry = route.params.length === 0 ? { params: {}, props: undefined } : store.entry(pattern, modules.module, index);
    if (entry === undefined) throw new Error(`The route \`${pattern}\` has no file ${index}; \`paths\` must run first in this worker.`);
    let routes: BuiltPage[] | undefined;
    const body = await componentOf(modules.module, route.file)({
      params: entry.params,
      props: entry.props,
      get routes() {
        routes ??= built.map((page) => ({ ...page, params: { ...page.params } }));
        return routes;
      },
      site: site.site,
    });
    if (typeof body !== "string" && !(body instanceof Uint8Array)) {
      throw new SiteError(`The default export of \`${route.file}\` must return a string or a Uint8Array.`);
    }
    return typeof body === "string" || body.byteLength === body.buffer.byteLength ? body : new Uint8Array(body);
  };

  const contextOf = (request: Request): string => {
    if (request.kind === "load" || request.kind === "import" || request.kind === "trace") return "Loading the render entry failed";
    if (request.kind === "moved") return "Comparing the values of the modules failed";
    const route = loaded?.site.routes.find((candidate) => candidate.pattern === request.route);
    const named = route === undefined ? `\`${request.route}\`` : `\`${route.pattern}\` (${route.file})`;
    if (request.kind === "paths") return `\`paths\` of the route ${named} failed`;
    if (route !== undefined && loaded !== undefined && (request.kind === "render" || route.params.length > 0)) {
      const entry = store.entry(request.route, loaded.entry[request.route]?.module ?? {}, request.index);
      if (entry !== undefined) return `Rendering the ${request.kind === "render" ? "page" : "file"} ${pageUrl(route, entry.params, loaded.site.urls)} of the route ${named} failed`;
    }
    return `Rendering the route ${named} failed`;
  };

  const answer = async (request: Request): Promise<Response> => {
    const { id } = request;
    switch (request.kind) {
      case "import":
        note(request.noted);
        await importEntry(request.url, request.near);
        return { id, ok: true, kind: "import" };
      case "load": {
        note(request.noted);
        const imported = await importRoutes(request.url, request.alone, request.near);
        if (imported.routes === undefined) throw new Error(`\`${request.url}\` exports no \`routes\`.`);
        loaded = { entry: imported.routes, site: request.site };
        const touched = isTouched;
        isTouched = false;
        return { id, ok: true, kind: "load", heap: getHeapStatistics().used_heap_size, changed: settle(request.near), isTouched: touched };
      }
      case "moved":
        return { id, ok: true, kind: "moved", moved: moved(digestOf, request.among) };
      case "trace":
        note(request.noted);
        {
          const settled = hurried();
          const later = follow(ranLater);
          watch(request.keys, request.declarations, later);
          await importRoutes(request.url, request.alone);
          await settled();
          later.end();
          ranLater(undefined);
        }
        return { id, ok: true, kind: "trace", seen: seen(digestOf) };
      case "paths": {
        const start = performance.now();
        const cached = store.has(request.route, routeOf(request.route).modules.module);
        const entries = await runPaths(request.route);
        const params = entries.map((entry) => ({ ...entry.params }));
        return { id, ok: true, kind: "paths", params, ...(cached ? {} : { ms: performance.now() - start }) };
      }
      case "render": {
        const { html, usage, inline, captureText } = await render(request.route, request.index);
        return { id, ok: true, kind: "render", html, usage: { ...usage, inline: inlineHashes(inline), captureGzipBytes: captureText === "" ? 0 : gzipBytes(captureText) } };
      }
      case "renderFile":
        built = request.pages ?? built;
        return { id, ok: true, kind: "renderFile", body: await renderFile(request.route, request.index) };
    }
  };

  port.on("message", (request: Request) => {
    answer(request).then(
      (response) => port.postMessage(response),
      (error: unknown) => {
        const response: Response = { id: request.id, ok: false, error: asWorkerError(error, contextOf(request)) };
        port.postMessage(response);
      },
    );
  });
}

if (parentPort !== null) serve(parentPort);
