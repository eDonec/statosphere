export interface Route {
  kind: "page" | "notFound" | "file";
  pattern: string;
  file: string;
  layouts: readonly string[];
  params: readonly string[];
}

type Urls = "directory" | "file";
type Params = Readonly<Record<string, string>>;

const catchAll = /^\[\.\.\.(.+)\]$/;
const single = /^\[(.+)\]$/;

export function paramOf(segment: string): string | undefined {
  return (catchAll.exec(segment) ?? single.exec(segment))?.[1];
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

export function outputFile(route: Route, params: Params, urls: Urls): string {
  return path(route, segments(route, params, false), urls);
}
