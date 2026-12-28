export interface Route {
  kind: "page" | "notFound" | "file";
  pattern: string;
  file: string;
  layouts: readonly string[];
  params: readonly string[];
}

export const byCodeUnit = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

type Urls = "directory" | "file";
type Params = Readonly<Record<string, string>>;

const catchAll = /^\[\.\.\.(.+)\]$/;
const single = /^\[(.+)\]$/;

export function paramOf(segment: string): string | undefined {
  return (catchAll.exec(segment) ?? single.exec(segment))?.[1];
}

function segmentProblem(part: string): string | undefined {
  if (part === "") return "is empty";
  if (part === "." || part === "..") return `is "${part}"`;
  if (/[/\\\0]/.test(part)) return "holds a /, a \\ or a NUL";
  return undefined;
}

export function paramProblem(route: Route, name: string, value: string): string | undefined {
  const spread = route.pattern.split("/").some((segment) => catchAll.exec(segment)?.[1] === name);
  const parts = spread ? value.split("/") : [value];
  for (const part of parts) {
    const problem = segmentProblem(part);
    if (problem !== undefined) return spread && parts.length > 1 ? `has a part that ${problem}` : problem;
  }
  return undefined;
}

function segments(route: Route, params: Params, encode: boolean): string[] {
  const out: string[] = [];
  for (const segment of route.pattern.split("/")) {
    if (segment === "") continue;
    const name = paramOf(segment);
    if (name === undefined) {
      out.push(segment);
      continue;
    }
    const value = params[name];
    if (value === undefined) throw new Error(`The route ${route.pattern} of ${route.file} needs the param "${name}".`);
    const parts = catchAll.test(segment) ? value.split("/") : [value];
    for (const part of parts) if (part !== "") out.push(encode ? encodeURIComponent(part) : part);
  }
  return out;
}

const isIndex = (route: Route): boolean => route.file.endsWith("/index.tsx");

function path(route: Route, parts: readonly string[], urls: Urls): string {
  if (route.kind !== "page") return parts.join("/");
  if (urls === "directory" || isIndex(route) || parts.length === 0) return [...parts, "index.html"].join("/");
  return `${parts.join("/")}.html`;
}

export function pageUrl(route: Route, params: Params, urls: Urls): string {
  const parts = segments(route, params, true);
  if (route.kind === "page" && urls === "directory") return parts.length === 0 ? "/" : `/${parts.join("/")}/`;
  return `/${path(route, parts, urls)}`;
}

export interface LinkSite {
  urls: Urls;
  routes: readonly Route[];
  redirects?: Readonly<Record<string, string>>;
}

export function isInternal(url: string): boolean {
  return url.startsWith("/") && url[1] !== "/" && url[1] !== "\\";
}

export const decodePath = (path: string): string => path.split("/").map((segment) => decode(segment) ?? segment).join("/");

export const plainPath = (path: string): string => decodePath(path).replace(/\/$/, "");

export const samePath = (a: string, b: string): boolean => plainPath(a) === plainPath(b);

export function redirectForm(from: string, urls: Urls): string {
  if (from.endsWith(".html")) return from;
  return from.endsWith("/") || urls === "directory" ? `${from.replace(/\/$/, "")}/index.html` : `${from}.html`;
}

export function fileForm(url: string, { routes, redirects = {} }: LinkSite): string {
  const end = url.search(/[?#]/);
  const path = end === -1 ? url : url.slice(0, end);
  const found = matchRoute(routes, path);
  const named = path.endsWith(".html") ? matchRoute(routes, path.slice(0, -".html".length)) : undefined;
  if (named !== undefined && samePath(pageUrl(named.route, named.params, "file"), path)) return url;
  const file = Object.entries(redirects).find(([from]) => samePath(from, path))?.[1] ?? (found && pageUrl(found.route, found.params, "file"));
  return file === undefined ? url : file + (end === -1 ? "" : url.slice(end));
}

export function withBase(base: string, url: string): string {
  return base.replace(/\/$/, "") + url;
}

export function outputFile(route: Route, params: Params, urls: Urls): string {
  return path(route, segments(route, params, false), urls);
}

function decode(segment: string): string | undefined {
  try {
    return decodeURIComponent(segment);
  } catch {
    return undefined;
  }
}

function matchOne(route: Route, parts: readonly string[]): { params: Record<string, string>; rank: number[] } | undefined {
  const pattern = route.pattern.split("/").filter((segment) => segment !== "");
  const params: Record<string, string> = {};
  const rank: number[] = [];
  for (const [index, segment] of pattern.entries()) {
    const rest = catchAll.exec(segment)?.[1];
    if (rest !== undefined) {
      if (index !== pattern.length - 1 || parts.length <= index) return undefined;
      params[rest] = parts.slice(index).join("/");
      rank.push(2);
      return { params, rank };
    }
    const part = parts[index];
    if (part === undefined) return undefined;
    const name = single.exec(segment)?.[1];
    if (name === undefined) {
      if (part !== segment) return undefined;
      rank.push(0);
    } else {
      params[name] = part;
      rank.push(1);
    }
  }
  return parts.length === pattern.length ? { params, rank } : undefined;
}

function before(a: readonly number[], b: readonly number[]): boolean {
  for (let i = 0; i < Math.min(a.length, b.length); i += 1) {
    if (a[i] !== b[i]) return (a[i] as number) < (b[i] as number);
  }
  return false;
}

export function matchRoute(
  routes: readonly Route[],
  path: string,
): { route: Route; params: Record<string, string> } | undefined {
  const parts: string[] = [];
  for (const segment of path.split("/")) {
    if (segment === "") continue;
    const decoded = decode(segment);
    if (decoded === undefined) return undefined;
    parts.push(decoded);
  }
  let best: { route: Route; params: Record<string, string>; rank: number[] } | undefined;
  for (const route of routes) {
    if (route.kind !== "page") continue;
    const found = matchOne(route, parts);
    if (found !== undefined && (best === undefined || before(found.rank, best.rank))) best = { route, ...found };
  }
  return best === undefined ? undefined : { route: best.route, params: best.params };
}
