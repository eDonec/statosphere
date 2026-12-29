import { escapeAttribute, escapeText } from "../render/html.ts";
import { decodePath, type LinkSite, fileForm, isInternal, matchRoute, plainPath, type Route, redirectForm, samePath, withBase } from "./routes.ts";

interface Redirect {
  from: string;
  to: string;
  file: string;
}

interface RedirectSite {
  site: string;
  base: string;
  urls: LinkSite["urls"];
}

export const asciiUrl = (url: string): string => url.replace(/[^\x21-\x7e]+/g, encodeURIComponent);

const pathOf = (url: string): string => url.replace(/[?#].*$/s, "");

function fromProblem(from: string): string | undefined {
  if (!isInternal(from)) return 'is not a path that starts with "/"';
  if (/[?#\s\\]/.test(from)) return "holds a query, a fragment, a space or a backslash";
  const parts = from.slice(1).replace(/\/$/, "").split("/");
  for (const part of from === "/" ? [] : parts) {
    let decoded: string;
    try {
      decoded = decodeURIComponent(part);
    } catch {
      return "is not a valid URL path";
    }
    if (decoded === "" || decoded === "." || decoded === ".." || /[/\\\0]/.test(decoded)) return "is not a valid URL path";
    if (decoded.includes("*") || decoded.startsWith(":")) return "holds a pattern, and a redirect has one path";
  }
  return undefined;
}

function toProblem(to: unknown): string | undefined {
  if (typeof to !== "string") return "must be a string";
  if (/\s/.test(to)) return "holds a space";
  if (isInternal(to)) return undefined;
  return /^https?:\/\//i.test(to) && URL.canParse(to) ? undefined : 'is neither a path that starts with "/" nor an http or https URL';
}

function ownPath(to: string, { site, base }: RedirectSite): string | undefined {
  if (isInternal(to)) return pathOf(to);
  const { origin, pathname } = new URL(to);
  const root = base.replace(/\/$/, "");
  return origin === new URL(site).origin && pathname.startsWith(`${root}/`) ? pathname.slice(root.length) : undefined;
}

export function redirectFrom(redirects: readonly Redirect[], path: string): Redirect | undefined {
  return redirectTable(redirects).at(path);
}

interface RedirectTable {
  // The first redirect that leaves the path, also under the name of its own file.
  at(path: string): Redirect | undefined;
  // The first one of the same path or file, which is the redirect itself where it has no twin.
  first(redirect: Redirect): Redirect | undefined;
  above(file: string): Redirect | undefined;
}

function redirectTable(redirects: readonly Redirect[]): RedirectTable {
  const byPath = new Map<string, number>();
  const byFile = new Map<string, number>();
  const paths = new Map<Redirect, string>();
  for (const [index, redirect] of redirects.entries()) {
    const path = plainPath(redirect.from);
    paths.set(redirect, path);
    if (!byPath.has(path)) byPath.set(path, index);
    if (!byFile.has(redirect.file)) byFile.set(redirect.file, index);
  }
  const earliest = (found: readonly (number | undefined)[]): Redirect | undefined => redirects[Math.min(...found.map((index) => index ?? redirects.length))];
  return {
    at(path) {
      const plain = plainPath(path);
      return earliest([byPath.get(plain), plain.startsWith("/") ? byFile.get(plain.slice(1)) : undefined]);
    },
    first: (redirect) => earliest([byPath.get(paths.get(redirect) ?? ""), byFile.get(redirect.file)]),
    above: (file) => earliest([...file.matchAll(/\//g)].map(({ index }) => byFile.get(file.slice(0, index)))),
  };
}

export function redirectProblem(redirects: Readonly<Record<string, string>>, site: RedirectSite): string | undefined {
  for (const [from, to] of Object.entries(redirects)) {
    const bad = fromProblem(from);
    if (bad !== undefined) return `has the old path ${JSON.stringify(from)}, which ${bad}`;
    const wrong = toProblem(to);
    if (wrong !== undefined) return `has ${JSON.stringify(from)}, whose new path ${wrong}`;
  }
  const all = redirectsOf(redirects, site.urls);
  const table = redirectTable(all);
  for (const redirect of all) {
    const { from, file } = redirect;
    const twin = table.first(redirect);
    const above = table.above(file);
    if (above !== undefined) return `has ${JSON.stringify(from)}, which is below ${JSON.stringify(above.from)}, and that is a file`;
    if (twin !== undefined && twin !== redirect) return `has ${JSON.stringify(twin.from)} and ${JSON.stringify(from)}, which are one path`;
  }
  for (const start of all) {
    const seen = new Set<Redirect>();
    for (let at: Redirect | undefined = start; at !== undefined; ) {
      if (seen.has(at)) return `has ${JSON.stringify(start.from)}, which leads back to ${JSON.stringify(at.from)}`;
      seen.add(at);
      const path = ownPath(at.to, site);
      at = path === undefined ? undefined : table.at(path);
    }
  }
  return undefined;
}

export function redirectsOf(redirects: Readonly<Record<string, string>>, urls: LinkSite["urls"]): Redirect[] {
  return Object.entries(redirects).map(([from, to]) => ({ from, to, file: decodePath(redirectForm(from, urls)).slice(1) }));
}

export function redirectLinks(redirects: Readonly<Record<string, string>>, urls: LinkSite["urls"], stubs: boolean): Record<string, string> {
  return Object.fromEntries(Object.keys(redirects).map((from) => [from, stubs ? redirectForm(from, urls) : from]));
}

export function redirectOverRoute(redirects: Readonly<Record<string, string>>, routes: readonly Route[]): string | undefined {
  for (const from of Object.keys(redirects)) {
    const page = matchRoute(routes, from)?.route;
    const route = page?.params.length === 0 ? page : routes.find(({ kind, pattern }) => kind === "file" && samePath(pattern, from));
    if (route !== undefined) return `has the old path ${JSON.stringify(from)}, which is the path of \`${route.file}\`. Remove one of the two`;
  }
  return undefined;
}

export function redirectClash(redirects: readonly Redirect[], stubs: boolean, built: ReadonlyMap<string, string>, publicFiles: readonly string[]): string | undefined {
  for (const { from, file } of redirects) {
    const plain = plainPath(from).slice(1);
    const nested = (other: string): boolean => other === plain || file.startsWith(`${other}/`) || other.startsWith(`${file}/`);
    const [taken, by] = [...built].find(([other]) => other === file || nested(other)) ?? [];
    const other = taken ?? publicFiles.find((path) => (path === file ? !stubs : nested(path)));
    if (other !== undefined) return `has the old path ${JSON.stringify(from)}, but ${by ?? "the public folder"} writes ${other}. Remove one of the two`;
  }
  return undefined;
}

export function redirectTarget(to: string, site: LinkSite & { base: string }): string {
  if (!isInternal(to)) return new URL(to).href;
  return withBase(site.base, asciiUrl(site.urls === "file" ? fileForm(to, site) : to));
}

export function redirectStub(target: string, site: string, policy: string): string {
  const url = escapeAttribute(target);
  return [
    '<!doctype html><html><head><meta charset="utf-8">',
    policy,
    `<title>Redirecting to ${escapeText(target)}</title>`,
    `<meta http-equiv="refresh" content="0;url=${url}">`,
    `<link rel="canonical" href="${escapeAttribute(new URL(target, site).href)}">`,
    `</head><body><a href="${url}">${escapeText(target)}</a></body></html>`,
  ].join("");
}
