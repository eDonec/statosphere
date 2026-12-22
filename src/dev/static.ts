import { readFile, realpath, stat } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { networkInterfaces } from "node:os";
import { extname, isAbsolute, join, relative } from "node:path";
import { gzipSync } from "node:zlib";

export type HostLevel = 0 | 1 | 2;

export interface StaticServerOptions {
  root: string;
  level: HostLevel;
  port: number;
  host?: string;
}

export interface StaticServer {
  url: string;
  port: number;
  close(): Promise<void>;
}

interface MimeType {
  type: string;
  text: boolean;
}

const mimeTypes: Readonly<Record<string, MimeType>> = {
  ".html": { type: "text/html; charset=utf-8", text: true },
  ".css": { type: "text/css; charset=utf-8", text: true },
  ".js": { type: "text/javascript; charset=utf-8", text: true },
  ".mjs": { type: "text/javascript; charset=utf-8", text: true },
  ".json": { type: "application/json", text: true },
  ".map": { type: "application/json", text: true },
  ".webmanifest": { type: "application/manifest+json", text: true },
  ".xml": { type: "application/xml", text: true },
  ".svg": { type: "image/svg+xml", text: true },
  ".txt": { type: "text/plain; charset=utf-8", text: true },
  ".png": { type: "image/png", text: false },
  ".jpg": { type: "image/jpeg", text: false },
  ".jpeg": { type: "image/jpeg", text: false },
  ".gif": { type: "image/gif", text: false },
  ".webp": { type: "image/webp", text: false },
  ".avif": { type: "image/avif", text: false },
  ".ico": { type: "image/x-icon", text: false },
  ".woff": { type: "font/woff", text: false },
  ".woff2": { type: "font/woff2", text: false },
  ".pdf": { type: "application/pdf", text: false },
  ".wasm": { type: "application/wasm", text: false },
  ".mp4": { type: "video/mp4", text: false },
  ".webm": { type: "video/webm", text: false },
};

const fallbackType: MimeType = { type: "application/octet-stream", text: false };

export function mimeType(file: string): MimeType {
  const extension = extname(file).toLowerCase();
  return Object.hasOwn(mimeTypes, extension) ? (mimeTypes[extension] ?? fallbackType) : fallbackType;
}

