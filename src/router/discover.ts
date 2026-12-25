import { existsSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import type { Diagnostic } from "../compiler/diagnostics/index.ts";
import ss2001 from "../compiler/diagnostics/ss2001.ts";
import { byCodeUnit, paramOf, type Route } from "./routes.ts";

const layoutName = "_layout.tsx";

function walk(dir: string, prefix: string, out: string[]): void {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = prefix === "" ? entry.name : `${prefix}/${entry.name}`;
    if (entry.isDirectory()) walk(join(dir, entry.name), path, out);
    else if (entry.isFile()) out.push(path);
  }
}

function routeOf(file: string, parts: readonly string[], layouts: ReadonlySet<string>, pagesDir: string): Route | undefined {
  const name = parts[parts.length - 1] ?? "";
  const folders = parts.slice(0, -1);
  let kind: Route["kind"];
  let base: string;
  if (name.endsWith(".tsx")) {
    base = name.slice(0, -".tsx".length);
    kind = folders.length === 0 && base === "404" ? "notFound" : "page";
  } else if (name.endsWith(".ts") && !name.endsWith(".d.ts") && !name.endsWith(".client.ts")) {
    base = name.slice(0, -".ts".length);
    if (!base.includes(".")) return undefined;
    kind = "file";
  } else {
    return undefined;
  }
  const segments = kind === "page" && base === "index" ? folders : [...folders, base];
  const pattern =
    kind === "notFound" ? "/404.html" : kind === "file" ? `/${segments.join("/")}` : `/${segments.map((s) => `${s}/`).join("")}`;
  const chain: string[] = [];
  if (kind !== "file") {
    for (let depth = 0; depth <= folders.length; depth += 1) {
      const layout = [pagesDir, ...folders.slice(0, depth), layoutName].join("/");
      if (layouts.has(layout)) chain.push(layout);
    }
  }
  const params = segments.map(paramOf).filter((param) => param !== undefined);
  return { kind, pattern, file, layouts: chain, params };
}

const sameRouteKey = (pattern: string): string => pattern.replace(/\[(\.\.\.)?[^\]/]+\]/g, (_match, dots?: string) => `[${dots ?? ""}]`);

export function collectRoutes(
  files: readonly string[],
  pagesDir: string,
): { routes: readonly Route[]; diagnostics: readonly Diagnostic[] } {
  const prefix = `${pagesDir}/`;
  const candidates: { file: string; parts: string[] }[] = [];
  const layouts = new Set<string>();
  for (const file of files) {
    if (!file.startsWith(prefix)) continue;
    const parts = file.slice(prefix.length).split("/");
    const hidden = parts.findIndex((part) => part.startsWith("_"));
    if (hidden === -1) candidates.push({ file, parts });
    else if (hidden === parts.length - 1 && parts[hidden] === layoutName) layouts.add(file);
  }
  candidates.sort((a, b) => byCodeUnit(a.file, b.file));
  const routes: Route[] = [];
  const diagnostics: Diagnostic[] = [];
  const seen = new Map<string, Route>();
  for (const { file, parts } of candidates) {
    const route = routeOf(file, parts, layouts, pagesDir);
    if (route === undefined) continue;
    routes.push(route);
    const key = sameRouteKey(route.pattern);
    const first = seen.get(key);
    if (first === undefined) {
      seen.set(key, route);
      continue;
    }
    diagnostics.push({
      code: ss2001.code,
      severity: ss2001.severity,
      file: route.file,
      start: 0,
      end: 0,
      message: ss2001.message(first.file, route.file, first.pattern),
      fix: ss2001.fix(first.file, route.file, first.pattern),
    });
  }
  return { routes, diagnostics };
}

export function discoverRoutes(
  pagesDir: string,
  root: string,
): { routes: readonly Route[]; diagnostics: readonly Diagnostic[] } {
  const prefix = relative(root, pagesDir).split(sep).join("/");
  if (!existsSync(pagesDir)) throw new Error(`There is no folder \`${prefix}\`. Create \`${prefix}/index.tsx\`, which becomes the home page.`);
  const files: string[] = [];
  walk(pagesDir, prefix, files);
  return collectRoutes(files, prefix);
}
