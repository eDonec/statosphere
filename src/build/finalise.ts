import type { Diagnostic } from "../compiler/diagnostics/index.ts";
import ss2004, { type MissingPart } from "../compiler/diagnostics/ss2004.ts";
import type { CspDirectives } from "../config/define.ts";
import { escapeAttribute } from "../render/html.ts";
import { headToken } from "../render/tokens.ts";
import { pagePolicy } from "./csp.ts";
import type { Usage } from "./protocol.ts";
import { reflectScript } from "./reflect.ts";

export interface FinaliseOptions {
  stylesheets: readonly string[];
  layout: string | undefined;
  file: string;
  expectedLayout: string;
  preloads: readonly string[];
  entry: Entry | undefined;
  csp?: CspDirectives | false;
  speculation?: string;
  document?: string;
}

export type Entry = string | { src: string; dev?: true } | { classic: string };

export type FinaliseResult = { ok: true; html: string; policy?: string } | { ok: false; diagnostic: Diagnostic };

export const doctype = "<!doctype html>";

function missingPart(html: string, at: number): Exclude<MissingPart, "layout"> | undefined {
  if (!/^<html[\s/>]/.test(html)) return "html";
  if (at === -1) return "head";
  if (!html.includes("<body", at + headToken.length)) return "body";
  return undefined;
}

const inlineOf = (entry: Entry | undefined): string => (typeof entry === "string" ? entry : entry !== undefined && "classic" in entry ? entry.classic : "");

// WebKit holds a module script back for no stylesheet, but a classic one, as the other browsers do for both.
export function stylesFirst(entry: Entry | undefined, stylesheets: readonly string[]): string {
  const isInline = typeof entry === "string" || (entry !== undefined && "dev" in entry);
  return isInline && stylesheets.length > 0 ? "document.currentScript.remove()" : "";
}

function atEndOfBody(html: string, text: string): string {
  const end = html.lastIndexOf("</body>");
  return html.slice(0, end) + text + html.slice(end);
}

function entryScript(entry: Entry): string {
  if (typeof entry === "string") return `<script type="module">${entry}</script>`;
  if ("classic" in entry) return `<script>${entry.classic}</script>`;
  return `<script type="module" src="${escapeAttribute(entry.src)}"></script>`;
}

export const policyTag = (policy: string): string => `<meta http-equiv="Content-Security-Policy" content="${escapeAttribute(policy)}">`;

// `base` is a path prefix, and a pattern reads the characters below as its own.
const speculationRules = (base: string): string =>
  JSON.stringify({ prefetch: [{ where: { href_matches: `${base.replace(/[\\*+?:(){}]/g, "\\$&")}*` }, eagerness: "moderate" }] }).replaceAll("<", "\\u003c");

export function finalisePage(html: string, usage: Usage, options: FinaliseOptions): FinaliseResult {
  const at = html.indexOf(`>${headToken}`) + 1 || -1;
  const missing = options.layout === undefined ? "layout" : missingPart(html, at);
  if (missing !== undefined) {
    const file = options.layout ?? options.file;
    return {
      ok: false,
      diagnostic: {
        code: ss2004.code,
        severity: ss2004.severity,
        file,
        start: 0,
        end: 0,
        message: ss2004.message(file, missing, options.expectedLayout, options.document),
        fix: ss2004.fix(file, missing, options.expectedLayout, options.document),
      },
    };
  }
  const reflect = reflectScript(usage.reflected);
  const rules = options.speculation === undefined ? "" : speculationRules(options.speculation);
  const wait = stylesFirst(options.entry, options.stylesheets);
  const policy = pagePolicy(options.csp ?? false, usage.inline, [reflect, inlineOf(options.entry), rules, wait].filter((text) => text !== ""));
  const links = [
    ...options.stylesheets.map((href) => `<link rel="stylesheet" href="${escapeAttribute(href)}">`),
    ...options.preloads.map((href) => `<link rel="modulepreload" href="${escapeAttribute(href)}">`),
    ...(options.entry === undefined ? [] : [entryScript(options.entry)]),
    ...(rules === "" ? [] : [`<script type="speculationrules">${rules}</script>`]),
  ];
  const head = [policy === undefined ? "" : policyTag(policy.meta), usage.head, reflect === "" ? "" : `<script>${reflect}</script>`, ...links];
  const rest = html.slice(at + headToken.length).replaceAll(`>${headToken}`, ">");
  return { ok: true, html: doctype + html.slice(0, at) + head.join("") + (wait === "" ? rest : atEndOfBody(rest, `<script>${wait}</script>`)), ...(policy === undefined ? {} : { policy: policy.header }) };
}
