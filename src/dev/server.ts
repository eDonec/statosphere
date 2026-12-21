import { readFile } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build as esbuild } from "esbuild";
import { publicPath } from "../compiler/plugin.ts";
import type { SessionOptions } from "../compiler/ts/session.ts";
import { configFileName } from "../config/load.ts";
import { matchRoute, pageUrl, type Route, withBase } from "../router/routes.ts";
import { createEventStream, type ShownError } from "./events.ts";
import { entryModule, messagePage, type PageInfo } from "./page.ts";
import { type CheckReport, createDevSite, devPrefix, type DevSite, type GoodBuild } from "./site.ts";
import { hostAllowed, isLoopbackName, mimeType, openHttp, plain, regularFile, segments, send, type StaticServer } from "./static.ts";
import { watchProject } from "./watch.ts";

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
const maxReportBytes = 16384;
const noStore = { "Cache-Control": "no-store" };
const html = { ...noStore, "Content-Type": "text/html; charset=utf-8" };
const sandbox = "sandbox allow-same-origin allow-forms allow-popups allow-modals allow-downloads allow-top-navigation-by-user-activation";
const fallback = { base: "/", assetsDir: "_stato" };
const clientFile = fileURLToPath(new URL("../../dist/dev/browser/client.js", import.meta.url));

async function bundleClient(): Promise<Buffer> {
  const result = await esbuild({ entryPoints: [clientFile], bundle: true, format: "esm", target: "es2022", write: false, logLevel: "silent" });
  return Buffer.from(result.outputFiles[0]?.contents ?? new Uint8Array());
}

type Target =
  | { kind: "page"; route: Route; params: Readonly<Record<string, string>>; url: string }
  | { kind: "file"; route: Route }
  | undefined;

export function findTarget({ config, routes }: Pick<GoodBuild, "config" | "routes">, path: string): Target {
  const root = config.base.replace(/\/$/, "");
  if (path !== root && !path.startsWith(`${root}/`)) return undefined;
  const inner = path.slice(root.length) || "/";
  const file = routes.find((route) => route.kind === "file" && route.pattern === inner);
  if (file !== undefined) return { kind: "file", route: file };
  for (const form of new Set([inner, inner.replace(/\/index\.html$/, "/"), inner.replace(/\.html$/, "")])) {
    const found = matchRoute(routes, form);
    if (found !== undefined) return { kind: "page", ...found, url: withBase(config.base, pageUrl(found.route, found.params, config.urls)) };
  }
  return undefined;
}

function readBody(req: IncomingMessage): Promise<string | undefined> {
  return new Promise((done, fail) => {
    const parts: Buffer[] = [];
    let size = 0;
    req.on("data", (part: Buffer) => {
      size += part.length;
      if (size <= maxReportBytes) parts.push(part);
    });
    req.on("end", () => done(size > maxReportBytes ? undefined : Buffer.concat(parts).toString("utf8")));
    req.on("error", fail);
  });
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
  return { code, component, index, values: values.map((item) => String(item).slice(0, 200)) };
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

  const keep = (info: PageInfo): number => {
    served += 1;
    pages.set(served, info);
    if (pages.size > entriesKept) pages.delete(Math.min(...pages.keys()));
    return served;
  };

  const handle = async (req: IncomingMessage, res: ServerResponse, port: number): Promise<void> => {
    if (!hostAllowed(req.headers.host, host, port)) return plain(req, res, 403, "Forbidden");
    await opened;
    if (site === undefined || stream === undefined) return plain(req, res, 503, "The dev server is closed.");
    const current = site;
    const build = current.build();
    const prefix = devPrefix(build?.config ?? fallback);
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
      const target = build === undefined ? undefined : findTarget(build, url.searchParams.get("path") ?? "/");
      const route = target?.kind === "page" ? target.route : build?.routes.find((r) => r.kind === "notFound");
      let result = route === undefined ? undefined : await current.render(route, target?.kind === "page" ? target.params : {});
      if (result === undefined) {
        const notFound = build?.routes.find((r) => r.kind === "notFound");
        if (notFound !== undefined) result = await current.render(notFound, {});
      }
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

    const message = (status: number, title: string, errors: readonly ShownError[]): void => {
      const shown = current.errors().length > 0 && errors.length === 0 ? current.errors() : errors;
      const entry = `${prefix}entry.js?t=${keep(messageInfo(shown))}`;
      const text = shown.map((error) => error.text).join("\n\n");
      send(req, res, status, Buffer.from(messagePage(title, text, entry)), html);
    };
    if (build === undefined) return message(500, "The site does not build", current.errors());
    const target = findTarget(build, path);
    if (target?.kind === "file") {
      const result = await current.file(target.route);
      if (!result.ok) return message(500, `${target.route.pattern} does not render`, result.errors);
      const body = typeof result.body === "string" ? Buffer.from(result.body) : Buffer.from(result.body);
      return send(req, res, 200, body, { ...noStore, "Content-Type": mimeType(target.route.pattern).type });
    }

    const nojs = url.searchParams.has("nojs");
    const page = async (route: Route, params: Readonly<Record<string, string>>, status: number, canonical?: string): Promise<boolean> => {
      const next = served + 1;
      served = next;
      const wants = { explain: url.searchParams.has("explain"), ...(nojs ? {} : { entry: `${prefix}entry.js?t=${next}` }) };
      const result = await current.render(route, params, wants);
      if (result === undefined) return false;
      if (canonical !== undefined && canonical !== path) {
        res.writeHead(302, { ...noStore, Location: canonical + url.search });
        res.end();
        return true;
      }
      if (!result.ok) {
        message(500, `${path} does not render`, result.errors);
        return true;
      }
      pages.set(next, result.info);
      if (pages.size > entriesKept) pages.delete(Math.min(...pages.keys()));
      send(req, res, status, Buffer.from(result.page), nojs ? { ...html, "Content-Security-Policy": sandbox } : html);
      return true;
    };
    if (target?.kind === "page" && (await page(target.route, target.params, 200, target.url))) return;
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
  };
  const watcher = watchProject({
    root,
    outDir: () => running.outDir(),
    onChange: (changes) => {
      const files = [...changes.added, ...changes.changed, ...changes.removed].map((file) => file.slice(root.length + 1).replaceAll("\\", "/"));
      const more = files.length > 1 ? ` and ${files.length - 1} more` : "";
      void apply(changes, `Rebuilt after ${files[0] ?? "a change"}${more}`);
    },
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
