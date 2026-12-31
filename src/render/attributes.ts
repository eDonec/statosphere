import { safeUrl } from "../client/safe-url.ts";
import { booleanAttribute, booleanAttributes, isMediaUrl, writesFalse } from "../compiler/html-tables.ts";
import { fileForm, isInternal } from "../router/routes.ts";
import { type RenderContext, stateOf } from "./context.ts";
import { isPropertyName, isWholeValue } from "./css.ts";
import { escapeAttribute } from "./html.ts";
import { Refusal } from "./refusal.ts";

function write(name: string, value: string): string {
  return ` ${name}="${escapeAttribute(value)}"`;
}

export function classList(value: unknown): string {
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

export function styleText(value: unknown): string {
  if (typeof value !== "object" || value === null) return String(value);
  return Object.entries(value)
    .filter(([, css]) => css !== null && css !== undefined && css !== false)
    .map(([property, css]) => [property, String(css)] as const)
    .filter(([property, css]) => isPropertyName(property) && isWholeValue(css))
    .map(([property, css]) => `${property}:${css}`)
    .join(";");
}

// A class or a style as the browser keeps it, which joins it to others or puts it back.
export const $words = (value: unknown, style: boolean): unknown => (typeof value !== "object" || value === null ? value : style ? styleText(value) : classList(value));

function refuseFunction(name: string): never {
  throw new Refusal(`The attribute \`${name}\` is given a function. An attribute is a text, so call the function and give what it returns, \`${name}={${name}(…)}\`.`);
}

export function $a(name: string, value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "function") refuseFunction(name);
  if (typeof value === "string" && name === "class") return write(name, value);
  if (booleanAttributes.has(name)) return booleanAttribute(name, value);
  if (writesFalse(name)) return write(name, String(value));
  if (value === false) return "";
  if (value === true) return ` ${name}=""`;
  if (name === "class") return write(name, classList(value));
  if (name === "style") return write(name, styleText(value));
  return write(name, String(value));
}

function checkedUrl(name: string, value: unknown, element: string): string | undefined {
  if (value === null || value === undefined || value === false) return undefined;
  if (typeof value === "function") refuseFunction(name);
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
  const { base, assetsDir, urls } = ctx.site;
  const root = base.replace(/\/$/, "");
  if (url.startsWith(`${root}/${assetsDir}/`)) return write(name, url);
  return write(name, root + (urls === "file" && name === "href" ? fileForm(url, ctx.site) : url));
}
