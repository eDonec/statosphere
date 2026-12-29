import { readFile } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { build as esbuild } from "esbuild";
import { devPolicy } from "../build/csp.ts";
import { mimeType } from "../build/manifest.ts";
import { publicPath } from "../compiler/plugin.ts";
import type { SessionOptions } from "../compiler/ts/session.ts";
import { defaults } from "../config/defaults.ts";
import { configFileName } from "../config/load.ts";
import { redirectFrom, redirectLinks, redirectsOf, redirectTarget } from "../router/redirects.ts";
import { matchRoute, pageUrl, type Route, withBase } from "../router/routes.ts";
import { createEventStream, type ShownError } from "./events.ts";
import { entryModule, messagePage, type PageInfo } from "./page.ts";
import { type CheckReport, createDevSite, devPrefix, type DevSite, type GoodBuild } from "./site.ts";
import { hostAllowed, isLoopbackName, openHttp, plain, regularFile, segments, send, type StaticServer } from "./static.ts";
import { watchedName, watchFolders } from "./watch.ts";

export interface DevServerOptions {
  root: string;
  configPath?: string;
  port: number;
  host?: string;
  session?: SessionOptions;
  log(line: string): void;
}

export interface DevServer {
  url: string;
  port: number;
  ready: Promise<void>;
  close(): Promise<void>;
}

const entriesKept = 200;
const lookGapMs = 50;
const maxReportBytes = 16384;
const noStore = { "Cache-Control": "no-store" };
const html = { ...noStore, "Content-Type": "text/html; charset=utf-8" };
const sandbox = "sandbox allow-same-origin allow-forms allow-popups allow-modals allow-downloads allow-top-navigation-by-user-activation";
const clientFile = fileURLToPath(new URL("../../dist/dev/browser/client.js", import.meta.url));

async function bundleClient(): Promise<Buffer> {
  const result = await esbuild({ entryPoints: [clientFile], bundle: true, format: "esm", target: "es2022", write: false, logLevel: "silent" });
  return Buffer.from(result.outputFiles[0]?.contents ?? new Uint8Array());
}

type Target =
  | { kind: "page"; route: Route; params: Readonly<Record<string, string>>; url: string }
  | { kind: "file"; route: Route; params: Readonly<Record<string, string>> }
  | { kind: "redirect"; url: string }
  | undefined;

export function findTarget({ config, routes }: Pick<GoodBuild, "config" | "routes">, path: string): Target {
  const root = config.base.replace(/\/$/, "");
  if (path !== root && !path.startsWith(`${root}/`)) return undefined;
  const inner = path.slice(root.length) || "/";
  const file = matchRoute(routes, inner, "file");
  if (file !== undefined) return { kind: "file", ...file };
  const redirect = redirectFrom(redirectsOf(config.redirects, config.urls), inner);
  if (redirect !== undefined) return { kind: "redirect", url: redirectTarget(redirect.to, { base: config.base, urls: config.urls, routes, redirects: redirectLinks(config.redirects, config.urls, true) }) };
  for (const form of new Set([inner, inner.replace(/\/index\.html$/, "/"), inner.replace(/\.html$/, "")])) {
    const found = matchRoute(routes, form);
    if (found !== undefined) return { kind: "page", ...found, url: withBase(config.base, pageUrl(found.route, found.params, config.urls)) };
  }
  return undefined;
}

async function readBody(req: IncomingMessage): Promise<string | undefined> {
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of req as AsyncIterable<Buffer>) {
    size += part.length;
    if (size <= maxReportBytes) parts.push(part);
  }
  return size > maxReportBytes ? undefined : Buffer.concat(parts).toString("utf8");
}

function parseReport(body: string | undefined): CheckReport | undefined {
  let value: Partial<Record<keyof CheckReport, unknown>>;
  try {
    value = JSON.parse(body ?? "null") ?? {};
  } catch {
    return undefined;
  }
  const { code, component, index, values } = value;
  if (typeof code !== "string" || typeof component !== "string" || typeof index !== "number" || !Array.isArray(values)) return undefined;
  return { code, component, index, values: values.map((item) => String(item).slice(0, 200).replace(/\p{Cc}/gu, "")) };
}

