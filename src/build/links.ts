import type { Diagnostic } from "../compiler/diagnostics/index.ts";
import ss2010 from "../compiler/diagnostics/ss2010.ts";
import { decodePath, byCodeUnit, matchRoute, outputFile, plainPath, type Route } from "../router/routes.ts";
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

// A site has some hundred paths and links to each from most of its pages, so each path is looked up once.
export function linkResolver(targets: LinkTargets): (href: string) => boolean {
  const root = targets.base.replace(/\/$/, "");
  const assets = `${root}/${targets.assetsDir}/`;
  const redirects = new Set(targets.redirects.map(plainPath));
  const known = new Map<string, boolean>();
  const resolves = (path: string): boolean => {
    if (path.startsWith(assets)) return targets.written.has(decodePath(path.slice(root.length + 1)));
    if (redirects.has(plainPath(path)) || targets.written.has(decodePath(path.slice(1)))) return true;
    const page = matchRoute(targets.routes, path);
    return page !== undefined && targets.written.has(outputFile(page.route, page.params, targets.urls));
  };
  return (href) => {
    const end = href.search(/[?#]/);
    const path = end === -1 ? href : href.slice(0, end);
    const found = known.get(path) ?? resolves(path);
    known.set(path, found);
    return found;
  };
}

export function checkLinks(
  pages: readonly LinkedPage[],
  targets: LinkTargets,
  severity: "error" | "warning",
): Diagnostic[] {
  const resolves = linkResolver(targets);
  const broken = new Map<string, { link: Link; pages: string[] }>();
  for (const page of pages) {
    for (const link of page.links) {
      if (resolves(link.href)) continue;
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
