import { escapeAttribute, escapeText } from "../render/html.ts";
import { type LinkSite, fileForm, isInternal, samePath, withBase } from "./routes.ts";

export interface Redirect {
  from: string;
  to: string;
  file: string;
}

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
  }
  return undefined;
}

function toProblem(to: unknown): string | undefined {
  if (typeof to !== "string") return "must be a string";
  if (/\s/.test(to)) return "holds a space";
  if (isInternal(to)) return undefined;
  return /^https?:\/\//i.test(to) && URL.canParse(to) ? undefined : 'is neither a path that starts with "/" nor an http or https URL';
}

export function redirectProblem(redirects: Readonly<Record<string, unknown>>): string | undefined {
  const entries = Object.entries(redirects);
  for (const [index, [from, to]] of entries.entries()) {
    const bad = fromProblem(from);
    if (bad !== undefined) return `has the old path ${JSON.stringify(from)}, which ${bad}`;
    const wrong = toProblem(to);
    if (wrong !== undefined) return `has ${JSON.stringify(from)}, whose new path ${wrong}`;
    const twin = entries.slice(0, index).find(([other]) => samePath(other, from));
    if (twin !== undefined) return `has ${JSON.stringify(twin[0])} and ${JSON.stringify(from)}, which are one path`;
  }
  for (const [from] of entries) {
    const seen = new Set<string>();
    for (let at: string | undefined = from; at !== undefined; ) {
      if (seen.has(at)) return `has ${JSON.stringify(from)}, which leads back to ${JSON.stringify(at)}`;
      seen.add(at);
      const to = pathOf(String(redirects[at]));
      at = entries.find(([other]) => samePath(other, to))?.[0];
    }
  }
  return undefined;
}

export function redirectsOf(redirects: Readonly<Record<string, string>>, urls: LinkSite["urls"]): Redirect[] {
  return Object.entries(redirects).map(([from, to]) => ({ from, to, file: decodeURIComponent(fileForm(from, { urls, routes: [], redirects: [from] }).slice(1)) }));
}

export function redirectTarget(to: string, site: LinkSite & { base: string }): string {
  if (!isInternal(to)) return to;
  return withBase(site.base, site.urls === "file" ? fileForm(to, site) : to);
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