export async function startDevServer(options: DevServerOptions): Promise<DevServer> {
  const root = resolve(options.root);
  const host = options.host ?? "localhost";
  const pages = new Map<number, PageInfo>();
  let served = 0;
  let site: DevSite | undefined;
  let stream: ReturnType<typeof createEventStream> | undefined;
  const client = bundleClient();
  client.catch(() => undefined);
  let started: () => void = () => undefined;
  const opened = new Promise<void>((done) => {
    started = done;
  });

  const keep = (info: PageInfo, id: number): void => {
    pages.set(id, info);
    if (pages.size > entriesKept) pages.delete(Math.min(...pages.keys()));
  };

  // A request waits for a look that starts after it came, since one that runs may be past the file it asks for.
  let nextLook: Promise<void> | undefined;
  let lookAgain: Promise<unknown> = Promise.resolve();
  const look = (): Promise<void> => {
    nextLook ??= lookAgain.then(() => {
      nextLook = undefined;
      const from = performance.now();
      const looked = watcher.look();
      const rest = (): Promise<void> => delay(Math.max(lookGapMs, performance.now() - from), undefined, { ref: false });
      lookAgain = looked.then(rest, rest);
      return looked;
    });
    return nextLook;
  };

  const handle = async (req: IncomingMessage, res: ServerResponse, port: number): Promise<void> => {
    if (!hostAllowed(req.headers.host, host, port)) return plain(req, res, 403, "Forbidden");
    await opened;
    if (site === undefined || stream === undefined) return plain(req, res, 503, "The dev server is closed.");
    const current = site;
    let build = current.build();
    const prefix = devPrefix(build?.config ?? defaults());
    const url = new URL(req.url ?? "/", "http://localhost");
    const path = url.pathname;
    const own = path.startsWith(prefix) ? path.slice(prefix.length) : undefined;

    if (own === "report" && req.method === "POST") {
      const { origin } = req.headers;
      if (origin !== undefined && origin !== `http://${req.headers.host}`) return plain(req, res, 403, "Forbidden");
      const report = parseReport(await readBody(req));
      const text = report === undefined ? undefined : current.check(report);
      return text === undefined ? plain(req, res, 400, "Unknown report") : plain(req, res, 200, text, noStore);
    }
    if (req.method !== "GET" && req.method !== "HEAD") return plain(req, res, 405, "Method not allowed", { Allow: "GET, HEAD" });

    const messageInfo = (errors: readonly ShownError[]): PageInfo => ({ server: current.id, version: current.version(), html: "", components: {}, errors });
    const script = { ...noStore, "Content-Type": "text/javascript; charset=utf-8" };
    if (own === "events") return stream.add(res, { type: "error", errors: current.errors() }, current.version());
    if (own === "dev.js") return send(req, res, 200, await client, script);
    if (own === "entry.js") {
      const info = pages.get(Number(url.searchParams.get("t")));
      return send(req, res, 200, Buffer.from(info === undefined ? "location.reload();\n" : entryModule(info, `${prefix}dev.js`)), script);
    }
    if (own === "page") {
      await current.settled();
      build = current.build();
      const target = build === undefined ? undefined : findTarget({ config: build.config, routes: build.routes.filter((route) => route.kind !== "file") }, url.searchParams.get("path") ?? "/");
      const notFound = build?.routes.find((route) => route.kind === "notFound");
      let result = target?.kind === "page" ? await current.render(target.route, target.params) : undefined;
      if (result === undefined && notFound !== undefined) result = await current.render(notFound, {});
      const info = result === undefined ? messageInfo([]) : result.ok ? result.info : messageInfo(result.errors);
      return send(req, res, 200, Buffer.from(JSON.stringify(info)), { ...noStore, "Content-Type": "application/json" });
    }
    const base = publicPath(build?.config.base ?? "/");
    const asset = path.startsWith(base) ? segments(path.slice(base.length - 1)) : undefined;
    if (asset !== undefined && asset.parts.length > 0) {
      const file = asset.parts.join("/");
      const contents = current.asset(file);
      if (contents !== undefined) return send(req, res, 200, Buffer.from(contents), { ...noStore, "Content-Type": mimeType(file).type });
      const folder = resolve(root, build?.config.publicDir ?? "public");
      const found = asset.folder ? undefined : await regularFile(folder, join(folder, ...asset.parts));
      if (found !== undefined) return send(req, res, 200, await readFile(found), { ...noStore, "Content-Type": mimeType(found).type });
    }

    await current.settled();
    build = current.build();
    const nojs = url.searchParams.has("nojs");
    const policy = nojs ? sandbox : devPolicy(build?.config.csp ?? false);
    const headers = policy === undefined ? html : { ...html, "Content-Security-Policy": policy };
    const reserve = (): number => {
      served += 1;
      return served;
    };
    const message = (status: number, title: string, errors: readonly ShownError[]): void => {
      const shown = current.errors().length > 0 && errors.length === 0 ? current.errors() : errors;
      const next = reserve();
      keep(messageInfo(shown), next);
      const text = shown.map((error) => error.text).join("\n\n");
      send(req, res, status, Buffer.from(messagePage(title, text, nojs ? undefined : `${prefix}entry.js?t=${next}`)), headers);
    };
    if (build === undefined) return message(500, "The site does not build", current.errors());
    const page = async (route: Route, params: Readonly<Record<string, string>>, status: number, canonical?: string): Promise<boolean> => {
      const next = reserve();
      const wants = { explain: url.searchParams.has("explain"), ...(nojs ? {} : { entry: `${prefix}entry.js?t=${next}` }) };
      const result = await current.render(route, params, wants);
      if (result === undefined) return false;
      if (canonical !== undefined && new URL(canonical, url).pathname !== path) {
        res.writeHead(302, { ...noStore, Location: new URL(canonical, url).pathname + url.search });
        res.end();
        return true;
      }
      if (!result.ok) {
        message(500, `${path} does not render`, result.errors);
        return true;
      }
      keep(result.info, next);
      send(req, res, status, Buffer.from(result.page), headers);
      return true;
    };
    const answers = async ({ config, routes: all }: GoodBuild): Promise<boolean> => {
      let target = findTarget({ config, routes: all }, path);
      for (let routes = all; target?.kind === "file"; ) {
        const { route, params } = target;
        const result = await current.file(route, params);
        if (result?.ok === false) {
          message(500, `${path} does not render`, result.errors);
          return true;
        }
        if (result !== undefined) {
          send(req, res, 200, Buffer.from(result.body), { ...noStore, "Content-Type": mimeType(route.pattern).type });
          return true;
        }
        routes = routes.filter((other) => other !== route);
        target = findTarget({ config, routes }, path);
      }
      if (target?.kind === "redirect") {
        res.writeHead(302, { ...noStore, Location: target.url });
        res.end();
        return true;
      }
      return target?.kind === "page" && (await page(target.route, target.params, 200, target.url));
    };
    const seen = current.version();
    if (await answers(build)) return;
    await look();
    await current.settled();
    if (current.version() !== seen) {
      build = current.build() ?? build;
      if (await answers(build)) return;
    }
    const notFound = build.routes.find((route) => route.kind === "notFound");
    if (notFound !== undefined && (await page(notFound, {}, 404))) return;
    message(404, `No page at ${path}`, []);
  };

  const http: StaticServer = await openHttp({ port: options.port, host, handle }).catch((error: unknown) => {
    if (error instanceof Error && "code" in error && error.code === "EADDRINUSE") {
      throw new Error(`Port ${options.port} is in use. Stop the program that uses it or choose another with --port.`);
    }
    throw error;
  });
  if (!isLoopbackName(host)) {
    options.log(`--host ${host} exposes this project's source and pages to every machine that can reach it.`);
  }
  site = createDevSite({
    root,
    ...(options.configPath === undefined ? {} : { configPath: options.configPath }),
    cacheDir: join(root, "node_modules", ".cache", "statosphere-dev", String(http.port)),
    ...(options.session === undefined ? {} : { session: options.session }),
    log: options.log,
  });
  const running = site;
  stream = createEventStream(running.id);
  const events = stream;
  const apply = async (changes: Parameters<DevSite["update"]>[0], what: string): Promise<void> => {
    const start = performance.now();
    const found = await running.update(changes);
    events.send(found, running.version());
    const failed = running.errors();
    if (failed.length > 0) options.log(failed.map((error) => error.text).join("\n\n"));
    else options.log(`${what} in ${Math.round(performance.now() - start)} ms`);
    watcher.beside(running.packages());
  };
  const watcher = watchFolders({
    root,
    outDir: () => running.outDir(),
    onChange: (changes) => void apply(changes, `Rebuilt after ${watchedName(root, changes)}`),
    onError: (error) => options.log(`Watching files failed: ${error.message}`),
  });
  const first = options.configPath ?? join(root, configFileName);
  const ready = apply({ added: [first], changed: [], removed: [] }, "Built").finally(started);
  return {
    url: http.url,
    port: http.port,
    ready,
    async close() {
      watcher.close();
      events.close();
      await http.close();
      await running.close();
    },
  };
}
