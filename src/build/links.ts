import type { Diagnostic } from "../compiler/diagnostics/index.ts";
import ss2010 from "../compiler/diagnostics/ss2010.ts";
import { matchRoute, outputFile, type Route } from "../router/routes.ts";
import type { Link } from "./protocol.ts";

export interface LinkedPage {
  url: string;
  links: readonly Link[];
}

export interface LinkTargets {
  routes: readonly Route[];
  urls: "directory" | "file";
  base: string;
  assetsDir: string;
  written: ReadonlySet<string>;
  redirects: readonly string[];
}

function decodePath(path: string): string {
  return path
    .split("/")
    .map((segment) => {
      try {
        return decodeURIComponent(segment);
      } catch {
        return segment;
      }
    })
    .join("/");
}

export function linkResolves(href: string, targets: LinkTargets): boolean {
  const end = href.search(/[?#]/);
  const path = end === -1 ? href : href.slice(0, end);
  const root = targets.base.replace(/\/$/, "");
  const assets = `${root}/${targets.assetsDir}/`;
  if (path.startsWith(assets)) return targets.written.has(decodePath(path.slice(root.length + 1)));
  if (targets.redirects.includes(path)) return true;
  if (targets.written.has(decodePath(path.slice(1)))) return true;
  const page = matchRoute(targets.routes, path);
  return page !== undefined && targets.written.has(outputFile(page.route, page.params, targets.urls));
}

const byCodeUnit = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export function checkLinks(
  pages: readonly LinkedPage[],
  targets: LinkTargets,
  severity: "error" | "warning",
): Diagnostic[] {
  const broken = new Map<string, { link: Link; pages: string[] }>();
  for (const page of pages) {
    for (const link of page.links) {
      if (linkResolves(link.href, targets)) continue;
      const key = [link.file, link.start, link.attribute, link.href].join("\0");
      const found = broken.get(key);
      if (found === undefined) broken.set(key, { link, pages: [page.url] });
      else if (!found.pages.includes(page.url)) found.pages.push(page.url);
    }
  }
  return [...broken.values()]
    .sort(
      (a, b) =>
        byCodeUnit(a.link.file, b.link.file) ||
        a.link.start - b.link.start ||
        byCodeUnit(a.link.attribute, b.link.attribute) ||
        byCodeUnit(a.link.href, b.link.href),
    )
    .map(({ link, pages: on }) => {
      const page = on[0] ?? "";
      const args = [page, link.attribute, link.href, on.length - 1] as const;
      return {
        code: ss2010.code,
        severity,
        file: link.file,
        start: link.start,
        end: link.start + link.attribute.length,
        message: ss2010.message(...args),
        fix: ss2010.fix(...args),
      };
    });
}
