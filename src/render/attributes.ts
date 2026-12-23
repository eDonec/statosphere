import { safeUrl } from "../client/safe-url.ts";
import { booleanAttributes, isMediaUrl } from "../compiler/html-tables.ts";
import { matchRoute, pageUrl, type Route } from "../router/routes.ts";
import { type RenderContext, stateOf } from "./context.ts";
import { isPropertyName, isWholeValue } from "./css.ts";
import { escapeAttribute } from "./html.ts";

function write(name: string, value: string): string {
  return ` ${name}="${escapeAttribute(value)}"`;
}

function classList(value: unknown): string {
  if (Array.isArray(value)) {
    return value
      .filter(Boolean)
      .map(classList)
      .filter((name) => name !== "")
      .join(" ");
  }
  if (typeof value === "object" && value !== null) {
    return Object.entries(value)
      .filter(([, on]) => Boolean(on))
      .map(([name]) => name)
      .join(" ");
  }
  return String(value);
}

function styleText(value: unknown): string {
  if (typeof value !== "object" || value === null) return String(value);
  return Object.entries(value)
    .filter(([, css]) => css !== null && css !== undefined && css !== false)
    .map(([property, css]) => [property, String(css)] as const)
    .filter(([property, css]) => isPropertyName(property) && isWholeValue(css))
    .map(([property, css]) => `${property}:${css}`)
    .join(";");
}

export function $a(name: string, value: unknown): string {
  if (value === null || value === undefined) return "";
  if (booleanAttributes.has(name)) return value ? ` ${name}` : "";
  if (name.startsWith("aria-")) return write(name, String(value));
  if (value === false) return "";
  if (value === true) return ` ${name}=""`;
  if (name === "class") return write(name, classList(value));
  if (name === "style") return write(name, styleText(value));
  return write(name, String(value));
}

function isInternal(url: string): boolean {
  return url.startsWith("/") && url[1] !== "/" && url[1] !== "\\";
}

function fileForm(url: string, routes: readonly Route[]): string {
  const end = url.search(/[?#]/);
  const path = end === -1 ? url : url.slice(0, end);
  const found = matchRoute(routes, path);
  if (found === undefined) return url;
  return pageUrl(found.route, found.params, "file") + (end === -1 ? "" : url.slice(end));
}

function checkedUrl(name: string, value: unknown, element: string): string | undefined {
  if (value === null || value === undefined || value === false) return undefined;
  return value === true ? "" : safeUrl(String(value), isMediaUrl(name, element));
}

export function $url(name: string, value: unknown, element: string): string {
  const url = checkedUrl(name, value, element);
  return url === undefined ? "" : write(name, url);
}

export function $u(
  name: string,
  value: unknown,
  ctx: RenderContext,
  file: string,
  start: number,
  element: string,
): string {
  const url = checkedUrl(name, value, element);
  if (url === undefined) return "";
  if (!isInternal(url)) return write(name, url);
  if (name === "href" || name === "src") stateOf(ctx).links.push({ href: url, attribute: name, file, start });
  const { base, assetsDir, urls, routes } = ctx.site;
  const root = base.replace(/\/$/, "");
  if (url.startsWith(`${root}/${assetsDir}/`)) return write(name, url);
  return write(name, root + (urls === "file" && name === "href" ? fileForm(url, routes) : url));
}
