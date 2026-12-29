import type { Speculation } from "../config/define.ts";
import { withBase } from "../router/routes.ts";

export const isDrawnAhead = (speculation: Speculation): boolean => speculation === "prerender" || (typeof speculation === "object" && speculation.mode === "prerender");

// A pattern reads the characters below as its own.
const escaped = (path: string): string => path.replace(/[\\+?:(){}]/g, "\\$&");

const escapedBase = (base: string): string => escaped(base).replaceAll("*", "\\*");

const exceptions = '[download],[rel~="nofollow"],[href^="#"]';

function pathPattern(base: string, path: string): string {
  const full = withBase(escapedBase(base), escaped(path));
  return full === "/" || full.endsWith("*") ? full : `${full.replace(/\/$/, "")}{/}?`;
}

export function speculationRules(speculation: Speculation, base: string): string {
  if (speculation === false) return "";
  const links = { href_matches: `${escapedBase(base)}*` };
  const rule = (where: object) => [{ where, eagerness: "moderate" }];
  const write = (rules: object): string => JSON.stringify(rules).replaceAll("<", "\\u003c");
  if (speculation === true) return write({ prefetch: rule(links) });
  const except = typeof speculation === "object" ? (speculation.except ?? []) : [];
  const paths = except.length === 0 ? [] : [{ not: { href_matches: except.map((path) => pathPattern(base, path)) } }];
  const rules = rule({ and: [links, { not: { selector_matches: exceptions } }, ...paths] });
  return write({ prefetch: rules, ...(isDrawnAhead(speculation) ? { prerender: rules } : {}) });
}