export function segments(url: string): { parts: string[]; folder: boolean } | undefined {
  const path = url.split(/[?#]/, 1)[0] ?? "";
  if (!path.startsWith("/")) return undefined;
  const raw = path.slice(1).split("/");
  const parts: string[] = [];
  for (const piece of raw) {
    let part: string;
    try {
      part = decodeURIComponent(piece);
    } catch {
      return undefined;
    }
    if (part === "") continue;
    if (part === "." || part === ".." || /[/\\\0]/.test(part)) return undefined;
    if (process.platform === "win32" && part.includes(":")) return undefined;
    parts.push(part);
  }
  return { parts, folder: raw.at(-1) === "" };
}

function inside(root: string, file: string): boolean {
  const path = relative(root, file);
  return path === "" || (!path.startsWith("..") && !isAbsolute(path));
}

function missing(error: unknown): boolean {
  return error instanceof Error && "code" in error && (error.code === "ENOENT" || error.code === "ENOTDIR");
}

export async function regularFile(root: string, file: string): Promise<string | undefined> {
  try {
    const real = await realpath(file);
    if (!inside(root, real)) return undefined;
    return (await stat(real)).isFile() ? real : undefined;
  } catch (error) {
    if (missing(error)) return undefined;
    throw error;
  }
}

async function lookup(root: string, level: HostLevel, url: string): Promise<string | undefined> {
  const path = segments(url);
  if (path === undefined) return undefined;
  const file = join(root, ...path.parts);
  if (!inside(root, file)) return undefined;
  if (!path.folder) return regularFile(root, file);
  if (level === 0) return undefined;
  return regularFile(root, join(file, "index.html"));
}

function acceptsGzip(header: string | undefined): boolean {
  if (header === undefined) return false;
  return header.split(",").some((entry) => {
    const [name = "", ...params] = entry.split(";").map((piece) => piece.trim().toLowerCase());
    if (name !== "gzip" && name !== "*") return false;
    const q = params.find((param) => param.startsWith("q="));
    return q === undefined || Number(q.slice(2)) > 0;
  });
}

const loopbackNames = ["localhost", "127.0.0.1", "::1"];
export const isLoopbackName = (host: string): boolean => host.toLowerCase() === "localhost";
const anyAddress = new Set(["0.0.0.0", "::"]);

function allowedNames(host: string): Set<string> {
  if (isLoopbackName(host)) return new Set(loopbackNames);
  if (!anyAddress.has(host)) return new Set([host.toLowerCase()]);
  const own = Object.values(networkInterfaces()).flatMap((list) => (list ?? []).map((a) => a.address.toLowerCase()));
  return new Set([...loopbackNames, ...own]);
}

export function hostAllowed(header: string | undefined, host: string, port: number): boolean {
  if (header === undefined) return false;
  const given = header.toLowerCase();
  const match = /^(?:\[([^\]]+)\]|([^:[\]]+))(?::(\d+))?$/.exec(given);
  if (match === null) return false;
  const [, ipv6, other, givenPort] = match;
  if (givenPort !== undefined && givenPort !== String(port)) return false;
  return allowedNames(host).has(ipv6 ?? other ?? "");
}

export function send(
  req: IncomingMessage,
  res: ServerResponse,
  status: number,
  body: Buffer,
  headers: Readonly<Record<string, string>>,
): void {
  res.writeHead(status, { ...headers, "Content-Length": String(body.length) });
  res.end(req.method === "HEAD" ? undefined : body);
}

export function plain(req: IncomingMessage, res: ServerResponse, status: number, text: string, extra = {}): void {
  send(req, res, status, Buffer.from(text), { "Content-Type": "text/plain; charset=utf-8", ...extra });
}

async function serveFile(
  req: IncomingMessage,
  res: ServerResponse,
  level: HostLevel,
  status: number,
  file: string,
): Promise<void> {
  const type = mimeType(file);
  const content = await readFile(file);
  if (level < 2 || !type.text) {
    send(req, res, status, content, { "Content-Type": type.type });
    return;
  }
  const headers = { "Content-Type": type.type, Vary: "Accept-Encoding" };
  if (!acceptsGzip(req.headers["accept-encoding"])) {
    send(req, res, status, content, headers);
    return;
  }
  send(req, res, status, gzipSync(content), { ...headers, "Content-Encoding": "gzip" });
}

async function respond(
  root: string,
  options: StaticServerOptions,
  port: number,
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  if (options.host !== undefined && !hostAllowed(req.headers.host, options.host, port)) {
    plain(req, res, 403, "Forbidden");
    return;
  }
  if (req.method !== "GET" && req.method !== "HEAD") {
    plain(req, res, 405, "Method not allowed", { Allow: "GET, HEAD" });
    return;
  }
  const file = await lookup(root, options.level, req.url ?? "");
  if (file !== undefined) {
    await serveFile(req, res, options.level, 200, file);
    return;
  }
  const notFound = options.level === 2 ? await regularFile(root, join(root, "404.html")) : undefined;
  if (notFound !== undefined) {
    await serveFile(req, res, options.level, 404, notFound);
    return;
  }
  plain(req, res, 404, "Not found");
}

function listen(server: Server, port: number, host: string): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      server.off("error", reject);
      resolve();
    });
  });
}

function closeServer(server: Server): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
    server.closeAllConnections();
  });
}

const noAddress = (error: unknown): boolean =>
  error instanceof Error && "code" in error && (error.code === "EADDRNOTAVAIL" || error.code === "EAFNOSUPPORT");

export interface HttpOptions {
  port: number;
  host: string;
  handle(req: IncomingMessage, res: ServerResponse, port: number): Promise<void>;
}

export async function openHttp(options: HttpOptions): Promise<StaticServer> {
  const { host } = options;
  let port = options.port;
  const create = (): Server =>
    createServer((req, res) => {
      options.handle(req, res, port).catch((error: unknown) => {
        if (res.headersSent) {
          res.destroy();
          return;
        }
        plain(req, res, 500, `Internal error: ${error instanceof Error ? error.message : String(error)}`);
      });
    });
  const servers: Server[] = [];
  const loopback = isLoopbackName(host);
  const first = create();
  await listen(first, options.port, loopback ? "127.0.0.1" : host);
  servers.push(first);
  port = (first.address() as AddressInfo).port;
  if (loopback) {
    const second = create();
    try {
      await listen(second, port, "::1");
      servers.push(second);
    } catch (error) {
      if (!noAddress(error)) {
        await closeServer(first);
        throw error;
      }
    }
  }
  const name = anyAddress.has(host) ? "localhost" : host.includes(":") ? `[${host}]` : host;
  return {
    url: `http://${name}:${port}/`,
    port,
    close: async () => {
      await Promise.all(servers.map(closeServer));
    },
  };
}

export async function startStaticServer(options: StaticServerOptions): Promise<StaticServer> {
  const root = await realpath(options.root);
  if (!(await stat(root)).isDirectory()) throw new Error(`${options.root} is not a folder.`);
  return openHttp({
    port: options.port,
    host: options.host ?? "localhost",
    handle: (req, res, port) => respond(root, options, port, req, res),
  });
}
