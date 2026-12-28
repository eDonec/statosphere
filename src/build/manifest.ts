import { extname } from "node:path";
import { byCodeUnit, samePath } from "../router/routes.ts";

export const manifestName = "stato-manifest.json";
export const immutable = "public, max-age=31536000, immutable";

interface ManifestFile {
  type: string;
  cache: string;
  csp?: string;
}

export interface Manifest {
  version: 1;
  files: Readonly<Record<string, ManifestFile>>;
  redirects: readonly { from: string; to: string; status: 301 }[];
  notFound?: string;
}

const caches = { asset: immutable, page: "no-cache", public: "public, max-age=3600" } as const;

export interface Listed {
  path: string;
  from: keyof typeof caches;
  csp?: string | undefined;
}

export function createManifest(listed: readonly Listed[], redirects: readonly { from: string; to: string }[]): Manifest {
  const files = [...listed].sort((a, b) => byCodeUnit(a.path, b.path));
  return {
    version: 1,
    files: Object.fromEntries(files.map(({ path, from, csp }) => [path, { type: mimeType(path).type, cache: caches[from], ...(csp === undefined ? {} : { csp }) }])),
    redirects: redirects.map(({ from, to }) => ({ from, to, status: 301 })),
    ...(files.some(({ path }) => path === "404.html") ? { notFound: "404.html" } : {}),
  };
}

export function redirectAt({ redirects }: Manifest, path: string): string | undefined {
  return redirects.find(({ from }) => samePath(from, path))?.to;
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
  ".md": { type: "text/markdown; charset=utf-8", text: true },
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
